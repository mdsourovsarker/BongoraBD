"""Synthetic data only; browser fixture lifecycle deletes its temporary database."""
import sys,json,io,base64
from test_marketplace import MarketplaceTests,app
from PIL import Image
MarketplaceTests.setUpClass();f=MarketplaceTests('test_order_lifecycle_cancellation_history');f.setUp()
try:
 with app.connect() as db:
  for i in range(2,37):
   db.execute("INSERT INTO products(id,store_id,name,category,description,short_description,price_paisa,stock,status,created_at) VALUES(?,1,?,'Fashion & Clothing','A synthetic catalogue product','A useful short description',?,5,'approved',?)",(i,'Catalogue '+str(i),10000+i*100,app.now()))
  db.execute("UPDATE products SET short_description='A useful cotton shirt description' WHERE id=1")
  db.execute("UPDATE product_variants SET color='Blue' WHERE id=11")
 stream=io.BytesIO();Image.new('RGB',(1200,1600),(30,120,150)).save(stream,'JPEG')
 f.request('/api/seller/product-gallery',{'product_id':1,'action':'upload','image_base64':base64.b64encode(stream.getvalue()).decode()},user=2)
 stream=io.BytesIO();Image.new('RGB',(1200,1600),(120,35,90)).save(stream,'JPEG')
 f.request('/api/seller/product-gallery',{'product_id':1,'action':'upload','image_base64':base64.b64encode(stream.getvalue()).decode()},user=2)
 f.request('/api/discovery/product',{'product_id':1,'brand':'BongoraBD Test','slug':'test-shirt','alts':[]},user=2)
 with app.connect() as db:db.execute("UPDATE products SET status='approved' WHERE id=1")
 print(json.dumps({'base':f.base,'cookies':f.cookies}),flush=True);sys.stdin.read()
finally:f.tearDown()
