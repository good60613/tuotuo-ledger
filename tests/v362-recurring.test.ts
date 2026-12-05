// 3.6.2「定期」：定期扣款＋固定預算合併，兩種都是「時間到了建一筆未付預算」。對照工單第 2、3 節與驗收 4～12。
// 2026-11-22 是星期日 → 11/11、11/18、11/25、12/2 都是星期三。
import { describe, expect, it } from 'vitest';
import { allBalances, dayKey, spendableTotal, totals, periodKey, recurringPeriodTotal, chargeDate } from '../src/data/calc';
import {
  addRecurring, updateRecurring, removeRecurring, postDueRecurring, setRecurringEnabled, pendingOfRecurring,
  normalizeRecurring, laterNext, scheduleLabel, nextChargeDate, RecurringError, type RecurringInput,
} from '../src/data/recurring';
import { deleteTransaction, removeAccount, removeCategory, updateTransaction } from '../src/data/ops';
import { markBudgetPaid, revertBudgetPaid } from '../src/data/budget';
import { emptyData, sampleData } from '../src/data/seed';
import { exportJson, parseBackup, readBackup, applySettingsImport } from '../src/data/backup';
import { migrate } from '../src/data/migrate';
import { DATA_VERSION, type AppData, type Recurring } from '../src/data/types';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h, 0);
let n = 0;
const mk = () => `x${++n}`;

/** 結算日 5 號；現金 10,000、郵局 0、LINE Pay 1,000 */
function base(): AppData {
  const d = emptyData();
  d.settings.settleDay = 5;
  d.accounts = [
    { id: 'cash', name: '現金', kind: 'bank', initialBalance: 10000, order: 0 },
    { id: 'post', name: '郵局', kind: 'bank', initialBalance: 0, order: 1 },
    { id: 'lp', name: 'LINE Pay', kind: 'ewallet', initialBalance: 1000, order: 0 },
  ];
  return d;
}
const common = { categoryId: 'c-e1', accountId: 'cash' };
const HBO: RecurringInput = { ...common, kind: 'charge', name: 'HBO', amount: 390, day: 7 };
const HAIR: RecurringInput = { ...common, kind: 'budget', name: '剪頭髮', amount: 500, day: 5 };
const WEEKLY: RecurringInput = { ...common, kind: 'charge', name: '健身房', amount: 100, freq: 'week', weekday: 3, day: 1 };
const YEARLY: RecurringInput = { ...common, kind: 'charge', name: '網域', amount: 1490, freq: 'year', monthOfYear: 3, day: 15 };
const add = (d: AppData, input: RecurringInput, now: Date) => addRecurring(d, input, now, mk).data;
const made = (d: AppData) => d.transactions.filter((t) => t.recurringId && t.budget);

