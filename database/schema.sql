-- BongoraBD 0.22.0 reference schema only. Runtime server.init_db is the additive migration authority.
PRAGMA foreign_keys=ON;
CREATE TABLE account_control_migrations(version TEXT PRIMARY KEY);
CREATE TABLE account_security_migrations(version TEXT PRIMARY KEY);
CREATE TABLE account_state_history(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL,previous_active INTEGER NOT NULL,new_active INTEGER NOT NULL,reason TEXT NOT NULL,actor_id INTEGER NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE account_states(user_id INTEGER PRIMARY KEY REFERENCES users(id),active INTEGER NOT NULL,reason TEXT NOT NULL,revision INTEGER NOT NULL,updated_at TEXT NOT NULL);
CREATE TABLE address_book(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),label TEXT NOT NULL,recipient TEXT NOT NULL,phone TEXT NOT NULL,address TEXT NOT NULL,zone TEXT NOT NULL,is_default INTEGER NOT NULL DEFAULT 0);
CREATE TABLE admin_mfa(user_id INTEGER PRIMARY KEY REFERENCES users(id),secret TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 0,last_step INTEGER NOT NULL DEFAULT -1,created_at TEXT NOT NULL);
CREATE TABLE admin_recovery(user_id INTEGER NOT NULL REFERENCES users(id),code_hash TEXT NOT NULL,PRIMARY KEY(user_id,code_hash));
CREATE TABLE analytics_consent(user_id INTEGER PRIMARY KEY REFERENCES users(id),enabled INTEGER NOT NULL DEFAULT 0,source TEXT NOT NULL DEFAULT '',medium TEXT NOT NULL DEFAULT '',campaign TEXT NOT NULL DEFAULT '',campaign_until INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL);
CREATE TABLE analytics_consent_history(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL,enabled INTEGER NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE article_history(id INTEGER PRIMARY KEY,record_id INTEGER NOT NULL,snapshot TEXT NOT NULL,actor_id INTEGER NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE article_slugs(record_id INTEGER NOT NULL,slug TEXT NOT NULL,PRIMARY KEY(record_id,slug));
CREATE TABLE audit_events (
            id INTEGER PRIMARY KEY, event TEXT NOT NULL, actor TEXT NOT NULL,
            target_id INTEGER NOT NULL, created_at TEXT NOT NULL
        );
CREATE TABLE business_migrations(version TEXT PRIMARY KEY);
CREATE TABLE category_seo(category_id INTEGER PRIMARY KEY REFERENCES marketplace_categories(id),title TEXT NOT NULL,description TEXT NOT NULL,revision INTEGER NOT NULL,updated_at TEXT NOT NULL);
CREATE TABLE category_seo_history(id INTEGER PRIMARY KEY,category_id INTEGER NOT NULL,snapshot TEXT NOT NULL,actor_id INTEGER NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE chat_messages (
            id INTEGER PRIMARY KEY, conversation_id INTEGER NOT NULL REFERENCES conversations(id),
            sender_id INTEGER NOT NULL REFERENCES users(id), body TEXT NOT NULL,
            created_at TEXT NOT NULL);
CREATE TABLE commission_receipts(id INTEGER PRIMARY KEY,store_id INTEGER NOT NULL REFERENCES stores(id),amount_paisa INTEGER NOT NULL CHECK(amount_paisa>0),payment_date TEXT NOT NULL,method TEXT NOT NULL,reference TEXT NOT NULL,request_key TEXT NOT NULL,payload_hash TEXT NOT NULL,actor_id INTEGER NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,UNIQUE(store_id,request_key));
CREATE TABLE commission_reversals(receipt_id INTEGER PRIMARY KEY REFERENCES commission_receipts(id),reason TEXT NOT NULL,actor_id INTEGER NOT NULL REFERENCES users(id),created_at TEXT NOT NULL);
CREATE TABLE consent_history(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),product_alerts INTEGER NOT NULL,marketing_opt_in INTEGER NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE conversations (
            id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES users(id),
            store_id INTEGER REFERENCES stores(id), kind TEXT NOT NULL CHECK(kind IN ('seller','support')),
            created_at TEXT NOT NULL, UNIQUE(customer_id,store_id,kind));
CREATE TABLE customer_interests (
            user_id INTEGER NOT NULL REFERENCES users(id), category TEXT NOT NULL,
            score INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL,
            PRIMARY KEY(user_id,category));
CREATE TABLE customer_preferences (
            user_id INTEGER PRIMARY KEY REFERENCES users(id), enabled INTEGER NOT NULL DEFAULT 0);
CREATE TABLE customer_profiles (
            user_id INTEGER PRIMARY KEY REFERENCES users(id), phone TEXT NOT NULL DEFAULT '',
            delivery_address TEXT NOT NULL DEFAULT '', delivery_zone TEXT NOT NULL DEFAULT 'outside',
            updated_at TEXT NOT NULL);
CREATE TABLE customer_reviews (
      id INTEGER PRIMARY KEY, author_id INTEGER NOT NULL REFERENCES users(id),
      target_type TEXT NOT NULL CHECK(target_type IN ('product','seller')),
      target_id INTEGER NOT NULL, rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
      body TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
      deleted_at TEXT, UNIQUE(author_id,target_type,target_id));
CREATE TABLE customer_searches (
            id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
            term TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE discovery_alts(image_id INTEGER PRIMARY KEY REFERENCES product_images(id) ON DELETE CASCADE,alt TEXT NOT NULL);
CREATE TABLE discovery_config(id INTEGER PRIMARY KEY CHECK(id=1),title TEXT NOT NULL,description TEXT NOT NULL);
CREATE TABLE discovery_migrations(version TEXT PRIMARY KEY);
CREATE TABLE discovery_products(product_id INTEGER PRIMARY KEY REFERENCES products(id),brand TEXT NOT NULL DEFAULT '',slug TEXT NOT NULL);
CREATE TABLE discovery_slugs(product_id INTEGER NOT NULL REFERENCES products(id),slug TEXT NOT NULL,PRIMARY KEY(product_id,slug));
CREATE TABLE editorial_link_history(id INTEGER PRIMARY KEY,link_id INTEGER NOT NULL,actor_id INTEGER NOT NULL,old_status TEXT,new_status TEXT NOT NULL,reason TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE editorial_links(id INTEGER PRIMARY KEY,article_id INTEGER NOT NULL REFERENCES public_articles(record_id),product_id INTEGER NOT NULL REFERENCES products(id),label TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',revision INTEGER NOT NULL DEFAULT 0,created_by INTEGER NOT NULL REFERENCES users(id),reviewed_by INTEGER REFERENCES users(id),reason TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
CREATE TABLE email_campaign_history(id INTEGER PRIMARY KEY,campaign_id INTEGER NOT NULL,snapshot TEXT NOT NULL,actor_id INTEGER NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE email_campaigns(id INTEGER PRIMARY KEY,title TEXT NOT NULL,subject TEXT NOT NULL,body TEXT NOT NULL,segment TEXT NOT NULL,scheduled_at TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'draft',revision INTEGER NOT NULL DEFAULT 0,created_by INTEGER NOT NULL REFERENCES users(id),approved_by INTEGER REFERENCES users(id),created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
CREATE TABLE email_outbox(id INTEGER PRIMARY KEY,campaign_id INTEGER NOT NULL REFERENCES email_campaigns(id),campaign_revision INTEGER NOT NULL,user_id INTEGER NOT NULL REFERENCES users(id),subject TEXT NOT NULL,body TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'queued',created_at TEXT NOT NULL,UNIQUE(campaign_id,campaign_revision,user_id));
CREATE TABLE employees(user_id INTEGER PRIMARY KEY REFERENCES users(id),employee_code TEXT NOT NULL UNIQUE,title TEXT NOT NULL DEFAULT '',department TEXT NOT NULL DEFAULT '',phone TEXT NOT NULL DEFAULT '',staff_role TEXT NOT NULL,permissions TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),must_change_password INTEGER NOT NULL DEFAULT 1,created_by INTEGER NOT NULL REFERENCES users(id),created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
CREATE TABLE financial_approvals(id INTEGER PRIMARY KEY,kind TEXT NOT NULL,target_id INTEGER NOT NULL,amount_paisa INTEGER NOT NULL,payload TEXT NOT NULL,operation_key TEXT NOT NULL UNIQUE,initiator_id INTEGER NOT NULL REFERENCES users(id),reviewer_id INTEGER REFERENCES users(id),status TEXT NOT NULL DEFAULT 'pending',revision INTEGER NOT NULL DEFAULT 0,reason TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,reviewed_at TEXT);
CREATE TABLE financial_entries (
      id INTEGER PRIMARY KEY, store_id INTEGER NOT NULL REFERENCES stores(id),
      item_id INTEGER NOT NULL REFERENCES order_items(id), kind TEXT NOT NULL CHECK(kind IN ('collection','refund')),
      gross_paisa INTEGER NOT NULL, commission_paisa INTEGER NOT NULL, net_paisa INTEGER NOT NULL,
      reference TEXT NOT NULL, actor_id INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL,
      UNIQUE(item_id,kind));
CREATE TABLE financial_policy(id INTEGER PRIMARY KEY CHECK(id=1),refund_threshold_paisa INTEGER NOT NULL,payout_threshold_paisa INTEGER NOT NULL,revision INTEGER NOT NULL DEFAULT 0);
CREATE TABLE growth_migrations(version TEXT PRIMARY KEY);
CREATE TABLE homepage_banners (
            id INTEGER PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
            image_name TEXT NOT NULL DEFAULT '', button_label TEXT NOT NULL DEFAULT 'Shop now',
            button_url TEXT NOT NULL DEFAULT '/products.html', position INTEGER NOT NULL DEFAULT 100,
            visible INTEGER NOT NULL DEFAULT 1 CHECK(visible IN (0,1)),created_at TEXT NOT NULL);
CREATE TABLE identity_media_history(id INTEGER PRIMARY KEY,owner_type TEXT NOT NULL,owner_id INTEGER NOT NULL,kind TEXT NOT NULL,previous_name TEXT NOT NULL,new_name TEXT NOT NULL,actor_id INTEGER NOT NULL REFERENCES users(id),created_at TEXT NOT NULL);
CREATE TABLE identity_migrations(version TEXT PRIMARY KEY);
CREATE TABLE kyc_cases(id INTEGER PRIMARY KEY,store_id INTEGER NOT NULL REFERENCES stores(id),status TEXT NOT NULL DEFAULT 'draft',revision INTEGER NOT NULL DEFAULT 0,reason TEXT NOT NULL DEFAULT '',reviewer_id INTEGER REFERENCES users(id),created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
CREATE TABLE kyc_history(id INTEGER PRIMARY KEY,case_id INTEGER NOT NULL REFERENCES kyc_cases(id),actor_id INTEGER NOT NULL,old_status TEXT,new_status TEXT NOT NULL,reason TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE marketing_events(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),event_key TEXT NOT NULL,event TEXT NOT NULL,product_id INTEGER,source TEXT NOT NULL,medium TEXT NOT NULL,campaign TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(user_id,event_key));
CREATE TABLE marketing_migrations(version TEXT PRIMARY KEY);
CREATE TABLE marketplace_categories (
            id INTEGER PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE,
            description TEXT NOT NULL DEFAULT '', icon TEXT NOT NULL DEFAULT '◈',
            position INTEGER NOT NULL DEFAULT 100, visible INTEGER NOT NULL DEFAULT 1
            CHECK(visible IN (0,1)), created_at TEXT NOT NULL, image_name TEXT NOT NULL DEFAULT '', parent_id INTEGER);
CREATE TABLE message_reads(user_id INTEGER NOT NULL REFERENCES users(id),kind TEXT NOT NULL,conversation_id INTEGER NOT NULL,last_id INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(user_id,kind,conversation_id));
CREATE TABLE notification_preferences(user_id INTEGER PRIMARY KEY REFERENCES users(id),product_alerts INTEGER NOT NULL DEFAULT 0,marketing_opt_in INTEGER NOT NULL DEFAULT 0,updated_at TEXT NOT NULL);
CREATE TABLE notifications(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),event_key TEXT NOT NULL,title TEXT NOT NULL,url TEXT NOT NULL,created_at TEXT NOT NULL,read_at TEXT,UNIQUE(user_id,event_key));
CREATE TABLE order_attribution(order_id INTEGER PRIMARY KEY REFERENCES orders(id),user_id INTEGER NOT NULL REFERENCES users(id),source TEXT NOT NULL,medium TEXT NOT NULL,campaign TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE order_items (
            id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id),
            product_id INTEGER NOT NULL REFERENCES products(id),
            store_id INTEGER NOT NULL REFERENCES stores(id),
            product_name TEXT NOT NULL, quantity INTEGER NOT NULL CHECK(quantity>0),
            unit_price_paisa INTEGER NOT NULL CHECK(unit_price_paisa>0),
            line_total_paisa INTEGER NOT NULL CHECK(line_total_paisa>=0),
            status TEXT NOT NULL DEFAULT 'placed' CHECK(status IN ('placed','processing','shipped','delivered','cancelled'))
        , variant_id INTEGER REFERENCES product_variants(id), variant_label TEXT NOT NULL DEFAULT '', courier_name TEXT NOT NULL DEFAULT '', tracking_number TEXT NOT NULL DEFAULT '');
CREATE TABLE order_request_keys (
            customer_id INTEGER NOT NULL REFERENCES users(id),
            request_key TEXT NOT NULL,
            order_id INTEGER NOT NULL REFERENCES orders(id),
            created_at TEXT NOT NULL, payload_hash TEXT NOT NULL DEFAULT '',
            PRIMARY KEY(customer_id,request_key)
        );
CREATE TABLE order_status_history (
            id INTEGER PRIMARY KEY,
            order_item_id INTEGER NOT NULL REFERENCES order_items(id),
            actor_id INTEGER NOT NULL REFERENCES users(id),
            old_status TEXT,
            new_status TEXT NOT NULL,
            created_at TEXT NOT NULL
        );
CREATE TABLE orders (
            id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES users(id),
            customer_name TEXT NOT NULL, phone TEXT NOT NULL, delivery_address TEXT NOT NULL,
            payment_method TEXT NOT NULL CHECK(payment_method='cod'),
            total_paisa INTEGER NOT NULL CHECK(total_paisa>=0),
            status TEXT NOT NULL DEFAULT 'placed', created_at TEXT NOT NULL
        , shipping_paisa INTEGER NOT NULL DEFAULT 0, subtotal_paisa INTEGER NOT NULL DEFAULT 0, delivery_zone TEXT NOT NULL DEFAULT 'outside');
CREATE TABLE payout_request_keys(user_id INTEGER NOT NULL REFERENCES users(id),request_key TEXT NOT NULL,payout_id INTEGER NOT NULL REFERENCES seller_payouts(id),amount_paisa INTEGER NOT NULL,PRIMARY KEY(user_id,request_key));
CREATE TABLE private_file_migrations(version TEXT PRIMARY KEY);
CREATE TABLE private_files(id INTEGER PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id),kind TEXT NOT NULL,reference_id INTEGER NOT NULL,storage_name TEXT NOT NULL UNIQUE,bytes INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'active',created_at TEXT NOT NULL);
CREATE TABLE product_images (
            id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id),
            image_name TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0,
            is_primary INTEGER NOT NULL DEFAULT 0 CHECK(is_primary IN (0,1)),
            created_at TEXT NOT NULL);
CREATE TABLE product_import_batches(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),store_id INTEGER NOT NULL REFERENCES stores(id),payload TEXT NOT NULL,created_at INTEGER NOT NULL,committed_at INTEGER,result TEXT);
CREATE TABLE product_seo(product_id INTEGER PRIMARY KEY REFERENCES products(id),
      title TEXT NOT NULL, description TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE product_seo_history(id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL,
      title TEXT NOT NULL, description TEXT NOT NULL, actor_id INTEGER NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE product_translations(product_id INTEGER NOT NULL REFERENCES products(id),lang TEXT NOT NULL,name TEXT NOT NULL,description TEXT NOT NULL,PRIMARY KEY(product_id,lang));
CREATE TABLE product_variants (
            id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id),
            sku TEXT NOT NULL, size TEXT NOT NULL DEFAULT '', color TEXT NOT NULL DEFAULT '',
            model TEXT NOT NULL DEFAULT '', price_paisa INTEGER NOT NULL CHECK(price_paisa>0),
            stock INTEGER NOT NULL CHECK(stock>=0), active INTEGER NOT NULL DEFAULT 1,
            UNIQUE(product_id,sku));
CREATE TABLE product_watches(user_id INTEGER NOT NULL REFERENCES users(id),product_id INTEGER NOT NULL REFERENCES products(id),last_price INTEGER NOT NULL,last_stock INTEGER NOT NULL,PRIMARY KEY(user_id,product_id));
CREATE TABLE products (
            id INTEGER PRIMARY KEY, store_id INTEGER NOT NULL REFERENCES stores(id),
            product_code TEXT UNIQUE,
            name TEXT NOT NULL, category TEXT NOT NULL, description TEXT NOT NULL,
            price_paisa INTEGER NOT NULL CHECK(price_paisa > 0),
            stock INTEGER NOT NULL CHECK(stock >= 0),
            status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
            created_at TEXT NOT NULL, reviewed_at TEXT
        , image_name TEXT, rejection_reason TEXT, short_description TEXT NOT NULL DEFAULT '');
CREATE TABLE profile_media(user_id INTEGER PRIMARY KEY REFERENCES users(id),avatar TEXT NOT NULL DEFAULT '',cover TEXT NOT NULL DEFAULT '');
CREATE TABLE public_articles(record_id INTEGER PRIMARY KEY REFERENCES workspace_records(id),title TEXT NOT NULL,body TEXT NOT NULL,slug TEXT NOT NULL,revision INTEGER NOT NULL,published_by INTEGER NOT NULL REFERENCES users(id),published_at TEXT NOT NULL,visible INTEGER NOT NULL DEFAULT 1);
CREATE TABLE recovery_limits(bucket TEXT PRIMARY KEY,started_at INTEGER NOT NULL,attempts INTEGER NOT NULL);
CREATE TABLE recovery_migrations(version TEXT PRIMARY KEY);
CREATE TABLE recovery_requests(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),created_at INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'pending');
CREATE TABLE recovery_tokens(token_hash TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),expires_at INTEGER NOT NULL,used_at INTEGER,issued_by INTEGER NOT NULL REFERENCES users(id));
CREATE TABLE return_inspections(ticket_id INTEGER PRIMARY KEY REFERENCES support_tickets(id),restock INTEGER NOT NULL CHECK(restock IN (0,1)),reason TEXT NOT NULL,actor_id INTEGER NOT NULL REFERENCES users(id),created_at TEXT NOT NULL);
CREATE TABLE sale_snapshots (
      item_id INTEGER PRIMARY KEY REFERENCES order_items(id), store_id INTEGER NOT NULL REFERENCES stores(id),
      gross_paisa INTEGER NOT NULL, commission_bps INTEGER NOT NULL, commission_paisa INTEGER NOT NULL,
      net_paisa INTEGER NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE schema_migrations(version TEXT PRIMARY KEY, applied_at TEXT NOT NULL);
CREATE TABLE security_events(id INTEGER PRIMARY KEY,actor_id INTEGER,event TEXT NOT NULL,peer_tag TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE security_migrations(version TEXT PRIMARY KEY);
CREATE TABLE seller_applications (
            id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
            shop TEXT NOT NULL, phone TEXT NOT NULL, category TEXT NOT NULL,
            about TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending'
              CHECK(status IN ('pending','approved','rejected')),
            submitted_at TEXT NOT NULL, reviewed_at TEXT,
            UNIQUE(user_id)
        );
CREATE TABLE seller_category_requests (
            id INTEGER PRIMARY KEY, seller_id INTEGER NOT NULL REFERENCES users(id),
            parent_id INTEGER NOT NULL REFERENCES marketplace_categories(id),
            name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
            created_at TEXT NOT NULL, reviewed_at TEXT);
CREATE TABLE seller_notice_recipients(notice_id INTEGER NOT NULL REFERENCES seller_notices(id),store_id INTEGER NOT NULL REFERENCES stores(id),read_at TEXT,PRIMARY KEY(notice_id,store_id));
CREATE TABLE seller_notices(id INTEGER PRIMARY KEY,title TEXT NOT NULL,body TEXT NOT NULL,reference TEXT NOT NULL DEFAULT '',author_id INTEGER NOT NULL REFERENCES users(id),created_at TEXT NOT NULL);
CREATE TABLE seller_payouts (
      id INTEGER PRIMARY KEY, store_id INTEGER NOT NULL REFERENCES stores(id),
      amount_paisa INTEGER NOT NULL CHECK(amount_paisa>0), status TEXT NOT NULL DEFAULT 'requested',
      reference TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE seller_staff(user_id INTEGER PRIMARY KEY REFERENCES users(id),store_id INTEGER NOT NULL REFERENCES stores(id),staff_role TEXT NOT NULL,permissions TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,must_change_password INTEGER NOT NULL DEFAULT 1,revision INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
CREATE TABLE seller_staff_history(id INTEGER PRIMARY KEY,actor_id INTEGER NOT NULL,user_id INTEGER NOT NULL,action TEXT NOT NULL,details TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE seo_audit_jobs(id INTEGER PRIMARY KEY,actor_id INTEGER NOT NULL,status TEXT NOT NULL,after_id INTEGER NOT NULL DEFAULT 0,last_id INTEGER NOT NULL DEFAULT 0,processed INTEGER NOT NULL DEFAULT 0,summary TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL,finished_at TEXT);
CREATE TABLE session_activity(token_hash TEXT PRIMARY KEY,last_seen INTEGER NOT NULL);
CREATE TABLE session_metadata(token_hash TEXT PRIMARY KEY,created_at INTEGER NOT NULL,device TEXT NOT NULL);
CREATE TABLE session_reauth(token_hash TEXT PRIMARY KEY,verified_at INTEGER NOT NULL);
CREATE TABLE sessions (
            token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
            expires_at INTEGER NOT NULL
        );
CREATE TABLE shipment_history(id INTEGER PRIMARY KEY, item_id INTEGER NOT NULL REFERENCES order_items(id),actor_id INTEGER NOT NULL REFERENCES users(id),courier_name TEXT NOT NULL,tracking_number TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE store_branding(store_id INTEGER PRIMARY KEY REFERENCES stores(id),avatar TEXT NOT NULL DEFAULT '',banner TEXT NOT NULL DEFAULT '');
CREATE TABLE store_change_requests(id INTEGER PRIMARY KEY,store_id INTEGER NOT NULL REFERENCES stores(id),requester_id INTEGER NOT NULL REFERENCES users(id),previous_json TEXT NOT NULL,proposed_json TEXT NOT NULL,reason TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','withdrawn')),reviewer_id INTEGER REFERENCES users(id),review_note TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,reviewed_at TEXT);
CREATE TABLE stores (
          id INTEGER PRIMARY KEY, user_id INTEGER UNIQUE NOT NULL REFERENCES users(id),
          seller_code TEXT UNIQUE,
          name TEXT NOT NULL, category TEXT NOT NULL, about TEXT NOT NULL,
          created_at TEXT NOT NULL);
CREATE TABLE support_tickets (
      id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id),
      kind TEXT NOT NULL CHECK(kind IN ('support','refund','dispute')),
      item_id INTEGER REFERENCES order_items(id), subject TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open', created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
      refund_reference TEXT NOT NULL DEFAULT '');
CREATE TABLE team_audit(id INTEGER PRIMARY KEY,actor_id INTEGER NOT NULL REFERENCES users(id),target_id INTEGER NOT NULL REFERENCES users(id),action TEXT NOT NULL,details TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE team_migrations(version TEXT PRIMARY KEY);
CREATE TABLE technical_seo_jobs(id INTEGER PRIMARY KEY,actor_id INTEGER NOT NULL REFERENCES users(id),status TEXT NOT NULL,report TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL,finished_at TEXT);
CREATE TABLE ticket_messages (
      id INTEGER PRIMARY KEY, ticket_id INTEGER NOT NULL REFERENCES support_tickets(id),
      author_id INTEGER NOT NULL REFERENCES users(id), body TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE ticket_triage(ticket_id INTEGER PRIMARY KEY REFERENCES support_tickets(id),priority TEXT NOT NULL DEFAULT 'normal',agent_id INTEGER REFERENCES users(id),updated_at TEXT NOT NULL);
CREATE TABLE unsubscribe_tokens(token_hash TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),expires_at INTEGER NOT NULL,used_at INTEGER);
CREATE TABLE users (
            id INTEGER PRIMARY KEY, fullname TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL, created_at TEXT NOT NULL
        , role TEXT NOT NULL DEFAULT 'customer');
CREATE TABLE website_settings (
            setting_key TEXT PRIMARY KEY, setting_value TEXT NOT NULL);
CREATE TABLE wishlists (
            user_id INTEGER NOT NULL REFERENCES users(id),
            product_id INTEGER NOT NULL REFERENCES products(id),
            created_at TEXT NOT NULL,
            PRIMARY KEY(user_id,product_id));
CREATE TABLE workspace_history(id INTEGER PRIMARY KEY, record_id INTEGER NOT NULL,
      snapshot TEXT NOT NULL, actor_id INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL);
CREATE TABLE workspace_members(user_id INTEGER PRIMARY KEY REFERENCES users(id),
      role TEXT NOT NULL CHECK(role IN ('seo_specialist','marketing_manager')));
CREATE TABLE workspace_records(id INTEGER PRIMARY KEY, kind TEXT NOT NULL,
      title TEXT NOT NULL, details TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'planned',
      url TEXT NOT NULL DEFAULT '', owner_id INTEGER NOT NULL REFERENCES users(id),
      revision INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE UNIQUE INDEX idx_address_default ON address_book(user_id) WHERE is_default=1;
CREATE INDEX idx_address_user ON address_book(user_id,id);
CREATE UNIQUE INDEX idx_article_product_link ON editorial_links(article_id,product_id) WHERE status IN ('pending','approved');
CREATE INDEX idx_articles_visible ON public_articles(visible,record_id);
CREATE INDEX idx_attribution_campaign ON order_attribution(campaign,order_id);
CREATE INDEX idx_attribution_created ON order_attribution(created_at,campaign,source,medium);
CREATE INDEX idx_catalog_public ON products(status,category,id);
CREATE INDEX idx_chat_messages ON chat_messages(conversation_id,id);
CREATE INDEX idx_chat_messages_read ON chat_messages(conversation_id,id,sender_id);
CREATE INDEX idx_discovery_brand ON discovery_products(brand,product_id);
CREATE INDEX idx_discovery_options ON product_variants(product_id,active,color,size,price_paisa,stock);
CREATE INDEX idx_discovery_variants ON product_variants(active,color,size,product_id);
CREATE INDEX idx_email_due ON email_campaigns(status,scheduled_at);
CREATE INDEX idx_email_outbox_campaign ON email_outbox(campaign_id,id);
CREATE INDEX idx_financial_approvals_status ON financial_approvals(status,id);
CREATE INDEX idx_items_order ON order_items(order_id,id);
CREATE INDEX idx_items_store ON order_items(store_id,id);
CREATE UNIQUE INDEX idx_kyc_open ON kyc_cases(store_id) WHERE status IN ('draft','pending');
CREATE INDEX idx_marketing_events_date ON marketing_events(created_at,campaign,event);
CREATE INDEX idx_marketing_events_user ON marketing_events(user_id,created_at);
CREATE INDEX idx_notices_store ON seller_notice_recipients(store_id,notice_id);
CREATE INDEX idx_notification_user ON notifications(user_id,id);
CREATE UNIQUE INDEX idx_one_active_seo_audit ON seo_audit_jobs((1)) WHERE status IN ('queued','running');
CREATE UNIQUE INDEX idx_one_technical_job ON technical_seo_jobs((1)) WHERE status IN ('queued','running');
CREATE INDEX idx_order_history_item ON order_status_history(order_item_id,id);
CREATE INDEX idx_orders_customer ON orders(customer_id,id);
CREATE INDEX idx_private_context ON private_files(kind,reference_id,status,id);
CREATE INDEX idx_private_owner ON private_files(owner_id,status);
CREATE INDEX idx_product_images ON product_images(product_id,position,id);
CREATE INDEX idx_product_import_owner ON product_import_batches(user_id,id);
CREATE INDEX idx_products_category ON products(status,category,id);
CREATE INDEX idx_products_status ON products(status,id);
CREATE INDEX idx_products_store ON products(store_id,id);
CREATE INDEX idx_receipts_store_id ON commission_receipts(store_id,id);
CREATE UNIQUE INDEX idx_recovery_pending ON recovery_requests(user_id) WHERE status='pending';
CREATE INDEX idx_reviews_target ON customer_reviews(target_type,target_id,deleted_at);
CREATE INDEX idx_security_events_date ON security_events(created_at,id);
CREATE INDEX idx_seller_staff_store ON seller_staff(store_id,user_id);
CREATE INDEX idx_session_metadata_date ON session_metadata(created_at);
CREATE INDEX idx_sessions_user ON sessions(user_id,expires_at);
CREATE INDEX idx_shipment_item ON shipment_history(item_id,id);
CREATE INDEX idx_store_change_queue ON store_change_requests(status,id);
CREATE UNIQUE INDEX idx_store_one_pending ON store_change_requests(store_id) WHERE status='pending';
CREATE UNIQUE INDEX idx_support_conversation ON conversations(customer_id,kind) WHERE kind='support';
CREATE UNIQUE INDEX idx_ticket_active_item ON support_tickets(owner_id,item_id,kind)
      WHERE kind IN ('refund','dispute') AND status NOT IN ('rejected','resolved');
CREATE INDEX idx_ticket_messages_read ON ticket_messages(ticket_id,id,author_id);
CREATE INDEX idx_tickets_owner_updated ON support_tickets(owner_id,id);
CREATE INDEX idx_wishlist_product ON wishlists(product_id);
CREATE INDEX idx_wishlist_user_date ON wishlists(user_id,created_at DESC,product_id DESC);
CREATE INDEX idx_workspace_kind ON workspace_records(kind,id);
CREATE VIEW available_products AS SELECT p.* FROM products p WHERE NOT EXISTS(SELECT 1 FROM stores s JOIN account_states a ON a.user_id=s.user_id WHERE s.id=p.store_id AND a.active=0);
CREATE TRIGGER commission_receipt_no_delete BEFORE DELETE ON commission_receipts BEGIN SELECT RAISE(ABORT,'Receipt is immutable'); END;
CREATE TRIGGER commission_receipt_no_update BEFORE UPDATE ON commission_receipts BEGIN SELECT RAISE(ABORT,'Receipt is immutable'); END;
CREATE TRIGGER ledger_no_delete BEFORE DELETE ON financial_entries
      BEGIN SELECT RAISE(ABORT,'Financial entries are immutable'); END;
CREATE TRIGGER ledger_no_update BEFORE UPDATE ON financial_entries
      BEGIN SELECT RAISE(ABORT,'Financial entries are immutable'); END;
CREATE TRIGGER reversal_no_delete BEFORE DELETE ON commission_reversals BEGIN SELECT RAISE(ABORT,'Reversal is immutable'); END;
CREATE TRIGGER reversal_no_update BEFORE UPDATE ON commission_reversals BEGIN SELECT RAISE(ABORT,'Reversal is immutable'); END;
CREATE TRIGGER snapshot_no_delete BEFORE DELETE ON sale_snapshots
      BEGIN SELECT RAISE(ABORT,'Sale snapshots are immutable'); END;
CREATE TRIGGER snapshot_no_update BEFORE UPDATE ON sale_snapshots
      BEGIN SELECT RAISE(ABORT,'Sale snapshots are immutable'); END;
