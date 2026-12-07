"""Employee authorization and identity governance: synthetic accounts/data only."""
from test_discovery import DiscoveryTests,app
import json,io,base64,urllib.request,urllib.error
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

class GovernanceTests(DiscoveryTests):
 def image(self,color=(20,100,170)):
  stream=io.BytesIO();Image.new('RGB',(120,160),color).save(stream,'JPEG');return base64.b64encode(stream.getvalue()).decode()
 def login_employee(self,uid,password='employee-owned-pass-123',otp=None):
  body={'email':'staff'+str(uid)+'@example.test','password':password}
  if otp:body['otp']=otp
  req=urllib.request.Request(self.base+'/api/admin-signin',data=json.dumps(body).encode(),headers={'Content-Type':'application/json','Origin':self.base})
  with urllib.request.urlopen(req) as r:
   self.cookies[uid]=r.headers['Set-Cookie'].split(';')[0];return json.load(r)
 def employee(self,role='co_admin',permissions=None,unlock=True):
  with app.connect() as db:uid=db.execute('SELECT coalesce(max(id),0)+1 FROM users').fetchone()[0]
  data={'fullname':'Employee '+str(uid),'email':'staff'+str(uid)+'@example.test','password':'temporary-staff-123','staff_role':role,'title':'Operations specialist','department':'Commerce'}
  if permissions is not None:data['permissions']=permissions
  r=self.request('/api/team/create',data,user=3);self.assertEqual(r['user_id'],uid)
  self.login_employee(uid,'temporary-staff-123')
  if unlock:
   self.request('/api/account/change-password',{'current_password':'temporary-staff-123','new_password':'employee-owned-pass-123'},user=uid)
   self.login_employee(uid)
  return uid
 def store_request(self,**values):
  with app.connect() as db:s=db.execute('SELECT name,category,about FROM stores WHERE id=1').fetchone()
  return self.request('/api/seller/store',{'name':'Updated store name','category':s['category'],'about':'Updated description for this shop','reason':'We are updating our registered business identity',**values},user=2)
 def test_store_changes_do_not_apply_until_approval(self):
  with app.connect() as db:before=dict(db.execute('SELECT * FROM stores WHERE id=1').fetchone())
  rid=self.store_request()['request_id']
  with app.connect() as db:self.assertEqual(dict(db.execute('SELECT * FROM stores WHERE id=1').fetchone()),before)
  self.assertEqual(len(self.request('/api/store-changes',user=2)['requests']),1)
  self.assertEqual(self.request('/api/store-changes',user=5)['requests'],[])
  self.request('/api/store-changes/review',{'request_id':rid,'decision':'approved'},user=2,status=403)
  self.request('/api/store-changes/review',{'request_id':rid,'decision':'approved'},user=3)
  self.assertEqual(self.request('/api/seller/store',user=2)['store']['name'],'Updated store name')
  self.request('/api/store-changes/review',{'request_id':rid,'decision':'approved'},user=3,status=409)
 def test_store_reason_validation_single_pending_and_rejection(self):
  self.request('/api/seller/store',{'name':'No reason store','about':'A valid long description'},user=2,status=400)
  self.request('/api/seller/store',{'name':'New store','category':'Made up invisible category','about':'A valid store description','reason':'A business reason for this update'},user=2,status=400)
  rid=self.store_request()['request_id']
  self.request('/api/seller/store',{'name':'Second pending name','about':'A valid description','reason':'A valid reason for a second request'},user=2,status=409)
  self.request('/api/store-changes/review',{'request_id':rid,'decision':'rejected','note':'No'},user=3,status=400)
  self.request('/api/store-changes/review',{'request_id':rid,'decision':'rejected','note':'Please provide the registered business name'},user=3)
  self.assertEqual(self.request('/api/seller/store',user=2)['store']['name'],'Test store')
  second=self.store_request()['request_id'];self.request('/api/store-changes/withdraw',{'request_id':second},user=5,status=404)
  self.request('/api/store-changes/withdraw',{'request_id':second},user=2)
 def test_store_approval_does_not_overwrite_concurrent_edit(self):
  rid=self.store_request()['request_id']
  with app.connect() as db:db.execute("UPDATE stores SET about='A separate authorized administrative correction' WHERE id=1")
  self.request('/api/store-changes/review',{'request_id':rid,'decision':'approved'},user=3,status=409)
  self.assertEqual(self.request('/api/seller/store',user=2)['store']['about'],'A separate authorized administrative correction')
 def test_concurrent_store_reviews_apply_once(self):
  rid=self.store_request()['request_id']
  def review(_):
   req=urllib.request.Request(self.base+'/api/store-changes/review',data=json.dumps({'request_id':rid,'decision':'approved'}).encode(),headers={'Origin':self.base,'Content-Type':'application/json','Cookie':self.cookies[3]})
   try:
    with urllib.request.urlopen(req) as r:return r.status
   except urllib.error.HTTPError as e:return e.code
  with ThreadPoolExecutor(2) as pool:codes=sorted(pool.map(review,range(2)))
  self.assertEqual(codes,[200,409])
 def test_profile_photos_persist_and_stale_replacement_is_rejected(self):
  self.request('/api/experience/media',{'kind':'avatar','expected_image':'','image_base64':self.image()})
  first=self.request('/api/experience/profile')['profile']['avatar'];self.assertTrue((app.IMAGES/first).is_file())
  self.request('/api/experience/media',{'kind':'cover','expected_image':'','image_base64':self.image((180,30,100))})
  self.request('/api/customer/profile',{'fullname':'Updated customer','phone':'01700000000','delivery_zone':'dhaka','delivery_address':'A valid Dhaka delivery address'})
  for _ in range(2):self.assertEqual(self.request('/api/experience/profile')['profile']['avatar'],first)
  self.request('/api/experience/media',{'kind':'avatar','expected_image':'','image_base64':self.image()},status=409)
  self.assertEqual(self.request('/api/experience/profile')['profile']['avatar'],first)
  self.request('/api/experience/media',{'kind':'avatar','expected_image':first,'image_base64':self.image((150,20,40))},user=4,status=409)
  with app.connect() as db:self.assertEqual(db.execute('SELECT count(*) FROM identity_media_history WHERE owner_type=\'user\' AND owner_id=1').fetchone()[0],2)
 def test_store_media_survives_identity_approval(self):
  self.request('/api/business/branding',{'store_id':1,'kind':'avatar','expected_image':'','image_base64':self.image()},user=2)
  before=self.request('/api/business/overview',user=2)['stores'][0]['avatar']
  self.request('/api/business/branding',{'store_id':1,'kind':'avatar','image_base64':self.image()},user=5,status=403)
  self.request('/api/business/branding',{'store_id':1,'kind':'avatar','expected_image':'','image_base64':self.image()},user=2,status=409)
  rid=self.store_request()['request_id'];self.request('/api/store-changes/review',{'request_id':rid,'decision':'approved'},user=3)
  self.assertEqual(self.request('/api/business/overview',user=2)['stores'][0]['avatar'],before)
  self.assertIn(before,self.request('/store.html?id=1',user=None,raw=True))
 def test_employee_creation_password_gate_and_no_existing_account_replacement(self):
  self.request('/api/team/create',{'fullname':'Employee','email':'1@example.test','password':'temporary-password-123','staff_role':'co_admin'},user=3,status=409)
  uid=self.employee('seo_specialist',unlock=False)
  me=self.request('/api/me',user=uid);self.assertEqual(me['user']['role'],'employee');self.assertTrue(me['staff']['must_change_password'])
  self.request('/api/workspace/overview',user=uid,status=403)
  self.request('/api/team/users',user=uid,status=403)
  self.request('/api/account/change-password',{'current_password':'temporary-staff-123','new_password':'employee-owned-pass-123'},user=uid)
  self.request('/api/team/self',user=uid,status=401);self.login_employee(uid)
  self.assertEqual(self.request('/api/workspace/overview',user=uid)['role'],'seo_specialist')
 def test_co_admin_scope_cannot_escalate_or_access_owner_controls(self):
  uid=self.employee()
  self.request('/api/admin/products',user=uid)
  self.request('/api/experience/orders',user=uid)
  for path in ['/api/admin/backup','/api/team/users','/api/admin/website-settings','/api/finance','/api/pro/sessions']:
   self.request(path,user=uid,status=403)
  for path,body in [('/api/team/create',{'staff_role':'co_admin'}),('/api/team/update',{'user_id':uid,'staff_role':'co_admin','permissions':list(__import__('team').PERMISSIONS)}),('/api/workspace/roles',{'user_id':uid,'role':'seo_specialist'}),('/api/admin/first-setup',{}),('/api/finance/rate',{'commission_bps':0})]:self.request(path,body,user=uid,status=403)
  self.assertEqual(self.request('/api/me',user=uid)['user']['role'],'employee')
  self.request('/api/business/notice',{'title':'Staff notice','body':'An authorized synthetic seller notice','reference':'','stores':'all'},user=uid)
  self.assertTrue(any(n['title']=='Staff notice' for n in self.request('/api/business/notices',user=2)['notices']))
 def test_employee_permissions_are_enforced_for_actual_mutations(self):
  uid=self.employee('order_manager');order,item,_=self.order()
  self.request('/api/orders/item-status',{'item_id':item,'status':'processing'},user=uid)
  self.assertTrue(self.request('/api/orders/history?item_id='+str(item),user=uid)['history'])
  self.request('/api/admin/product-review',{'product_id':1,'decision':'rejected','reason':'Permission test'},user=uid,status=403)
  self.request('/api/workspace/overview',user=uid,status=403)
  support=self.employee('support_agent');self.request('/api/tickets/create',{'kind':'support','subject':'Support access test','body':'A customer needs assistance'})
  ticket=self.request('/api/tickets',user=support)['tickets'][0]['id'];self.request('/api/tickets/reply',{'ticket_id':ticket,'body':'Reply from assigned staff'},user=support)
  self.request('/api/experience/orders',user=support,status=403)
  self.request('/api/tickets/status',{'ticket_id':ticket,'status':'resolved'},user=support,status=403)
 def test_permission_changes_and_suspension_revoke_sessions(self):
  uid=self.employee('seo_specialist')
  self.request('/api/team/update',{'user_id':uid,'staff_role':'support_agent','active':True},user=3)
  self.request('/api/team/self',user=uid,status=401);self.login_employee(uid)
  self.request('/api/workspace/overview',user=uid,status=403);self.request('/api/tickets',user=uid)
  self.request('/api/team/update',{'user_id':uid,'staff_role':'support_agent','active':False},user=3)
  self.request('/api/team/self',user=uid,status=401)
  req=urllib.request.Request(self.base+'/api/admin-signin',data=json.dumps({'email':'staff'+str(uid)+'@example.test','password':'employee-owned-pass-123'}).encode(),headers={'Origin':self.base,'Content-Type':'application/json'})
  with self.assertRaises(urllib.error.HTTPError) as error:urllib.request.urlopen(req)
  self.assertEqual(error.exception.code,403)
  self.assertTrue(self.request('/api/team/audit',user=3)['events'])
 def test_employee_profile_media_and_reset_are_owner_scoped(self):
  uid=self.employee('seo_specialist');other=self.employee('support_agent')
  self.request('/api/team/profile',{'fullname':'Employee new name','phone':'01700000009','user_id':other,'staff_role':'co_admin'},user=uid)
  self.request('/api/team/media',{'kind':'avatar','expected_image':'','image_base64':self.image(),'user_id':other},user=uid)
  photo=self.request('/api/team/self',user=uid)['media']['avatar'];self.assertTrue(photo)
  self.assertFalse(self.request('/api/team/self',user=other)['media'].get('avatar'))
  self.assertEqual(self.request('/api/team/self',user=uid)['employee']['staff_role'],'seo_specialist')
  self.request('/api/team/reset-password',{'user_id':uid,'password':'new-temporary-pass-123'},user=3)
  self.request('/api/team/self',user=uid,status=401);self.login_employee(uid,'new-temporary-pass-123')
  self.assertTrue(self.request('/api/team/self',user=uid)['employee']['must_change_password'])
  self.assertEqual(self.request('/api/team/self',user=uid)['media']['avatar'],photo)
 def test_staff_seo_and_store_review_permissions(self):
  seo=self.employee('seo_specialist');self.request('/api/workspace/products',user=seo)
  self.request('/api/discovery/config',user=seo)
  self.request('/api/admin/products',user=seo,status=403)
  reviewer=self.employee('custom',['store_review']);rid=self.store_request()['request_id']
  self.request('/api/store-changes',user=reviewer)
  self.request('/api/store-changes/review',{'request_id':rid,'decision':'approved'},user=reviewer)
  self.request('/api/finance',user=reviewer,status=403)
 def test_staff_finance_read_only_and_owner_only_rate(self):
  viewer=self.employee('finance_viewer');self.request('/api/finance',user=viewer)
  self.request('/api/finance/collect',{'item_id':1,'reference':'Not permitted'},user=viewer,status=403)
  manager=self.employee('custom',['finance_manage']);self.request('/api/finance',user=manager)
  _,item,_=self.order();self.deliver(item)
  self.request('/api/finance/collect',{'item_id':item,'reference':'Authorized staff COD collection'},user=manager)
  with app.connect() as db:self.assertEqual(db.execute("SELECT actor_id FROM financial_entries WHERE item_id=? AND kind='collection'",(item,)).fetchone()[0],manager)
  self.request('/api/finance/rate',{'commission_bps':0},user=manager,status=403)
 def test_employee_workspace_access_has_one_authoritative_source(self):
  uid=self.employee('seo_specialist')
  self.request('/api/workspace/roles',{'user_id':uid,'role':'remove'},user=3,status=409)
  self.assertEqual(self.request('/api/workspace/overview',user=uid)['role'],'seo_specialist')
 def test_uploaded_identity_media_survives_repeated_startup(self):
  uid=self.employee('seo_specialist')
  self.request('/api/experience/media',{'kind':'avatar','image_base64':self.image()})
  self.request('/api/team/media',{'kind':'avatar','image_base64':self.image()},user=uid)
  self.request('/api/business/branding',{'store_id':1,'kind':'avatar','image_base64':self.image()},user=2)
  customer=self.request('/api/experience/profile')['profile']['avatar'];employee=self.request('/api/team/self',user=uid)['media']['avatar'];store=self.request('/api/business/overview',user=2)['stores'][0]['avatar']
  hashes={name:app.hashlib.sha256((app.IMAGES/name).read_bytes()).hexdigest() for name in (customer,employee,store)}
  app.init_db();app.init_db()
  self.assertEqual(self.request('/api/experience/profile')['profile']['avatar'],customer)
  self.assertEqual(self.request('/api/team/self',user=uid)['media']['avatar'],employee)
  self.assertEqual(self.request('/api/business/overview',user=2)['stores'][0]['avatar'],store)
  for name,value in hashes.items():self.assertEqual(app.hashlib.sha256((app.IMAGES/name).read_bytes()).hexdigest(),value)
 def test_staff_mfa_enrollment_and_one_use_recovery_login(self):
  uid=self.employee('co_admin');password='employee-owned-pass-123'
  setup=self.request('/api/team/mfa',{'action':'setup','password':password},user=uid)
  code=app.admin_mfa.totp(setup['secret'],int(app.time.time())//30)
  enabled=self.request('/api/team/mfa',{'action':'enable','password':password,'code':code},user=uid)
  self.request('/api/team/self',user=uid,status=401)
  self.login_employee(uid,password,enabled['recovery_codes'][0])
  self.assertTrue(self.request('/api/team/self',user=uid)['mfa_enabled'])
  req=urllib.request.Request(self.base+'/api/admin-signin',data=json.dumps({'email':'staff'+str(uid)+'@example.test','password':password,'otp':enabled['recovery_codes'][0]}).encode(),headers={'Origin':self.base,'Content-Type':'application/json'})
  with self.assertRaises(urllib.error.HTTPError) as error:urllib.request.urlopen(req)
  self.assertEqual(error.exception.code,401)
