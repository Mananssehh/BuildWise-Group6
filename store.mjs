import seed from './public/catalog.json' with {type:'json'};

import benchmarks from './benchmarks.json' with {type:'json'};

const ready = new WeakMap();
export const categories = ['CPU','Motherboard','RAM','GPU','Storage','PSU','Case'];
export async function initializeStore(db) {
  if (!db) throw Error('Database binding is missing.');
  if (!ready.has(db)) {
    const initialization = (async () => {
      await db.batch([
        db.prepare('CREATE TABLE IF NOT EXISTS products (id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, updated_at INTEGER NOT NULL)'),
        db.prepare('CREATE TABLE IF NOT EXISTS reviews (product_id INTEGER NOT NULL, account_id TEXT NOT NULL, rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5), body TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(product_id,account_id))'),
        db.prepare('CREATE TABLE IF NOT EXISTS preferences (account_id TEXT PRIMARY KEY, display_name TEXT NOT NULL DEFAULT "", email_alerts INTEGER NOT NULL DEFAULT 0)'),
        db.prepare('CREATE TABLE IF NOT EXISTS notifications (id TEXT PRIMARY KEY, account_id TEXT NOT NULL, message TEXT NOT NULL, seen INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL)'),
        db.prepare('CREATE TABLE IF NOT EXISTS email_outbox (id TEXT PRIMARY KEY, account_id TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL, sent_at INTEGER, created_at INTEGER NOT NULL)'),
        db.prepare('CREATE TABLE IF NOT EXISTS retailer_offers (product_id INTEGER NOT NULL, url TEXT NOT NULL, name TEXT NOT NULL, price INTEGER NOT NULL, currency TEXT NOT NULL, checked_at INTEGER NOT NULL, PRIMARY KEY(product_id,url))')
      ]);
      await db.batch(seed.map(part => db.prepare('INSERT OR IGNORE INTO products(id,data,updated_at) VALUES(?,?,?)')
        .bind(part.id,JSON.stringify(part),Date.now())));
    })().catch(error => {ready.delete(db);throw error;});
    ready.set(db,initialization);
  }
  await ready.get(db);
}
export async function getCatalog(db, includeInactive = false) {
  await initializeStore(db);
  const {results} = await db.prepare('SELECT id,data,active FROM products WHERE active=1 OR ?=1 ORDER BY id').bind(includeInactive?1:0).all();
  return results.map(row => {
    const part=JSON.parse(row.data);
    if (!Object.hasOwn(part,'benchmark') && benchmarks[part.name]) part.benchmark=benchmarks[part.name];
    return {...part,id:row.id,active:!!row.active};
  });
}
export function validateProduct(data) {
  if (!data || typeof data.name!=='string' || !data.name.trim() || data.name.length>120 ||
      !categories.includes(data.category) || !Number.isInteger(data.price) || data.price<0 || data.price>10000000 ||
      !Number.isInteger(data.stock) || data.stock<0 || data.stock>100000 ||
      typeof data.description!=='string' || data.description.length>1000) throw Error('Check product name, category, price, stock, and description.');
  const part = {name:data.name.trim(),category:data.category,price:data.price,stock:data.stock,description:data.description};
  for (const key of ['socket','memory']) {
    if (data[key]!==null && data[key]!==undefined && (typeof data[key]!=='string' || data[key].length>40)) throw Error('Invalid compatibility field.');
    part[key]=data[key]||null;
  }
  part.benchmark=null;
  if (data.benchmark) {
    const value=data.benchmark;
    if (typeof value.name!=='string' || value.name.length>80 || !value.name.trim() ||
        !Number.isFinite(value.score) || value.score<=0 ||
        typeof value.source!=='string' || !value.source.startsWith('https://') || value.source.length>500)
      throw Error('Benchmark needs a name, positive score, and HTTPS source.');
    part.benchmark={name:value.name.trim(),score:value.score,source:value.source};
  }
  return part;
}
export function adminAccount(account,env) {
  return !!account && (env.ADMIN_EMAILS||'').split(',').map(email=>email.trim().toLowerCase()).includes(account.email);
}
export async function createNotification(db,accountId,id,message) {
  await db.prepare('INSERT OR IGNORE INTO notifications VALUES(?,?,?,0,?)').bind(id,accountId,message,Date.now()).run();
}
export async function orderNotice(db,orderId) {
  const order=await db.prepare("SELECT account_id,amount FROM orders WHERE session_id=? AND status='paid'").bind(orderId).first();
  if (!order) return;
  const message='Your test payment of $'+(order.amount/100).toFixed(2)+' was confirmed.';
  await createNotification(db,order.account_id,'paid-'+orderId,message);
  await db.prepare('INSERT OR IGNORE INTO email_outbox(id,account_id,subject,body,created_at) VALUES(?,?,?,?,?)')
    .bind('paid-'+orderId,order.account_id,'BuildWise payment confirmation',message,Date.now()).run();
}
export async function deliverEmails(env) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return;
  const {results}=await env.DB.prepare(`SELECT o.*,a.email FROM email_outbox o JOIN accounts a ON a.id=o.account_id
    JOIN preferences p ON p.account_id=a.id WHERE o.sent_at IS NULL AND p.email_alerts=1 ORDER BY o.created_at LIMIT 10`).all();
  for (const mail of results) {
    const response=await fetch('https://api.resend.com/emails',{
      method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':mail.id},
      body:JSON.stringify({from:env.EMAIL_FROM,to:[mail.email],subject:mail.subject,text:mail.body}),
      signal:AbortSignal.timeout(10000)
    });
    if (!response.ok) throw Error('Email provider rejected delivery.');
    await env.DB.prepare('UPDATE email_outbox SET sent_at=? WHERE id=? AND sent_at IS NULL').bind(Date.now(),mail.id).run();
  }
}
