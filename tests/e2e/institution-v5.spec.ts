import { expect, test } from '@playwright/test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, mkdir, readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readWorkbook } from '../../apps/desktop/src/preview/workbooks';

const packaged = process.env.RECEIPT_PROTOTYPE_EXE;
const sample = (name: string) =>
  fileURLToPath(
    new URL('../../docs/prototype-samples/' + name, import.meta.url),
  );
test('institution V5 imports, reconciles, reviews, exports and restarts offline', async ({
  playwright,
}, testInfo) => {
  test.skip(
    !packaged || process.env.RECEIPT_V6_E2E === '1',
    'Requires the historical V5 executable.',
  );
  test.setTimeout(120_000);
  const profile = testInfo.outputPath('institution-profile');
  await mkdir(profile, { recursive: true });
  const legacy = process.env.RECEIPT_LEGACY_LEDGER;
  if (legacy)
    await copyFile(legacy, join(profile, 'receipt-prototype-v2.json'));
  const portFile = join(profile, 'DevToolsActivePort');
  let diagnostics = '';
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const launch = () => {
    diagnostics = '';
    const process = spawn(
      packaged!,
      [
        '--inspect=0',
        '--remote-debugging-port=0',
        '--user-data-dir=' + profile,
      ],
      { env, stdio: ['ignore', 'ignore', 'pipe'] },
    );
    process.stderr.on('data', (data: Buffer) => {
      diagnostics += data.toString();
    });
    return process;
  };
  let child = launch();
  async function connect() {
    let endpoint = '';
    await expect
      .poll(
        async () => {
          if (child.exitCode !== null)
            throw new Error('V5 exited ' + child.exitCode + ': ' + diagnostics);
          const [port, path] = (
            await readFile(portFile, 'utf8').catch(() => '')
          )
            .trim()
            .split(/\r?\n/);
          if (port && path) endpoint = 'ws://127.0.0.1:' + port + path;
          return Boolean(endpoint);
        },
        { timeout: 15000 },
      )
      .toBe(true);
    const browser = await playwright.chromium.connectOverCDP(endpoint);
    const context = browser.contexts()[0]!;
    return context.pages()[0] ?? (await context.waitForEvent('page'));
  }
  async function exitApp() {
    if (child.exitCode !== null) return;
    const exited = once(child, 'exit');
    child.kill();
    await exited;
  }
  try {
    let page = await connect();
    await expect(page).toHaveURL(/^file:/);
    await page.context().setOffline(true);
    await page.context().route(/^https?:\/\//, (route) => route.abort());
    const nav = () => page.getByRole('navigation', { name: 'التنقل الرئيسي' });
    const go = (name: string) =>
      nav().getByRole('button', { name, exact: true }).click();
    const role = (value: string) =>
      page
        .getByRole('combobox', { name: /الدور التجريبي/ })
        .selectOption(value);
    const month = (value: string) =>
      page.getByRole('combobox', { name: /^الشهر/ }).selectOption(value);
    const tab = (name: string) =>
      page
        .getByLabel('عروض الشهر')
        .getByRole('button', { name, exact: true })
        .click();
    const picture = async (name: string) => {
      if (process.env.RECEIPT_SCREENSHOTS !== '1') return;
      const dir = fileURLToPath(
        new URL('../../docs/prototype-v5-screenshots/', import.meta.url),
      );
      await mkdir(dir, { recursive: true });
      const dismiss = page.getByRole('button', { name: 'إخفاء الرسالة' });
      if (await dismiss.isVisible()) await dismiss.click();
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({
        path: join(dir, name + '.png'),
        animations: 'disabled',
      });
    };
    await expect(nav().getByRole('button')).toHaveCount(7);
    expect(
      await page
        .getByRole('combobox', { name: /الدور التجريبي/ })
        .locator('option')
        .allTextContents(),
    ).toEqual(['مدير المؤسسة', 'المحاسب', 'موظف المؤسسة']);
    await expect(
      page.getByText(/المشرفون|دفعات التحصيل|موعد نهائي/),
    ).toHaveCount(0);
    await go('الدفعات الشهرية');
    await expect(page.locator('.v5-months button')).toHaveCount(12);
    await page.getByRole('button', { name: /أكتوبر 2026/ }).click();
    await page.getByRole('button', { name: 'استيراد Excel الرسمي' }).click();
    await page
      .locator('input[type=file]')
      .setInputFiles(sample('v5-official-register.xlsx'));
    const worksheet = page.getByRole('combobox', { name: /ورقة العمل/ });
    await worksheet.selectOption({ label: 'مبلغ غير صالح' });
    await expect(page.getByText('مبلغ رسمي غير صالح')).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'تطبيق الاستيراد' }),
    ).toBeDisabled();
    await worksheet.selectOption({ label: 'أكتوبر 2026' });
    await page.getByRole('button', { name: 'تطبيق الاستيراد' }).click();
    await expect(page.getByText(/تم تطبيق جميع الصفوف/)).toBeVisible();
    await expect(page.getByText('رقم رسمي مستخدم').first()).toBeVisible();
    await worksheet.selectOption({ label: 'إضافة أكتوبر' });
    await page.getByRole('button', { name: 'تطبيق الاستيراد' }).click();
    await expect(
      page.getByRole('button', { name: '000907', exact: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: /أغسطس 2026/ }).click();
    await page.getByRole('button', { name: 'استيراد Excel الرسمي' }).click();
    await page
      .locator('input[type=file]')
      .setInputFiles(sample('v5-official-register.xlsx'));
    await worksheet.selectOption({ label: 'أغسطس 2026' });
    await page.getByRole('button', { name: 'تطبيق الاستيراد' }).click();
    await expect(
      page.getByRole('button', { name: '000908', exact: true }),
    ).toBeVisible();

    await go('الإعدادات');
    await page
      .getByText('أدوات اختبار النموذج · للتطوير فقط', { exact: true })
      .click();
    await page
      .locator('input[type=file]')
      .setInputFiles(sample('v5-incoming-results.xlsx'));
    await expect(page.getByRole('status')).toContainText('8 نتيجة جديدة');
    await page
      .locator('input[type=file]')
      .setInputFiles(sample('v5-incoming-results.xlsx'));
    await expect(page.getByRole('status')).toContainText('8 مكررة');
    await picture('07-settings');
    await go('جميع الإيصالات');
    await page.getByRole('textbox', { name: 'بحث' }).fill('000903');
    await page
      .getByRole('combobox', { name: /حالة الإيصال/ })
      .selectOption('CANCELLED');
    await expect(
      page.getByRole('cell', { name: 'طلب المتبرع الإلغاء', exact: true }),
    ).toBeVisible();
    await picture('03-all-receipts');
    await go('لوحة التحكم');
    await month('2026-10');
    await picture('01-dashboard');
    await go('الدفعات الشهرية');
    await picture('02-monthly-registers');
    await go('المطابقة المالية');
    await role('ACCOUNTANT');
    await expect(
      page.getByRole('row').filter({ hasText: '000900' }),
    ).toContainText('مطابق');
    await expect(
      page.getByRole('row').filter({ hasText: '000904' }),
    ).toContainText('عجز');
    await expect(
      page.getByRole('row').filter({ hasText: '000905' }),
    ).toContainText('زيادة');
    await expect(
      page.getByRole('row').filter({ hasText: '009990' }),
    ).toHaveCount(0);
    await page.getByRole('button', { name: '000904', exact: true }).click();
    await page
      .getByRole('textbox', { name: 'ملاحظة المحاسب' })
      .fill('تم فحص فرق التحصيل');
    await page.getByRole('button', { name: 'حفظ ملاحظة المحاسب' }).click();
    await expect(
      page.getByRole('cell', { name: 'تم فحص فرق التحصيل' }),
    ).toBeVisible();
    await picture('04-reconciliation');
    await go('الإيصالات غير المحددة');
    await expect(
      page.getByRole('row').filter({ hasText: '000901' }),
    ).toContainText('NOT_APPLICABLE');
    await month('2026-11');
    await expect(
      page.getByRole('row').filter({ hasText: '009990' }),
    ).toContainText('UNIDENTIFIED');
    await picture('05-unidentified');
    await go('التقارير والأرشيف');
    await month('2026-10');
    const exportPath = testInfo.outputPath('monthly-export.xlsx');
    const inspectorEndpoint =
      /Debugger listening on (ws:\/\/127\.0\.0\.1:[^\s]+)/.exec(
        diagnostics,
      )?.[1];
    expect(inspectorEndpoint).toBeTruthy();
    const inspector = new WebSocket(inspectorEndpoint!);
    await new Promise<void>((resolve, reject) => {
      inspector.addEventListener('error', reject, { once: true });
      inspector.addEventListener('open', () => resolve(), { once: true });
    });
    const response = await new Promise<unknown>((resolve) => {
      inspector.addEventListener(
        'message',
        (e) => resolve(JSON.parse(String(e.data))),
        { once: true },
      );
      inspector.send(
        JSON.stringify({
          id: 1,
          method: 'Runtime.evaluate',
          params: {
            expression: `(() => {
        const dialog=process.mainModule.require('electron').dialog;
        const original=dialog.showSaveDialog;
        dialog.showSaveDialog=async () => {
          dialog.showSaveDialog=original;
          return {canceled:false,filePath:${JSON.stringify(exportPath)}};
        };
        return true;
      })()`,
          },
        }),
      );
    });
    inspector.close();
    expect(response).toMatchObject({ result: { result: { value: true } } });
    await page.getByRole('button', { name: 'تصدير Excel الشهري' }).click();
    await expect(page.getByRole('status')).toContainText(
      'حُفظ المصنف الشهري بخمس أوراق',
    );
    const exported = await readWorkbook(
      new Uint8Array(await readFile(exportPath)),
    );
    expect(exported).toHaveLength(5);
    expect(exported[0]?.rows.find((r) => r[0] === '000901')?.[2]).toBe('');
    expect(exported[0]?.rows.find((r) => r[0] === '000902')?.[2]).toBe('0');
    await picture('06-reports-and-archive');
    await go('الدفعات الشهرية');
    await tab('ملخص الحسابات والتقفيل');
    await page
      .getByRole('textbox', { name: 'ملاحظة المراجعة' })
      .fill('راجعنا الشهر مع بقاء إيصالات مفتوحة');
    await page.getByRole('button', { name: 'إتمام المراجعة الشهرية' }).click();
    await expect(
      page.getByText('راجعنا الشهر مع بقاء إيصالات مفتوحة'),
    ).toBeVisible();
    await role('ADMIN');
    await expect(
      page.getByRole('button', { name: 'إقفال الشهر نهائياً' }),
    ).toBeDisabled();
    await page.getByRole('button', { name: /أغسطس 2026/ }).click();
    await tab('ملخص الحسابات والتقفيل');
    await page
      .getByRole('textbox', { name: 'المبلغ', exact: true })
      .fill('475');
    await page
      .getByRole('textbox', { name: 'مرجع الاستلام' })
      .fill('نقد اصطناعي 475');
    await page.getByRole('button', { name: 'تسجيل استلام نقد' }).click();
    await role('ACCOUNTANT');
    await page
      .getByRole('textbox', { name: 'ملاحظة المراجعة' })
      .fill('المطابقة والاستلام مكتملان');
    await page.getByRole('button', { name: 'إتمام المراجعة الشهرية' }).click();
    await role('ADMIN');
    await page.getByRole('button', { name: 'إقفال الشهر نهائياً' }).click();
    await page.getByRole('button', { name: 'تأكيد الإقفال' }).click();
    await expect(page.getByText('مقفل نهائياً', { exact: true })).toBeVisible();
    await exitApp();
    await unlink(portFile).catch(() => undefined);
    child = launch();
    page = await connect();
    await go('الدفعات الشهرية');
    await page.getByRole('button', { name: /أغسطس 2026/ }).click();
    await tab('ملخص الحسابات والتقفيل');
    await expect(page.getByText('مقفل نهائياً', { exact: true })).toBeVisible();
    await expect(page.getByText('نقد اصطناعي 475')).toBeVisible();
  } finally {
    await exitApp();
  }
});