describe('定期扣款：扣款日前一天建預算（驗收 4、5）', () => {
  it('前一天建一筆未付預算，日期是真正的扣款日、有扣款記號；不自動記支出', () => {
    const d = add(base(), HBO, at(2026, 11, 1));
    expect(postDueRecurring(d, at(2026, 11, 5)).posted).toHaveLength(0);
    const r = postDueRecurring(d, at(2026, 11, 6, 0), mk);
    expect(r.posted).toHaveLength(1);
    const t = r.posted[0];
    expect(t).toMatchObject({ type: 'expense', budget: true, budgetStatus: 'pending', amount: 390, note: 'HBO', accountId: 'cash', recurringKind: 'charge', recurringMonth: '2026-11' });
    expect(dayKey(t.occurredAt)).toBe('2026-11-07');
    // 預算不扣帳戶、不算支出；剩餘可用由預算自己占用
    expect(allBalances(r.data).get('cash')).toBe(10000);
    expect(totals(r.data, { period: periodKey(at(2026, 11, 7), 5) }).expense).toBe(0);
    expect(spendableTotal(r.data, at(2026, 11, 6))).toBe(9610);
    // 同一天、之後再跑都不重複；扣款日過了也不會自動記支出
    expect(postDueRecurring(r.data, at(2026, 11, 6, 23)).posted).toHaveLength(0);
    expect(postDueRecurring(r.data, at(2026, 11, 20)).posted).toHaveLength(0);
    expect(r.data.transactions.filter((t) => !t.budget)).toHaveLength(0);
  });

  it('上一期沒處理，下一期照樣建一筆', () => {
    const a = postDueRecurring(add(base(), HBO, at(2026, 11, 1)), at(2026, 11, 6), mk).data;
    const b = postDueRecurring(a, at(2026, 12, 6), mk);
    expect(b.posted).toHaveLength(1);
    expect(made(b.data)).toHaveLength(2);
    expect(spendableTotal(b.data, at(2026, 12, 6))).toBe(10000 - 780);
  });

  it('按已支付、退回：跟手動預算一樣（驗收 7）', () => {
    const r = postDueRecurring(add(base(), HBO, at(2026, 11, 1)), at(2026, 11, 6), mk);
    const id = r.posted[0].id;
    const paid = markBudgetPaid(r.data, [{ id, amount: 390, accountId: 'lp' }], at(2026, 11, 7), mk);
    expect(allBalances(paid).get('lp')).toBe(610);
    expect(pendingOfRecurring(paid, r.data.recurring[0].id)).toBeUndefined();
    expect(postDueRecurring(paid, at(2026, 11, 20)).posted).toHaveLength(0);
    const back = revertBudgetPaid(paid, id);
    expect(allBalances(back).get('lp')).toBe(1000);
    // 取消（刪掉）那筆：同一期不會再建
    const cancelled = deleteTransaction(r.data, id);
    expect(spendableTotal(cancelled, at(2026, 11, 8))).toBe(10000);
    expect(postDueRecurring(cancelled, at(2026, 11, 20)).posted).toHaveLength(0);
  });

  it('31 號遇到小月：30 號扣、29 號建', () => {
    const d = add(base(), { ...HBO, day: 31 }, at(2026, 11, 1));
    expect(postDueRecurring(d, at(2026, 11, 28)).posted).toHaveLength(0);
    const p = postDueRecurring(d, at(2026, 11, 29), mk).posted;
    expect(dayKey(p[0].occurredAt)).toBe('2026-11-30');
  });

  it('每週：每週二建一筆週三的；每年：3/14 建 3/15 的；2/29 平年用 2/28', () => {
    let d = add(base(), WEEKLY, at(2026, 11, 5));
    expect(d.recurring[0].nextMonth).toBe('2026-11-11');
    const w = postDueRecurring(d, at(2026, 11, 17), mk);
    expect(w.posted.map((t) => dayKey(t.occurredAt))).toEqual(['2026-11-11', '2026-11-18']);
    d = add(base(), YEARLY, at(2026, 11, 22));
    expect(postDueRecurring(d, at(2027, 3, 13)).posted).toHaveLength(0);
    expect(dayKey(postDueRecurring(d, at(2027, 3, 14), mk).posted[0].occurredAt)).toBe('2027-03-15');
    d = add(base(), { ...YEARLY, monthOfYear: 2, day: 29 }, at(2027, 1, 10));
    expect(dayKey(postDueRecurring(d, at(2027, 2, 27), mk).posted[0].occurredAt)).toBe('2027-02-28');
  });
});

describe('定期預算：當天建、不堆疊（驗收 6）', () => {
  it('設定日當天建一筆，有預算記號；上一筆沒處理就不再建；處理後下一期照常', () => {
    const d = add(base(), HAIR, at(2026, 12, 3));
    expect(postDueRecurring(d, at(2026, 12, 4)).posted).toHaveLength(0);
    const first = postDueRecurring(d, at(2026, 12, 5, 0), mk);
    expect(first.posted[0]).toMatchObject({ budget: true, budgetStatus: 'pending', recurringKind: 'budget', amount: 500 });
    expect(dayKey(first.posted[0].occurredAt)).toBe('2026-12-05');
    const second = postDueRecurring(first.data, at(2027, 1, 5), mk);
    expect(second.posted).toHaveLength(0);
    expect(second.data.recurring[0].nextMonth).toBe('2027-02');
    const paid = markBudgetPaid(second.data, [{ id: first.posted[0].id, amount: 450 }], at(2027, 1, 6), mk);
    expect(postDueRecurring(paid, at(2027, 1, 20)).posted).toHaveLength(0); // 1 月已經過了這次
    expect(postDueRecurring(paid, at(2027, 2, 5), mk).posted).toHaveLength(1);
  });
});

