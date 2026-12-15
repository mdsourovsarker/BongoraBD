"""Portable local launcher for the user's existing private BongoraBD snapshot."""
import os
from pathlib import Path
import sys
import threading
import webbrowser

ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT/'backend'))
import server as app
from runtime_lock import project_lock

def main():
    if sys.version_info<(3,11):raise SystemExit('Python 3.11 or newer is required.')
    if not app.DB.exists():raise SystemExit('Existing database is missing. Extract the entire private portable ZIP again; no empty database was created.')
    # This launcher is deliberately local, regardless of inherited hosting config.
    os.environ['BONGORA_PUBLIC_URL']=''
    with project_lock(ROOT):
        from Safe_Update import backup
        from Migrate import migrate
        import tempfile
        import sqlite3
        from contextlib import closing
        print('Checking existing database on a copy before startup...',flush=True)
        with tempfile.TemporaryDirectory(prefix='bongorabd-portable-') as td:
            copy=Path(td)/'check.sqlite3'
            with closing(sqlite3.connect(app.DB.resolve().as_uri()+'?mode=ro',uri=True)) as src, closing(sqlite3.connect(copy)) as dst:src.backup(dst)
            migrate(copy)
        snapshot=backup()
        print('Recovery checkpoint: '+str(snapshot),flush=True)
        migrate(app.DB)
        needs_setup=app.prepare_admin_setup()
        http=app.BoundedHTTPServer(('127.0.0.1',0),app.Handler)
        url='http://127.0.0.1:'+str(http.server_port)+'/'
        print('\nBongora Portable — existing private data',flush=True)
        print('Open: '+url,flush=True)
        print('Use your existing account email and password. No accounts were reset.',flush=True)
        if needs_setup:print('This snapshot has no administrator. Setup: '+url+'admin-setup.html',flush=True)
        print('Keep this window open. Press Ctrl+C to stop.\n',flush=True)
        opener=threading.Timer(.8,lambda:webbrowser.open(url));opener.daemon=True;opener.start()
        try:http.serve_forever()
        except KeyboardInterrupt:pass
        finally:http.server_close()
if __name__=='__main__':
    try:main()
    except Exception as exc:raise SystemExit('Portable startup failed: '+str(exc))
