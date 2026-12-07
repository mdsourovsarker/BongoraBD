"""New experience workflows; synthetic fixture, never the owner's accounts."""
from test_marketplace import MarketplaceTests,app
import base64
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

class ExperienceTests(MarketplaceTests):
    def test_address_ownership_default_and_legacy_orders(self):
        _,iid,_=self.order()
        data={'label':'Home','recipient':'Buyer','phone':'01700000000','address':'Test address, Dhaka 123','zone':'dhaka','is_default':True}
        self.request('/api/experience/address',data)
        d=self.request('/api/experience/profile');a=d['addresses'][0]
        self.assertTrue(a['is_default']);self.assertEqual(d['profile']['delivery_address'],data['address'])
        self.request('/api/experience/address-delete',{'id':a['id']},user=4,status=404)
        self.request('/api/experience/address',data,user=2,status=403)
        self.request('/api/experience/address',{**data,'label':'Work','address':'Another address, outside Dhaka','zone':'outside','is_default':True})
        d=self.request('/api/experience/profile');self.assertEqual(sum(x['is_default'] for x in d['addresses']),1)
        self.assertEqual(d['profile']['delivery_zone'],'outside')
        self.request('/api/experience/address-delete',{'id':d['addresses'][0]['id']})
        self.assertEqual(self.request('/api/experience/profile')['profile']['delivery_zone'],'dhaka')
        with app.connect() as db:self.assertEqual(db.execute('SELECT delivery_address FROM orders').fetchone()[0],'Test street, Dhaka')
    def test_private_media_and_profile_scope(self):
        self.request('/api/experience/profile',user=None,status=401)
        self.request('/api/experience/profile',user=2,status=403)
        file=Path(__file__).resolve().parents[1]/'frontend/assets/categories/fashion.webp'
        self.request('/api/experience/media',{'kind':'avatar','image_base64':base64.b64encode(file.read_bytes()).decode()})
        p=self.request('/api/experience/profile')['profile'];self.assertTrue(p['avatar'].endswith('.webp'))
        self.assertEqual(self.request('/api/experience/profile',user=4)['profile']['avatar'],'')
        self.request('/api/experience/media',{'kind':'sql','image_base64':''},status=400)
        self.request('/api/experience/media',{'kind':'cover','image_base64':'bad'},status=400)
    def test_read_unread_is_per_user_and_authorized(self):
        self.request('/api/tickets/create',{'kind':'support','subject':'Test support','body':'A customer support message'})
        inbox=self.request('/api/experience/inbox',user=3)['conversations'];t=inbox[0]
        self.assertEqual(t['unread'],1)
        self.assertEqual(self.request('/api/experience/unread')['unread'],0)
        self.request('/api/experience/messages?kind=ticket&id='+str(t['id']),user=4,status=403)
        self.request('/api/experience/read',{'kind':'ticket','id':t['id'],'last_id':99999},user=3,status=400)
        messages=self.request('/api/experience/messages?kind=ticket&id='+str(t['id']),user=3)['messages']
        self.request('/api/experience/read',{'kind':'ticket','id':t['id'],'last_id':messages[-1]['id']},user=3)
        self.assertEqual(self.request('/api/experience/unread',user=3)['unread'],0)
        self.request('/api/tickets/reply',{'ticket_id':t['id'],'body':'Support reply'},user=3)
        self.assertEqual(self.request('/api/experience/unread')['unread'],1)
        self.request('/api/experience/read',{'kind':'ticket','id':t['id'],'last_id':0},user=3)
        self.assertEqual(self.request('/api/experience/unread',user=3)['unread'],0)
    def test_existing_chat_unread_and_duplicate_start(self):
        first=self.request('/api/chat/start',{'kind':'support'})
        second=self.request('/api/chat/start',{'kind':'support'});self.assertEqual(first,second)
        with app.connect() as db:self.assertEqual(db.execute("SELECT count(*) FROM conversations WHERE kind='support'").fetchone()[0],1)
        self.request('/api/chat/send',{'conversation_id':first['conversation_id'],'body':'Hello support'},status=201)
        self.assertEqual(self.request('/api/experience/unread',user=3)['unread'],1)
        self.request('/api/experience/messages?kind=chat&id='+str(first['conversation_id']),user=2,status=403)
    def test_ai_handoff_routes_private_product_and_general_conversations(self):
        self.request('/api/chat/handoff',{'product_id':1,'summary':'Customer: Is this shirt available?','chat_session_id':'13de64d6-788b-4118-a39c-7f703503f145','handoff_key':'c237b8f5-5a1b-4774-ae8a-9c2fdfb398df'},user=None,status=401)
        seller_handoff=self.request('/api/chat/handoff',{'product_id':1,'summary':'Customer: Is this shirt available? Contact 01712345678 or buyer@example.test','chat_session_id':'13de64d6-788b-4118-a39c-7f703503f145','handoff_key':'c237b8f5-5a1b-4774-ae8a-9c2fdfb398df'})
        self.assertEqual(seller_handoff['recipient'],'seller')
        self.assertEqual(seller_handoff['kind'],'chat')
        seller_messages=self.request('/api/experience/messages?kind=chat&id='+str(seller_handoff['conversation_id']),user=2)['messages']
        self.assertIn('AI chat handoff',seller_messages[0]['body'])
        self.assertIn('Test shirt',seller_messages[0]['body'])
        self.assertIn('Is this shirt available?',seller_messages[0]['body'])
        self.assertNotIn('01712345678',seller_messages[0]['body'])
        self.assertNotIn('buyer@example.test',seller_messages[0]['body'])
        self.request('/api/experience/messages?kind=chat&id='+str(seller_handoff['conversation_id']),user=5,status=403)
        self.request('/api/experience/messages?kind=chat&id='+str(seller_handoff['conversation_id']),user=4,status=403)
        self.assertNotIn(seller_handoff['conversation_id'],[c['id'] for c in self.request('/api/experience/inbox',user=3)['conversations']])
        self.request('/api/chat/send',{'conversation_id':seller_handoff['conversation_id'],'body':'Customer follow-up'},status=201)
        self.assertTrue(any(m['body']=='Customer follow-up' for m in self.request('/api/experience/messages?kind=chat&id='+str(seller_handoff['conversation_id']),user=2)['messages']))
        _,order_item,_=self.order('handoff-order-request-0001')
        order_handoff=self.request('/api/chat/handoff',{'order_item_id':order_item,'summary':'Customer: Please check this order.','chat_session_id':'ef4d4d2b-6e63-47cb-b38c-43eb5fcb868c','handoff_key':'e1479cb4-6dd1-4ad0-8275-46ce3ec25073'})
        self.assertEqual(order_handoff['recipient'],'seller')
        self.assertEqual(order_handoff['conversation_id'],seller_handoff['conversation_id'])
        self.assertIn('Order item #'+str(order_item),self.request('/api/experience/messages?kind=chat&id='+str(order_handoff['conversation_id']),user=2)['messages'][-1]['body'])
        self.request('/api/chat/handoff',{'order_item_id':order_item,'summary':'Not this order','chat_session_id':'ef4d4d2b-6e63-47cb-b38c-43eb5fcb868c','handoff_key':'353da59e-6da2-430a-b257-717c7c92b818'},user=4,status=404)
        self.request('/api/chat/handoff',{'product_id':1,'order_item_id':order_item,'summary':'Ambiguous','chat_session_id':'ef4d4d2b-6e63-47cb-b38c-43eb5fcb868c','handoff_key':'1e402fe5-d2fb-4c3a-8230-41bd63e71a52'},status=400)
        admin_handoff=self.request('/api/chat/handoff',{'summary':'Customer: General account question.','chat_session_id':'f416e6bb-589e-4472-bbb8-3d3de6201e82','handoff_key':'6b68e2a2-16f3-4668-88ec-fb20fbf43fca'})
        self.assertEqual(admin_handoff['recipient'],'admin')
        self.assertEqual(admin_handoff['kind'],'chat')
        self.assertTrue(any(c['id']==admin_handoff['conversation_id'] and c['kind']=='support' for c in self.request('/api/experience/inbox',user=3)['conversations']))
        self.request('/api/experience/messages?kind=chat&id='+str(admin_handoff['conversation_id']),user=2,status=403)
        self.request('/api/chat/handoff',{'product_id':999,'summary':'Invalid product','chat_session_id':'79946dc9-8c37-46bf-a9e1-17eab1bf9c77','handoff_key':'84688b5d-bd01-4b13-b301-6928fe10127c'},status=404)
        self.request('/api/chat/handoff',{'product_id':True,'summary':'Invalid product','chat_session_id':'779b0642-3737-458e-88b6-00891b17d7f0','handoff_key':'124f9774-50fc-466c-9126-9cabbd322e46'},status=400)
    def test_chatbot_inquiry_identity_scope_and_idempotent_handoff(self):
        payload={
            'product_id':1,
            'summary':'Customer: Is this shirt available?',
            'chat_session_id':'6fcb1a03-f6c8-47cf-a607-4d3ddc948a21',
            'handoff_key':'cfd471a2-1009-4827-8fa4-d53ad9e77f97',
            'customer_id':4,
        }
        first=self.request('/api/chat/handoff',payload)
        retry=self.request('/api/chat/handoff',payload)
        self.assertEqual(first['inquiry_id'],retry['inquiry_id'])
        self.assertEqual(first['last_message_id'],retry['last_message_id'])
        with app.connect() as db:
            self.assertEqual(db.execute('SELECT count(*) FROM chatbot_inquiries').fetchone()[0],1)
            self.assertEqual(db.execute('SELECT count(*) FROM chat_messages WHERE conversation_id=?',(first['conversation_id'],)).fetchone()[0],1)
            self.assertEqual(db.execute('SELECT customer_id FROM chatbot_inquiries WHERE id=?',(first['inquiry_id'],)).fetchone()[0],1)
            self.assertEqual(db.execute('SELECT chatbot_session_id FROM chatbot_inquiries WHERE id=?',(first['inquiry_id'],)).fetchone()[0],payload['chat_session_id'])

        owner=self.request('/api/experience/inquiries?status=new',user=3)
        self.assertEqual(owner['total'],1)
        self.assertEqual(self.request('/api/experience/inquiries?store=1',user=3)['total'],1)
        self.assertEqual(self.request('/api/experience/inquiries?store=2',user=3)['total'],0)
        inquiry=owner['inquiries'][0]
        self.assertEqual(inquiry['id'],first['inquiry_id'])
        self.assertEqual(inquiry['product_id'],1)
        self.assertEqual(inquiry['store_id'],1)
        self.assertEqual(inquiry['status'],'new')
        detail=self.request('/api/experience/inquiries?id='+str(inquiry['id']),user=3)
        self.assertEqual(detail['inquiry']['product_name'],'Test shirt')
        self.assertEqual(detail['inquiry']['store_name'],'Test store')
        self.assertEqual(detail['inquiry']['handoff_summary'],'Customer: Is this shirt available?')
        self.assertNotIn('chatbot_session_id',detail['inquiry'])

        seller=self.request('/api/experience/inquiries',user=2)
        self.assertEqual([row['id'] for row in seller['inquiries']],[inquiry['id']])
        self.assertEqual(self.request('/api/experience/inquiries',user=5)['total'],0)
        self.request('/api/experience/inquiries',user=None,status=401)
        self.request('/api/experience/inquiries?id='+str(inquiry['id']),user=5,status=404)
        self.request('/api/experience/inquiry-status',{'inquiry_id':inquiry['id'],'status':'resolved'},user=5,status=404)
        self.request('/api/experience/inquiries',user=4,status=403)
        self.request('/api/experience/inquiry-status',{'inquiry_id':inquiry['id'],'status':'unknown'},user=3,status=400)

        changed=self.request('/api/experience/inquiry-status',{'inquiry_id':inquiry['id'],'status':'in_progress'},user=2)
        self.assertEqual(changed['status'],'in_progress')
        self.assertEqual(self.request('/api/experience/inquiries?status=new',user=3)['total'],0)
        active=self.request('/api/experience/inquiries?status=in_progress',user=3)
        self.assertEqual(active['total'],1)
        self.assertEqual(active['inquiries'][0]['id'],inquiry['id'])
        updated_at=self.request('/api/experience/inquiries?id='+str(inquiry['id']),user=3)['inquiry']['updated_at']
        self.request('/api/chat/send',{'conversation_id':first['conversation_id'],'body':'Customer follow-up'},user=1,status=201)
        refreshed=self.request('/api/experience/inquiries?id='+str(inquiry['id']),user=3)['inquiry']
        self.assertGreater(refreshed['updated_at'],updated_at)
        self.assertEqual(refreshed['status'],'in_progress')
        self.request('/api/chat/handoff',{**payload,'summary':'A different request'},status=409)

    def test_general_chatbot_inquiry_is_reported_to_admin_only(self):
        result=self.request('/api/chat/handoff',{
            'summary':'Customer: Please help with my account.',
            'chat_session_id':'98a8b9b8-d8ab-4840-9207-3069c1796a29',
            'handoff_key':'f94710ad-ec29-4df5-b0a2-37d2d3e2d087',
        })
        self.assertGreater(result['inquiry_id'],0)
        admin=self.request('/api/experience/inquiries?id='+str(result['inquiry_id']),user=3)
        self.assertEqual(admin['inquiry']['recipient'],'admin')
        self.assertIsNone(admin['inquiry']['product_id'])
        self.assertEqual(self.request('/api/experience/inquiries',user=2)['total'],0)

    def test_chatbot_handoff_rejects_malformed_reporting_identifiers(self):
        self.request('/api/chat/handoff',{'summary':'Customer: Help'},status=400)
        for field,value in [
            ('chat_session_id','not-a-uuid'),
            ('handoff_key','not-a-uuid'),
        ]:
            payload={
                'summary':'Customer: Help',
                'chat_session_id':'33a5c763-221f-4b6a-84ae-a04db53929b4',
                'handoff_key':'6e93bb32-130d-4c0a-b8a0-c5e00d9df122',
                field:value,
            }
            self.request('/api/chat/handoff',payload,status=400)
    def test_filtered_order_access_and_financial_scope(self):
        order,iid,_=self.order();self.deliver(iid)
        d=self.request('/api/experience/orders?status=delivered&q='+str(order['order_id']),user=2)
        self.assertEqual(d['total'],1);self.assertEqual(d['orders'][0]['item_id'],iid)
        self.assertEqual(self.request('/api/experience/orders',user=5)['total'],0)
        self.request('/api/experience/orders',user=1,status=403)
        self.request('/api/experience/orders?from=bad',user=3,status=400)
        self.request('/api/experience/orders?status=invalid',user=3,status=400)
        self.request('/api/finance/collect',{'item_id':iid,'reference':'COD receipt test'},user=3)
        d=self.request('/api/experience/finance',user=2);self.assertEqual(d['summary']['collected_paisa'],20000)
        self.assertEqual(self.request('/api/experience/finance?store=1',user=5)['summary']['collected_paisa'],0)
        self.request('/api/tickets/create',{'kind':'refund','subject':'Refund request','body':'Please refund the test purchase','item_id':iid})
        tid=self.request('/api/tickets',user=3)['tickets'][0]['id']
        for state in ['investigating','approved']:self.request('/api/tickets/status',{'ticket_id':tid,'status':state},user=3)
        d=self.request('/api/experience/finance',user=3)
        self.assertEqual(d['summary']['refunded_paisa'],20000);self.assertEqual(d['summary']['seller_net_paisa'],0)
        self.assertEqual(self.request('/api/workspace/overview',user=3)['collected_less_refunds_paisa'],0)
    def test_category_assets_footer_and_fonts(self):
        page=self.request('/',user=None,raw=True);self.assertIn('category-card',page);self.assertIn('/assets/categories/electronics.webp',page)
        self.assertIn('site-footer',page);self.assertIn('data-current-language',page);self.assertIn('/i18n.js',page)
        for path in ['/info.html?topic=privacy','/finance.html','/experience.css','/support-inbox.js','/i18n.js','/fonts/noto-sans-arabic-arabic-400-normal.woff2']:
            # Binary font validation uses raw request, not UTF-8 decode.
            if path.endswith('.woff2'):
                import urllib.request
                with urllib.request.urlopen(self.base+path) as response:self.assertEqual(response.headers['Content-Type'],'font/woff2')
            else:self.request(path,user=None,raw=True)

    def test_dashboard_destinations_and_moderation(self):
        from html.parser import HTMLParser
        from urllib.parse import urlsplit
        class Links(HTMLParser):
            def __init__(self):super().__init__();self.links=[]
            def handle_starttag(self,tag,attrs):
                a=dict(attrs)
                if tag=='a' and 'nav-item' in a.get('class','') and a.get('href','').startswith('/'):
                    self.links.append(a['href'])
        for filename,uid in [('admin.html',3),('seller.html',2)]:
            parser=Links();parser.feed((Path(__file__).resolve().parents[1]/'frontend'/filename).read_text())
            for path in parser.links:self.request(path,user=uid,raw=True)
        self.request('/moderation.html',user=3,raw=True)
        self.request('/moderation.js',user=3,raw=True)

if __name__=='__main__':
    import unittest
    result=unittest.TextTestRunner(verbosity=2).run(unittest.defaultTestLoader.loadTestsFromTestCase(ExperienceTests));raise SystemExit(not result.wasSuccessful())
