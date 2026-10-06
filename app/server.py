"""BuildWise Sprint 2. Python 3.10+ standard library; no package installation needed."""
import argparse, hashlib, hmac, html, json, os, secrets, sqlite3, time
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

ROOT = Path(__file__).resolve().parent
DB = Path(os.environ.get('BUILDWISE_DB', str(ROOT / 'buildwise.sqlite3')))
CATEGORIES = ['CPU', 'Motherboard', 'RAM', 'GPU', 'Storage', 'PSU', 'Case']
def connection():
    c = sqlite3.connect(DB, timeout=15)
    c.row_factory = sqlite3.Row
    c.execute('PRAGMA foreign_keys=ON')
    return c
def password_hash(password):
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac('sha256', password.encode(), bytes.fromhex(salt), 260000).hex()
    return salt + ':' + digest
def password_ok(password, stored):
    salt, digest = stored.split(':')
    actual = hashlib.pbkdf2_hmac('sha256', password.encode(), bytes.fromhex(salt), 260000).hex()
    return hmac.compare_digest(digest, actual)
def initialize():
    DB.parent.mkdir(parents=True, exist_ok=True)
    with connection() as c:
        c.executescript((ROOT / 'schema.sql').read_text())
        if not c.execute('SELECT 1 FROM products').fetchone():
            products = [
             ('AMD Ryzen 5 7600','CPU',18900,12,'AM5',None,'6 cores / 12 threads. Demo inventory.'),
             ('Intel Core i5-14400F','CPU',17900,10,'LGA1700',None,'10 cores. Demo inventory.'),
             ('MSI B650 Gaming Plus','Motherboard',15900,8,'AM5','DDR5','ATX motherboard for AM5 processors.'),
             ('ASUS B760 Plus','Motherboard',14900,9,'LGA1700','DDR5','ATX motherboard for Intel LGA1700.'),
             ('Corsair Vengeance 32GB DDR5','RAM',8900,20,None,'DDR5','2 x 16GB memory kit.'),
             ('Kingston Fury 16GB DDR4','RAM',3900,20,None,'DDR4','DDR4 memory; incompatible with demo DDR5 boards.'),
             ('NVIDIA GeForce RTX 4060','GPU',29900,6,None,None,'8GB graphics card.'),
             ('AMD Radeon RX 7600','GPU',25900,7,None,None,'8GB graphics card.'),
             ('Samsung 990 EVO 1TB','Storage',7900,18,None,None,'M.2 NVMe solid state drive.'),
             ('Corsair RM750e','PSU',9900,12,None,None,'750W power supply. Wattage verification deferred.'),
             ('NZXT H5 Flow','Case',8900,10,None,None,'ATX tower. Physical clearance verification deferred.')]
            c.executemany('INSERT INTO products(name,category,price_cents,stock,socket,memory_type,description) VALUES(?,?,?,?,?,?,?)', products)
        # Demo-only account. Ordinary registration always creates a customer.
        for name,email,role in [('Demo Customer','customer@buildwise.test','customer'),('Demo Administrator','admin@buildwise.test','admin')]:
            c.execute('INSERT OR IGNORE INTO users(name,email,password_hash,role) VALUES(?,?,?,?)', (name,email,password_hash('BuildWise!2026'),role))

