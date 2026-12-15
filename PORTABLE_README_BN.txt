BongoraBD Portable — আপনার আগের database ও uploads-সহ ব্যক্তিগত কপি

1. ZIP-টি নতুন একটি আলাদা ফোল্ডারে সম্পূর্ণ extract করুন।
2. BongoraBD ফোল্ডারের START_CHECK.bat ডাবল ক্লিক করুন।
3. আগে database copy পরীক্ষা ও recovery backup হবে। তারপর browser খুলবে।
4. আগের email/password দিয়েই login করুন। কোনো account/password reset করা হয়নি।
5. Server window খোলা রাখুন। বন্ধ করতে Ctrl+C চাপুন।

Windows-এ Python 3.10 বা নতুন version লাগবে। Python না থাকলে launcher নির্দেশনা দেখাবে।
এটি Python runtime-সহ standalone EXE নয়। Core server-এ আলাদা pip install লাগে না।
Optional PDF/image invoices-এর জন্য requirements-invoice.txt dependencies লাগতে পারে।

এই ZIP-এ মূল আপলোড করা BongoraBD(3).zip-এর database ও সব uploads অপরিবর্তিতভাবে আছে।
ওই upload-এর পরে আপনার PC-তে যোগ হওয়া data এই snapshot-এ নেই।
এটি demo database নয়। আগের users/products/ordersসহ সব table সংরক্ষিত আছে।
Startup-এ প্রয়োজনীয় additive migration হবে; আগে copy-তে যাচাই ও backup নেওয়া হয়।
Backup: backups/<সময়>/restore-data.zip । কোনো automatic data reset/delete নেই।

অন্য PC-তে সর্বশেষ পরিবর্তনসহ নিতে:
- Server বন্ধ করুন।
- সম্পূর্ণ BongoraBD folder কপি করুন; শুধু পুরোনো download ZIP নিলে নতুন data যাবে না।
- একাধিক PC-র database নিজে নিজে sync/merge হয় না। একটি current master copy রাখুন।
- চালু database বা চলমান OneDrive sync-এর মধ্যে folder copy করবেন না।

এই ZIP-এ ব্যক্তিগত account/business data আছে। প্রকাশ্যে শেয়ার বা public hosting-এ রাখবেন না।
বর্তমান live project-এর ওপর extract করবেন না; আলাদা ফোল্ডারে পরীক্ষা করুন।
Production-ready হিসেবে অনুমোদিত নয়; live integrations সংযুক্ত নেই।
এই portable launcher localhost-only; internet-এ publish করে না।
