// 固定預算（3.6）：每個月到指定日期，自動長出一筆「未付預算」。
// - 長出來的就是一般的預算紀錄（多一個 fixedBudgetId），占用剩餘可用、付款、退回、刪除全部走現有的預算流程。
// - 同一條固定預算同時最多一筆未付：到日期時上一筆還沒處理，就不長新的，也不累積。
// - App 沒開：下次打開補長一筆（跳過好幾個月也只補一筆，日期寫最近那次）。
// - 當月沒有那天（29～31 號遇到小月）：當月最後一天。
// - 開關關掉：到日期不長；重新打開時不回頭補（畫面會問這一期要不要現在長一筆）。
// - 每一次用月份 'YYYY-MM' 代表；nextMonth＝下一次要處理的月份，只往前走。
//
// 資料格式：只新增兩個「可有可無」的欄位（AppData.fixedBudgets、Transaction.fixedBudgetId），資料版本不變。
import type { AppData, FixedBudget, Transaction } from './types';
import { chargeDate, dayKey, isPendingBudget, monthKey, occFirstFrom, periodKey, shiftPeriod, RECURRING_MAX_MONTHS } from './calc';

export class FixedBudgetError extends Error {}

const newId = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export interface FixedBudgetInput {
  name: string;
  amount: number;
  /** 每月幾號長出來（1～31） */
  day: number;
  categoryId: string;
  /** 只能是一般帳戶（和手動預算一樣） */
  accountId: string;
  enabled: boolean;
}

export const fixedList = (data: Pick<AppData, 'fixedBudgets'>): FixedBudget[] =>
  [...(data.fixedBudgets ?? [])].sort((a, b) => a.order - b.order);

/** 這條現在能不能長（帳戶、分類都還在，而且是一般帳戶） */
export function fixedBudgetProblem(data: AppData, f: FixedBudget): string | null {
  const acc = data.accounts.find((a) => a.id === f.accountId);
  if (!acc) return '帳戶已刪除，請重新選帳戶';
  if (acc.kind !== 'bank') return '預算只能掛在一般帳戶，請重新選帳戶';
  if (!data.categories.some((c) => c.id === f.categoryId && c.type === 'expense')) return '分類已刪除，請重新選分類';
  return null;
}

/** 這條固定預算目前還沒處理的那一筆（沒有＝undefined） */
export function pendingOfFixed(data: Pick<AppData, 'transactions'>, id: string): Transaction | undefined {
  return data.transactions.find((t) => t.fixedBudgetId === id && isPendingBudget(t));
}

function check(data: AppData, input: FixedBudgetInput) {
  if (!input.name.trim()) throw new FixedBudgetError('請輸入名稱');
  if (!(input.amount > 0) || !Number.isInteger(input.amount)) throw new FixedBudgetError('金額必須是大於 0 的整數');
  if (!Number.isInteger(input.day) || input.day < 1 || input.day > 31) throw new FixedBudgetError('日期要在 1～31 號之間');
  if (data.accounts.find((a) => a.id === input.accountId)?.kind !== 'bank') throw new FixedBudgetError('請選一般帳戶');
  if (!data.categories.some((c) => c.id === input.categoryId && c.type === 'expense')) throw new FixedBudgetError('請選支出分類');
}

/** 長出來的那一筆（就是一般的未付預算） */
function makeTx(f: FixedBudget, at: Date, id: string): Transaction {
  const iso = at.toISOString();
  return {
    id,
    type: 'expense',
    amount: f.amount,
    accountId: f.accountId,
    categoryId: f.categoryId,
    note: f.name,
    occurredAt: iso,
    reimbursable: false,
    budget: true,
    budgetStatus: 'pending',
    fixedBudgetId: f.id,
    createdAt: iso,
  };
}

