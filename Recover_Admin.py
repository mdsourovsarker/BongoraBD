"""Physical-owner, offline recovery. Never used by an HTTP endpoint.
Default dry-run; --apply prompts for a new password. MFA reset requires an extra confirmation.
"""
from pathlib import Path
from contextlib import closing
import sqlite3,argparse,getpass,sys
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT/'backend'))
from runtime_lock import project_lock
import server
import Safe_Update

def recover(root,email,password=None,reset_mfa=False,apply=False):
 root=Path(root).resolve();database=root/'backend/bongora.sqlite3'
 if not (root/'backend/server.py').is_file() or not database.is_file():raise ValueError('Use an existing BongoraBD project')
 with closing(sqlite3.connect(database.resolve().as_uri()+'?mode=ro',uri=True)) as db:
  row=db.execute("SELECT id FROM users WHERE email=? AND role='admin'",(email.strip().lower(),)).fetchone()
 if not row:raise ValueError('Existing primary administrator not found; no account promotion is permitted')
 if not apply:return {'dry_run':True,'admin_id':row[0],'mfa_reset_requested':reset_mfa}
 if not isinstance(password,str) or not 8<=len(password)<=128:raise ValueError('Use a password of 8–128 characters')
 Safe_Update.ensure_offline()
 with project_lock(root):
  previous=Safe_Update.ROOT;Safe_Update.ROOT=root
  try:snapshot=Safe_Update.backup()
  finally:Safe_Update.ROOT=previous
  with closing(sqlite3.connect(database)) as db:
   import password_policy
   password_policy.validate(password)
   db.execute('PRAGMA foreign_keys=ON');db.execute('BEGIN IMMEDIATE')
   if db.execute("UPDATE users SET password_hash=? WHERE id=? AND role='admin'",(server.make_password(password),row[0])).rowcount!=1:raise ValueError('Administrator changed; stop and review')
   db.execute('DELETE FROM sessions WHERE user_id=?',(row[0],))
   if reset_mfa:
    db.execute('DELETE FROM admin_recovery WHERE user_id=?',(row[0],));db.execute('DELETE FROM admin_mfa WHERE user_id=?',(row[0],))
   server.services.audit(db,{'id':row[0]},'offline_owner_mfa_recovery' if reset_mfa else 'offline_owner_password_recovery',row[0]);db.commit()
 return {'dry_run':False,'admin_id':row[0],'sessions_revoked':True,'mfa_reset':reset_mfa,'backup_folder':snapshot.name}

def main():
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--email',required=True);parser.add_argument('--apply',action='store_true');parser.add_argument('--reset-mfa',action='store_true');args=parser.parse_args()
 password=None
 if args.apply:
  print('Stop BongoraBD first. This is only for the verified owner with private filesystem access.')
  password=getpass.getpass('New administrator password (8–128 characters): ')
  if password!=getpass.getpass('Confirm new password: '):raise SystemExit('Passwords differ; no changes made')
  if args.reset_mfa and input('Type RESET MFA to explicitly remove the lost authenticator and recovery codes: ')!='RESET MFA':raise SystemExit('MFA recovery not confirmed; no changes made')
 try:result=recover(ROOT,args.email,password,args.reset_mfa,args.apply)
 except Exception:raise SystemExit('Recovery failed. Verify account, project, permissions and stopped server. No passwords are printed.')
 print('Dry-run verified; no changes made.' if result['dry_run'] else 'Recovery completed with verified pre-change backup. Previous sessions are revoked. Sign in and re-enroll MFA if reset.')
if __name__=='__main__':main()
