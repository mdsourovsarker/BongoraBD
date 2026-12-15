"""Inspect migrations/schema on a disposable database copy; no customer values printed."""
import json,hashlib,sqlite3,tempfile,shutil,importlib.util,sys
from pathlib import Path
from contextlib import closing
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT/'backend'))
source=ROOT/'backend/bongora.sqlite3';before=hashlib.sha256(source.read_bytes()).hexdigest()
with tempfile.TemporaryDirectory(prefix='bongorabd-schema-015-') as td:
 copy=Path(td)/'copy.sqlite3'
 with closing(sqlite3.connect(source.resolve().as_uri()+'?mode=ro',uri=True)) as old,closing(sqlite3.connect(copy)) as new:old.backup(new)
 spec=importlib.util.spec_from_file_location('schema_audit',ROOT/'backend/server.py');app=importlib.util.module_from_spec(spec);spec.loader.exec_module(app);app.DB=copy;app.init_db();app.init_db()
 with closing(sqlite3.connect(source.resolve().as_uri()+'?mode=ro',uri=True)) as old,closing(sqlite3.connect(copy)) as db:
  assert db.execute('PRAGMA integrity_check').fetchone()[0]=='ok';assert not db.execute('PRAGMA foreign_key_check').fetchall()
  preserved=[]
  for (table,) in old.execute("SELECT name FROM sqlite_master WHERE type='table'"):
   cols=[r[1] for r in old.execute('PRAGMA table_info("'+table+'")')];sql='SELECT '+','.join('"'+c+'"' for c in cols)+' FROM "'+table+'"'
   previous=list(old.execute(sql));after=list(db.execute(sql))
   if table=='website_settings':
    a,b=dict(previous),dict(after);assert all(b.get(k)==v for k,v in a.items() if k!='commission_bps');assert b['commission_bps']=='500'
   else:assert sorted(previous,key=repr)==sorted(after,key=repr),table
   preserved.append(table)
  assert db.execute('SELECT count(*) FROM products WHERE stock<0').fetchone()[0]==0
  assert db.execute('SELECT count(*) FROM product_variants WHERE stock<0 OR price_paisa<0').fetchone()[0]==0
  tables=[r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")]
  indexes=[r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='index'")]
  plans={name:[r[3] for r in db.execute(sql,args)] for name,sql,args in [
   ('wishlist','EXPLAIN QUERY PLAN SELECT product_id FROM wishlists WHERE user_id=? ORDER BY created_at DESC,product_id DESC LIMIT 200',[1]),
   ('sessions','EXPLAIN QUERY PLAN SELECT expires_at FROM sessions WHERE user_id=?',[1]),
   ('seller_orders','EXPLAIN QUERY PLAN SELECT id FROM order_items WHERE store_id=? ORDER BY id DESC LIMIT 20',[1])]}
  print(json.dumps({'integrity':'ok','foreign_key_violations':0,'negative_stock_or_price':0,'original_tables_preserved':preserved,'migrated_table_count':len(tables),'index_count':len(indexes),'query_plans':plans,'migration_repeated':'passed','configuration_change':'Previously authorized 5% commission only'},indent=2))
assert hashlib.sha256(source.read_bytes()).hexdigest()==before
print('PASS: original database bytes unchanged')
