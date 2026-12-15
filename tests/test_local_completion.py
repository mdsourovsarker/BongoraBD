"""0.22 security/document/approval workflows, synthetic DB/media only."""
from test_production_gateway import ProductionGatewayTests,app
import hashlib,time,urllib.request,urllib.error,json
class LocalCompletionTests(ProductionGatewayTests):
 def test_reauthentication_rotates_cookie_rejects_old_token_and_preserves_absolute_expiry(self):
  old=self.cookies[3];digest=hashlib.sha256(old.split('=',1)[1].encode()).hexdigest()
  with app.connect() as db:expiry=db.execute('SELECT expires_at FROM sessions WHERE token_hash=?',(digest,)).fetchone()[0]
  self.request('/api/account/reauth',{'password':'test-password-12345'},user=3)
  self.assertNotEqual(old,self.cookies[3]);new=hashlib.sha256(self.cookies[3].split('=',1)[1].encode()).hexdigest()
  with app.connect() as db:self.assertIsNone(db.execute('SELECT 1 FROM sessions WHERE token_hash=?',(digest,)).fetchone());self.assertEqual(db.execute('SELECT expires_at FROM sessions WHERE token_hash=?',(new,)).fetchone()[0],expiry)
  current=self.cookies[3];self.cookies[3]=old;self.request('/api/account/sessions',user=3,status=401);self.cookies[3]=current;self.request('/api/account/sessions',user=3)
 def test_idle_expiry_cannot_be_revived_by_poll_or_sensitive_post(self):
  self.request('/profile.html',user=1,raw=True)
  with app.connect() as db:
   db.execute('INSERT OR REPLACE INTO session_activity VALUES(?,?)',(hashlib.sha256(('3'*64).encode()).hexdigest(),int(time.time())-1801))
   db.execute('UPDATE session_activity SET last_seen=0 WHERE token_hash=?',(hashlib.sha256(('1'*64).encode()).hexdigest(),))
  self.assertIsNone(self.request('/api/me',user=3)['user']);self.request('/api/account/sessions',user=3,status=401)
  self.request('/api/finance/rate',{'commission_bps':500},user=3,status=401);self.request('/api/account/sessions',user=1,status=401)
 def test_denied_authorization_is_logged_without_query_password_or_token(self):
  self.request('/api/finance?secret=do-not-log-this',user=1,status=403)
  for _ in range(100):
   with app.connect() as db:rows=[dict(r) for r in db.execute("SELECT * FROM security_events WHERE event LIKE 'access_denied:%'")]
   if rows:break
   time.sleep(.01)
  self.assertTrue(rows);encoded=json.dumps(rows);self.assertNotIn('do-not-log-this',encoded);self.assertNotIn(self.cookies[1],encoded)
 def test_offline_weak_password_policy_only_applies_to_new_passwords(self):
  self.request('/api/signup',{'fullname':'New test user','email':'new@example.test','password':'password123456'},user=None,status=400)
  self.request('/api/account/change-password',{'current_password':'test-password-12345','new_password':'bongora123456'},user=1,status=400)
  with app.connect() as db:db.execute('UPDATE users SET password_hash=? WHERE id=1',(app.make_password('password123456'),))
  self.login('1@example.test','password123456') # Existing accounts never reset/locked by the new policy.
 def test_private_kyc_image_lifecycle_and_role_isolation(self):
  case=self.request('/api/private-files/kyc-open',{},user=2)['case_id'];payload={'kind':'kyc','reference_id':case,'image_base64':self.image()}
  fid=self.request('/api/private-files/upload',payload,user=2)['file_id'];self.request('/api/private-files/list?kind=kyc&reference_id='+str(case),user=2)
  self.request('/api/private-files/list?kind=kyc&reference_id='+str(case),user=5,status=403)
  staff=self.employee('support_agent');self.request('/api/private-files/list?kind=kyc&reference_id='+str(case),user=staff,status=403)
  self.request('/api/private-files/kyc-submit',{'case_id':case,'revision':0,'reason':'Please verify these synthetic test documents'},user=2)
  self.request('/api/private-files/upload',payload,user=2,status=409)
  review={'case_id':case,'revision':1,'status':'approved','reason':'Synthetic documents manually reviewed for this test'}
  self.request('/api/private-files/kyc-review',review,user=2,status=403);self.request('/api/private-files/kyc-review',review,user=3)
  self.request('/api/private-files/kyc-review',review,user=3,status=409)
  req=urllib.request.Request(self.base+'/api/private-files/download?id='+str(fid),headers={'Cookie':self.cookies[2]})
  with urllib.request.urlopen(req) as r:self.assertEqual(r.headers['Content-Type'],'image/webp');self.assertIn('no-store',r.headers['Cache-Control']);self.assertTrue(r.read().startswith(b'RIFF'))
  report=self.request('/api/admin/storage-usage',user=3)
  self.assertEqual(report['monthly_operations']['private_upload']['requests'],1)
  self.assertEqual(report['monthly_operations']['private_read']['requests'],2)
  self.assertGreater(report['monthly_operations']['private_read']['bytes'],0)
  self.request('/api/private-files/download?id='+str(fid),user=1,status=403);self.request('/api/private-files/download?id='+str(fid),user=None,status=401)
  with app.connect() as db:name=db.execute('SELECT storage_name FROM private_files WHERE id=?',(fid,)).fetchone()[0]
  self.assertNotIn(name,str(report))
  self.request('/uploads/'+name,user=None,status=404,raw=True);self.request('/backend/private/'+name,user=None,status=404,raw=True)
 def test_private_upload_obeys_global_storage_suspend_limit(self):
  from unittest.mock import patch
  case=self.request('/api/private-files/kyc-open',{},user=2)['case_id']
  payload={'kind':'kyc','reference_id':case,'image_base64':self.image()}
  with patch.object(app,'LOCAL_STORAGE_UPLOAD_SUSPEND_BYTES',0):
   self.request('/api/private-files/upload',payload,user=2,status=409)
  private_directory=app.IMAGES.parent/'private'
  self.assertEqual(list(private_directory.iterdir()),[])
  with app.connect() as db:
   self.assertEqual(db.execute("SELECT count(*) FROM private_files WHERE status='active'").fetchone()[0],0)
 def test_ticket_image_attachment_support_scope_and_malicious_upload(self):
  self.request('/api/tickets/create',{'kind':'support','subject':'Private attachment test','body':'Help with a synthetic document'})
  tid=self.request('/api/tickets')['tickets'][0]['id'];path='/api/private-files/list?kind=ticket&reference_id='+str(tid)
  staff=self.employee('support_agent');self.request('/api/private-files/upload',{'kind':'ticket','reference_id':tid,'image_base64':self.image()})
  self.request(path,user=staff);self.request(path,user=3);self.request(path,user=4,status=403)
  self.request('/api/private-files/upload',{'kind':'ticket','reference_id':tid,'image_base64':'PHN2ZyBvbmxvYWQ9ImFsZXJ0KDEpIi8+'},status=400)
  seo=self.employee('seo_specialist');self.request(path,user=seo,status=403)
 def finance_case(self):
  order,item,_=self.order();self.deliver(item);self.request('/api/finance/collect',{'item_id':item,'reference':'Synthetic collected COD'},user=3)
  self.request('/api/financial-approvals/policy',{'revision':0,'refund_threshold_paisa':10000,'payout_threshold_paisa':10000},user=3)
  return item
 def test_large_refund_needs_distinct_reviewer_and_exactly_one_ledger_entry(self):
  reviewer=self.employee('custom',['finance_approve']);item=self.finance_case()
  self.request('/api/tickets/create',{'kind':'refund','subject':'Refund a test purchase','body':'Please review this synthetic return','item_id':item})
  tid=self.request('/api/tickets')['tickets'][0]['id'];self.request('/api/tickets/status',{'ticket_id':tid,'status':'investigating'},user=3)
  payload={'ticket_id':tid,'status':'approved'};pending=self.request('/api/tickets/status',payload,user=3,status=202)
  aid=pending['approval_required'];self.assertEqual(self.request('/api/tickets/status',payload,user=3,status=202)['approval_required'],aid)
  with app.connect() as db:self.assertEqual(db.execute("SELECT count(*) FROM financial_entries WHERE kind='refund'").fetchone()[0],0)
  self.request('/api/financial-approvals/review',{'approval_id':aid,'revision':0,'status':'approved','reason':'Self approval is forbidden in this test'},user=3,status=403)
  self.request('/api/financial-approvals/review',{'approval_id':aid,'revision':0,'status':'approved','reason':'Independent reviewer examined synthetic collection and return'},user=reviewer)
  self.request('/api/tickets/status',payload,user=3);self.request('/api/tickets/status',payload,user=3,status=409)
  with app.connect() as db:self.assertEqual(db.execute("SELECT count(*) FROM financial_entries WHERE kind='refund'").fetchone()[0],1);self.assertEqual(db.execute('SELECT status FROM financial_approvals WHERE id=?',(aid,)).fetchone()[0],'consumed')
 def test_private_attachment_backup_restore_on_copy(self):
  import tempfile,shutil,sqlite3,sys
  from pathlib import Path
  from contextlib import closing
  from unittest.mock import patch
  sys.path.insert(0,str(Path(__file__).resolve().parents[1]));import Safe_Update,Restore_Backup
  case=self.request('/api/private-files/kyc-open',{},user=2)['case_id'];fid=self.request('/api/private-files/upload',{'kind':'kyc','reference_id':case,'image_base64':self.image()},user=2)['file_id']
  with tempfile.TemporaryDirectory() as td:
   root=Path(td);(root/'backend').mkdir();shutil.copytree(app.IMAGES.parent/'private',root/'backend/private')
   with closing(sqlite3.connect(app.DB)) as old,closing(sqlite3.connect(root/'backend/bongora.sqlite3')) as new:old.backup(new)
   file=next((root/'backend/private').iterdir());before=file.read_bytes()
   with patch.object(Safe_Update,'ROOT',root),patch.object(Restore_Backup,'ROOT',root):
    snapshot=Safe_Update.backup();file.write_bytes(b'tampered disposable file');Restore_Backup.restore(snapshot/'restore-data.zip')
   self.assertEqual(file.read_bytes(),before)
 def test_xlsx_preview_authoritative_atomic_idempotent_commit_and_ownership(self):
  import bulk_products,base64
  raw=bulk_products.template();request={'format':'xlsx','file_base64':base64.b64encode(raw).decode()}
  before=self.request('/api/seller/products',user=2)['products']
  result=self.request('/api/seller/bulk/preview',request,user=2);bid=result['batch_id'];self.assertEqual(result['products'][0]['variants'][0]['stock'],5)
  self.assertEqual(len(self.request('/api/seller/products',user=2)['products']),len(before))
  self.request('/api/seller/bulk/commit',{'batch_id':bid},user=5,status=404)
  saved=self.request('/api/seller/bulk/commit',{'batch_id':bid,'store_id':2,'price_paisa':1,'status':'approved'},user=2)
  self.assertEqual(self.request('/api/seller/bulk/commit',{'batch_id':bid},user=2),saved)
  with app.connect() as db:
   row=db.execute('SELECT store_id,price_paisa,status,stock FROM products WHERE id=?',(saved['product_ids'][0],)).fetchone();self.assertEqual(tuple(row),(1,10000,'pending',5))
   self.assertEqual(db.execute('SELECT count(*) FROM product_variants WHERE product_id=?',(saved['product_ids'][0],)).fetchone()[0],1)
 def test_bulk_spreadsheet_formula_zip_bomb_xml_entity_and_mass_assignment_rejected(self):
  import bulk_products,base64,zipfile,io
  def upload(raw):return self.request('/api/seller/bulk/preview',{'format':'xlsx','file_base64':base64.b64encode(raw).decode()},user=2,status=400)
  original=bulk_products.template()
  for changed in ['<worksheet><!DOCTYPE x [<!ENTITY a "x">]></worksheet>','<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1"><f>HYPERLINK("http://example.test")</f><v>1</v></c></row></sheetData></worksheet>']:
   out=io.BytesIO()
   with zipfile.ZipFile(io.BytesIO(original)) as old,zipfile.ZipFile(out,'w') as new:
    for name in old.namelist():new.writestr(name,changed if name=='xl/worksheets/sheet1.xml' else old.read(name))
   upload(out.getvalue())
  out=io.BytesIO()
  with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:z.writestr('xl/worksheets/sheet1.xml','x'*5_000_001)
  upload(out.getvalue())
  csv='name,category,price_bdt,stock,store_id\nBad product,Fashion & Clothing,1,1,2\n'
  self.request('/api/seller/bulk/preview',{'format':'csv','file_base64':base64.b64encode(csv.encode()).decode()},user=2,status=400)
 def test_bulk_expired_preview_and_category_change_prevent_partial_import(self):
  import bulk_products,base64
  bid=self.request('/api/seller/bulk/preview',{'format':'xlsx','file_base64':base64.b64encode(bulk_products.template()).decode()},user=2)['batch_id']
  with app.connect() as db:db.execute('UPDATE product_import_batches SET created_at=0 WHERE id=?',(bid,));before=db.execute('SELECT count(*) FROM products').fetchone()[0]
  self.request('/api/seller/bulk/commit',{'batch_id':bid},user=2,status=409)
  with app.connect() as db:self.assertEqual(db.execute('SELECT count(*) FROM products').fetchone()[0],before)
 def create_store_staff(self,permissions=None):
  data={'fullname':'Store helper','email':'store-helper@example.test','password':'temporary-store-pass-123','staff_role':'custom','permissions':permissions or ['products_manage','orders_manage']}
  uid=self.request('/api/seller-staff/create',data,user=2)['user_id']
  def signin(password):
   req=urllib.request.Request(self.base+'/api/seller-signin',data=json.dumps({'email':data['email'],'password':password}).encode(),headers={'Content-Type':'application/json','Origin':self.base})
   with urllib.request.urlopen(req) as r:self.cookies[uid]=r.headers['Set-Cookie'].split(';',1)[0]
  signin(data['password']);self.request('/api/seller/products',user=uid,status=403)
  self.request('/api/account/change-password',{'current_password':data['password'],'new_password':'store-owned-pass-123'},user=uid);signin('store-owned-pass-123');return uid
 def test_seller_staff_product_order_scope_no_owner_finance_privilege_and_revocation(self):
  uid=self.create_store_staff();self.assertEqual(self.request('/api/me',user=uid)['user']['role'],'seller_staff')
  rows=self.request('/api/seller/products',user=uid)['products'];self.assertEqual([r['id'] for r in rows],[1])
  self.request('/api/seller/product-edit',{'product_id':999,'name':'Not my product','category':'Fashion & Clothing','description':'A synthetic other store product','short_description':'','stock':1,'price_paisa':10000},user=uid,status=404)
  with app.connect() as db:db.execute("INSERT INTO products(id,store_id,name,category,description,price_paisa,stock,status,created_at) VALUES(2,2,'Other store product','Fashion & Clothing','Another synthetic product',10000,5,'approved',?)",(app.now(),))
  self.request('/api/seller/product-options?id=2',user=uid,status=404)
  self.request('/api/finance',user=uid,status=403);self.request('/api/seller-staff/create',{'fullname':'Escalation attempt'},user=uid,status=403)
  order,item,_=self.order();self.request('/api/orders/item-status',{'item_id':item,'status':'processing'},user=uid)
  self.request('/api/seller-staff/list',user=5)['staff']==[]
  self.request('/api/seller-staff/update',{'user_id':uid,'revision':0,'active':True,'fullname':'Store helper','staff_role':'read_only','permissions':['products_read']},user=2)
  self.request('/api/seller-staff/self',user=uid,status=401)
 def test_store_staff_cannot_delegate_permissions_or_act_after_owner_suspension(self):
  uid=self.create_store_staff(['products_read'])
  self.request('/api/orders',user=uid,status=403);self.request('/api/discovery/config',user=uid,status=403)
  self.request('/api/seller-staff/update',{'user_id':uid,'revision':0,'active':True,'fullname':'Store helper','staff_role':'custom','permissions':['finance_manage']},user=2,status=400)
  self.request('/api/admin/accounts/state',{'user_id':2,'revision':0,'active':False,'reason':'Synthetic owner suspension revokes delegated staff too'},user=3)
  self.request('/api/seller-staff/self',user=uid,status=401)
 def test_campaign_approval_opt_in_outbox_idempotency_unsubscribe_and_no_delivery(self):
  from datetime import datetime,timezone,timedelta
  self.request('/api/notifications/preferences',{'product_alerts':True,'marketing_opt_in':True},user=1)
  manager=self.employee('marketing_manager');seo=self.employee('seo_specialist')
  data={'title':'Honest local newsletter','subject':'Hello {name}','body':'A useful store update. {unsubscribe_url}','segment':'newsletter','scheduled_at':(datetime.now(timezone.utc)-timedelta(minutes=1)).isoformat()}
  cid=self.request('/api/workspace/campaigns/save',data,user=manager)['campaign_id']
  self.request('/api/workspace/campaigns/prepare',{'campaign_id':cid,'after_user_id':0},user=manager,status=409)
  self.request('/api/workspace/campaigns/approve',{'campaign_id':cid,'revision':0},user=manager,status=403)
  self.request('/api/workspace/campaigns/list',user=seo,status=403)
  self.request('/api/workspace/campaigns/approve',{'campaign_id':cid,'revision':0},user=3)
  first=self.request('/api/workspace/campaigns/prepare',{'campaign_id':cid,'after_user_id':0},user=manager);self.assertEqual(first['prepared'],1);self.assertEqual(first['delivery'],'Not Connected')
  self.assertEqual(self.request('/api/workspace/campaigns/prepare',{'campaign_id':cid,'after_user_id':0},user=manager)['prepared'],0)
  with app.connect() as db:
   row=db.execute('SELECT * FROM email_outbox').fetchone();self.assertEqual(row['user_id'],1);self.assertEqual(row['status'],'queued');oid=row['id'];body=row['body']
  req=urllib.request.Request(self.base+'/api/workspace/campaigns/download.eml?id='+str(oid),headers={'Cookie':self.cookies[manager]})
  with urllib.request.urlopen(req) as r:self.assertIn(b'X-Unsent: 1',r.read());self.assertIn('no-store',r.headers['Cache-Control'])
  import re
  token=re.search(r'token=([^\s]+)',body)[1];self.request('/api/marketing/unsubscribe',{'token':token},user=None);self.request('/api/marketing/unsubscribe',{'token':token},user=None)
  with app.connect() as db:self.assertEqual(tuple(db.execute('SELECT product_alerts,marketing_opt_in FROM notification_preferences WHERE user_id=1').fetchone()),(1,0));self.assertEqual(tuple(db.execute('SELECT status,body FROM email_outbox WHERE id=?',(oid,)).fetchone()),('withdrawn',''))
  self.request('/api/workspace/campaigns/download.eml?id='+str(oid),user=manager,status=403)
 def test_campaign_edits_reset_approval_and_job_dry_run_preserves_database_copy(self):
  import tempfile,sqlite3,hashlib,subprocess,sys
  from pathlib import Path
  from contextlib import closing
  from datetime import datetime,timezone,timedelta
  self.request('/api/notifications/preferences',{'product_alerts':False,'marketing_opt_in':True},user=1)
  d={'title':'Local campaign schedule','subject':'Useful update','body':'Hello {name}. News from BongoraBD.','segment':'newsletter','scheduled_at':(datetime.now(timezone.utc)-timedelta(minutes=1)).isoformat()}
  cid=self.request('/api/workspace/campaigns/save',d,user=3)['campaign_id'];self.request('/api/workspace/campaigns/approve',{'campaign_id':cid,'revision':0},user=3)
  with tempfile.TemporaryDirectory() as td:
   dbpath=Path(td)/'copy.sqlite3'
   with closing(sqlite3.connect(app.DB)) as old,closing(sqlite3.connect(dbpath)) as new:old.backup(new)
   root=Path(__file__).resolve().parents[1];command=[sys.executable,'-B',str(root/'Run_Marketing_Jobs.py'),'--database',str(dbpath),'--actor-id','3']
   before=hashlib.sha256(dbpath.read_bytes()).hexdigest();dry=subprocess.run(command,capture_output=True,text=True);self.assertEqual(dry.returncode,0,dry.stderr);self.assertEqual(hashlib.sha256(dbpath.read_bytes()).hexdigest(),before)
   run=subprocess.run(command+['--apply'],capture_output=True,text=True);self.assertEqual(run.returncode,0,run.stderr);self.assertEqual(json.loads(run.stdout)['campaigns'][0]['prepared'],1)
  self.request('/api/workspace/campaigns/save',{**d,'id':cid,'revision':1,'subject':'Changed subject'},user=3)
  self.request('/api/workspace/campaigns/prepare',{'campaign_id':cid,'after_user_id':0},user=3,status=409)
 def test_large_payout_needs_independent_approval_for_each_financial_transition(self):
  reviewer=self.employee('custom',['finance_approve']);item=self.finance_case()
  self.request('/api/finance/payout-request',{'amount_paisa':10000},user=2)
  with app.connect() as db:pid=db.execute('SELECT id FROM seller_payouts').fetchone()[0]
  for state,reference in [('approved',''),('paid','Synthetic-bank-reference')]:
   data={'payout_id':pid,'status':state,'reference':reference}
   aid=self.request('/api/finance/payout-status',data,user=3,status=202)['approval_required']
   self.request('/api/financial-approvals/review',{'approval_id':aid,'revision':0,'status':'approved','reason':'Independently reviewed the synthetic payout details'},user=reviewer)
   self.request('/api/finance/payout-status',data,user=3)
  self.request('/api/finance/payout-status',data,user=3,status=409)
  with app.connect() as db:self.assertEqual(db.execute('SELECT count(*) FROM seller_payouts').fetchone()[0],1);self.assertEqual(db.execute("SELECT count(*) FROM financial_approvals WHERE status='consumed'").fetchone()[0],2)
 def test_private_media_encryption_external_key_and_tamper_rejection(self):
  import tempfile,os
  from pathlib import Path
  from unittest.mock import patch
  with tempfile.TemporaryDirectory() as td:
   key=Path(td)/'external.key';key.write_bytes(b'k'*32);key.chmod(0o600)
   with patch.dict(app.os.environ,{'BONGORA_PRIVATE_MEDIA_KEY_FILE':str(key)}):
    case=self.request('/api/private-files/kyc-open',{},user=2)['case_id'];fid=self.request('/api/private-files/upload',{'kind':'kyc','reference_id':case,'image_base64':self.image()},user=2)['file_id']
    with app.connect() as db:name=db.execute('SELECT storage_name FROM private_files WHERE id=?',(fid,)).fetchone()[0]
    self.assertTrue(name.endswith('.bin'));path=app.IMAGES.parent/'private'/name;raw=path.read_bytes();self.assertFalse(raw.startswith(b'RIFF'))
    req=urllib.request.Request(self.base+'/api/private-files/download?id='+str(fid),headers={'Cookie':self.cookies[2]})
    with urllib.request.urlopen(req) as r:self.assertTrue(r.read().startswith(b'RIFF'))
    path.write_bytes(raw[:-1]+bytes([raw[-1]^1]));self.request('/api/private-files/download?id='+str(fid),user=2,status=503)
 def test_private_attachment_delete_is_uploader_scoped_and_stops_download(self):
  case=self.request('/api/private-files/kyc-open',{},user=2)['case_id'];fid=self.request('/api/private-files/upload',{'kind':'kyc','reference_id':case,'image_base64':self.image()},user=2)['file_id']
  self.request('/api/private-files/delete',{'file_id':fid},user=5,status=403)
  self.request('/api/private-files/delete',{'file_id':fid},user=2)
  self.request('/api/private-files/download?id='+str(fid),user=2,status=404)
 def test_public_help_is_server_rendered_canonical_and_in_sitemap(self):
  html=self.request('/info.html?topic=privacy',user=None,raw=True)
  self.assertIn('Your phone, email and delivery details',html);self.assertIn('<h1 id="info-title">Privacy &amp; Data</h1>',html);self.assertIn('content="index,follow"',html);self.assertIn('/info.html?topic=privacy',self.request('/sitemap.xml',user=None,raw=True))
  faq=self.request('/info.html?topic=faq',user=None,raw=True);shipping=self.request('/info.html?topic=shipping',user=None,raw=True);sitemap=self.request('/sitemap.xml',user=None,raw=True)
  self.assertIn('<h1 id="info-title">Frequently Asked Questions</h1>',faq);self.assertIn('href="'+self.base+'/info.html?topic=faq"',faq)
  self.assertIn('"@type": "FAQPage"',faq);self.assertIn('"@type": "Question"',faq)
  self.assertIn('<h1 id="info-title">Shipping Policy</h1>',shipping);self.assertIn('href="'+self.base+'/info.html?topic=shipping"',shipping)
  self.assertIn('<details class="faq-item"><summary>How do I place an order?</summary>',faq);self.assertIn('Online payments are not connected.',faq)
  self.assertIn('The server validates the selected zone at checkout.',shipping);self.assertIn('Live courier booking and carrier tracking are not connected.',shipping)
  self.assertIn('/info.html?topic=faq',sitemap);self.assertIn('/info.html?topic=shipping',sitemap)
  self.request('/info.html?topic=not-a-topic',user=None,status=404,raw=True)
 def test_about_page_publishes_owner_developer_and_contact_details_in_all_locales(self):
  locale_labels={
   'en':('Website owner: Md Sourov Sarker.','Website developer: Md Sourov Sarker.'),
   'bn':('ওয়েবসাইটের মালিক: Md Sourov Sarker।','ওয়েবসাইট ডেভেলপার: Md Sourov Sarker।'),
   'hi':('वेबसाइट के मालिक: Md Sourov Sarker।','वेबसाइट डेवलपर: Md Sourov Sarker।'),
   'ar':('مالك الموقع: Md Sourov Sarker.','مطور الموقع: Md Sourov Sarker.')
  }
  for lang,labels in locale_labels.items():
   req=urllib.request.Request(self.base+'/info.html?topic=about',headers={'Cookie':'bongora_lang='+lang})
   with urllib.request.urlopen(req) as response:html=response.read().decode('utf-8')
   for text in (*labels,'sourovsarker107@gmail.com','01893151707','Gaibandha, Rangpur, Bangladesh'):
    self.assertIn(text,html)
 def test_browser_html_not_found_is_branded_but_asset_errors_keep_default_response(self):
  request=urllib.request.Request(self.base+'/unknown-browser-page',headers={'Accept':'text/html'})
  with self.assertRaises(urllib.error.HTTPError) as response:urllib.request.urlopen(request)
  error=response.exception;self.assertEqual(error.code,404);self.assertIn('BONGORABD / 404',error.read().decode());error.close()
  request=urllib.request.Request(self.base+'/missing-style.css',headers={'Accept':'text/html'})
  with self.assertRaises(urllib.error.HTTPError) as response:urllib.request.urlopen(request)
  error=response.exception;self.assertEqual(error.code,404);self.assertNotIn('BONGORABD / 404',error.read().decode());error.close()
  request=urllib.request.Request(self.base+'/unknown-browser-page',headers={'Accept':'text/html'},method='HEAD')
  with self.assertRaises(urllib.error.HTTPError) as response:urllib.request.urlopen(request)
  error=response.exception;self.assertEqual(error.code,404);self.assertEqual(error.read(),b'');error.close()
  request=urllib.request.Request(self.base+'/api/missing-endpoint',headers={'Accept':'text/html'})
  with self.assertRaises(urllib.error.HTTPError) as response:urllib.request.urlopen(request)
  error=response.exception;self.assertEqual(error.code,404);self.assertNotIn('BONGORABD / 404',error.read().decode());error.close()
 def test_technical_audit_fetches_only_local_fixed_public_pages_and_reports_real_results(self):
  uid=self.employee('seo_specialist');self.request('/api/workspace/technical/start',{},user=1,status=403)
  jid=self.request('/api/workspace/technical/start',{},user=uid)['job_id']
  for _ in range(150):
   job=next(r for r in self.request('/api/workspace/technical/jobs',user=uid)['jobs'] if r['id']==jid)
   if job['status'] in ('completed','interrupted'):break
   time.sleep(.02)
  self.assertEqual(job['status'],'completed');self.assertGreater(job['report']['checked_pages'],5)
  self.assertTrue(all(p['path'].startswith('/') and not p['path'].startswith('//') for p in job['report']['pages']))
  self.assertTrue(any(p['path']=='/info.html?topic=faq' and p['status']==200 for p in job['report']['pages']))
  self.assertTrue(any(p['path']=='/info.html?topic=shipping' and p['status']==200 for p in job['report']['pages']))
  self.assertTrue(any(p['path'].startswith('/p/1/') and p['status']==200 for p in job['report']['pages']))
 def test_internal_link_approval_public_lifecycle_and_catalogue_keyword_counts(self):
  seo=self.employee('seo_specialist');article=self.draft('A useful cotton shirt guide')
  self.request('/api/workspace/tools/publish',{'record_id':article['id'],'revision':article['revision']},user=3)
  url='/journal/'+str(article['id'])+'/a-useful-cotton-shirt-guide'
  lid=self.request('/api/workspace/editorial/propose',{'article_id':article['id'],'product_id':1,'label':'See this cotton shirt'},user=seo)['link_id']
  self.assertNotIn('See this cotton shirt',self.request(url,user=None,raw=True))
  data={'link_id':lid,'revision':0,'status':'approved','reason':'Related product is relevant to the published buying guide'}
  self.request('/api/workspace/editorial/review',data,user=seo,status=403);self.request('/api/workspace/editorial/review',data,user=3)
  self.assertIn('See this cotton shirt',self.request(url,user=None,raw=True))
  with app.connect() as db:db.execute("UPDATE products SET status='rejected' WHERE id=1")
  self.assertNotIn('See this cotton shirt',self.request(url,user=None,raw=True))
  self.request('/api/workspace/editorial/ideas',user=1,status=403)
  with app.connect() as db:db.execute("UPDATE products SET status='approved' WHERE id=1")
  ideas=self.request('/api/workspace/editorial/ideas',user=seo);self.assertEqual(ideas['products_examined'],1);self.assertTrue(any(r['term']=='shirt' for r in ideas['ideas']));self.assertIn('not search volumes',ideas['scope'])
 def test_payout_request_idempotency_and_changed_amount_rejection(self):
  self.finance_case();data={'amount_paisa':1000,'request_key':'one-payout-request-022'}
  first=self.request('/api/finance/payout-request',data,user=2);second=self.request('/api/finance/payout-request',data,user=2)
  self.assertEqual(first['payout_id'],second['payout_id']);self.assertTrue(second['replayed'])
  self.request('/api/finance/payout-request',{**data,'amount_paisa':1001},user=2,status=409)
  with app.connect() as db:self.assertEqual(db.execute('SELECT count(*) FROM seller_payouts').fetchone()[0],1)
 def test_known_backend_errors_localize_without_changing_accounts_and_locale_assets_are_json(self):
  for lang,text in [('bn','লগইন প্রয়োজন'),('hi','साइन इन आवश्यक है'),('ar','يلزم تسجيل الدخول')]:
   req=urllib.request.Request(self.base+'/api/account/sessions',headers={'Cookie':'bongora_lang='+lang})
   try:r=urllib.request.urlopen(req)
   except urllib.error.HTTPError as e:r=e
   with r:self.assertEqual(r.status,401);self.assertEqual(json.load(r)['error'],text)
   with urllib.request.urlopen(self.base+'/i18n-'+lang+'.json?v=022') as r:self.assertIn('application/json',r.headers['Content-Type']);self.assertIn('home',json.load(r))
 def test_customer_registration_duplicate_response_is_generic_and_existing_account_unchanged(self):
  body={'fullname':'New registration','email':'new-generic@example.test','password':'new-owned-password-123'}
  first=self.request('/api/signup',body,user=None,status=201)
  with app.connect() as db:before=tuple(db.execute('SELECT id,fullname,password_hash,role FROM users WHERE email=?',(body['email'],)).fetchone())
  second=self.request('/api/signup',{**body,'fullname':'Overwrite attempt','password':'different-owned-pass-123'},user=None,status=201);self.assertEqual(first,second)
  with app.connect() as db:self.assertEqual(tuple(db.execute('SELECT id,fullname,password_hash,role FROM users WHERE email=?',(body['email'],)).fetchone()),before)
 def test_store_staff_mfa_login_requires_fresh_factor_after_enable(self):
  uid=self.create_store_staff();setup=self.request('/api/seller-staff/mfa',{'action':'setup','password':'store-owned-pass-123'},user=uid)
  code=app.admin_mfa.totp(setup['secret'],int(time.time())//30)
  enabled=self.request('/api/seller-staff/mfa',{'action':'enable','password':'store-owned-pass-123','code':code},user=uid)
  self.request('/api/seller-staff/self',user=uid,status=401)
  self.login('store-helper@example.test','store-owned-pass-123',401,route='/api/seller-signin')
  result=self.request('/api/seller-signin',{'email':'store-helper@example.test','password':'store-owned-pass-123','otp':enabled['recovery_codes'][0]},user=None)
  self.assertIn('message',result)

 def test_inbox_scope_is_applied_before_limit_and_support_employee_can_reply(self):
  with app.connect() as db:
   own=db.execute("INSERT INTO conversations(customer_id,store_id,kind,created_at) VALUES(1,1,'seller',?)",(app.now(),)).lastrowid
   db.executemany("INSERT INTO users(id,fullname,email,password_hash,role,created_at) VALUES(?,'Synthetic customer',?,'not-a-login-hash','customer',?)",[(uid,str(uid)+'@synthetic.test',app.now()) for uid in range(1000,1205)])
   db.executemany("INSERT INTO conversations(customer_id,kind,created_at) VALUES(?,'support',?)",[(uid,app.now()) for uid in range(1000,1205)])
  rows=self.request('/api/experience/inbox',user=1)['conversations'];self.assertTrue(any(r['channel']=='chat' and r['id']==own for r in rows))
  self.assertTrue(any(r['channel']=='chat' and r['id']==own for r in self.request('/api/experience/inbox',user=2)['conversations']))
  staff=self.employee('support_agent');self.assertTrue(self.request('/api/experience/inbox',user=staff)['conversations'])
  self.request('/api/experience/messages?kind=chat&id='+str(own),user=staff,status=403)
 def test_bulk_rejects_inconsistent_variant_grouping_in_both_row_orders(self):
  import csv,io,base64,bulk_products
  base={'product_key':'one','name':'Synthetic item','category':'Fashion & Clothing','description':'Useful synthetic description','price_bdt':'100','stock':'2'}
  variant={**base,'sku':'ONE-M','size':'M'}
  for rows in ([base,variant],[variant,base]):
   out=io.StringIO();writer=csv.DictWriter(out,fieldnames=bulk_products.HEADERS);writer.writeheader();writer.writerows(rows)
   self.request('/api/seller/bulk/preview',{'format':'csv','file_base64':base64.b64encode(out.getvalue().encode()).decode()},user=2,status=400)
