const hosts=['www.newegg.com','www.bestbuy.com','www.microcenter.com','www.bhphotovideo.com'];
function allowed(value) {
  const url=new URL(value);
  if (url.protocol!=='https:' || !hosts.includes(url.hostname) || url.port || url.username || url.password)
    throw Error('Use a supported retailer product page from Newegg, Best Buy, Micro Center, or B&H.');
  return url;
}
async function boundedText(response,limit) {
  if (!response.ok) throw Error('Retailer returned HTTP '+response.status+'.');
  const reader=response.body.getReader(),decoder=new TextDecoder();
  let text='',size=0;
  for (;;) {
    const {value,done}=await reader.read();
    if (done) return text+decoder.decode();
    size+=value.length;
    if (size>limit) {await reader.cancel();throw Error('Retailer page was too large.');}
    text+=decoder.decode(value,{stream:true});
  }
}
export function extractOffer(markup) {
  const scripts=[...markup.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  function find(value) {
    if (!value || typeof value!=='object') return null;
    if (Array.isArray(value)) {
      for (const child of value) {const result=find(child);if(result)return result;}
      return null;
    }
    const types=Array.isArray(value['@type'])?value['@type']:[value['@type']];
    if (types.includes('Product') && typeof value.name==='string') {
      const offers=Array.isArray(value.offers)?value.offers:[value.offers];
      const eligible=offers.filter(offer=>{
        if (!offer || offer['@type']==='AggregateOffer') return false;
        const condition=String(offer.itemCondition||value.itemCondition||'');
        const availability=String(offer.availability||'');
        return !/UsedCondition|RefurbishedCondition|DamagedCondition/i.test(condition) &&
          !/OutOfStock|SoldOut|Discontinued|PreOrder|BackOrder/i.test(availability);
      }).map(offer=>({offer,price:Number(offer.price)}))
        .filter(item=>item.offer.priceCurrency==='USD'&&Number.isFinite(item.price)&&item.price>0&&item.price<=100000)
        .sort((a,b)=>a.price-b.price);
      if (eligible.length) {
        const {offer,price}=eligible[0];
        return {name:value.name.slice(0,200),price:Math.round(price*100),currency:'USD',
          availability:offer.availability?'Reported available':'Confirm availability',
          condition:offer.itemCondition||value.itemCondition||'Confirm condition'};
      }
    }
    if (value['@graph']) return find(value['@graph']);
    return null;
  }
  for (const script of scripts) {
    try {const result=find(JSON.parse(script[1]));if(result)return result;} catch {}
  }
  throw Error('No public USD product offer was found. The retailer may require its browser interface.');
}
export async function scrapeOffer(value) {
  const url=allowed(value);
  const headers={'User-Agent':'BuildWisePriceChecker/1.0','Accept':'text/html,application/ld+json'};
  const robots=await fetch(url.origin+'/robots.txt',{headers,redirect:'error',signal:AbortSignal.timeout(8000)});
  if (robots.status!==404) {
    const text=await boundedText(robots,100000);
    let applies=false;
    for (const raw of text.split('\n')) {
      const line=raw.split('#')[0].trim(),index=line.indexOf(':');
      const key=line.slice(0,index).trim().toLowerCase(),rule=line.slice(index+1).trim();
      if(key==='user-agent')applies=rule==='*'||rule.toLowerCase().includes('buildwise');
      if(applies&&key==='disallow'&&rule&&url.pathname.startsWith(rule.replace(/\*.*$/,'')))
        throw Error('This retailer restricts automated access to that page. Use its shopping link.');
    }
  }
  const response=await fetch(url.href,{headers,redirect:'error',signal:AbortSignal.timeout(10000)});
  if (!response.headers.get('Content-Type')?.includes('text/html'))throw Error('Use a retailer HTML product page.');
  const offer=extractOffer(await boundedText(response,1500000));
  return {...offer,url:url.href,checked_at:Date.now()};
}

export function modelMatches(product,title) {
  if (typeof title!=='string' || /\b(refurbished|renewed|used|open[ -]?box|bundle|combo|waterblock|water block|replacement fan)\b/i.test(title)) return false;
  const normalize=value=>value.toLowerCase().replace(/[^a-z0-9]/g,'');
  const text=normalize(title);
  const titleTokens=title.toLowerCase().match(/[a-z0-9]+/g)||[];
  const words=product.name.toLowerCase().match(/[a-z0-9]+/g)||[];
  const numericModels=words.filter(word=>/\d/.test(word)&&word.length>=3);
  const joinedTokens=new Set([...titleTokens,...titleTokens.slice(0,-1).map((word,index)=>word+titleTokens[index+1])]);
  if (!words.filter(word=>!numericModels.includes(word)).every(word=>text.includes(word)) ||
      !numericModels.every(word=>joinedTokens.has(word))) return false;
  if(product.memory==='DDR5' && /\b(DDR4|D4)\b/i.test(title))return false;
  if(product.category==='Storage' && /\bplus\b/i.test(title) && !/\bplus\b/i.test(product.name))return false;
  // A Ti/Super/XT/XTX model is a distinct graphics card.
  if(product.category==='GPU') {
    const suffix=title.match(/(?:RTX|RX)\s*\d+\s*(Ti|Super|XTX|XT)\b/i)?.[1];
    if(suffix&&!new RegExp('\\b'+suffix+'\\b','i').test(product.name))return false;
  }
  return true;
}
function retailerName(value) {
  return new URL(value).hostname.replace(/^www\./,'');
}
export async function discoverOffers(product,env) {
  if (!env.BRAVE_SEARCH_API_KEY) {
    const error=new Error('Automatic internet search is awaiting store setup. You can check a retailer URL below.');
    error.code='search_not_configured';
    throw error;
  }
  const query='"'+product.name+'" ('+hosts.map(host=>'site:'+host).join(' OR ')+')';
  const endpoint=new URL('https://api.search.brave.com/res/v1/web/search');
  endpoint.search=new URLSearchParams({q:query,count:'12',country:'US',search_lang:'en',safesearch:'moderate'}).toString();
  const response=await fetch(endpoint.href,{
    headers:{Accept:'application/json','X-Subscription-Token':env.BRAVE_SEARCH_API_KEY},
    redirect:'error',signal:AbortSignal.timeout(10000)
  });
  if(!response.ok)throw Error('The internet search provider is unavailable or its search allowance has been reached.');
  let results;
  try {results=JSON.parse(await boundedText(response,1000000)).web?.results;}
  catch {throw Error('The search provider returned an unreadable result. Try again later.');}
  if(!Array.isArray(results))results=[];
  const candidates=[];
  for(const result of results) {
    try {
      const url=allowed(result.url);
      url.hash='';
      if(!modelMatches(product,result.title))continue;
      if(candidates.some(candidate=>candidate.url===url.href))continue;
      // Cap each retailer to two listings so one store cannot fill the entire search.
      if(candidates.filter(candidate=>retailerName(candidate.url)===url.hostname.replace(/^www\./,'')).length>=2)continue;
      candidates.push({url:url.href,title:result.title});
      if(candidates.length>=6)break;
    }catch{}
  }
  const offers=[],checks=[];
  // Two requests at a time keeps retailer checks within the Worker request budget.
  for(let index=0;index<candidates.length;index+=2) {
    await Promise.all(candidates.slice(index,index+2).map(async candidate=>{
      try {
        const offer=await scrapeOffer(candidate.url);
        if(!modelMatches(product,offer.name))throw Error('The product page did not match the selected model.');
        offers.push({...offer,retailer:retailerName(offer.url),savings:product.price-offer.price,cheaper:offer.price<product.price});
        checks.push({retailer:retailerName(candidate.url),url:candidate.url,status:'checked'});
      }catch(error){
        checks.push({retailer:retailerName(candidate.url),url:candidate.url,status:'unavailable',reason:error.message});
      }
    }));
  }
  offers.sort((a,b)=>a.price-b.price);
  return {
    product_id:product.id,product_name:product.name,catalog_price:product.price,
    searched_at:Date.now(),offers,checks,
    message:!candidates.length?'No matching supported retailer pages were found.':
      !offers.length?'Retailer pages could not be price-checked. Open the listed sources to check them directly.':
      offers.some(offer=>offer.cheaper)?'Found a lower advertised part price. Compare shipping, tax, condition, and stock at the retailer.':
      'The pages checked did not show a lower advertised part price.'
  };
}
