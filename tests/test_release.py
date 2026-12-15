"""Release regressions using the existing synthetic HTTP fixture only."""
from test_marketplace import MarketplaceTests, app
import json
import re
import urllib.request
from unittest.mock import patch

class ReleaseTests(MarketplaceTests):
    def test_workspace_role_boundaries_and_metadata(self):
        self.request('/api/workspace/overview',user=None,status=401)
        self.request('/api/workspace/overview',user=1,status=403)
        self.request('/api/workspace/roles',{'user_id':1,'role':'seo_specialist'},user=3)
        self.assertEqual(self.request('/api/workspace/overview')['role'],'seo_specialist')
        self.request('/api/admin/products',status=403)
        self.request('/api/workspace/roles',{'user_id':4,'role':'marketing_manager'},status=403)
        self.request('/api/workspace/save',{'kind':'campaign','title':'Sale','status':'planned'},status=403)
        self.request('/api/workspace/save',{'kind':'keyword','title':'বাংলা পণ্য','details':'Manual research','status':'planned'})
        record=self.request('/api/workspace/records?kind=keyword')['records'][0]
        self.request('/api/workspace/save',{**record,'title':'Updated'})
        self.request('/api/workspace/save',{**record,'title':'Stale'},status=409)
        hist=self.request('/api/workspace/history',user=3)['history'][0]
        self.request('/api/workspace/rollback',{'history_id':hist['id']},user=3)
        self.assertEqual(self.request('/api/workspace/records?kind=keyword')['records'][0]['title'],'বাংলা পণ্য')
        self.request('/api/workspace/product-seo',{'product_id':1,'title':'বাংলা shirt | BongoraBD','description':'A safe description'})
        page=self.request('/product.html?id=1',user=None,raw=True)
        self.assertIn('<title>বাংলা shirt | BongoraBD</title>',page)
        self.assertIn('name="description" content="A safe description"',page)
        self.assertEqual(page.count('/design-system.css'),1)
        self.assertEqual(page.count('/account-nav.js'),1)
        self.request('/api/workspace/roles',{'user_id':4,'role':'marketing_manager'},user=3)
        self.request('/api/workspace/products',user=4,status=403)
        self.request('/api/workspace/save',{'kind':'campaign','title':'Campaign','url':'javascript:alert(1)','status':'active'},user=4,status=400)
        self.request('/api/workspace/save',{'kind':'campaign','title':'Campaign','url':'https://example.test/sale','status':'active'},user=4)
        self.request('/api/workspace/roles',{'user_id':1,'role':'remove'},user=3)
        self.request('/api/workspace/overview',status=403)
    def test_checkout_key_is_bound_to_order(self):
        order,_,data=self.order()
        self.request('/api/orders/place',{**data,'delivery_address':'A changed address, Dhaka'},status=409)
        self.request('/api/orders/place',{**data,'items':[{'id':1,'variant_id':11,'quantity':1}]},status=409)
        retry=self.request('/api/orders/place',data)
        self.assertEqual(retry['order_id'],order['order_id'])
        with app.connect() as db:self.assertEqual(db.execute('SELECT count(*) FROM orders').fetchone()[0],1)
    def test_success_response_waits_for_commit(self):
        original=app.ClosingConnection.__exit__
        events=[]
        def exit_db(conn,*args):
            result=original(conn,*args);events.append('commit');return result
        original_reply=app.Handler.reply
        def observe(handler,*args,**kwargs):
            if not getattr(handler,'_defer_reply',False):
                events.append('response')
            return original_reply(handler,*args,**kwargs)
        with patch.object(app.ClosingConnection,'__exit__',exit_db),patch.object(app.Handler,'reply',observe):
            self.request('/api/customer/profile',{'fullname':'Committed name','phone':'01700000000','delivery_address':'A test address Dhaka','delivery_zone':'dhaka'})
        self.assertEqual(events[-1],'response')
        self.assertIn('commit',events[:-1])
        self.assertEqual(self.request('/api/customer/profile')['profile']['fullname'],'Committed name')
    def test_shared_navigation_and_health(self):
        for path in ('/','/cart.html','/orders.html','/product.html?id=1','/category.html'):
            page=self.request(path,user=None,raw=True)
            self.assertIn('class="b-nav"',page)
            self.assertEqual(page.count('/account-nav.js'),1)
        self.assertEqual(self.request('/healthz',user=None)['status'],'ok')
        for path in ('/design-system.css','/shared-nav.js','/workspace.html','/workspace.js'):
            self.request(path,user=None,raw=True)
    def test_chatbot_widget_is_opt_in_and_limited_to_customer_pages(self):
        with patch.dict(app.os.environ, {'BONGORA_CHATBOT_API_URL':'https://chat.example.test'}):
            req = urllib.request.Request(self.base+'/', headers={'Origin': self.base})
            with urllib.request.urlopen(req) as response:
                page = response.read().decode()
                self.assertIn('"apiUrl": "https://chat.example.test"', page)
                self.assertIn('src="/chatbot-widget.js"', page)
                self.assertIn(
                    "connect-src 'self' https://chat.example.test",
                    response.headers['Content-Security-Policy'],
                )
            widget = self.request('/chatbot-widget.js', user=None, raw=True)
            self.assertIn('site-chatbot-widget', widget)
            self.assertNotIn('chatbot-widget.js', app.page_assets('/admin.html'))
        with patch.dict(app.os.environ):
            app.os.environ.pop('BONGORA_CHATBOT_API_URL',None)
            self.assertNotIn('chatbot-widget.js',app.page_assets('/'))
    def test_local_launcher_wires_chatbot_into_marketplace(self):
        launcher = (app.ROOT / 'Start_Bongora.bat').read_text(encoding='utf-8')
        self.assertIn('Setup_Bongora.py', launcher)
        self.assertIn(r'\.venv\Scripts\python.exe', launcher)
        self.assertIn('set "BONGORA_CHATBOT_API_URL=http://127.0.0.1:8000"', launcher)
        self.assertIn('call "%~dp0chatbot\\Start Chatbot.bat"', launcher)
        self.assertIn("call :marketplace_is_running", launcher)
        self.assertIn("call :wait_for_marketplace", launcher)
        self.assertIn('start "" "http://127.0.0.1:5500/"', launcher)
        self.assertIn("'http://127.0.0.1:5500/api/version'", launcher)
        self.assertIn("$page.Content.Contains('chatbot-widget.js')", launcher)
        self.assertLess(
            launcher.index('set "BONGORA_CHATBOT_API_URL=http://127.0.0.1:8000"'),
            launcher.index('start "BongoraBD Marketplace Server"'),
        )
        setup = (app.ROOT / 'Setup_Bongora.py').read_text(encoding='utf-8')
        self.assertIn('requirements-local.txt', setup)
        self.assertIn('"-m", "venv"', setup)
        chatbot_launcher = (app.ROOT / 'chatbot' / 'Start Chatbot.bat').read_text(encoding='utf-8')
        self.assertIn("$data.status -eq 'ok' -and $data.database -eq 'ok'", chatbot_launcher)
        self.assertIn("if errorlevel 2 goto server_degraded", chatbot_launcher)
        self.assertIn('python -m venv .venv', chatbot_launcher)
        with patch.dict(app.os.environ, {
            'BONGORA_CHATBOT_API_URL':'http://127.0.0.1:8000',
        }):
            page=self.request('/',user=None,raw=True)
            self.assertIn('"apiUrl": "http://127.0.0.1:8000"',page)
            self.assertIn('src="/chatbot-widget.js"',page)
    def test_chatbot_api_url_rejects_non_https_and_non_origin_values(self):
        invalid_values = (
            'http://chat.example.test',
            'https://user:pass@chat.example.test',
            'https://chat.example.test/api',
            'https://chat.example.test?',
            'https://chat.example.test:invalid',
        )
        for value in invalid_values:
            with patch.dict(app.os.environ, {'BONGORA_CHATBOT_API_URL':value}):
                with self.assertRaises(ValueError):
                    app.configured_chatbot_url()
        with patch.dict(app.os.environ, {'BONGORA_CHATBOT_API_URL':'http://127.0.0.1:8000'}):
            self.assertEqual(app.configured_chatbot_url(),'http://127.0.0.1:8000')
        with patch.dict(app.os.environ, {
            'BONGORA_CHATBOT_API_URL':'http://127.0.0.1:8000',
            'BONGORA_PUBLIC_URL':'https://shop.example.test',
        }):
            with self.assertRaises(ValueError):
                app.configured_chatbot_url()
    def test_homepage_seo_and_curated_product_sections(self):
        with app.connect() as db:
            db.execute(
                "INSERT INTO homepage_banners(title,description,button_label,button_url,position,visible,created_at) VALUES(?,?,?,?,?,?,?)",
                ('Banner title','description','Shop now','/products.html',1,1,app.now())
            )
            db.execute(
                "INSERT INTO homepage_banners(title,description,image_name,button_label,button_url,position,visible,created_at) VALUES(?,?,?,?,?,?,?,?)",
                ('Useful offer','A clear promotion','banner-test.webp','Shop now','/products.html',2,1,app.now())
            )
        page=self.request('/',user=None,raw=True)
        self.assertIn('<title>BongoraBD — বাংলাদেশের অনলাইন মার্কেটপ্লেস</title>',page)
        self.assertIn('rel="canonical" href="'+self.base+'/"',page)
        self.assertIn('name="description"',page)
        self.assertEqual(page.count('name="description"'),1)
        self.assertIn('id="flash-sale" data-home-enabled="true"',page)
        self.assertIn('id="products" data-home-enabled="true" hidden',page)
        self.assertIn('<article class="product" hidden',page)
        self.assertIn('Useful offer',page)
        self.assertIn('class="bongora-slide has-image"', page)
        self.assertIn('src="/uploads/banner-test.webp"',page)
        self.assertNotIn('Banner title',page)
        self.assertNotIn('id="sellers"',page)
        self.assertNotIn('id="best-sellers"',page)
        self.assertNotIn('id="testimonials"',page)
    def test_homepage_includes_every_approved_product(self):
        with app.connect() as db:
            db.executemany(
                "INSERT INTO products(id,store_id,name,category,description,price_paisa,stock,status,created_at) VALUES(?,1,?,'Test category','A test product',10000,20,'approved',?)",
                ((pid,f"Homepage product {pid}",app.now()) for pid in range(2,1003))
            )
        page=self.request('/',user=None,raw=True)
        product_ids={int(pid) for pid in re.findall(r'data-product-id="(\d+)"',page)}
        self.assertEqual(product_ids,set(range(1,1003)))
    def test_homepage_best_sellers_use_delivered_non_refunded_items(self):
        with app.connect() as db:
            for pid,name in ((2,'Second test product'),(3,'Cancelled test product'),(4,'Refunded test product')):
                db.execute(
                    "INSERT INTO products(id,store_id,name,category,description,price_paisa,stock,status,created_at) VALUES(?,1,?,'Test category','A test product',10000,20,'approved',?)",
                    (pid,name,app.now())
                )
        self.assertNotIn('id="best-sellers"',self.request('/',user=None,raw=True))

        def place_product(pid,quantity,key):
            payload={
                'items':[{'id':pid,'quantity':quantity}],
                'customer_name':'Test buyer',
                'phone':'01700000000',
                'delivery_address':'Test street, Dhaka',
                'delivery_zone':'dhaka',
                'payment_method':'cod',
                'delivery_confirmed':True,
                'request_key':key,
            }
            order=self.request('/api/orders/place',payload,status=201)
            with app.connect() as db:
                item=db.execute('SELECT id FROM order_items WHERE order_id=?',(order['order_id'],)).fetchone()[0]
            return item

        cancelled=place_product(3,10,'best-seller-cancel-0001')
        self.request('/api/orders/cancel',{'item_id':cancelled})
        refunded=place_product(4,8,'best-seller-refund-0001')
        self.deliver(refunded)
        with app.connect() as db:
            line=db.execute('SELECT line_total_paisa FROM order_items WHERE id=?',(refunded,)).fetchone()[0]
            db.execute(
                "INSERT INTO financial_entries(store_id,item_id,kind,gross_paisa,commission_paisa,net_paisa,reference,actor_id,created_at) VALUES(?,?,'refund',?,0,?,'test-refund',3,?)",
                (1,refunded,-line,-line,app.now())
            )
        second=place_product(2,3,'best-seller-second-0001')
        self.deliver(second)
        _,first,_=self.order('best-seller-first-0001',qty=2)
        self.deliver(first)

        page=self.request('/',user=None,raw=True)
        start=page.index('<section class="section" id="best-sellers"')
        end=page.index('</section>',start)+len('</section>')
        section=page[start:end]
        self.assertLess(section.index('Second test product'),section.index('Test shirt'))
        self.assertNotIn('Cancelled test product',section)
        self.assertNotIn('Refunded test product',section)
        self.assertNotIn('Test buyer',section)
    def test_homepage_testimonials_require_public_verified_reviews(self):
        with app.connect() as db:
            db.execute(
                "INSERT INTO customer_reviews(author_id,target_type,target_id,rating,body,created_at,updated_at) VALUES(4,'product',1,5,'Unverified legacy review',?,?)",
                (app.now(),app.now())
            )
        self.assertNotIn('id="testimonials"',self.request('/',user=None,raw=True))

        _,item,_=self.order('homepage-testimonial-order-0001')
        self.deliver(item)
        self.request('/api/reviews/save',{
            'target_type':'product',
            'target_id':1,
            'rating':5,
            'body':'A delivered purchase felt thoughtfully prepared.',
        })
        page=self.request('/',user=None,raw=True)
        start=page.index('<section class="section" id="testimonials"')
        end=page.index('</section>',start)+len('</section>')
        section=page[start:end]
        self.assertIn('A delivered purchase felt thoughtfully prepared.',section)
        self.assertIn('Test shirt',section)
        self.assertIn('Verified purchase',section)
        self.assertNotIn('Unverified legacy review',section)
        self.assertNotIn('Account 1',section)
        review=self.request('/api/reviews?type=product&id=1',user=None)['reviews'][0]
        self.request('/api/reviews/delete',{'review_id':review['id']})
        self.assertNotIn('id="testimonials"',self.request('/',user=None,raw=True))

if __name__=='__main__':
    import unittest
    result=unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(ReleaseTests))

    raise SystemExit(not result.wasSuccessful())