describe('App 沒開、開關、新增、修改、刪除（驗收 9、10）', () => {
  it('幾天沒開：扣款補建每一期（日期是原扣款日）、預算最多補一筆，都不重複', () => {
    let d = add(base(), HBO, at(2026, 8, 1));
    d = add(d, HAIR, at(2026, 8, 1));
    const r = postDueRecurring(d, at(2026, 11, 10), mk);
    expect(r.posted.filter((t) => t.recurringKind === 'charge').map((t) => dayKey(t.occurredAt))).toEqual(['2026-08-07', '2026-09-07', '2026-10-07', '2026-11-07']);
    expect(r.posted.filter((t) => t.recurringKind === 'budget').map((t) => dayKey(t.occurredAt))).toEqual(['2026-11-05']);
    expect(postDueRecurring(r.data, at(2026, 11, 10)).posted).toHaveLength(0);
    expect(postDueRecurring(r.data, at(2026, 11, 30)).posted).toHaveLength(0);
  });

  it('關掉某條：到期不建；再打開不補關閉期間的', () => {
    let d = add(base(), HBO, at(2026, 11, 1));
    const id = d.recurring[0].id;
    d = setRecurringEnabled(d, id, false, at(2026, 11, 1));
    expect(postDueRecurring(d, at(2026, 12, 20)).posted).toHaveLength(0);
    d = setRecurringEnabled(d, id, true, at(2026, 12, 20));
    expect(d.recurring[0].nextMonth).toBe('2027-01');
    expect(postDueRecurring(d, at(2026, 12, 20)).posted).toHaveLength(0);
    // 打開那天剛好是建立日（扣款日前一天）→ 這次照建
    let e = add(base(), HBO, at(2026, 11, 1));
    e = setRecurringEnabled(e, e.recurring[0].id, false);
    e = setRecurringEnabled(e, e.recurring[0].id, true, at(2026, 12, 6));
    expect(e.recurring[0].nextMonth).toBe('2026-12');
  });

  it('新增時這一期的建立時間已過 → 從下一期開始（扣款日當天新增的扣款也是）', () => {
    expect(add(base(), HBO, at(2026, 11, 7)).recurring[0].nextMonth).toBe('2026-12');
    expect(add(base(), HBO, at(2026, 11, 6)).recurring[0].nextMonth).toBe('2026-11');
    expect(add(base(), HAIR, at(2026, 12, 5)).recurring[0].nextMonth).toBe('2026-12');
    expect(add(base(), HAIR, at(2026, 12, 6)).recurring[0].nextMonth).toBe('2027-01');
  });

  it('修改只影響之後；刪除規則保留已建的預算；編輯建出來的那筆仍記得是哪一期', () => {
    let d = postDueRecurring(add(base(), HBO, at(2026, 11, 1)), at(2026, 11, 6), mk).data;
    const id = d.recurring[0].id;
    d = updateRecurring(d, id, { ...HBO, amount: 490 }, at(2026, 11, 8));
    expect(made(d)[0].amount).toBe(390);
    const t = made(d)[0];
    d = updateTransaction(d, t.id, { type: 'expense', amount: 400, accountId: 'post', categoryId: 'c-e1', note: 'HBO', occurredAt: t.occurredAt, budget: true });
    expect(made(d)[0]).toMatchObject({ recurringMonth: '2026-11', recurringKind: 'charge', amount: 400 });
    expect(postDueRecurring(d, at(2026, 11, 20)).posted).toHaveLength(0);
    const after = postDueRecurring(d, at(2026, 12, 6), mk);
    expect(after.posted[0].amount).toBe(490);
    expect(removeRecurring(after.data, id).transactions).toHaveLength(2);
    // 種類不能改：拿預算的輸入改扣款，仍是扣款
    expect(updateRecurring(d, id, { ...HBO, kind: 'budget' }, at(2026, 11, 8)).recurring[0].kind).toBe('charge');
  });

  it('帳戶只能是一般帳戶；帳戶刪掉（連紀錄）先不建，搬到別的帳戶就跟著搬；分類同理', () => {
    expect(() => add(base(), { ...HBO, accountId: 'lp' }, at(2026, 11, 1))).toThrow(RecurringError);
    const d0 = add(base(), HBO, at(2026, 11, 1));
    const del = removeAccount(d0, 'cash', { mode: 'deleteRecords' });
    expect(postDueRecurring(del, at(2026, 11, 6)).posted).toHaveLength(0);
    expect(del.recurring[0].nextMonth).toBe('2026-11');
    expect(removeAccount(d0, 'cash', { mode: 'move', targetId: 'post' }).recurring[0].accountId).toBe('post');
    expect(removeCategory(d0, 'c-e1', { mode: 'move', targetId: 'c-e2' }).recurring[0].categoryId).toBe('c-e2');
  });

  it('輸入檢查；取消方式只存在扣款', () => {
    const d = base();
    for (const bad of [{ name: ' ' }, { amount: 0 }, { amount: 1.5 }, { day: 32 }, { accountId: 'x' }, { categoryId: 'x' }, { kind: 'x' as never }])
      expect(() => add(d, { ...HBO, ...bad }, at(2026, 11, 1))).toThrow(RecurringError);
    expect(() => add(d, { ...WEEKLY, weekday: undefined }, at(2026, 11, 1))).toThrow(RecurringError);
    expect(() => add(d, { ...YEARLY, monthOfYear: 4, day: 31 }, at(2026, 11, 1))).toThrow(RecurringError);
    const c = add(d, { ...HBO, cancelVia: 'web', cancelNote: ' https://x ' }, at(2026, 11, 1)).recurring[0];
    expect([c.cancelVia, c.cancelNote]).toEqual(['web', 'https://x']);
    const b = add(d, { ...HAIR, cancelVia: 'web', cancelNote: 'x' }, at(2026, 11, 1)).recurring[0];
    expect('cancelVia' in b || 'cancelNote' in b).toBe(false);
  });

  it('清單文字與下次日期（扣款顯示真正的扣款日）', () => {
    expect(scheduleLabel({ freq: 'week', weekday: 3, day: 1 })).toBe('每週三');
    expect(scheduleLabel({ day: 12 })).toBe('每月 12 號');
    expect(scheduleLabel({ freq: 'year', monthOfYear: 3, day: 15 })).toBe('每年 3/15');
    expect(dayKey(nextChargeDate(add(base(), HBO, at(2026, 11, 1)).recurring[0]))).toBe('2026-11-07');
  });
});

