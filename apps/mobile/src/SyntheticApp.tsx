import { useEffect, useRef, useState } from 'react';
import { DraftSaveQueue } from './draft-save-queue';
import { calculateProvisionalRemittance } from '../../../packages/financial-engine/src/index';
import sqlcipherNotice from './sqlcipher-notice.txt?raw';
import {
  emptyDraft,
  repository,
  validDraft,
  type Draft,
  type Receipt,
  type RemittanceDraft,
} from './local-repository';

const labels: Record<string, string> = {
  PENDING: 'قيد التسليم',
  COLLECTED: 'محصل',
  CANCELLED: 'ملغي',
  DEFERRED: 'مؤجل',
  RETURNED: 'مرتجع',
  UNCOLLECTED: 'غير محصل',
};
export function SyntheticApp() {
  const [unlocked, setUnlocked] = useState(false);
  const [confirmLock, setConfirmLock] = useState(false);
  const [account, setAccount] = useState('');
  const [batchName, setBatchName] = useState('');
  const [rows, setRows] = useState<Receipt[]>([]);
  const [pending, setPending] = useState(0);
  const [pendingRemittanceCount, setPendingRemittanceCount] = useState(0);
  const [page, setPage] = useState<
    'dashboard' | 'batches' | 'receipts' | 'edit' | 'remittance'
  >('dashboard');
  const [candidates, setCandidates] = useState<
    { id: string; revision: number; eligible: boolean }[]
  >([]);
  const [manualPolicy, setManualPolicy] = useState(false);
  const [remittanceDrafts, setRemittanceDrafts] = useState<RemittanceDraft[]>(
    [],
  );
  const [remittanceId, setRemittanceId] = useState('');
  const [remittanceRevision, setRemittanceRevision] = useState(0);
  const [selection, setSelection] = useState<string[]>([]);
  const [remittanceQuery, setRemittanceQuery] = useState('');
  const [remittanceFilter, setRemittanceFilter] = useState('ALL');
  const [pendingRemittances, setPendingRemittances] = useState<
    Awaited<ReturnType<typeof repository.listPendingRemittances>>['remittances']
  >([]);
  const [confirmRemittance, setConfirmRemittance] = useState(false);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionTarget, setCorrectionTarget] = useState<
    'CANCELLED' | 'RETURNED'
  >('CANCELLED');
  const [correctionDate, setCorrectionDate] = useState('');
  const [correctionStatusReason, setCorrectionStatusReason] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [correctionDeclaration, setCorrectionDeclaration] = useState(false);
  const [correctionHistory, setCorrectionHistory] = useState<
    Awaited<ReturnType<typeof repository.listEntryCorrections>>['corrections']
  >([]);
  const historyRequest = useRef(0);
  const remittanceOperation = useRef('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [selected, setSelected] = useState<Receipt | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft());
  const [message, setMessage] = useState('');
  const revisions = useRef<Record<string, number>>({});
  const sequence = useRef(0);
  const epoch = useRef(0);
  const session = useRef('');
  const expiryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const stages = useRef<Promise<void>>(Promise.resolve());
  const queue = useRef<DraftSaveQueue<{
    id: string;
    draft: Draft;
    sequence: number;
    session: string;
    epoch: number;
    operationId: string;
  }> | null>(null);
  useEffect(() => {
    if (!confirmLock && !confirmRemittance) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>('.confirm-dialog');
    const controls = Array.from(
      dialog?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ??
        [],
    );
    controls[0]?.focus();
    function keydown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setConfirmLock(false);
        setConfirmRemittance(false);
      }
      if (event.key !== 'Tab' || controls.length === 0) return;
      const index = controls.indexOf(
        document.activeElement as HTMLButtonElement,
      );
      if (event.shiftKey && index <= 0) {
        event.preventDefault();
        controls[controls.length - 1]?.focus();
      } else if (
        !event.shiftKey &&
        (index < 0 || index === controls.length - 1)
      ) {
        event.preventDefault();
        controls[0]?.focus();
      }
    }
    document.addEventListener('keydown', keydown);
    return () => {
      document.removeEventListener('keydown', keydown);
      previous?.focus();
    };
  }, [confirmLock, confirmRemittance]);
  function isLocked(error: unknown) {
    const code = (error as { code?: string } | null)?.code;
    return code === 'LOCKED' || code === 'GRANT_EXPIRED';
  }
  async function load() {
    const current = epoch.current;
    try {
      const token = session.current;
      const data = await repository.list({ session: token });
      if (current !== epoch.current) return;
      setRows(data.receipts);
      setPending(data.pending);
      setPendingRemittanceCount(data.pendingRemittances);
      data.receipts.forEach((r) => {
        revisions.current[r.id] = r.revision;
      });
    } catch (error) {
      if (current !== epoch.current) return;
      if (isLocked(error)) {
        clearSensitive();
        return;
      }
      setMessage('تعذر تحميل البيانات التجريبية');
    }
  }
  function clearSensitive() {
    setConfirmLock(false);
    ++sequence.current;
    ++epoch.current;
    session.current = '';
    stages.current = Promise.resolve();
    if (expiryTimer.current !== undefined) clearTimeout(expiryTimer.current);
    expiryTimer.current = undefined;
    queue.current?.dispose();
    queue.current = null;
    revisions.current = {};
    setRows([]);
    setCandidates([]);
    setManualPolicy(false);
    setRemittanceDrafts([]);
    setRemittanceId('');
    setRemittanceRevision(0);
    setSelection([]);
    setPendingRemittances([]);
    setConfirmRemittance(false);
    setCorrectionOpen(false);
    setCorrectionHistory([]);
    ++historyRequest.current;
    remittanceOperation.current = '';
    setPending(0);
    setPendingRemittanceCount(0);
    setSelected(null);
    setDraft(emptyDraft());
    setQuery('');
    setFilter('ALL');
    setPage('dashboard');
    setAccount('');
    setBatchName('');
    setUnlocked(false);
    setMessage(
      'الجلسة مقفلة. قد تحتاج التغييرات غير المحفوظة إلى إعادة الإدخال.',
    );
  }
  useEffect(() => {
    let remove: (() => void) | undefined;
    void repository
      .addListener('locked', () => clearSensitive())
      .then((handle) => {
        remove = () => {
          void handle.remove();
        };
      });
    return () => {
      remove?.();
    };
  }, []);
  async function unlock() {
    try {
      const result = await repository.unlock();
      session.current = result.session;
      const interval = Math.max(0, result.expiresAt - Date.now());
      expiryTimer.current = setTimeout(
        () => {
          void repository.lock();
          clearSensitive();
        },
        Math.min(interval, 2147483647),
      );
      setAccount(result.account);
      setBatchName(result.batchName);
      setUnlocked(true);
      setMessage('');
      await load();
    } catch (error) {
      const reason = (error as { message?: string }).message;
      setMessage(reason || 'تعذر فتح الجلسة التجريبية');
    }
  }
  async function lock() {
    if (pending > 0 || pendingRemittanceCount > 0 || selected !== null) {
      setConfirmLock(true);
      return;
    }
    await performLock();
  }
  async function performLock() {
    setConfirmLock(false);
    try {
      await stages.current;
      if ((await queue.current?.flush()) === false) {
        setMessage('تعذر الحفظ؛ لم يتم القفل');
        return;
      }
    } catch {
      setMessage('تعذر حفظ التعديلات؛ لم يتم القفل');
      return;
    }
    await repository.lock();
    clearSensitive();
  }
  useEffect(() => {
    if (!unlocked) return;
    const timer = setInterval(() => {
      const current = epoch.current,
        token = session.current;
      void repository.verifySession({ session: token }).catch(() => {
        if (current === epoch.current) clearSensitive();
      });
    }, 30000);
    return () => clearInterval(timer);
  }, [unlocked]);
  if (!queue.current) {
    queue.current = new DraftSaveQueue(async (entry) => {
      try {
        const revision = revisions.current[entry.id];
        if (revision === undefined) throw new Error('Missing revision');
        const result = await repository.save({
          id: entry.id,
          session: entry.session,
          revision,
          operationId: entry.operationId,
          draft: entry.draft,
        });
        if (entry.epoch !== epoch.current) return;
        revisions.current[entry.id] = result.revision;
        if (entry.sequence === sequence.current)
          setMessage('تم الحفظ على الجهاز · في انتظار المزامنة');
        await load();
      } catch (error) {
        if (entry.epoch === epoch.current && isLocked(error)) clearSensitive();
        if (entry.sequence === sequence.current)
          setMessage('تعذر الحفظ — تحقق من البيانات وأعد المحاولة');
        throw error;
      }
    });
  }
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden')
        void stages.current.then(() => queue.current?.flush()).catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      void stages.current.then(() => queue.current?.flush()).catch(() => {});
    };
  }, []);
  function open(row: Receipt) {
    setSelected(row);
    setDraft(row.staged ?? row.draft ?? emptyDraft());
    setMessage(row.staged ? 'تم استعادة تعديل مؤقت؛ راجع البيانات' : '');
    setCorrectionOpen(false);
    setCorrectionDate('');
    setCorrectionStatusReason('');
    setCorrectionReason('');
    setCorrectionDeclaration(false);
    setPage('edit');
    setCorrectionHistory([]);
    const request = ++historyRequest.current,
      current = epoch.current;
    void repository
      .listEntryCorrections({ session: session.current, id: row.id })
      .then((result) => {
        if (request === historyRequest.current && current === epoch.current)
          setCorrectionHistory(result.corrections);
      })
      .catch((error: unknown) => {
        if (request === historyRequest.current && current === epoch.current) {
          if (isLocked(error)) clearSensitive();
          else setMessage('تعذر قراءة سجل التصحيح');
        }
      });
  }
  function staleSelection() {
    const saved = remittanceDrafts.find((item) => item.id === remittanceId);
    return selection.filter((id) => {
      const candidate = candidates.find((item) => item.id === id);
      return (
        !candidate?.eligible ||
        (saved?.receiptRevisions[id] !== undefined &&
          saved.receiptRevisions[id] !== candidate.revision)
      );
    });
  }
  async function correctEntryError() {
    if (
      !selected ||
      !correctionDeclaration ||
      !correctionReason.trim() ||
      !correctionStatusReason.trim() ||
      !correctionDate
    )
      return;
    const current = epoch.current;
    try {
      await stages.current;
      if ((await queue.current?.flush()) === false) {
        setMessage('تعذر حفظ التعديل السابق؛ راجعه قبل التصحيح');
        return;
      }
      const revision = revisions.current[selected.id];
      if (revision === undefined) throw new Error('Missing revision');
      const result = await repository.correctEntryError({
        session: session.current,
        id: selected.id,
        revision,
        target: correctionTarget,
        date: correctionDate,
        statusReason: correctionStatusReason,
        correctionReason,
        declaration: 'ENTRY_ERROR_NO_MONEY_RECEIVED',
        operationId: crypto.randomUUID(),
      });
      if (current !== epoch.current) return;
      revisions.current[selected.id] = result.revision;
      setCorrectionOpen(false);
      setCorrectionDeclaration(false);
      setPage('receipts');
      setSelected(null);
      await load();
      setMessage('حُفظ تصحيح خطأ الإدخال محلياً مع سجله');
    } catch (error) {
      if (current !== epoch.current) return;
      if (isLocked(error)) clearSensitive();
      else
        setMessage(
          'تعذر التصحيح؛ راجع التعديلات المؤقتة والتاريخ والأسباب. لا تُستخدم هذه العملية للاسترداد أو العكس المالي.',
        );
    }
  }
  async function openRemittance() {
    try {
      const current = epoch.current;
      const result = await repository.remittanceCandidates({
        session: session.current,
      });
      const saved = await repository.listRemittanceDrafts({
        session: session.current,
      });
      const pendingItems = await repository.listPendingRemittances({
        session: session.current,
      });
      if (current !== epoch.current) return;
      setCandidates(result.candidates);
      setManualPolicy(result.manualPolicy);
      setRemittanceDrafts(saved.drafts);
      setPendingRemittances(pendingItems.remittances);
      setRemittanceId('');
      setRemittanceRevision(0);
      setSelection([]);
      setPage('remittance');
    } catch (error) {
      if (isLocked(error)) clearSensitive();
      else setMessage('تعذر فحص الإيصالات');
    }
  }
  async function openFixture() {
    try {
      await stages.current;
      if ((await queue.current?.flush()) === false) return;
      const result = await repository.openRemittanceFixture({
        session: session.current,
      });
      ++epoch.current;
      ++sequence.current;
      queue.current?.dispose();
      queue.current = null;
      session.current = result.session;
      revisions.current = {};
      setBatchName(result.batchName);
      setSelected(null);
      setDraft(emptyDraft());
      setQuery('');
      setFilter('ALL');
      setMessage('');
      await load();
      await openRemittance();
    } catch (error) {
      if (isLocked(error)) clearSensitive();
      else setMessage('تعذر فتح دفعة الاختبار التجريبية');
    }
  }
  async function submitRemittance() {
    const current = epoch.current;
    const totals = previewSelection();
    if (!totals) {
      setMessage('تغيرت بيانات الإيصالات؛ أعد تحميل الدفعة');
      return;
    }
    if (!remittanceOperation.current)
      remittanceOperation.current = crypto.randomUUID();
    try {
      await repository.submitRemittanceIntent({
        session: session.current,
        id: remittanceId,
        revision: remittanceRevision,
        operationId: remittanceOperation.current,
        totals,
      });
      if (current !== epoch.current) return;
      setConfirmRemittance(false);
      remittanceOperation.current = '';
      await load();
      await openRemittance();
      setMessage('التوريدة محفوظة على الجهاز — في انتظار الإرسال');
    } catch (error) {
      if (isLocked(error)) clearSensitive();
      else setMessage('تعذر حفظ التوريدة؛ قد تكون بيانات الإيصالات تغيرت');
    }
  }
  async function saveSelection() {
    const current = epoch.current;
    const id = remittanceId || crypto.randomUUID();
    try {
      const result = await repository.saveRemittanceDraft({
        session: session.current,
        id,
        revision: remittanceRevision,
        receiptIds: selection,
      });
      if (current !== epoch.current) return;
      setRemittanceId(id);
      setRemittanceRevision(result.revision);
      const saved = await repository.listRemittanceDrafts({
        session: session.current,
      });
      if (current !== epoch.current) return;
      setRemittanceDrafts(saved.drafts);
      setMessage('حُفظت مسودة التوريدة على الجهاز');
    } catch (error) {
      if (isLocked(error)) clearSensitive();
      else setMessage('تعذر حفظ المسودة؛ راجع الإيصالات وتحديثاتها');
    }
  }
  function previewSelection() {
    try {
      if (
        selection.some((id) => {
          const row = rows.find((item) => item.id === id);
          const candidate = candidates.find((item) => item.id === id);
          return (
            !row ||
            !candidate ||
            !candidate.eligible ||
            row.revision !== candidate.revision
          );
        })
      )
        return null;
      const collected = rows.filter(
        (r) => selection.includes(r.id) && r.draft?.status === 'COLLECTED',
      );
      return calculateProvisionalRemittance(
        collected.map((r) => ({
          gross: r.draft!.amount,
          reportedCommission: r.draft!.commission,
        })),
      );
    } catch {
      return null;
    }
  }
  function edit(key: keyof Draft, value: string) {
    if (!selected) return;
    const next = { ...draft, [key]: value };
    setDraft(next);
    const current = ++sequence.current;
    setMessage('جارٍ حفظ التعديل المؤقت على الجهاز');
    const id = selected.id,
      token = session.current,
      currentEpoch = epoch.current;
    stages.current = stages.current
      .catch(() => {})
      .then(async () => {
        if (currentEpoch !== epoch.current) return;
        await repository.stage({ session: token, id, draft: next });
        if (currentEpoch !== epoch.current) return;
        if (validDraft(next)) {
          queue.current?.schedule({
            id,
            draft: next,
            sequence: current,
            session: token,
            epoch: currentEpoch,
            operationId: crypto.randomUUID(),
          });
          if (current === sequence.current)
            setMessage('حُفظ تعديل مؤقت — لم يعتمد بعد');
        } else if (current === sequence.current) {
          setMessage('حُفظ تعديل مؤقت غير مكتمل — تحقق من البيانات');
        }
      })
      .catch((error: unknown) => {
        if (currentEpoch === epoch.current && isLocked(error)) clearSensitive();
        if (current === sequence.current) setMessage('تعذر حفظ التعديل المؤقت');
        throw new Error('Stage failed');
      });
    void stages.current.catch(() => {});
  }
  if (!unlocked)
    return (
      <main className="mobile-shell" dir="rtl">
        <header>
          <div>
            <span className="badge">بيانات تجريبية محلية فقط</span>
            <h1>مساحة التحصيل</h1>
          </div>
          <span className="mark">إ</span>
        </header>
        <section className="intro">
          <h2>الجلسة مقفلة</h2>
          <p>أكد قفل شاشة الجهاز ثم اختر حساباً تجريبياً.</p>
          <p>تبقى العمليات غير المتزامنة محفوظة على الجهاز.</p>
        </section>
        <button className="primary" onClick={() => void unlock()}>
          فتح الجلسة
        </button>
        <p role="status">{message}</p>
        <details>
          <summary>تراخيص البرامج</summary>
          <pre className="license-notice" dir="ltr">
            {sqlcipherNotice}
          </pre>
        </details>
      </main>
    );
  return (
    <main
      className="mobile-shell"
      dir="rtl"
      onBlur={() => {
        void stages.current.then(() => queue.current?.flush()).catch(() => {});
      }}
    >
      <header>
        <div>
          <span className="badge">بيانات تجريبية محلية فقط</span>
          <h1>مساحة التحصيل</h1>
        </div>
        <span className="mark">إ</span>
      </header>
      <div className="topline">
        <span>{account}</span>
        <button onClick={() => void lock()}>قفل / تغيير الحساب</button>
        <span>بدون اتصال بالخادم</span>
      </div>
      {page === 'dashboard' && (
        <>
          <section className="intro">
            <p>مرحباً بك</p>
            <h2>لوحة المحصّل</h2>
            <p>تابع الدفعات وسجّل النتائج على جهازك.</p>
          </section>
          <section className="stats">
            <article>
              <strong>{rows.length}</strong>
              <span>الإيصالات المسندة</span>
            </article>
            <article>
              <strong>{rows.filter((r) => r.draft).length}</strong>
              <span>تم تحديثها</span>
            </article>
            <article>
              <strong>{pending}</strong>
              <span>تعديلات إيصالات بانتظار الإرسال</span>
            </article>
            <article>
              <strong>{pendingRemittanceCount}</strong>
              <span>توريدات بانتظار الإرسال</span>
            </article>
          </section>
          <button className="primary" onClick={() => setPage('batches')}>
            عرض الدفعات ←
          </button>
          {account === 'المحصّل التجريبي أ' && (
            <button onClick={() => void openFixture()}>
              فتح دفعة اختبار التوريد التجريبية
            </button>
          )}
          <div className="notice">
            هذه نسخة تطوير ببيانات اصطناعية. لا يوجد إرسال أو مزامنة فعلية.
          </div>
        </>
      )}
      {page === 'batches' && (
        <>
          <button className="back" onClick={() => setPage('dashboard')}>
            → الرئيسية
          </button>
          <h2>الدفعات المسندة</h2>
          <button className="card" onClick={() => setPage('receipts')}>
            <b>{batchName}</b>
            <span>{rows.length} إيصالات · متاحة على الجهاز</span>
            <span>عرض الإيصالات ←</span>
          </button>
          <button className="primary" onClick={() => void openRemittance()}>
            فحص الإيصالات للتوريد ←
          </button>
        </>
      )}
      {page === 'remittance' && (
        <>
          <button className="back" onClick={() => setPage('batches')}>
            → الدفعات
          </button>
          <h2>الإيصالات للتوريد</h2>
          <p className="muted">{batchName} · بيانات تجريبية</p>
          <div className="notice">
            المسودة لا تقفل الإيصالات. التأكيد يحفظ التوريدة على الجهاز فقط، في
            انتظار الإرسال.
          </div>
          {!manualPolicy && (
            <p>
              لا توجد سياسة عمولة يدوية معتمدة لهذه الدفعة؛ الإيصالات المحصلة
              غير جاهزة.
            </p>
          )}
          <h3>مسودات التوريد المحفوظة</h3>
          <h3>توريدات في انتظار الإرسال</h3>
          {pendingRemittances.map((item) => (
            <p key={item.id}>
              {item.snapshot.receiptCount} إيصالات ·{' '}
              {item.snapshot.receipts.map((r) => r.receiptId).join('، ')} · في
              انتظار الإرسال · إجمالي مبدئي{' '}
              {item.snapshot.provisionalTotals?.gross ?? 'غير متاح'} · عمولة
              مبلّغ عنها{' '}
              {item.snapshot.provisionalTotals?.reportedCommission ??
                'غير متاح'}{' '}
              · صافي مبدئي{' '}
              {item.snapshot.provisionalTotals?.provisionalNet ?? 'غير متاح'}
            </p>
          ))}
          {remittanceDrafts.map((saved) => (
            <button
              key={saved.id}
              onClick={() => {
                setRemittanceId(saved.id);
                setRemittanceRevision(saved.revision);
                setSelection(saved.receiptIds);
              }}
            >
              {saved.receiptIds.length} إيصالات · مسودة توريدة
            </button>
          ))}
          <button
            onClick={() => {
              setRemittanceId('');
              setRemittanceRevision(0);
              setSelection([]);
            }}
          >
            مسودة جديدة
          </button>
          <label>
            بحث برقم الإيصال
            <input
              value={remittanceQuery}
              onChange={(event) => setRemittanceQuery(event.target.value)}
            />
          </label>
          <label>
            تصفية حسب الحالة
            <select
              value={remittanceFilter}
              onChange={(event) => setRemittanceFilter(event.target.value)}
            >
              <option value="ALL">كل الحالات</option>
              {Object.entries(labels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={() =>
              setSelection(
                candidates
                  .filter((item) => item.eligible)
                  .map((item) => item.id),
              )
            }
          >
            اختيار كل الإيصالات الجاهزة
          </button>
          <div className="list">
            {candidates
              .filter(
                (item) =>
                  item.id.includes(remittanceQuery.trim()) &&
                  (remittanceFilter === 'ALL' ||
                    (rows.find((row) => row.id === item.id)?.draft?.status ??
                      'PENDING') === remittanceFilter),
              )
              .map((item) => (
                <label className="receipt" key={item.id}>
                  <input
                    type="checkbox"
                    disabled={!item.eligible && !selection.includes(item.id)}
                    checked={selection.includes(item.id)}
                    onChange={(event) =>
                      setSelection((previous) =>
                        event.target.checked
                          ? [...previous, item.id]
                          : previous.filter((id) => id !== item.id),
                      )
                    }
                  />
                  <bdi>{item.id}</bdi>
                  <span className="state">
                    {item.eligible ? 'جاهز للتوريد' : 'غير جاهز للتوريد'}
                  </span>
                </label>
              ))}
          </div>
          <p>الإيصالات المحددة: {selection.length}</p>
          {staleSelection().length > 0 && (
            <>
              <p role="alert">
                تغيرت أو لم تعد هذه الإيصالات جاهزة:{' '}
                {staleSelection().join('، ')}. أزلها من الاختيار أو راجعها ثم
                احفظ المسودة مجدداً.
              </p>
              <button
                onClick={() =>
                  setSelection((current) =>
                    current.filter((id) => !staleSelection().includes(id)),
                  )
                }
              >
                إزالة الإيصالات التي تحتاج مراجعة
              </button>
            </>
          )}
          {previewSelection() && (
            <p>
              إجمالي محصل مبدئي: {previewSelection()?.gross} · عمولة مبلّغ عنها:{' '}
              {previewSelection()?.reportedCommission} · صافي مبدئي:{' '}
              {previewSelection()?.provisionalNet}
            </p>
          )}
          <button
            className="primary"
            disabled={staleSelection().length > 0}
            onClick={() => void saveSelection()}
          >
            حفظ المسودة
          </button>
          <button
            disabled={
              !remittanceId ||
              selection.length === 0 ||
              staleSelection().length > 0 ||
              !previewSelection() ||
              JSON.stringify([...selection].sort()) !==
                JSON.stringify(
                  [
                    ...(remittanceDrafts.find(
                      (item) => item.id === remittanceId,
                    )?.receiptIds ?? []),
                  ].sort(),
                )
            }
            onClick={() => setConfirmRemittance(true)}
          >
            مراجعة وتأكيد التوريدة
          </button>
          {confirmRemittance && (
            <div className="confirm-overlay">
              <section
                className="confirm-dialog"
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="remittance-title"
              >
                <h2 id="remittance-title">مراجعة التوريدة المحلية</h2>
                <p>{batchName}</p>
                <p>
                  الإيصالات: {selection.join('، ')} · العدد: {selection.length}
                </p>
                <p>
                  الإجمالي المبدئي: {previewSelection()?.gross} · العمولة المبلّغ
                  عنها: {previewSelection()?.reportedCommission} · الصافي
                  المبدئي: {previewSelection()?.provisionalNet}
                </p>
                <p>
                  سيتم حفظ التوريدة على الجهاز في انتظار الإرسال، ولم تستلمها
                  المؤسسة.
                </p>
                <div className="confirm-actions">
                  <button onClick={() => setConfirmRemittance(false)}>
                    إلغاء
                  </button>
                  <button onClick={() => void submitRemittance()}>
                    حفظ التوريدة على الجهاز
                  </button>
                </div>
              </section>
            </div>
          )}
          <p role="status">{message}</p>
        </>
      )}
      {page === 'receipts' && (
        <>
          <button className="back" onClick={() => setPage('batches')}>
            → الدفعات
          </button>
          <h2>{batchName}</h2>
          <p className="muted">ابحث برقم الإيصال واختر إيصالاً لتحديثه</p>
          <label>
            بحث برقم الإيصال
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="مثال: 0001"
            />
          </label>
          <label>
            تصفية حسب الحالة
            <select
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            >
              <option value="ALL">كل الحالات</option>
              {Object.entries(labels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <div className="list">
            {rows
              .filter(
                (r) =>
                  r.id.includes(query.trim()) &&
                  (filter === 'ALL' ||
                    (r.draft?.status ?? 'PENDING') === filter),
              )
              .map((r) => (
                <button
                  className="receipt"
                  key={r.id}
                  onClick={() => open(r)}
                  disabled={r.locked}
                >
                  <span>
                    <bdi>{r.id}</bdi>
                    <small>{r.original.name}</small>
                  </span>
                  <span className="state">
                    {r.locked
                      ? 'إيصال مقفل ضمن توريدة'
                      : labels[r.draft?.status ?? 'PENDING']}
                  </span>
                </button>
              ))}
          </div>
        </>
      )}
      {page === 'edit' && selected && (
        <>
          <button
            className="back"
            onClick={async () => {
              if (!validDraft(draft)) {
                setMessage('تحقق من البيانات قبل العودة');
                return;
              }
              try {
                await stages.current;
              } catch {
                return;
              }
              if (!(await queue.current?.flush())) return;
              setPage('receipts');
              void load();
            }}
          >
            → الإيصالات
          </button>
          <h2>
            إيصال <bdi>{selected.id}</bdi>
          </h2>
          <div className="original">
            <b>{selected.original.name}</b>
            <span>المبلغ الأصلي: {selected.original.expected} ج.م</span>
          </div>
          <p className="muted">
            البيانات الأصلية للعرض فقط. القيم المدخلة مسودة تجريبية.
          </p>
          <label>
            حالة الإيصال
            <select
              value={draft.status}
              onChange={(e) => edit('status', e.target.value)}
            >
              {Object.entries(labels).map(([k, v]) => (
                <option
                  key={k}
                  value={k}
                  disabled={
                    selected.draft?.status === 'COLLECTED' && k !== 'COLLECTED'
                  }
                >
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            المبلغ المحصل قبل العمولة
            <input
              inputMode="decimal"
              value={draft.amount}
              onChange={(e) => edit('amount', e.target.value)}
              placeholder="0.00"
            />
          </label>
          <label>
            العمولة المبلّغ عنها (غير معتمدة)
            <input
              inputMode="decimal"
              value={draft.commission}
              onChange={(e) => edit('commission', e.target.value)}
              placeholder="0.00"
            />
          </label>
          <label>
            تاريخ الحالة (سنة-شهر-يوم)
            <input
              type="text"
              dir="ltr"
              inputMode="numeric"
              placeholder="YYYY-MM-DD"
              value={draft.date}
              onChange={(e) => edit('date', e.target.value)}
            />
          </label>
          <label>
            السبب
            <input
              value={draft.reason}
              onChange={(e) => edit('reason', e.target.value)}
            />
          </label>
          <label>
            ملاحظات
            <textarea
              value={draft.notes}
              onChange={(e) => edit('notes', e.target.value)}
            />
          </label>
          <p className="save" role="status">
            {message || 'لم يتم إجراء تغيير'}
          </p>
          {correctionHistory.length > 0 && (
            <details>
              <summary>سجل تصحيح الإدخال ({correctionHistory.length})</summary>
              {correctionHistory.map((entry) => (
                <p key={entry.beforeRevision}>
                  {entry.at} · نسخة {entry.beforeRevision} ←{' '}
                  {entry.afterRevision} · {entry.correctionReason}
                </p>
              ))}
            </details>
          )}
          {(message === 'تعذر حفظ التعديل المؤقت' ||
            message === 'تعذر الحفظ — تحقق من البيانات وأعد المحاولة') && (
            <button onClick={() => edit('notes', draft.notes)}>
              إعادة محاولة حفظ التعديل
            </button>
          )}
          {selected.draft?.status === 'COLLECTED' && (
            <section className="original">
              <h3>تصحيح خطأ إدخال</h3>
              <p>
                يُستخدم فقط إذا سُجل التحصيل بالخطأ ولم تُستلم أموال. الاسترداد أو
                العكس المالي يتطلب إجراءً مؤسسياً معتمداً.
              </p>
              <button onClick={() => setCorrectionOpen(!correctionOpen)}>
                {correctionOpen ? 'إغلاق التصحيح' : 'تصحيح حالة أُدخلت بالخطأ'}
              </button>
              {correctionOpen && (
                <>
                  <label>
                    الحالة الصحيحة
                    <select
                      value={correctionTarget}
                      onChange={(e) =>
                        setCorrectionTarget(
                          e.target.value as 'CANCELLED' | 'RETURNED',
                        )
                      }
                    >
                      <option value="CANCELLED">ملغي</option>
                      <option value="RETURNED">مرتجع</option>
                    </select>
                  </label>
                  <label>
                    تاريخ الحالة (سنة-شهر-يوم)
                    <input
                      type="text"
                      dir="ltr"
                      inputMode="numeric"
                      placeholder="YYYY-MM-DD"
                      value={correctionDate}
                      onChange={(e) => setCorrectionDate(e.target.value)}
                    />
                  </label>
                  <label>
                    سبب الإلغاء أو الإرجاع
                    <input
                      value={correctionStatusReason}
                      onChange={(e) =>
                        setCorrectionStatusReason(e.target.value)
                      }
                      maxLength={500}
                    />
                  </label>
                  <label>
                    سبب تصحيح الإدخال
                    <input
                      value={correctionReason}
                      onChange={(e) => setCorrectionReason(e.target.value)}
                      maxLength={500}
                    />
                  </label>
                  <label className="check-line">
                    <input
                      type="checkbox"
                      checked={correctionDeclaration}
                      onChange={(e) =>
                        setCorrectionDeclaration(e.target.checked)
                      }
                    />{' '}
                    أقر أن التحصيل سُجل بالخطأ ولم تُستلم أموال، وليس هذا استرداداً
                    أو عكساً مالياً.
                  </label>
                  <button
                    disabled={
                      !correctionDeclaration ||
                      !correctionDate ||
                      !correctionReason.trim() ||
                      !correctionStatusReason.trim()
                    }
                    onClick={() => void correctEntryError()}
                  >
                    حفظ التصحيح وسجله محلياً
                  </button>
                </>
              )}
            </section>
          )}
        </>
      )}
      {page !== 'edit' && message && <p role="alert">{message}</p>}
      {confirmLock && (
        <div className="confirm-overlay">
          <section
            className="confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-lock-title"
            aria-describedby="confirm-lock-message"
          >
            <h2 id="confirm-lock-title">قفل الجلسة</h2>
            <p id="confirm-lock-message">
              توجد تعديلات أو عمليات غير متزامنة. ستبقى محفوظة على الجهاز بعد
              القفل. هل تريد المتابعة؟
            </p>
            <div className="confirm-actions">
              <button type="button" onClick={() => setConfirmLock(false)}>
                إلغاء
              </button>
              <button type="button" onClick={() => void performLock()}>
                قفل الجلسة
              </button>
            </div>
          </section>
        </div>
      )}
      <details>
        <summary>تراخيص البرامج</summary>
        <pre className="license-notice" dir="ltr">
          {sqlcipherNotice}
        </pre>
      </details>
    </main>
  );
}
