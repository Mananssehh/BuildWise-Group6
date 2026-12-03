import {currentAccount,readBody} from './commerce.mjs';
import {getCatalog,initializeStore,validateProduct,adminAccount,createNotification,deliverEmails} from './store.mjs';
import {scrapeOffer,discoverOffers,modelMatches} from './offers.mjs';

const respond=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function features(request,env) {
  const url=new URL(request.url),path=url.pathname,writing=request.method==='POST';
  if (!['GET','POST'].includes(request.method)) return respond({error:'Method not allowed.'},405);
  if (writing && request.headers.get('Origin')!==url.origin) return respond({error:'Open BuildWise to continue.'},403);
  try {
    await initializeStore(env.DB);
    if(path==='/api/catalog' && !writing) return respond({products:await getCatalog(env.DB)});
    if(path==='/api/offers/search'&&writing) {
      if(!(await env.ACCOUNT_LIMIT.limit({key:'price-search:'+(request.headers.get('CF-Connecting-IP')||'local')})).success)
        return respond({error:'Too many searches. Try again in a minute.'},429);
      const data=JSON.parse(await readBody(request,4096));
      const product=(await getCatalog(env.DB)).find(part=>part.id===data?.product_id);
      if(!product)return respond({error:'Choose a catalog part.'},400);
      if(!env.BRAVE_SEARCH_API_KEY)return respond({error:'Automatic internet search is awaiting store setup. You can check a retailer URL below.',code:'search_not_configured'},503);
      await env.DB.prepare('CREATE TABLE IF NOT EXISTS price_searches (product_id INTEGER PRIMARY KEY,result TEXT NOT NULL,checked_at INTEGER NOT NULL)').run();
      const cached=await env.DB.prepare('SELECT result,checked_at FROM price_searches WHERE product_id=?').bind(product.id).first();
      if(cached&&Date.now()-cached.checked_at<20*60*1000) {
        const previous=JSON.parse(cached.result);
        if(previous.catalog_price===product.price&&previous.product_name===product.name)return respond({...previous,cached:true});
      }
      const result=await discoverOffers(product,env);
      if(result.offers.length) {
        await env.DB.batch(result.offers.map(offer=>env.DB.prepare('INSERT INTO retailer_offers VALUES(?,?,?,?,?,?) ON CONFLICT(product_id,url) DO UPDATE SET name=excluded.name,price=excluded.price,currency=excluded.currency,checked_at=excluded.checked_at')
          .bind(product.id,offer.url,offer.name,offer.price,offer.currency,offer.checked_at)));
        await env.DB.prepare('INSERT INTO price_searches VALUES(?,?,?) ON CONFLICT(product_id) DO UPDATE SET result=excluded.result,checked_at=excluded.checked_at')
          .bind(product.id,JSON.stringify(result),result.searched_at).run();
      }
      return respond({...result,cached:false});
    }
    const account=await currentAccount(request,env.DB);
    const admin=adminAccount(account,env);
    if (path==='/api/profile'&&!writing) {
      if(!account)return respond({error:'Sign in to continue.'},401);
      const profile=await env.DB.prepare('SELECT display_name,email_alerts FROM preferences WHERE account_id=?').bind(account.id).first();
      return respond({email:account.email,admin,display_name:profile?.display_name||'',email_alerts:!!profile?.email_alerts,email_configured:!!(env.RESEND_API_KEY&&env.EMAIL_FROM)});
    }
    if(path==='/api/reviews'&&!writing) {
      const id=Number(url.searchParams.get('product'));
      const {results}=await env.DB.prepare(`SELECT r.rating,r.body,r.created_at,
        COALESCE(NULLIF(p.display_name,''),'BuildWise shopper') AS author,
        r.account_id=? AS own FROM reviews r LEFT JOIN preferences p ON p.account_id=r.account_id
        WHERE product_id=? ORDER BY created_at DESC LIMIT 100`).bind(account?.id||'',id).all();
      return respond({reviews:results});
    }
    if(path==='/api/offers'&&!writing) {
      const {results}=await env.DB.prepare('SELECT * FROM retailer_offers WHERE product_id=? ORDER BY price').bind(Number(url.searchParams.get('product'))).all();
      return respond({offers:results});
    }
    if (!account) return respond({error:'Sign in to continue.'},401);
    if (path.startsWith('/api/admin') && !admin) return respond({error:'Administrator access required. Configure ADMIN_EMAILS for the store owner.'},403);
    if (path==='/api/notifications'&&!writing) {
      const {results}=await env.DB.prepare('SELECT * FROM notifications WHERE account_id=? ORDER BY created_at DESC LIMIT 100').bind(account.id).all();
      return respond({notifications:results});
    }
    if(path==='/api/admin'&&!writing) {
      const counts=await env.DB.prepare(`SELECT (SELECT COUNT(*) FROM accounts) AS accounts,
        (SELECT COUNT(*) FROM orders) AS orders,(SELECT COUNT(*) FROM orders WHERE status='paid') AS paid_orders,
        (SELECT COALESCE(SUM(amount),0) FROM orders WHERE status='paid') AS paid_total`).first();
      return respond({counts,products:await getCatalog(env.DB,true),email_configured:!!(env.RESEND_API_KEY&&env.EMAIL_FROM)});
    }
    if (writing && !(await env.ACCOUNT_LIMIT.limit({key:'feature:'+path+':'+account.id})).success)
      return respond({error:'Too many requests. Try again in a minute.'},429);
    if (!writing) return respond({error:'Unknown feature route.'},404);
    const data=JSON.parse(await readBody(request,10000));
    if (!data||typeof data!=='object')return respond({error:'Invalid request.'},400);
    if(path==='/api/profile') {
      if(typeof data.display_name!=='string'||data.display_name.length>80||typeof data.email_alerts!=='boolean')
        return respond({error:'Enter a display name up to 80 characters and choose email preferences.'},400);
      await env.DB.prepare('INSERT INTO preferences VALUES(?,?,?) ON CONFLICT(account_id) DO UPDATE SET display_name=excluded.display_name,email_alerts=excluded.email_alerts')
        .bind(account.id,data.display_name.trim(),data.email_alerts?1:0).run();
      return respond({ok:true});
    }
    if(path==='/api/reviews') {
      if(!Number.isInteger(data.rating)||data.rating<1||data.rating>5||typeof data.body!=='string'||data.body.trim().length<5||data.body.length>1500)
        return respond({error:'Choose 1–5 stars and write a review of 5–1,500 characters.'},400);
      if(!(await getCatalog(env.DB)).some(part=>part.id===data.product_id))return respond({error:'Product unavailable.'},404);
      await env.DB.prepare('INSERT INTO reviews VALUES(?,?,?,?,?) ON CONFLICT(product_id,account_id) DO UPDATE SET rating=excluded.rating,body=excluded.body,created_at=excluded.created_at')
        .bind(data.product_id,account.id,data.rating,data.body.trim(),Date.now()).run();
      return respond({ok:true});
    }
    if(path==='/api/notifications/read') {
      await env.DB.prepare('UPDATE notifications SET seen=1 WHERE account_id=?').bind(account.id).run();
      return respond({ok:true});
    }
    if(path==='/api/notifications/test') {
      const id='test-'+crypto.randomUUID();
      await createNotification(env.DB,account.id,id,'Your BuildWise notification test is ready.');
      const preference=await env.DB.prepare('SELECT email_alerts FROM preferences WHERE account_id=?').bind(account.id).first();
      if(preference?.email_alerts&&env.RESEND_API_KEY&&env.EMAIL_FROM) {
        await env.DB.prepare('INSERT INTO email_outbox(id,account_id,subject,body,created_at) VALUES(?,?,?,?,?)')
          .bind(id,account.id,'BuildWise alert test','Your BuildWise email alerts are connected.',Date.now()).run();
        await deliverEmails(env);
      }
      return respond({ok:true});
    }
    if(path==='/api/admin/product') {
      const part=validateProduct(data);
      const timestamp=Date.now();
      if(data.id) {
        const changed=await env.DB.prepare('UPDATE products SET data=?,active=?,updated_at=? WHERE id=?')
          .bind(JSON.stringify(part),data.active===false?0:1,timestamp,Number(data.id)).run();
        if(!changed.meta.changes)return respond({error:'Product not found.'},404);
      } else await env.DB.prepare('INSERT INTO products(data,updated_at) VALUES(?,?)').bind(JSON.stringify(part),timestamp).run();
      return respond({ok:true});
    }
    if(path==='/api/offers/check') {
      if(!(await env.ACCOUNT_LIMIT.limit({key:'offers:'+account.id})).success)return respond({error:'Too many checks. Try again in a minute.'},429);
      const product=(await getCatalog(env.DB)).find(part=>part.id===data.product_id);
      if(!product)return respond({error:'Choose a catalog product.'},400);
      const offer=await scrapeOffer(data.url);
      if(!modelMatches(product,offer.name))
        return respond({error:'Retailer listing does not clearly match the selected product.'},400);
      await env.DB.prepare('INSERT INTO retailer_offers VALUES(?,?,?,?,?,?) ON CONFLICT(product_id,url) DO UPDATE SET name=excluded.name,price=excluded.price,currency=excluded.currency,checked_at=excluded.checked_at')
        .bind(product.id,offer.url,offer.name,offer.price,offer.currency,offer.checked_at).run();
      return respond({offer});
    }
    return respond({error:'Unknown feature route.'},404);
  } catch(error) {
    if(error instanceof SyntaxError)return respond({error:'Invalid form data.'},400);
    console.warn('BuildWise feature error',error.name);
    return respond({error:typeof error.message==='string'&&!/SQL|D1|database|binding/i.test(error.message)?error.message:'This feature could not finish. Try again shortly.'},400);
  }
}