describe('剩餘可用：拿掉偷偷占用（驗收 8）', () => {
  it('還沒建出來的扣款不占用；建出來後由預算占用', () => {
    const d = add(base(), HBO, at(2026, 11, 1));
    expect(spendableTotal(d, at(2026, 11, 5))).toBe(10000);
    const r = postDueRecurring(d, at(2026, 11, 6), mk);
    expect(spendableTotal(r.data, at(2026, 11, 6))).toBe(9610);
    const paid = markBudgetPaid(r.data, [{ id: r.posted[0].id, amount: 390 }], at(2026, 11, 7), mk);
    expect(spendableTotal(paid, at(2026, 11, 7))).toBe(9610);
    expect(allBalances(paid).get('cash')).toBe(9610);
  });

  it('本期合計：已建的照金額＋這期之後還會建的；關掉的、預算有未付的不算之後的', () => {
    let d = add(base(), HBO, at(2026, 11, 5));
    d = add(d, WEEKLY, at(2026, 11, 5)); // 11/11、11/18、11/25、12/2
    d = add(d, YEARLY, at(2026, 11, 5)); // 明年 3 月，不算
    expect(recurringPeriodTotal(d, at(2026, 11, 5))).toBe(390 + 400);
    d = postDueRecurring(d, at(2026, 11, 12), mk).data;
    expect(recurringPeriodTotal(d, at(2026, 11, 12))).toBe(390 + 400);
    d = setRecurringEnabled(d, d.recurring[1].id, false);
    expect(recurringPeriodTotal(d, at(2026, 11, 12))).toBe(390 + 100); // 關掉後只算已建的 11/11
  });
});

