const hosts=['www.newegg.com','www.bestbuy.com','www.microcenter.com'];
function allowed(value) {
  const url=new URL(value);
  if (url.protocol!=='https:' || !hosts.includes(url.hostname) || url.port || url.username || url.password)
    throw Error('Use an HTTPS product page from Newegg, Best Buy, or Micro Center.');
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
      const offer=Array.isArray(value.offers)?value.offers[0]:value.offers;
      const price=Number(offer?.price??offer?.lowPrice);
      if (offer?.priceCurrency==='USD' && Number.isFinite(price) && price>0 && price<=100000)
        return {name:value.name.slice(0,200),price:Math.round(price*100),currency:'USD'};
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
