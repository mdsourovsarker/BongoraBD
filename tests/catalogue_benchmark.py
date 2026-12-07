"""Small reproducible local fixture benchmark; not a VPS capacity or CWV claim."""
from test_marketplace import MarketplaceTests,app
import time,statistics,json
from concurrent.futures import ThreadPoolExecutor
MarketplaceTests.setUpClass();f=MarketplaceTests('test_order_lifecycle_cancellation_history');f.setUp()
try:
 with app.connect() as db:
  db.executemany("INSERT INTO products(id,store_id,name,category,description,price_paisa,stock,status,created_at) VALUES(?,1,?,'Fashion & Clothing','Synthetic benchmark catalogue',10000,5,'approved',?)",[(i,'Benchmark shirt '+str(i),app.now()) for i in range(2,5002)])
  db.executemany('INSERT INTO discovery_products VALUES(?,?,?)',[(i,'Test Brand','benchmark-'+str(i)) for i in range(2,5002,2)])
  db.executemany("INSERT INTO product_variants(product_id,sku,size,color,price_paisa,stock) VALUES(?,?,'L','Blue',12000,3)",[(i,'SKU-'+str(i)) for i in range(2,5002,2)])
 cases=['/api/catalog?brand=Test+Brand&color=Blue&size=L','/api/catalog?q=Benchmark+shirt&min=50&max=150','/api/catalog?page=100']
 measurements=[]
 def sample(path):
  start=time.perf_counter();r=f.request(path,user=None);elapsed=(time.perf_counter()-start)*1000
  assert r['html'].count('class="product"')<=24
  return elapsed
 for path in cases:
  times=[sample(path) for _ in range(10)]
  measurements.append({'path':path,'requests':10,'median_ms':round(statistics.median(times),2),'max_ms':round(max(times),2)})
 with ThreadPoolExecutor(4) as pool:concurrent=list(pool.map(sample,cases*4))
 print(json.dumps({'fixture_products':5001,'sequential':measurements,'parallel_read_workers':4,'parallel_read_requests':12,'parallel_max_ms':round(max(concurrent),2),'scope':'Loopback synthetic fixture; not production serving architecture, load capacity or Core Web Vitals certification.'},indent=2))
finally:f.tearDown()
