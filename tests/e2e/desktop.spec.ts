import { expect, test, type Browser } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdir, readFile, unlink } from 'node:fs/promises';
import { once } from 'node:events';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  expectLogin,
  login,
  mockAuthentication,
  mockAuthEnabled,
} from './auth-fixture';

const desktop = fileURLToPath(new URL('../../apps/desktop/', import.meta.url));
const desktopRequire = createRequire(
  new URL('../../apps/desktop/package.json', import.meta.url),
);

test('loads the bundled RTL dashboard and limits Electron privileges', async ({
  playwright,
}, testInfo) => {
  const preview = process.env.RECEIPT_PREVIEW_E2E === '1';
  test.skip(preview, 'The institution V5 preview has its own native suite.');
  if (preview) test.setTimeout(120_000);
  const packaged = preview
    ? process.env.RECEIPT_PROTOTYPE_EXE
    : process.env.RECEIPT_PACKAGED_EXE;
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const profile = testInfo.outputPath('electron-profile');
  await mkdir(profile, { recursive: true });
  const launch = () =>
    spawn(
      packaged ?? (desktopRequire('electron') as string),
      [
        '--remote-debugging-port=0',
        `--user-data-dir=${profile}`,
        ...(packaged ? [] : [desktop]),
        ...(preview && !packaged ? ['--renderer-dev', '--preview-data'] : []),
      ],
      { cwd: desktop, env, stdio: 'ignore' },
    );
  let child = launch();
  let startupError: Error | undefined;
  child.on('error', (error) => {
    startupError = error;
  });
  let browser: Browser | undefined;
  async function connect() {
    let endpoint = '';
    await expect
      .poll(
        async () => {
          if (startupError) throw startupError;
          if (child.exitCode !== null)
            throw new Error(`Electron exited with ${child.exitCode}`);
          const contents = await readFile(
            join(profile, 'DevToolsActivePort'),
            'utf8',
          ).catch(() => '');
          const [port, path] = contents.trim().split(/\r?\n/);
          if (port && path) endpoint = `ws://127.0.0.1:${port}${path}`;
          return Boolean(endpoint);
        },
        { timeout: 10000 },
      )
      .toBe(true);
    return playwright.chromium.connectOverCDP(endpoint);
  }
  try {
    browser = await connect();
    const context = browser.contexts()[0];
    if (!context) throw new Error('Missing Electron browser context');
    const page = context.pages()[0] ?? (await context.waitForEvent('page'));
    if (preview) {
      page.setDefaultTimeout(8000);
      if (packaged) {
        await expect(page).toHaveURL(/^file:/);
        await context.route(/^https?:\/\//, (route) => route.abort());
        await context.setOffline(true);
      }
      await page.getByRole('button', { name: 'دخول النموذج' }).click();
      await expect(
        page.getByRole('heading', { name: 'لوحة التحصيل' }),
      ).toBeVisible();
      await expect(
        page.getByText('بيانات اصطناعية · وضع المعاينة'),
      ).toBeVisible();
      const role = page.getByLabel('الدور التجريبي');
      await page.getByRole('link', { name: 'الاستلام', exact: true }).click();
      await role.selectOption('RECEIVER');
      await page.getByLabel('اسم الدافع').fill('Synthetic test payer');
      await page.getByLabel('المبلغ المستلم').fill('525');
      await page.getByRole('button', { name: 'تسجيل دفعة نقدية' }).click();
      await expect(page.getByText('Synthetic test payer')).toBeVisible();
      await page
        .getByRole('row')
        .filter({ hasText: '000146' })
        .getByRole('button', { name: 'تأكيد استلام الأصل' })
        .click();
      await page
        .getByRole('link', { name: 'المراجعة المالية', exact: true })
        .click();
      await role.selectOption('ACCOUNTANT');
      await page
        .getByRole('button', { name: 'تأكيد الدفعة', exact: true })
        .click();
      await page.getByRole('button', { name: 'تسجيل مراجعة المحاسب' }).click();
      await page.getByRole('link', { name: 'الاعتماد', exact: true }).click();
      await role.selectOption('ADMIN');
      await expect(
        page.getByText('جاهز للاعتماد', { exact: true }),
      ).toBeVisible();
      await page
        .getByRole('button', { name: 'اعتماد التقرير', exact: true })
        .click();
      await page.getByLabel('سبب إعادة الفتح').fill('Synthetic correction');
      await page
        .getByRole('button', { name: 'إعادة فتح التقرير', exact: true })
        .click();
      await page
        .getByRole('button', { name: 'إعادة إرسال نسخة التصحيح' })
        .click();
      await expect(
        page.getByText('يلزم اعتماد مراجعة المحاسب الحالية'),
      ).toBeVisible();
      await page.evaluate(() => {
        window.location.hash = '/receipts';
      });
      await expect(
        page.getByRole('heading', { name: 'دليل الإيصالات' }),
      ).toBeVisible();
      await role.selectOption('OPERATIONS');
      await page.locator('select[name=outcome]').selectOption('COLLECTED');
      await page.getByLabel('إجمالي التحصيل الفعلي (للمحصّل)').fill('100');
      await page.getByRole('button', { name: 'تسجيل النتيجة' }).click();
      await expect(page.getByRole('alert')).toContainText('كامل المبلغ الرسمي');
      await page.getByLabel('إجمالي التحصيل الفعلي (للمحصّل)').fill('800');
      await page.getByRole('button', { name: 'تسجيل النتيجة' }).click();
      await page
        .getByRole('link', { name: 'دفعات التحصيل', exact: true })
        .click();
      await page.getByRole('checkbox', { name: /000147/ }).check();
      await page
        .getByRole('button', { name: 'إرسال الإيصالات المحددة' })
        .click();
      await expect(page.getByRole('status')).toContainText('تم تسجيل العملية');
      for (const [path, heading] of [
        ['/batches', 'إدارة الدفعات'],
        ['/receipts', 'دليل الإيصالات'],
        ['/reports', 'نسخ التقارير'],
        ['/history', 'سجل العمليات'],
        ['/settings', 'إعدادات المعاينة'],
      ] as const) {
        await page.evaluate((route) => {
          window.location.hash = route;
        }, path);
        await expect(
          page.getByRole('heading', { name: heading, exact: true }),
        ).toBeVisible();
      }

      const route = async (path: string) =>
        page.evaluate((p) => {
          window.location.hash = p;
        }, path);
      await role.selectOption('ADMIN');
      await route('/supervisors');
      await page.getByLabel('الاسم الاصطناعي').fill('مشرف تجربة الاختبار');
      await page.getByRole('button', { name: 'إضافة إلى الدليل' }).click();
      await expect(
        page.getByRole('cell', { name: 'مشرف تجربة الاختبار', exact: true }),
      ).toBeVisible();
      await route('/collectors');
      await page.getByLabel('الاسم الاصطناعي').fill('محصّل تجربة الاختبار');
      await page
        .locator('select[name=supervisor]')
        .selectOption({ label: 'مشرف تجربة الاختبار' });
      await page.getByRole('button', { name: 'إضافة إلى الدليل' }).click();
      await expect(
        page.getByRole('cell', { name: 'محصّل تجربة الاختبار', exact: true }),
      ).toBeVisible();
      await route('/import');
      await page
        .locator('input[type=file]')
        .setInputFiles(
          fileURLToPath(
            new URL(
              '../../docs/prototype-samples/official-receipts.xlsx',
              import.meta.url,
            ),
          ),
        );
      await expect(
        page.getByRole('cell', { name: '000900', exact: true }),
      ).toBeVisible();
      const screenshots = process.env.RECEIPT_SCREENSHOTS === '1';
      const amendmentShots = fileURLToPath(
        new URL('../../docs/prototype-screenshots/', import.meta.url),
      );
      if (screenshots) {
        await mkdir(amendmentShots, { recursive: true });
        await page.screenshot({
          path: join(amendmentShots, '29-official-excel-import.png'),
        });
      }
      const worksheet = page.getByLabel(/ورقة العمل/);
      await worksheet.selectOption({ label: 'مبلغ غير صالح' });
      await expect(page.getByText('مبلغ رسمي غير صالح')).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'تطبيق الاستيراد' }),
      ).toBeDisabled();
      await worksheet.selectOption({ label: 'الإيصالات' });
      await page.getByLabel('اسم الدفعة').fill('دفعة تحقق Excel');
      await page.getByRole('button', { name: 'تطبيق الاستيراد' }).click();
      await expect(
        page.getByText('تم تطبيق جميع الصفوف', { exact: false }),
      ).toBeVisible();
      await route('/assignments');
      await page.locator('select[name=receipt]').selectOption('000900');
      await page
        .locator('select[name=person]')
        .selectOption({ label: 'محصّل تجربة الاختبار' });
      await page
        .getByRole('button', { name: 'إسناد الإيصال', exact: true })
        .click();
      await route('/commissions');
      await page
        .locator('select[name=collector]')
        .selectOption({ label: 'محصّل تجربة الاختبار' });
      await page.locator('input[name=value]').fill('5');
      await page.getByRole('button', { name: 'حفظ نسخة قاعدة' }).click();
      await role.selectOption('COLLECTOR');
      await page
        .getByLabel('هوية المحاكاة')
        .selectOption({ label: 'محصّل تجربة الاختبار' });
      await page.locator('select[name=outcome]').selectOption('COLLECTED');
      await page.locator('select[name=selectedReceipt]').selectOption('000900');
      await page.getByLabel('إجمالي التحصيل الفعلي (للمحصّل)').fill('1250.50');
      await page.getByRole('button', { name: 'تسجيل النتيجة' }).click();
      await expect(page.getByRole('status')).toContainText('تم تسجيل العملية');
      await route('/batches');
      await page
        .locator('select[name=activeBatch]')
        .selectOption({ label: 'دفعة تحقق Excel' });
      await page.getByRole('checkbox', { name: /000900/ }).check();
      await page
        .getByRole('button', { name: 'إرسال الإيصالات المحددة' })
        .click();
      await expect(page.getByRole('status')).toContainText('تم تسجيل العملية');
      await role.selectOption('ADMIN');
      await route('/assignments');
      for (const number of ['000901', '000903']) {
        await page.locator('select[name=receipt]').selectOption(number);
        await page.locator('select[name=person]').selectOption('C-1');
        await page
          .getByRole('button', { name: 'إسناد الإيصال', exact: true })
          .click();
      }
      await role.selectOption('COLLECTOR');
      await page.getByLabel('هوية المحاكاة').selectOption('C-1');
      await route('/import');
      await page.getByLabel('نوع الاستيراد').selectOption('results');
      await page
        .locator('input[type=file]')
        .setInputFiles(
          fileURLToPath(
            new URL(
              '../../docs/prototype-samples/collection-results.xlsx',
              import.meta.url,
            ),
          ),
        );
      await page.getByRole('button', { name: 'تطبيق الاستيراد' }).click();
      await expect(
        page.getByText('تم تطبيق جميع الصفوف', { exact: false }),
      ).toBeVisible();
      await role.selectOption('ACCOUNTANT');
      await route('/unidentified');
      await expect(
        page.getByRole('cell', { name: 'UNKNOWN_RECEIPT_NUMBER', exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole('cell', {
          name: 'UNSPECIFIED_EXPECTED_AMOUNT',
          exact: true,
        }),
      ).toBeVisible();
      await page.getByRole('button', { name: '009999', exact: true }).click();
      await expect(
        page.getByText(/الرقم غير موجود في السجل/).first(),
      ).toBeVisible();
      await page.getByLabel('ملاحظة المراجعة').fill('مراجعة اختبار');
      await page.getByRole('button', { name: 'حفظ المراجعة' }).click();
      await expect(
        page.getByText('مراجعة اختبار', { exact: true }),
      ).toBeVisible();
      if (screenshots)
        await page.screenshot({
          path: join(amendmentShots, '32-unidentified-receipts.png'),
        });
      await route('/receipts');
      await page
        .getByRole('combobox', { name: /^الشهر/ })
        .selectOption('2026-09');
      await expect(
        page.getByRole('button', { name: '000901', exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: '009999', exact: true }),
      ).toHaveCount(0);
      if (screenshots)
        await page.screenshot({
          path: join(amendmentShots, '28-monthly-register.png'),
        });
      await page.getByRole('combobox', { name: /^الشهر/ }).selectOption('');
      await page
        .getByRole('combobox', { name: /^نتيجة الإيصال/ })
        .selectOption('CANCELLED');
      await page.getByLabel('البحث برقم الإيصال أو المكلّف').fill('000903');
      await expect(page.getByText(/إلغاء تجريبي/)).toBeVisible();
      if (screenshots)
        await page.screenshot({
          path: join(amendmentShots, '30-receipt-status-filters.png'),
        });
      await page.getByLabel('البحث برقم الإيصال أو المكلّف').fill('');
      await route('/reconciliation');
      await expect(
        page.getByRole('button', { name: 'الإيصالات المطابقة' }),
      ).toBeVisible();
      if (screenshots) {
        await page.screenshot({
          path: join(amendmentShots, '33-accountant-workspace.png'),
        });
        await page
          .getByRole('button', { name: 'الإيصالات غير المطابقة' })
          .click();
        await page.screenshot({
          path: join(amendmentShots, '31-financial-reconciliation.png'),
        });
      }
      await route('/monthly-export');
      await expect(
        page.getByRole('cell', { name: 'التسويات والتقفيل' }),
      ).toBeVisible();
      if (screenshots)
        await page.screenshot({
          path: join(amendmentShots, '34-monthly-export.png'),
        });
      await page.reload();
      await page.getByRole('button', { name: 'دخول النموذج' }).click();
      await route('/receipts');
      await page.getByLabel('البحث برقم الإيصال أو المكلّف').fill('000900');
      await expect(
        page.getByRole('row').filter({ hasText: '000900' }),
      ).toContainText('محصّل تجربة الاختبار');
      if (process.env.RECEIPT_SCREENSHOTS === '1') {
        await page.getByLabel('البحث برقم الإيصال أو المكلّف').fill('');
        const output = fileURLToPath(
          new URL('../../docs/prototype-screenshots/', import.meta.url),
        );
        await mkdir(output, { recursive: true });
        for (const [path, filename] of [
          ['/', '01-dashboard'],
          ['/notifications', '02-notifications'],
          ['/batches', '03-batches'],
          ['/import', '04-workbook'],
          ['/receipts', '05-receipts'],
          ['/receipt-detail', '06-receipt-detail'],
          ['/collectors', '07-collectors'],
          ['/supervisors', '08-supervisors'],
          ['/assignments', '09-assignments'],
          ['/monitor', '10-monitoring'],
          ['/custody', '11-custody'],
          ['/receiving', '12-receiving'],
          ['/commissions', '13-commission'],
          ['/settlements', '14-settlements'],
          ['/accounting', '15-accountant'],
          ['/reconciliation', '16-reconciliation'],
          ['/approval', '17-approval'],
          ['/closure', '18-closure'],
          ['/reports', '19-operational-reports'],
          ['/financial-reports', '20-financial-reports'],
          ['/archive', '21-archive'],
          ['/users', '22-users'],
          ['/history', '23-audit'],
          ['/sync', '24-sync'],
          ['/google', '25-google'],
          ['/backup', '26-backup'],
          ['/settings', '27-settings'],
        ] as const) {
          await route(path);
          await expect
            .poll(() => page.evaluate(() => window.location.hash))
            .toBe('#' + path);
          await expect(
            page.locator('aside nav a[aria-current=page]'),
          ).toHaveAttribute('href', '#' + path);
          await page.screenshot({
            path: join(output, filename + '.png'),
            animations: 'disabled',
          });
        }
        await page.getByRole('button', { name: 'خروج', exact: true }).click();
        await page.screenshot({
          path: join(output, '00-login.png'),
          animations: 'disabled',
        });
      }

      const ledger = await readFile(
        join(profile, 'receipt-prototype-v2.json'),
        'utf8',
      );
      expect(ledger).toContain('دفعة تحقق Excel');
      const saved = (
        JSON.parse(ledger) as {
          model: {
            sources: Record<string, { name: string; bytes: string }>;
            unidentified: { number: string }[];
          };
        }
      ).model;
      expect(saved.unidentified.some((item) => item.number === '009999')).toBe(
        true,
      );
      const source = Object.values(saved.sources).find(
        (item) => item.name === 'official-receipts.xlsx',
      );
      expect(source?.bytes).toBe(
        (
          await readFile(
            new URL(
              '../../docs/prototype-samples/official-receipts.xlsx',
              import.meta.url,
            ),
          )
        ).toString('base64'),
      );
      const exited = once(child, 'exit');
      child.kill();
      await exited;
      await unlink(join(profile, 'DevToolsActivePort')).catch(() => undefined);
      child = launch();
      child.on('error', (error) => {
        startupError = error;
      });
      browser = await connect();
      const resumed = browser.contexts()[0];
      if (!resumed)
        throw new Error('Missing restarted Electron browser context');
      const restarted =
        resumed.pages()[0] ?? (await resumed.waitForEvent('page'));
      await restarted.getByRole('button', { name: 'دخول النموذج' }).click();
      await restarted.evaluate(() => {
        window.location.hash = '/batches';
      });
      await expect(
        restarted.getByRole('cell', { name: 'دفعة تحقق Excel', exact: true }),
      ).toBeVisible();
      await restarted.evaluate(() => {
        window.location.hash = '/unidentified';
      });
      await restarted
        .getByRole('button', { name: '009999', exact: true })
        .click();
      await expect(
        restarted.getByText('مراجعة اختبار', { exact: true }),
      ).toBeVisible();
      return;
    }
    await expect(page).toHaveURL(/^file:/);
    await page.context().route(/^https?:\/\//, (route) => route.abort());
    await page.context().setOffline(true);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(
      page.getByRole('heading', { name: 'إدارة الإيصالات' }),
    ).toBeVisible();
    if (mockAuthEnabled) await expectLogin(page);
    else await expect(page.getByRole('status')).toContainText('لم يتم إعداد');
    const bridge = await page.evaluate(async () => {
      const renderer = globalThis as typeof globalThis & {
        receiptDesktop: { getVersion(): Promise<string> };
        require?: unknown;
      };
      const popup = window.open('https://example.invalid');
      const imageBlocked = await new Promise<boolean>((resolve) => {
        const img = new Image();
        img.onload = () => resolve(false);
        img.onerror = () => resolve(true);
        img.src =
          'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
      });
      return {
        methods: Object.keys(renderer.receiptDesktop),
        version: await renderer.receiptDesktop.getVersion(),
        hasRequire: typeof renderer.require !== 'undefined',
        popupBlocked: popup === null,
        imageBlocked,
      };
    });
    expect(bridge).toEqual({
      methods: ['getVersion'],
      version: '0.0.0',
      hasRequire: false,
      popupBlocked: true,
      imageBlocked: true,
    });
    if (mockAuthEnabled) {
      await page.context().setOffline(false);
      await mockAuthentication(page);
      await login(page, 'field@example.invalid', 'synthetic-password');
      await expect(page.getByRole('alert')).toContainText('هذا الدور غير مصرح');
      await page.getByRole('button', { name: 'تسجيل الخروج' }).click();
      await expectLogin(page);
      await login(page, 'admin@example.invalid', 'wrong-password');
      await expect(page.getByRole('alert')).toContainText(
        'كلمة المرور غير صحيحة',
      );
      await login(page, 'admin@example.invalid', 'synthetic-password');
      await expect(
        page.getByRole('heading', { name: 'لوحة المؤسسة' }),
      ).toBeVisible();
      await page.getByRole('link', { name: 'المراجعة المالية' }).click();
      await expect(
        page.getByRole('heading', { name: 'المراجعة المالية' }),
      ).toBeVisible();
      await page.getByRole('button', { name: 'تسجيل الخروج' }).click();
      await expectLogin(page);
      await expect(
        page.getByRole('heading', { name: 'المراجعة المالية' }),
      ).toHaveCount(0);
    }
    const before = page.url();
    await page.evaluate(() => {
      location.href = 'https://example.invalid';
    });
    await expect.poll(() => page.evaluate(() => location.href)).toBe(before);
  } finally {
    try {
      if (!preview) await browser?.close();
    } finally {
      if (!child.killed) child.kill();
    }
  }
});
