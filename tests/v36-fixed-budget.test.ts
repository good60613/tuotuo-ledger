// 3.6 固定預算：到日期長一筆未付、不堆疊、補建、小月、開關、備份往返
import { describe, it, expect } from 'vitest';
import { addFixedBudget, postDueFixedBudgets, setFixedBudgetEnabled, updateFixedBudget, missedThisPeriod, growFixedNow, pendingOfFixed, removeFixedBudget, type FixedBudgetInput } from '../src/data/fixedBudget';
import { deleteTransaction, updateTransaction, removeAccount } from '../src/data/ops';
import { markBudgetPaid } from '../src/data/budget';
import { spendableTotal, dayKey } from '../src/data/calc';
import { exportJson, readBackup, applySettingsImport } from '../src/data/backup';
import { blankData } from '../src/data/seed';
import type { AppData } from '../src/data/types';

const at = (y: number, m: number, d: number, h = 10) => new Date(y, m - 1, d, h);
let n = 0;
const mk = () => `x${++n}`;

function base(): AppData {
  const d = blankData();
  return {
    ...d,
    settings: { ...d.settings, settleDay: 5 },
    accounts: [{ id: 'a1', name: '銀行', kind: 'bank', initialBalance: 500, order: 0 }, { id: 'a2', name: '第二', kind: 'bank', initialBalance: 0, order: 1 }],
    transactions: [],
  };
}
const cat = () => base().categories.find((c) => c.type === 'expense')!.id;
const input = (o: Partial<FixedBudgetInput> = {}): FixedBudgetInput => ({ name: '剪頭髮', amount: 500, day: 5, categoryId: cat(), accountId: 'a1', enabled: true, ...o });
const make = (o: Partial<FixedBudgetInput> = {}, now = at(2026, 12, 3)) => addFixedBudget(base(), input(o), now, () => 'f1').data;

