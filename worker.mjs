import {commerce} from './commerce.mjs';
import {getCatalog} from './store.mjs';
import {features} from './features.mjs';

const categories = ['CPU','Motherboard','RAM','GPU','Storage','PSU','Case'];
const uses = ['gaming','school','work','editing','general','unknown'];
const intentSchema = {
  type:'object',
  properties:{
    category:{type:'string',enum:['PC',...categories]},
    use:{type:'string',enum:uses},
    vendor:{type:'string',enum:['any','AMD','NVIDIA']},
    budget:{type:'integer',minimum:0,maximum:100000}
  },
  required:['category','use','vendor','budget'],
  additionalProperties:false
};
const dollars = cents => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100);
const respond = (data,status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}});

export function recommend(intent,catalog) {
  const {category,use,vendor} = intent;
  const budget = intent.budget * 100;
  const answer = (reply,parts=[],build=false) => ({
    reply, ids:parts.map(part=>part.id), total:parts.reduce((sum,part)=>sum+part.price,0), build
  });
  if (category==='PC' && use==='unknown' && !budget) return answer('What will you use the PC for most: gaming, editing, work, or school?');
  if (!budget) return answer('What’s the most you’d like to spend on the parts?');
  const inventory = catalog.filter(part=>part.stock>0).sort((a,b)=>a.price-b.price);
  const group = category => inventory.filter(part=>part.category===category &&
    (category!=='GPU' || vendor==='any' || part.name.includes(vendor)));
  if (category!=='PC') {
    const parts = group(category).filter(part=>part.price<=budget).slice(0,4);
    return answer(parts.length ? `Here are the in-stock ${category} options under ${dollars(budget)}. Want to adjust your budget or look at another part?` :
      `I couldn’t find an in-stock ${category} option under ${dollars(budget)}. What’s your next priority?`,parts);
  }
  const other = ['Storage','PSU','Case'].map(category=>group(category)[0]);
  const options = [];
  if (other.every(Boolean)) for (const board of group('Motherboard')) {
    const cpu=group('CPU').find(part=>part.socket && part.socket===board.socket);
    const ram=group('RAM').find(part=>part.memory && part.memory===board.memory);
    if (!cpu || !ram) continue;
    for (const gpu of group('GPU')) {
      const parts=[cpu,board,ram,gpu,...other];
      options.push({parts,total:parts.reduce((sum,part)=>sum+part.price,0),vendor:gpu.name.startsWith('NVIDIA')?'NVIDIA':'AMD'});
    }
  }
  options.sort((a,b)=>a.total-b.total);
  if (!options.length) return answer('The current catalog doesn’t have a complete build matching those preferences. Try a different GPU preference or shop for one part.');
  const affordable = options.filter(option=>option.total<=budget);
  if (!affordable.length) return answer(`The lowest-priced complete build matching those preferences is ${dollars(options[0].total)}. Want to raise the budget or start with one component?`);
  if (use==='unknown') return answer('That budget can cover a complete build in our catalog. What will you use the PC for most?');
  const preferred = ['gaming','editing'].includes(use) && vendor==='any' ? affordable.find(option=>option.vendor==='NVIDIA') : undefined;
  const chosen=preferred||affordable[0];
  return answer(`Here’s an in-stock ${use==='general'?'everyday':use} build for ${dollars(chosen.total)}. That leaves ${dollars(budget-chosen.total)} in your parts budget. The CPU socket and RAM type match the motherboard. Want to try a different graphics card or spend less?`,chosen.parts,true);
}

async function readChat(request) {
  const reader=request.body?.getReader();
  if (!reader) throw Error('Enter a message.');
  const decoder=new TextDecoder();
  let bytes=0, text='';
  for (;;) {
    const {value,done}=await reader.read();
    if (done) break;
    bytes+=value.byteLength;
    if (bytes>12000) { await reader.cancel(); throw Error('Conversation is too long.'); }
    text+=decoder.decode(value,{stream:true});
  }
  const messages=JSON.parse(text+decoder.decode()).messages;
  if (!Array.isArray(messages) || !messages.length || messages.length>11 || messages.length%2===0 ||
    messages.some((m,i)=>!m || m.role!==(i%2?'assistant':'user') || typeof m.content!=='string' || !m.content.trim() || m.content.length>600)) throw Error('Invalid conversation.');
  return messages.map(({role,content})=>({role,content}));
}

export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if (['/api/catalog','/api/profile','/api/reviews','/api/offers','/api/offers/check','/api/offers/search','/api/notifications','/api/notifications/read','/api/notifications/test','/api/admin','/api/admin/product'].includes(url.pathname)) return features(request,env);
    if (['/api/account','/api/account/login','/api/account/register','/api/account/logout','/api/orders','/api/checkout','/api/stripe/webhook'].includes(url.pathname)) return commerce(request,env);
    if (url.pathname!=='/api/assistant') return env.ASSETS.fetch(request);
    if (request.method!=='POST') return respond({error:'Use POST.'},405);
    if (request.headers.get('Origin')!==url.origin) return respond({error:'Open BuildWise to use the assistant.'},403);
    if (!env.AI) return respond({error:'The host needs to finish assistant setup.'},503);
    if (!(await env.ACCOUNT_LIMIT.limit({key:'ai:'+(request.headers.get('CF-Connecting-IP')||'local')})).success)
      return respond({error:'Too many requests. Try again in a minute.'},429);
    let messages;
    try { messages=await readChat(request); }
    catch { return respond({error:'Send a valid message under 600 characters.'},400); }
    try {
      const result=await env.AI.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {
        messages:[{role:'system',content:`Extract PC shopping preferences from the conversation. Output only a JSON object with category (PC or ${categories.join(', ')}), use (${uses.join(', ')}), vendor (any, AMD, NVIDIA), and budget (integer USD, 0 if unknown). Keep earlier preferences unless shopper changes them. A short reply such as "gaming", "970", or "NVIDIA instead" updates earlier preferences. Vendor refers only to explicit GPU vendor preference. Never invent a budget. Do not output markdown.`},...messages],
        response_format:{type:'json_schema',json_schema:intentSchema},max_tokens:180,temperature:0
      });
      const intent=typeof result.response==='string'?JSON.parse(result.response):result.response;
      if (!intent || !['PC',...categories].includes(intent.category) || !uses.includes(intent.use) ||
        !['any','AMD','NVIDIA'].includes(intent.vendor) || !Number.isInteger(intent.budget) ||
        intent.budget<0 || intent.budget>100000) throw Error('Invalid intent');
      return respond(recommend(intent,await getCatalog(env.DB)));
    } catch (error) {
      console.warn('BuildWise AI request failed', {name:error?.name, code:error?.code});
      return respond({error:'The model could not complete that request. Try again shortly or check the host’s AI quota.'},503);
    }
  }
};
