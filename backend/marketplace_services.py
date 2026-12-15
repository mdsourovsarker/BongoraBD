"""Additive marketplace services. Money is integer BDT paisa; transfers are manual.

No startup backfill changes existing orders. Commission is snapshotted for new
orders. Legacy items receive an explicit zero-commission snapshot on collection.
"""
import re
import sqlite3
from datetime import datetime, timezone
from urllib.parse import urlsplit, parse_qs

def now():
    return datetime.now(timezone.utc).isoformat()

def init_schema(db):
    db.executescript('''
    CREATE TABLE IF NOT EXISTS customer_reviews (
      id INTEGER PRIMARY KEY, author_id INTEGER NOT NULL REFERENCES users(id),
      target_type TEXT NOT NULL CHECK(target_type IN ('product','seller')),
      target_id INTEGER NOT NULL, rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
      body TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
      deleted_at TEXT, UNIQUE(author_id,target_type,target_id));
    CREATE INDEX IF NOT EXISTS idx_reviews_target ON customer_reviews(target_type,target_id,deleted_at);
    CREATE TABLE IF NOT EXISTS support_tickets (
      id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id),
      kind TEXT NOT NULL CHECK(kind IN ('support','refund','dispute')),
      item_id INTEGER REFERENCES order_items(id), subject TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
      refund_reference TEXT NOT NULL DEFAULT '');
    CREATE UNIQUE INDEX IF NOT EXISTS idx_ticket_active_item ON support_tickets(owner_id,item_id,kind)
      WHERE kind IN ('refund','dispute') AND status NOT IN ('rejected','resolved');
    CREATE TABLE IF NOT EXISTS ticket_messages (
      id INTEGER PRIMARY KEY, ticket_id INTEGER NOT NULL REFERENCES support_tickets(id),
      author_id INTEGER NOT NULL REFERENCES users(id), body TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sale_snapshots (
      item_id INTEGER PRIMARY KEY REFERENCES order_items(id), store_id INTEGER NOT NULL REFERENCES stores(id),
      gross_paisa INTEGER NOT NULL, commission_bps INTEGER NOT NULL, commission_paisa INTEGER NOT NULL,
      net_paisa INTEGER NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS financial_entries (
      id INTEGER PRIMARY KEY, store_id INTEGER NOT NULL REFERENCES stores(id),
      item_id INTEGER NOT NULL REFERENCES order_items(id), kind TEXT NOT NULL CHECK(kind IN ('collection','refund')),
      gross_paisa INTEGER NOT NULL, commission_paisa INTEGER NOT NULL, net_paisa INTEGER NOT NULL,
      reference TEXT NOT NULL, actor_id INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL,
      UNIQUE(item_id,kind));
    CREATE TABLE IF NOT EXISTS seller_payouts (
      id INTEGER PRIMARY KEY, store_id INTEGER NOT NULL REFERENCES stores(id),
      amount_paisa INTEGER NOT NULL CHECK(amount_paisa>0), status TEXT NOT NULL DEFAULT 'requested',
      reference TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TRIGGER IF NOT EXISTS ledger_no_update BEFORE UPDATE ON financial_entries
      BEGIN SELECT RAISE(ABORT,'Financial entries are immutable'); END;
    CREATE TRIGGER IF NOT EXISTS ledger_no_delete BEFORE DELETE ON financial_entries
      BEGIN SELECT RAISE(ABORT,'Financial entries are immutable'); END;
    CREATE TRIGGER IF NOT EXISTS snapshot_no_update BEFORE UPDATE ON sale_snapshots
      BEGIN SELECT RAISE(ABORT,'Sale snapshots are immutable'); END;
    CREATE TRIGGER IF NOT EXISTS snapshot_no_delete BEFORE DELETE ON sale_snapshots
      BEGIN SELECT RAISE(ABORT,'Sale snapshots are immutable'); END;
    ''')

class Invalid(Exception):
    def __init__(self, message, status=400):
        self.status=status
        super().__init__(message)

def integer(data, key, minimum=1, maximum=10**12):
    value=data.get(key)
    if type(value) is not int or not minimum <= value <= maximum:
        raise Invalid('Invalid '+key)
    return value

def text(data,key,minimum=1,maximum=2000):
    value=data.get(key)
    if not isinstance(value,str) or not minimum<=len(value.strip())<=maximum:
        raise Invalid('Invalid '+key)
    return value.strip()