/**
 * 打開 App、回到前景、跨日時跑：每一條開著的固定預算，把日期已經到（含今天）的月份處理掉。
 * 有未付的就只往前走、不新增；沒有才新增一筆（跳過好幾個月也只有一筆）。
 * 帳戶或分類有問題的先跳過（不往前走），改好之後下次再補。
 * 沒有任何變動時回傳原本的 data（呼叫端靠這個判斷要不要存檔）。
 */
export function postDueFixedBudgets(data: AppData, now: Date = new Date(), mkId: () => string = newId): { data: AppData; posted: Transaction[] } {
  const list = data.fixedBudgets;
  if (!list?.length) return { data, posted: [] };
  const today = dayKey(now);
  const posted: Transaction[] = [];
  let changed = false;
  const next = list.map((f) => {
    if (!f.enabled || fixedBudgetProblem(data, f)) return f;
    let m = f.nextMonth;
    let latest: Date | null = null;
    for (let i = 0; i < RECURRING_MAX_MONTHS; i++, m = shiftPeriod(m, 1)) {
      const d = chargeDate(f.day, m);
      if (dayKey(d) > today) break;
      latest = d;
    }
    if (!latest) return f;
    changed = true;
    if (!pendingOfFixed(data, f.id)) posted.push(makeTx(f, latest, mkId()));
    return { ...f, nextMonth: m };
  });
  if (!changed) return { data, posted };
  return { data: { ...data, fixedBudgets: next, transactions: [...data.transactions, ...posted] }, posted };
}

export function addFixedBudget(data: AppData, input: FixedBudgetInput, now: Date = new Date(), mkId: () => string = newId): { data: AppData; id: string } {
  check(data, input);
  const id = mkId();
  const list = data.fixedBudgets ?? [];
  const item: FixedBudget = {
    id,
    name: input.name.trim(),
    amount: input.amount,
    day: input.day,
    categoryId: input.categoryId,
    accountId: input.accountId,
    enabled: input.enabled,
    order: list.reduce((m, f) => Math.max(m, f.order), -1) + 1,
    nextMonth: occFirstFrom({ day: input.day }, now),
    createdAt: now.toISOString(),
  };
  return { data: { ...data, fixedBudgets: [...list, item] }, id };
}

/** 下一次要處理的月份：不往回走（這個月長過就不再長），也不回頭補已經過去的日期 */
function advance(f: Pick<FixedBudget, 'nextMonth'>, day: number, now: Date): string {
  const first = occFirstFrom({ day }, now);
  return f.nextMonth >= first ? f.nextMonth : first;
}

/** 修改只影響之後長出來的；已經長出來的那筆不跟著改 */
export function updateFixedBudget(data: AppData, id: string, input: FixedBudgetInput, now: Date = new Date()): AppData {
  const old = data.fixedBudgets?.find((f) => f.id === id);
  if (!old) throw new FixedBudgetError('找不到這條固定預算');
  check(data, input);
  const reschedule = old.day !== input.day || (!old.enabled && input.enabled);
  const item: FixedBudget = {
    ...old,
    name: input.name.trim(),
    amount: input.amount,
    day: input.day,
    categoryId: input.categoryId,
    accountId: input.accountId,
    enabled: input.enabled,
    nextMonth: reschedule ? advance(old, input.day, now) : old.nextMonth,
  };
  return { ...data, fixedBudgets: data.fixedBudgets!.map((f) => (f.id === id ? item : f)) };
}

export function setFixedBudgetEnabled(data: AppData, id: string, on: boolean, now: Date = new Date()): AppData {
  return {
    ...data,
    fixedBudgets: (data.fixedBudgets ?? []).map((f) =>
      f.id !== id || f.enabled === on ? f : { ...f, enabled: on, nextMonth: on ? advance(f, f.day, now) : f.nextMonth },
    ),
  };
}

/** 刪除固定預算：之後不再長；已經長出來的那筆留著（要不要取消由使用者決定） */
export function removeFixedBudget(data: AppData, id: string): AppData {
  return { ...data, fixedBudgets: (data.fixedBudgets ?? []).filter((f) => f.id !== id) };
}

