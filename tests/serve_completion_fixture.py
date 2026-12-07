import sys,json
from test_completion import CompletionTests,app
CompletionTests.setUpClass();f=CompletionTests('test_sensitive_write_needs_recent_session_bound_reauth');f.setUp()
try:
 row=f.draft('A practical shopping guide')
 with app.connect() as db:db.execute('UPDATE session_reauth SET verified_at=0 WHERE token_hash=?',(app.hashlib.sha256(('3'*64).encode()).hexdigest(),))
 print(json.dumps({'base':f.base,'cookies':f.cookies,'record_id':row['id']}),flush=True)
 sys.stdin.read()
finally:f.tearDown()
