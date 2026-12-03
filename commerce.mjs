import Stripe from 'stripe';
import {getCatalog,initializeStore,orderNotice,deliverEmails} from './store.mjs';

const cookieName='__Host-bw_session';
const lifetime=7*24*60*60;
const encoder=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const digest=async value=>hex(await crypto.subtle.digest('SHA-256',encoder.encode(value)));
const response=(data,status=200,headers={})=>Response.json(data,{status,headers:{'Cache-Control':'no-store',...headers}});
const error=(message,status)=>response({error:message},status);
const cookie=(token,age)=>`${cookieName}=${token}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${age}`;
const testKey=env=>/^(rk|sk)_test_/.test(env.STRIPE_API_KEY||'');
const stripe=env=>new Stripe(env.STRIPE_API_KEY,{apiVersion:'2026-11-18.endive',httpClient:Stripe.createFetchHttpClient(),maxNetworkRetries:1,timeout:10000});
const token=request=>request.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-bw_session=([a-f0-9]{64})(?=;|$)/)?.[1];

async function hashPassword(password,salt){
  const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:encoder.encode(salt),iterations:100000},key,256));
}
function equal(a,b){
  if(a.length!==b.length)return false;
  let diff=0;
  for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}
export async function readBody(request,limit){
  const reader=request.body?.getReader();
  if(!reader)throw Error('Missing request body.');
  const decoder=new TextDecoder();
  let size=0,body='';
  for(;;){
    const {value,done}=await reader.read();
    if(done)return body+decoder.decode();
    size+=value.byteLength;
    if(size>limit){await reader.cancel();throw Error('Request too large.');}
    body+=decoder.decode(value,{stream:true});
  }
}
export async function currentAccount(request,db){
  const session=token(request);
  if(!session)return null;
  return db.prepare('SELECT a.id,a.email FROM accounts a JOIN sessions s ON s.account_id=a.id WHERE s.token_hash=? AND s.expires_at>?')
    .bind(await digest(session),Date.now()).first();
}
async function startSession(request,db,account){
  const existing=token(request), session=random(), now=Date.now();
  const writes=[
    db.prepare('DELETE FROM sessions WHERE expires_at<=?').bind(now),
    db.prepare('INSERT INTO sessions VALUES(?,?,?)').bind(await digest(session),account.id,now+lifetime*1000)
  ];
  if(existing)writes.unshift(db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await digest(existing)));
  await db.batch(writes);
  return response({email:account.email},200,{'Set-Cookie':cookie(session,lifetime)});
}
async function accountAction(request,env,path,body){
  const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';
  const password=body.password;
  if(email.length>254||!/^\S+@[^@\s]+\.[^@\s]+$/.test(email)||typeof password!=='string'||password.length<12||password.length>128)
    return error('Enter a valid email and a password of 12–128 characters.',400);
  const ip=request.headers.get('CF-Connecting-IP')||'local';
  const limits=await Promise.all([env.ACCOUNT_LIMIT.limit({key:'ip:'+ip}),env.ACCOUNT_LIMIT.limit({key:'email:'+email})]);
  if(limits.some(result=>!result.success))return error('Too many attempts. Try again in a minute.',429);
  const db=env.DB;
  if(path==='/api/account/register'){
    const id=crypto.randomUUID(), salt=random();
    const hash=await hashPassword(password,salt);
    const result=await db.prepare('INSERT INTO accounts VALUES(?,?,?,?) ON CONFLICT(email) DO NOTHING').bind(id,email,salt,hash).run();
    if(!result.meta.changes)return error('Could not create that account. Try signing in.',409);
    return startSession(request,db,{id,email});
  }
  const account=await db.prepare('SELECT * FROM accounts WHERE email=?').bind(email).first();
  const candidate=await hashPassword(password,account?.password_salt||'0'.repeat(64));
  if(!equal(candidate,account?.password_hash||'0'.repeat(64))||!account)return error('Email or password is incorrect.',401);
  return startSession(request,db,account);
}

