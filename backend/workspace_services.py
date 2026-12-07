"""Bounded, first-party SEO/marketing workspace. No remote metrics are invented."""
import json
import re
from datetime import datetime, timezone
from urllib.parse import urlsplit, parse_qs, urlencode
from html import escape

KINDS = {'keyword','campaign','task','outreach','ranking','content','internal_link'}
SEO = {'keyword','outreach','ranking','content','internal_link','task'}
INTEGRATIONS = ('Search Console','Google Analytics 4','Merchant Center','Google Ads','Meta Marketing API','Email delivery','Ranking provider')
def now(): return datetime.now(timezone.utc).isoformat()
def init_schema(db):
    db.executescript('''
    CREATE TABLE IF NOT EXISTS workspace_members(user_id INTEGER PRIMARY KEY REFERENCES users(id),
      role TEXT NOT NULL CHECK(role IN ('seo_specialist','marketing_manager')));
    CREATE TABLE IF NOT EXISTS workspace_records(id INTEGER PRIMARY KEY, kind TEXT NOT NULL,
      title TEXT NOT NULL, details TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'planned',
      url TEXT NOT NULL DEFAULT '', owner_id INTEGER NOT NULL REFERENCES users(id),
      revision INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS idx_workspace_kind ON workspace_records(kind,id);
    CREATE TABLE IF NOT EXISTS workspace_history(id INTEGER PRIMARY KEY, record_id INTEGER NOT NULL,
      snapshot TEXT NOT NULL, actor_id INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS product_seo(product_id INTEGER PRIMARY KEY REFERENCES products(id),
      title TEXT NOT NULL, description TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS product_seo_history(id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL,
      title TEXT NOT NULL, description TEXT NOT NULL, actor_id INTEGER NOT NULL, created_at TEXT NOT NULL);
    ''')
def identity(h, db):
    user=h.current_user(db)
    if not user: h.reply(401,{'error':'Sign in required'}); return None,None
    if user['role']=='employee':
        import team
        seo=team.has(db,user['id'],'seo');marketing=team.has(db,user['id'],'marketing')
        if seo or marketing:return user,'seo_marketing' if seo and marketing else 'seo_specialist' if seo else 'marketing_manager'
        h.reply(403,{'error':'Workspace permission required'});return None,None
    if user['role']=='admin': return user,'admin'
    member=db.execute('SELECT role FROM workspace_members WHERE user_id=?',(user['id'],)).fetchone()
    if not member: h.reply(403,{'error':'SEO or marketing workspace access required'}); return None,None
    return user,member['role']
def audit(db,user,event,target):
    db.execute('INSERT INTO audit_events(event,actor,target_id,created_at) VALUES(?,?,?,?)',(event,str(user['id']),target,now()))
def permitted(role,kind): return role in ('admin','seo_marketing') or kind=='task' or (kind in SEO if role=='seo_specialist' else kind=='campaign')
def text(data,key,limit,required=False):
    v=data.get(key,'')
    if not isinstance(v,str) or len(v.strip())>limit or (required and not v.strip()): raise ValueError('Invalid '+key)
    return v.strip()
def checked_url(value):
    if not value: return value
    parsed=urlsplit(value)
    if parsed.scheme not in ('http','https') or not parsed.hostname or parsed.username or parsed.password: raise ValueError('Use an HTTP(S) URL without credentials')
    return value