describe('範例資料', () => {
  it('一年中每一天安裝，剩餘可用都是 30,000；這一期的扣款已經建好、不會再建一筆', () => {
    for (let i = 0; i < 366; i += 7) {
      const now = new Date(2026, 0, 1 + i, 9);
      const d = sampleData(now);
      expect(spendableTotal(d, now), now.toDateString()).toBe(30000);
      expect(postDueRecurring(d, now).posted, now.toDateString()).toHaveLength(0);
    }
  });
});

// ---------------- 搬資料（第 3 節、驗收 11、12） ----------------

/** 3.6 的資料（資料版本 7）：定期扣款兩條（一條已自動記過 11 月）、固定預算一條（11/5 長過一筆還沒付）、總開關照參數 */
function v36(recurringEnabled?: boolean) {
  const d = base() as unknown as Record<string, unknown> & AppData;
  return {
    ...d,
    version: 7,
    settings: { ...d.settings, ...(recurringEnabled === undefined ? {} : { recurringEnabled }) },
    recurring: [
      { id: 'r1', name: 'HBO', amount: 390, day: 7, categoryId: 'c-e1', accountId: 'cash', order: 0, nextMonth: '2026-12', createdAt: 'x' },
      { id: 'r2', name: 'Spotify', amount: 149, day: 20, categoryId: 'c-e1', accountId: 'lp', order: 1, nextMonth: '2026-11', createdAt: 'x', cancelVia: 'store' },
    ],
    fixedBudgets: [{ id: 'f1', name: '剪頭髮', amount: 500, day: 5, categoryId: 'c-e1', accountId: 'cash', enabled: true, order: 0, nextMonth: '2026-12', createdAt: 'x' }],
    transactions: [
      { id: 't1', type: 'expense', amount: 390, accountId: 'cash', categoryId: 'c-e1', note: 'HBO', occurredAt: new Date(2026, 10, 7, 23, 59).toISOString(), reimbursable: false, recurringId: 'r1', recurringMonth: '2026-11', createdAt: 'x' },
      { id: 't2', type: 'expense', amount: 500, accountId: 'cash', categoryId: 'c-e1', note: '剪頭髮', occurredAt: new Date(2026, 10, 5).toISOString(), reimbursable: false, budget: true, budgetStatus: 'pending', fixedBudgetId: 'f1', createdAt: 'x' },
    ],
  };
}

