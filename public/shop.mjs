const $=id=>document.getElementById(id);
const money=cents=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
const categories=['CPU','Motherboard','RAM','GPU','Storage','PSU','Case'];
const label={CPU:'Processors',Motherboard:'Motherboards',RAM:'Memory',GPU:'Graphics cards',Storage:'Storage',PSU:'Power supplies',Case:'Cases'};
const html=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
function save(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{notify('This browser could not save your changes.');return false;}}
let catalog=[];
let priceProductId=null;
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
    <div class="product-actions"><button data-add="${item.id}" class="primary">Add to cart</button><button data-detail="${item.id}">Details & reviews</button><button data-find-price="${item.id}">Find cheaper</button></div></article>`).join(''):'<p>No matching parts. Try a different search or category.</p>';
}
function open(view){
  panelView=view;
  $('panel-title').textContent={cart:'Your cart',builder:'PC builder',assistant:'BuildWise AI',detail:'Part details',account:'Your account',orders:'Your orders',prebuilt:'Prebuilt PC lists',compare:'Compare parts',upgrades:'Upgrade advisor',deals:'Retailer price finder',notifications:'Notifications',admin:'Administrator dashboard',profile:'Profile & alerts'}[view];
  if(!panel.open)panel.showModal();
  if(view==='cart')renderCart();
  if(view==='builder')renderBuild();
  if(view==='assistant')renderChat();
  if(view==='account')renderAccount();
  if(view==='orders')renderOrders();
  if(['prebuilt','compare','upgrades','deals','notifications','admin','profile'].includes(view))renderFeature(view);
}
function detail(item){
  open('detail');
  body.innerHTML=`<h3>${html(item.name)}</h3><p>${html(item.description)}</p><p>${label[item.category]} · ${item.stock} in stock</p>
    ${item.socket?`<p>Socket: ${html(item.socket)}</p>`:''}${item.memory?`<p>Memory: ${html(item.memory)}</p>`:''}
    <p class="price">${money(item.price)}</p><button data-add="${item.id}" class="primary">Add to cart</button><button data-find-price="${item.id}">Find cheaper online</button><section id="product-reviews"></section>`;
  renderReviews(item);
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
    return `<div class="bubble user">${html(turn.question)}</div>${result?`<div class="bubble">${html(result.reply)}</div>`:''}${picks.length?`<div class="recommend">${picks.map(item=>`<div class="panel-line"><span>${html(item.name)} <button data-find-price="${item.id}">Find cheaper</button></span><strong>${money(item.price)}</strong></div>`).join('')}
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
  if(d.findPrice){priceProductId=Number(d.findPrice);open('deals');}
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
try{const response=await fetch('/api/catalog');if(!response.ok)throw Error();catalog=(await response.json()).products;renderCatalog();syncCart();}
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
      <div class="tabs"><button data-open="orders">Order history</button><button data-open="profile">Profile & alerts</button><button id="logout">Log out</button></div>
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

function featureContainer() {
  const content=document.createElement('section');
  content.className='feature-content';
  body.replaceChildren(content);
  return content;
}
function featureMessage(content,message) {
  const status=content.querySelector('[role=status]');
  if(status)status.textContent=message;
}
function optionList(parts,selected='') {
  return parts.map(item=>`<option value="${item.id}" ${Number(selected)===item.id?'selected':''}>${html(item.name)} — ${money(item.price)}</option>`).join('');
}
function externalLink(value) {
  try {const url=new URL(value);return url.protocol==='https:'?html(url.href):'';}catch{return '';}
}
async function renderReviews(item) {
  const container=$('product-reviews');
  if(!container)return;
  container.innerHTML='<h3>Reviews & ratings</h3><p>Loading reviews…</p>';
  try {
    const {reviews}=await commerceApi('reviews?product='+item.id);
    const average=reviews.length?reviews.reduce((sum,review)=>sum+review.rating,0)/reviews.length:0;
    const own=reviews.find(review=>review.own);
    container.innerHTML=`<h3>Reviews & ratings</h3><p>${reviews.length?average.toFixed(1)+' / 5 from '+reviews.length+' reviews':'Be the first to review this part.'}</p>
      ${reviews.map(review=>`<article class="review"><strong>${html(review.author)} · ${review.rating}/5</strong><p>${html(review.body)}</p></article>`).join('')}
      ${account?`<form class="feature-form" id="review-form"><h4>${own?'Update your review':'Write a review'}</h4>
      <label>Rating <select name="rating">${[5,4,3,2,1].map(r=>`<option ${own?.rating===r?'selected':''}>${r}</option>`).join('')}</select></label>
      <label>Review <textarea name="body" minlength="5" maxlength="1500" required>${html(own?.body||'')}</textarea></label>
      <button>Save review</button><p role="status"></p></form>`:'<p>Sign in to write a review.</p>'}`;
    const form=container.querySelector('form');
    if(form)form.onsubmit=async event=>{
      event.preventDefault();
      const button=form.querySelector('button');button.disabled=true;
      try {
        await commerceApi('reviews',{product_id:item.id,rating:Number(form.elements.rating.value),body:form.elements.body.value});
        if(container.isConnected)renderReviews(item);
      }catch(error){featureMessage(container,error.message);button.disabled=false;}
    };
  }catch(error){container.textContent=error.message;}
}
async function renderFeature(view) {
  const content=featureContainer();
  try {
    if(view==='prebuilt')return renderPrebuilt(content);
    if(view==='compare')return renderComparison(content);
    if(view==='upgrades')return renderUpgrades(content);
    if(view==='deals')return renderDeals(content);
    if(view==='profile')return await renderProfile(content);
    if(view==='notifications')return await renderNotifications(content);
    if(view==='admin')return await renderAdmin(content);
  }catch(error){content.textContent=error.message;}
}
function renderPrebuilt(content) {
  const templates=[
    {name:'Budget gaming',cpu:2,gpu:8,board:4,description:'The lower-priced CPU and graphics card combination in our sample catalog.'},
    {name:'Gaming & creation',cpu:2,gpu:7,board:4,description:'An Intel CPU and NVIDIA graphics card with 32GB DDR5 memory.'},
    {name:'AM5 starting point',cpu:1,gpu:7,board:3,description:'An AM5 CPU and motherboard combination with DDR5 memory.'}
  ];
  content.innerHTML=templates.map(template=>{
    const ids=[template.cpu,template.board,5,template.gpu,9,10,11];
    const parts=ids.map(part).filter(item=>item&&item.active!==false);
    const available=completeBuild(parts)&&!buildWarnings(parts).length&&parts.every(item=>item.stock>0);
    return `<article class="preset"><h3>${template.name}</h3><p>${template.description}</p><ul>${parts.map(item=>`<li>${html(item.name)}</li>`).join('')}</ul>
      <strong class="total">${money(parts.reduce((sum,item)=>sum+item.price,0))}</strong>
      <div class="product-actions"><button data-add-build="${ids.join(',')}" ${available?'':'disabled'}>Add build to cart</button>
      <button data-load="${ids.join(',')}" ${available?'':'disabled'}>Customize build</button><p role="status">${available?'':'One or more template parts are unavailable.'}</p></div></article>`;
  }).join('');
}
function specs(item) {
  return {
    Price:money(item.price),
    Stock:String(item.stock),
    Socket:item.socket||'—',
    'Memory type':item.memory||'—',
    Details:item.description,
    Benchmark:item.benchmark?item.benchmark.name+' · '+item.benchmark.score:'No measured score supplied'
  };
}
function renderComparison(content) {
  content.innerHTML=`<form class="feature-form"><label>Category <select name="category">${categories.map(key=>`<option value="${key}">${label[key]}</option>`).join('')}</select></label>
    <label>First part <select name="first"></select></label><label>Second part <select name="second"></select></label></form>
    <div id="comparison-result"></div>`;
  const form=content.querySelector('form');
  function update() {
    const a=part(form.elements.first.value),b=part(form.elements.second.value);
    const result=content.querySelector('#comparison-result');
    if(!a||!b){result.textContent='Choose two available parts.';return;}
    const first=specs(a),second=specs(b);
    let comparison='Measured performance is available when an administrator supplies matching benchmark scores and their source.';
    if(a.id===b.id)comparison='Select different parts to compare.';
    else if(a.benchmark&&b.benchmark&&a.benchmark.name===b.benchmark.name)
      comparison=`In ${a.benchmark.name}, ${a.benchmark.score>b.benchmark.score?a.name:b.name} has the higher recorded score. Compare the linked test conditions before buying.`;
    result.innerHTML=`<div class="table-scroll"><table><thead><tr><th>Specification</th><th>${html(a.name)}</th><th>${html(b.name)}</th></tr></thead><tbody>
      ${Object.keys(first).map(key=>`<tr><th>${key}</th><td>${html(first[key])}</td><td>${html(second[key])}</td></tr>`).join('')}</tbody></table></div>
      <p>${html(comparison)}</p>${[a,b].filter(item=>item.benchmark&&externalLink(item.benchmark.source)).map(item=>`<p><a href="${externalLink(item.benchmark.source)}" target="_blank" rel="noopener noreferrer">${html(item.name)} benchmark source</a></p>`).join('')}`;
  }
  function populate() {
    const options=catalog.filter(item=>item.category===form.elements.category.value);
    form.elements.first.innerHTML=optionList(options);
    form.elements.second.innerHTML=optionList(options,options[1]?.id);
    update();
  }
  form.elements.category.onchange=populate;
  form.elements.first.onchange=update;form.elements.second.onchange=update;
  populate();
}
function renderUpgrades(content) {
  content.innerHTML=`<form class="feature-form"><label>Current part <select name="current">${optionList(catalog)}</select></label>
    <label>Upgrade budget (USD) <input name="budget" type="number" min="1" max="100000" step="1" value="350" required></label>
    <button>Find upgrade paths</button></form><div id="upgrade-results"></div>`;
  const form=content.querySelector('form');
  form.onsubmit=event=>{
    event.preventDefault();
    const current=part(form.elements.current.value),budget=Number(form.elements.budget.value)*100;
    const options=catalog.filter(item=>item.category===current.category&&item.id!==current.id&&item.stock>0&&item.price<=budget);
    const result=content.querySelector('#upgrade-results');
    if(!options.length){result.textContent='No alternative in-stock parts fit this upgrade budget.';return;}
    result.innerHTML=options.map(item=>{
      const known=current.benchmark&&item.benchmark&&current.benchmark.name===item.benchmark.name;
      const gain=known?(item.benchmark.score/current.benchmark.score-1)*100:null;
      const configuration={...build,[item.category]:item.id};
      const checks=buildWarnings(Object.values(configuration).map(part).filter(Boolean));
      const cpuChange=item.category==='CPU'&&item.socket!==current.socket;
      const warning=checks.join(' ')||(cpuChange?'This socket change also requires a matching motherboard.':'Verify this part against your full system before buying.');
      return `<article class="preset"><h3>${html(item.name)}</h3><strong>${money(item.price)}</strong>
        <p>${gain===null?'An alternative catalog part. Performance improvement needs matching benchmark data.':html(item.benchmark.name)+': '+gain.toFixed(1)+'% score change.'}</p>
        <p>${html(warning)}</p><button data-detail="${item.id}">Review part</button></article>`;
    }).join('');
  };
}
async function renderDeals(content) {
  const automatic=priceProductId!==null;
  const selected=priceProductId;
  priceProductId=null;
  content.innerHTML=`<p>Search retailer listings and check the advertised price for your selected part.</p>
    <form class="feature-form" id="internet-prices"><label>Catalog part <select name="product">${optionList(catalog,selected)}</select></label>
    <button class="primary">Search internet prices</button></form>
    <p role="status" aria-live="polite"></p><div id="internet-results"></div>
    <div id="retailer-offers"></div><div id="retailer-links"></div>
    <details><summary>Check a specific retailer URL</summary>
    <form class="feature-form" id="manual-price">
    <label>Retailer product URL <input name="url" type="url" placeholder="https://www.newegg.com/…" required></label>
    <button>Check this page</button></form></details>`;
  const form=content.querySelector('#internet-prices'),manual=content.querySelector('#manual-price');
  const status=content.querySelector('[role=status]');
  async function update() {
    const item=part(form.elements.product.value);
    if(!item)return;
    content.querySelector('#retailer-links').innerHTML=`<p>Search retailers directly</p><div class="product-actions">
      <a target="_blank" rel="noopener noreferrer" href="https://www.newegg.com/p/pl?d=${encodeURIComponent(item.name)}">Newegg</a>
      <a target="_blank" rel="noopener noreferrer" href="https://www.bestbuy.com/site/searchpage.jsp?st=${encodeURIComponent(item.name)}">Best Buy</a>
      <a target="_blank" rel="noopener noreferrer" href="https://www.microcenter.com/search/search_results.aspx?Ntt=${encodeURIComponent(item.name)}">Micro Center</a>
      <a target="_blank" rel="noopener noreferrer" href="https://www.bhphotovideo.com/c/search?q=${encodeURIComponent(item.name)}&sts=ma">B&H</a></div>`;
    try {
      const {offers}=await commerceApi('offers?product='+item.id);
      if(!content.isConnected||Number(form.elements.product.value)!==item.id)return;
      content.querySelector('#retailer-offers').innerHTML=offers.length?`<details><summary>Previously checked offers</summary>${offers.filter(offer=>externalLink(offer.url)).map(offer=>`<article class="review"><a href="${externalLink(offer.url)}" target="_blank" rel="noopener noreferrer">${html(offer.name)}</a><strong> ${money(offer.price)}</strong>
        <p>Checked ${new Date(offer.checked_at).toLocaleString()}. Confirm current price at the retailer.</p></article>`).join('')}</details>`:'';
    }catch(error){status.textContent=error.message;}
  }
  async function search() {
    const id=Number(form.elements.product.value),item=part(id);
    if(!item)return;
    form.elements.product.disabled=true;
    const button=form.querySelector('button');button.disabled=true;
    manual.querySelector('button').disabled=true;
    const output=content.querySelector('#internet-results');
    output.replaceChildren();
    status.textContent='Searching the internet and checking retailer pages…';
    try {
      const result=await commerceApi('offers/search',{product_id:id});
      if(!content.isConnected)return;
      status.textContent=result.message;
      output.innerHTML=`<p>BuildWise catalog price <strong>${money(result.catalog_price)}</strong> · Search ${new Date(result.searched_at).toLocaleString()}${result.cached?' · Recent cached search':''}</p>
        ${result.offers.filter(offer=>externalLink(offer.url)).map(offer=>`<article class="preset"><h3>${html(offer.retailer)}</h3>
        <p>${html(offer.name)}</p><strong>${money(offer.price)}</strong>
        <p>${offer.cheaper?'Part price is '+money(offer.savings)+' lower than the catalog.':'This part price is '+money(Math.max(0,-offer.savings))+' above the catalog.'}</p>
        <p>${html(offer.availability||'Confirm availability')} · Check shipping, tax, and condition.</p>
        <a href="${externalLink(offer.url)}" target="_blank" rel="noopener noreferrer">View retailer offer</a></article>`).join('')}
        ${result.checks.some(check=>check.status==='unavailable')?`<details><summary>Pages we could not price-check</summary>${result.checks.filter(check=>check.status==='unavailable'&&externalLink(check.url)).map(check=>`<p><a href="${externalLink(check.url)}" target="_blank" rel="noopener noreferrer">${html(check.retailer)}</a> — ${html(check.reason)}</p>`).join('')}</details>`:''}`;
    }catch(error){if(content.isConnected)status.textContent=error.message;}
    finally {
      button.disabled=false;form.elements.product.disabled=false;manual.querySelector('button').disabled=false;
    }
  }
  form.elements.product.onchange=()=>{
    content.querySelector('#internet-results').replaceChildren();status.textContent='';update();
  };
  form.onsubmit=event=>{event.preventDefault();search();};
  manual.onsubmit=async event=>{
    event.preventDefault();const button=manual.querySelector('button');button.disabled=true;status.textContent='Checking retailer page…';
    try {
      await commerceApi('offers/check',{product_id:Number(form.elements.product.value),url:manual.elements.url.value});
      status.textContent='Retailer price saved.';await update();
    }catch(error){status.textContent=error.message;}finally{button.disabled=false;}
  };
  await update();
  if(automatic&&content.isConnected)await search();
}
async function renderProfile(content) {
  const profile=await commerceApi('profile');
  content.innerHTML=`<p>${html(profile.email)}</p><form class="feature-form"><label>Display name <input name="display_name" maxlength="80" value="${html(profile.display_name)}"></label>
    <label class="check-label"><input name="email_alerts" type="checkbox" ${profile.email_alerts?'checked':''}> Email me payment confirmations and requested alert tests</label>
    <p>${profile.email_configured?'Email delivery is connected.':'Email delivery awaits the store owner’s provider configuration. In-app notifications are available.'}</p>
    <button>Save profile</button><p role="status"></p></form>`;
  const form=content.querySelector('form');
  form.onsubmit=async event=>{
    event.preventDefault();
    try {
      await commerceApi('profile',{display_name:form.elements.display_name.value,email_alerts:form.elements.email_alerts.checked});
      featureMessage(content,'Profile saved.');
    }catch(error){featureMessage(content,error.message);}
  };
}
async function renderNotifications(content) {
  const {notifications}=await commerceApi('notifications');
  content.innerHTML=`<div class="product-actions"><button id="notifications-read">Mark all read</button><button id="notifications-test">Send test alert</button></div>
    <p role="status"></p>${notifications.length?notifications.map(item=>`<article class="review"><strong>${item.seen?'Read':'New'}</strong><p>${html(item.message)}</p><small>${new Date(item.created_at).toLocaleString()}</small></article>`).join(''):'<p>No notifications yet. Payment confirmations appear here.</p>'}`;
  content.querySelector('#notifications-read').onclick=async()=>{
    try{await commerceApi('notifications/read',{});if(content.isConnected)renderNotifications(content);}catch(error){featureMessage(content,error.message);}
  };
  content.querySelector('#notifications-test').onclick=async()=>{
    try{await commerceApi('notifications/test',{});if(content.isConnected)renderNotifications(content);}catch(error){featureMessage(content,error.message);}
  };
}
async function renderAdmin(content) {
  const {counts,products,email_configured}=await commerceApi('admin');
  content.innerHTML=`<div class="admin-stats"><strong>${counts.accounts} accounts</strong><strong>${counts.orders} orders</strong><strong>${counts.paid_orders} paid test orders</strong><strong>${money(counts.paid_total)} test total</strong></div>
    <p>${email_configured?'Email provider connected.':'Email provider setup required for email delivery.'}</p>
    <form class="feature-form" id="admin-product"><h3>Product editor</h3><input name="id" type="hidden">
    <label>Product name <input name="name" maxlength="120" required></label>
    <label>Category <select name="category">${categories.map(key=>`<option>${key}</option>`).join('')}</select></label>
    <label>Price (USD) <input name="price" type="number" min="0" step=".01" required></label>
    <label>Stock <input name="stock" type="number" min="0" step="1" required></label>
    <label>CPU / board socket <input name="socket" maxlength="40"></label><label>RAM / board memory <input name="memory" maxlength="40"></label>
    <label>Description <textarea name="description" maxlength="1000" required></textarea></label>
    <label class="check-label"><input name="active" type="checkbox" checked> Active listing</label>
    <details><summary>Measured benchmark (optional)</summary><label>Test name and version <input name="benchmark_name" maxlength="80"></label>
      <label>Score <input name="benchmark_score" type="number" min=".01" step="any"></label><label>Source URL <input name="benchmark_source" type="url"></label></details>
    <div class="product-actions"><button>Save product</button><button type="reset">New product</button></div><p role="status"></p></form>
    <h3>Catalog inventory</h3>${products.map(item=>`<div class="panel-line"><span>${html(item.name)} · ${money(item.price)} · ${item.stock} in stock ${item.active?'':'· Hidden'}</span><button data-edit-product="${item.id}">Edit</button></div>`).join('')}`;
  const form=content.querySelector('form');
  form.onreset=()=>{form.elements.id.value='';};
  content.querySelectorAll('[data-edit-product]').forEach(button=>button.onclick=()=>{
    const item=products.find(product=>product.id===Number(button.dataset.editProduct));
    for(const key of ['id','name','category','stock','description','socket','memory'])form.elements[key].value=item[key]??'';
    form.elements.price.value=(item.price/100).toFixed(2);form.elements.active.checked=item.active;
    form.elements.benchmark_name.value=item.benchmark?.name||'';
    form.elements.benchmark_score.value=item.benchmark?.score||'';
    form.elements.benchmark_source.value=item.benchmark?.source||'';
    form.scrollIntoView({block:'start'});
  });
  form.onsubmit=async event=>{
    event.preventDefault();
    const data=Object.fromEntries(new FormData(form));
    data.id=data.id?Number(data.id):undefined;data.price=Math.round(Number(data.price)*100);data.stock=Number(data.stock);
    data.active=form.elements.active.checked;
    if(data.benchmark_name||data.benchmark_score||data.benchmark_source)
      data.benchmark={name:data.benchmark_name,score:Number(data.benchmark_score),source:data.benchmark_source};
    const button=form.querySelector('button');button.disabled=true;
    try {
      await commerceApi('admin/product',data);
      catalog=(await commerceApi('catalog')).products;renderCatalog();
      if(content.isConnected){await renderAdmin(content);featureMessage(content,'Product saved. Catalog, AI and checkout use the updated data.');}
    }catch(error){featureMessage(content,error.message);button.disabled=false;}
  };
}
