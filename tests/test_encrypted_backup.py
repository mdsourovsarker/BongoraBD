import unittest,tempfile,sys,zipfile,sqlite3,io
from contextlib import closing
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'deploy'))
from encrypt_backup import transform
class EncryptedBackupTests(unittest.TestCase):
 def test_encrypted_sqlite_backup_restore_and_tamper_rejection(self):
  with tempfile.TemporaryDirectory() as td:
   p=Path(td);db=p/'source.sqlite3'
   with closing(sqlite3.connect(db)) as c:
    c.execute('CREATE TABLE data(value TEXT)');c.execute('INSERT INTO data VALUES(?)',('preserved synthetic order',));c.commit()
   source=p/'backup.zip'
   with zipfile.ZipFile(source,'w') as z:z.write(db,'backend/bongora.sqlite3')
   encrypted=p/'backup.enc';transform(source,encrypted,'a-long-test-backup-password')
   self.assertNotIn(b'preserved synthetic order',encrypted.read_bytes())
   restored=p/'restored.zip';transform(encrypted,restored,'a-long-test-backup-password',True)
   self.assertEqual(source.read_bytes(),restored.read_bytes())
   with zipfile.ZipFile(restored) as z:(p/'restored.sqlite3').write_bytes(z.read('backend/bongora.sqlite3'))
   with closing(sqlite3.connect(p/'restored.sqlite3')) as c:self.assertEqual(c.execute('SELECT value FROM data').fetchone()[0],'preserved synthetic order')
   for mode in ('wrong_password','tamper'):
    if mode=='tamper':raw=bytearray(encrypted.read_bytes());raw[-1]^=1;encrypted.write_bytes(raw)
    target=p/(mode+'.zip')
    with self.assertRaises(Exception):transform(encrypted,target,'different-password-123' if mode=='wrong_password' else 'a-long-test-backup-password',True)
    self.assertFalse(target.exists())
   with self.assertRaises(ValueError):transform(source,restored,'a-long-test-backup-password')
 def test_scheduled_runner_validates_key_and_retains_original_backup(self):
  import os
  from unittest.mock import patch
  import BACKUP_ENCRYPTED as runner
  import Safe_Update
  with tempfile.TemporaryDirectory() as td:
   p=Path(td);root=p/'project';(root/'backend/uploads').mkdir(parents=True)
   with closing(sqlite3.connect(root/'backend/bongora.sqlite3')) as db:
    db.execute('CREATE TABLE synthetic(value TEXT)');db.execute("INSERT INTO synthetic VALUES('kept')");db.commit()
   (root/'backend/uploads/photo.webp').write_bytes(b'original media')
   key=p/'key.txt';key.write_text('a-private-long-test-password');key.chmod(0o600)
   with patch.object(runner,'ROOT',root),patch.object(Safe_Update,'ROOT',root),patch.dict(os.environ,{'BONGORA_BACKUP_KEY_FILE':str(key),'BONGORA_ENCRYPTED_BACKUP_DIR':str(p/'separate-copy')}):
    result=runner.run();self.assertTrue(result['ok']);self.assertTrue(list((root/'backups').glob('*/restore-data.zip')))
    self.assertTrue((p/'separate-copy'/result['encrypted_file']).is_file())
    key.chmod(0o644)
    if os.name!='nt':
     with self.assertRaises(ValueError):runner.run()
