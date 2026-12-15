"""Update/restore adversarial and rollback tests; temp project copies only."""
from pathlib import Path
from contextlib import closing
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import patch
import zipfile
import os

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import Safe_Update as safe
import Restore_Backup as restore

class SafeUpdateTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(prefix='bongorabd-safe-update-');self.root=Path(self.temp.name)/'project';(self.root/'backend/uploads').mkdir(parents=True)
        self.oldroot=safe.ROOT;self.oldrestore=restore.ROOT;safe.ROOT=self.root;restore.ROOT=self.root
        self.offline=patch.object(safe,'ensure_offline');self.offline.start()
        (self.root/'backend/server.py').write_text('version = 1\n')
        (self.root/'backend/admin_setup_key.txt').write_text('test-only-key')
        (self.root/'backend/uploads/photo.jpg').write_bytes(b'original-photo')
        self.database(self.root/'backend/bongora.sqlite3',1)
        self.original=(self.root/'backend/bongora.sqlite3').read_bytes()
        with closing(sqlite3.connect(self.root/'backend/bongora.sqlite3')) as db:
            self.original_dump='\n'.join(db.iterdump())
    def tearDown(self):
        safe.ROOT=self.oldroot;restore.ROOT=self.oldrestore;self.offline.stop();self.temp.cleanup()
    def database(self,path,value):
        with closing(sqlite3.connect(path)) as db:
            db.executescript('CREATE TABLE users(id INTEGER PRIMARY KEY);CREATE TABLE products(id INTEGER PRIMARY KEY);CREATE TABLE orders(id INTEGER PRIMARY KEY);')
            db.execute('INSERT INTO users VALUES(?)',(value,));db.commit()
    def archive(self,entries):
        file=Path(self.temp.name)/'input.zip'
        with zipfile.ZipFile(file,'w') as z:
            for name,body in entries:z.writestr(name,body)
        return file
    def update(self,extra=()):return safe.update(self.archive([('BongoraBD/backend/server.py','version = 2\n'),*extra]))
    def test_update_preserves_data_case_variants_and_sidecars(self):
        self.update([('BongoraBD/BACKEND/BONGORA.SQLITE3',b'bad'),('BongoraBD/backend/bongora.sqlite3-wal',b'bad'),('BongoraBD/BACKEND/ADMIN_SETUP_KEY.TXT',b'bad'),('BongoraBD/BACKEND/UPLOADS/photo.jpg',b'bad')])
        self.assertEqual((self.root/'backend/bongora.sqlite3').read_bytes(),self.original)
        self.assertEqual((self.root/'backend/admin_setup_key.txt').read_text(),'test-only-key')
        self.assertEqual((self.root/'backend/uploads/photo.jpg').read_bytes(),b'original-photo')
        self.assertIn('2',(self.root/'backend/server.py').read_text())
        self.assertTrue(list((self.root/'backups').glob('*/code-before-update.zip')))
    def test_unsafe_paths_rejected_before_changes(self):
        for bad in ['BongoraBD/../outside.py','BongoraBD/backend/evil.py:stream','BongoraBD/backend/CON.py','BongoraBD/backend/evil.py.','BongoraBD\\backend\\server.py','/Bongora/server.py','BongoraBD/backend/evil.py ']:
            with self.subTest(path=bad),self.assertRaises(ValueError):self.update([(bad,'x=1')])
            self.assertEqual((self.root/'backend/server.py').read_text(),'version = 1\n')
        for bad in ['BongoraBD\\backend\\server.py','backend/.. /evil.py','backend/CON.txt']:
            with self.assertRaises(ValueError):safe.safe_relative(bad)
    def test_duplicate_case_paths_rejected(self):
        with self.assertRaises(ValueError):self.update([('BongoraBD/BACKEND/SERVER.PY','x=2')])
    def test_bad_python_staged_without_writing(self):
        with self.assertRaises(SyntaxError):self.update([('BongoraBD/frontend/broken.py','invalid python (')])
        self.assertEqual((self.root/'backend/server.py').read_text(),'version = 1\n')
        self.assertFalse((self.root/'backups').exists())
    def test_symlink_zip_rejected(self):
        entry=zipfile.ZipInfo('BongoraBD/backend/link.py');entry.create_system=3;entry.external_attr=(0o120777<<16)
        with self.assertRaises(ValueError):self.update([(entry,'../outside')])
    def test_update_rolls_back_partial_code_copy(self):
        replace=os.replace;count=0
        def failing(src,dst):
            nonlocal count
            count+=1
            if count==2:raise OSError('Simulated disk failure')
            return replace(src,dst)
        with patch.object(safe.os,'replace',side_effect=failing),self.assertRaises(OSError):self.update([('BongoraBD/frontend/new.js','const x=1;')])
        self.assertEqual((self.root/'backend/server.py').read_text(),'version = 1\n')
        self.assertFalse((self.root/'frontend/new.js').exists())
        self.assertEqual((self.root/'backend/bongora.sqlite3').read_bytes(),self.original)
    def test_active_project_lock_blocks_update(self):
        with safe.project_lock(self.root),self.assertRaises(RuntimeError):self.update()
    def backup_zip(self):
        other=Path(self.temp.name)/'other.sqlite3';self.database(other,99)
        return self.archive([('backend/bongora.sqlite3',other.read_bytes()),('backend/uploads/photo.jpg',b'restored-photo')])
    def test_restore_valid_snapshot(self):
        restore.restore(self.backup_zip())
        with closing(sqlite3.connect(self.root/'backend/bongora.sqlite3')) as db:self.assertEqual(db.execute('SELECT id FROM users').fetchone()[0],99)
        self.assertTrue(list((self.root/'backups').glob('*/bongora.sqlite3')))
    def test_restore_rolls_back_on_partial_failure(self):
        replace=os.replace;count=0
        def failing(src,dst):
            nonlocal count
            count+=1
            if count==2:raise OSError('Simulated restore disk failure')
            return replace(src,dst)
        with patch.object(restore.os,'replace',side_effect=failing),self.assertRaises(OSError):restore.restore(self.backup_zip())
        with closing(sqlite3.connect(self.root/'backend/bongora.sqlite3')) as db:
            self.assertEqual('\n'.join(db.iterdump()),self.original_dump)
            self.assertEqual(db.execute('PRAGMA integrity_check').fetchone()[0],'ok')
        self.assertEqual((self.root/'backend/uploads/photo.jpg').read_bytes(),b'original-photo')
    def test_restore_rejects_corrupt_foreign_or_traversal(self):
        for entries in [[('backend/bongora.sqlite3',b'not sqlite')],[('backend/bongora.sqlite3',self.original),('../outside.txt','bad')],[('backend/bongora.sqlite3',self.original),('BACKEND/BONGORA.SQLITE3',self.original)]]:
            with self.subTest(entries=[e[0] for e in entries]),self.assertRaises((ValueError,sqlite3.DatabaseError)):
                restore.restore(self.archive(entries))
            self.assertEqual((self.root/'backend/bongora.sqlite3').read_bytes(),self.original)

    def test_backup_captures_committed_wal_transactions(self):
        with closing(sqlite3.connect(self.root/'backend/bongora.sqlite3')) as source:
            source.execute('PRAGMA journal_mode=WAL')
            source.execute('INSERT INTO users VALUES(42)');source.commit()
            backup=safe.backup()
            with closing(sqlite3.connect(backup/'bongora.sqlite3')) as copy:
                self.assertIsNotNone(copy.execute('SELECT id FROM users WHERE id=42').fetchone())

    def test_restore_rejects_missing_referenced_image(self):
        db=Path(self.temp.name)/'image.sqlite3';self.database(db,99)
        with closing(sqlite3.connect(db)) as conn:
            conn.execute('ALTER TABLE products ADD COLUMN image_name TEXT');conn.execute("INSERT INTO products VALUES(1,'missing.jpg')");conn.commit()
        with self.assertRaisesRegex(ValueError,'missing a referenced image'):
            restore.restore(self.archive([('backend/bongora.sqlite3',db.read_bytes())]))

if __name__=='__main__':unittest.main(verbosity=2)
