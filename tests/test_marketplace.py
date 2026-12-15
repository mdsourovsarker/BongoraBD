"""HTTP regression tests. Synthetic accounts, uploads and SQLite in temp only."""
import importlib.util
import json
import io
import zipfile
from pathlib import Path
import sys
import tempfile
import threading
import unittest
import urllib.request
import urllib.error
from unittest.mock import patch
from concurrent.futures import ThreadPoolExecutor

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('bongora_marketplace',ROOT/'backend/server.py')
app=importlib.util.module_from_spec(spec);spec.loader.exec_module(app)

class QuietHandler(app.Handler):
    def log_message(self,*args):pass

class MarketplaceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):cls.password=app.make_password('test-password-12345')
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(prefix='bongorabd-marketplace-')
        app.DB=Path(self.temp.name)/'test.sqlite3';app.IMAGES=Path(self.temp.name)/'uploads';app.SETUP_KEY_FILE=Path(self.temp.name)/'key.txt'
        app.init_db()
        self.cookies={}
        with app.connect() as db:db.execute("UPDATE website_settings SET setting_value='0' WHERE setting_key='commission_bps'")  # legacy zero-rate fixture
        with app.connect() as db:
            for uid,role in [(1,'customer'),(2,'seller'),(3,'admin'),(4,'customer'),(5,'seller'),(6,'seller_pending')]:
                db.execute('INSERT INTO users(id,fullname,email,password_hash,created_at,role) VALUES(?,?,?,?,?,?)',(uid,'Account '+str(uid),str(uid)+'@example.test',self.password,app.now(),role))
                token=str(uid)*64;self.cookies[uid]=app.COOKIE_NAME+'='+token
                db.execute('INSERT INTO sessions VALUES(?,?,?)',(app.hashlib.sha256(token.encode()).hexdigest(),uid,int(app.time.time())+3600))
                db.execute('INSERT INTO session_reauth VALUES(?,?)',(app.hashlib.sha256(token.encode()).hexdigest(),int(app.time.time())))
            for sid,uid in [(1,2),(2,5)]:db.execute("INSERT INTO stores(id,user_id,name,category,about,created_at) VALUES(?,?,'Test store','Test','Test store',?)",(sid,uid,app.now()))
            db.execute("INSERT INTO products(id,store_id,name,category,description,price_paisa,stock,status,created_at) VALUES(1,1,'Test shirt','Fashion & Clothing','A cotton test shirt',10000,20,'approved',?)",(app.now(),))
            db.execute("INSERT INTO product_variants(id,product_id,sku,size,price_paisa,stock) VALUES(11,1,'TEST-M','M',10000,20)")
            import product_codes
            for sid in (1,2):product_codes.assign_seller_code(db,sid)
            product_codes.assign_product_code(db,1,1)
        self.server=app.ThreadingHTTPServer(('127.0.0.1',0),QuietHandler)
        self.thread=threading.Thread(target=self.server.serve_forever,daemon=True);self.thread.start()
        self.base='http://127.0.0.1:'+str(self.server.server_port)
    def tearDown(self):
        self.server.shutdown();self.server.server_close();self.thread.join();self.temp.cleanup()
    def request(self,path,data=None,user=1,status=200,raw=False):
        headers={'Origin':self.base,'Content-Type':'application/json'}
        if user:headers['Cookie']=self.cookies[user]
        req=urllib.request.Request(self.base+path,data=json.dumps(data).encode() if data is not None else None,headers=headers)
        try:r=urllib.request.urlopen(req)
        except urllib.error.HTTPError as e:r=e
        with r:
            body=r.read();self.assertEqual(r.status,status,(path,body[:400]))
            if path=='/api/account/reauth' and user and r.status==200 and r.headers.get('Set-Cookie'):self.cookies[user]=r.headers['Set-Cookie'].split(';',1)[0]
            return body.decode() if raw else json.loads(body)
    def order(self,key='order-request-key-0001',qty=2):
        data={'items':[{'id':1,'variant_id':11,'quantity':qty}],'customer_name':'Test buyer','phone':'01700000000','delivery_address':'Test street, Dhaka','delivery_zone':'dhaka','payment_method':'cod','delivery_confirmed':True,'request_key':key}
        order=self.request('/api/orders/place',data,status=201)
        with app.connect() as db:item=db.execute('SELECT id FROM order_items WHERE order_id=?',(order['order_id'],)).fetchone()[0]
        return order,item,data
    def deliver(self,item):
        for state in ('processing','shipped','delivered'):self.request('/api/orders/item-status',{'item_id':item,'status':state},user=2)
    def test_permission_matrix(self):
        self.order()
        for path in ('/api/orders','/api/orders/history?item_id=1','/api/chat/conversations','/api/seller/products','/api/admin/products','/api/admin/backup','/api/tickets','/api/finance'):
            self.request(path,user=None,status=401)
            self.request(path,user=6,status=403)
        self.assertEqual(self.request('/api/orders',user=4)['orders'],[])
        self.assertEqual(self.request('/api/orders',user=5)['orders'],[])
        self.request('/api/orders/history?item_id=1',user=4,status=403)
        self.request('/api/orders/history?item_id=1',user=5,status=403)
        self.request('/api/invoice?order_id=1',user=6,status=403)
        self.request('/api/invoice?order_id=1',user=4,status=403)
        self.request('/api/orders/cancel',{'item_id':1},user=4,status=404)
        self.request('/api/orders/item-status',{'item_id':1,'status':'processing'},user=5,status=403)
        self.request('/api/seller/product-edit',{'product_id':1,'name':'Stolen listing','category':'Fashion','description':'A copied listing','stock':2,'price_paisa':100},user=5,status=404)
        self.request('/api/finance/rate',{'commission_bps':1000},user=2,status=403)
        self.request('/api/admin/review',{'application_id':1,'decision':'approved'},user=1,status=403)
    def test_registration_approval_product_flow(self):
        self.request('/api/signup',{'fullname':'New customer','email':'new-customer@example.test','password':'a-password-12345'},user=None,status=201)
        self.request('/api/signin',{'email':'new-customer@example.test','password':'a-password-12345'},user=None)
        self.request('/api/seller-register',{'fullname':'New seller','email':'new-seller@example.test','password':'a-password-12345','shop':'New store','phone':'01700000000','category':'Fashion','about':'A new seller store'},user=None,status=201)
        apps=self.request('/api/admin/applications',user=3)['applications'];application=next(a for a in apps if a['email']=='new-seller@example.test')
        self.request('/api/admin/review',{'application_id':application['id'],'decision':'approved'},user=3)
        with app.connect() as db:
            u=db.execute("SELECT id,role FROM users WHERE email='new-seller@example.test'").fetchone();self.assertEqual(u['role'],'seller')
            token='b'*64;self.cookies[7]=app.COOKIE_NAME+'='+token;db.execute('INSERT INTO sessions VALUES(?,?,?)',(app.hashlib.sha256(token.encode()).hexdigest(),u['id'],int(app.time.time())+3600))
        result=self.request('/api/seller/product-create',{'name':'New handmade product','category':'Fashion & Clothing','description':'A handmade product for testing','stock':5,'price_paisa':20000},user=7,status=201)
        self.assertRegex(result['product_code'],r'^BG-[A-Z2-9]{4}-P[A-Z2-9]{6}$')
        self.assertIsNone(self.request('/api/product?id='+str(result['product_id']),user=None)['product'])
        self.request('/api/admin/product-review',{'product_id':result['product_id'],'decision':'approved'},user=3)
        public_product=self.request('/api/product?id='+str(result['product_id']),user=None)['product']
        self.assertEqual(public_product['product_code'],result['product_code'])
        self.assertEqual(public_product['seller_code'],result['product_code'].split('-')[1])
    def test_public_catalog_returns_codes_live_stock_and_verified_alternatives(self):
        catalog=self.request('/api/chatbot/catalog?product_id=1',user=None)
        product=catalog['products'][0]
        self.assertEqual(product['id'],1)
        self.assertRegex(product['product_code'],r'^BG-[A-Z2-9]{4}-P[A-Z2-9]{6}$')
        self.assertTrue(product['available'])
        self.assertEqual(product['available_stock'],20)
        self.assertEqual(product['variants'][0]['stock'],20)
        browse=self.request('/api/chatbot/catalog?browse=true&limit=4',user=None)
        self.assertIn(1,[item['id'] for item in browse['products']])
        self.assertLessEqual(len(browse['products']),4)
        with app.connect() as db:
            db.execute("UPDATE product_variants SET stock=20,active=0 WHERE product_id=1")
        inactive_variant=self.request('/api/chatbot/catalog?product_id=1',user=None)
        self.assertFalse(inactive_variant['products'][0]['available'])
        self.assertEqual(inactive_variant['products'][0]['available_stock'],0)
        with app.connect() as db:
            db.execute("UPDATE products SET stock=0 WHERE id=1")
            db.execute("UPDATE product_variants SET stock=0,active=1 WHERE product_id=1")
            db.execute("INSERT INTO products(id,store_id,name,category,description,price_paisa,stock,status,created_at) VALUES(2,2,'Available test shirt','Fashion & Clothing','An available alternative for testing',12000,5,'approved',?)",(app.now(),))
            import product_codes
            product_codes.assign_product_code(db,2,2)
        out_of_stock=self.request('/api/chatbot/catalog?product_id=1',user=None)
        self.assertFalse(out_of_stock['products'][0]['available'])
        self.assertEqual([item['id'] for item in out_of_stock['alternatives']],[2])
        self.assertTrue(out_of_stock['alternatives'][0]['available'])
    def test_public_chatbot_business_info_uses_verified_about_content(self):
        info=self.request('/api/chatbot/business-info',user=None)
        self.assertEqual(info['owner'],'Md Sourov Sarker')
        self.assertEqual(info['about_url'],self.base+'/info.html?topic=about')
    def test_order_lifecycle_cancellation_history(self):
        _,iid,_=self.order();self.request('/api/orders/cancel',{'item_id':iid})
        self.request('/api/orders/cancel',{'item_id':iid},status=409)
        with app.connect() as db:self.assertEqual(db.execute('SELECT stock FROM product_variants WHERE id=11').fetchone()[0],20)
        order,iid,_=self.order('order-request-key-0002');self.deliver(iid)
        self.request('/api/orders/cancel',{'item_id':iid},status=409)
        history=self.request('/api/orders/history?item_id='+str(iid))['history'];self.assertEqual([r['new_status'] for r in history],['placed','processing','shipped','delivered'])
        self.request('/api/orders/tracking',{'item_id':iid,'courier_name':'Test courier','tracking_number':'TEST-001'},user=2)
        self.assertEqual(self.request('/api/orders')['orders'][0]['items'][0]['tracking_number'],'TEST-001')
    def test_concurrent_last_stock_and_idempotency(self):
        with app.connect() as db:db.execute('UPDATE products SET stock=1 WHERE id=1');db.execute('UPDATE product_variants SET stock=1 WHERE id=11')
        data={'items':[{'id':1,'quantity':1,'variant_id':11}],'customer_name':'Buyer','phone':'01700000000','delivery_address':'Test address Dhaka','delivery_zone':'dhaka','payment_method':'cod','delivery_confirmed':True,'request_key':'concurrency-request-001'}
        def post(key):
            req=urllib.request.Request(self.base+'/api/orders/place',data=json.dumps({**data,'request_key':key}).encode(),headers={'Cookie':self.cookies[1],'Origin':self.base,'Content-Type':'application/json'})
            try:r=urllib.request.urlopen(req)
            except urllib.error.HTTPError as e:r=e
            with r:return r.status,json.load(r)
        with ThreadPoolExecutor(2) as pool:results=list(pool.map(post,['concurrency-request-001','concurrency-request-002']))
        self.assertEqual(sorted(r[0] for r in results),[201,409])
        winner=next(i for i,r in enumerate(results) if r[0]==201)
        self.assertTrue(post(['concurrency-request-001','concurrency-request-002'][winner])[1]['already_placed'])
        with app.connect() as db:self.assertEqual(db.execute('SELECT COUNT(*) FROM orders').fetchone()[0],1)
    def test_reviews_verified_and_author_or_admin_only(self):
        payload={'target_type':'product','target_id':1,'rating':5,'body':'A good test purchase'}
        self.request('/api/reviews/save',payload,status=403)
        _,iid,_=self.order();self.deliver(iid)
        self.request('/api/reviews/save',payload);self.request('/api/reviews/save',{**payload,'rating':4})
        self.request('/api/reviews/save',{**payload,'target_type':'seller'})
        self.request('/api/reviews/save',payload,user=4,status=403)
        result=self.request('/api/reviews?type=product&id=1',user=None);self.assertEqual((result['count'],result['average']),(1,4))
        rid=result['reviews'][0]['id']
        for uid in (2,4,5):self.request('/api/reviews/delete',{'review_id':rid},user=uid,status=403)
        self.request('/api/reviews/delete',{'review_id':rid})
        self.assertEqual(self.request('/api/reviews?type=product&id=1')['count'],0)
        self.request('/api/reviews/save',payload,status=409)
        seller_review=self.request('/api/reviews?type=seller&id=1')['reviews'][0]['id']
        self.request('/api/reviews/delete',{'review_id':seller_review},user=3)
    def test_finance_snapshots_payout_refund(self):
        with app.connect() as db:db.execute("UPDATE website_settings SET setting_value='1000' WHERE setting_key='commission_bps'")  # historical rate
        _,iid,_=self.order();self.deliver(iid)
        self.request('/api/finance/rate',{'commission_bps':2000},user=3,status=403)
        self.request('/api/finance/collect',{'item_id':iid,'reference':'COD-TEST-001'},user=3)
        self.request('/api/finance/collect',{'item_id':iid,'reference':'COD-TEST-001'},user=3,status=409)
        b=self.request('/api/finance',user=2)['balances'][0];self.assertEqual((b['available_paisa'],b['commission_paisa']),(18000,2000))
        self.assertEqual(self.request('/api/finance',user=5)['entries'],[])
        self.request('/api/finance/payout-request',{'amount_paisa':19000},user=2,status=409)
        self.request('/api/finance/payout-request',{'amount_paisa':1000},user=2)
        pid=self.request('/api/finance',user=2)['payouts'][0]['id']
        self.request('/api/finance/payout-status',{'payout_id':pid,'status':'paid','reference':'TEST-PAYOUT'},user=3,status=409)
        self.request('/api/finance/payout-status',{'payout_id':pid,'status':'approved'},user=3)
        self.request('/api/finance/payout-status',{'payout_id':pid,'status':'paid','reference':'TEST-PAYOUT'},user=3)
        self.request('/api/tickets/create',{'kind':'refund','item_id':iid,'subject':'Refund request','body':'The delivered item has a problem'})
        tid=self.request('/api/tickets')['tickets'][0]['id']
        self.request('/api/tickets/create',{'kind':'refund','item_id':iid,'subject':'Duplicate refund','body':'Another request for same item'},status=409)
        self.request('/api/finance/payout-request',{'amount_paisa':1000},user=2,status=409)
        self.request('/api/tickets/status',{'ticket_id':tid,'status':'investigating'},user=3)
        self.request('/api/tickets/status',{'ticket_id':tid,'status':'approved'},user=3)
        self.assertEqual(self.request('/api/finance',user=2)['balances'][0]['available_paisa'],-1000)
        self.request('/api/tickets/status',{'ticket_id':tid,'status':'resolved'},user=3,status=400)
        self.request('/api/tickets/status',{'ticket_id':tid,'status':'resolved','reference':'TEST-REFUND'},user=3)
        self.request('/api/tickets/create',{'kind':'refund','item_id':iid,'subject':'Another refund','body':'Try refunding twice again'},status=409)
        with app.connect() as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM financial_entries').fetchone()[0],2)
            with self.assertRaises(app.sqlite3.IntegrityError):db.execute('UPDATE financial_entries SET net_paisa=0')
    def test_ticket_ownership_and_seller_support(self):
        self.request('/api/tickets/create',{'kind':'support','subject':'Need assistance','body':'Help with my marketplace account'},user=2)
        ticket=self.request('/api/tickets',user=2)['tickets'][0]['id']
        self.assertEqual(self.request('/api/tickets')['tickets'],[])
        self.request('/api/tickets/reply',{'ticket_id':ticket,'body':'Private intrusion'},user=1,status=403)
        self.request('/api/tickets/reply',{'ticket_id':ticket,'body':'We can help'},user=3)
        self.request('/api/tickets/status',{'ticket_id':ticket,'status':'resolved'},user=2,status=403)
        self.request('/api/tickets/status',{'ticket_id':ticket,'status':'resolved'},user=3)
        self.request('/api/tickets/reply',{'ticket_id':ticket,'body':'Reply closed'},user=2,status=409)
    def test_categories_discount_private_seo_and_scripts(self):
        with app.connect() as db:
            parent=db.execute("SELECT id FROM marketplace_categories WHERE name='Fashion & Clothing'").fetchone()[0]
            db.execute('UPDATE marketplace_categories SET visible=0 WHERE id=?',(parent,))
            for i in range(20):db.execute('INSERT INTO marketplace_categories(name,created_at) VALUES(?,?)',('Empty Test '+str(i),app.now()))
            for key,value in {'hidden_categories':'Electronics','flash_product_ids':'1','flash_discount_percent':'10','flash_start_utc':'2020-01-01T00:00:00Z','flash_end_utc':'2099-01-01T00:00:00Z'}.items():db.execute('INSERT INTO website_settings VALUES(?,?)',(key,value))
        page=self.request('/',user=None,raw=True)
        self.assertIn('Empty Test 19',page);self.assertNotIn('cat=Fashion',page)
        cats=self.request('/category.html',user=None,raw=True);self.assertNotIn('cat=Electronics',cats);self.assertNotIn('Men%E2%80%99s',cats)
        self.request('/category.html?cat=Electronics',user=None,status=404,raw=True)
        self.assertNotIn('Electronics',self.request('/sitemap.xml',user=None,raw=True))
        for path in ('/products.html','/product.html?id=1'):
            p=self.request(path,user=None,raw=True);self.assertIn('90.00',p)
        p=self.request('/product.html?id=1',user=None,raw=True);self.assertIn('/wishlist-product.js',p);self.assertIn('/reviews.js',p)
        for path in ('/cart.html','/orders.html','/service-center.html','/admin.html'):
            self.assertIn('noindex',self.request(path,user=None,raw=True))
        quote=self.request('/api/cart/quote',{'items':[{'id':1,'quantity':1,'variant_id':11}],'delivery_zone':'dhaka'});self.assertEqual(quote['subtotal_paisa'],9000)
    def test_additive_migration_preserves_records(self):
        order,_,_=self.order()
        with app.connect() as db:before=[tuple(r) for r in db.execute('SELECT * FROM orders')]
        app.init_db()
        with app.connect() as db:
            self.assertEqual([tuple(r) for r in db.execute('SELECT * FROM orders')],before)
            self.assertEqual(db.execute('PRAGMA integrity_check').fetchone()[0],'ok')
            self.assertFalse(db.execute('PRAGMA foreign_key_check').fetchall())

    def test_inactive_variant_cancellation_does_not_create_standard_stock(self):
        _,iid,_=self.order()
        self.request('/api/seller/product-variants',{'product_id':1,'action':'delete','variant_id':11},user=2)
        self.request('/api/orders/cancel',{'item_id':iid})
        with app.connect() as db:
            self.assertEqual(db.execute('SELECT stock FROM products WHERE id=1').fetchone()[0],0)
            self.assertEqual(db.execute('SELECT active FROM product_variants WHERE id=11').fetchone()[0],0)

    def test_auth_rate_limit_and_origin(self):
        for n in range(20):self.request('/api/signin',{'email':f'missing{n}@example.test','password':'wrong'},user=None,status=401)
        self.request('/api/signin',{'email':'missing@example.test','password':'wrong'},user=None,status=429)
        req=urllib.request.Request(self.base+'/api/signup',data=b'{}',headers={'Origin':'https://untrusted.example','Content-Type':'application/json'})
        with self.assertRaises(urllib.error.HTTPError) as error:urllib.request.urlopen(req)
        self.assertEqual(error.exception.code,403);error.exception.close()

    def test_public_origin_secure_cookie_and_invoice_permissions(self):
        with patch.dict(app.os.environ,{'BONGORA_PUBLIC_URL':'https://shop.example.test'}):
            page=self.request('/product.html?id=1',user=None,raw=True)
            self.assertIn('https://shop.example.test/p/1/test-shirt',page)
            req=urllib.request.Request(self.base+'/api/signin',data=json.dumps({'email':'1@example.test','password':'test-password-12345'}).encode(),headers={'Origin':'https://shop.example.test','Content-Type':'application/json'})
            with urllib.request.urlopen(req) as response:self.assertIn('Secure',response.headers['Set-Cookie'])
        _,iid,_=self.order()
        for fmt,magic in [('pdf',b'%PDF'),('png',b'\x89PNG')]:
            req=urllib.request.Request(self.base+'/api/invoice?order_id=1&format='+fmt,headers={'Cookie':self.cookies[1]})
            with urllib.request.urlopen(req) as response:self.assertTrue(response.read().startswith(magic))
        self.request('/api/invoice?order_id=1',user=5,status=403)

    def test_readiness_report_is_read_only_and_does_not_approve_deployment(self):
        spec=importlib.util.spec_from_file_location('readiness',ROOT/'Check_Readiness.py')
        readiness=importlib.util.module_from_spec(spec);spec.loader.exec_module(readiness)
        before=app.DB.read_bytes()
        result=readiness.inspect(app.DB,Path(self.temp.name)/'backups','https://shop.example.test')
        checks={r['check']:r['passed'] for r in result['checks']}
        self.assertTrue(checks['database_integrity']);self.assertTrue(checks['marketplace_schema'])
        self.assertFalse(result['production_approved']);self.assertFalse(checks['backup_present'])
        self.assertEqual(app.DB.read_bytes(),before)

    def test_admin_backup_export_contains_consistent_database(self):
        self.order()
        req=urllib.request.Request(self.base+'/api/admin/backup',headers={'Cookie':self.cookies[3]})
        with urllib.request.urlopen(req) as response:payload=response.read()
        with zipfile.ZipFile(io.BytesIO(payload)) as archive:
            self.assertIn('backend/bongora.sqlite3',archive.namelist())
            target=Path(self.temp.name)/'export.sqlite3';target.write_bytes(archive.read('backend/bongora.sqlite3'))
        from contextlib import closing
        with closing(app.sqlite3.connect(target)) as copy:
            self.assertEqual(copy.execute('PRAGMA integrity_check').fetchone()[0],'ok')
            self.assertEqual(copy.execute('SELECT COUNT(*) FROM orders').fetchone()[0],1)

if __name__=='__main__':
    unittest.main(verbosity=2)
