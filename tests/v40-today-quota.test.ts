// 4.0 今日額度＝當天第一次開 App 定起點（剩餘可用 ÷ 剩餘天數，含今天），之後支出扣、收入加；隔天重新對齊
import { describe, it, expect } from 'vitest';
import { todayQuota, makeQuotaAnchor, spendableTotal, dailyAllowance } from '../src/data/calc';
import { addTransaction, type TxInput } from '../src/data/ops';
import { postDueRecurring } from '../src/data/recurring';
import { blankData } from '../src/data/seed';
import type { AppData } from '../src/data/types';

const at = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h);

function base(initial = 3000): AppData {
  const d = blankData();
  return {
    ...d,
    settings: { ...d.settings, settleDay: 5 },
    accounts: [{ id: 'a1', name: '銀行', kind: 'bank', initialBalance: initial, order: 0 }],
    transactions: [],
  };
}
const cat = (d: AppData, type: 'expense' | 'income') => d.categories.find((c) => c.type === type)!.id;
let n = 0;
function add(d: AppData, when: Date, o: Partial<TxInput> = {}) {
  const type = o.type === 'income' ? 'income' : 'expense';
  const id = `t${++n}`;
  return addTransaction(d, { type, amount: 100, accountId: 'a1', categoryId: cat(d, type), note: '', occurredAt: when.toISOString(), ...o }, id).data;
}
const live = (d: AppData, now: Date) => dailyAllowance(spendableTotal(d, now), now, 5);

describe('今日額度（4.0）', () => {
  // 結算日 5 號、剩餘可用 3000：12/6 → 30 天＝100；12/20 → 16 天＝188；1/5 新一期 31 天＝97；1/4 → 1 天＝3000
  it.each([
    ['月初', at(2026, 12, 6), 100],
    ['月中', at(2026, 12, 20), 188],
    ['結算日當天', at(2027, 1, 5), 97],
    ['最後一天', at(2027, 1, 4), 3000],
  ])('%s：起點＝當下的平均／日', (_n, now, expected) => {
    const d = base();
    const a = makeQuotaAnchor(d, now);
    expect(a.start).toBe(expected);
    expect(todayQuota(d, a, now)).toBe(live(d, now));
  });

  it('PK 的例子：起點 500，花 600 → −100；再收 50 → −50', () => {
    const now = at(2026, 12, 20);
    const d = base(8000); // 8000 ÷ 16 ＝ 500
    const a = makeQuotaAnchor(d, now);
    expect(a.start).toBe(500);
    const spent = add(d, now, { amount: 600 });
    expect(todayQuota(spent, a, now)).toBe(-100);
    expect(todayQuota(add(spent, now, { type: 'income', amount: 50 }), a, now)).toBe(-50);
  });

  it('開 App 前今天已經有的收支不會再扣一次', () => {
    const now = at(2026, 12, 20);
    const d = add(base(8600), at(2026, 12, 20, 8), { amount: 600 }); // 剩 8000 → 500
    const a = makeQuotaAnchor(d, now);
    expect(todayQuota(d, a, now)).toBe(500);
    expect(todayQuota(add(d, now, { amount: 100 }), a, now)).toBe(400);
  });

  it('補記昨天的帳、圈預算：今日額度不動（不是今天的收支）', () => {
    const now = at(2026, 12, 20);
    const d = base(8000);
    const a = makeQuotaAnchor(d, now);
    expect(todayQuota(add(d, now, { amount: 300, occurredAt: at(2026, 12, 19).toISOString() }), a, now)).toBe(500);
    expect(todayQuota(add(d, now, { amount: 400, budget: true }), a, now)).toBe(500);
  });

  it('隔天：起點過期就重新對齊平均／日', () => {
    const d = add(base(), at(2026, 12, 20), { amount: 1500 });
    const a = makeQuotaAnchor(base(), at(2026, 12, 20));
    expect(todayQuota(d, a, at(2026, 12, 20, 23))).toBe(188 - 1500);
    expect(todayQuota(d, a, at(2026, 12, 21, 0))).toBe(100); // 1500 ÷ 15
  });

  it('沒有起點（讀不到）＝當作現在第一次開', () => {
    const now = at(2026, 12, 20);
    expect(todayQuota(base(), null, now)).toBe(188);
  });

  it('打開 App 才補記的定期：先補記、再定起點，起點已含它', () => {
    const d: AppData = {
      ...base(),
      recurring: [{ id: 'r1', kind: 'charge', enabled: true, name: '房租', amount: 600, day: 19, accountId: 'a1', categoryId: cat(base(), 'expense'), order: 0, nextMonth: '2026-12', createdAt: at(2026, 12, 1).toISOString() }],
    };
    const now = at(2026, 12, 20, 9);
    const posted = postDueRecurring(d, now).data;
    const a = makeQuotaAnchor(posted, now);
    expect(todayQuota(posted, a, now)).toBe(live(posted, now));
  });
});
