import { expect, test } from '@playwright/test';
import {
  expectLogin,
  login,
  mockAuthentication,
  mockAuthEnabled,
} from './auth-fixture';

test.use({
  channel: 'chromium',
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
});

test('renders the Arabic bundled mobile gate and keeps assigned work protected', async ({
  page,
}) => {
  const origin = 'http://127.0.0.1:4174';
  await page.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === origin)
      return route.continue();
    return route.abort();
  });
  if (mockAuthEnabled) await mockAuthentication(page);
  await page.goto(origin + '/#/assigned');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('main')).toHaveCSS('direction', 'rtl');
  await expect(
    page.getByRole('heading', { name: 'مساحة التحصيل' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'دفعات التحصيل' }),
  ).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  if (!mockAuthEnabled) {
    await expect(page.getByRole('status')).toContainText('لم يتم إعداد');
    return;
  }

  await expectLogin(page);
  await login(page, 'admin@example.invalid', 'synthetic-password');
  await expect(page.getByRole('alert')).toContainText('هذا الدور غير مصرح');
  await page.getByRole('button', { name: 'تسجيل الخروج' }).click();
  await expectLogin(page);
  await login(page, 'field@example.invalid', 'wrong-password');
  await expect(page.getByRole('alert')).toContainText('كلمة المرور غير صحيحة');
  await login(page, 'field@example.invalid', 'synthetic-password');
  await page.getByRole('link', { name: 'دفعات التحصيل' }).click();
  await page.getByRole('button', { name: 'دفعة اصطناعية' }).click();
  await expect(page.getByText('0007', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'تسجيل الخروج' }).click();
  await expectLogin(page);
  await expect(page.getByText('0007', { exact: true })).toHaveCount(0);
});
