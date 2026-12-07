import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(
  new URL('../../apps/desktop/package.json', import.meta.url),
);
const { Workbook } = require('exceljs');
const headers = [
  'رقم الايصال',
  'اسم المتبرع',
  'المبلغ',
  'العنوان',
  'تاريخ تسليمة',
];
const official = new Workbook();
const sheet = (book, name, rows) => {
  const tab = book.addWorksheet(name, { views: [{ rightToLeft: true }] });
  tab.addRows(rows);
  tab.getRow(1).font = { bold: true };
  tab.columns.forEach((column) => {
    column.width = 24;
  });
};
sheet(official, 'أكتوبر 2026', [
  headers,
  ['000900', 'متبرع تجريبي أ', '400', 'القاهرة', '2026-10-01'],
  ['000901', 'متبرع تجريبي ب', null, 'الجيزة', '2026-10-02'],
  ['000902', 'متبرع تجريبي ج', 0, 'القاهرة', '2026-10-03'],
  ['000903', 'متبرع تجريبي د', '320', 'الجيزة', '2026-10-04'],
  ['000904', 'متبرع تجريبي هـ', '500', 'القاهرة', '2026-10-09'],
  ['000905', 'متبرع تجريبي و', '500', 'الجيزة', '2026-10-15'],
  ['000906', 'متبرع تجريبي ز', '800', 'القاهرة', '2026-10-18'],
]);
sheet(official, 'إضافة أكتوبر', [
  headers,
  ['000907', 'متبرع تجريبي ح', '650', 'القاهرة', '2026-10-20'],
]);
sheet(official, 'أغسطس 2026', [
  headers,
  ['000908', 'متبرع تجريبي ط', '500', 'القاهرة', '2026-08-06'],
]);
sheet(official, 'مبلغ غير صالح', [
  headers,
  ['000909', 'متبرع تجريبي ي', '45x', 'القاهرة', '2026-10-20'],
]);
const results = new Workbook();
sheet(results, 'نتائج اصطناعية', [
  [
    'معرّف العملية',
    'رقم الايصال',
    'النتيجة',
    'نوع المبلغ',
    'المبلغ',
    'العمولة',
    'تاريخ التحصيل',
    'تاريخ تقديم النتيجة',
    'السبب',
    'ملاحظات',
    'مقدم النتيجة',
    'نسخة الإيصال',
  ],
  [
    'V5-1',
    '000900',
    'COLLECTED',
    'GROSS',
    '400',
    '19.5',
    '2026-10-25',
    '2026-11-02',
    '',
    'مطابقة دون إضافة العمولة مرتين',
    'synthetic-01',
    '0',
  ],
  [
    'V5-2',
    '000901',
    'COLLECTED',
    'NET',
    '190',
    '10',
    '2026-10-25',
    '2026-11-02',
    '',
    'القيمة الرسمية غير محددة',
    'synthetic-01',
    '0',
  ],
  [
    'V5-3',
    '000902',
    'UNCOLLECTED',
    '',
    '',
    '',
    '2026-10-25',
    '2026-11-02',
    '',
    'لا يزال مفتوحاً',
    'synthetic-01',
    '0',
  ],
  [
    'V5-4',
    '000903',
    'CANCELLED',
    '',
    '',
    '',
    '2026-10-26',
    '2026-11-02',
    'طلب المتبرع الإلغاء',
    'إلغاء اصطناعي',
    'synthetic-01',
    '0',
  ],
  [
    'V5-5',
    '000904',
    'COLLECTED',
    'NET',
    '450',
    '20',
    '2026-10-26',
    '2026-11-02',
    '',
    'عجز اصطناعي',
    'synthetic-01',
    '0',
  ],
  [
    'V5-6',
    '000905',
    'COLLECTED',
    'NET',
    '500',
    '20',
    '2026-10-26',
    '2026-11-02',
    '',
    'زيادة اصطناعية',
    'synthetic-01',
    '0',
  ],
  [
    'V5-7',
    '009990',
    'COLLECTED',
    'NET',
    '285',
    '15',
    '2026-10-27',
    '2026-11-02',
    '',
    'رقم غير موجود',
    'synthetic-01',
    '0',
  ],
  [
    'V5-8',
    '000908',
    'COLLECTED',
    'GROSS',
    '500',
    '25',
    '2026-08-07',
    '2026-11-02',
    '',
    'حالة جاهزة للإقفال بعد استلام النقد والمراجعة',
    'synthetic-01',
    '0',
  ],
]);
await official.xlsx.writeFile(
  fileURLToPath(new URL('v5-official-register.xlsx', import.meta.url)),
);
await results.xlsx.writeFile(
  fileURLToPath(new URL('v5-incoming-results.xlsx', import.meta.url)),
);
