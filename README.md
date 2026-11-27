# ALLAM Textile ERP

Offline Windows Desktop ERP for small garment factories & workshops in Egypt (`com.allam.textile.erp`).

## Quick Start (Development)
```bash
npm install
npx tsx scripts/generate-icon.ts
npm run typecheck
npm run lint
npm test
npm run smoke
```

## Packaging (Windows NSIS + Portable)
```bash
npm run pack:win
```
Outputs `release/AllamTextileERP-1.0.0-x64.exe` (NSIS Arabic/English installer) and `release/AllamTextileERP-1.0.0-portable.exe`.

## Private License Signing (Never Shipped in App)
```bash
npx tsx scripts/sign-license.ts --keygen --out-dir ./keys
npx tsx scripts/sign-license.ts --private-key ./keys/private.pem --customer "مصنع النور" --fp "ALLAM-XXXX-XXXX-XXXX-XXXX" --days 365 --out ./license.lic
```

---

## مخطط دليل المستخدم (Arabic User Manual Outline)

1. **التثبيت والتشغيل لأول مرة**
   - تشغيل المثبت `AllamTextileERP-1.0.0-x64.exe` واختيار اللغة العربية ومسار التثبيت.
   - تشغيل البرنامج من سطح المكتب (يعمل بنسخة واحدة فقط لحماية قاعدة البيانات).
2. **تفعيل الترخيص الأوفلاين**
   - نسخ **بصمة الجهاز (Hardware Fingerprint)** من شاشة التفعيل.
   - إرسال البصمة للدعم الفني لاستلام ملف الترخيص `.lic`.
   - استيراد الملف أو لصقه وتفعيله؛ يظهر تنبيه تلقائي قبل انتهاء فترة السماح.
3. **لوحة التحكم (Dashboard)**
   - متابعة المؤشرات الرئيسية: الأوامر المفتوحة، مبيعات الشهر، تنبيهات الخامات الحرجة، ومديونيات العملاء.
   - قراءة الرسوم البيانية (المبيعات الشهرية وتوزيع الأقسام) وجدول أحدث الأوامر.
4. **مركز التقارير والتصدير**
   - اختيار نوع التقرير (الربحية، استهلاك الخامات، تقييم المخزون، المديونيات، الإنتاجية، القطعة).
   - تحديد نطاق التاريخ والقسم ثم التصدير إلى **Excel** أو **PDF** (طباعة A4 عربية).
5. **التحديث الأوفلاين والنسخ الاحتياطي**
   - من حساب مدير النظام (`admin`)، اختيار حزمة التحديث `.json` لتنفيذ النسخ الاحتياطي التلقائي والترقية من `v1.0.0` إلى `v1.0.1` بأمان.
6. **الصلاحيات والأمان**
   - إخفاء التكلفة والأرباح تلقائياً عن غير المخولين (`storekeeper` / `operator`).