describe('固定預算', () => {
  it('日期沒到不長；當天就長一筆未付，占用剩餘可用', () => {
    const d = make();
    expect(postDueFixedBudgets(d, at(2026, 12, 4), mk).data).toBe(d);
    const r = postDueFixedBudgets(d, at(2026, 12, 5, 0), mk);
    expect(r.posted).toHaveLength(1);
    expect(r.posted[0]).toMatchObject({ budget: true, budgetStatus: 'pending', amount: 500, note: '剪頭髮', fixedBudgetId: 'f1' });
    expect(spendableTotal(r.data, at(2026, 12, 5))).toBe(0);
    // 同一天再跑不會重複
    expect(postDueFixedBudgets(r.data, at(2026, 12, 5, 23), mk).data).toBe(r.data);
  });
  it('PK 例子：舊的沒處理，新週期不再多長、額度仍被占著；取消後才回來', () => {
    const first = postDueFixedBudgets(make(), at(2026, 12, 5), mk);
    const second = postDueFixedBudgets(first.data, at(2027, 1, 5), mk);
    expect(second.posted).toHaveLength(0);
    expect(spendableTotal(second.data, at(2027, 1, 5))).toBe(0);
    const cancelled = deleteTransaction(second.data, first.posted[0].id);
    expect(spendableTotal(cancelled, at(2027, 1, 6))).toBe(500);
    // 取消後同一期不會馬上又長，下一期才長
    expect(postDueFixedBudgets(cancelled, at(2027, 1, 6), mk).posted).toHaveLength(0);
    expect(postDueFixedBudgets(cancelled, at(2027, 2, 5), mk).posted).toHaveLength(1);
  });
  it('付款（用掉）後，下一期照常長新的', () => {
    const first = postDueFixedBudgets(make(), at(2026, 12, 5), mk);
    const paid = markBudgetPaid(first.data, [{ id: first.posted[0].id, amount: 450 }], at(2026, 12, 20), mk);
    expect(postDueFixedBudgets(paid, at(2027, 1, 5), mk).posted).toHaveLength(1);
  });
  it('好幾個月沒開：只補一筆，日期是最近那次', () => {
    const r = postDueFixedBudgets(make(), at(2027, 3, 10), mk);
    expect(r.posted).toHaveLength(1);
    expect(dayKey(r.posted[0].occurredAt)).toBe('2027-03-05');
    expect(r.data.fixedBudgets![0].nextMonth).toBe('2027-04');
  });
  it('31 號遇到小月：該月最後一天', () => {
    const d = make({ day: 31 }, at(2027, 2, 1));
    expect(postDueFixedBudgets(d, at(2027, 2, 27), mk).posted).toHaveLength(0);
    expect(dayKey(postDueFixedBudgets(d, at(2027, 2, 28), mk).posted[0].occurredAt)).toBe('2027-02-28');
  });
  it('開關關掉不長；重新打開不回頭補', () => {
    const off = setFixedBudgetEnabled(make(), 'f1', false);
    expect(postDueFixedBudgets(off, at(2027, 1, 20), mk).posted).toHaveLength(0);
    const on = setFixedBudgetEnabled(off, 'f1', true, at(2027, 1, 20));
    expect(postDueFixedBudgets(on, at(2027, 1, 20), mk).posted).toHaveLength(0);
    expect(on.fixedBudgets![0].nextMonth).toBe('2027-02');
  });
  it('這一期日期已過：可以問要不要現在長；長過就不再問', () => {
    const d = make({}, at(2026, 12, 20));
    expect(dayKey(missedThisPeriod(d, 'f1', at(2026, 12, 20))!)).toBe('2026-12-05');
    const g = growFixedNow(d, 'f1', at(2026, 12, 20), mk);
    expect(pendingOfFixed(g, 'f1')).toBeTruthy();
    expect(missedThisPeriod(g, 'f1', at(2026, 12, 20))).toBeNull();
    // 這一期的日期還沒到 → 不問
    expect(missedThisPeriod(make(), 'f1', at(2026, 12, 5))).toBeNull();
  });
  it('改日期：這個月長過就不再長', () => {
    const r = postDueFixedBudgets(make(), at(2026, 12, 5), mk);
    const cancelled = deleteTransaction(r.data, r.posted[0].id);
    const moved = updateFixedBudget(cancelled, 'f1', input({ day: 25 }), at(2026, 12, 6));
    expect(postDueFixedBudgets(moved, at(2026, 12, 25), mk).posted).toHaveLength(0);
  });
  it('編輯長出來的那筆仍記得是固定預算；刪固定預算不刪那筆', () => {
    const r = postDueFixedBudgets(make(), at(2026, 12, 5), mk);
    const t = r.posted[0];
    const e = updateTransaction(r.data, t.id, { type: 'expense', amount: 600, accountId: 'a1', categoryId: t.categoryId, note: '剪', occurredAt: t.occurredAt, budget: true });
    expect(pendingOfFixed(e, 'f1')?.amount).toBe(600);
    expect(removeFixedBudget(e, 'f1').transactions).toHaveLength(1);
  });
  it('刪帳戶搬紀錄時，固定預算跟著搬', () => {
    const d = removeAccount(make(), 'a1', { mode: 'move', targetId: 'a2' });
    expect(d.fixedBudgets![0].accountId).toBe('a2');
  });
});

describe('固定預算與備份', () => {
  it('完整備份匯出再匯入一致', () => {
    const d = postDueFixedBudgets(make(), at(2026, 12, 5), mk).data;
    const back = readBackup(exportJson(d));
    expect(back.type).toBe('full');
    expect(back.data.fixedBudgets).toEqual(d.fixedBudgets);
    expect((back.data as AppData).transactions[0].fixedBudgetId).toBe('f1');
  });
  it('舊備份（沒有這個欄位）匯入後不會多出欄位', () => {
    expect('fixedBudgets' in readBackup(exportJson(base())).data).toBe(false);
  });
  it('只匯入設定：舊的月份不會讓同一個月再長一次；舊設定檔不清掉固定預算', () => {
    const old = make();
    const now = postDueFixedBudgets(old, at(2026, 12, 5), mk).data;
    const s = readBackup(exportJson(old, 'settings'));
    if (s.type !== 'settings') throw new Error();
    expect(applySettingsImport(now, s.data).data.fixedBudgets![0].nextMonth).toBe('2027-01');
    const s2 = readBackup(exportJson(base(), 'settings'));
    if (s2.type !== 'settings') throw new Error();
    expect(applySettingsImport(now, s2.data).data.fixedBudgets).toHaveLength(1);
  });
});
