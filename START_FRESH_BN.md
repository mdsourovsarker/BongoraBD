# Fresh local source —0.22.0

এই source ZIP-এ কোনো existing customer database/uploads/secrets নেই। Fresh install-এ empty local DB তৈরি হবে; পুরোনো business data মুছে যাবে না কারণ সেটি এই ZIP-এ নেই। Existing working folder-এ সরাসরি extract করবেন না।

Fresh new folder-এ BongoraBD extract করুন। Python3.12 tested। CMD/terminal:

```bat
cd /d "C:\Users\ELAEL-Teacher\Downloads\Bongora"
python -m pip install -r requirements.txt
python -m pip install -r requirements-invoice.txt -r requirements-backup.txt
python backend/server.py serve --port 5500
```

http://127.0.0.1:5500/ খুলুন; terminal চালু রাখুন। প্রথম admin-এর জন্য নিজের generated backend/admin_setup_key.txt স্থানীয়ভাবে দেখুন, admin-setup.html-এ নিজের নতুন credentials দিন; key কারও সঙ্গে share করবেন না। কোনো default account/password নেই। .env.example documentation; app .env auto-load করে না—terminal/service environment লাগবে।

START_CHECK.bat/Portable_Check.py existing database বহন করা folder-এর launcher; no-data source ZIP-এর প্রথমবার `python backend/server.py serve` ব্যবহার করুন। পরে STOP করে `python Migrate.py` dry run, প্রয়োজন হলে backup-এর পরে --apply। NativeWindows এখানে Not Tested; Python/Linux fresh extracted startup বাস্তবে পরীক্ষা করা হয়েছে—result HANDOVER_VERIFICATION.json-এ।

Existing PC-র update: outerhandoverZIP-এর আলাদা Bongora_Code_Update_022.zip Downloads-এ রেখে existing project-এর Safe_Update.py চালান। Mainfolder C:\Users\ELAEL-Teacher\OneDrive\Desktop\Bongora; existing private DB/uploads/private/env/setupkey preserve। Source ZIP নিজে safe-updater input নয় (reference schema.sql/extra docs আছে)। INSTALL_022_BN.md বিস্তারিত পড়ুন। New PC-তে নিজের existing data চাইলে owner-authorized secure separate copy লাগবে; এই public-safe source-এ real accounts নেই।
