import { useEffect, useRef, type ReactNode } from 'react';
import { money } from './v6-finance';

export function DataTable({
  head,
  rows,
  empty = 'لا توجد سجلات مطابقة.',
}: {
  head: string[];
  rows: ReactNode[][];
  empty?: string;
}) {
  return rows.length ? (
    <div className="v5-table" tabIndex={0} aria-label="جدول البيانات">
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th scope="col" key={h}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((v, j) => (
                <td key={j}>{v ?? '—'}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <div className="premium-empty">
      <span aria-hidden>▤</span>
      <p>{empty}</p>
    </div>
  );
}

export function MetricCard({
  label,
  value,
  tone,
  icon,
  detail,
  onClick,
}: {
  label: string;
  value: ReactNode;
  tone: string;
  icon: string;
  detail?: string;
  onClick?: () => void;
}) {
  const content = (
    <>
      <span className="premium-metric-icon" aria-hidden>
        {icon}
      </span>
      <span>{label}</span>
      <strong>
        <bdi>{value}</bdi>
      </strong>
      {detail && <small>{detail}</small>}
    </>
  );
  return onClick ? (
    <button className="premium-metric" data-tone={tone} onClick={onClick}>
      {content}
    </button>
  ) : (
    <div className="premium-metric" data-tone={tone}>
      {content}
    </div>
  );
}

export function BarChart({
  title,
  data,
  currency = false,
}: {
  title: string;
  data: { label: string; value: bigint; tone: string }[];
  currency?: boolean;
}) {
  const max = data.reduce(
    (largest, r) => (r.value > largest ? r.value : largest),
    0n,
  );
  return (
    <section className="v5-panel premium-chart">
      <h3>{title}</h3>
      {max === 0n ? (
        <p className="v5-empty">لا توجد حركة في الفترة المختارة.</p>
      ) : (
        <ul>
          {data.map(({ label, value, tone }) => {
            const result = currency ? money(value) + ' ج.م' : String(value);
            const percent = Number((value * 10_000n) / max) / 100;
            return (
              <li key={label} data-tone={tone} title={label + ' · ' + result}>
                <span>{label}</span>
                <bdi>{result}</bdi>
                <div className="premium-track">
                  <span style={{ width: percent + '%' }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function Drawer({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="premium-drawer"
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button onClick={close} aria-label="إغلاق اللوحة" autoFocus>
          ×
        </button>
      </header>
      <div>{children}</div>
    </dialog>
  );
}