def handle_get(h,route,connect):
    if not route.startswith('/api/workspace/'): return False
    with connect() as db:
        user,role=identity(h,db)
        if not user:return True
        q=parse_qs(urlsplit(h.path).query)
        if route=='/api/workspace/overview':
            counts={r['kind']:r['n'] for r in db.execute('SELECT kind,count(*) n FROM workspace_records GROUP BY kind')}
            rows=db.execute("SELECT count(*) n,sum(CASE WHEN image_name='' THEN 1 ELSE 0 END) missing_images,sum(CASE WHEN length(description)<80 THEN 1 ELSE 0 END) short_descriptions FROM products WHERE status='approved'").fetchone()
            duplicates=[dict(r) for r in db.execute("SELECT lower(trim(name)) name,count(*) count FROM products WHERE status='approved' GROUP BY lower(trim(name)) HAVING count(*)>1 LIMIT 50")]
            # Ledger includes posted collections/refunds only, never hypothetical revenue.
            ledger=db.execute("SELECT COALESCE(sum(gross_paisa),0) net FROM financial_entries").fetchone()['net'] if role=='admin' else None
            return h.reply(200,{'role':role,'counts':counts,'catalog':dict(rows),'duplicates':duplicates,'collected_less_refunds_paisa':ledger,'integrations':[{'name':n,'status':'Not Connected'} for n in INTEGRATIONS], 'scope':'Local catalog checks only; no live traffic, rankings or ad attribution available'}) or True
        if route=='/api/workspace/records':
            kind=q.get('kind',['task'])[0]
            if kind not in KINDS or not permitted(role,kind):return h.reply(403,{'error':'Record access denied'}) or True
            try:before=int(q.get('before',['9223372036854775807'])[0])
            except ValueError:return h.reply(400,{'error':'Invalid cursor'}) or True
            rows=db.execute('SELECT * FROM workspace_records WHERE kind=? AND id<? ORDER BY id DESC LIMIT 100',(kind,before)).fetchall()
            return h.reply(200,{'records':[dict(r) for r in rows],'next_before':rows[-1]['id'] if len(rows)==100 else None}) or True
        if route=='/api/workspace/history':
            if role!='admin':return h.reply(403,{'error':'Admin required'}) or True
            return h.reply(200,{'history':[dict(r) for r in db.execute('SELECT * FROM workspace_history ORDER BY id DESC LIMIT 100')]}) or True
        if route=='/api/workspace/products':
            if role not in ('admin','seo_specialist','seo_marketing'):return h.reply(403,{'error':'SEO access required'}) or True
            return h.reply(200,{'products':[dict(r) for r in db.execute("SELECT p.id,p.name,p.status,COALESCE(s.title,'') seo_title,COALESCE(s.description,'') seo_description FROM products p LEFT JOIN product_seo s ON s.product_id=p.id ORDER BY p.id DESC LIMIT 100")]}) or True
        if route=='/api/workspace/roles' and role=='admin':
            return h.reply(200,{'members':[dict(r) for r in db.execute('SELECT m.user_id,u.fullname,m.role FROM workspace_members m JOIN users u ON u.id=m.user_id')]}) or True
        return h.reply(404,{'error':'Workspace route not found'}) or True

