import { HashRouter, NavLink, Route, Routes } from 'react-router-dom';

export function Shell({ platform }: { platform: 'desktop' | 'mobile' }) {
  const desktop = platform === 'desktop';
  const workspace = desktop ? 'مساحة المؤسسة' : 'مساحة المحصّل';
  const records = desktop ? 'الإيصالات' : 'دفعات التحصيل';

  return (
    <HashRouter>
      <div
        className={
          desktop
            ? 'min-h-dvh md:grid md:grid-cols-[15rem_1fr]'
            : 'mx-auto min-h-dvh max-w-xl pb-24'
        }
      >
        <header
          className={
            desktop
              ? 'bg-[#123a31] p-5 text-white md:p-8'
              : 'bg-[#123a31] p-5 text-white'
          }
        >
          <p className="text-xl font-bold">إدارة الإيصالات</p>
          <p className="mt-1 text-sm text-emerald-100">{workspace}</p>
          <nav
            aria-label="التنقل الرئيسي"
            className={
              desktop
                ? 'mt-5 flex gap-2 md:flex-col'
                : 'fixed inset-x-0 bottom-0 z-10 mx-auto flex max-w-xl justify-around gap-2 border-t border-emerald-900/10 bg-[#123a31] px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3'
            }
          >
            {(
              [
                ['/', 'لوحة التحكم'],
                ['/records', records],
              ] as const
            ).map(([to, label]) => (
              <NavLink
                key={to}
                to={to}
                end
                className={({ isActive }) =>
                  `rounded-lg px-4 py-3 text-sm font-semibold ${isActive ? 'bg-white text-[#123a31]' : 'text-white hover:bg-white/10'}`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
        </header>
        <main className={desktop ? 'p-5 md:p-10' : 'p-5'}>
          <div
            className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
            role="status"
          >
            بيانات تجريبية للعرض فقط
          </div>
          <Routes>
            <Route
              path="/"
              element={
                <>
                  <h1 className="mb-5 text-3xl font-bold">
                    {desktop ? 'لوحة المؤسسة' : 'لوحة المحصّل'}
                  </h1>
                  <dl className="grid gap-4 sm:grid-cols-2">
                    {(desktop
                      ? [
                          ['إيصالات للعرض', '١٢'],
                          ['دفعات للعرض', '٣'],
                        ]
                      : [
                          ['دفعات للعرض', '٢'],
                          ['إيصالات للعرض', '٨'],
                        ]
                    ).map(([label, count]) => (
                      <div
                        key={label}
                        className="rounded-xl border border-emerald-900/10 bg-white p-5"
                      >
                        <dt className="text-sm text-[#49615b]">{label}</dt>
                        <dd className="mt-2 text-3xl font-bold">{count}</dd>
                      </div>
                    ))}
                  </dl>
                </>
              }
            />
            <Route
              path="/records"
              element={
                <>
                  <h1 className="mb-5 text-3xl font-bold">{records}</h1>
                  <p className="rounded-xl border border-emerald-900/10 bg-white p-5">
                    هذه الصفحة مخصصة للعرض التجريبي.
                  </p>
                </>
              }
            />
            <Route
              path="*"
              element={
                <h1 className="text-2xl font-bold">الصفحة غير موجودة</h1>
              }
            />
          </Routes>
        </main>
      </div>
    </HashRouter>
  );
}

export { AuthenticatedShell } from './authenticated-shell';
