from test_account_security import AccountSecurityTests,app
class CompletionTests(AccountSecurityTests):
 def test_sensitive_write_needs_recent_session_bound_reauth(self):
  with app.connect() as db:db.execute('DELETE FROM session_reauth WHERE token_hash=?',(app.hashlib.sha256(('3'*64).encode()).hexdigest(),))
  self.request('/api/finance/rate',{'commission_bps':500},user=3,status=428)
  self.request('/api/account/reauth',{'password':'wrong'},user=3,status=403)
  self.request('/api/account/reauth',{'password':'test-password-12345'},user=3)
  self.request('/api/finance/rate',{'commission_bps':500},user=3)
  with app.connect() as db:db.execute('UPDATE session_reauth SET verified_at=0')
  self.request('/api/finance/rate',{'commission_bps':600},user=3,status=428)
  self.request('/api/account/reauth',{'password':'test-password-12345'},user=1)
  self.request('/api/finance/rate',{'commission_bps':600},user=3,status=428)
 def test_sensitive_downloads_need_recent_confirmation(self):
  token=app.hashlib.sha256(('3'*64).encode()).hexdigest()
  with app.connect() as db:db.execute('DELETE FROM session_reauth WHERE token_hash=?',(token,))
  for path in (
   '/api/invoice?order_id=1',
   '/api/pro/export?kind=orders',
   '/api/private-files/download?id=1',
   '/api/workspace/campaigns/download.eml?id=1',
   '/api/admin/backup',
   '/api/business/statement?store=1&format=pdf',
   '/api/business/statement?store=1&format=pdf&format=html',
  ):
   self.request(path,user=3,status=428)
  self.request('/api/me',user=3,status=200)
  self.request('/api/account/reauth',{'password':'test-password-12345'},user=3)
  self.assertIn('order_id',self.request('/api/pro/export?kind=orders',user=3,raw=True))
  self.assertIn('Commission Statement',self.request('/api/business/statement?store=1',user=3,raw=True))
  import urllib.request
  req=urllib.request.Request(self.base+'/api/business/statement?store=1&format=pdf',headers={'Cookie':self.cookies[3],'Origin':self.base})
  with urllib.request.urlopen(req) as response:self.assertEqual(response.headers.get_content_type(),'application/pdf')
 def test_seller_inventory_export_needs_recent_confirmation(self):
  token=app.hashlib.sha256(('2'*64).encode()).hexdigest()
  with app.connect() as db:db.execute('DELETE FROM session_reauth WHERE token_hash=?',(token,))
  self.request('/api/seller/inventory.csv',user=2,status=428)
  self.request('/api/account/reauth',{'password':'test-password-12345'},user=2)
  self.assertIn('Test shirt',self.request('/api/seller/inventory.csv',user=2,raw=True))
 def test_public_media_quota_counts_variants_and_serializes_uploads(self):
  import base64,io,json,urllib.request,urllib.error
  from concurrent.futures import ThreadPoolExecutor
  from unittest.mock import patch
  from PIL import Image
  from media_validation import validate_image,responsive_variants
  image=io.BytesIO();Image.new('RGB',(1200,1600),(40,120,150)).save(image,'JPEG',quality=90)
  encoded=base64.b64encode(image.getvalue()).decode()
  normalized,ext=validate_image(encoded);filename='a'*32+'.'+ext
  variants=responsive_variants(normalized,filename)
  incoming=len(normalized)+sum(len(raw) for _,raw in variants)
  app.IMAGES.mkdir(parents=True,exist_ok=True)
  (app.IMAGES/('f'*32+'.webp')).write_bytes(b'x'*123)
  quota=123+incoming
  payload=json.dumps({'kind':'avatar','image_base64':encoded}).encode()
  def upload(_):
   req=urllib.request.Request(self.base+'/api/experience/media',data=payload,headers={'Origin':self.base,'Content-Type':'application/json','Cookie':self.cookies[1]})
   try:
    with urllib.request.urlopen(req) as response:return response.status
   except urllib.error.HTTPError as error:
    with error:return error.code
  with patch.object(app,'PUBLIC_MEDIA_QUOTA_BYTES',quota):
   with ThreadPoolExecutor(2) as pool:statuses=sorted(pool.map(upload,range(2)))
   self.assertEqual(statuses,[200,409])
  files=list(app.IMAGES.iterdir())
  self.assertEqual(sum(path.stat().st_size for path in files),quota)
  self.assertEqual(len(files),2+len(variants))
  with app.connect() as db:self.assertEqual(db.execute("SELECT count(*) FROM identity_media_history WHERE owner_type='user' AND owner_id=1 AND kind='avatar'").fetchone()[0],1)
 def test_local_storage_usage_is_admin_only_and_counts_public_reads(self):
  import base64,io,urllib.request
  from PIL import Image
  image=io.BytesIO();Image.new('RGB',(32,32),(40,120,150)).save(image,'JPEG')
  encoded=base64.b64encode(image.getvalue()).decode()
  self.request('/api/experience/media',{'kind':'avatar','image_base64':encoded},user=1)
  self.request('/api/admin/storage-usage',user=2,status=403)
  with app.connect() as db:
   filename=db.execute('SELECT avatar FROM profile_media WHERE user_id=1').fetchone()[0]
  req=urllib.request.Request(self.base+'/uploads/'+filename,headers={'Origin':self.base})
  with urllib.request.urlopen(req) as response:
   self.assertEqual(response.status,200)
   self.assertGreater(len(response.read()),0)
  report=self.request('/api/admin/storage-usage',user=3)
  self.assertEqual(report['provider'],'local_filesystem')
  self.assertEqual(report['monthly_operations']['public_upload']['requests'],1)
  self.assertEqual(report['monthly_operations']['public_read']['requests'],1)
  self.assertGreater(report['monthly_operations']['public_read']['bytes'],0)
  self.assertNotIn('path',report)
 def test_local_storage_limit_suspends_uploads_without_writing(self):
  import base64,io
  from PIL import Image
  from unittest.mock import patch
  app.IMAGES.mkdir(parents=True,exist_ok=True)
  sentinel=app.IMAGES/('f'*32+'.webp');sentinel.write_bytes(b'x'*100)
  before=set(path.name for path in app.IMAGES.iterdir())
  image=io.BytesIO();Image.new('RGB',(32,32),(40,120,150)).save(image,'JPEG')
  encoded=base64.b64encode(image.getvalue()).decode()
  with patch.object(app,'LOCAL_STORAGE_UPLOAD_SUSPEND_BYTES',100):
   self.request('/api/experience/media',{'kind':'avatar','image_base64':encoded},user=1,status=409)
   report=self.request('/api/admin/storage-usage',user=3)
  self.assertTrue(report['uploads_suspended'])
  self.assertEqual(report['suspension_reason'],'local_storage_limit')
  self.assertEqual(set(path.name for path in app.IMAGES.iterdir()),before)
 def test_local_storage_disk_reserve_suspends_uploads_without_writing(self):
  import base64,io,storage_usage
  from types import SimpleNamespace
  from PIL import Image
  from unittest.mock import patch
  app.IMAGES.mkdir(parents=True,exist_ok=True)
  before=set(path.name for path in app.IMAGES.iterdir())
  image=io.BytesIO();Image.new('RGB',(32,32),(40,120,150)).save(image,'JPEG')
  encoded=base64.b64encode(image.getvalue()).decode()
  disk=SimpleNamespace(free=app.LOCAL_STORAGE_FREE_SPACE_RESERVE_BYTES)
  with patch.object(storage_usage,'disk_usage',return_value=disk):
   self.request('/api/experience/media',{'kind':'avatar','image_base64':encoded},user=1,status=409)
  self.assertEqual(set(path.name for path in app.IMAGES.iterdir()),before)
 def test_reauth_account_limit_is_persistent(self):
  for _ in range(5):self.request('/api/account/reauth',{'password':'wrong'},user=3,status=403)
  app.init_db()
  self.request('/api/account/reauth',{'password':'test-password-12345'},user=3,status=429)
 def draft(self,title='A useful buying guide'):
  self.request('/api/workspace/save',{'kind':'content','title':title,'details':'A useful, honest guide for customers. '*8,'status':'planned','url':''},user=3)
  return self.request('/api/workspace/records?kind=content',user=3)['records'][0]
 def test_content_approval_snapshot_stale_revision_escape_and_lifecycle(self):
  import json
  row=self.draft('<script>alert(1)</script> A useful guide')
  self.request('/journal/'+str(row['id'])+'/invented',user=None,status=404,raw=True)
  uid=self.employee('seo_specialist')
  self.request('/api/workspace/tools/publish',{'record_id':row['id'],'revision':row['revision']},user=uid,status=403)
  self.request('/api/workspace/tools/publish',{'record_id':row['id'],'revision':row['revision']},user=3)
  records=self.request('/api/workspace/tools/content',user=3)['records'];slug=records[0]['slug'];url='/journal/'+str(row['id'])+'/'+slug
  page=self.request(url,user=None,raw=True);self.assertEqual(self.schemas(page)['headline'],row['title']);self.assertIn('&lt;script&gt;alert(1)&lt;/script&gt;',page);self.assertNotIn('<script>alert(1)</script>',page)
  self.assertIn('/sitemap-journal.xml?page=1',self.request('/sitemap.xml',user=None,raw=True))
  self.assertIn(url,self.request('/sitemap-journal.xml',user=None,raw=True))
  self.request('/api/workspace/save',{'id':row['id'],'revision':row['revision'],'kind':'content','title':'New guide title','details':'A new revised guide. '*8,'status':'planned','url':''},user=3)
  self.assertNotIn('<h1>New guide title</h1>',self.request(url,user=None,raw=True))
  self.request('/api/workspace/tools/publish',{'record_id':row['id'],'revision':row['revision']},user=3,status=409)
  self.request('/api/workspace/tools/publish',{'record_id':row['id'],'revision':row['revision']+1},user=3)
  self.assertIn('<h1>New guide title</h1>',self.request(url,user=None,raw=True))
  self.request('/api/workspace/tools/publish',{'record_id':row['id'],'revision':row['revision']+1},user=3)
  with app.connect() as db:self.assertEqual(db.execute('SELECT count(*) FROM article_history').fetchone()[0],2)
  self.request('/api/workspace/tools/unpublish',{'record_id':row['id'],'revision':row['revision']+1},user=3)
  self.request('/journal/'+str(row['id'])+'/new-guide-title',user=None,status=404,raw=True)
  self.assertNotIn('/journal/'+str(row['id'])+'/',self.request('/sitemap-journal.xml',user=None,raw=True))
 def test_product_feed_has_real_variant_price_stock_and_only_approved_products(self):
  import xml.etree.ElementTree as ET
  xml=self.request('/merchant-feed.xml',user=None,raw=True);tree=ET.fromstring(xml);ns={'g':'http://base.google.com/ns/1.0'}
  item=tree.find('channel/item');self.assertEqual(item.find('g:price',ns).text,'100.00 BDT');self.assertIn('variant=11',item.find('g:link',ns).text)
  with app.connect() as db:db.execute("UPDATE products SET status='pending' WHERE id=1")
  self.assertNotIn('<item>',self.request('/merchant-feed.xml',user=None,raw=True))
 def test_bounded_audit_runs_and_marketing_cannot_start_it(self):
  import time
  uid=self.employee('marketing_manager');self.request('/api/workspace/tools/audit-start',{},user=uid,status=403)
  jid=self.request('/api/workspace/tools/audit-start',{'after_id':0},user=3)['job_id']
  for _ in range(100):
   job=self.request('/api/workspace/tools/audits',user=3)['jobs'][0]
   if job['status'] not in ('queued','running'):break
   time.sleep(.03)
  self.assertEqual(job['status'],'completed');self.assertEqual(job['processed'],1);self.assertEqual(job['summary']['counts']['missing_main_image'],1)
 def test_opt_in_campaign_attribution_uses_ledger_and_opt_out_keeps_orders(self):
  import hashlib
  self.request('/api/marketing/event',{'event':'product_view','event_key':'no-consent-key-1234'},status=403)
  self.request('/api/marketing/consent',{'enabled':True})
  self.request('/api/marketing/event',{'event':'product_view','event_key':'consenting-event-1234','product_id':1,'source':'newsletter','medium':'email','campaign':'local-test'})
  order,item,data=self.order();self.request('/api/orders/place',data)
  with app.connect() as db:self.assertEqual(db.execute('SELECT count(*) FROM order_attribution').fetchone()[0],1)
  report=self.request('/api/workspace/marketing-report',user=3);self.assertEqual(report['campaigns'][0]['collected_less_refunds_paisa'],0)
  self.deliver(item);self.request('/api/finance/collect',{'item_id':item,'reference':'test collection'},user=3)
  report=self.request('/api/workspace/marketing-report',user=3);self.assertEqual(report['campaigns'][0]['collected_less_refunds_paisa'],20000)
  self.request('/api/tickets/create',{'kind':'refund','subject':'Return request','body':'A detailed refund request for a delivered order','item_id':item});tid=self.request('/api/tickets')['tickets'][0]['id']
  for state in ('investigating','approved'):self.request('/api/tickets/status',{'ticket_id':tid,'status':state},user=3)
  self.assertEqual(self.request('/api/workspace/marketing-report',user=3)['campaigns'][0]['collected_less_refunds_paisa'],0)
  uid=self.employee('seo_specialist');self.request('/api/workspace/marketing-report',user=uid,status=403)
  uid=self.employee('marketing_manager');self.assertEqual(self.request('/api/workspace/marketing-report',user=uid)['campaigns'][0]['orders'],1)
  self.request('/api/marketing/consent',{'enabled':False})
  with app.connect() as db:
   self.assertEqual(db.execute('SELECT count(*) FROM order_attribution').fetchone()[0],0);self.assertEqual(db.execute('SELECT count(*) FROM marketing_events').fetchone()[0],0);self.assertEqual(db.execute('SELECT count(*) FROM orders').fetchone()[0],1)
 def test_proxy_ip_headers_ignored_unless_peer_explicitly_trusted(self):
  from unittest.mock import patch
  import urllib.request,urllib.error,json
  def signup(n):
   request=urllib.request.Request(self.base+'/api/signup',data=b'{}',headers={'Origin':self.base,'Content-Type':'application/json','X-Real-IP':'203.0.113.'+str(n)})
   try:
    with urllib.request.urlopen(request) as r:return r.status
   except urllib.error.HTTPError as ex:return ex.code
  for n in range(1,21):self.assertEqual(signup(n),400)
  self.assertEqual(signup(21),429)
  app.init_db() # Restart cannot erase the IP bucket.
  self.assertEqual(signup(22),429)
  with patch.dict(app.os.environ,{'BONGORA_TRUSTED_PROXY_IPS':'127.0.0.1'}):self.assertEqual(signup(23),400)
 def test_campaign_parameters_survive_product_redirect_without_polluting_canonical(self):
  import urllib.request
  with urllib.request.urlopen(self.base+'/product.html?id=1&utm_source=local&utm_campaign=test') as r:
   self.assertIn('utm_source=local',r.url);page=r.read().decode()
  self.assertIn('rel="canonical" href="'+self.base+'/p/1/test-shirt"',page)
 def test_watch_uses_variant_price_and_real_scheduled_discount(self):
  from datetime import datetime,timedelta,timezone
  self.request('/api/wishlist/toggle',{'product_id':1})
  self.request('/api/notifications/preferences',{'product_alerts':True,'marketing_opt_in':False})
  with app.connect() as db:db.execute('UPDATE product_variants SET price_paisa=20000 WHERE id=11')
  self.request('/api/notifications/watch',{'product_id':1,'enabled':True})
  with app.connect() as db:
   self.assertEqual(db.execute('SELECT last_price FROM product_watches').fetchone()[0],20000)
   values={'flash_product_ids':'1','flash_discount_percent':'25','flash_start_utc':(datetime.now(timezone.utc)-timedelta(minutes=1)).isoformat(),'flash_end_utc':(datetime.now(timezone.utc)+timedelta(minutes=5)).isoformat()}
   for key,value in values.items():db.execute('INSERT INTO website_settings VALUES(?,?) ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value',(key,value))
  data=self.request('/api/notifications');self.assertTrue(any('Price decreased' in n['title'] for n in data['notifications']))
  with app.connect() as db:self.assertEqual(db.execute('SELECT last_price FROM product_watches').fetchone()[0],15000)
 def test_wsgi_gateway_preserves_checkout_sessions_and_head_semantics(self):
  import sys,threading
  from pathlib import Path
  from unittest.mock import patch
  from wsgiref.simple_server import make_server,WSGIRequestHandler
  sys.path.insert(0,str(Path(__file__).resolve().parents[1]));import wsgi
  class Quiet(WSGIRequestHandler):
   def log_message(self,*args):pass
  previous=self.base
  with patch.object(wsgi,'server',app):
   gateway=make_server('127.0.0.1',0,wsgi.application,handler_class=Quiet);thread=threading.Thread(target=gateway.serve_forever,daemon=True);thread.start()
   self.base='http://127.0.0.1:'+str(gateway.server_port)
   try:
    self.assertEqual(self.request('/healthz',user=None)['status'],'ok')
    order,_,data=self.order('wsgi-idempotency-key-0001');retry=self.request('/api/orders/place',data);self.assertEqual(order['order_id'],retry['order_id'])
    self.assertEqual(len(self.request('/api/orders')['orders']),1)
    import urllib.request
    with urllib.request.urlopen(urllib.request.Request(self.base+'/',method='HEAD')) as response:
     self.assertEqual(response.read(),b'');self.assertGreater(int(response.headers['Content-Length']),0);self.assertIn('Content-Security-Policy',response.headers)
    self.request('/api/account/sessions',user=None,status=401)
   finally:gateway.shutdown();gateway.server_close();thread.join();self.base=previous
 def test_wsgi_gateway_rejects_oversized_and_injected_headers(self):
  import io,sys
  from pathlib import Path
  sys.path.insert(0,str(Path(__file__).resolve().parents[1]));import wsgi
  def call(**values):
   status=[];env={'wsgi.input':io.BytesIO(b''),'REQUEST_METHOD':'POST','PATH_INFO':'/api/signup','CONTENT_LENGTH':'0',**values}
   body=wsgi.application(env,lambda s,h:status.append(s));return status[0],b''.join(body)
  self.assertTrue(call(CONTENT_LENGTH='2000001')[0].startswith('413'))
  self.assertTrue(call(HTTP_HOST='localhost\r\nInjected: yes')[0].startswith('400'))
 def test_local_security_observations_private_and_do_not_log_password_values(self):
  self.login('1@example.test','NEVER-LOG-THIS-PASSWORD',401)
  report=self.request('/api/security/overview',user=3)
  self.assertEqual(report['failed_authentication_last_24h'][0]['count'],1)
  self.assertNotIn('NEVER-LOG-THIS-PASSWORD',str(report));self.assertEqual(report['email_alerts'],'Not Connected')
  self.request('/api/security/overview',user=1,status=403)
  uid=self.employee('co_admin');self.request('/api/security/overview',user=uid,status=403)
 def test_category_metadata_is_unique_escaped_versioned_and_rollback_safe(self):
  rows=self.request('/api/workspace/tools/categories',user=3)['categories'];row=next(r for r in rows if r['name']=='Fashion & Clothing')
  before=self.request('/category.html?cat=Fashion+%26+Clothing',user=None,raw=True);self.assertIn('<title>Fashion &amp; Clothing | BongoraBD</title>',before)
  data={'category_id':row['id'],'revision':0,'title':'Fashion guide <safe>','description':'Carefully selected clothing from BongoraBD sellers.'}
  self.request('/api/workspace/tools/category-seo',data,user=3)
  self.request('/api/workspace/tools/category-seo',data,user=3,status=409)
  page=self.request('/category.html?cat=Fashion+%26+Clothing',user=None,raw=True);self.assertIn('<title>Fashion guide &lt;safe&gt;</title>',page)
  hid=self.request('/api/workspace/tools/category-history?category_id='+str(row['id']),user=3)['history'][0]['id']
  self.request('/api/workspace/tools/category-rollback',{'category_id':row['id'],'revision':1,'history_id':hid},user=3)
  self.assertIn('<title>Fashion &amp; Clothing | BongoraBD</title>',self.request('/category.html?cat=Fashion+%26+Clothing',user=None,raw=True))
 def test_category_page_renders_every_approved_product(self):
  with app.connect() as db:
   db.execute("UPDATE products SET status='approved',category='Fashion & Clothing' WHERE id=1")
   inserted=db.execute("INSERT INTO products(store_id,name,category,description,price_paisa,stock,status,created_at) VALUES(1,'Second test listing','Fashion & Clothing','A synthetic listing for category rendering',12000,2,'approved',?)",(app.now(),))
   second_id=inserted.lastrowid
  page=self.request('/category.html?cat=Fashion+%26+Clothing',user=None,raw=True)
  self.assertIn('2 matching products · Page 1 of 1',page)
  self.assertIn('data-product-id="1"',page)
  self.assertIn('data-product-id="'+str(second_id)+'"',page)
  self.assertNotIn('এই ক্যাটাগরিতে এখনো অনুমোদিত পণ্য নেই',page)
 def test_cancelled_order_invoice_has_no_shipping_due_and_original_order_unchanged(self):
  import urllib.request
  from unittest.mock import patch
  import invoice_export
  order,item,_=self.order();self.request('/api/orders/cancel',{'item_id':item})
  with app.connect() as db:original=tuple(db.execute('SELECT shipping_paisa,total_paisa FROM orders WHERE id=?',(order['order_id'],)).fetchone())
  with patch.object(invoice_export,'render_invoice',wraps=invoice_export.render_invoice) as renderer:
   with urllib.request.urlopen(urllib.request.Request(self.base+'/api/invoice?order_id='+str(order['order_id'])+'&format=png',headers={'Cookie':self.cookies[1]})) as response:self.assertTrue(response.read().startswith(b'\x89PNG'))
   invoice=renderer.call_args.args[0];self.assertEqual(invoice['shipping'],0);self.assertEqual(invoice['total'],0)
  with app.connect() as db:self.assertEqual(tuple(db.execute('SELECT shipping_paisa,total_paisa FROM orders WHERE id=?',(order['order_id'],)).fetchone()),original)
 def test_scheduled_seo_report_dry_run_preserves_copy_and_apply_is_permission_scoped(self):
  import tempfile,subprocess,sys,sqlite3,json,hashlib
  from pathlib import Path
  from contextlib import closing
  root=Path(__file__).resolve().parents[1]
  with tempfile.TemporaryDirectory() as td:
   target=Path(td)/'copy.sqlite3'
   with closing(sqlite3.connect(app.DB)) as old,closing(sqlite3.connect(target)) as new:old.backup(new)
   command=[sys.executable,'-B',str(root/'Run_SEO_Audit.py'),'--database',str(target),'--actor-id','3','--report-dir',str(Path(td)/'reports')]
   before=hashlib.sha256(target.read_bytes()).hexdigest();dry=subprocess.run(command,capture_output=True,text=True);self.assertEqual(dry.returncode,0,dry.stderr);self.assertTrue(json.loads(dry.stdout)['dry_run']);self.assertEqual(hashlib.sha256(target.read_bytes()).hexdigest(),before)
   run=subprocess.run(command+['--apply'],capture_output=True,text=True);self.assertEqual(run.returncode,0,run.stderr);self.assertEqual(json.loads(run.stdout)['status'],'completed');self.assertTrue(list((Path(td)/'reports').glob('seo-audit-*.json')))
   denied=subprocess.run([*command[:5],'--actor-id','1','--apply'],capture_output=True,text=True);self.assertNotEqual(denied.returncode,0)
 def test_suspension_revokes_sessions_hides_seller_and_preserves_history(self):
  order,item,data=self.order()
  with app.connect() as db:before=tuple(db.execute('SELECT password_hash,role FROM users WHERE id=2').fetchone());product=tuple(db.execute('SELECT name,status,stock FROM products WHERE id=1').fetchone())
  self.request('/api/admin/accounts/state',{'user_id':2,'revision':0,'active':False,'reason':'Temporarily paused for a verified support investigation'},user=3)
  self.request('/api/seller/products',user=2,status=401)
  self.login('2@example.test','test-password-12345',403,route='/api/seller-signin')
  self.request('/product.html?id=1',user=None,status=404,raw=True)
  self.request('/store.html?id=1',user=None,status=404,raw=True)
  self.assertNotIn('/p/1/',self.request('/sitemap.xml',user=None,raw=True))
  self.assertEqual(self.request('/api/product?id=1',user=None)['product'],None)
  self.request('/api/orders/place',{**data,'request_key':'new-after-suspend-1234'},status=409)
  self.assertEqual(self.request('/api/orders')['orders'][0]['id'],order['order_id'])
  with app.connect() as db:self.assertEqual(tuple(db.execute('SELECT password_hash,role FROM users WHERE id=2').fetchone()),before);self.assertEqual(tuple(db.execute('SELECT name,status,stock FROM products WHERE id=1').fetchone()),product)
  self.request('/api/admin/accounts/state',{'user_id':2,'revision':1,'active':True,'reason':'Investigation complete; restore normal store access'},user=3)
  self.request('/api/seller/products',user=2,status=401)
  self.request('/product.html?id=1',user=None,raw=True)
  self.request('/api/admin/accounts/state',{'user_id':3,'revision':0,'active':False,'reason':'Cannot suspend the primary owner through this API'},user=3,status=403)
 def test_support_employee_assignment_respects_active_permission(self):
  uid=self.employee('support_agent')
  ticket=self.request('/api/tickets/create',{'kind':'support','subject':'Help with account','body':'I need assistance with my account details'})
  tid=self.request('/api/tickets')['tickets'][0]['id']
  self.request('/api/pro/triage',{'ticket_id':tid,'priority':'high','agent_id':uid},user=3)
  self.request('/api/pro/triage',{'ticket_id':tid,'priority':'high','agent_id':1},user=3,status=400)
  self.request('/api/tickets/status',{'ticket_id':tid,'status':'resolved'},user=uid,status=403)
 def test_offline_owner_recovery_on_copy_preserves_other_accounts_and_media(self):
  import tempfile,sqlite3,sys
  from pathlib import Path
  from contextlib import closing
  sys.path.insert(0,str(Path(__file__).resolve().parents[1]));import Recover_Admin
  with tempfile.TemporaryDirectory() as td:
   root=Path(td);(root/'backend/uploads').mkdir(parents=True);(root/'backend/server.py').write_text('# synthetic copy')
   (root/'backend/uploads/original.webp').write_bytes(b'unchanged fixture media')
   with closing(sqlite3.connect(app.DB)) as old,closing(sqlite3.connect(root/'backend/bongora.sqlite3')) as new:old.backup(new)
   self.assertTrue(Recover_Admin.recover(root,'3@example.test')['dry_run'])
   with self.assertRaises(ValueError):Recover_Admin.recover(root,'1@example.test','new-password-123',apply=True)
   result=Recover_Admin.recover(root,'3@example.test','G7!hR2vQ',apply=True);self.assertTrue(result['sessions_revoked'])
   with closing(sqlite3.connect(root/'backend/bongora.sqlite3')) as db:
    self.assertTrue(app.verify_password('G7!hR2vQ',db.execute('SELECT password_hash FROM users WHERE id=3').fetchone()[0]));self.assertEqual(db.execute('SELECT password_hash FROM users WHERE id=1').fetchone()[0],self.password);self.assertEqual(db.execute('SELECT count(*) FROM sessions WHERE user_id=3').fetchone()[0],0)
   self.assertEqual((root/'backend/uploads/original.webp').read_bytes(),b'unchanged fixture media');self.assertTrue(list((root/'backups').glob('*/restore-data.zip')))
