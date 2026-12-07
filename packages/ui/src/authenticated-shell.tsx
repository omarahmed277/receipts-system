import { useEffect, useState, type FormEvent } from 'react';
import { HashRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import {
  AuthenticationError,
  type Authentication,
} from '@receipts/authentication';
import type {
  AssignedBatch,
  AssignedReceipt,
  UserContext,
} from '@receipts/shared-types';

type Platform = 'desktop' | 'mobile';
const roles = {
  ADMIN: 'مدير المؤسسة',
  EMPLOYEE: 'موظف',
  ACCOUNTANT: 'محاسب',
  SUPERVISOR: 'مشرف التحصيل',
  COLLECTOR: 'محصّل',
};
function message(error: unknown): string {
  switch (error instanceof AuthenticationError ? error.problem : 'service') {
    case 'credentials':
      return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
    case 'connection':
      return 'تعذّر الاتصال بالخادم المحلي. تحقق من الاتصال وحاول مرة أخرى.';
    case 'unauthorized':
      return 'هذا الحساب غير متاح أو غير مصرح له بالدخول.';
    default:
      return 'تعذّر إكمال الطلب. حاول مرة أخرى.';
  }
}
function allowed(context: UserContext, platform: Platform) {
  const fieldRole =
    context.role === 'COLLECTOR' || context.role === 'SUPERVISOR';
  return platform === 'mobile'
    ? fieldRole && context.permissions.includes('assigned.read')
    : !fieldRole;
}

function AssignedWork({ auth }: { auth: Authentication }) {
  const [batches, setBatches] = useState<AssignedBatch[]>([]);
  const [receipts, setReceipts] = useState<AssignedReceipt[]>([]);
  const [selected, setSelected] = useState('');
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  useEffect(() => {
    let current = true;
    void (
      selected
        ? auth.assignedReceipts(selected).then((rows) => {
            if (current) setReceipts(rows);
          })
        : auth.assignedBatches().then((rows) => {
            if (current) setBatches(rows);
          })
    ).then(
      () => {
        if (current) setStatus('ready');
      },
      () => {
        if (current) setStatus('error');
      },
    );
    return () => {
      current = false;
    };
  }, [auth, selected]);
  function select(id: string) {
    setReceipts([]);
    setStatus('loading');
    setSelected(id);
  }
  return (
    <section>
      <h1 className="text-2xl font-bold">دفعات التحصيل</h1>
      {selected && (
        <button
          type="button"
          className="my-3 underline"
          onClick={() => select('')}
        >
          العودة إلى الدفعات
        </button>
      )}
      {status === 'loading' && <p role="status">جارٍ تحميل التكليفات</p>}
      {status === 'error' && (
        <p role="alert">تعذّر تحميل التكليفات المصرح بها.</p>
      )}
      {status === 'ready' &&
        (selected ? receipts.length === 0 : batches.length === 0) && (
          <p>لا توجد تكليفات متاحة.</p>
        )}
      <ul className="mt-4 space-y-2">
        {selected
          ? receipts.map((row) => (
              <li className="rounded-lg bg-white p-3" key={row.receipt_id}>
                <bdi>{row.original_number}</bdi>
                {row.locked && <span className="ms-3">مقفل</span>}
              </li>
            ))
          : batches.map((batch) => (
              <li key={batch.id}>
                <button
                  type="button"
                  className="w-full rounded-lg bg-white p-3 text-start underline"
                  onClick={() => select(batch.id)}
                >
                  {batch.label}
                </button>
              </li>
            ))}
      </ul>
    </section>
  );
}

export function AuthenticatedShell({
  auth,
  platform,
}: {
  auth: Authentication | null;
  platform: Platform;
}) {
  const [context, setContext] = useState<UserContext | null>(null);
  const [busy, setBusy] = useState(Boolean(auth));
  const [error, setError] = useState('');
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    if (!auth) return;
    let current = true;
    let checking = false;
    const refresh = async () => {
      if (checking) return;
      checking = true;
      try {
        const active = await auth.restore();
        if (current) setContext(active);
      } catch (failure) {
        if (current) {
          setContext(null);
          setError(message(failure));
        }
      } finally {
        if (current) setBusy(false);
        checking = false;
      }
    };
    void refresh();
    // Revalidate the server-side account while the shell is open.
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 30000);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [auth, generation]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth) return;
    const form = new FormData(event.currentTarget);
    event.currentTarget.reset();
    setBusy(true);
    setError('');
    try {
      setContext(
        await auth.signIn(
          String(form.get('email')),
          String(form.get('password')),
        ),
      );
    } catch (failure) {
      setError(message(failure));
      if (
        failure instanceof AuthenticationError &&
        failure.problem === 'unauthorized'
      ) {
        await auth.signOut().catch(() => undefined);
      }
    } finally {
      setGeneration((value) => value + 1);
      setBusy(false);
    }
  }
  async function logout() {
    if (!auth) return;
    setContext(null);
    setBusy(true);
    setError('');
    try {
      await auth.signOut();
    } catch {
      setError('انتهت الجلسة على هذا الجهاز، وتعذّر تأكيد الخروج لدى الخادم.');
    } finally {
      setBusy(false);
      setGeneration((value) => value + 1);
    }
  }

  const heading = platform === 'desktop' ? 'إدارة الإيصالات' : 'مساحة التحصيل';
  const denied = context && !allowed(context, platform);
  if (!auth || busy || !context || denied)
    return (
      <main className="mx-auto grid min-h-dvh max-w-md content-center px-5">
        <div className="rounded-xl border border-emerald-900/10 bg-white p-6">
          <h1 className="text-2xl font-bold">{heading}</h1>
          {!auth ? (
            <p className="mt-4" role="status">
              لم يتم إعداد الاتصال بخادم التطوير المحلي.
            </p>
          ) : busy ? (
            <p className="mt-4" role="status">
              جارٍ التحقق من الجلسة
            </p>
          ) : denied ? (
            <>
              <p className="my-4" role="alert">
                هذا الدور غير مصرح له باستخدام هذا التطبيق.
              </p>
              <button
                type="button"
                className="underline"
                onClick={() => void logout()}
              >
                تسجيل الخروج
              </button>
            </>
          ) : (
            <form
              className="mt-4 space-y-4"
              onSubmit={(event) => void signIn(event)}
            >
              <h2 className="text-lg font-semibold">تسجيل الدخول</h2>
              <label className="block">
                البريد الإلكتروني
                <input
                  className="mt-1 w-full rounded border p-2"
                  type="email"
                  name="email"
                  autoComplete="username"
                  required
                  dir="ltr"
                />
              </label>
              <label className="block">
                كلمة المرور
                <input
                  className="mt-1 w-full rounded border p-2"
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  required
                  dir="ltr"
                />
              </label>
              <button className="rounded bg-emerald-900 px-5 py-3 text-white">
                دخول
              </button>
            </form>
          )}
          {error && (
            <p className="mt-4 text-red-800" role="alert">
              {error}
            </p>
          )}
        </div>
      </main>
    );

  return (
    <HashRouter>
      <header className="flex flex-wrap justify-between gap-3 bg-emerald-950 p-5 text-white">
        <div>
          <strong>{heading}</strong>
          <p>
            {context.display_name} · {roles[context.role]}
          </p>
        </div>
        <nav
          className="flex flex-wrap items-center gap-4"
          aria-label="التنقل الرئيسي"
        >
          <NavLink to="/" end>
            الرئيسية
          </NavLink>
          {platform === 'mobile' && (
            <NavLink to="/assigned">دفعات التحصيل</NavLink>
          )}
          {platform === 'desktop' &&
            context.permissions.includes('finance.read') && (
              <NavLink to="/finance">المراجعة المالية</NavLink>
            )}
          <button type="button" onClick={() => void logout()}>
            تسجيل الخروج
          </button>
        </nav>
      </header>
      <main className="mx-auto max-w-5xl p-5">
        <Routes>
          <Route
            path="/"
            element={
              <h1 className="text-2xl font-bold">
                {platform === 'desktop' ? 'لوحة المؤسسة' : roles[context.role]}
              </h1>
            }
          />
          {platform === 'mobile' && (
            <Route path="/assigned" element={<AssignedWork auth={auth} />} />
          )}
          {platform === 'desktop' &&
            context.permissions.includes('finance.read') && (
              <Route
                path="/finance"
                element={
                  <h1 className="text-2xl font-bold">المراجعة المالية</h1>
                }
              />
            )}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </HashRouter>
  );
}
