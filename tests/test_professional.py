from test_business import BusinessTests,app
from concurrent.futures import ThreadPoolExecutor
import urllib.request,urllib.error,json
class ProfessionalTests(BusinessTests):
 def test_reversal_preserves_original_and_reopens_due(self):
  _,iid,_=self.order();self.deliver(iid);self.request('/api/business/receipt',self.receipt(amount=1000),user=3)
  rid=self.request('/api/business/overview',user=3)['receipts'][0]['id'];data={'receipt_id':rid,'reason':'Wrong external payment reference'}
  self.request('/api/pro/receipt-reverse',data,user=2,status=403);self.request('/api/pro/receipt-reverse',data,user=3)
  self.assertEqual(self.request('/api/business/overview',user=2)['commission']['due_paisa'],1000)
  self.request('/api/pro/receipt-reverse',data,user=3,status=409)
  self.assertIn('REVERSED',self.request('/api/business/statement?store=1',user=2,raw=True))
  with app.connect() as db:self.assertEqual(db.execute('SELECT amount_paisa FROM commission_receipts WHERE id=?',(rid,)).fetchone()[0],1000)
 def test_reversal_rejects_removing_reserved_credit(self):
  _,iid,_=self.order();self.deliver(iid);self.request('/api/business/receipt',self.receipt(amount=1000),user=3);self.request('/api/finance/collect',{'item_id':iid,'reference':'COD test'},user=3)
  self.request('/api/finance/payout-request',{'amount_paisa':20000},user=2)
  self.request('/api/pro/receipt-reverse',{'receipt_id':1,'reason':'Incorrect payment posted originally'},user=3,status=409)
  self.assertEqual(self.request('/api/business/overview',user=2)['commission']['credit_paisa'],1000)
 def test_export_scoped_and_formula_safe(self):
  self.order()
  with app.connect() as db:db.execute("UPDATE order_items SET product_name='=HYPERLINK(test)' WHERE id=1")
  csv=self.request('/api/pro/export?kind=orders',user=2,raw=True);self.assertIn("'=HYPERLINK",csv)
  self.request('/api/pro/export?store=2',user=2,status=403)
  self.assertNotIn('HYPERLINK',self.request('/api/pro/export?kind=orders&from=2099-01-01',user=2,raw=True))
  self.assertNotIn('HYPERLINK',self.request('/api/pro/export?kind=orders',user=5,raw=True))
 def test_triage_permissions_and_audit(self):
  self.request('/api/tickets/create',{'kind':'support','subject':'Help please','body':'A customer support message'})
  tid=self.request('/api/tickets',user=3)['tickets'][0]['id'];data={'ticket_id':tid,'priority':'urgent','agent_id':3}
  self.request('/api/pro/triage',data,user=2,status=403);self.request('/api/pro/triage',{**data,'agent_id':2},user=3,status=400);self.request('/api/pro/triage',data,user=3)
  self.assertEqual(self.request('/api/pro/control',user=3)['tickets'][0]['priority'],'urgent')
  self.assertEqual(self.request('/api/pro/control',user=2)['tickets'],[])
  self.assertTrue(self.request('/api/pro/audit?q=ticket_triaged',user=3)['events']);self.request('/api/pro/audit',user=2,status=403)
 def test_session_scope_and_revocation(self):
  sessions=self.request('/api/pro/sessions',user=2)['sessions'];other=self.request('/api/pro/sessions',user=5)['sessions'][0]['id']
  self.request('/api/pro/session-revoke',{'id':other},user=2);self.assertTrue(self.request('/api/pro/sessions',user=5)['sessions'])
  self.request('/api/pro/session-revoke',{'id':sessions[0]['id']},user=2);self.request('/api/pro/sessions',user=2,status=401)
 def test_inspected_return_stock_once(self):
  _,iid,_=self.order();self.deliver(iid);self.request('/api/finance/collect',{'item_id':iid,'reference':'COD returned'},user=3)
  self.request('/api/tickets/create',{'kind':'refund','subject':'Return damaged item','body':'Return for inspection','item_id':iid})
  tid=self.request('/api/tickets',user=3)['tickets'][0]['id'];data={'ticket_id':tid,'restock':True,'reason':'Physical return checked and usable'}
  self.request('/api/pro/return-inspect',data,user=3,status=409)
  for state in ['investigating','approved']:self.request('/api/tickets/status',{'ticket_id':tid,'status':state},user=3)
  self.request('/api/pro/return-inspect',data,user=2,status=403);self.request('/api/pro/return-inspect',data,user=3);self.request('/api/pro/return-inspect',data,user=3,status=409)
  with app.connect() as db:self.assertEqual(db.execute('SELECT stock FROM product_variants WHERE id=11').fetchone()[0],20)
 def test_admin_mfa_login_replay_recovery_and_disable(self):
  import admin_mfa,time
  self.request('/api/admin-mfa/setup',{'password':self.password},user=2,status=403)
  self.request('/api/admin-mfa/setup',{'password':'wrong'},user=3,status=403)
  setup=self.request('/api/admin-mfa/setup',{'password':'test-password-12345'},user=3)
  self.assertTrue(setup['uri'].startswith('otpauth://'))
  step=int(time.time())//30;code=admin_mfa.totp(setup['secret'],step)
  self.request('/api/admin-mfa/enable',{'password':'test-password-12345','code':'invalid'},user=3,status=403)
  r=self.request('/api/admin-mfa/enable',{'password':'test-password-12345','code':code},user=3);self.assertEqual(len(r['recovery_codes']),8)
  self.request('/api/pro/sessions',user=3,status=401)
  login={'email':'3@example.test','password':'test-password-12345'}
  self.request('/api/signin',login,user=None,status=403)
  self.request('/api/admin-signin',login,user=None,status=401)
  self.request('/api/admin-signin',{**login,'otp':code},user=None,status=401)
  self.request('/api/admin-signin',{**login,'otp':r['recovery_codes'][0]},user=None)
  self.request('/api/admin-signin',{**login,'otp':r['recovery_codes'][0]},user=None,status=401)
  # Install a synthetic authenticated session after the MFA login; no real account involved.
  with app.connect() as db:db.execute('INSERT INTO sessions VALUES(?,?,?)',(app.hashlib.sha256(('3'*64).encode()).hexdigest(),3,int(time.time())+3600))
  self.request('/api/admin-mfa/disable',{'password':'test-password-12345','code':r['recovery_codes'][1]},user=3)
  self.request('/api/admin-signin',login,user=None)
 def test_admin_setup_key_is_preserved_after_admin_exists(self):
  app.SETUP_KEY_FILE.write_text('private-preserved-test-key')
  self.assertFalse(app.prepare_admin_setup())
  self.assertEqual(app.SETUP_KEY_FILE.read_text(),'private-preserved-test-key')
 def test_notification_ownership_preferences_and_watch_changes(self):
  self.request('/api/wishlist/toggle',{'product_id':1},user=1)
  self.request('/api/notifications/watch',{'product_id':1,'enabled':True},user=1)
  self.request('/api/notifications/preferences',{'product_alerts':True,'marketing_opt_in':False},user=1)
  self.assertEqual(self.request('/api/notifications',user=1)['notifications'],[])
  with app.connect() as db:db.execute('UPDATE product_variants SET price_paisa=9000 WHERE id=11')
  d=self.request('/api/notifications',user=1);self.assertEqual(d['unread'],1);nid=d['notifications'][0]['id']
  self.assertEqual(self.request('/api/notifications',user=1)['unread'],1)
  self.request('/api/notifications/read',{'id':nid},user=4);self.assertEqual(self.request('/api/notifications',user=1)['unread'],1)
  self.request('/api/notifications/read',{'id':nid},user=1);self.assertEqual(self.request('/api/notifications',user=1)['unread'],0)
  self.request('/api/notifications/preferences',{'product_alerts':False,'marketing_opt_in':False},user=1)
  with app.connect() as db:db.execute('UPDATE product_variants SET price_paisa=8000 WHERE id=11')
  self.assertEqual(self.request('/api/notifications',user=1)['unread'],0)
  self.assertEqual(self.request('/api/notifications',user=4)['notifications'],[])
  self.request('/api/notifications/watch',{'product_id':1,'enabled':True},user=4,status=409)
 def test_order_notifications_are_private(self):
  self.order();self.assertEqual(len(self.request('/api/notifications',user=1)['notifications']),1)
  self.assertEqual(self.request('/api/notifications',user=4)['notifications'],[])
  self.assertEqual(self.request('/api/notifications',user=5)['notifications'],[])
 def test_shipment_history_and_actor(self):
  _,iid,_=self.order();self.deliver(iid)
  self.request('/api/orders/tracking',{'item_id':iid,'courier_name':'Test courier','tracking_number':'TRACK-1'},user=2)
  h=self.request('/api/orders/history?item_id='+str(iid),user=1);self.assertEqual(h['shipments'][0]['tracking_number'],'TRACK-1');self.assertEqual(h['history'][-1]['actor_role'],'seller')
if __name__=='__main__':
 import unittest
 result=unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(ProfessionalTests));raise SystemExit(not result.wasSuccessful())
