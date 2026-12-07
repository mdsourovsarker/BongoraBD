"""0.19 targeted security regressions: temporary SQLite and HTTP only."""
from test_governance import GovernanceTests,app
import hashlib
from unittest.mock import patch
class HardeningTests(GovernanceTests):
 def login(self,email,password,status=200,route='/api/signin'):
  return self.request(route,{'email':email,'password':password},user=None,status=status)
 def test_password_policy_accepts_eight_and_rejects_seven_characters(self):
  import password_policy
  password='G7!hR2vQ'
  self.assertEqual(len(password),8)
  self.assertEqual(password_policy.validate(password),password)
  with self.assertRaisesRegex(ValueError,'8–128'):
   password_policy.validate('G7!hR2v')
  self.request('/api/signup',{'fullname':'Eight char user','email':'eight-char@example.test','password':password},user=None,status=201)
  self.login('eight-char@example.test',password)
  self.request('/api/signup',{'fullname':'Seven char user','email':'seven-char@example.test','password':'G7!hR2v'},user=None,status=400)
  self.request('/api/seller-register',{'fullname':'Eight char seller','email':'eight-seller@example.test','password':password,'shop':'Eight seller shop','phone':'01700000000','category':'Fashion','about':'A synthetic seller application'},user=None,status=201)
  self.login('eight-seller@example.test',password,route='/api/seller-signin')
  employee=self.request('/api/team/create',{'fullname':'Eight char staff','email':'eight-staff@example.test','password':password,'staff_role':'custom','permissions':[]},user=3)['user_id']
  self.request('/api/team/reset-password',{'user_id':employee,'password':password},user=3)
  self.request('/api/account/reset-request',{'email':'1@example.test'},user=None)
  rid=self.request('/api/account/recovery-requests',user=3)['requests'][0]['id']
  token=self.request('/api/account/reset-issue',{'request_id':rid,'current_password':'test-password-12345','identity_verified':True},user=3)['token']
  self.request('/api/account/reset',{'token':token,'new_password':password},user=None)
  self.login('1@example.test',password)
  self.request('/api/account/change-password',{'current_password':'test-password-12345','new_password':'G7!hR2v'},user=4,status=400)
  self.request('/api/account/change-password',{'current_password':'test-password-12345','new_password':password},user=4)
  self.login('4@example.test',password)
 def test_password_special_characters_legacy_upgrade_only_after_valid_login(self):
  password="Good'\";--$pass\\word123!";salt=b'a'*16
  old='pbkdf2_sha256$310000$'+salt.hex()+'$'+hashlib.pbkdf2_hmac('sha256',password.encode(),salt,310000).hex()
  with app.connect() as db:db.execute('UPDATE users SET password_hash=? WHERE id=1',(old,))
  self.login('1@example.test','wrong-password',401)
  with app.connect() as db:self.assertEqual(db.execute('SELECT password_hash FROM users WHERE id=1').fetchone()[0],old)
  self.login('1@example.test',password)
  with app.connect() as db:current=db.execute('SELECT password_hash FROM users WHERE id=1').fetchone()[0]
  self.assertTrue(current.startswith('pbkdf2_sha256$600000$'));self.assertTrue(app.verify_password(password,current))
  self.login('1@example.test',password)
 def test_account_limit_shared_across_signin_routes(self):
  for n in range(10):self.login('absent@example.test','wrong',401,('/api/signin','/api/seller-signin','/api/admin-signin')[n%3])
  self.login('absent@example.test','wrong',429)
  self.login('other@example.test','wrong',401)
  with patch.object(app.time,'time',return_value=app.time.time()+301):self.login('absent@example.test','wrong',401)
 def test_sql_like_credentials_cannot_select_another_account(self):
  self.login("' OR 1=1 --",'test-password-12345',401)
  self.login('1@example.test',"' OR 1=1 --",401)
  with app.connect() as db:self.assertEqual(db.execute('SELECT count(*) FROM users').fetchone()[0],6)
 def test_nonexistent_login_performs_password_verification(self):
  with patch.object(app,'verify_password',wraps=app.verify_password) as verifier:
   self.login('absent@example.test','wrong',401)
   self.assertEqual(verifier.call_count,1)
   self.assertTrue(verifier.call_args.args[1].startswith('pbkdf2_sha256$600000$'))
 def test_hash_work_bound_and_login_input_limits(self):
  for stored in (None,'garbage','pbkdf2_sha256$999999999$'+'00'*16+'$'+'00'*32):self.assertFalse(app.verify_password('pass',stored))
  self.login('1@example.test','a'*129,400);self.login('a'*255,'x',400)
 def test_inventory_export_neutralizes_formula_without_changing_database(self):
  import csv,io
  malicious='  =HYPERLINK("https://example.test","click")'
  with app.connect() as db:db.execute('UPDATE products SET name=? WHERE id=1',(malicious,))
  raw=self.request('/api/seller/inventory.csv',user=2,raw=True)
  rows=list(csv.reader(io.StringIO(raw.lstrip('\ufeff'))))
  self.assertEqual(rows[1][1],"'"+malicious)
  with app.connect() as db:self.assertEqual(db.execute('SELECT name FROM products WHERE id=1').fetchone()[0],malicious)
  self.request('/api/seller/inventory.csv',user=1,status=403)
