# নিরাপদ Windows আপডেট — 0.11.0

এই প্যাকেজে সম্পূর্ণ application source আছে; আপনার ব্যক্তিগত database, uploads,
setup key বা secrets নেই। বিদ্যমান প্রকল্পের ওপর Safe Update করুন। পুরোনো ফোল্ডার
মুছে এই ZIP বসাবেন না। মূল আপলোড করা ZIP আলাদা recovery copy হিসেবে রাখুন।

1. BongoraBD server বন্ধ করুন। প্রকল্পের বর্তমান পুরো ফোল্ডারের একটি আলাদা backup নিন।
2. ZIP রাখুন: `C:\Users\ELAEL-Teacher\Downloads\Bongora_0.11.0_Update.zip`
3. ZIP-টি Downloads-এর একটি আলাদা ফোল্ডারে extract করুন। সেখানকার শুধু
   `BongoraBD\Safe_Update.py` কপি করে বর্তমান প্রকল্পের `Safe_Update.py` আপডেট করুন।
   আগে পুরোনো updater-এর কপি রাখুন। এই ধাপ প্রয়োজন, কারণ পুরোনো updater `.cjs`
   test source গ্রহণ করে না। নতুন updater অতিরিক্ত শুধু ওই extension অনুমোদন করে।
4. Command Prompt-এ চালান:

```bat
cd /d "C:\Users\ELAEL-Teacher\OneDrive\Desktop\Bongora"
python Safe_Update.py "C:\Users\ELAEL-Teacher\Downloads\Bongora_0.11.0_Update.zip"
python Migrate.py
python Migrate.py --apply
python backend\server.py serve --port 5500
```

`Migrate.py` প্রথমে database copy-তে migration পরীক্ষা করে। `--apply` আবার পরীক্ষা,
তারপর verified backup নিয়ে আসল database migrate করে। server বন্ধ থাকতে হবে।
Migration মূল database বা uploads reset করে না। Startup-ও একই additive schema
ensure করে, তাই server চালুর আগে migration backup নেওয়া জরুরি।

ব্রাউজারে `http://127.0.0.1:5500/` খুলুন। Admin → SEO & Marketing থেকে নতুন
workspace খুলুন। Admin সেখানে বিদ্যমান account ID-তে team access দিতে পারবেন।

আপডেটের আগে/পরে একই account দিয়ে login, product gallery, cart variant,
COD checkout, customer orders, seller processing, support এবং admin approvals
staging copy-তে পরীক্ষা করুন। বাস্তব customer-কে test message/order পাঠাবেন না।

## ফিরে যাওয়ার পদ্ধতি

`backups`-এর সদ্য তৈরি snapshot এবং `code-before-update.zip` সংরক্ষণ করুন।
Database restore করার আগে server বন্ধ এবং বর্তমান অবস্থার backup নিন।
নতুন snapshot-এর `restore-data.zip` ব্যবহার করুন:
`python Restore_Backup.py "backups\SNAPSHOT_NAME\restore-data.zip"`।
পুরোনো snapshot directory সরাসরি এই command গ্রহণ করে না। Restore পরবর্তী orders মুছে ফেলতে পারে, তাই
পরবর্তী বাস্তব ব্যবসায়িক activity থাকলে আগে reconciliation ও owner review প্রয়োজন।
Additive schema পুরোনো code-এ সাধারণত থেকে যেতে পারে; automatic down-migration নেই।
মূল uploads, `.env`, setup key, database বা backups কখনো ZIP থেকে overwrite করবেন না।
