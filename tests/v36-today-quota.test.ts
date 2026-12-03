// 3.6 今日額度＝今天 0 點那一刻的剩餘可用套「平均／日」規則；用手算的數字對
import { describe, it, expect } from 'vitest';
import { todayQuota, spendableTotal, dailyAllowance } from '../src/data/calc';
import { addTransaction, deleteTransaction, type TxInput } from '../src/data/ops';
import { markBudgetPaid } from '../src/data/budget';
import { markOwedPaid } from '../src/data/owed';
import { postDueRecurring } from '../src/data/recurring';
import { addFixedBudget, postDueFixedBudgets } from '../src/data/fixedBudget';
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
/** 在 when 那個時間建立的一筆（addTransaction 的建立時間是真的現在，這裡改成指定的時間） */
function add(d: AppData, when: Date, o: Partial<TxInput> = {}) {
  const type = o.type === 'income' ? 'income' : 'expense';
  const id = `t${++n}`;
  const r = addTransaction(d, { type, amount: 100, accountId: 'a1', categoryId: cat(d, type), note: '', occurredAt: when.toISOString(), ...o }, id);
  return { id, data: { ...r.data, transactions: r.data.transactions.map((t) => (t.id === id ? { ...t, createdAt: when.toISOString() } : t)) } };
}
const live = (d: AppData, now: Date) => dailyAllowance(spendableTotal(d, now), now, 5);

describe('今日額度（手算）', () => {
  // 結算日 5 號。剩餘可用固定 3000 時：月初 12/6 → 到 1/5 有 30 天＝100；月中 12/20 → 16 天＝188（187.5 進位）；
  // 結算日當天 1/5 → 新的一期到 2/5＝31 天＝97；最後一天 1/4 → 1 天＝3000
  it.each([
    ['月初', at(2026, 12, 6), 100],
    ['月中', at(2026, 12, 20), 188],
    ['結算日當天', at(2027, 1, 5), 97],
    ['最後一天', at(2027, 1, 4), 3000],
  ])('%s：記帳前大＝小；今天記了支出、收入，大不變、小跟著變', (_n, now, expected) => {
    const d = base();
    expect(todayQuota(d, now)).toBe(expected);
    expect(live(d, now)).toBe(expected);
    const spent = add(d, now, { amount: 620 }).data;
    expect(todayQuota(spent, now)).toBe(expected);
    expect(live(spent, now)).not.toBe(expected);
    const earned = add(spent, now, { type: 'income', amount: 5000 }).data;
    expect(todayQuota(earned, now)).toBe(expected);
  });

  it('昨天記的算進今天早上', () => {
    const d = add(base(), at(2026, 12, 19, 23), { amount: 600 }).data;
    expect(todayQuota(d, at(2026, 12, 20))).toBe(150); // 2400 ÷ 16
  });

  it('隔天 0 點重算', () => {
    const d = add(base(), at(2026, 12, 20), { amount: 1500 }).data;
    expect(todayQuota(d, at(2026, 12, 20, 23))).toBe(188);
    expect(todayQuota(d, at(2026, 12, 21, 0))).toBe(100); // 1500 ÷ 15
  });

  it('今天圈預算、今天付掉舊預算、今天補記昨天的帳：大都不變', () => {
    const morning = at(2026, 12, 20);
    const old = add(base(), at(2026, 12, 10), { amount: 600, budget: true });
    const before = todayQuota(old.data, morning);
    expect(before).toBe(150);
    expect(todayQuota(add(old.data, morning, { amount: 400, budget: true }).data, morning)).toBe(before);
    expect(todayQuota(markBudgetPaid(old.data, [{ id: old.id, amount: 450 }], morning), morning)).toBe(before);
    const backdated = add(old.data, morning, { amount: 300, occurredAt: at(2026, 12, 19).toISOString() });
    expect(todayQuota(backdated.data, morning)).toBe(before);
  });

  it('今天還掉以前的先欠：大不變', () => {
    const owed = add(base(), at(2026, 12, 10), { type: 'owed', amount: 600, accountId: '' });
    const now = at(2026, 12, 20);
    expect(todayQuota(owed.data, now)).toBe(150);
    expect(todayQuota(markOwedPaid(owed.data, [owed.id], 'a1', now), now)).toBe(150);
  });

  it('打開 App 才補記的定期扣款、自動長出的固定預算：算在今天早上', () => {
    const d: AppData = {
      ...base(),
      recurring: [{ id: 'r1', name: '房租', amount: 600, day: 19, accountId: 'a1', categoryId: cat(base(), 'expense'), order: 0, nextMonth: '2026-12', createdAt: at(2026, 12, 1).toISOString() }],
    };
    const now = at(2026, 12, 20, 9);
    const posted = postDueRecurring(d, now);
    expect(posted.posted).toHaveLength(1);
    expect(todayQuota(posted.data, now)).toBe(150);
    expect(live(posted.data, now)).toBe(150);
    const fixed = addFixedBudget(base(), { name: '剪頭髮', amount: 600, day: 20, categoryId: cat(base(), 'expense'), accountId: 'a1', enabled: true }, at(2026, 12, 1), () => 'f1').data;
    const grown = postDueFixedBudgets(fixed, now, () => 'g1').data;
    expect(todayQuota(grown, now)).toBe(150);
  });

  it('限制：今天刪掉以前的紀錄，大會跟著變', () => {
    const old = add(base(), at(2026, 12, 10), { amount: 600 });
    expect(todayQuota(deleteTransaction(old.data, old.id), at(2026, 12, 20))).toBe(188);
  });
});