describe('升級 3.6 → 3.6.2', () => {
  it('舊扣款、舊固定預算都在定期清單；以前自動記的支出原封不動；長出來的預算接上新規則', () => {
    const m = migrate(v36());
    expect(m.version).toBe(DATA_VERSION);
    expect(DATA_VERSION).toBe(8);
    expect('fixedBudgets' in m).toBe(false);
    expect('recurringEnabled' in m.settings).toBe(false);
    expect(m.recurring.map((r) => [r.id, r.kind, r.enabled])).toEqual([['r1', 'charge', true], ['r2', 'charge', true], ['f1', 'budget', true]]);
    expect(m.recurring[2]).toMatchObject({ day: 5, nextMonth: '2026-12', order: 2, accountId: 'cash' });
    expect(m.recurring[1].cancelVia).toBe('store');
    expect(m.transactions[0]).toEqual(v36().transactions[0]);
    expect(m.transactions[1]).toMatchObject({ recurringId: 'f1', recurringMonth: '2026-11', recurringKind: 'budget', budget: true });
    expect('fixedBudgetId' in m.transactions[1]).toBe(false);
  });

  it('已扣過的那一期不再建；固定預算還有未付 → 不堆疊；掛小帳戶的扣款先不建', () => {
    const m = migrate(v36());
    // 11/10 打開：r1 11 月已記過、nextMonth 已在 12 月；f1 下一次 12/5；r2 掛 LINE Pay → 要改帳戶
    expect(postDueRecurring(m, at(2026, 11, 10)).posted).toHaveLength(0);
    const r = postDueRecurring(m, at(2026, 12, 6), mk);
    expect(r.posted.map((t) => [t.recurringId, t.recurringMonth])).toEqual([['r1', '2026-12']]); // f1 還有 11 月未付 → 不建
    // 就算 nextMonth 被弄回去，同一期也不會再建（對整本帳的 recurringId@recurringMonth）
    const rewound = { ...m, recurring: m.recurring.map((x) => (x.id === 'r1' ? { ...x, nextMonth: '2026-11' } : x)) };
    expect(postDueRecurring(rewound, at(2026, 11, 10)).posted).toHaveLength(0);
  });

  it('還沒扣、還沒記的這一期：照新規則前一天建', () => {
    const d = v36();
    d.transactions = [d.transactions[1]];
    d.recurring[0].nextMonth = '2026-11';
    const m = migrate(d);
    expect(postDueRecurring(m, at(2026, 11, 5)).posted).toHaveLength(0);
    expect(postDueRecurring(m, at(2026, 11, 6), mk).posted.map((t) => dayKey(t.occurredAt))).toEqual(['2026-11-07']);
  });

  it('舊總開關是關的 → 搬過去的每條扣款都關；固定預算照自己的開關', () => {
    const m = migrate(v36(false));
    expect(m.recurring.map((r) => r.enabled)).toEqual([false, false, true]);
  });

  it('3.6「現在先長一筆」長在還沒處理的月份：不會讓那個月被當成處理過', () => {
    const d = v36();
    // 結算日 25、日期 26：12/10 新增後先長一筆（日期 12/10），nextMonth 是 12 月
    d.settings.settleDay = 25;
    d.fixedBudgets = [{ ...d.fixedBudgets[0], day: 26, nextMonth: '2026-12' }];
    d.transactions = [{ ...d.transactions[1], occurredAt: new Date(2026, 11, 10).toISOString() }];
    const m = migrate(d);
    expect(m.transactions[0].recurringMonth).toBe('2026-11');
    // 付掉之後，12/26 照常建
    const paid = markBudgetPaid(m, [{ id: 't2', amount: 500 }], at(2026, 12, 11), mk);
    expect(postDueRecurring(paid, at(2026, 12, 26), mk).posted.filter((t) => t.recurringId === 'f1')).toHaveLength(1);
  });

  it('id 撞到時固定預算換一個 id，長出來的那筆跟著換', () => {
    const d = v36();
    d.fixedBudgets = [{ ...d.fixedBudgets[0], id: 'r1' }];
    d.transactions = [d.transactions[0], { ...d.transactions[1], fixedBudgetId: 'r1' } as typeof d.transactions[1]];
    const m = migrate(d);
    expect(m.recurring.map((r) => r.id)).toEqual(['r1', 'r2', 'r1-b']);
    expect(m.transactions[1].recurringId).toBe('r1-b');
    expect(m.transactions[0].recurringId).toBe('r1');
  });
});

