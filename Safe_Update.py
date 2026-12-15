#!/usr/bin/env python3
"""Offline updates: validate, stage, back up and roll back code on failure."""
from pathlib import Path, PurePosixPath
from contextlib import closing
import sys,zipfile,shutil,sqlite3,datetime,tempfile,stat,socket,os
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT/'backend'))
from runtime_lock import project_lock
DATA=('backend/bongora.sqlite3','backend/admin_setup_key.txt')
PROTECTED={'backend/bongora.sqlite3','backend/admin_setup_key.txt'}
MAX_TOTAL=150_000_000

def safe_relative(name):
    if not name or '\\' in name or ':' in name or name.startswith('/'):
        raise ValueError('Unsafe archive path')
    parts=PurePosixPath(name).parts
    reserved={'con','prn','aux','nul',*(f'com{i}' for i in range(1,10)),*(f'lpt{i}' for i in range(1,10))}
    if not parts or any(p in ('.','..') or p.endswith(('.', ' ')) or p.split('.')[0].casefold() in reserved for p in parts):
        raise ValueError('Unsafe archive path')
    return Path(*parts)

def destination(root,rel):
    root=Path(root).resolve();current=root
    for part in rel.parts:
        current=current/part
        if current.is_symlink() or (hasattr(current,'is_junction') and current.is_junction()):
            raise ValueError('Links/junctions are not allowed in update/restore destinations')
    if not current.resolve().is_relative_to(root):raise ValueError('Path outside project')
    return current

def check_member(member,max_size=15_000_000):
    if stat.S_ISLNK(member.external_attr>>16) or member.flag_bits&1:
        raise ValueError('Archive links/encryption are not supported')
    if member.file_size>max_size:raise ValueError('Unexpectedly large file')

def protected(rel):
    name=rel.as_posix().casefold();parts=name.split('/')
    return (name in PROTECTED or parts[0] in ('backups','.git','.agents','.codex','.aws')
            or name.startswith(('backend/uploads/','backend/private/','backend/__pycache__/'))
            or any(p.endswith(('.sqlite','.sqlite3','.db','-wal','-shm')) for p in parts)
            or name=='.bongora.lock')

def backup():
    target=ROOT/'backups'/datetime.datetime.now().strftime('%Y%m%d_%H%M%S_%f')
    target.mkdir(parents=True)
    db=ROOT/DATA[0]
    if db.exists():
        with closing(sqlite3.connect(db.resolve().as_uri()+'?mode=ro',uri=True)) as source:
            with closing(sqlite3.connect(target/'bongora.sqlite3')) as dest:
                source.backup(dest)
                if dest.execute('PRAGMA integrity_check').fetchone()[0]!='ok':raise ValueError('Backup integrity check failed')
    for f in DATA[1:]:
        if (ROOT/f).is_file():shutil.copy2(ROOT/f,target/Path(f).name)
    if (ROOT/'backend/uploads').exists():shutil.copytree(ROOT/'backend/uploads',target/'uploads')
    # A dedicated data-only ZIP is directly consumable by Restore_Backup.py.
    with zipfile.ZipFile(target/'restore-data.zip','w',zipfile.ZIP_DEFLATED) as archive:
        if (target/'bongora.sqlite3').exists():archive.write(target/'bongora.sqlite3','backend/bongora.sqlite3')
        if (target/'admin_setup_key.txt').exists():archive.write(target/'admin_setup_key.txt','backend/admin_setup_key.txt')
        for media in (target/'uploads').glob('*'):
            if media.is_file():archive.write(media,'backend/uploads/'+media.name)
    for secret_name in ('.env',):
        if (ROOT/secret_name).is_file():shutil.copy2(ROOT/secret_name,target/secret_name)
    private=ROOT/'backend/private'
    if private.exists():
        with zipfile.ZipFile(target/'restore-data.zip','a',zipfile.ZIP_DEFLATED) as archive:
            for file in private.rglob('*'):
                if file.is_file() and not file.is_symlink():archive.write(file,'backend/private/'+file.relative_to(private).as_posix())
    print('Backup saved:',target)
    return target

def ensure_offline():
    # Also catches an older running version which does not yet hold the lock.
    port=int(os.environ.get('BONGORA_PORT','5500'))
    with socket.socket() as sock:
        sock.settimeout(.3)
        if sock.connect_ex(('127.0.0.1',port))==0:
            raise RuntimeError('Stop BongoraBD first (set BONGORA_PORT if using a custom port).')

def update(zippath):
    zippath=Path(zippath).resolve()
    if not zippath.is_file():raise ValueError('ZIP not found')
    ensure_offline()
    with project_lock(ROOT),zipfile.ZipFile(zippath) as archive,tempfile.TemporaryDirectory(prefix='bongorabd-update-') as td:
        stage=Path(td)/'stage';old=Path(td)/'old';items=[];seen=set();total=0
        for member in archive.infolist():
            check_member(member)
            raw=safe_relative(member.filename)
            if raw.parts[0]!='BongoraBD':raise ValueError('Expected BongoraBD/ folder in ZIP')
            if member.is_dir():continue
            rel=Path(*raw.parts[1:])
            if not rel.parts:raise ValueError('Empty archive path')
            norm=rel.as_posix().casefold()
            if norm in seen:raise ValueError('Duplicate/case-colliding archive path')
            seen.add(norm)
            if protected(rel):continue
            if rel.name.casefold() not in ('.gitignore','.env.example') and rel.suffix.casefold() not in ('.py','.js','.css','.html','.md','.txt','.bat','.json','.cjs','.woff2','.webp'):
                raise ValueError('Unexpected code file: '+str(rel))
            destination(ROOT,rel)
            total+=member.file_size
            if total>MAX_TOTAL:raise ValueError('Archive too large')
            out=stage/rel;out.parent.mkdir(parents=True,exist_ok=True)
            with archive.open(member) as src,out.open('wb') as dst:shutil.copyfileobj(src,dst)
            if rel.suffix.casefold()=='.py':compile(out.read_bytes(),str(rel),'exec')
            items.append(rel)
        if 'backend/server.py' not in {p.as_posix().casefold() for p in items}:raise ValueError('Missing server.py')
        snapshot=backup()
        # Durable code backup supports recovery even after process interruption.
        with zipfile.ZipFile(snapshot/'code-before-update.zip','w',zipfile.ZIP_DEFLATED) as z:
            for rel in items:
                src=destination(ROOT,rel)
                if src.is_file():
                    out=old/rel;out.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(src,out)
                    z.write(src,rel.as_posix())
            z.writestr('_new_files.txt','\n'.join(p.as_posix() for p in items if not (old/p).exists()))
        changed=[]
        try:
            for rel in items:
                target=destination(ROOT,rel);target.parent.mkdir(parents=True,exist_ok=True)
                changed.append(rel)
                with tempfile.NamedTemporaryFile(dir=target.parent,delete=False) as handle:
                    temp=Path(handle.name)
                    handle.write((stage/rel).read_bytes())
                try:os.replace(temp,target)
                finally:temp.unlink(missing_ok=True)
        except BaseException:
            for rel in reversed(changed):
                target=destination(ROOT,rel)
                if (old/rel).exists():shutil.copy2(old/rel,target)
                else:target.unlink(missing_ok=True)
            raise
    print('Code updated. Database, uploads and setup key preserved. Backup:',snapshot)

if __name__=='__main__':
    if len(sys.argv)!=2:raise SystemExit('Usage: python Safe_Update.py update.zip (stop server first)')
    update(sys.argv[1])
