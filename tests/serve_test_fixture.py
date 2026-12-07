"""Private browser-test fixture. Never starts the real project's database."""
import json
import sys
from test_marketplace import MarketplaceTests

MarketplaceTests.setUpClass()
fixture=MarketplaceTests('test_order_lifecycle_cancellation_history')
fixture.setUp()
try:
    order,item,_=fixture.order();fixture.deliver(item)
    print(json.dumps({'base':fixture.base,'cookies':fixture.cookies,'item_id':item}),flush=True)
    sys.stdin.read()
finally:
    fixture.tearDown()
