// 4.1 今日額度（第 5 版 1-6）：每天 0 點的 $/日 為起點；當天支出扣、收入加，可負；隔天 0 點再同步
import { describe, it, expect } from 'vitest';
import { todayQuota, quotaStart } from '../src/data/calc';
import { addTransaction, type TxInput } from '../src/data/ops';
import { blankData } from '../src/data/seed';
import type { AppData } from '../src/data/types';

const at = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h);
function base(initial = 3000): AppData {
  const d = blankData();
  return { ...d, settings: { ...d.settings, settleDay: 5 }, accounts: [{ id: 'a1', name: '銀行', kind: 'bank', initialBalance: initial, order: 0 }], transactions: [] };
}
const cat = (d: AppData, type: 'expense' | 'income') => d.categories.find((c) => c.type === type)!.id;
let n = 0;
/** 在 when 建立（createdAt＝when）的一筆，日期預設也是 when */
function add(d: AppData, when: Date, o: Partial<TxInput> = {}): AppData {
  const type = o.type === 'income' ? 'income' : 'expense';
  const id = `t${++n}`;
  const r = addTransaction(d, { type, amount: 100, accountId: 'a1', categoryId: cat(d, type), note: '', occurredAt: when.toISOString(), ...o }, id);
  return { ...r.data, transactions: r.data.transactions.map((t) => (t.id === id ? { ...t, createdAt: when.toISOString() } : t)) };
}

describe('今日額度（4.1）', () => {
  it.each([
    ['月初', at(2026, 12, 6), 100],
    ['月中', at(2026, 12, 20), 188],
    ['結算日當天', at(2027, 1, 5), 97],
    ['最後一天', at(2027, 1, 4), 3000],
  ])('%s：起點＝0 點的 $/日（含今天）', (_n, now, expected) => {
    expect(quotaStart(base(), now)).toBe(expected);
    expect(todayQuota(base(), now)).toBe(expected);
  });

  it('PK 的例子：起點 500，花 600 → −100；4.2 再收 160（剩 16 天）只加 10 → −90', () => {
    const now = at(2026, 12, 20);
    const d = base(8000);
    const spent = add(d, now, { amount: 600 });
    expect(todayQuota(spent, now)).toBe(-100);
    expect(todayQuota(add(spent, now, { type: 'income', amount: 160 }), now)).toBe(-90);
  });

  it('0 點後、第一次開 App 前在別處記的也要扣（不是開 App 才定起點）', () => {
    const d = add(base(8000), at(2026, 12, 20, 1), { amount: 300 });
    expect(todayQuota(d, at(2026, 12, 20, 9))).toBe(200);
  });

  it('前一天就先記好、日期是今天的：算在起點裡，不重複扣', () => {
    const d = add(base(8300), at(2026, 12, 19, 22), { amount: 300, occurredAt: at(2026, 12, 20, 12).toISOString() });
    expect(todayQuota(d, at(2026, 12, 20, 13))).toBe(500);
  });

  it('補記昨天的帳、圈預算：今天不動', () => {
    const now = at(2026, 12, 20);
    const d = base(8000);
    expect(todayQuota(add(d, now, { amount: 300, occurredAt: at(2026, 12, 19).toISOString() }), now)).toBe(500);
    expect(todayQuota(add(d, now, { amount: 400, budget: true }), now)).toBe(500);
  });

  it('隔天 0 點重新同步', () => {
    const d = add(base(), at(2026, 12, 20), { amount: 1500 });
    expect(todayQuota(d, at(2026, 12, 20, 23))).toBe(188 - 1500);
    expect(todayQuota(d, at(2026, 12, 21, 0))).toBe(100);
  });
});

describe('4.2 收入攤平（發薪日）', () => {
  // 結算日 5 號：12/5 是新一期第一天，到 1/4 共 31 天（含當天）
  it('發薪日：0 點起點 0，進薪水 31,000 → 當天只加 1,000；隔天起點＝剩下的錢 ÷ 30 天', async () => {
    const { quotaStarts } = await import('../src/data/calc');
    const payday = at(2026, 12, 5, 9);
    const d = add(base(0), payday, { type: 'income', amount: 31000 });
    expect(todayQuota(d, at(2026, 12, 5, 12))).toBe(1000);
    expect(quotaStarts(d, ['2026-12-05', '2026-12-06'], at(2026, 12, 6, 12))).toEqual([1000, 1033]); // 31000 ÷ 30
  });

  it('發薪日當天也花錢：支出整筆扣', () => {
    const payday = at(2026, 12, 5, 9);
    const d = add(add(base(0), payday, { type: 'income', amount: 31000 }), at(2026, 12, 5, 10), { amount: 1200 });
    expect(todayQuota(d, at(2026, 12, 5, 12))).toBe(-200);
  });
});
