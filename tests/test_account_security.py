from test_hardening import HardeningTests,app
class AccountSecurityTests(HardeningTests):
 def test_session_list_scoped_and_current_marker_without_secrets(self):
  rows=self.request('/api/account/sessions')['sessions'];self.assertEqual(len(rows),1);self.assertTrue(rows[0]['current'])
  self.assertNotIn('token_hash',rows[0]);self.assertNotIn('token',rows[0])
  other=self.request('/api/account/sessions',user=4)['sessions'][0]
  self.request('/api/account/revoke-session',{'id':other['id']},status=404)
  self.assertEqual(len(self.request('/api/account/sessions',user=4)['sessions']),1)
  self.request('/api/account/sessions',user=None,status=401)
 def test_revoke_all_needs_password_and_revokes_every_session(self):
  self.request('/api/account/revoke-all',{'current_password':'wrong'},status=403)
  self.assertEqual(len(self.request('/api/account/sessions')['sessions']),1)
  self.request('/api/account/revoke-all',{'current_password':'test-password-12345'})
  self.request('/api/account/sessions',status=401)
  self.assertTrue(self.request('/api/account/sessions',user=4)['sessions'])
 def test_session_revoke_current_and_no_get_mutation(self):
  row=self.request('/api/account/sessions')['sessions'][0]
  self.request('/api/account/revoke-session',user=1,status=405)
  self.request('/api/account/revoke-session',{'id':row['id']})
  self.request('/api/account/sessions',status=401)
 def test_new_login_metadata_and_employee_session_controls(self):
  self.login('1@example.test','test-password-12345')
  rows=self.request('/api/account/sessions')['sessions'];self.assertEqual(len(rows),2);self.assertTrue(any(r['created_at'] for r in rows))
  uid=self.employee('support_agent')
  self.assertTrue(self.request('/api/account/sessions',user=uid)['sessions'])
  self.request('/api/account/revoke-all',{'current_password':'employee-owned-pass-123'},user=uid)
  self.request('/api/team/self',user=uid,status=401)
 def recovery_request(self):
  return self.request('/api/account/reset-request',{'email':'1@example.test'},user=None)
 def issue_recovery(self):
  self.recovery_request();rid=self.request('/api/account/recovery-requests',user=3)['requests'][0]['id']
  return self.request('/api/account/reset-issue',{'request_id':rid,'current_password':'test-password-12345','identity_verified':True},user=3)['token']
 def test_recovery_generic_response_owner_boundary_and_password_check(self):
  a=self.recovery_request();b=self.request('/api/account/reset-request',{'email':'missing@example.test'},user=None);self.assertEqual(a,b)
  self.request('/api/account/recovery-requests',user=1,status=403)
  uid=self.employee('support_agent');self.request('/api/account/recovery-requests',user=uid,status=403)
  rid=self.request('/api/account/recovery-requests',user=3)['requests'][0]['id']
  self.request('/api/account/reset-issue',{'request_id':rid,'current_password':'wrong','identity_verified':True},user=3,status=403)
  self.request('/api/account/reset-issue',{'request_id':rid,'current_password':'test-password-12345'},user=3,status=400)
 def test_recovery_single_use_expiry_hash_storage_and_session_revocation(self):
  token=self.issue_recovery()
  with app.connect() as db:self.assertNotEqual(db.execute('SELECT token_hash FROM recovery_tokens').fetchone()[0],token)
  password="New'password$;--123"
  self.request('/api/account/reset',{'token':token,'new_password':password},user=None)
  self.request('/api/account/sessions',status=401)
  self.request('/api/account/reset',{'token':token,'new_password':password},user=None,status=400)
  self.login('1@example.test',password)
  token2=self.issue_recovery()
  with app.connect() as db:db.execute('UPDATE recovery_tokens SET expires_at=0')
  self.request('/api/account/reset',{'token':token2,'new_password':password},user=None,status=400)
 def test_recovery_account_limit_persists_and_one_pending_request(self):
  for _ in range(5):self.recovery_request()
  app.init_db()
  self.request('/api/account/reset-request',{'email':'1@example.test'},user=None,status=429)
  self.assertEqual(len(self.request('/api/account/recovery-requests',user=3)['requests']),1)
 def test_mfa_enforcement_leaves_safe_enrollment_and_recovery_access(self):
  from unittest.mock import patch
  with patch.dict(app.os.environ,{'BONGORA_REQUIRE_STAFF_MFA':'1'}):
   self.request('/api/finance',user=3,status=403)
   self.assertTrue(self.request('/api/account/sessions',user=3)['sessions'])
   setup=self.request('/api/admin-mfa/setup',{'password':'test-password-12345'},user=3)
   self.assertIn('secret',setup)
   self.request('/api/me',user=3)
   self.request('/api/admin-mfa/enable',{'password':'test-password-12345','code':'invalid'},user=3,status=403)
   self.request('/api/orders',user=1)
 def test_persistent_login_limit_survives_in_memory_state_clear(self):
  for _ in range(10):self.login('persistent-limit@example.test','wrong',401)
  app.init_db()
  self.login('persistent-limit@example.test','wrong',429)
 def test_seo_overview_cannot_expose_financial_collection_amounts(self):
  uid=self.employee('seo_specialist')
  self.assertIsNone(self.request('/api/workspace/overview',user=uid)['collected_less_refunds_paisa'])
  self.assertIsInstance(self.request('/api/workspace/overview',user=3)['collected_less_refunds_paisa'],int)
 def test_store_request_history_pagination_and_filters_keep_seller_scope(self):
  import json
  with app.connect() as db:
   snapshot=json.dumps({'name':'Historical shop','category':'Fashion & Clothing','about':'Historical store description'})
   db.executemany("INSERT INTO store_change_requests(store_id,requester_id,previous_json,proposed_json,reason,status,created_at) VALUES(1,2,?,?,?,'rejected',?)",[(snapshot,snapshot,'Historical request number '+str(i),app.now()) for i in range(75)])
  first=self.request('/api/store-changes',user=3);second=self.request('/api/store-changes?page=2',user=3)
  self.assertEqual(first['total'],75);self.assertEqual(len(first['requests']),50);self.assertEqual(len(second['requests']),25)
  self.assertFalse({r['id'] for r in first['requests']}&{r['id'] for r in second['requests']})
  self.assertEqual(self.request('/api/store-changes?status=pending',user=3)['total'],0)
  self.assertEqual(self.request('/api/store-changes?q=number+74',user=3)['total'],1)
  self.assertEqual(self.request('/api/store-changes',user=5)['total'],0)
  self.request('/api/store-changes?page=-1',user=3,status=400)
 def test_csp_nonce_and_private_cache_headers(self):
  import urllib.request,re
  nonces=[]
  for _ in range(2):
   with urllib.request.urlopen(self.base+'/account-security.html') as r:
    policy=r.headers['Content-Security-Policy'];html=r.read().decode()
    nonce=re.search("'nonce-([^']+)'",policy)[1];nonces.append(nonce)
    self.assertIn('nonce="'+nonce+'"',html)
    self.assertNotIn("'unsafe-inline'",policy.split('script-src ')[1].split(';')[0])
    self.assertEqual(r.headers['Cache-Control'],'no-store')
    self.assertIn('noindex',html);self.assertIn("frame-ancestors 'none'",policy)
  self.assertNotEqual(*nonces)
 def test_recovery_token_concurrent_redemption_has_one_winner(self):
  import urllib.request,urllib.error,json
  from concurrent.futures import ThreadPoolExecutor
  token=self.issue_recovery()
  def redeem(_):
   req=urllib.request.Request(self.base+'/api/account/reset',data=json.dumps({'token':token,'new_password':'new-concurrent-password-123'}).encode(),headers={'Origin':self.base,'Content-Type':'application/json'})
   try:
    with urllib.request.urlopen(req) as r:return r.status
   except urllib.error.HTTPError as e:return e.code
  with ThreadPoolExecutor(2) as pool:codes=sorted(pool.map(redeem,range(2)))
  self.assertEqual(codes,[200,400])
