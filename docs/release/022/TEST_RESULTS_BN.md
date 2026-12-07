# বাস্তব test evidence —0.22.0

- Canonical Python:156টি unique method PASSED,0skip; inherited28 duplicate selection বাদ। Targeted test আবার যোগ করে সংখ্যা বাড়ানো হয়নি।
- আলাদা encrypted backup runner:2টি PASSED; AESGCM/scrypt, tamper/wrong-key, isolated restore/scheduler key policy।
- JS cart:7টি PASSED।
- Browser:21টি executable program PASSED; actual synthetic accounts/actions। Responsive320/390/768/1440/1536 scenarios, new6pages ×4languages ×320/390/1440, ArabicRTL, language persistence, mobileadmin overflow, support/review/order/invoice/staff/finance/privateKYC/XLSX/campaign/SEO/navigation/CSP checks। এগুলোকে আলাদা হাজারো test বলে গোনা হয়নি।
- SQL/IDOR/CSRF/XSS/upload/reset/MFA/role removal/tampering/concurrent last-stock+coupon/idempotency/ledger tests canonical suite-এ আছে। Original DB ব্যবহার করা হয়নি।
- Static Python/JS syntax, schema/integrity/FK/repeatedmigration, protected19file hashes, limited source secret patterns, exact runtime dependency advisory/npm audit: reports দেখুন। Dynamic SQL candidate scan নিজে SQLi verdict নয়।
- Browserlab ও5,001synthetic-product loopback benchmark মাপা হয়েছে; production concurrency, fieldCWV/INP বা2GBVPS capacity নয়।
- Final extracted archive startup/restart/safeupdate/backup verification-এর machine evidence outerPackage_Verification.json-এ থাকবে।

প্রথম পূর্ণ browser run-এ2টি পুরোনো assertion languagepackfetch শেষ হওয়ার আগে পড়েছিল; explicit actual-language wait দিয়ে ঠিক করা হয়েছে। Final browser run সব21program নতুন করে চালানো। Earlier failure report package-এর current passing evidence হিসেবে গোনা হয়নি।

Not Tested/Blocked: nativeWindows execution, Python3.11runtime, realTLS/Nginx/firewall/CDN/Redis/serverhardware load, realproviderpayments/email/SMS/Google/Meta/malware scanning, full manual screenreader/linguistic/independent penetrationreview, PostgreSQL cutover। এই অপ্রমাণিত বিষয়গুলো passed নয়।