def user_required(handler,db,roles):
    user=handler.current_user(db)
    if not user: raise Invalid('Sign in required',401)
    if user['role'] not in roles: raise Invalid('Access denied',403)
    return user

def audit(db,user,event,target):
    db.execute('INSERT INTO audit_events(event,actor,target_id,created_at) VALUES(?,?,?,?)',
               (event,'user_'+str(user['id']),target,now()))

def record_sale(db,item_id,legacy=False):
    item=db.execute('SELECT store_id,line_total_paisa FROM order_items WHERE id=?',(item_id,)).fetchone()
    row=db.execute("SELECT setting_value FROM website_settings WHERE setting_key='commission_bps'").fetchone()
    bps=0 if legacy or not row else int(row[0])
    gross=item['line_total_paisa']; fee=gross*bps//10000
    db.execute('INSERT OR IGNORE INTO sale_snapshots VALUES(?,?,?,?,?,?,?)',
               (item_id,item['store_id'],gross,bps,fee,gross-fee,now()))

def balance(db,store_id):
    row=db.execute('SELECT COALESCE(SUM(gross_paisa),0) gross,COALESCE(SUM(commission_paisa),0) commission,COALESCE(SUM(net_paisa),0) net FROM financial_entries WHERE store_id=?',(store_id,)).fetchone()
    paid=db.execute("SELECT COALESCE(SUM(amount_paisa),0) FROM seller_payouts WHERE store_id=? AND status='paid'",(store_id,)).fetchone()[0]
    reserved=db.execute("SELECT COALESCE(SUM(amount_paisa),0) FROM seller_payouts WHERE store_id=? AND status IN ('requested','approved')",(store_id,)).fetchone()[0]
    import business
    credit=business.commission(db,store_id)['credit_paisa']
    return {'commission_credit_paisa':credit,'store_id':store_id,'gross_paisa':row['gross'],'commission_paisa':row['commission'],
            'net_paisa':row['net'],'paid_paisa':paid,'reserved_paisa':reserved,'available_paisa':row['net']+credit-paid-reserved}

def public_reviews(db,kind,target,user):
    if kind not in ('product','seller') or target<=0: raise Invalid('Invalid review target')
    table='products' if kind=='product' else 'stores'
    sql='SELECT id FROM '+table+' WHERE id=?'+(" AND status='approved'" if kind=='product' else '')
    if not db.execute(sql,(target,)).fetchone():raise Invalid('Target not found',404)
    rows=db.execute('SELECT r.id,r.author_id,u.fullname,r.rating,r.body,r.created_at FROM customer_reviews r JOIN users u ON u.id=r.author_id WHERE r.target_type=? AND r.target_id=? AND r.deleted_at IS NULL ORDER BY r.id DESC LIMIT 100',(kind,target)).fetchall()
    stats=db.execute('SELECT COUNT(*) count,COALESCE(AVG(rating),0) average FROM customer_reviews WHERE target_type=? AND target_id=? AND deleted_at IS NULL',(kind,target)).fetchone()
    return {'reviews':[{'id':r['id'],'fullname':r['fullname'],'rating':r['rating'],'body':r['body'],'created_at':r['created_at'],
                        'can_delete':bool(user and (user['role']=='admin' or user['id']==r['author_id']))} for r in rows],**dict(stats)}