describe('備份（驗收 12）', () => {
  it('3.6 完整備份匯入自動搬；3.5（沒有固定預算）、更舊的 v5、v1 也能升', () => {
    const file = JSON.stringify({ app: 'ledger-app', type: 'full', fileVersion: 2, exportedAt: 'x', data: v36() });
    const back = parseBackup(file);
    expect(back.recurring.map((r) => r.kind)).toEqual(['charge', 'charge', 'budget']);
    const { fixedBudgets: _f, ...v35 } = v36();
    expect(parseBackup(JSON.stringify(v35)).recurring.map((r) => r.kind)).toEqual(['charge', 'charge']);
    const { recurring: _r, fixedBudgets: _g, ...v5 } = { ...v36(), version: 5 };
    expect(parseBackup(JSON.stringify(v5)).recurring).toEqual([]);
    expect(migrate({ ...v5, version: 1 }).version).toBe(8);
  });

  it('匯出再匯入一致（完整、只有設定）', () => {
    let d = add(base(), HBO, at(2026, 11, 1));
    d = add(d, { ...WEEKLY, cancelVia: 'app' }, at(2026, 11, 1));
    d = add(d, HAIR, at(2026, 11, 1));
    d = setRecurringEnabled(d, d.recurring[1].id, false);
    d = postDueRecurring(d, at(2026, 11, 6), mk).data;
    const back = parseBackup(exportJson(d));
    const plain = JSON.parse(JSON.stringify(d));
    expect(back.recurring).toEqual(plain.recurring);
    expect(back.transactions).toEqual(plain.transactions);
    expect(back.settings).toEqual(plain.settings);
    expect(parseBackup(exportJson(back))).toEqual(back);
    const s = readBackup(exportJson(d, 'settings'));
    expect(s.data.recurring).toEqual(d.recurring);
  });

  it('只匯入舊的設定檔：已處理過的那一期不會再建一次', () => {
    const start = add(base(), HBO, at(2026, 11, 1));
    const old = readBackup(exportJson(start, 'settings'));
    const cur = postDueRecurring(start, at(2026, 11, 6), mk).data;
    if (old.type !== 'settings') throw new Error('應該是設定檔');
    const { data } = applySettingsImport(cur, old.data);
    expect(data.recurring[0].nextMonth).toBe('2026-12');
    expect(postDueRecurring(data, at(2026, 11, 20)).posted).toHaveLength(0);
  });

  it('改壞的備份：壞項目、重複 id 拿掉；種類、開關、日期、key 修正', () => {
    const now = at(2026, 11, 22);
    const ok = { id: 'a', kind: 'charge', enabled: true, name: 'HBO', amount: 390, day: 7, categoryId: 'c', accountId: 'cash', order: 0, nextMonth: '2026-12', createdAt: 'x' };
    const out = normalizeRecurring({
      recurring: [ok, { ...ok }, { ...ok, id: 'b', kind: 'weird', enabled: 'yes', day: 40, nextMonth: 'xx' }, { ...ok, id: 'c', name: '' }, { ...ok, id: 'd', freq: 'week', weekday: 3, nextMonth: '2026-11-24' }, null],
    } as { recurring?: unknown }, now).recurring;
    expect(out.map((r) => r.id)).toEqual(['a', 'b', 'd']);
    expect(out[0]).toEqual(ok);
    expect(out[1]).toMatchObject({ kind: 'charge', enabled: true, day: 31, nextMonth: '2026-11' });
    expect(out[2].nextMonth).toBe('2026-11-25');
  });

  it('只匯入設定：週期不同時比日期，不會讓已處理過的再建', () => {
    const cur = { id: 'a', kind: 'charge', enabled: true, name: 'x', amount: 1, freq: 'week', weekday: 3, day: 1, categoryId: 'c', accountId: 'cash', order: 0, nextMonth: '2026-12-09', createdAt: 'x' } as Recurring;
    const inc = { ...cur, freq: undefined, weekday: undefined, day: 7, nextMonth: '2026-11' } as Recurring;
    expect(laterNext(inc, cur).nextMonth).toBe('2027-01');
    expect(dayKey(chargeDate(31, '2026-02'))).toBe('2026-02-28');
  });
});
