import { expect, type Page } from '@playwright/test';

export const mockAuthEnabled = process.env.RECEIPT_E2E_AUTH === '1';
const userId = '20000000-0000-4000-8000-000000000001';
const organizationId = '10000000-0000-4000-8000-000000000001';
const batchId = '40000000-0000-4000-8000-000000000001';

export async function mockAuthentication(page: Page) {
  let role = 'ADMIN';
  await page.route('http://127.0.0.1:54321/**', async (route) => {
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET,POST,OPTIONS',
      'access-control-allow-headers': '*',
    };
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers });
      return;
    }
    if (path === '/auth/v1/token') {
      const input = route.request().postDataJSON() as {
        email: string;
        password: string;
      };
      if (input.password !== 'synthetic-password') {
        await route.fulfill({
          status: 400,
          headers,
          json: { error_code: 'invalid_credentials', msg: 'Invalid login' },
        });
        return;
      }
      role = input.email.startsWith('field') ? 'COLLECTOR' : 'ADMIN';
      const payload = Buffer.from(
        JSON.stringify({
          exp: Math.floor(Date.now() / 1000) + 3600,
          sub: userId,
          session_id: userId,
        }),
      ).toString('base64url');
      await route.fulfill({
        headers,
        json: {
          access_token: `eyJhbGciOiJIUzI1NiJ9.${payload}.c3ludGhldGlj`,
          refresh_token: 'synthetic-refresh',
          expires_in: 3600,
          token_type: 'bearer',
          user: {
            id: userId,
            email: input.email,
            aud: 'authenticated',
            app_metadata: {},
            user_metadata: {},
            created_at: '2026-12-04T00:00:00Z',
          },
        },
      });
    } else if (path === '/rest/v1/rpc/get_current_user_context') {
      await route.fulfill({
        headers,
        json: {
          user_id: userId,
          organization_id: organizationId,
          display_name: 'حساب اصطناعي',
          role,
          permissions:
            role === 'ADMIN'
              ? ['finance.read']
              : ['assigned.read', 'collection.edit'],
        },
      });
    } else if (path === '/rest/v1/rpc/get_assigned_batches') {
      await route.fulfill({
        headers,
        json: [{ id: batchId, label: 'دفعة اصطناعية' }],
      });
    } else if (path === '/rest/v1/rpc/get_assigned_receipts') {
      await route.fulfill({
        headers,
        json: [
          {
            receipt_id: 'synthetic-receipt',
            original_number: '0007',
            locked: false,
          },
        ],
      });
    } else if (path === '/auth/v1/logout') {
      await route.fulfill({ status: 204, headers });
    } else {
      await route.abort();
    }
  });
}

export async function login(page: Page, email: string, password: string) {
  await page.getByLabel('البريد الإلكتروني').fill(email);
  await page.getByLabel('كلمة المرور').fill(password);
  await page.getByRole('button', { name: 'دخول', exact: true }).click();
}

export async function expectLogin(page: Page) {
  await expect(
    page.getByRole('heading', { name: 'تسجيل الدخول' }),
  ).toBeVisible();
}
