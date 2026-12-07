import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { fixtures } from '../../apps/desktop/src/preview/model';
import { encode } from '../../apps/desktop/src/preview/storage';
import {
  readWorkbook,
  workbookBytes,
} from '../../apps/desktop/src/preview/workbooks';

test('V6 native offline sign-in, treasury and role separation', async ({
  playwright,
}, info) => {
  const exe = process.env.RECEIPT_PROTOTYPE_EXE;
  test.skip(!exe || process.env.RECEIPT_V6_E2E !== '1');
  const profile = info.outputPath('windows-profile');
  await mkdir(profile, { recursive: true });
  const old = encode(fixtures('2026-12-07'));
  await writeFile(join(profile, 'receipt-prototype-v2.json'), old);
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  let diagnostics = '';
  const child = spawn(
    exe!,
    ['--inspect=0', '--remote-debugging-port=0', '--user-data-dir=' + profile],
    { env, stdio: ['ignore', 'ignore', 'pipe'] },
  );
  child.stderr.on('data', (buffer: Buffer) => {
    diagnostics += buffer.toString();
  });
  try {
    let endpoint = '';
    await expect
      .poll(
        async () => {
          if (child.exitCode !== null)
            throw new Error('Electron exited: ' + child.exitCode);
          const [port, path] = (
            await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(
              () => '',
            )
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
    const ctx = browser.contexts()[0]!;
    const page = ctx.pages()[0] ?? (await ctx.waitForEvent('page'));
    await ctx.setOffline(true);
    await expect(page).toHaveURL(/^file:/);
    const login = async (username: string, password: string) => {
      await page
        .getByRole('textbox', { name: 'اسم المستخدم', exact: true })
        .fill(username);
      await page.getByLabel('كلمة المرور', { exact: true }).fill(password);
      await page
        .getByRole('button', { name: 'تسجيل الدخول', exact: true })
        .click();
    };
    await login('admin', 'invalid');
    await expect(page.getByRole('alert')).toContainText('تعذر');
    await login('admin', 'Demo-Admin-2026');
    await expect(
      page.getByRole('button', { name: 'تسجيل الخروج' }),
    ).toBeVisible();
    expect(
      await readFile(
        join(profile, 'receipt-prototype-v2.json.pre-v6.bak'),
        'utf8',
      ),
    ).toBe(old);
    await page.screenshot({ path: info.outputPath('dashboard.png') });
    const workbook = await workbookBytes([
      {
        name: 'اختبار',
        rows: [
          ['رقم الايصال', 'اسم المتبرع', 'المبلغ', 'العنوان', 'تاريخ تسليمة'],
          ['0009910', 'حالة تجريبية', null, '', '2026-10-02'],
          ['0009911', 'حالة تجريبية', '0', '', '2026-11-03'],
        ],
      },
    ]);
    await page
      .getByRole('button', { name: 'استيراد Excel الرسمي', exact: true })
      .click();
    await page.locator('input[type=file]').setInputFiles({
      name: 'v6-register.xlsx',
      mimeType:
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: Buffer.from(workbook),
    });
    await expect(page.getByText(/2026-10 \(1\).*2026-11 \(1\)/)).toBeVisible();
    await page.getByRole('button', { name: 'تطبيق الاستيراد' }).click();
    await expect
      .poll(async () => {
        const { model } = JSON.parse(
          await readFile(join(profile, 'receipt-prototype-v2.json'), 'utf8'),
        );
        return model.receipts
          .filter((r: { number: string }) =>
            ['0009910', '0009911'].includes(r.number),
          )
          .map((r: { batch: string; expected: string | null }) => [
            r.batch,
            r.expected,
          ]);
      })
      .toEqual([
        ['MONTH-2026-10', null],
        ['MONTH-2026-11', '0'],
      ]);
    await page
      .getByRole('button', { name: 'الخزائن والحسابات', exact: true })
      .click();
    const accountForm = page.locator('form').filter({
      has: page.getByRole('button', { name: 'إضافة حساب', exact: true }),
    });
    await accountForm.getByLabel('اسم الحساب').fill('خزينة اختبار');
    await accountForm.getByLabel('المبلغ بالجنيه').fill('150');
    await accountForm
      .getByRole('button', { name: 'إضافة حساب', exact: true })
      .click();
    await expect(
      page.getByRole('cell', { name: 'خزينة اختبار', exact: true }),
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath('treasury.png') });
    await accountForm.getByLabel('اسم الحساب').fill('محفظة اختبار');
    await accountForm.getByLabel('المبلغ بالجنيه').fill('0');
    await accountForm
      .getByRole('button', { name: 'إضافة حساب', exact: true })
      .click();
    await expect(
      page.getByRole('cell', { name: 'محفظة اختبار', exact: true }),
    ).toBeVisible();
    const transfer = page.locator('form').filter({
      has: page.getByRole('button', { name: 'تسجيل التحويل', exact: true }),
    });
    await transfer
      .getByLabel('من حساب')
      .selectOption({ label: 'خزينة اختبار' });
    await transfer
      .getByLabel('إلى حساب')
      .selectOption({ label: 'محفظة اختبار' });
    await transfer.getByLabel('المبلغ بالجنيه').fill('23.45');
    await transfer.getByLabel('مرجع فريد').fill('V6-SYNTHETIC-TRANSFER');
    await transfer
      .getByRole('button', { name: 'تسجيل التحويل', exact: true })
      .click();
    await expect(page.getByRole('status')).toContainText('تم الحفظ');
    await page
      .getByRole('button', { name: 'التقارير المالية', exact: true })
      .click();
    await expect(
      page.getByRole('cell', { name: 'V6-SYNTHETIC-TRANSFER', exact: true }),
    ).toBeVisible();
    const debuggerUrl =
      /Debugger listening on (ws:\/\/127\.0\.0\.1:[^\s]+)/.exec(
        diagnostics,
      )?.[1];
    expect(debuggerUrl).toBeTruthy();
    for (const [extension, label] of [
      ['xlsx', 'تصدير Excel'],
      ['pdf', 'حفظ PDF'],
    ] as const) {
      const output = info.outputPath('v6-financial-report.' + extension);
      const inspector = new WebSocket(debuggerUrl!);
      await new Promise<void>((resolve, reject) => {
        inspector.addEventListener('open', () => resolve(), { once: true });
        inspector.addEventListener('error', reject, { once: true });
      });
      const response = await new Promise<unknown>((resolve) => {
        inspector.addEventListener(
          'message',
          (event) => resolve(JSON.parse(String(event.data))),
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
            return {canceled:false,filePath:${JSON.stringify(output)}};
          };
          return true;
        })()`,
            },
          }),
        );
      });
      inspector.close();
      expect(response).toMatchObject({ result: { result: { value: true } } });
      await page.getByRole('button', { name: label, exact: true }).click();
      await expect
        .poll(
          async () =>
            (await readFile(output).catch(() => Buffer.alloc(0))).byteLength,
        )
        .toBeGreaterThan(100);
      const bytes = await readFile(output);
      if (extension === 'xlsx')
        expect(
          (await readWorkbook(new Uint8Array(bytes)))[0]?.rows[1],
        ).toContain('V6-SYNTHETIC-TRANSFER');
      else expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    }
    await page.screenshot({ path: info.outputPath('reports.png') });
    await page
      .getByRole('button', { name: 'تسجيل الخروج', exact: true })
      .click();
    await login('accountant', 'Demo-Accounts-2026');
    await expect(
      page.getByRole('button', { name: 'المستخدمون والصلاحيات', exact: true }),
    ).toHaveCount(0);
    await page
      .getByRole('button', { name: 'تسجيل الخروج', exact: true })
      .click();
    await login('operations', 'Demo-Operations-2026');
    await expect(
      page.getByRole('button', { name: 'الدفعات الشهرية', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'الخزائن والحسابات', exact: true }),
    ).toHaveCount(0);
    await page.screenshot({ path: info.outputPath('operations.png') });
  } finally {
    if (child.exitCode === null) {
      const done = once(child, 'exit');
      child.kill();
      await done;
    }
  }
});
