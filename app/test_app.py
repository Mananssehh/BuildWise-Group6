"""Integration tests run an isolated server and temporary database."""
import http.cookiejar, json, os, socket, sqlite3, subprocess, sys, tempfile, time, unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import build_opener, HTTPCookieProcessor, Request

class Client:
    def __init__(self,base):
        self.base=base; self.opener=build_opener(HTTPCookieProcessor(http.cookiejar.CookieJar())); self.csrf=''
        self.call('session')
    def call(self,path,data=None,csrf=True):
        headers={'Content-Type':'application/json'}
        if data is not None and csrf: headers['X-CSRF-Token']=self.csrf
        req=Request(self.base+'/api/'+path, data=json.dumps(data).encode() if data is not None else None,headers=headers)
        try:
            with self.opener.open(req) as r: status=r.status; result=json.load(r)
        except HTTPError as e: status=e.code; result=json.load(e)
        if 'csrf' in result: self.csrf=result['csrf']
        return status,result

class AppTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp=tempfile.TemporaryDirectory(); cls.db=Path(cls.temp.name)/'test.sqlite3'
        with socket.socket() as s: s.bind(('127.0.0.1',0)); port=s.getsockname()[1]
        cls.base=f'http://127.0.0.1:{port}'
        cls.proc=subprocess.Popen([sys.executable,str(Path(__file__).with_name('server.py')),'--port',str(port)],env={**os.environ,'BUILDWISE_DB':str(cls.db)},stdout=subprocess.DEVNULL)
        for _ in range(100):
            try: Client(cls.base); break
            except OSError: time.sleep(.05)
        else: raise RuntimeError('Server did not start')
    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate(); cls.proc.wait(); cls.temp.cleanup()
    def setUp(self):
        self.c=Client(self.base)
        email='u'+str(time.time_ns())+'@test.example'
        status,_=self.c.call('register',{'name':'Test Customer','email':email,'password':'StrongPass!123','role':'admin'})
        self.assertEqual(status,200)
    def test_registration_role_and_password_storage(self):
        _,s=self.c.call('session'); self.assertEqual(s['user']['role'],'customer')
        with sqlite3.connect(self.db) as db:
            stored=db.execute('SELECT password_hash FROM users WHERE email=?',(s['user']['email'],)).fetchone()[0]
        self.assertNotIn('StrongPass',stored); self.assertEqual(len(stored.split(':')[1]),64)
    def test_duplicate_registration(self):
        _,s=self.c.call('session')
        status,_=self.c.call('register',{'name':'Other','email':s['user']['email'],'password':'StrongPass!123'})
        self.assertEqual(status,409)
    def test_invalid_password_and_login(self):
        status,_=self.c.call('register',{'name':'Short','email':'short@test.example','password':'short'})
        self.assertEqual(status,400)
        status,_=self.c.call('login',{'email':'customer@buildwise.test','password':'wrong'})
        self.assertEqual(status,401)
        status,_=self.c.call('login',{'email':'customer@buildwise.test','password':'BuildWise!2026'})
        self.assertEqual(status,200)
    def test_logout_denies_private_data(self):
        self.c.call('logout',{}); status,_=self.c.call('builds'); self.assertEqual(status,401)
    def test_csrf_required(self):
        status,_=self.c.call('cart',{'product_id':1,'quantity':1},csrf=False); self.assertEqual(status,403)
    def test_catalog_filter_and_injection(self):
        _,r=self.c.call('products?category=CPU'); self.assertEqual(len(r['products']),2)
        _,r=self.c.call('products?q=%27%20OR%201%3D1--'); self.assertEqual(r['products'],[])
    def test_build_persistence_and_ownership(self):
        status,b=self.c.call('builds',{'name':'Test AMD','product_ids':[1,3,5]}); self.assertEqual(status,201)
        _,r=self.c.call('builds'); self.assertEqual(r['builds'][0]['name'],'Test AMD'); self.assertEqual(len(r['builds'][0]['items']),3)
        other=Client(self.base); other.call('login',{'email':'customer@buildwise.test','password':'BuildWise!2026'})
        status,_=other.call('builds/delete',{'id':b['build_id']}); self.assertEqual(status,404)
        self.c.call('builds/delete',{'id':b['build_id']}); _,r=self.c.call('builds'); self.assertEqual(r['builds'],[])
    def test_incompatible_and_duplicate_components(self):
        for ids in [[1,4],[3,6],[1,2]]:
            status,_=self.c.call('builds',{'name':'Invalid','product_ids':ids}); self.assertEqual(status,400)
    def test_cart_update_remove_and_limits(self):
        self.assertEqual(self.c.call('cart',{'product_id':1,'quantity':2})[0],200)
        _,r=self.c.call('cart'); self.assertEqual(r['total_cents'],37800)
        self.assertEqual(self.c.call('cart',{'product_id':1,'quantity':11})[0],400)
        self.c.call('cart',{'product_id':1,'quantity':0}); _,r=self.c.call('cart'); self.assertEqual(r['items'],[])
    def test_admin_authorization_and_product_write(self):
        self.assertEqual(self.c.call('admin/products')[0],403)
        self.assertEqual(self.c.call('admin/products',{'name':'Bad','category':'GPU','price_cents':100,'stock':1})[0],403)
        self.c.call('login',{'email':'admin@buildwise.test','password':'BuildWise!2026'})
        status,_=self.c.call('admin/products',{'name':'Test SSD','category':'Storage','price_cents':5000,'stock':5})
        self.assertEqual(status,200); _,r=self.c.call('products?q=Test%20SSD'); self.assertEqual(len(r['products']),1)
    def test_session_expiry(self):
        _,s=self.c.call('session')
        with sqlite3.connect(self.db) as db: db.execute('UPDATE sessions SET expires_at=0 WHERE user_id=?',(s['user']['user_id'],))
        self.assertEqual(self.c.call('cart')[0],401)

if __name__=='__main__': unittest.main(verbosity=2)
