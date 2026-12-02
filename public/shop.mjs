const $=id=>document.getElementById(id);
const money=cents=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
const categories=['CPU','Motherboard','RAM','GPU','Storage','PSU','Case'];
const label={CPU:'Processors',Motherboard:'Motherboards',RAM:'Memory',GPU:'Graphics cards',Storage:'Storage',PSU:'Power supplies',Case:'Cases'};
const html=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
function save(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{notify('This browser could not save your changes.');return false;}}
let catalog=[];
let cart=read('bw-web-cart',{}),build=read('bw-web-build',{}),chats=read('bw-web-chats',[]);
let account=null, afterSignIn=false, accountMode='login', checkoutAttempt, startingCheckout=false;
let category='All',query='',panelView='',turns=[],chatId='',viewSaved=false,busy=false,error='',draft='',noticeTimer;
const part=id=>catalog.find(item=>item.id===Number(id));
const panel=$('panel'),body=$('panel-body');
function notify(message){$('notice').textContent=message;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{$('notice').textContent='';},2800);}
function syncCart(){ $('count').textContent=Object.values(cart).reduce((a,b)=>a+b,0); }
function changeCart(id,delta){
  const item=part(id),qty=(cart[id]||0)+delta;
  if (!item || qty>item.stock){notify('No more units available in the demo catalog.');return;}
  if(qty<=0)delete cart[id];else cart[id]=qty;
  checkoutAttempt=undefined;save('bw-web-cart',cart);syncCart();
  if(panelView==='cart')renderCart();else notify('Added to cart');
}
function renderCatalog(){
  const filtered=catalog.filter(item=>(category==='All'||category===item.category) &&
    [item.name,item.category,label[item.category],item.description].join(' ').toLowerCase().includes(query));
  const sort=$('sort').value;
  if(sort!=='featured')filtered.sort((a,b)=>sort==='low'?a.price-b.price:b.price-a.price);
  $('results').textContent=filtered.length+' '+(filtered.length===1?'part':'parts');
  $('categories').innerHTML=['All',...categories].map(key=>`<button data-category="${key}" aria-pressed="${category===key}">${label[key]||'All parts'}</button>`).join('');
  $('products').innerHTML=filtered.length?filtered.map(item=>`<article class="product"><span class="part-type">${label[item.category]}</span>
    <h3>${html(item.name)}</h3><p>${html(item.description)}</p><div class="product-row"><strong class="price">${money(item.price)}</strong><span class="stock">${item.stock} in stock</span></div>
    <div class="product-actions"><button data-add="${item.id}" class="primary">Add to cart</button><button data-detail="${item.id}">Details</button></div></article>`).join(''):'<p>No matching parts. Try a different search or category.</p>';
}
function open(view){
  panelView=view;
  $('panel-title').textContent={cart:'Your cart',builder:'PC builder',assistant:'BuildWise AI',detail:'Part details',account:'Your account',orders:'Your orders'}[view];
  if(!panel.open)panel.showModal();
  if(view==='cart')renderCart();
  if(view==='builder')renderBuild();
  if(view==='assistant')renderChat();
  if(view==='account')renderAccount();
  if(view==='orders')renderOrders();
}
function detail(item){
  open('detail');
  body.innerHTML=`<h3>${html(item.name)}</h3><p>${html(item.description)}</p><p>${label[item.category]} · ${item.stock} in stock</p>
    ${item.socket?`<p>Socket: ${html(item.socket)}</p>`:''}${item.memory?`<p>Memory: ${html(item.memory)}</p>`:''}
    <p class="price">${money(item.price)}</p><button data-add="${item.id}" class="primary">Add to cart</button>`;
}
function renderCart(){
  const items=Object.entries(cart).filter(([id])=>part(id));
  body.innerHTML=items.length?items.map(([id,qty])=>`<div class="panel-line"><span>${html(part(id).name)} <strong>${money(part(id).price*qty)}</strong></span>
    <div class="qty"><button data-qty="${id}" data-delta="-1" aria-label="Decrease ${html(part(id).name)}">−</button>${qty}<button data-qty="${id}" data-delta="1" aria-label="Increase ${html(part(id).name)}">+</button></div></div>`).join('')+
    `<strong class="total">Subtotal ${money(items.reduce((sum,[id,qty])=>sum+part(id).price*qty,0))}</strong><button id="checkout-button" class="primary" ${startingCheckout?'disabled':''}>Test checkout</button><p>Stripe sandbox · Use a test card.</p><p id="checkout-status" role="status"></p>`:'<p>Your cart is empty.</p>';
  if(items.length)$('checkout-button').onclick=beginCheckout;
}
function buildWarnings(parts){
  const {CPU:cpu,Motherboard:board,RAM:ram}=Object.fromEntries(parts.map(item=>[item.category,item]));
  const warnings=[];
  if(cpu&&board&&(!cpu.socket||cpu.socket!==board.socket))warnings.push('CPU socket does not match the motherboard.');
  if(ram&&board&&(!ram.memory||ram.memory!==board.memory))warnings.push('RAM type does not match the motherboard.');
  return warnings;
}
function completeBuild(parts){
  return parts.length===categories.length && categories.every(key=>parts.some(item=>item.category===key));
}
function addBuildToCart(ids,status){
  const parts=ids.split(',').map(part).filter(Boolean);
  if(!completeBuild(parts)){status.textContent='Choose one part in each category before adding the build.';return;}
  const warnings=buildWarnings(parts);
  if(warnings.length){status.textContent=warnings.join(' ');return;}
  const unavailable=parts.find(item=>(cart[item.id]||0)+1>item.stock);
  if(unavailable){status.textContent='Adding this build would exceed available stock for '+unavailable.name+'.';return;}
  for(const item of parts)cart[item.id]=(cart[item.id]||0)+1;
  checkoutAttempt=undefined;
  save('bw-web-cart',cart);
  syncCart();
  open('cart');
  $('checkout-status').textContent='Added one of each build part to your cart.';
}
function renderBuild(){
  const chosen=categories.map(key=>part(build[key])).filter(Boolean);
  const warnings=buildWarnings(chosen);
  const ready=completeBuild(chosen)&&!warnings.length;
  body.innerHTML=categories.map(key=>`<label class="build-row">${label[key]} <select data-build="${key}"><option value="">Choose part</option>${catalog.filter(p=>p.category===key).map(p=>`<option value="${p.id}" ${Number(build[key])===p.id?'selected':''}>${html(p.name)}</option>`).join('')}</select></label>`).join('')+
  `<strong class="total">Estimated total ${money(chosen.reduce((sum,p)=>sum+p.price,0))}</strong>
    <p role="status">${warnings.length?warnings.join(' '):'Checks cover CPU socket and RAM type. Verify physical fit and power requirements separately.'}</p>
    <div><button class="primary" data-add-build="${chosen.map(item=>item.id).join(',')}" ${ready?'':'disabled'}>Add build to cart</button>
    <p role="status">${!completeBuild(chosen)?'Choose one part in each category to add the build.':''}</p></div>`;
}
function renderChat(){
  body.innerHTML=`<div class="tabs"><button data-chat="current" aria-pressed="${!viewSaved}">Conversation</button><button data-chat="saved" aria-pressed="${viewSaved}">Saved chats</button><button data-chat="new" ${busy?'disabled':''}>New chat</button></div>`;
  if(viewSaved){
    body.innerHTML+=chats.length?chats.map((chat,i)=>`<div class="panel-line"><button data-history="${i}" ${busy?'disabled':''}>${html(chat.turns[0].question)}</button></div>`).join(''):'<p>No saved chats yet.</p>';
    return;
  }
  const transcript=turns.map(turn=>{
    const result=turn.result;
    const picks=result?.ids.map(part).filter(Boolean)||[];
    return `<div class="bubble user">${html(turn.question)}</div>${result?`<div class="bubble">${html(result.reply)}</div>`:''}${picks.length?`<div class="recommend">${picks.map(item=>`<div class="panel-line"><span>${html(item.name)}</span><strong>${money(item.price)}</strong></div>`).join('')}
      ${result.build?`<strong class="total">Estimated total ${money(result.total)}</strong><div class="product-actions"><button class="primary" data-add-build="${picks.map(item=>item.id).join(',')}" ${completeBuild(picks)&&!buildWarnings(picks).length?'':'disabled'}>Add build to cart</button>
      <button data-load="${picks.map(item=>item.id).join(',')}">Open in PC builder</button><p role="status"></p></div>`:''}</div>`:''}`;
  }).join('');
  body.innerHTML+=`<div class="thread" id="thread" role="log">${transcript||'<div class="bubble">What are we building? Tell me what you’ll use it for and your budget.</div>'}</div>
    <form id="chat-form">
    <div class="composer"><input name="question" maxlength="600" aria-label="Message BuildWise AI" placeholder="I need a gaming PC under $1,050" required><button class="primary" ${busy?'disabled':''}>Send</button></div></form>
    <p class="status" role="status">${html(busy?'Checking the catalog…':error)}</p><button data-chat="save" ${busy||!turns.length?'disabled':''}>Save chat</button>`;
  const form=$('chat-form');
  form.elements.question.value=draft;
  form.elements.question.oninput=()=>{draft=form.elements.question.value;};
  $('thread').scrollTop=$('thread').scrollHeight;
  form.onsubmit=event=>{event.preventDefault();send(form.elements.question.value);};
}
async function send(question){
  question=question.trim();
  if(!question||busy)return;
  const turn={question};
  turns.push(turn);busy=true;error='';draft='';renderChat();
  try{
    const messages=turns.slice(-6).flatMap(item=>[{role:'user',content:item.question},...(item.result?[{role:'assistant',content:item.result.reply}]:[])]);
    const response=await fetch('/api/assistant',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({messages})});
    const data=await response.json();
    if(!response.ok)throw Error(data.error);
    turn.result=data;
  }catch(problem){turns.pop();error=problem.message;draft=question;}
  finally{busy=false;if(panelView==='assistant')renderChat();}
}
document.addEventListener('click',event=>{
  const button=event.target.closest('button');if(!button)return;
  const d=button.dataset;
  if(d.open)open(d.open);
  if(d.prompt){draft=d.prompt;viewSaved=false;open('assistant');body.querySelector('[name=question]').focus();}
  if(d.category){category=d.category;renderCatalog();}
  if(d.detail)detail(part(d.detail));
  if(d.add)changeCart(d.add,1);
  if(d.addBuild)addBuildToCart(d.addBuild,button.parentElement.querySelector('[role="status"]'));
  if(d.qty)changeCart(d.qty,Number(d.delta));
  if(d.load){build=Object.fromEntries(d.load.split(',').map(part).filter(Boolean).map(item=>[item.category,item.id]));save('bw-web-build',build);open('builder');}
  if(d.chat==='current'||d.chat==='saved'){viewSaved=d.chat==='saved';renderChat();}
  if(d.chat==='new'&&!busy){turns=[];chatId='';error='';draft='';viewSaved=false;renderChat();}
  if(d.chat==='save'&&!busy&&turns.length){
    const id=chatId||crypto.randomUUID();
    const next=[{id,turns:structuredClone(turns)},...chats.filter(item=>item.id!==id)];
    if(save('bw-web-chats',next)){
      chatId=id;chats=next;
      body.querySelector('.status').textContent='Saved in this browser. Open Saved chats to return to it.';
    }else body.querySelector('.status').textContent='Could not save. Allow browser storage and try again.';
  }
  if(d.history!==undefined&&!busy){const chat=chats[Number(d.history)];turns=structuredClone(chat.turns);chatId=chat.id;error='';draft='';viewSaved=false;renderChat();}
});
$('close').onclick=()=>panel.close();panel.addEventListener('close',()=>{if(!panel.open)panelView='';});
body.addEventListener('change',event=>{const key=event.target.dataset.build;if(key){build[key]=event.target.value;save('bw-web-build',build);renderBuild();body.querySelector(`[data-build="${key}"]`).focus();}});
$('search').onsubmit=event=>{event.preventDefault();query=$('query').value.trim().toLowerCase();category='All';renderCatalog();$('catalog-top').scrollIntoView();};
$('sort').onchange=renderCatalog;
try{const response=await fetch('/catalog.json');if(!response.ok)throw Error();catalog=await response.json();renderCatalog();syncCart();}
catch{$('results').textContent='The catalog could not load. Refresh to try again.';}

