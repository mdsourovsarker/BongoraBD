from test_professional import ProfessionalTests,app
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json,urllib.request,urllib.error,base64,io
class WishlistReleaseTests(ProfessionalTests):
 def test_wishlist_desired_state_is_idempotent_and_private(self):
  data={'product_id':1,'saved':True}
  self.request('/api/wishlist/save',data,user=None,status=401);self.request('/api/wishlist/save',data,user=2,status=401)
  for _ in range(2):self.assertTrue(self.request('/api/wishlist/save',data)['saved'])
  self.assertEqual(self.request('/api/wishlist/status?ids=1')['saved_ids'],[1]);self.assertEqual(self.request('/api/wishlist/status?ids=1',user=4)['saved_ids'],[])
  for _ in range(2):self.assertFalse(self.request('/api/wishlist/save',{'product_id':1,'saved':False})['saved'])
  self.assertEqual(self.request('/api/wishlist')['products'],[])
 def test_wishlist_validation_status_and_csrf(self):
  for value in [True,'1',-1,0,1.2]:self.request('/api/wishlist/save',{'product_id':value,'saved':True},status=400)
  self.request('/api/wishlist/save',{'product_id':1,'saved':'true'},status=400)
  self.request('/api/wishlist/status?ids=0',status=400);self.request('/api/wishlist/status?ids='+','.join(['1']*101),status=400)
  self.assertIsNone(self.request('/api/wishlist/status?ids=1',user=None)['role'])
  req=urllib.request.Request(self.base+'/api/wishlist/save',data=json.dumps({'product_id':1,'saved':True}).encode(),headers={'Origin':'https://evil.test','Content-Type':'application/json','Cookie':self.cookies[1]})
  with self.assertRaises(urllib.error.HTTPError) as caught:urllib.request.urlopen(req)
  self.assertEqual(caught.exception.code,403)
  with app.connect() as db:db.execute("UPDATE products SET status='pending' WHERE id=1")
  self.request('/api/wishlist/save',{'product_id':1,'saved':True},status=404)
 def test_wishlist_concurrent_duplicate_saves(self):
  def save(_):return self.request('/api/wishlist/save',{'product_id':1,'saved':True})
  with ThreadPoolExecutor(4) as pool:list(pool.map(save,range(4)))
  with app.connect() as db:self.assertEqual(db.execute('SELECT count(*) FROM wishlists WHERE user_id=1 AND product_id=1').fetchone()[0],1)
 def test_asset_scoping_and_wishlist_markup(self):
  for path in ['/','/products.html','/product.html?id=1','/category.html','/store.html?id=1']:
   html=self.request(path,user=None,raw=True);self.assertNotIn('src="/operations.js"',html);self.assertEqual(html.count('src="/wishlist-product.js"'),1);self.assertIn('data-wishlist-id="1"',html) if path!='/category.html' else None
  for path in ['/admin.html','/seller.html','/finance.html']:
   html=self.request(path,user=3,raw=True);self.assertIn('src="/ui-core.js"',html);self.assertIn('src="/operations.js"',html)
 def test_image_validation_rejects_spoofing_and_preserves_real_upload(self):
  fake=base64.b64encode(b'\x89PNG\r\n\x1a\n'+b'<script>alert(1)</script>'*10).decode()
  self.request('/api/experience/media',{'kind':'avatar','image_base64':fake},status=400)
  self.request('/api/seller/product-image',{'product_id':1,'image_base64':fake},user=2,status=400)
  from PIL import Image
  raw=io.BytesIO();Image.new('RGB',(8300,1)).save(raw,'PNG')
  self.request('/api/experience/media',{'kind':'cover','image_base64':base64.b64encode(raw.getvalue()).decode()},status=400)
  actual=base64.b64encode((Path(__file__).resolve().parents[1]/'frontend/assets/categories/home.webp').read_bytes()).decode()
  self.request('/api/seller/product-image',{'product_id':1,'image_base64':actual},user=2)
  with app.connect() as db:self.assertEqual(db.execute('SELECT status FROM products WHERE id=1').fetchone()[0],'pending')
 def test_multivendor_fake_order_stock_fees_and_isolation(self):
  with app.connect() as db:
   db.execute("INSERT INTO products(id,store_id,name,category,description,price_paisa,stock,status,created_at) VALUES(2,2,'Second seller product','Electronics','A second synthetic product',5000,10,'approved',?)",(app.now(),))
   db.execute("INSERT INTO product_variants(id,product_id,sku,size,price_paisa,stock) VALUES(22,2,'TEST-SECOND','S',5000,10)")
  data={'items':[{'id':1,'variant_id':11,'quantity':2},{'id':2,'variant_id':22,'quantity':3}],'customer_name':'Synthetic buyer','phone':'01700000000','delivery_address':'Test road outside Dhaka','delivery_zone':'outside','payment_method':'cod','delivery_confirmed':True,'request_key':'multivendor-simulation-015'}
  order=self.request('/api/orders/place',data,status=201);retry=self.request('/api/orders/place',data);self.assertEqual(order['order_id'],retry['order_id']);self.assertEqual(order['subtotal_paisa'],35000)
  one=self.request('/api/orders',user=2)['orders'];two=self.request('/api/orders',user=5)['orders'];self.assertEqual(len(one),1);self.assertEqual(len(two),1);self.assertEqual(two[0]['product_id'],2)
  self.request('/api/orders/item-status',{'item_id':two[0]['item_id'],'status':'processing'},user=2,status=403)
  for rows,uid in [(one,2),(two,5)]:
   for status in ['processing','shipped','delivered']:self.request('/api/orders/item-status',{'item_id':rows[0]['item_id'],'status':status},user=uid)
   self.request('/api/finance/collect',{'item_id':rows[0]['item_id'],'reference':'Multi-vendor COD'},user=3)
  self.assertEqual(self.request('/api/business/overview',user=2)['commission']['earned_paisa'],1000)
  self.assertEqual(self.request('/api/business/overview',user=5)['commission']['earned_paisa'],750)
  with app.connect() as db:
   self.assertEqual(db.execute('SELECT stock FROM product_variants WHERE id=11').fetchone()[0],18);self.assertEqual(db.execute('SELECT stock FROM product_variants WHERE id=22').fetchone()[0],7)
 def test_product_name_output_encoding_and_private_files(self):
  with app.connect() as db:db.execute('UPDATE products SET name=? WHERE id=1',('<script>window.bad=1</script>',))
  html=self.request('/product.html?id=1',user=None,raw=True)
  self.assertNotIn('<h1><script>',html);self.assertIn('&lt;script&gt;',html)
  for path in ['/backend/bongora.sqlite3','/backend/admin_setup_key.txt','/.env','/reports/professional-http.txt']:
   self.request(path,user=None,status=404,raw=True)
if __name__=='__main__':
 import unittest
 result=unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(WishlistReleaseTests));raise SystemExit(not result.wasSuccessful())