def compatibility(items):
    parts = {i['category']: i for i in items}
    warnings = []
    cpu, board, ram = (parts.get(k) for k in ['CPU','Motherboard','RAM'])
    if cpu and board and cpu['socket'] != board['socket']:
        warnings.append('CPU socket does not match the motherboard socket.')
    if board and ram and board['memory_type'] != ram['memory_type']:
        warnings.append('RAM type does not match the motherboard memory type.')
    return warnings

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass
    def respond(self, data, status=200, cookie=None):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header('Content-Type','application/json; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        if cookie: self.send_header('Set-Cookie',cookie)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers(); self.wfile.write(body)
    def session(self, c):
        cookies = SimpleCookie()
        try: cookies.load(self.headers.get('Cookie',''))
        except Exception: return None
        token = cookies.get('bw_session')
        if not token: return None
        return c.execute('SELECT s.*,u.name,u.email,u.role FROM sessions s LEFT JOIN users u ON u.id=s.user_id WHERE token_hash=? AND expires_at>?',
             (hashlib.sha256(token.value.encode()).hexdigest(),int(time.time()))).fetchone()
    def new_session(self,c,user_id=None,old=None):
        if old: c.execute('DELETE FROM sessions WHERE token_hash=?',(old['token_hash'],))
        token, csrf = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
        c.execute('INSERT INTO sessions VALUES(?,?,?,?)',(hashlib.sha256(token.encode()).hexdigest(),user_id,csrf,int(time.time())+7200))
        secure = '; Secure' if os.environ.get('BUILDWISE_SECURE_COOKIE') == '1' else ''
        return csrf, f'bw_session={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=7200{secure}'
    def do_GET(self):
        parsed = urlparse(self.path); path = parsed.path
        if path == '/':
            body=(ROOT / 'index.html').read_bytes(); self.send_response(200)
            self.send_header('Content-Type','text/html; charset=utf-8')
            self.send_header('Content-Length',str(len(body)))
            self.send_header('X-Content-Type-Options','nosniff')
            self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'")
            self.end_headers(); self.wfile.write(body); return
        with connection() as c:
            s = self.session(c)
            if path == '/api/session':
                cookie=None
                if not s: csrf,cookie=self.new_session(c)
                else: csrf=s['csrf_token']
                user={k:s[k] for k in ['name','email','role','user_id']} if s and s['user_id'] else None
                self.respond({'user':user,'csrf':csrf},cookie=cookie); return
            if path == '/api/products':
                q=parse_qs(parsed.query); search=q.get('q',[''])[0][:100]; cat=q.get('category',[''])[0]
                rows=c.execute("SELECT * FROM products WHERE active=1 AND (name LIKE ? OR description LIKE ?) AND (?='' OR category=?) ORDER BY category,id",('%'+search+'%','%'+search+'%',cat,cat)).fetchall()
                self.respond({'products':[dict(r) for r in rows]}); return
            if not s or not s['user_id']: self.respond({'error':'Please sign in.'},401); return
            uid=s['user_id']
            if path == '/api/builds':
                builds=[]
                for b in c.execute('SELECT * FROM builds WHERE user_id=? ORDER BY id DESC',(uid,)).fetchall():
                    items=[dict(r) for r in c.execute('SELECT p.* FROM build_items bi JOIN products p ON p.id=bi.product_id WHERE bi.build_id=?',(b['id'],)).fetchall()]
                    builds.append({**dict(b),'items':items,'total_cents':sum(i['price_cents'] for i in items),'warnings':compatibility(items)})
                self.respond({'builds':builds}); return
            if path == '/api/cart':
                items=[dict(r) for r in c.execute('SELECT p.*,ci.quantity FROM cart_items ci JOIN products p ON p.id=ci.product_id WHERE ci.user_id=?',(uid,)).fetchall()]
                self.respond({'items':items,'total_cents':sum(r['quantity']*r['price_cents'] for r in items)}); return
            if path == '/api/admin/products':
                if s['role']!='admin': self.respond({'error':'Administrator access required.'},403); return
                self.respond({'products':[dict(r) for r in c.execute('SELECT * FROM products ORDER BY id')]}); return
            self.respond({'error':'Page not found.'},404)
    def do_POST(self):
        try:
            size=int(self.headers.get('Content-Length',0))
            if size>20000: self.respond({'error':'Request too large.'},413); return
            data=json.loads(self.rfile.read(size) or b'{}')
            if not isinstance(data,dict): raise ValueError('Expected a JSON object.')
            path=urlparse(self.path).path
            with connection() as c:
                s=self.session(c)
                if not s or not hmac.compare_digest(self.headers.get('X-CSRF-Token',''),s['csrf_token']):
                    self.respond({'error':'Session expired. Reload the page.'},403); return
                if path in ['/api/register','/api/login']:
                    email=str(data.get('email','')).strip().lower(); password=str(data.get('password',''))
                    if len(email)>254 or '@' not in email or '.' not in email.split('@')[-1]: raise ValueError('Enter a valid email address.')
                    if path=='/api/register':
                        name=str(data.get('name','')).strip()
                        if not 2<=len(name)<=80: raise ValueError('Name must contain 2–80 characters.')
                        if not 10<=len(password)<=128: raise ValueError('Password must contain 10–128 characters.')
                        if c.execute('SELECT 1 FROM users WHERE email=?',(email,)).fetchone():
                            self.respond({'error':'This email is already registered.'},409); return
                        uid=c.execute('INSERT INTO users(name,email,password_hash) VALUES(?,?,?)',(name,email,password_hash(password))).lastrowid
                    else:
                        user=c.execute('SELECT * FROM users WHERE email=?',(email,)).fetchone()
                        if not user or not password_ok(password,user['password_hash']):
                            self.respond({'error':'Email or password is incorrect.'},401); return
                        uid=user['id']
                    csrf,cookie=self.new_session(c,uid,s)
                    self.respond({'ok':True,'csrf':csrf},cookie=cookie); return
                if path=='/api/logout':
                    csrf,cookie=self.new_session(c,None,s)
                    self.respond({'ok':True,'csrf':csrf},cookie=cookie); return
                if not s['user_id']: self.respond({'error':'Please sign in.'},401); return
                uid=s['user_id']
                if path=='/api/builds':
                    name=str(data.get('name','')).strip()
                    if not 1<=len(name)<=80: raise ValueError('Build name must contain 1–80 characters.')
                    ids=data.get('product_ids',[])
                    if not isinstance(ids,list) or not 1<=len(ids)<=7: raise ValueError('Choose 1–7 components.')
                    items=[]
                    for pid in ids:
                        row=c.execute('SELECT * FROM products WHERE id=? AND active=1',(int(pid),)).fetchone()
                        if not row: raise ValueError('A selected product is unavailable.')
                        items.append(dict(row))
                    if len({i['category'] for i in items})!=len(items): raise ValueError('Choose only one component per category.')
                    warnings=compatibility(items)
                    if warnings: raise ValueError(' '.join(warnings))
                    bid=c.execute('INSERT INTO builds(user_id,name) VALUES(?,?)',(uid,name)).lastrowid
                    c.executemany('INSERT INTO build_items VALUES(?,?,?)',[(bid,i['id'],i['category']) for i in items])
                    self.respond({'ok':True,'build_id':bid},201); return
                if path=='/api/builds/delete':
                    cur=c.execute('DELETE FROM builds WHERE id=? AND user_id=?',(int(data['id']),uid))
                    if not cur.rowcount: self.respond({'error':'Build not found.'},404); return
                    self.respond({'ok':True}); return
                if path=='/api/cart':
                    pid,qty=int(data['product_id']),int(data.get('quantity',1))
                    p=c.execute('SELECT * FROM products WHERE id=? AND active=1',(pid,)).fetchone()
                    if not p: raise ValueError('Product is unavailable.')
                    if qty==0: c.execute('DELETE FROM cart_items WHERE user_id=? AND product_id=?',(uid,pid))
                    else:
                        if not 1<=qty<=min(10,p['stock']): raise ValueError('Quantity exceeds stock or the 10-item limit.')
                        c.execute('INSERT INTO cart_items VALUES(?,?,?) ON CONFLICT(user_id,product_id) DO UPDATE SET quantity=excluded.quantity',(uid,pid,qty))
                    self.respond({'ok':True}); return
                if path=='/api/admin/products':
                    if s['role']!='admin': self.respond({'error':'Administrator access required.'},403); return
                    name=str(data.get('name','')).strip(); category=data.get('category')
                    price,stock=int(data['price_cents']),int(data['stock'])
                    if not 1<=len(name)<=120 or category not in CATEGORIES or not 0<=price<=10000000 or not 0<=stock<=100000: raise ValueError('Check product name, category, price and stock.')
                    values=(name,category,price,stock,str(data.get('socket',''))[:30] or None,str(data.get('memory_type',''))[:30] or None,str(data.get('description',''))[:1000])
                    if data.get('id'):
                        cur=c.execute('UPDATE products SET name=?,category=?,price_cents=?,stock=?,socket=?,memory_type=?,description=? WHERE id=?',(*values,int(data['id'])))
                        if not cur.rowcount: self.respond({'error':'Product not found.'},404); return
                    else: c.execute('INSERT INTO products(name,category,price_cents,stock,socket,memory_type,description) VALUES(?,?,?,?,?,?,?)',values)
                    self.respond({'ok':True}); return
                self.respond({'error':'Page not found.'},404)
        except (ValueError,KeyError,TypeError,json.JSONDecodeError) as e:
            self.respond({'error':str(e) or 'Invalid request.'},400)
        except sqlite3.IntegrityError:
            self.respond({'error':'The data conflicts with an existing record.'},409)

if __name__=='__main__':
    parser=argparse.ArgumentParser(); parser.add_argument('--port',type=int,default=8000); parser.add_argument('--host',default='127.0.0.1'); parser.add_argument('--init-only',action='store_true')
    args=parser.parse_args(); initialize()
    if not args.init_only:
        print(f'BuildWise running at http://{args.host}:{args.port}',flush=True)
        ThreadingHTTPServer((args.host,args.port),Handler).serve_forever()
