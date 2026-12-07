from test_marketplace import MarketplaceTests,app
from pathlib import Path
from datetime import datetime,timezone
from concurrent.futures import ThreadPoolExecutor
import json,urllib.request,urllib.error
class BusinessTests(MarketplaceTests):
 def setUp(self):
  super().setUp()
  with app.connect() as db:db.execute("UPDATE website_settings SET setting_value='500' WHERE setting_key='commission_bps'")
 def test_scope_storefront_and_counts(self):
  order,iid,_=self.order()
  self.request('/api/business/overview',user=1,status=403)
  self.request('/api/business/overview?store=2',user=2,status=403)
  d=self.request('/api/business/overview',user=2);self.assertEqual(len(d['stores']),1);self.assertEqual(d['stores'][0]['order_count'],1)
  self.assertEqual(d['groups'][0]['amount_paisa'],20000)
  self.assertEqual(self.request('/api/business/overview?category=Electronics',user=2)['products'],[])
  self.assertEqual(self.request('/api/business/overview?from=2099-01-01',user=2)['groups'],[])
  self.assertEqual(len(self.request('/api/business/overview',user=3)['stores']),2)
  d=self.request('/api/business/storefront?id=1',user=None);self.assertEqual(d['total'],1)
  with app.connect() as db:db.execute("UPDATE products SET status='pending' WHERE id=1")
  self.assertEqual(self.request('/api/business/storefront?id=1',user=None)['total'],0)
 def test_dashboard_insights_metrics_and_store_isolation(self):
  with app.connect() as db:
   db.execute('UPDATE products SET stock=4 WHERE id=1')
   db.execute('UPDATE product_variants SET stock=3 WHERE product_id=1')
  _,item,_=self.order()
  pending=self.request('/api/business/insights?days=7',user=2)
  self.assertEqual(pending['pending_orders'],1)
  self.assertEqual(len(pending['pending_orders_list']),1)
  pending_row=pending['pending_orders_list'][0]
  self.assertEqual(pending_row['statuses'],'placed')
  self.assertEqual(pending_row['pending_statuses'],'placed')
  self.assertEqual(pending_row['pending_item_count'],1)
  self.assertEqual(pending_row['item_count'],1)
  self.assertEqual(pending_row['sales_paisa'],20000)
  self.assertEqual(pending_row['pending_sales_paisa'],20000)
  self.assertNotIn('phone',pending_row)
  self.assertEqual(
   self.request('/api/business/insights?days=7',user=3)['pending_orders_list'],
   pending['pending_orders_list'],
  )
  self.assertEqual(
   self.request('/api/business/insights?days=7',user=5)['pending_orders_list'],
   [],
  )
  self.deliver(item)
  self.request('/api/finance/collect',{'item_id':item,'reference':'dashboard-test-collection'},user=3)
  seller=self.request('/api/business/insights?days=7',user=2)
  self.assertEqual(seller['range']['days'],7)
  self.assertEqual(seller['summary']['sales_paisa'],20000)
  self.assertEqual(seller['summary']['orders'],1)
  self.assertEqual(seller['summary']['average_order_paisa'],20000)
  self.assertEqual(seller['summary']['collected_paisa'],20000)
  self.assertEqual(seller['summary']['commission_paisa'],1000)
  self.assertEqual(seller['balance']['available_paisa'],19000)
  self.assertEqual(sum(point['sales_paisa'] for point in seller['series']),20000)
  self.assertEqual(sum(point['orders'] for point in seller['series']),1)
  self.assertEqual(seller['top_products'][0]['product_name'],'Test shirt')
  self.assertEqual(seller['top_categories'][0]['category'],'Fashion & Clothing')
  self.assertEqual(seller['recent_orders'][0]['statuses'],'delivered')
  self.assertEqual(seller['recent_orders'][0]['order_date'],seller['range']['to'])
  self.assertEqual(seller['pending_orders'],0)
  self.assertEqual(seller['pending_orders_list'],[])
  self.assertEqual(seller['low_stock_count'],2)
  self.assertEqual(len(seller['low_stock']),2)
  self.assertEqual({row['sku'] for row in seller['low_stock']},{'', 'TEST-M'})
  self.assertNotIn('phone',seller['recent_orders'][0])
  other=self.request('/api/business/insights?days=30',user=5)
  self.assertEqual(other['summary']['sales_paisa'],0)
  self.assertEqual(other['summary']['orders'],0)
  self.assertEqual(other['balance']['available_paisa'],0)
  self.assertEqual(self.request('/api/business/insights?days=30',user=3)['summary']['sales_paisa'],20000)
  self.request('/api/business/insights?days=30&store=2',user=2,status=403)
  self.request('/api/business/insights?days=14',user=2,status=400)
  self.request('/api/business/insights?days=abc',user=2,status=400)
  self.request('/api/business/insights?days=7',user=1,status=403)
  self.request('/api/business/insights?days=7',user=None,status=401)
  self.request('/api/tickets/create',{'kind':'refund','subject':'Dashboard refund','body':'A synthetic delivered order refund','item_id':item},user=1)
  ticket=self.request('/api/tickets',user=3)['tickets'][0]['id']
  for status in ('investigating','approved'):
   self.request('/api/tickets/status',{'ticket_id':ticket,'status':status},user=3)
  refunded=self.request('/api/business/insights?days=7',user=2)
  self.assertEqual(refunded['summary']['sales_paisa'],0)
  self.assertEqual(refunded['summary']['refunded_paisa'],20000)
  self.assertEqual(refunded['summary']['commission_paisa'],0)
  self.assertEqual(refunded['summary']['average_order_paisa'],0)
  self.assertEqual(refunded['top_products'],[])
  with app.connect() as db:
   db.execute("INSERT INTO products(id,store_id,name,category,description,price_paisa,stock,status,created_at) VALUES(2,2,'Store two shirt','Fashion','Isolated store item',7000,10,'approved',?)",(app.now(),))
   db.execute("INSERT INTO product_variants(id,product_id,sku,size,price_paisa,stock) VALUES(21,2,'STORE2-M','M',7000,10)")
  order=self.request('/api/orders/place',{
   'items':[{'id':2,'variant_id':21,'quantity':1}],
   'customer_name':'Second test buyer','phone':'01700000001',
   'delivery_address':'Second test street, Dhaka','delivery_zone':'dhaka',
   'payment_method':'cod','delivery_confirmed':True,
   'request_key':'store-two-pending-order-001',
  },user=4,status=201)
  store_two=self.request('/api/business/insights?days=7',user=5)
  self.assertEqual(store_two['pending_orders'],1)
  self.assertEqual(len(store_two['pending_orders_list']),1)
  self.assertEqual(store_two['pending_orders_list'][0]['order_id'],order['order_id'])
  self.assertEqual(store_two['pending_orders_list'][0]['sales_paisa'],7000)
  self.assertEqual(
   self.request('/api/business/insights?days=7',user=2)['pending_orders_list'],
   [],
  )
  admin_pending=self.request('/api/business/insights?days=7',user=3)
  self.assertEqual(admin_pending['pending_orders'],1)
  self.assertEqual(admin_pending['pending_orders_list'][0]['order_id'],order['order_id'])
  self.assertEqual(
   self.request('/api/business/insights?days=7&store=2',user=3)['pending_orders_list'],
   admin_pending['pending_orders_list'],
  )
 def receipt(self,key='commission-test-key-001',amount=500):
  return {'store_id':1,'amount_paisa':amount,'payment_date':datetime.now(timezone.utc).strftime('%Y-%m-%d'),'method':'Cash','reference':'test-receipt','request_key':key}
 def test_five_percent_manual_then_withheld_no_double_charge(self):
  _,iid,_=self.order();self.deliver(iid)
  d=self.request('/api/business/overview',user=2);self.assertEqual(d['commission']['due_paisa'],1000)
  data=self.receipt();self.request('/api/business/receipt',data,user=2,status=403)
  self.request('/api/business/receipt',data,user=3);self.request('/api/business/receipt',data,user=3)
  self.request('/api/business/receipt',{**data,'amount_paisa':501},user=3,status=409)
  self.assertEqual(self.request('/api/business/overview',user=2)['commission']['due_paisa'],500)
  self.request('/api/finance/collect',{'item_id':iid,'reference':'COD-collect'},user=3)
  c=self.request('/api/business/overview',user=2)['commission'];self.assertEqual((c['due_paisa'],c['credit_paisa']),(0,500))
  balance=self.request('/api/finance',user=2)['balances'][0];self.assertEqual(balance['available_paisa'],19500)
  self.request('/api/business/receipt',self.receipt('commission-test-key-002'),user=3,status=409)
  self.request('/api/finance/rate',{'commission_bps':1000},user=3,status=403)
  self.request('/api/business/statement?store=2',user=2,status=403)
  self.request('/api/business/statement?store=1',user=2,raw=True)
 def test_branding_ownership_admin_profile_and_statement_pdf(self):
  import base64,urllib.request,importlib.util
  raw=(Path(__file__).resolve().parents[1]/'frontend/assets/categories/fashion.webp').read_bytes()
  encoded=base64.b64encode(raw).decode()
  self.request('/api/business/branding',{'store_id':2,'kind':'banner','image_base64':encoded},user=2,status=403)
  self.request('/api/business/branding',{'store_id':1,'kind':'banner','image_base64':encoded},user=2)
  d=self.request('/api/business/storefront?id=1',user=None);self.assertTrue(d['store']['banner'])
  self.request('/api/business/profile-media',{'kind':'avatar','image_base64':encoded},user=2,status=403)
  self.request('/api/business/profile-media',{'kind':'avatar','image_base64':encoded},user=3)
  self.assertTrue(self.request('/api/business/overview',user=3)['profile_media']['avatar'])
  self.request('/store.html?id=1',user=None,raw=True)
  if importlib.util.find_spec('reportlab'):
   request=urllib.request.Request(self.base+'/api/business/statement?store=1&format=pdf',headers={'Cookie':self.cookies[2]})
   with urllib.request.urlopen(request) as response:self.assertTrue(response.read().startswith(b'%PDF'))
 def test_refund_reverses_earned_fee_and_retains_manual_credit(self):
  _,iid,_=self.order();self.deliver(iid)
  self.request('/api/business/receipt',self.receipt(amount=1000),user=3)
  self.request('/api/finance/collect',{'item_id':iid,'reference':'COD refund test'},user=3)
  self.request('/api/tickets/create',{'kind':'refund','subject':'Refund request','body':'A delivered purchase refund','item_id':iid})
  tid=self.request('/api/tickets',user=3)['tickets'][0]['id']
  for state in ['investigating','approved']:self.request('/api/tickets/status',{'ticket_id':tid,'status':state},user=3)
  c=self.request('/api/business/overview',user=2)['commission'];self.assertEqual((c['earned_paisa'],c['withheld_paisa'],c['credit_paisa']),(0,0,1000))
  self.assertEqual(self.request('/api/finance',user=2)['balances'][0]['available_paisa'],1000)
 def test_notices_targeting_read_and_broadcast(self):
  self.request('/api/business/notice',{'title':'Test notice','body':'Payment due reminder','stores':[1]},user=2,status=403)
  self.request('/api/business/notice',{'title':'Test notice','body':'Payment due reminder','stores':[1]},user=3)
  n=self.request('/api/business/notices',user=2)['notices'][0];self.assertIsNone(n['read_at'])
  self.assertEqual(self.request('/api/business/notices',user=5)['notices'],[])
  self.request('/api/business/notice-read',{'notice_id':n['id']},user=5,status=404)
  self.request('/api/business/notice-read',{'notice_id':n['id']},user=2)
  self.assertEqual(self.request('/api/business/notices',user=3)['notices'][0]['read_count'],1)
  self.request('/api/business/notice',{'title':'Everyone','body':'A broadcast update','stores':'all'},user=3)
  self.assertEqual(len(self.request('/api/business/notices',user=5)['notices']),1)
 def test_concurrent_receipts_cannot_overcollect(self):
  _,iid,_=self.order();self.deliver(iid)
  def post(key):
   req=urllib.request.Request(self.base+'/api/business/receipt',data=json.dumps(self.receipt(key,1000)).encode(),headers={'Origin':self.base,'Content-Type':'application/json','Cookie':self.cookies[3]})
   try:r=urllib.request.urlopen(req)
   except urllib.error.HTTPError as e:r=e
   with r:return r.status
  with ThreadPoolExecutor(2) as pool:results=list(pool.map(post,['parallel-receipt-001','parallel-receipt-002']))
  self.assertEqual(sorted(results),[200,409]);self.assertEqual(self.request('/api/business/overview',user=2)['commission']['due_paisa'],0)
if __name__=='__main__':
 import unittest
 result=unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(BusinessTests));raise SystemExit(not result.wasSuccessful())
