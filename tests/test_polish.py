from test_wishlist_release import WishlistReleaseTests,app
from datetime import datetime,timezone,timedelta
import re
class PolishTests(WishlistReleaseTests):
 def test_global_catalogue_search_pagination_and_sorting(self):
  with app.connect() as db:
   for i in range(2,65):db.execute("INSERT INTO products(id,store_id,name,category,description,price_paisa,stock,status,created_at) VALUES(?,1,?,'Fashion & Clothing','Synthetic catalogue entry',?,5,'approved',?)",(i,'Rare global target' if i==60 else 'Catalogue product '+str(i),10000+i*100,app.now()))
  first=self.request('/products.html',user=None,raw=True);self.assertEqual(first.count('class="product"'),24);self.assertIn('Next page',first)
  found=self.request('/products.html?q=Rare%20global%20target',user=None,raw=True);self.assertIn('data-product-id="60"',found);self.assertEqual(found.count('class="product"'),1);self.assertIn('noindex,follow',found)
  second=self.request('/products.html?page=2',user=None,raw=True);self.assertIn('/products.html?page=2',second);self.assertIn('Previous page',second)
  sorted_html=self.request('/products.html?sort=high',user=None,raw=True);prices=list(map(int,re.findall('data-price="(\\d+)"',sorted_html)));self.assertEqual(prices,sorted(prices,reverse=True))
 def test_catalogue_filter_uses_scheduled_flash_price_and_stock(self):
  moment=datetime.now(timezone.utc)
  with app.connect() as db:
   for key,value in {'flash_product_ids':'1','flash_discount_percent':'50','flash_start_utc':(moment-timedelta(hours=1)).isoformat(),'flash_end_utc':(moment+timedelta(hours=1)).isoformat()}.items():db.execute('INSERT INTO website_settings VALUES(?,?) ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value',(key,value))
  html=self.request('/products.html?max=60',user=None,raw=True);self.assertIn('data-product-id="1"',html);self.assertIn('data-price="5000"',html)
  with app.connect() as db:db.execute('UPDATE products SET stock=0 WHERE id=1')
  self.assertNotIn('data-product-id="1"',self.request('/products.html?stock=1',user=None,raw=True))
  self.assertIn('data-product-id="1"',self.request('/products.html',user=None,raw=True))
 def test_catalogue_invalid_filters_rejected_and_legacy_account_redirects(self):
  for query in ['min=100&max=10','min=NaN','max=1.005','sort=unknown','page=-1']:
   self.request('/products.html?'+query,user=None,status=400,raw=True)
  profile=self.request('/customer.html',raw=True);self.assertIn('id="profile-content"',profile)
 def test_dashboard_counts_are_scoped_and_not_truncated(self):
  with app.connect() as db:
   for i in range(2,110):db.execute("INSERT INTO products(id,store_id,name,category,description,price_paisa,stock,status,created_at) VALUES(?,2,'Count test product','Test','Synthetic count verification',10000,3,'pending',?)",(i,app.now()))
  self.request('/api/business/dashboard',user=1,status=403)
  self.request('/api/business/dashboard?store=2',user=2,status=403)
  self.assertEqual(self.request('/api/business/dashboard',user=2)['products']['total'],1)
  d=self.request('/api/business/dashboard',user=3);self.assertEqual(d['products']['total'],109);self.assertEqual(d['products']['pending'],108);self.assertEqual(d['seller_count'],2)
if __name__=='__main__':
 import unittest
 result=unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(PolishTests));raise SystemExit(not result.wasSuccessful())
