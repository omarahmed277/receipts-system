import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(
  new URL('../../apps/desktop/package.json', import.meta.url),
);
const { Workbook } = require('exceljs');
const official = new Workbook();
const ar = official.addWorksheet('الإيصالات', {
  views: [{ rightToLeft: true }],
});
ar.addRows([
  ['رقم الايصال', 'اسم المتبرع', 'المبلغ', 'العنوان', 'تاريخ تسليمة'],
  ['000900', 'متبرع تجريبي أ', '1250.50', 'القاهرة', '2026-10-01'],
  ['000901', 'متبرع تجريبي ب', null, 'الجيزة', '2026-09-02'],
  ['000902', 'متبرع تجريبي ج', 0, 'القاهرة', '2026-10-03'],
  ['000903', 'متبرع تجريبي د', '400', 'القاهرة', '2026-10-04'],
]);
official.addWorksheet('English layout').addRows([
  [
    'Receipt Number',
    'Donor Name',
    'Expected Amount',
    'Address',
    'Delivery Date to Collector',
  ],
  ['000910', 'Demo Donor D', '300.00', 'Cairo', '2026-10-01'],
  ['000911', 'Demo Donor E', '100', 'Giza', '2026-10-01'],
]);
official.addWorksheet('مبلغ غير صالح').addRows([
  ['رقم الايصال', 'اسم المتبرع', 'المبلغ', 'العنوان', 'تاريخ تسليمة'],
  ['000995', 'متبرع تجريبي', '100x', 'الجيزة', '2026-10-02'],
]);
const results = new Workbook();
results
  .addWorksheet('نتائج التحصيل', { views: [{ rightToLeft: true }] })
  .addRows([
    [
      'رقم الإيصال',
      'المحصل',
      'النتيجة',
      'العمولة',
      'صافي النقد',
      'سبب الإلغاء',
      'ملاحظات',
    ],
    [
      '000901',
      'C-1',
      'COLLECTED',
      '10',
      '190',
      '',
      'إيصال رسمي بدون مبلغ متوقع',
    ],
    ['009999', 'C-1', 'COLLECTED', '15', '285', '', 'الرقم غير موجود في السجل'],
    ['000903', 'C-1', 'CANCELLED', '', '', 'إلغاء تجريبي', 'تم إلغاء الطلب'],
  ]);
for (const [workbook, file] of [
  [official, 'official-receipts.xlsx'],
  [results, 'collection-results.xlsx'],
]) {
  for (const sheet of workbook.worksheets) {
    sheet.columns.forEach((c) => {
      c.width = 24;
    });
    sheet.getRow(1).font = { bold: true };
  }
  await workbook.xlsx.writeFile(fileURLToPath(new URL(file, import.meta.url)));
}