def handle_get(h,route,connect):
    if route not in ('/api/reviews','/api/tickets','/api/finance'):return False
    try:
        with connect() as db:
            q=parse_qs(urlsplit(h.path).query)
            if route=='/api/reviews':
                try:target=int(q.get('id',['0'])[0])
                except ValueError:raise Invalid('Invalid target')
                result=public_reviews(db,q.get('type',['product'])[0],target,h.current_user(db))
            else:
                user=user_required(h,db,('customer','seller','admin') if route=='/api/tickets' else ('seller','admin'))
                if route=='/api/tickets':
                    rows=db.execute('SELECT t.*,u.fullname owner_name FROM support_tickets t JOIN users u ON u.id=t.owner_id '+('' if user['role']=='admin' else 'WHERE t.owner_id=? ')+'ORDER BY t.id DESC LIMIT 100',() if user['role']=='admin' else (user['id'],)).fetchall()
                    tickets=[]
                    for row in rows:
                        messages=[dict(m) for m in db.execute('SELECT m.id,m.body,m.created_at,u.fullname,u.role FROM ticket_messages m JOIN users u ON u.id=m.author_id WHERE ticket_id=? ORDER BY m.id DESC LIMIT 100',(row['id'],))]
                        tickets.append({**dict(row),'messages':list(reversed(messages))})
                    result={'tickets':tickets}
                else:
                    store=db.execute('SELECT id FROM stores WHERE user_id=?',(user['id'],)).fetchone()
                    ids=[r[0] for r in db.execute('SELECT id FROM stores ORDER BY id')] if user['role']=='admin' else ([store['id']] if store else [])
                    scoped='' if user['role']=='admin' else ' WHERE store_id=?'
                    args=() if user['role']=='admin' else (store['id'] if store else -1,)
                    payouts=[dict(r) for r in db.execute('SELECT * FROM seller_payouts'+scoped+' ORDER BY id DESC LIMIT 100',args)]
                    entries=[dict(r) for r in db.execute('SELECT * FROM financial_entries'+scoped+' ORDER BY id DESC LIMIT 200',args)]
                    pending=[dict(r) for r in db.execute("SELECT i.id,i.order_id,i.store_id,i.line_total_paisa FROM order_items i WHERE i.status='delivered' AND NOT EXISTS(SELECT 1 FROM financial_entries f WHERE f.item_id=i.id AND f.kind='collection')"+('' if user['role']=='admin' else ' AND i.store_id=?')+' ORDER BY i.id DESC LIMIT 100',args)]
                    rate=db.execute("SELECT setting_value FROM website_settings WHERE setting_key='commission_bps'").fetchone()
                    result={'balances':[balance(db,i) for i in ids],'payouts':payouts,'entries':entries,'uncollected':pending,'commission_bps':int(rate[0]) if rate else 0}
        h.reply(200,result)
    except Invalid as e:h.reply(e.status,{'error':str(e)})
    return True

