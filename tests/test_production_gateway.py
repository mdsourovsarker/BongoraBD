"""Real Gunicorn process on a synthetic project/database copy; never production."""
from test_completion import CompletionTests,app
import sys,shutil,tempfile,socket,subprocess,time,os,sqlite3,json,urllib.request,urllib.error,importlib.util
from pathlib import Path
from contextlib import closing
from concurrent.futures import ThreadPoolExecutor
class ProductionGatewayTests(CompletionTests):
 def test_real_gunicorn_atomic_checkout_and_idempotency_on_synthetic_copy(self):
  if os.name=='nt':self.skipTest('Gunicorn requires POSIX fcntl; run this gateway test on Linux')
  if importlib.util.find_spec('gunicorn') is None:self.skipTest('Optional requirements-production.txt not installed; Gunicorn test not run')
  root=Path(__file__).resolve().parents[1]
  with app.connect() as db:db.execute('UPDATE products SET stock=1 WHERE id=1');db.execute('UPDATE product_variants SET stock=1 WHERE id=11')
  with tempfile.TemporaryDirectory(prefix='bongorabd-gunicorn-test-') as td:
   target=Path(td)/'BongoraBD';shutil.copytree(root,target,ignore=shutil.ignore_patterns('__pycache__','backups','node_modules','bongora.sqlite3','bongora.sqlite3-wal','bongora.sqlite3-shm','admin_setup_key.txt','uploads'))
   (target/'backend/uploads').mkdir(exist_ok=True)
   with closing(sqlite3.connect(app.DB)) as old,closing(sqlite3.connect(target/'backend/bongora.sqlite3')) as new:old.backup(new)
   with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
   base='http://127.0.0.1:'+str(port)
   with (Path(td)/'gunicorn.log').open('w+') as log:
    process=subprocess.Popen([sys.executable,'-m','gunicorn','--config','gunicorn.conf.py','--bind','127.0.0.1:'+str(port),'wsgi:application'],cwd=target,env={**os.environ,'BONGORA_PUBLIC_URL':'','BONGORA_REQUIRE_STAFF_MFA':'0'},stdout=log,stderr=log)
    try:
     ready=False
     for _ in range(100):
      try:
       with urllib.request.urlopen(base+'/healthz',timeout=1) as r:ready=r.status==200
       if ready:break
      except (OSError,urllib.error.URLError):time.sleep(.05)
      if process.poll() is not None:break
     if not ready:log.flush();log.seek(0);self.fail('Gunicorn did not become healthy: '+log.read()[-10000:])
     with urllib.request.urlopen(base+'/') as r:self.assertIn('Content-Security-Policy',r.headers);self.assertEqual(r.status,200)
     common={'items':[{'id':1,'variant_id':11,'quantity':1}],'customer_name':'Synthetic buyer','phone':'01700000000','delivery_address':'Synthetic address, Dhaka','delivery_zone':'dhaka','payment_method':'cod','delivery_confirmed':True}
     def place(number):
      data={**common,'request_key':'real-gunicorn-key-'+str(number)}
      req=urllib.request.Request(base+'/api/orders/place',data=json.dumps(data).encode(),headers={'Origin':base,'Content-Type':'application/json','Cookie':self.cookies[1]})
      try:r=urllib.request.urlopen(req)
      except urllib.error.HTTPError as e:r=e
      with r:return r.status,json.load(r),number
     with ThreadPoolExecutor(2) as pool:results=list(pool.map(place,(1,2)))
     self.assertEqual(sorted(r[0] for r in results),[201,409])
     winner=next(r for r in results if r[0]==201);retry=place(winner[2]);self.assertEqual(retry[0],200);self.assertEqual(retry[1]['order_id'],winner[1]['order_id'])
     with closing(sqlite3.connect(target/'backend/bongora.sqlite3')) as db:
      self.assertEqual(db.execute('SELECT count(*) FROM orders').fetchone()[0],1);self.assertEqual(db.execute('SELECT stock FROM product_variants WHERE id=11').fetchone()[0],0)
    finally:process.terminate();process.wait(timeout=15)
  with app.connect() as db:self.assertEqual(db.execute('SELECT stock FROM product_variants WHERE id=11').fetchone()[0],1)
