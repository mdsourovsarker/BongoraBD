"""Verify an extracted private package on a disposable copy, never source data."""
from pathlib import Path
import tempfile,shutil,subprocess,os,sqlite3,json,urllib.request,hashlib,sys
from contextlib import closing
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory(prefix='bongorabd-package-check-') as td:
 copy=Path(td)/'BongoraBD';shutil.copytree(root,copy,ignore=shutil.ignore_patterns('__pycache__','backups'))
 for attempt in (1,2):
  proc=subprocess.Popen([sys.executable,'-B',str(copy/'Portable_Check.py')],stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True,env={**os.environ,'BROWSER':'true'})
  try:
   url=None
   for line in proc.stdout:
    if line.startswith('Open: '):url=line[6:].strip();break
   assert url,proc.stderr.read()
   with urllib.request.urlopen(url+'healthz',timeout=5) as r:assert json.load(r)['status']=='ok'
   with urllib.request.urlopen(url,timeout=5) as r:assert r.status==200
  finally:proc.terminate();proc.wait(timeout=10)
  with closing(sqlite3.connect(root/'backend/bongora.sqlite3')) as old,closing(sqlite3.connect(copy/'backend/bongora.sqlite3')) as new:
   for (table,) in old.execute("SELECT name FROM sqlite_master WHERE type='table'"):
    columns=[r[1] for r in old.execute('PRAGMA table_info("'+table+'")')]
    sql='SELECT '+','.join('"'+c+'"' for c in columns)+' FROM "'+table+'"'
    if table=='website_settings':
     before=dict(old.execute(sql));after=dict(new.execute(sql));assert all(after.get(k)==v for k,v in before.items() if k!='commission_bps');assert after['commission_bps']=='500';continue
    assert sorted(old.execute(sql).fetchall(),key=repr)==sorted(new.execute(sql).fetchall(),key=repr),table
  assert list((copy/'backups').glob('*/restore-data.zip'))
 for f in (root/'backend/uploads').glob('*'):
  if f.is_file():assert hashlib.sha256(f.read_bytes()).digest()==hashlib.sha256((copy/'backend/uploads'/f.name).read_bytes()).digest()
print('PASS: startup, restart, health, homepage, recovery ZIP, original business records and uploaded files preserved; authorized commission configuration migrated to 5%')
