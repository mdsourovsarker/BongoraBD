"""Disposable 0.22 browser fixture, no original DB access."""
import sys,json,base64
from test_local_completion import LocalCompletionTests,app
LocalCompletionTests.setUpClass();f=LocalCompletionTests('test_payout_request_idempotency_and_changed_amount_rejection');f.setUp()
try:
 reviewer=f.employee('custom',['finance_approve']);staff=f.create_store_staff(['products_manage','orders_manage','support']);item=f.finance_case()
 f.request('/api/tickets/create',{'kind':'refund','subject':'Synthetic refund review','body':'Please review the synthetic returned purchase','item_id':item});tid=f.request('/api/tickets')['tickets'][0]['id'];f.request('/api/tickets/status',{'ticket_id':tid,'status':'investigating'},user=3);aid=f.request('/api/tickets/status',{'ticket_id':tid,'status':'approved'},user=3,status=202)['approval_required']
 import bulk_products
 print(json.dumps({'base':f.base,'cookies':f.cookies,'reviewer':reviewer,'store_staff':staff,'image':f.image(),'xlsx':base64.b64encode(bulk_products.template()).decode(),'approval_id':aid}),flush=True)
 sys.stdin.read()
finally:f.tearDown()