def handle_post(h,route,data,connect):
    if not route.startswith('/api/workspace/'):return False
    with connect() as db:
        user,role=identity(h,db)
        if not user:return True
        try:
            if route=='/api/workspace/roles':
                if role!='admin':return h.reply(403,{'error':'Admin required'}) or True
                uid=data.get('user_id');new=data.get('role')
                if type(uid)!=int or new not in ('seo_specialist','marketing_manager','remove'):raise ValueError('Invalid role or user')
                if not db.execute('SELECT 1 FROM users WHERE id=?',(uid,)).fetchone():raise ValueError('User not found')
                if db.execute("SELECT 1 FROM users WHERE id=? AND role='employee'",(uid,)).fetchone():return h.reply(409,{'error':'Manage employee workspace permissions in Team & employees'}) or True
                if new=='remove':db.execute('DELETE FROM workspace_members WHERE user_id=?',(uid,))
                else:db.execute('INSERT INTO workspace_members VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET role=excluded.role',(uid,new))
                audit(db,user,'workspace_role_'+new,uid)
            elif route=='/api/workspace/product-seo':
                if role not in ('admin','seo_specialist','seo_marketing'):return h.reply(403,{'error':'SEO access required'}) or True
                pid=data.get('product_id')
                if type(pid)!=int or not db.execute('SELECT 1 FROM products WHERE id=?',(pid,)).fetchone():raise ValueError('Product not found')
                title=text(data,'title',70,True);desc=text(data,'description',170,True)
                db.execute('BEGIN IMMEDIATE')
                old=db.execute('SELECT title,description FROM product_seo WHERE product_id=?',(pid,)).fetchone()
                db.execute('INSERT INTO product_seo_history(product_id,title,description,actor_id,created_at) VALUES(?,?,?,?,?)',(pid,old['title'] if old else '',old['description'] if old else '',user['id'],now()))
                db.execute('INSERT INTO product_seo VALUES(?,?,?,?) ON CONFLICT(product_id) DO UPDATE SET title=excluded.title,description=excluded.description,updated_at=excluded.updated_at',(pid,title,desc,now()))
                audit(db,user,'product_seo_update',pid)
            elif route=='/api/workspace/save':
                kind=text(data,'kind',30,True)
                if kind not in KINDS or not permitted(role,kind):return h.reply(403,{'error':'Record edit denied'}) or True
                title=text(data,'title',160,True);details=text(data,'details',4000);url=checked_url(text(data,'url',1500));status=text(data,'status',20,True)
                if status not in ('planned','active','done','paused','archived'):raise ValueError('Invalid status')
                rid=data.get('id');db.execute('BEGIN IMMEDIATE')
                if rid is not None:
                    if type(rid)!=int:raise ValueError('Invalid record ID')
                    old=db.execute('SELECT * FROM workspace_records WHERE id=? AND kind=?',(rid,kind)).fetchone()
                    if not old:raise ValueError('Record not found')
                    if type(data.get('revision'))!=int or old['revision']!=data['revision']:return h.reply(409,{'error':'Record changed. Refresh before editing.'}) or True
                    db.execute('INSERT INTO workspace_history(record_id,snapshot,actor_id,created_at) VALUES(?,?,?,?)',(rid,json.dumps(dict(old)),user['id'],now()))
                    db.execute('UPDATE workspace_records SET title=?,details=?,status=?,url=?,revision=revision+1,updated_at=? WHERE id=?',(title,details,status,url,now(),rid))
                else:
                    rid=db.execute('INSERT INTO workspace_records(kind,title,details,status,url,owner_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)',(kind,title,details,status,url,user['id'],now(),now())).lastrowid
                audit(db,user,'workspace_save',rid)
            elif route=='/api/workspace/rollback':
                if role!='admin':return h.reply(403,{'error':'Admin required'}) or True
                hid=data.get('history_id')
                if type(hid)!=int:raise ValueError('Invalid history ID')
                db.execute('BEGIN IMMEDIATE')
                history=db.execute('SELECT * FROM workspace_history WHERE id=?',(hid,)).fetchone()
                if not history:raise ValueError('History not found')
                old=json.loads(history['snapshot']);current=db.execute('SELECT * FROM workspace_records WHERE id=?',(history['record_id'],)).fetchone()
                db.execute('INSERT INTO workspace_history(record_id,snapshot,actor_id,created_at) VALUES(?,?,?,?)',(current['id'],json.dumps(dict(current)),user['id'],now()))
                db.execute('UPDATE workspace_records SET title=?,details=?,status=?,url=?,revision=revision+1,updated_at=? WHERE id=?',(old['title'],old['details'],old['status'],old['url'],now(),current['id']))
                audit(db,user,'workspace_rollback',current['id'])
            else:return h.reply(404,{'error':'Workspace route not found'}) or True
            db.commit()
            return h.reply(200,{'message':'Saved'}) or True
        except (ValueError,TypeError) as e:
            db.rollback();return h.reply(400,{'error':str(e)}) or True

def apply_product_metadata(h,page,connect):
    if urlsplit(h.path).path!='/product.html':return page
    try:pid=int(parse_qs(urlsplit(h.path).query).get('id',['0'])[0])
    except ValueError:return page
    with connect() as db:row=db.execute('SELECT title,description FROM product_seo WHERE product_id=?',(pid,)).fetchone()
    if not row:return page
    page=re.sub(r'<title>.*?</title>',lambda m:'<title>'+escape(row['title'])+'</title>',page,count=1,flags=re.S|re.I)
    page=re.sub(r'(<meta (?:name="description"|name="twitter:description"|property="og:description") content=")[^"]*(")',lambda m:m[1]+escape(row['description'],quote=True)+m[2],page)
    page=re.sub(r'(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*(")',lambda m:m[1]+escape(row['title'],quote=True)+m[2],page)
    return page
