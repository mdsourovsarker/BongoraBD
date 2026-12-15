"""Offline, backup-first migration runner; dry-run is default, apply is explicit."""
import argparse
import hashlib
import json
import importlib.util
import sqlite3
import tempfile
from pathlib import Path
from contextlib import closing
ROOT=Path(__file__).resolve().parent
import sys
sys.path.insert(0,str(ROOT/'backend'))
from runtime_lock import project_lock

def snapshot(db,table,columns):
    """Streaming digest of existing columns; never logs private row values."""
    quoted=lambda name:'"'+name.replace('"','""')+'"'
    names=','.join(quoted(c) for c in columns)
    digest=hashlib.sha256()
    for row in db.execute('SELECT '+names+' FROM '+quoted(table)+' ORDER BY '+names):
        payload=json.dumps(row,ensure_ascii=False,separators=(',',':'),default=lambda value:{'blob':bytes(value).hex()}).encode()
        digest.update(len(payload).to_bytes(8,'big'));digest.update(payload)
    return digest.hexdigest()

def migrate(target):
    spec=importlib.util.spec_from_file_location('bongora_migration',ROOT/'backend/server.py')
    app=importlib.util.module_from_spec(spec);spec.loader.exec_module(app);app.DB=target
    with closing(sqlite3.connect(target)) as db:
        tables=[r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")]
        old_settings=dict(db.execute('SELECT setting_key,setting_value FROM website_settings')) if 'website_settings' in tables else {}
        columns={t:[r[1] for r in db.execute('PRAGMA table_info("'+t.replace('"','""')+'")')] for t in tables}
        digests={t:snapshot(db,t,columns[t]) for t in tables if t!='website_settings'}
        counts={t:db.execute('SELECT count(*) FROM "'+t.replace('"','""')+'"').fetchone()[0] for t in tables}
    app.init_db()
    with closing(sqlite3.connect(target)) as db:
        if db.execute('PRAGMA integrity_check').fetchone()[0]!='ok' or db.execute('PRAGMA foreign_key_check').fetchall():raise RuntimeError('Database validation failed')
        for t,count in counts.items():
            if t=='website_settings':
                settings=dict(db.execute('SELECT setting_key,setting_value FROM website_settings'))
                if any(settings.get(k)!=v for k,v in old_settings.items() if k!='commission_bps') or settings.get('commission_bps')!='500':raise RuntimeError('Unexpected configuration migration')
                if set(settings)-set(old_settings)-{'commission_bps'}:raise RuntimeError('Unexpected new settings')
                continue
            if db.execute('SELECT count(*) FROM "'+t.replace('"','""')+'"').fetchone()[0]!=count or snapshot(db,t,columns[t])!=digests[t]:raise RuntimeError('Existing record values changed in '+t)
    print('Migration validated: integrity, foreign keys and existing table values and row counts')

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--apply',action='store_true');args=p.parse_args()
    from Safe_Update import backup,ensure_offline
    ensure_offline()
    with project_lock(ROOT):
        original=ROOT/'backend/bongora.sqlite3'
        if not original.exists():raise SystemExit('Database not found; use normal startup for a new install')
        with tempfile.TemporaryDirectory(prefix='bongorabd-migrate-') as td:
            target=Path(td)/'copy.sqlite3'
            with closing(sqlite3.connect(original.resolve().as_uri()+'?mode=ro',uri=True)) as src, closing(sqlite3.connect(target)) as dst:src.backup(dst)
            migrate(target)
        if args.apply:
            snapshot=backup()
            migrate(original)
            print('Applied. Recovery checkpoint:',snapshot)
        else: print('Dry-run passed; original database unchanged. Run python Migrate.py --apply while stopped to apply.')
if __name__=='__main__':main()
