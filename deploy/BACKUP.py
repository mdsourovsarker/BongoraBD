"""Verified local backup runner. Schedule as the service user; never deletes backups."""
import sys,json,zipfile,sqlite3,tempfile,hashlib,os
from pathlib import Path
from datetime import datetime,timezone
from contextlib import closing
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from Safe_Update import backup

def verify(folder):
 with zipfile.ZipFile(folder/'restore-data.zip') as z:
  if z.testzip():raise RuntimeError('Backup ZIP integrity failed')
  raw=z.read('backend/bongora.sqlite3')
  with tempfile.TemporaryDirectory(prefix='bongorabd-restore-check-') as td:
   target=Path(td)/'restore.sqlite3';target.write_bytes(raw)
   with closing(sqlite3.connect(target)) as db:
    if db.execute('PRAGMA integrity_check').fetchone()[0]!='ok':raise RuntimeError('Restored database integrity failed')
  for f in (folder/'uploads').rglob('*'):
   if f.is_file() and z.read('backend/uploads/'+str(f.relative_to(folder/'uploads')))!=f.read_bytes():raise RuntimeError('Restored media mismatch')
 return hashlib.sha256(raw).hexdigest()

def main():
 status={'checked_at':datetime.now(timezone.utc).isoformat(),'ok':False}
 try:
  folder=backup();status.update(ok=True,backup_folder=folder.name,database_sha256=verify(folder));print('PASS: ZIP, disposable restore integrity and uploaded media verified')
 except Exception:
  status['error']='Backup or verification failed; inspect service logs.';raise
 finally:
  parent=ROOT/'backups';parent.mkdir(exist_ok=True);temp=parent/'status.json.tmp';temp.write_text(json.dumps(status));os.chmod(temp,0o600);temp.replace(parent/'status.json')
if __name__=='__main__':main()
