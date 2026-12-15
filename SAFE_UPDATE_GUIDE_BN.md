# BongoraBD V0.8.5 — Safe Update + Wishlist

## Data protection

**প্রথমে Server বন্ধ করুন।** BongoraBD Folder-এর ভিতরে `Backup_Now.bat` চালিয়ে Database, Uploaded Images এবং Admin Setup Key-এর Backup নিন। Backup ফোল্ডার `BongoraBD/backups/`। ZIP আপডেট করতে বর্তমান BongoraBD Folder থেকে Command Prompt-এ চালান:

`python Safe_Update.py "C:\path\to\Bongora_New_Version.zip"`

এটি ZIP-এর কোড আপডেট করে, কিন্তু Database, Uploads, Setup Key পরিবর্তন করে না। ZIP-এ থাকা Data Files থাকলেও সেগুলো Skip করা হয়। **আগে হারানো Product স্বয়ংক্রিয়ভাবে উদ্ধার হবে না**; পুরোনো Database Backup প্রয়োজন। Windows OneDrive Sync থাকলে Backup-এর আলাদা Copy রাখা ভালো।

## Wishlist

Customer Sign In করার পরে Navbar-এর ♡ Wishlist খুলুন। Product Details-এ `Save to Wishlist` Button দিয়ে পণ্য Save/Remove করুন। Server API `GET /api/wishlist`, `POST /api/wishlist/toggle` (Customer Auth Required)।

## Scope

এটি ১–২৩ নম্বর সব ফিচারের সমাপ্তি নয়। নিরাপদ Backup/Update এবং Wishlist-এর বাস্তব Incremental Update। Live Payment, Courier, SMS, Refund Settlement, WebSocket ও Production Security এখনো বাকি।