def handle_post(h,route,data,connect):
    if route not in ('/api/reviews/save','/api/reviews/delete','/api/tickets/create','/api/tickets/reply','/api/tickets/status','/api/finance/rate','/api/finance/collect','/api/finance/payout-request','/api/finance/payout-status'):return False
    try:
        with connect() as db:
            user=user_required(h,db,('customer','seller','admin'))
            db.execute('BEGIN IMMEDIATE')
            if route=='/api/reviews/save':
                if user['role']!='customer':raise Invalid('Customer account required',403)
                target=integer(data,'target_id');kind=data.get('target_type');rating=integer(data,'rating',1,5);body=text(data,'body',5,2000)
                if kind not in ('product','seller'):raise Invalid('Invalid review type')
                field='i.product_id' if kind=='product' else 'i.store_id'
                if not db.execute("SELECT 1 FROM order_items i JOIN orders o ON o.id=i.order_id WHERE o.customer_id=? AND i.status='delivered' AND "+field+'=?',(user['id'],target)).fetchone():raise Invalid('A delivered purchase is required to review',403)
                old=db.execute('SELECT deleted_at FROM customer_reviews WHERE author_id=? AND target_type=? AND target_id=?',(user['id'],kind,target)).fetchone()
                if old and old['deleted_at']:raise Invalid('A removed review cannot be republished; contact support',409)
                db.execute('INSERT INTO customer_reviews(author_id,target_type,target_id,rating,body,created_at,updated_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(author_id,target_type,target_id) DO UPDATE SET rating=excluded.rating,body=excluded.body,updated_at=excluded.updated_at',(user['id'],kind,target,rating,body,now(),now()))
                audit(db,user,'review_saved',target)
            elif route=='/api/reviews/delete':
                rid=integer(data,'review_id');r=db.execute('SELECT * FROM customer_reviews WHERE id=?',(rid,)).fetchone()
                if not r:raise Invalid('Review not found',404)
                if user['role']!='admin' and user['id']!=r['author_id']:raise Invalid('Only the author or admin may remove a review',403)
                db.execute('UPDATE customer_reviews SET deleted_at=COALESCE(deleted_at,?) WHERE id=?',(now(),rid));audit(db,user,'review_removed',rid)
            elif route=='/api/tickets/create':
                if user['role']=='admin':raise Invalid('Use an existing ticket to reply',403)
                kind=data.get('kind');subject=text(data,'subject',5,140);body=text(data,'body',10,4000)
                if kind not in ('support','refund','dispute'):raise Invalid('Invalid ticket kind')
                item_id=data.get('item_id')
                if kind!='support':
                    if user['role']!='customer':raise Invalid('Customer account required',403)
                    item_id=integer(data,'item_id')
                    item=db.execute('SELECT i.* FROM order_items i JOIN orders o ON o.id=i.order_id WHERE i.id=? AND o.customer_id=?',(item_id,user['id'])).fetchone()
                    if not item:raise Invalid('Not your order item',403)
                    if kind=='refund' and item['status']!='delivered':raise Invalid('Refund requests require delivered items; cancel unshipped items from Orders',409)
                    if kind=='dispute' and item['status']=='cancelled':raise Invalid('Cancelled item cannot be disputed',409)
                    if db.execute("SELECT 1 FROM financial_entries WHERE item_id=? AND kind='refund'",(item_id,)).fetchone():raise Invalid('This item already has an approved refund',409)
                else:item_id=None
                tid=db.execute('INSERT INTO support_tickets(owner_id,kind,item_id,subject,created_at,updated_at) VALUES(?,?,?,?,?,?)',(user['id'],kind,item_id,subject,now(),now())).lastrowid
                db.execute('INSERT INTO ticket_messages(ticket_id,author_id,body,created_at) VALUES(?,?,?,?)',(tid,user['id'],body,now()));audit(db,user,'ticket_created',tid)
            elif route.startswith('/api/tickets/'):
                tid=integer(data,'ticket_id');ticket=db.execute('SELECT * FROM support_tickets WHERE id=?',(tid,)).fetchone()
                if not ticket:raise Invalid('Ticket not found',404)
                if user['role']!='admin' and user['id']!=ticket['owner_id']:raise Invalid('Not your ticket',403)
                if route.endswith('/reply'):
                    if ticket['status'] in ('resolved','rejected'):raise Invalid('Ticket is closed',409)
                    body=text(data,'body',1,4000);db.execute('INSERT INTO ticket_messages(ticket_id,author_id,body,created_at) VALUES(?,?,?,?)',(tid,user['id'],body,now()))
                    db.execute('UPDATE support_tickets SET updated_at=? WHERE id=?',(now(),tid))
                else:
                    if user['role']!='admin':raise Invalid('Admin required',403)
                    status=data.get('status');old=ticket['status'];kind=ticket['kind']
                    allowed={'open':('investigating','rejected','resolved') if kind!='refund' else ('investigating','rejected'),
                             'investigating':('approved','rejected') if kind=='refund' else ('resolved','rejected'),
                             'approved':('resolved',)}
                    if status not in allowed.get(old,()):raise Invalid('Invalid ticket transition',409)
                    reference=''
                    if kind=='refund' and status=='approved':
                        iid=ticket['item_id'];snap=db.execute('SELECT * FROM sale_snapshots WHERE item_id=?',(iid,)).fetchone()
                        collection=db.execute("SELECT 1 FROM financial_entries WHERE item_id=? AND kind='collection'",(iid,)).fetchone()
                        if not snap or not collection:raise Invalid('Confirm COD collection before approving a refund',409)
                        import financial_approvals
                        pending=financial_approvals.gate(db,user,'refund',tid,snap['gross_paisa'],{'path':'/api/tickets/status','data':{'ticket_id':tid,'status':status}})
                        if pending:h.reply(202,pending);return True
                        db.execute("INSERT INTO financial_entries(store_id,item_id,kind,gross_paisa,commission_paisa,net_paisa,reference,actor_id,created_at) VALUES(?,?,'refund',?,?,?,?,?,?)",(snap['store_id'],iid,-snap['gross_paisa'],-snap['commission_paisa'],-snap['net_paisa'],'ticket-'+str(tid),user['id'],now()))
                        # Refunds record money only. Returned inventory requires inspection.
                    if kind=='refund' and status=='resolved':reference=text(data,'reference',3,120)
                    db.execute('UPDATE support_tickets SET status=?,updated_at=?,refund_reference=? WHERE id=?',(status,now(),reference,tid));audit(db,user,'ticket_'+status,tid)
            elif route=='/api/finance/payout-request':
                if user['role']!='seller':raise Invalid('Seller required',403)
                amount=integer(data,'amount_paisa');store=db.execute('SELECT id FROM stores WHERE user_id=?',(user['id'],)).fetchone()
                if not store:raise Invalid('Store required',403)
                key=data.get('request_key','')
                if not isinstance(key,str) or key and not 12<=len(key)<=100:raise Invalid('Use a valid payout request key')
                if key:
                    previous=db.execute('SELECT * FROM payout_request_keys WHERE user_id=? AND request_key=?',(user['id'],key)).fetchone()
                    if previous:
                        if previous['amount_paisa']!=amount:raise Invalid('Payout request key was already used with a different amount',409)
                        h.reply(200,{'message':'Existing payout request returned; nothing reserved twice','payout_id':previous['payout_id'],'replayed':True});return True
                else:
                    previous=db.execute("SELECT id FROM seller_payouts WHERE store_id=? AND amount_paisa=? AND status IN ('requested','approved') ORDER BY id LIMIT 1",(store['id'],amount)).fetchone()
                    if previous:h.reply(200,{'message':'A matching payout is already pending','payout_id':previous[0],'replayed':True});return True
                if amount>balance(db,store['id'])['available_paisa']:raise Invalid('Insufficient available balance',409)
                if unsettled(db,store['id']):raise Invalid('Resolve open refund/dispute tickets before payout',409)
                pid=db.execute('INSERT INTO seller_payouts(store_id,amount_paisa,created_at,updated_at) VALUES(?,?,?,?)',(store['id'],amount,now(),now())).lastrowid;audit(db,user,'payout_requested',pid)
                if key:db.execute('INSERT INTO payout_request_keys VALUES(?,?,?,?)',(user['id'],key,pid,amount))
                h.reply(200,{'message':'Payout request recorded; no money transferred','payout_id':pid,'replayed':False});return True
            else:
                if user['role']!='admin':raise Invalid('Admin required',403)
                if route.endswith('/rate'):
                    rate=integer(data,'commission_bps',0,5000)
                    if rate!=500:raise Invalid('Official BongoraBD commission is fixed at 5%',403)
                    db.execute("INSERT INTO website_settings VALUES('commission_bps',?) ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value",(str(rate),));audit(db,user,'commission_rate_changed',rate)
                elif route.endswith('/collect'):
                    iid=integer(data,'item_id');reference=text(data,'reference',3,120)
                    item=db.execute("SELECT * FROM order_items WHERE id=? AND status='delivered'",(iid,)).fetchone()
                    if not item:raise Invalid('Delivered item required',409)
                    record_sale(db,iid,legacy=True);snap=db.execute('SELECT * FROM sale_snapshots WHERE item_id=?',(iid,)).fetchone()
                    db.execute("INSERT INTO financial_entries(store_id,item_id,kind,gross_paisa,commission_paisa,net_paisa,reference,actor_id,created_at) VALUES(?,?,'collection',?,?,?,?,?,?)",(snap['store_id'],iid,snap['gross_paisa'],snap['commission_paisa'],snap['net_paisa'],reference,user['id'],now()));audit(db,user,'cod_collected',iid)
                else:
                    pid=integer(data,'payout_id');p=db.execute('SELECT * FROM seller_payouts WHERE id=?',(pid,)).fetchone()
                    if not p:raise Invalid('Payout not found',404)
                    status=data.get('status')
                    if status not in {'requested':('approved','rejected'),'approved':('paid','rejected')}.get(p['status'],()):raise Invalid('Invalid payout transition',409)
                    reference=text(data,'reference',3,120) if status=='paid' else ''
                    if status in ('approved','paid'):
                        if balance(db,p['store_id'])['available_paisa']<0 or unsettled(db,p['store_id']):raise Invalid('Balance changed or dispute pending; review payout',409)
                    if status in ('approved','paid'):
                        import financial_approvals
                        pending=financial_approvals.gate(db,user,'payout',pid,p['amount_paisa'],{'path':'/api/finance/payout-status','data':{'payout_id':pid,'status':status,'reference':reference}})
                        if pending:h.reply(202,pending);return True
                    db.execute('UPDATE seller_payouts SET status=?,reference=?,updated_at=? WHERE id=?',(status,reference,now(),pid));audit(db,user,'payout_'+status,pid)
        h.reply(200,{'message':'Saved successfully'})
    except Invalid as e:h.reply(e.status,{'error':str(e)})
    except sqlite3.IntegrityError:h.reply(409,{'error':'Duplicate request or conflicting data; refresh and try again'})
    except sqlite3.OperationalError:h.reply(503,{'error':'The service is busy; try again shortly'})
    return True

def unsettled(db,store_id):
    return db.execute("SELECT 1 FROM support_tickets t JOIN order_items i ON i.id=t.item_id WHERE i.store_id=? AND t.kind IN ('refund','dispute') AND t.status NOT IN ('rejected','resolved') LIMIT 1",(store_id,)).fetchone() is not None