async function checkout(request,env,account,body){
  if(!testKey(env)||!env.STRIPE_WEBHOOK_SECRET)return error('Stripe test checkout has not been configured.',503);
  if(!(await env.ACCOUNT_LIMIT.limit({key:'checkout:'+account.id})).success)return error('Too many checkout attempts. Try again in a minute.',429);
  const catalog=await getCatalog(env.DB);
  const {items,attempt}=body;
  if(!Array.isArray(items)||!items.length||items.length>catalog.length||
    typeof attempt!=='string'||!/^[a-f0-9-]{36}$/.test(attempt))return error('Your cart is empty or invalid.',400);
  const lines=[];
  for(const entry of items){
    const part=catalog.find(product=>product.id===entry?.id);
    if(!part||!Number.isInteger(entry.qty)||entry.qty<1||entry.qty>part.stock||lines.some(line=>line.id===part.id))
      return error('A part or quantity is unavailable. Review your cart.',400);
    lines.push({id:part.id,name:part.name,price:part.price,qty:entry.qty});
  }
  lines.sort((a,b)=>a.id-b.id);
  const amount=lines.reduce((sum,line)=>sum+line.price*line.qty,0);
  const origin=new URL(request.url).origin;
  const session=await stripe(env).checkout.sessions.create({
    metadata:{app:'buildwise'},
    mode:'payment', customer_email:account.email, client_reference_id:account.id,
    success_url:origin+'/?checkout={CHECKOUT_SESSION_ID}', cancel_url:origin+'/?checkout=cancelled',
    integration_identifier:'buildwise-checkout-qzjxtmvp',
    line_items:lines.map(line=>({quantity:line.qty,price_data:{currency:'usd',unit_amount:line.price,product_data:{name:line.name}}}))
  },{idempotencyKey:'buildwise-'+account.id+'-'+attempt});
  if(!session.url||!session.url.startsWith('https://checkout.stripe.com/')||session.livemode!==false)throw Error('Unexpected Stripe session');
  await env.DB.prepare("INSERT INTO orders VALUES(?,?,?,?,'pending',?) ON CONFLICT(session_id) DO NOTHING")
    .bind(session.id,account.id,amount,JSON.stringify(lines),Date.now()).run();
  return response({url:session.url});
}
async function webhook(request,env){
  if(!testKey(env)||!env.STRIPE_WEBHOOK_SECRET)return error('Stripe webhook setup is incomplete.',503);
  const signature=request.headers.get('Stripe-Signature');
  if(!signature)return error('Missing signature.',400);
  let event;
  try{
    event=await stripe(env).webhooks.constructEventAsync(await readBody(request,65536),signature,
      env.STRIPE_WEBHOOK_SECRET,undefined,Stripe.createSubtleCryptoProvider());
  }catch{return error('Invalid webhook signature.',400);}
  const session=event.data.object;
  if(event.livemode!==false||session.mode!=='payment')return response({received:true});
  let status;
  switch(event.type){
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      if(session.payment_status==='paid')status='paid';
      break;
    case 'checkout.session.async_payment_failed':status='failed';break;
    case 'checkout.session.expired':status='expired';break;
  }
  if(status){
    const order=await env.DB.prepare('SELECT account_id,amount FROM orders WHERE session_id=?').bind(session.id).first();
    if(!order && session.metadata?.app==='buildwise')return error('Order is being saved. Retry delivery.',503);
    if(order && order.account_id===session.client_reference_id && order.amount===session.amount_total && session.currency==='usd'){
      await env.DB.prepare("UPDATE orders SET status=? WHERE session_id=? AND status<>'paid' AND (status='pending' OR ?='paid')")
        .bind(status,session.id,status).run();
      if(status==='paid'){await orderNotice(env.DB,session.id);await deliverEmails(env);}
    }
  }
  return response({received:true});
}
export async function commerce(request,env){
  const url=new URL(request.url),path=url.pathname;
  const read=['/api/account','/api/orders'].includes(path);
  if((read&&request.method!=='GET')||(!read&&request.method!=='POST'))return error('Method not allowed.',405);
  if(!read&&path!=='/api/stripe/webhook'&&request.headers.get('Origin')!==url.origin)return error('Open BuildWise to continue.',403);
  if(!env.DB)return error('The host needs to configure the BuildWise database.',503);
  try{
    await initializeStore(env.DB);
    if(path==='/api/stripe/webhook')return await webhook(request,env);
    if(path==='/api/account/logout'){
      const session=token(request);
      if(session)await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await digest(session)).run();
      return response({email:null},200,{'Set-Cookie':cookie('',0)});
    }
    if(path==='/api/account/register'||path==='/api/account/login'){
      let body;
      try{body=JSON.parse(await readBody(request,4096));}catch{return error('Invalid account request.',400);}
      if(!body||typeof body!=='object')return error('Invalid account request.',400);
      return await accountAction(request,env,path,body);
    }
    const account=await currentAccount(request,env.DB);
    if(path==='/api/account')return response({email:account?.email||null});
    if(!account)return error('Sign in to continue.',401);
    if(path==='/api/orders'){
      const {results}=await env.DB.prepare('SELECT session_id,amount,items,status,created_at FROM orders WHERE account_id=? ORDER BY created_at DESC LIMIT 25')
        .bind(account.id).all();
      return response({orders:results.map(order=>({...order,items:JSON.parse(order.items)}))});
    }
    if(path==='/api/checkout'){
      let body;
      try{body=JSON.parse(await readBody(request,4096));}catch{return error('Invalid checkout request.',400);}
      if(!body||typeof body!=='object')return error('Invalid checkout request.',400);
      return await checkout(request,env,account,body);
    }
    return error('Unknown route.',404);
  }catch{return error('BuildWise could not complete that request. Try again shortly.',503);}
}
