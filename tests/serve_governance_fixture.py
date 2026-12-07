"""Isolated browser fixture. Never reads or writes real user records."""
import sys,json
from test_governance import GovernanceTests,app
GovernanceTests.setUpClass();f=GovernanceTests('test_store_changes_do_not_apply_until_approval');f.setUp()
try:
 order,item,_=f.order()
 print(json.dumps({'base':f.base,'cookies':f.cookies,'image':f.image(),'order_id':order['order_id'],'item_id':item}),flush=True)
 sys.stdin.read()
finally:f.tearDown()