/**
 * 「這一期的日期已經過了、而且這一期還沒有它長出來的紀錄、也沒有未付的」→ 回傳那個日期。
 * 新增或打開開關時用：問使用者要不要現在先長一筆。
 */
export function missedThisPeriod(data: AppData, id: string, now: Date = new Date()): Date | null {
  const f = data.fixedBudgets?.find((x) => x.id === id);
  if (!f || !f.enabled || fixedBudgetProblem(data, f) || pendingOfFixed(data, id)) return null;
  const sd = data.settings.settleDay;
  const cur = periodKey(now, sd);
  if (data.transactions.some((t) => t.fixedBudgetId === id && periodKey(t.occurredAt, sd) === cur)) return null;
  const m = monthKey(now);
  for (const k of [shiftPeriod(m, -1), m, shiftPeriod(m, 1)]) {
    const d = chargeDate(f.day, k);
    if (periodKey(d, sd) === cur && dayKey(d) < dayKey(now)) return d;
  }
  return null;
}

/** 使用者選「現在先長一筆」：日期寫現在 */
export function growFixedNow(data: AppData, id: string, now: Date = new Date(), mkId: () => string = newId): AppData {
  const f = data.fixedBudgets?.find((x) => x.id === id);
  if (!f) throw new FixedBudgetError('找不到這條固定預算');
  const problem = fixedBudgetProblem(data, f);
  if (problem) throw new FixedBudgetError(problem);
  if (pendingOfFixed(data, id)) throw new FixedBudgetError('這條還有一筆沒處理的預算');
  return { ...data, transactions: [...data.transactions, makeTx(f, now, mkId())] };
}

/**
 * 匯入備份、升級資料時修正清單。沒有這個欄位＝原樣不動（舊備份匯出再匯入要一模一樣）。
 * 壞掉的項目（缺名稱、金額不對）拿掉；日期超出範圍夾回範圍；nextMonth 格式不對＝從今天起算。
 */
export function normalizeFixedBudgets<T extends { fixedBudgets?: unknown }>(data: T, now: Date = new Date()): T {
  if (data.fixedBudgets === undefined) return data;
  const raw = Array.isArray(data.fixedBudgets) ? (data.fixedBudgets as Partial<FixedBudget>[]) : [];
  const out: FixedBudget[] = [];
  raw.forEach((f, i) => {
    if (!f || typeof f !== 'object') return;
    if (typeof f.id !== 'string' || !f.id) return;
    if (typeof f.name !== 'string' || !f.name.trim()) return;
    if (typeof f.amount !== 'number' || !(f.amount > 0)) return;
    const day = Math.min(31, Math.max(1, Math.round(typeof f.day === 'number' && Number.isFinite(f.day) ? f.day : 1)));
    out.push({
      id: f.id,
      name: f.name,
      amount: Math.round(f.amount),
      day,
      categoryId: typeof f.categoryId === 'string' ? f.categoryId : '',
      accountId: typeof f.accountId === 'string' ? f.accountId : '',
      enabled: f.enabled === true,
      order: typeof f.order === 'number' ? f.order : i,
      nextMonth: typeof f.nextMonth === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(f.nextMonth) ? f.nextMonth : occFirstFrom({ day }, now),
      createdAt: typeof f.createdAt === 'string' ? f.createdAt : now.toISOString(),
    });
  });
  return { ...data, fixedBudgets: out };
}

/** 只匯入設定時：同一條在現在的資料裡已經處理到比較後面 → 用比較後面的，避免同一個月再長一次 */
export function laterFixedNext(incoming: FixedBudget, current: FixedBudget | undefined): FixedBudget {
  return current && current.nextMonth > incoming.nextMonth ? { ...incoming, nextMonth: current.nextMonth } : incoming;
}
