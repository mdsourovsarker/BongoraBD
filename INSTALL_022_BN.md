# Local ব্যবহার, backup/restore, rollback ও incident —0.22

Python3.12 tested। Windows native execution এখানে Not Tested। Existing account password অপরিবর্তিত। Integrations Not Connected।

## Existing Windows update

Server বন্ধ করুন। নতুন portable database পুরোনো folder-এ দেবেন না। Code-only update ZIP Downloads-এ রাখুন:

```bat
cd /d "C:\Users\ELAEL-Teacher\OneDrive\Desktop\Bongora"
python Safe_Update.py "C:\Users\ELAEL-Teacher\Downloads\Bongora_Code_Update_022.zip"
python -m pip install -r requirements.txt
python -m pip install -r requirements-invoice.txt -r requirements-backup.txt
python Migrate.py
python Migrate.py --apply
START_CHECK.bat
```

Safe_Update verified backup নেয়; DB/uploads/private/setupkey/env overwrite নয়। Migrate dry-run copy/old-column preservation যাচাই করে; --apply-এর আগে backup। Portable_Check একইভাবে copy-test→backup→safe migration করে। Current PC-র নতুন orders/media portable snapshot-এ নেই; newer DB replace করবেন না। Browser Ctrl+F5। Terminal বন্ধ করলে local server বন্ধ হয়।

## অন্য PC

Windows PC-তে Python 3.11 বা নতুন সংস্করণ install করুন (Python 3.12 tested), তারপর portable project folder থেকে `Start_Bongora.bat`-এ double-click করুন। এটি দরকার হলে project-এর `.venv` তৈরি ও pinned dependency install করবে, marketplace এবং configured chatbot চালু করবে, তারপর browser-এ `http://127.0.0.1:5500/` খুলবে। Chat button page-এর নিচের ডানদিকে থাকে। আগে থেকে চলা BongoraBD server-এ chat widget থাকলে সেটি reuse হবে; পুরোনো server-এ widget না থাকলে server window বন্ধ করে launcher আবার চালান। Site ব্যবহার করার সময় marketplace ও chatbot-এর server window খোলা রাখুন। `START_CHECK.bat` একই environment ব্যবহার করে। প্রথম install-এ internet লাগবে। Linux/macOS-এ `python3 Setup_Bongora.py`, তারপর `.venv/bin/python backend/server.py serve --port 5500` চালান।

Chatbot-এর আলাদা Python environment তৈরি হয়, কিন্তু MySQL server/database ও private `chatbot/backend/.env` settings স্বয়ংক্রিয়ভাবে বানানো হয় না। এগুলো না থাকলে Marketplace চলবে, Chatbot offline থাকবে—তার `.env.example` দেখে গোপন credential নিরাপদে আলাদা করে configure করুন। কোনো PC-র Python system install, MySQL, API key বা owner credential স্বয়ংক্রিয়ভাবে/অনুমতি ছাড়া install বা তৈরি করা হয় না।

Private_Portable ZIP শুধু নতুন খালি folder-এ extract করুন; সম্পূর্ণ folder + DB/uploads/private একইসঙ্গে নিতে হবে। ZIP ব্যক্তিগত dataসহ; public upload/share নয়। Code-only ZIP নিজে accounts/database বহন করে না। New setup `.venv` ছাড়া existing DB, uploads, private files বা environment overwrite করে না।

## Private-media encryption

Encryption default configured নয়। External32-byte key তৈরি/রাখার উদাহরণ (path project-এর বাইরে):

```python
import os, pathlib, secrets
p=pathlib.Path(r'C:\BongoraPrivateKeys\private-media.key')
p.parent.mkdir(parents=True,exist_ok=True)
fd=os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
with os.fdopen(fd,'wb') as f: f.write(secrets.token_bytes(32))
```

Environment BONGORA_PRIVATE_MEDIA_KEY_FILE=এই absolute path সেট করুন, তারপর restart। Existing plaintext files স্বয়ংক্রিয়ভাবে encrypted হবে না; নতুন files encrypted। key আলাদা নিরাপদ backup-এ রাখুন; না থাকলে .bin restore হলেও পড়া যাবে না। Linux chmod600; Windows ACL নিজে সীমিত করতে হবে। Key release/backup ZIP-এ রাখবেন না।

## Backup ও isolated restore

Safe_Update backup restore-data.zip-এ DB/uploads/private রাখে এবং manifest যাচাই করে। `python Restore_Backup.py <backup-folder>` শুধু disposable copy-তে rehearsal করে দেখুন। Real restore-এ server বন্ধ ও পরের orders reconciliation দরকার; stale DB দিয়ে নতুন business data মুছবেন না। `deploy/encrypt_backup.py encrypt <restore-data.zip> <new.enc>` আলাদা16+character password prompt করে AESGCM+scrypt; decrypt আগে নতুন path-এ, তারপর isolated restore। Encrypted backup timer candidate আছে, চালু করা হয়নি; offsite destination Not Connected। Older plaintext backups স্বয়ংক্রিয় delete করা হয়নি।

## MFA ও two-person approval

প্রথমে Admin/employee/storestaff MFA enrolment+recovery codes নিরাপদে রাখুন; তারপর BONGORA_REQUIRE_STAFF_MFA=1। PrimaryAdmin large finance threshold configure করবেন; দ্বিতীয় আলাদা authorized reviewer লাগবে। finance_approve কেবল প্রয়োজনীয় ব্যক্তিকে দেবেন। নিজের operation নিজে approve করা যায় না। Bank/manual receipt যাচাই ব্যবসার দায়িত্ব।

## Local background jobs

Run_Marketing_Jobs.py default read-only; explicit test DB/actor/base URL দিয়ে --apply local .eml drafts তৈরি করে, email পাঠায় না। Run_SEO_Audit.py bounded background metadata audit। Service/timer templates install/enable করা হয়নি। Synthetic jobs original DB-তে চালানো হয়নি।

## Incident/rollback

1. Service সীমিত/বন্ধ করুন; original DB/media/logs-এর evidence copy, সময় ও actor লিখুন।
2. Compromised account suspend/session revoke; owner recovery offline; privileged roles review।
3. Exposed provider/signing/key rotate করুন; value report-এ লিখবেন না। Encrypted media key হারালে recovery অসম্ভব হতে পারে—separate backup যাচাই করুন।
4. Known code+isolated-restored DB দিয়ে failure reproduce/fix/retest করুন।
5. Orders/stock/commission/refund/receipts snapshot-পরবর্তী reconciliation ছাড়া DB rollback নয়।
6. তারপর controlled startup/health/login/COD/support/invoice verification। External alerts configured না হলে working বলবেন না।

VPS: docs/release/VPS_DEPLOYMENT.md এবং deploy/*.txt candidate; private loopback app, non-login service user, HTTPS/Nginx/firewall, secure external keys, no public SQLite/private folders, no shared-cache private API। Nginx/nativeWindows/realHTTPS/offsite restoration actual host acceptance বাকি।
