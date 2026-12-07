import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(
  new URL('../../apps/desktop/package.json', import.meta.url),
);
const { Workbook } = require('exceljs');
const path = (name) => fileURLToPath(new URL(name, import.meta.url));

const prior = new Workbook();
await prior.xlsx.readFile(path('v5-official-register.xlsx'));
const workbook = new Workbook();
const sheet = workbook.addWorksheet('سجل اصطناعي متعدد الشهور', {
  views: [{ rightToLeft: true }],
});
sheet.addRow([
  'رقم الايصال',
  'اسم المتبرع',
  'المبلغ',
  'العنوان',
  'تاريخ تسليمة',
]);
for (const name of ['أكتوبر 2026', 'إضافة أكتوبر', 'أغسطس 2026']) {
  prior.getWorksheet(name).eachRow((row, index) => {
    if (index > 1) sheet.addRow(row.values.slice(1));
  });
}
sheet.getRow(1).font = { bold: true };
sheet.columns.forEach((column) => {
  column.width = 24;
});
await workbook.xlsx.writeFile(path('v6-official-register.xlsx'));
