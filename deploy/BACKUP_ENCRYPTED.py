"""Optional scheduled encrypted copy. Existing/plain backups are never deleted.
Set BONGORA_BACKUP_KEY_FILE to a private file outside the project, 16+ characters.
Set BONGORA_ENCRYPTED_BACKUP_DIR to a secured separate mounted disk/directory.
"""
import os,stat,json
from pathlib import Path
from datetime import datetime,timezone
from BACKUP import backup,verify,ROOT
from encrypt_backup import transform

def run():
 key_path=Path(os.environ['BONGORA_BACKUP_KEY_FILE']).resolve()
 if key_path.is_relative_to(ROOT.resolve()):raise ValueError('Keep key outside project/backups')
 if os.name!='nt' and stat.S_IMODE(key_path.stat().st_mode)&0o077:raise ValueError('Key file must be accessible only to its owner')
 if key_path.stat().st_size>4096:raise ValueError('Invalid key file size')
 password=key_path.read_text().strip()
 if len(password)<16:raise ValueError('Backup key must be at least 16 characters')
 destination=Path(os.environ['BONGORA_ENCRYPTED_BACKUP_DIR']).resolve()
 if destination.is_relative_to(ROOT.resolve()):raise ValueError('Use a separate secured destination outside project')
 destination.mkdir(parents=True,exist_ok=True,mode=0o700)
 folder=backup();verify(folder)
 target=destination/('Bongora_'+folder.name+'.enc')
 transform(folder/'restore-data.zip',target,password)
 # Verify authenticated decryption of the output on a temporary private copy.
 import tempfile,hashlib
 with tempfile.TemporaryDirectory(prefix='bongorabd-encrypted-check-') as td:
  restored=Path(td)/'restore.zip';transform(target,restored,password,True)
  if hashlib.sha256(restored.read_bytes()).digest()!=hashlib.sha256((folder/'restore-data.zip').read_bytes()).digest():raise RuntimeError('Verification failed')
 return {'ok':True,'checked_at':datetime.now(timezone.utc).isoformat(),'encrypted_file':target.name,'retention':'Existing files retained; owner must configure protected retention/offsite policy'}
if __name__=='__main__':
 try:print(json.dumps(run()))
 except Exception:raise SystemExit('Encrypted backup failed. Check key permissions, optional dependencies, space and destination. No existing backups were removed.')
