"""Run with python -B tests/test_checkout.py; uses synthetic data only."""
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import threading
import urllib.request
import urllib.error

root = Path(__file__).resolve().parents[1]
real = root / 'backend/bongora.sqlite3'
before = hashlib.sha256(real.read_bytes()).hexdigest()
spec = importlib.util.spec_from_file_location('bongorabd', root / 'backend/server.py')
app = importlib.util.module_from_spec(spec)
spec.loader.exec_module(app)

with tempfile.TemporaryDirectory(prefix='bongorabd-checkout-') as temp:
    app.DB = Path(temp) / 'test.sqlite3'
    connections = []
    original_connect = app.connect
    def tracked_connect():
        connection = original_connect()
        connections.append(connection)
        return connection
    app.connect = tracked_connect
    app.init_db()
    with app.connect() as db:
        for uid, role in [(1, 'customer'), (2, 'seller')]:
            db.execute('INSERT INTO users(id,fullname,email,password_hash,created_at,role) VALUES(?,?,?,?,?,?)', (uid, role, role+'@example.test', 'unused', app.now(), role))
        db.execute('INSERT INTO stores(id,user_id,name,category,about,created_at) VALUES(1,2,?,?,?,?)', ('Test store', 'Test', '', app.now()))
        for pid in (1, 2):
            db.execute("INSERT INTO products(id,store_id,name,category,description,price_paisa,stock,status,created_at) VALUES(?,1,'Test','Test','',10000,10,'approved',?)", (pid, app.now()))
        db.execute("INSERT INTO product_variants(id,product_id,sku,size,price_paisa,stock) VALUES(11,1,'test','M',15000,10)")
        token = 'a' * 64
        db.execute('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,1,?)', (hashlib.sha256(token.encode()).hexdigest(), int(app.time.time())+3600))
    server = app.ThreadingHTTPServer(('127.0.0.1', 0), app.Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    base = 'http://127.0.0.1:'+str(server.server_port)
    def call(path, data, status=200, auth=True):
        headers = {'Content-Type':'application/json', 'Origin':base}
        if auth: headers['Cookie'] = app.COOKIE_NAME+'='+token
        request = urllib.request.Request(base+path, data=json.dumps(data).encode(), headers=headers)
        try:
            response = urllib.request.urlopen(request)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            result = json.load(response)
            assert response.status == status, (response.status, result)
            return result
    try:
        valid = {'items':[{'id':1,'quantity':2,'variant_id':11},{'id':2,'quantity':1}], 'delivery_zone':'dhaka'}
        call('/api/cart/quote', valid, 401, False)
        call('/api/cart/quote', {'items':[{'id':1,'quantity':1}]}, 409)
        call('/api/cart/quote', {'items':[{'id':1,'quantity':1,'variant_id':999}]}, 409)
        call('/api/cart/quote', {'items':[{'id':1,'quantity':11,'variant_id':11}]}, 409)
        quote = call('/api/cart/quote', valid)
        assert (quote['subtotal_paisa'],quote['shipping_paisa'],quote['total_paisa']) == (40000,6000,46000)
        outside = call('/api/cart/quote', {**valid, 'delivery_zone':'outside'})
        assert outside['total_paisa'] == 52000
        with app.connect() as db:
            assert db.execute('SELECT count(*) FROM orders').fetchone()[0] == 0
            assert db.execute('SELECT stock FROM products WHERE id=1').fetchone()[0] == 10
        payload = {**valid, 'customer_name':'Test customer','phone':'01700000000','delivery_address':'Test address, Dhaka','payment_method':'cod','delivery_confirmed':True,'request_key':'checkout-test-00001'}
        call('/api/orders/place', {**payload,'delivery_confirmed':False},400)
        placed = call('/api/orders/place', payload,201)
        assert placed['total_paisa'] == quote['total_paisa']
        again = call('/api/orders/place',payload)
        assert again['already_placed'] and again['order_id'] == placed['order_id']
        with app.connect() as db:
            assert db.execute('SELECT count(*) FROM orders').fetchone()[0] == 1
            assert db.execute('SELECT count(*) FROM order_items').fetchone()[0] == 2
            assert db.execute('SELECT stock FROM products WHERE id=1').fetchone()[0] == 8
            assert db.execute('SELECT stock FROM product_variants WHERE id=11').fetchone()[0] == 8
        print('PASS: authentication, missing/invalid variant, stock, both shipping zones, quote read-only, delivery validation, place order, duplicate retry, stock deduction')
    finally:
        server.shutdown()
        server.server_close()
        thread.join()
        for connection in connections:
            # HTTP worker connections must close in their own thread; allow GC
            # to dispose those, while explicitly closing main-thread handles.
            try:
                connection.close()
            except app.sqlite3.ProgrammingError:
                pass
        connections.clear()
        import gc
        gc.collect()
assert hashlib.sha256(real.read_bytes()).hexdigest() == before, 'Real database changed'
print('PASS: real database SHA256 unchanged')
