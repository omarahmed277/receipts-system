import { calculateReceipt } from '@receipts/financial-engine';
import type { Model, Receipt, Role } from './model';
export function extendDemo(
  model: Model,
  date: (offset: number) => string,
): Model {
  model.people = [
    ...Array.from({ length: 3 }, (_, i) => ({
      id: 'S-' + (i + 1),
      name: 'مشرف تجريبي ' + (i + 1),
      role: 'SUPERVISOR' as const,
      supervisor: '',
    })),
    ...Array.from({ length: 15 }, (_, i) => ({
      id: 'C-' + (i + 1),
      name: 'محصّل تجريبي ' + (i + 1),
      role: 'COLLECTOR' as const,
      supervisor: 'S-' + ((i % 3) + 1),
    })),
  ];
  model.accounts = (
    [
      'ADMIN',
      'OPERATIONS',
      'OPERATIONS',
      'RECEIVER',
      'RECEIVER',
      'ACCOUNTANT',
      'ACCOUNTANT',
      'SUPERVISOR',
      'COLLECTOR',
    ] as Role[]
  ).map((role, i) => ({
    id: 'U-' + (i + 1),
    name: 'حساب تجريبي ' + (i + 1),
    role,
    enabled: true,
  }));
  model.rules = [
    {
      id: 'CR-1',
      collector: 'C-1',
      receipt: '',
      method: 'PERCENTAGE',
      basis: 'GROSS',
      value: '5',
    },
  ];
  const districts = [
    'المعادي',
    'مدينة نصر',
    'الدقي',
    'شبرا',
    'الزمالك',
    'العباسية',
    'حلوان',
    'الهرم',
    'المنيل',
    'المقطم',
  ];
  const states: Receipt['outcome'][] = [
    'PENDING',
    'COLLECTED',
    'UNCOLLECTED',
    'DEFERRED',
    'CANCELLED',
    'RETURNED',
  ];
  for (let b = 0; b < 10; b++) {
    const id = 'B-' + (260 + b);
    model.batches.push({
      id,
      name: 'دفعة ' + districts[b],
      start: date(-18 - b),
      deadline: date(8 - b * 2),
    });
    const rows: Receipt[] = Array.from({ length: 30 }, (_, i) => {
      const outcome = states[(i + b) % states.length] ?? 'PENDING';
      const expected = String(200 + i * 25 + b * 15);
      const holderId = 'C-' + (((b + i) % 15) + 1);
      return {
        number: String(1000 + b * 30 + i).padStart(6, '0'),
        batch: id,
        expected,
        gross: outcome === 'COLLECTED' ? expected : null,
        outcome,
        holder: model.people.find((p) => p.id === holderId)?.name ?? '',
        holderId,
        received: outcome === 'RETURNED' && i % 2 === 0,
        next: outcome === 'DEFERRED' ? date(3) : null,
      };
    });
    model.receipts.push(...rows);
    const first = rows.find((r) => r.outcome === 'COLLECTED');
    if (first && b < 5) {
      const line = {
        number: first.number,
        outcome: first.outcome,
        ...calculateReceipt({
          outcome: 'COLLECTED',
          gross: first.gross,
          expected: first.expected,
          rule: {
            version: 'demo',
            method: 'PERCENTAGE',
            basis: 'GROSS',
            value: '5',
          },
        }),
      };
      const report = 'R-' + (80 + b);
      model.reports.push({
        id: report,
        batch: id,
        revision: 1,
        lines: [line],
        status: b >= 2 ? 'APPROVED' : 'SUBMITTED',
        review: null,
      });
      if (b === 4)
        model.reports.push({
          id: report,
          batch: id,
          revision: 2,
          lines: [line],
          status: 'REOPENED',
          review: null,
        });
      if (b > 0)
        model.payments.push({
          id: 'D-' + b,
          report,
          payer: first.holder,
          date: date(-2),
          amount:
            b >= 2
              ? String(BigInt(line.gross) - BigInt(line.authorized))
              : '50',
          reviewed: b !== 1,
        });
    }
    model.history.push({
      action: 'إنشاء دفعة اصطناعية',
      reference: id,
      role: 'ADMIN',
      at: date(-10) + 'T10:00:00Z',
    });
    model.notifications.push({
      id: 'N-' + b,
      text: 'راجع حالة ' + districts[b],
      read: b > 3,
    });
  }
  return model;
}
