"""Encrypt/decrypt an existing backup offline. Never extracts or restores live data.
Install requirements-backup.txt; password is prompted and never stored.
"""
import argparse,getpass,os,secrets
from pathlib import Path
MAGIC=b'BONGORA-BACKUP-1\x00'
MAX_BYTES=150_000_000

def transform(source,target,password,decrypt=False):
 from cryptography.hazmat.primitives.ciphers.aead import AESGCM
 from cryptography.hazmat.primitives.kdf.scrypt import Scrypt
 source,target=Path(source),Path(target)
 if target.exists():raise ValueError('Destination already exists; choose a new path')
 if not isinstance(password,str) or len(password)<16:raise ValueError('Use at least 16 characters')
 if source.stat().st_size>MAX_BYTES+(len(MAGIC)+44 if decrypt else 0):raise ValueError('Backup exceeds 150 MB local tool limit')
 raw=source.read_bytes()
 if decrypt:
  if not raw.startswith(MAGIC) or len(raw)<len(MAGIC)+44:raise ValueError('Invalid encrypted backup')
  offset=len(MAGIC);salt=raw[offset:offset+16];nonce=raw[offset+16:offset+28]
 else:salt,nonce=secrets.token_bytes(16),secrets.token_bytes(12)
 key=Scrypt(salt=salt,length=32,n=2**17,r=8,p=1).derive(password.encode())
 header=MAGIC+salt+nonce
 result=AESGCM(key).decrypt(nonce,raw[len(header):],header) if decrypt else header+AESGCM(key).encrypt(nonce,raw,header)
 # Exclusive create after successful authentication; no partial plaintext on bad password.
 fd=os.open(target,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
 try:
  with os.fdopen(fd,'wb') as out:out.write(result);out.flush();os.fsync(out.fileno())
 except Exception:
  target.unlink(missing_ok=True);raise

if __name__=='__main__':
 parser=argparse.ArgumentParser(description=__doc__)
 parser.add_argument('action',choices=['encrypt','decrypt']);parser.add_argument('source');parser.add_argument('destination');args=parser.parse_args()
 password=getpass.getpass('Backup password (16+ characters): ')
 if args.action=='encrypt' and password!=getpass.getpass('Confirm password: '):raise SystemExit('Passwords differ')
 try:transform(args.source,args.destination,password,args.action=='decrypt')
 except Exception:raise SystemExit('Operation failed. Check input, password, dependency and destination; existing files were not overwritten.')
 print('Completed. Keep encryption password separately; test restore on an isolated copy.')