async function commerceApi(path,data){
  const response=await fetch('/api/'+path,data===undefined?{}:{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)
  });
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'BuildWise could not complete that request.');
  return result;
}
function setAccount(email){
  account=email;
  $('account-button').textContent=email?'Account':'Sign in';
}
function renderAccount(){
  if(account){
    body.innerHTML=`<p>Signed in as <strong>${html(account)}</strong></p>
      <div class="tabs"><button data-open="orders">Order history</button><button id="logout">Log out</button></div>
      <p id="account-status" role="status"></p>`;
    $('logout').onclick=async()=>{
      $('logout').disabled=true;
      try{await commerceApi('account/logout',{});setAccount(null);afterSignIn=false;if(panelView==='account')renderAccount();}
      catch(error){if(panelView==='account'){$('account-status').textContent=error.message;$('logout').disabled=false;}}
    };
    return;
  }
  const creating=accountMode==='register';
  body.innerHTML=`<h3>${creating?'Create your account':'Sign in to BuildWise'}</h3>
    <form id="account-form" class="account-form">
      <label>Email <input name="email" type="email" maxlength="254" autocomplete="username" required></label>
      <label>Password <input name="password" type="password" minlength="12" maxlength="128" autocomplete="${creating?'new-password':'current-password'}" required></label>
      <div class="tabs"><button class="primary">${creating?'Create account':'Sign in'}</button>
      <button id="account-switch" type="button">${creating?'Use an existing account':'Create an account'}</button></div>
      <p id="account-status" role="status"></p>
    </form>`;
  $('account-switch').onclick=()=>{accountMode=creating?'login':'register';renderAccount();};
  $('account-form').onsubmit=async event=>{
    event.preventDefault();
    const form=event.currentTarget;
    const data=Object.fromEntries(new FormData(form));
    for(const button of form.querySelectorAll('button'))button.disabled=true;
    try{
      const result=await commerceApi('account/'+accountMode,data);
      setAccount(result.email);
      if(panelView==='account'){
        if(afterSignIn){afterSignIn=false;open('cart');}
        else renderAccount();
      }
    }catch(error){
      if(form.isConnected){
        $('account-status').textContent=error.message;
        for(const button of form.querySelectorAll('button'))button.disabled=false;
      }
    }
  };
}
async function beginCheckout(){
  if(startingCheckout)return;
  if(!account){afterSignIn=true;open('account');return;}
  startingCheckout=true;
  checkoutAttempt ||= crypto.randomUUID();
  renderCart();
  try{
    const items=Object.entries(cart).map(([id,qty])=>({id:Number(id),qty}));
    const result=await commerceApi('checkout',{items,attempt:checkoutAttempt});
    location.assign(result.url);
  }catch(error){
    startingCheckout=false;
    if(panelView==='cart'){renderCart();$('checkout-status').textContent=error.message;}
  }
}
const returnUrl=new URL(location.href);
const returnedSession=returnUrl.searchParams.get('checkout');
if(returnedSession){returnUrl.searchParams.delete('checkout');history.replaceState(null,'',returnUrl);}
async function renderOrders(){
  const content=document.createElement('div');
  content.textContent='Loading orders…';
  body.replaceChildren(content);
  try{
    const {orders}=await commerceApi('orders');
    const returned=orders.find(order=>order.session_id===returnedSession);
    if(returned?.status==='paid'&&!read('bw-processed-'+returnedSession,false)){
      for(const item of returned.items){
        const remaining=(cart[item.id]||0)-item.qty;
        if(remaining>0)cart[item.id]=remaining;else delete cart[item.id];
      }
      checkoutAttempt=undefined;
      save('bw-web-cart',cart);save('bw-processed-'+returnedSession,true);syncCart();
    }
    const labels={pending:'Awaiting confirmation',paid:'Paid (test)',failed:'Payment failed',expired:'Checkout expired'};
    const notice=returned?.status==='pending'?'Stripe confirmation can take a moment. Refresh order status below.':'';
    content.innerHTML=`${notice?`<p>${notice}</p>`:''}<button id="refresh-orders">Refresh order status</button>
      ${orders.length?orders.map(order=>`<article class="order"><div class="panel-line"><strong>${labels[order.status]}</strong><strong>${money(order.amount)}</strong></div>
        <small>${new Date(order.created_at).toLocaleString()}</small>
        <ul>${order.items.map(item=>`<li>${item.qty} × ${html(item.name)}</li>`).join('')}</ul></article>`).join(''):'<p>No orders yet.</p>'}`;
    content.querySelector('button').onclick=renderOrders;
  }catch(error){content.textContent=error.message;}
}
try{
  const {email}=await commerceApi('account');
  setAccount(email);
  if(returnedSession==='cancelled'){open('cart');$('checkout-status')?.append('Checkout cancelled. Your cart is saved.');}
  else if(returnedSession&&email)open('orders');
}catch{}
