"""Read-only launch preflight. This report never means automatic approval to deploy."""
from contextlib import closing
from pathlib import Path
from urllib.parse import urlsplit
import argparse
import importlib.util
import json
import os
import sqlite3

ROOT=Path(__file__).resolve().parent

def inspect(db_path,backup_dir,public_url):
    results=[]
    def check(name,ok,detail):results.append({'check':name,'passed':bool(ok),'detail':detail})
    parsed=urlsplit(public_url)
    check('public_https_origin',parsed.scheme=='https' and parsed.hostname and not parsed.path and not parsed.query and not parsed.fragment and not parsed.username,'Set BONGORA_PUBLIC_URL to your real HTTPS origin')
    check('upload_validation_dependency',bool(importlib.util.find_spec('PIL')),'Install requirements.txt for validated image uploads')
    check('invoice_dependencies',all(importlib.util.find_spec(name) for name in ('PIL','reportlab')),'Install requirements-invoice.txt in the deployment environment')
    path=Path(db_path)
    check('database_exists',path.is_file(),'Existing BongoraBD database must be provisioned separately from code')
    if path.is_file():
        try:
            with closing(sqlite3.connect(path.resolve().as_uri()+'?mode=ro',uri=True)) as db:
                db.execute('PRAGMA query_only=ON')
                check('database_integrity',db.execute('PRAGMA integrity_check').fetchone()[0]=='ok','SQLite integrity check')
                check('foreign_keys',not db.execute('PRAGMA foreign_key_check').fetchall(),'Foreign-key consistency')
                check('admin_account',db.execute("SELECT 1 FROM users WHERE role='admin' LIMIT 1").fetchone() is not None,'Finish admin setup before exposure')
                tables={r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
                check('marketplace_schema',{'customer_reviews','support_tickets','sale_snapshots','financial_entries','seller_payouts'}.issubset(tables),'Test additive migrations on staging before production')
        except sqlite3.Error:
            check('database_readable',False,'Database is missing expected tables or could not be read')
    check('backup_present',any(Path(backup_dir).glob('*/bongora.sqlite3')),'Also keep an encrypted offsite copy and test restore')
    return {'checks':results,'automated_checks_passed':all(r['passed'] for r in results),
            'external_acceptance_required':['HTTPS reverse proxy and host firewall','Independent security/load/accessibility review','Scheduled offsite backup and restore drill','Refund, shipping and commission policies approved','Payment/courier provider configuration if required','Manual collection/payout reconciliation and pilot acceptance'],
            'production_approved':False}

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--db',default=str(ROOT/'backend/bongora.sqlite3'));p.add_argument('--backup-dir',default=str(ROOT/'backups'));p.add_argument('--public-url',default=os.environ.get('BONGORA_PUBLIC_URL',''))
    args=p.parse_args();result=inspect(args.db,args.backup_dir,args.public_url.rstrip('/'));print(json.dumps(result,indent=2));raise SystemExit(0 if result['automated_checks_passed'] else 1)
