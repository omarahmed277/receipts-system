import type { InstitutionRole } from './institution-model';

export interface LocalUser {
  username: string;
  display: string;
  email: string;
  role: InstitutionRole;
  active: boolean;
  created: string;
  lastLogin?: string;
  salt: string;
  digest: string;
  temporary: boolean;
}
const iterations = 600_000;
export const demonstration = [
  ['admin', 'مدير المؤسسة', 'ADMIN', 'Demo-Admin-2026'],
  ['accountant', 'المحاسب', 'ACCOUNTANT', 'Demo-Accounts-2026'],
  ['operations', 'مسؤول العمليات', 'OPERATIONS', 'Demo-Operations-2026'],
] as const;
const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
async function digest(password: string, salt: string) {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      iterations,
      salt: new TextEncoder().encode(salt),
    },
    material,
    256,
  );
  return hex(new Uint8Array(bits));
}
export async function changeSecret(
  user: LocalUser,
  password: string,
  temporary = false,
) {
  if (password.length < 12 || password.length > 128)
    throw new Error('استخدم كلمة مرور بين 12 و128 حرفاً.');
  const salt = hex(crypto.getRandomValues(new Uint8Array(24)));
  return { ...user, salt, digest: await digest(password, salt), temporary };
}
export async function localLogin(
  users: LocalUser[],
  username: string,
  password: string,
) {
  const user = users.find((u) => u.username === username.trim().toLowerCase());
  const candidate = await digest(
    password.slice(0, 129),
    user?.salt ?? 'unregistered-local-account',
  );
  if (!user?.active || candidate !== user.digest)
    throw new Error('تعذر تسجيل الدخول بهذه البيانات.');
  return user;
}
export function seedUsers() {
  return Promise.all(
    demonstration.map(([username, display, role, password]) =>
      changeSecret(
        {
          username,
          display,
          role,
          email: username + '@example.invalid',
          active: true,
          created: new Date().toISOString(),
          salt: '',
          digest: '',
          temporary: false,
        },
        password,
      ),
    ),
  );
}
