"""New release assertions use only synthetic fixture accounts and disposable data."""
from test_polish import PolishTests,app
import re,json,io,base64,urllib.request,urllib.error
from pathlib import Path
from unittest.mock import patch
class DiscoveryTests(PolishTests):
 def save(self,**kw):return self.request('/api/discovery/product',dict(product_id=1,brand='Real Brand',slug='cotton-shirt',alts=[],**kw),user=2)
 def approve(self):
  with app.connect() as db:db.execute("UPDATE products SET status='approved' WHERE id=1")
 def schemas(self,page):return json.loads(re.search(r'<script\b[^>]*type="application/ld\+json"[^>]*>(.*?)</script>',page,re.S)[1])
 def test_clean_url_redirects_history_visibility_and_sitemap(self):
  self.assertIn('/p/1/test-shirt',self.request('/sitemap.xml',user=None,raw=True))
  self.request('/product.html?id=1',user=None,raw=True)
  self.save();self.request('/p/1/cotton-shirt',user=None,status=404,raw=True)
  self.approve()
  self.assertIn('canonical" href="'+self.base+'/p/1/cotton-shirt',self.request('/p/1/cotton-shirt',user=None,raw=True))
  with urllib.request.urlopen(self.base+'/p/1/test-shirt') as r:self.assertTrue(r.url.endswith('/p/1/cotton-shirt'))
  self.request('/p/1/invented-slug',user=None,status=404,raw=True)
  page=self.request('/sitemap.xml',user=None,raw=True);self.assertIn('/p/1/cotton-shirt',page);self.assertNotIn('product.html?id=',page)
 def test_seo_permissions_and_pending_approval(self):
  self.request('/api/discovery/product?id=1',user=None,status=403)
  self.request('/api/discovery/product?id=1',user=1,status=403)
  self.request('/api/discovery/product?id=1',user=5,status=404)
  self.request('/api/discovery/product',{'product_id':True},user=2,status=400)
  self.save()
  with app.connect() as db:self.assertEqual(db.execute('SELECT status FROM products WHERE id=1').fetchone()[0],'pending')
  self.assertEqual(self.request('/api/discovery/product?id=1',user=2)['brand'],'Real Brand')
 def test_same_variant_filters_and_server_api(self):
  self.save();self.approve()
  with app.connect() as db:
   db.execute("UPDATE product_variants SET color='Blue',size='M' WHERE id=11")
   db.execute("INSERT INTO product_variants(product_id,sku,size,color,price_paisa,stock) VALUES(1,'RED-L','L','Red',12000,3)")
  for path in ['/api/catalog?color=Blue&size=M&brand=Real+Brand','/api/catalog?cat=Fashion+%26+Clothing&color=Red&size=L']:
   self.assertIn('data-product-id="1"',self.request(path,user=None)['html'])
  self.assertNotIn('data-product-id="1"',self.request('/api/catalog?color=Blue&size=L',user=None)['html'])
  self.assertNotIn('data-product-id="1"',self.request('/api/catalog?color=Red&size=L&max=110',user=None)['html'])
  self.assertIn('data-price="12000"',self.request('/api/catalog?color=Red&size=L&min=110',user=None)['html'])
  self.request('/api/catalog?color=Blue&color=Red',user=None,status=400)
  self.request('/api/catalog?page=99999',user=None,status=404)
  self.request('/api/catalog?secret=1',user=None,status=400)
  self.assertIn('noindex,follow',self.request('/products.html?color=Blue',user=None,raw=True))
 def test_metadata_template_validation_precedence_and_escaping(self):
  self.request('/api/discovery/config',{'title':'{name} | {brand}','description':'{name} / {price} / {seller}'},user=2,status=403)
  for title in ['{name.__class__}','{unknown}','{name!r}','{price:1000000}','<script>x</script>']:
   self.request('/api/discovery/config',{'title':title,'description':'Useful {name}'},user=3,status=400)
  self.request('/api/discovery/config',{'title':'{name} | {category}','description':'Price {price}; {seller}'},user=3)
  page=self.request('/product.html?id=1',user=None,raw=True);self.assertIn('Price 100.00; Test store',page)
  self.request('/api/workspace/product-seo',{'product_id':1,'title':'Specific product title','description':'Specific approved copy'},user=3)
  self.assertIn('<title>Specific product title</title>',self.request('/product.html?id=1',user=None,raw=True))
 def test_image_alt_ownership_validation_and_public_output(self):
  with app.connect() as db:
   db.execute("INSERT INTO product_images(id,product_id,image_name,position,is_primary,created_at) VALUES(55,1,?,0,1,?)",('a'*32+'.webp',app.now()))
  bad={'product_id':1,'brand':'','slug':'test-shirt','alts':[{'image_id':999,'alt':'foreign image'}]}
  self.request('/api/discovery/product',bad,user=2,status=400)
  self.assertEqual(self.request('/api/discovery/product?id=1',user=2)['brand'],'')
  bad['alts']=[{'image_id':55,'alt':'Blue cotton shirt, front view'}]
  self.request('/api/discovery/product',bad,user=2);self.approve()
  self.assertIn('alt="Blue cotton shirt, front view"',self.request('/product.html?id=1',user=None,raw=True))
 def test_schema_group_rating_and_category_ancestry(self):
  with app.connect() as db:
   root=db.execute("SELECT id FROM marketplace_categories WHERE name='Fashion & Clothing'").fetchone()[0]
   db.execute("INSERT INTO marketplace_categories(name,parent_id,visible,position,created_at) VALUES('Cotton shirts',?,1,0,?)",(root,app.now()))
   db.execute("UPDATE products SET category='Cotton shirts' WHERE id=1")
   db.execute("INSERT INTO customer_reviews(author_id,target_type,target_id,rating,body,created_at,updated_at) VALUES(1,'product',1,4,'Real synthetic test review',?,?)",(app.now(),app.now()))
  page=self.request('/product.html?id=1',user=None,raw=True);schema=self.schemas(page);group=schema[-1]
  self.assertEqual(group['@type'],'ProductGroup');self.assertEqual(group['aggregateRating']['ratingValue'],4)
  self.assertEqual(group['hasVariant'][0]['offers']['price'],'100.00')
  self.assertEqual([i['name'] for i in schema[0]['itemListElement']],['Home','Fashion & Clothing','Cotton shirts','Test shirt'])
  self.assertIn('4.0 / 5',page)
  with app.connect() as db:db.execute("UPDATE customer_reviews SET deleted_at=?",(app.now(),))
  self.assertNotIn('aggregateRating',self.request('/product.html?id=1',user=None,raw=True))
 def test_webp_renditions_and_existing_file_preservation(self):
  from PIL import Image
  from media_validation import validate_image,create_responsive,variant_name,responsive_attributes
  stream=io.BytesIO();Image.new('RGB',(1200,1600),(25,120,200)).save(stream,'JPEG',quality=90)
  raw,ext=validate_image(base64.b64encode(stream.getvalue()).decode());self.assertEqual(ext,'webp')
  with Image.open(io.BytesIO(raw)) as image:self.assertEqual(image.format,'WEBP')
  app.IMAGES.mkdir(exist_ok=True);name='b'*32+'.webp';(app.IMAGES/name).write_bytes(raw);create_responsive(app.IMAGES,name)
  for width in (320,640,960):
   with Image.open(app.IMAGES/variant_name(name,width)) as im:self.assertEqual(im.width,width)
  tag=responsive_attributes('<img src="/uploads/'+name+'" alt="Test">',app.IMAGES);self.assertIn('srcset=',tag)
  legacy=app.IMAGES/('c'*32+'.jpg');legacy.write_bytes(stream.getvalue());before=legacy.read_bytes()
  self.assertNotIn('srcset=',responsive_attributes('<img src="/uploads/'+legacy.name+'">',app.IMAGES));self.assertEqual(legacy.read_bytes(),before)
 def test_variant_urls_preselect_exact_option_and_reject_foreign(self):
  page=self.request('/p/1/test-shirt?variant=11',user=None,raw=True)
  self.assertIn('value="11" selected',page)
  self.assertIn('canonical" href="'+self.base+'/p/1/test-shirt"',page)
  self.assertIn('?variant=11',page)
  self.request('/p/1/test-shirt?variant=9999',user=None,status=404,raw=True)
  self.request('/p/1/test-shirt?variant=x',user=None,status=400,raw=True)
  self.assertNotIn('value="11" selected',self.request('/p/1/test-shirt',user=None,raw=True))
 def test_large_sitemap_index_covers_all_approved_products(self):
  import xml.etree.ElementTree as ET
  with app.connect() as db:
   db.executemany("INSERT INTO products(id,store_id,name,category,description,price_paisa,stock,status,created_at) VALUES(?,1,?,'Fashion & Clothing','Synthetic sitemap row',10000,1,'approved',?)",[(i,'Sitemap '+str(i),app.now()) for i in range(2,1003)])
  index=self.request('/sitemap.xml',user=None,raw=True);self.assertIn('<sitemapindex',index)
  ns={'s':'http://www.sitemaps.org/schemas/sitemap/0.9'};urls=[]
  for n in (1,2):
   doc=ET.fromstring(self.request('/sitemap-products.xml?page='+str(n),user=None,raw=True));urls += [e.text for e in doc.findall('s:url/s:loc',ns)]
  self.assertEqual(len(urls),1002);self.assertEqual(len(set(urls)),1002)
  self.request('/sitemap-products.xml?page=3',user=None,status=404,raw=True)
 def test_public_cache_invalidation_and_optional_redis_failure(self):
  import public_cache
  public_cache.invalidate();calls=[]
  def loader():calls.append(1);return {'brand':['Test']}
  self.assertEqual(public_cache.get('test-key',loader),public_cache.get('test-key',loader));self.assertEqual(len(calls),1)
  public_cache.invalidate();public_cache.get('test-key',loader);self.assertEqual(len(calls),2)
  class Down:
   def get(self,*args):raise OSError('offline')
  with patch.object(public_cache,'client',return_value=Down()):self.assertEqual(public_cache.get('new-key',loader)['brand'],['Test'])
