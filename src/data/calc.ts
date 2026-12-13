// 計算規則。餘額一律從紀錄推算，不另外存「目前餘額」，避免重複扣款或對不上。
//
// 第二批（PK 2026-11-08 定案）：主帳與小帳戶分開。
// - 主帳＝一般帳戶（bank）。「全部帳戶」、剩餘可用、收支統計都只看主帳。
// - 轉入電子卡、電子錢包＝主帳支出（儲值即視為花掉）；小帳戶內的消費不算主帳。
// - 轉入投資、儲蓄＝轉帳，不算支出。
// - 調整、市值、配息、費用、利息、損益都不算主帳收支。
// - 本月收支、統計、日曆、曲線依「結算期」計算；當日收支照日曆日。
//
// 第四批（PK 定案）：預算。預算紀錄不扣帳戶、不算當月支出；剩餘可用扣掉「未付」的預算。
// 真的付錢時另外新增一筆一般支出（扣帳戶、算當月支出），預算同時改成已付（見 budget.ts）。
import type { Account, AccountKind, AppData, Recurring, RecurringFreq, Transaction } from './types';

/** 算進「剩餘可用金額」的帳戶類型：只有一般帳戶 */
export const SPENDABLE_KINDS: AccountKind[] = ['bank'];

/** 從主帳轉進來算「主帳支出」的小帳戶類型 */
export const TOPUP_KINDS: AccountKind[] = ['easycard', 'ewallet'];

/**
 * 可以用來還朋友錢的帳戶類型（2.0 修正批 PK 定案）：一般帳戶、電子卡、電子錢包。
 * 儲蓄、投資、其他轉出是轉帳、不算支出，用它們還錢會讓這筆朋友付永遠不算成支出，所以不行。
 */
export const OWED_REPAY_KINDS: AccountKind[] = ['bank', ...TOPUP_KINDS];

/** 統計分類裡「儲值」的假分類 id（後面接小帳戶類型，例如 '__topup:easycard'） */
export const TOPUP_CAT_PREFIX = '__topup:';

// ---------------- 餘額 ----------------

/** 一筆紀錄對各帳戶餘額的影響（2.3：前餘額查表也用它，確保和帳戶餘額同一套算法） */
export function balanceDeltas(t: Transaction): [string | undefined, number][] {
  switch (t.type) {
    case 'income':
      return [[t.accountId, t.amount]];
    case 'expense':
      // 預算只是把錢圈起來，不扣帳戶；真正扣款的是付款時新增的那筆支出
      if (t.budget) return [];
      // 報帳支出也會扣款（先扣款，之後報帳入帳再加回）
      return [[t.accountId, -t.amount]];
    case 'transfer':
      return [[t.accountId, -t.amount], [t.toAccountId, t.amount]];
    case 'reimburse_in':
      return [[t.toAccountId, t.amount]];
    case 'adjust':
      return [[t.accountId, t.adjustDir === 'down' ? -t.amount : t.amount]];
    case 'owed_repay':
      // 還朋友錢：從選的帳戶扣款（任何帳戶都可以）
      return [[t.accountId, -t.amount]];
    // 'owed'（朋友付）不動任何帳戶
    default:
      // valuation 不動餘額
      return [];
  }
}

export function balanceOf(accountId: string, accounts: Account[], txs: Transaction[]): number {
  const acc = accounts.find((a) => a.id === accountId);
  let b = acc ? acc.initialBalance : 0;
  for (const t of txs) for (const [id, v] of balanceDeltas(t)) if (id === accountId) b += v;
  return b;
}

/**
 * 每個帳戶的「帳上餘額」。投資標的的帳上餘額只是買賣金額的淨額，
 * 要看現值請用 holdingStats / ballTotal。
 */
export function allBalances(data: Pick<AppData, 'accounts' | 'transactions'>): Map<string, number> {
  const m = new Map<string, number>();
  for (const a of data.accounts) m.set(a.id, a.initialBalance);
  for (const t of data.transactions)
    for (const [id, v] of balanceDeltas(t)) if (id && m.has(id)) m.set(id, (m.get(id) ?? 0) + v);
  return m;
}

/** 是否為「未付」的預算 */
export function isPendingBudget(t: Transaction): boolean {
  return t.type === 'expense' && !!t.budget && t.budgetStatus !== 'paid';
}

/** 各帳戶未付預算合計（帳戶卡片的「預算 1,000」） */
export function pendingBudgetByAccount(data: Pick<AppData, 'transactions'>): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of data.transactions) if (isPendingBudget(t)) m.set(t.accountId, (m.get(t.accountId) ?? 0) + t.amount);
  return m;
}

/** 一般帳戶上未付預算合計（首頁「已圈預算」） */
export function pendingBudgetTotal(data: Pick<AppData, 'accounts' | 'transactions'>): number {
  const kindOf = kindLookup(data.accounts);
  return data.transactions
    .filter((t) => isPendingBudget(t) && SPENDABLE_KINDS.includes(kindOf(t.accountId) as AccountKind))
    .reduce((s, t) => s + t.amount, 0);
}

/** 是否為「還沒還」的朋友付 */
export function isPendingOwed(t: Transaction): boolean {
  return t.type === 'owed' && t.owedStatus !== 'paid';
}

/** 未還朋友錢合計（首頁剩餘可用旁的「朋友付 600」） */
export function pendingOwedTotal(data: Pick<AppData, 'transactions'>): number {
  return data.transactions.filter(isPendingOwed).reduce((s, t) => s + t.amount, 0);
}

/** 一般帳戶餘額合計（帳戶加總） */
export function bankTotal(data: Pick<AppData, 'accounts' | 'transactions'>): number {
  const bal = allBalances(data);
  return data.accounts
    .filter((a) => SPENDABLE_KINDS.includes(a.kind))
    .reduce((s, a) => s + (bal.get(a.id) ?? 0), 0);
}

/**
 * 剩餘可用＝一般帳戶加總－未付預算－未還朋友錢（2.0）。
 * （3.6.2 起不再另外預留還沒建出來的定期扣款：定期建出來的預算自己占用。）
 * 我先付、報帳還沒收回的錢不先加回，等真的入帳才算（保守）。
 */
export function spendableTotal(data: SpendableData, now: Date = new Date()): number {
  void now;
  return bankTotal(data) - pendingBudgetTotal(data) - pendingOwedTotal(data);
}

type SpendableData = Pick<AppData, 'accounts' | 'transactions'>;

// ---------------- 定期（補強批起；3.6.2 合併定期扣款與固定預算） ----------------

/** 定期扣款在某個月份（'YYYY-MM'）的扣款日（當地 0 點）。當月沒有那天＝當月最後一天 */
export function chargeDate(day: number, month: string): Date {
  const [y, mo] = month.split('-').map(Number);
  return new Date(y, mo - 1, Math.min(Math.max(1, day), daysIn(y, mo - 1)));
}

/** 防呆：一次最多往後看幾次（資料亂掉時不會跑不完；每週 240 次≈4 年半） */
export const RECURRING_MAX_MONTHS = 240;

// 3.x 週期（每週／每月／每年）。每一次扣款用一個「key」代表（存在 nextMonth、recurringMonth）：
// 每月 'YYYY-MM'、每年 'YYYY'、每週＝那天 'YYYY-MM-DD'。
type Sched = Pick<Recurring, 'freq' | 'day' | 'weekday' | 'monthOfYear'>;

/** 週期，缺值＝每月 */
export const freqOf = (r: Pick<Recurring, 'freq'>): RecurringFreq => r.freq ?? 'month';

/** 這一次（key）的扣款日（當地 0 點）。月底、2/29 遇到沒有那天＝當月最後一天 */
export function occDate(r: Sched, key: string): Date {
  const f = freqOf(r);
  if (f === 'week') {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  if (f === 'year') {
    const y = Number(key), m0 = (r.monthOfYear ?? 1) - 1;
    return new Date(y, m0, Math.min(Math.max(1, r.day), daysIn(y, m0)));
  }
  return chargeDate(r.day, key);
}

/** 下一次的 key */
export function occNext(r: Sched, key: string): string {
  const f = freqOf(r);
  if (f === 'week') {
    const d = occDate(r, key);
    d.setDate(d.getDate() + 7);
    return dayKey(d);
  }
  if (f === 'year') return String(Number(key) + 1);
  return shiftPeriod(key, 1);
}

/** 扣款日在 from 當天或之後的第一次（以日期比，不看幾點） */
export function occFirstFrom(r: Sched, from: Date): string {
  const f0 = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const f = freqOf(r);
  if (f === 'week') {
    const d = new Date(f0);
    d.setDate(d.getDate() + (((r.weekday ?? 0) - d.getDay() + 7) % 7));
    return dayKey(d);
  }
  if (f === 'year') {
    const y = f0.getFullYear();
    return occDate(r, String(y)) >= f0 ? String(y) : String(y + 1);
  }
  const m = monthKey(f0);
  return chargeDate(r.day, m) >= f0 ? m : shiftPeriod(m, 1);
}

/** key 的格式是否符合這個週期（每週還要剛好是那個星期幾） */
export function occKeyValid(r: Sched, key: unknown): key is string {
  if (typeof key !== 'string') return false;
  const f = freqOf(r);
  if (f === 'year') return /^\d{4}$/.test(key);
  if (f === 'month') return /^\d{4}-(0[1-9]|1[0-2])$/.test(key);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const d = occDate(r, key);
  return dayKey(d) === key && d.getDay() === (r.weekday ?? 0);
}

/**
 * 定期「本期合計」（3.6.2）：這一期所有定期的金額——
 * 已經建出來的（預算，不管付了沒）與 3.6 以前自動記的支出照實際金額，加上這一期之後還會建的。
 * 關掉的規則只算已經建的；定期預算還有未付的，之後不會再建，所以不算。已刪除的規則不算。
 */
export function recurringPeriodTotal(data: Pick<AppData, 'recurring' | 'transactions' | 'settings'>, now: Date = new Date()): number {
  const { start, end } = periodRange(periodKey(now, data.settings.settleDay), data.settings.settleDay);
  const ids = new Set(data.recurring.map((r) => r.id));
  let sum = 0;
  const made = new Set<string>();
  const pending = new Set<string>();
  for (const t of data.transactions) {
    if (!t.recurringId || !ids.has(t.recurringId)) continue;
    const at = new Date(t.occurredAt);
    if (at >= start && at < end) sum += t.amount;
    made.add(`${t.recurringId}@${t.recurringMonth}`);
    if (isPendingBudget(t)) pending.add(t.recurringId);
  }
  for (const r of data.recurring) {
    if (!r.enabled || (r.kind === 'budget' && pending.has(r.id))) continue;
    let k = r.nextMonth;
    for (let i = 0; i < RECURRING_MAX_MONTHS; i++, k = occNext(r, k)) {
      const c = occDate(r, k);
      if (c >= end) break;
      if (c >= start && !made.has(`${r.id}@${k}`)) sum += r.amount;
    }
  }
  return sum;
}

// ---------------- 投資 ----------------

export interface HoldingStats {
  /** 本金（買進成本；賣出時依平均成本扣除） */
  principal: number;
  /** 現值 */
  value: number;
  /** 損益＝現值－本金 */
  profit: number;
}

const byTime = (a: Transaction, b: Transaction) =>
  a.occurredAt < b.occurredAt ? -1 : a.occurredAt > b.occurredAt ? 1 : a.createdAt < b.createdAt ? -1 : 1;

/**
 * 投資標的的本金、現值、損益。依時間順序走過和這個標的有關的紀錄：
 * - 買進（轉入標的）：本金、現值都加上買進金額。
 * - 賣出（轉出標的）：依「賣出金額 ÷ 賣出前現值」的比例扣本金（平均成本），現值減去賣出金額。
 * - 更新市值：現值改成輸入的金額。
 * 初始餘額視為一開始的本金與現值。
 */
export function holdingStats(holding: Account, txs: Transaction[]): HoldingStats {
  let principal = holding.initialBalance;
  let value = holding.initialBalance;
  const list = txs
    .filter((t) => t.accountId === holding.id || t.toAccountId === holding.id)
    .sort(byTime);
  for (const t of list) {
    if (t.type === 'valuation' && t.accountId === holding.id) value = t.amount;
    else if (t.type === 'transfer' && t.toAccountId === holding.id) {
      principal += t.amount;
      value += t.amount;
    } else if (t.type === 'transfer' && t.accountId === holding.id) {
      const ratio = value > 0 ? Math.min(1, t.amount / value) : 1;
      principal -= principal * ratio;
      value = Math.max(0, value - t.amount);
    }
  }
  principal = Math.round(principal);
  value = Math.round(value);
  return { principal, value, profit: value - principal };
}

export interface InvestSummary {
  /** 待投入的錢 */
  cash: number;
  /** 各標的本金合計 */
  principal: number;
  /** 各標的現值合計 */
  holdingsValue: number;
  /** 投資總額＝待投入＋各標的現值 */
  total: number;
  /** 損益合計 */
  profit: number;
}

export function investSummary(data: Pick<AppData, 'accounts' | 'transactions'>): InvestSummary {
  const bal = allBalances(data);
  const inv = data.accounts.filter((a) => a.kind === 'invest');
  let cash = 0, principal = 0, holdingsValue = 0;
  for (const a of inv) {
    if (a.subtype === 'holding') {
      const h = holdingStats(a, data.transactions);
      principal += h.principal;
      holdingsValue += h.value;
    } else cash += bal.get(a.id) ?? 0;
  }
  return { cash, principal, holdingsValue, total: cash + holdingsValue, profit: holdingsValue - principal };
}

/** 首頁小帳戶球顯示的金額：投資顯示現值（含損益），其他顯示餘額合計 */
export function ballTotal(data: Pick<AppData, 'accounts' | 'transactions'>, kind: AccountKind): number {
  if (kind === 'invest') return investSummary(data).total;
  const bal = allBalances(data);
  return data.accounts.filter((a) => a.kind === kind).reduce((s, a) => s + (bal.get(a.id) ?? 0), 0);
}

// ---------------- 主帳收支 ----------------

export type KindOf = (accountId: string | undefined) => AccountKind | undefined;

export function kindLookup(accounts: Account[]): KindOf {
  const m = new Map(accounts.map((a) => [a.id, a.kind]));
  return (id) => (id ? m.get(id) : undefined);
}

export interface StatEffect {
  type: 'income' | 'expense';
  amount: number;
  /** 算在哪個一般帳戶 */
  accountId: string;
  /** 分類；儲值用 TOPUP_CAT_PREFIX + 小帳戶類型 */
  categoryId: string;
}

/**
 * 一筆紀錄在主帳收支裡算什麼。null＝不算。
 * - 一般帳戶的收入、支出（報帳支出、預算除外；預算付款時新增的那筆一般支出照算）。
 * - 一般帳戶轉入電子卡、電子錢包＝支出（儲值）。
 * - 其他一律不算：轉帳、報帳入帳、調整、市值、小帳戶內的收支（含配息、費用、利息）。
 */
export function statEffect(t: Transaction, kindOf: KindOf): StatEffect | null {
  // 朋友付（補強批 PK 定案）：記帳那天不算支出（只扣剩餘可用）
  if (t.type === 'owed') return null;
  // 還朋友錢：還錢那天才算支出，算在付款的一般帳戶。用小帳戶還＝小帳戶內的消費，不算主帳
  // （儲值時已經算過），所以不會重複算。舊資料不用轉換：數字一律從紀錄現算。
  if (t.type === 'owed_repay')
    return kindOf(t.accountId) === 'bank'
      ? { type: 'expense', amount: t.amount, accountId: t.accountId, categoryId: t.categoryId ?? '' }
      : null;
  const k = kindOf(t.accountId);
  if (k !== 'bank') return null;
  if (t.type === 'income') return { type: 'income', amount: t.amount, accountId: t.accountId, categoryId: t.categoryId ?? '' };
  if (t.type === 'expense')
    return t.reimbursable || t.budget ? null : { type: 'expense', amount: t.amount, accountId: t.accountId, categoryId: t.categoryId ?? '' };
  if (t.type === 'transfer') {
    const to = kindOf(t.toAccountId);
    if (to && TOPUP_KINDS.includes(to))
      return { type: 'expense', amount: t.amount, accountId: t.accountId, categoryId: TOPUP_CAT_PREFIX + to };
  }
  return null;
}

/** 這筆紀錄是否出現在主帳（明細「全部帳戶」）：有碰到任何一般帳戶 */
export function inMainLedger(t: Transaction, kindOf: KindOf): boolean {
  if (t.type === 'owed') return true;
  return kindOf(t.accountId) === 'bank' || kindOf(t.toAccountId) === 'bank';
}

// ---- 日期工具（一律用手機本地時間） ----
const pad = (n: number) => String(n).padStart(2, '0');
const toDate = (d: Date | string) => (typeof d === 'string' ? new Date(d) : d);
export function dayKey(d: Date | string): string {
  const x = toDate(d);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
}
export function monthKey(d: Date | string): string {
  const x = toDate(d);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}`;
}

// ---- 結算期 ----
// 結算期以「開始日的月份」命名：結算日 5 號，「2026-10」＝10/5～11/4。
// 該月沒有結算日那天（例如 31 號遇到 2 月）時，用該月最後一天開始。

const daysIn = (y: number, m0: number) => new Date(y, m0 + 1, 0).getDate();
const startDayOf = (y: number, m0: number, settleDay: number) => Math.min(Math.max(1, settleDay), daysIn(y, m0));

/** 某個時間點屬於哪一期（'YYYY-MM'） */
export function periodKey(d: Date | string, settleDay: number): string {
  const x = toDate(d);
  let y = x.getFullYear(), m0 = x.getMonth();
  if (x.getDate() < startDayOf(y, m0, settleDay)) {
    m0 -= 1;
    if (m0 < 0) { m0 = 11; y -= 1; }
  }
  return `${y}-${pad(m0 + 1)}`;
}

/** 某一期的起訖：start 含、end 不含（＝下一期開始） */
export function periodRange(key: string, settleDay: number): { start: Date; end: Date } {
  const [y, mo] = key.split('-').map(Number);
  const m0 = mo - 1;
  const start = new Date(y, m0, startDayOf(y, m0, settleDay));
  const ny = m0 === 11 ? y + 1 : y, nm0 = (m0 + 1) % 12;
  const end = new Date(ny, nm0, startDayOf(ny, nm0, settleDay));
  return { start, end };
}

/**
 * 離下一個結算日還有幾天（2.6，首頁「平均／日」用）：含今天，不含結算日（結算日當天已是新的一期）。
 * 例：結算日 5 號，11/21 → 12/5 ＝ 14 天；12/4 ＝ 1 天；12/5 當天已是新的一期 → 算到 1/5。最少 1。
 */
export function daysToSettle(now: Date, settleDay: number): number {
  const { end } = periodRange(periodKey(now, settleDay), settleDay);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(1, Math.round((end.getTime() - today.getTime()) / 86400000));
}

/** 平均每天可用＝剩餘可用 ÷ 離結算日天數，四捨五入到整數（負數照樣算） */
export function dailyAllowance(spendable: number, now: Date, settleDay: number): number {
  return Math.round(spendable / daysToSettle(now, settleDay));
}

/**
 * 回推「某個時間點（cutoff）那一刻」的資料（不另外存快照）：
 * - cutoff 之後才建立的紀錄、定期項目拿掉；
 * - cutoff 之後才付掉的預算、才還掉的先欠，回到未付／未還；
 * - App 自己補記的定期（recurringId）保留：它跟預留相抵，不算當天的變動。
 * 限制：之後「刪掉或改掉」以前的紀錄沒辦法回推。
 */
export function dataAt(data: AppData, cutoff: Date): AppData {
  const t0 = cutoff.getTime();
  const addedAfter = (createdAt: string) => Date.parse(createdAt) > t0;
  const gone = new Set(data.transactions.filter((t) => !t.recurringId && addedAfter(t.createdAt)).map((t) => t.id));
  const transactions = data.transactions
    .filter((t) => !gone.has(t.id))
    .map((t): Transaction => {
      if (t.budget && t.budgetPaidTxId && gone.has(t.budgetPaidTxId)) return { ...t, budgetStatus: 'pending', budgetPaidTxId: undefined };
      if (t.type === 'owed' && t.owedPaidTxId && gone.has(t.owedPaidTxId)) return { ...t, owedStatus: 'pending', owedPaidTxId: undefined };
      return t;
    });
  const recurring = data.recurring.filter((r) => !addedAfter(r.createdAt));
  return { ...data, transactions, recurring };
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** 4.1 某一天的今日額度起點＝那天 0 點的「$/日」（剩餘可用 ÷ 剩餘天數，含當天） */
export function quotaStart(data: AppData, day: Date): number {
  const start = startOfDay(day);
  return dailyAllowance(spendableTotal(dataAt(data, start), start), start, data.settings.settleDay);
}

/**
 * 4.1 統計用：每一天「可以花的額度」＝那天 0 點的 $/日 ＋ 那天 0 點後記進來的收入。
 * 4.2 攤平：那天的收入不整筆加，只加「收入 ÷ 那天的剩餘天數（含當天）」，其餘留給之後每天的起點（隔天 $/日 會跟著變高）。
 * 今天以後的日子（還沒到）給 null。dayKeys 是 'YYYY-MM-DD'。
 */
export function quotaStarts(data: AppData, dayKeys: string[], now: Date = new Date()): (number | null)[] {
  const today = dayKey(now);
  return dayKeys.map((k) => {
    if (k > today) return null;
    const [y, m, d] = k.split('-').map(Number);
    const day = new Date(y, m - 1, d);
    return quotaStart(data, day) + spreadIncome(data, day);
  });
}

/**
 * 4.1 統計的花費進度與每日支出用。buckets＝每個點包含哪些天（月檢視一天一點；年檢視一期一點）。
 * expenses＝每個點的支出（統計頁已算好的）；upto＝畫到第幾個點（今天以後不畫實線）。
 * 回傳：
 * - quota：每個點的今日額度起點合計（全部還沒到＝null，不畫橫線）；
 * - plan：照額度應花到的累積（還沒到的日子用現在的 $/日 接下去，虛線畫到最後）；
 * - spent：累積支出（upto 之後是 null）。
 */
export function spendBuckets(
  data: AppData, buckets: string[][], expenses: number[], upto: number, now: Date = new Date(),
): { quota: (number | null)[]; plan: number[]; spent: (number | null)[] } {
  const live = dailyAllowance(spendableTotal(data, now), now, data.settings.settleDay);
  const quota: (number | null)[] = [], plan: number[] = [], spent: (number | null)[] = [];
  let p = 0, a = 0;
  buckets.forEach((days, i) => {
    const qs = quotaStarts(data, days, now);
    const known = qs.filter((q): q is number => q !== null);
    quota.push(known.length ? known.reduce((x, y) => x + y, 0) : null);
    p += qs.reduce<number>((x, q) => x + (q ?? live), 0);
    plan.push(p);
    if (i < upto) { a += expenses[i] ?? 0; spent.push(a); } else spent.push(null);
  });
  return { quota, plan, spent };
}

/** 某天 0 點之後才記進來、日期是那天的「收入－支出」（跟首頁「今日」同一套算法） */
/** 某天 0 點之後才記進來、日期是那天的收入與支出（跟首頁「今日」同一套算法） */
function addedSince(data: AppData, day: Date): Totals {
  const start = startOfDay(day);
  const fresh = { ...data, transactions: data.transactions.filter((t) => Date.parse(t.createdAt) > start.getTime()) };
  return totals(fresh, { day: dayKey(start) });
}

/** 4.2 攤平：那天記進來的收入只算「÷ 剩餘天數（含當天）」那一份，四捨五入 */
function spreadIncome(data: AppData, day: Date): number {
  return Math.round(addedSince(data, day).income / daysToSettle(startOfDay(day), data.settings.settleDay));
}

/**
 * 4.2 今日額度（攤平）：每天 0 點的「$/日」為起點；當天支出整筆往下扣（可為負數）；
 * 收入不整筆加，只加「收入 ÷ 剩餘天數（含今天）」，剩下的讓之後每天的起點一起變高（隔天 0 點的 $/日 自然算進去）。
 * 例：起點 500、剩 10 天，進帳 3,000 → 今天 500＋300＝800；花 600 → 200。
 * 0 點前就先記好、日期是今天的那筆已含在起點裡，不重複算。
 */
export function todayQuota(data: AppData, now: Date = new Date()): number {
  return quotaStart(data, now) + spreadIncome(data, now) - addedSince(data, now).expense;
}

/** 某一期的每一天（dayKey 陣列），日曆、曲線用 */
export function periodDays(key: string, settleDay: number): string[] {
  const { start, end } = periodRange(key, settleDay);
  const out: string[] = [];
  for (let d = new Date(start); d < end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) out.push(dayKey(d));
  return out;
}

/** 前後移動幾期 */
export function shiftPeriod(key: string, delta: number): string {
  const [y, mo] = key.split('-').map(Number);
  const t = y * 12 + (mo - 1) + delta;
  return `${Math.floor(t / 12)}-${pad((t % 12) + 1)}`;
}

export function inPeriod(t: Transaction, key: string, settleDay: number): boolean {
  return periodKey(t.occurredAt, settleDay) === key;
}

export interface Totals {
  income: number;
  expense: number;
}

/** 主帳收支加總。period＝結算期、day＝單日；accountId 給了就只算該一般帳戶 */
export function totals(
  data: Pick<AppData, 'accounts' | 'transactions' | 'settings'>,
  opt: { period?: string; day?: string; accountId?: string | null },
): Totals {
  const kindOf = kindLookup(data.accounts);
  const sd = data.settings.settleDay;
  const r = { income: 0, expense: 0 };
  for (const t of data.transactions) {
    const e = statEffect(t, kindOf);
    if (!e) continue;
    if (opt.accountId && e.accountId !== opt.accountId) continue;
    if (opt.period && !inPeriod(t, opt.period, sd)) continue;
    if (opt.day && dayKey(t.occurredAt) !== opt.day) continue;
    r[e.type] += e.amount;
  }
  return r;
}

export interface CategorySum {
  categoryId: string;
  amount: number;
  ratio: number;
}

export function categoryBreakdown(
  data: Pick<AppData, 'accounts' | 'transactions' | 'settings'>,
  type: 'expense' | 'income',
  period: string,
  accountId: string | null,
): CategorySum[] {
  const kindOf = kindLookup(data.accounts);
  const sd = data.settings.settleDay;
  const m = new Map<string, number>();
  let total = 0;
  for (const t of data.transactions) {
    const e = statEffect(t, kindOf);
    if (!e || e.type !== type) continue;
    if (accountId && e.accountId !== accountId) continue;
    if (!inPeriod(t, period, sd)) continue;
    m.set(e.categoryId, (m.get(e.categoryId) ?? 0) + e.amount);
    total += e.amount;
  }
  return [...m.entries()]
    .map(([categoryId, amount]) => ({ categoryId, amount, ratio: total ? amount / total : 0 }))
    .sort((a, b) => b.amount - a.amount);
}

/** 某一期每日主帳收支，順序與 periodDays 相同 */
export function dailySeries(
  data: Pick<AppData, 'accounts' | 'transactions' | 'settings'>,
  period: string,
  accountId: string | null,
): Totals[] {
  const kindOf = kindLookup(data.accounts);
  const days = periodDays(period, data.settings.settleDay);
  const idx = new Map(days.map((k, i) => [k, i]));
  const arr: Totals[] = days.map(() => ({ income: 0, expense: 0 }));
  for (const t of data.transactions) {
    const e = statEffect(t, kindOf);
    if (!e) continue;
    if (accountId && e.accountId !== accountId) continue;
    const i = idx.get(dayKey(t.occurredAt));
    if (i === undefined) continue;
    arr[i][e.type] += e.amount;
  }
  return arr;
}

/** 紀錄是否和某帳戶有關（明細篩選用） */
export function touchesAccount(t: Transaction, accountId: string): boolean {
  return t.accountId === accountId || t.toAccountId === accountId;
}

/** 計算機結果存檔前四捨五入到整數元 */
export function roundAmount(v: number): number {
  return Math.round(v);
}

// ---- 2.2 統計頁：年、自訂區間 ----
// 計算規則與月檢視完全相同（一律經過 statEffect），只有「時間範圍」不同。

/**
 * 統計範圍：
 * - period：單一結算期（月檢視）
 * - year：該年一月期到十二月期（照結算期；結算日 5 號時「2026」＝2026/1/5～2027/1/4）
 * - custom：from～to 兩天都含（'YYYY-MM-DD'，手機本地日期）
 */
export type StatScope =
  | { kind: 'period'; key: string }
  | { kind: 'year'; year: number }
  | { kind: 'custom'; from: string; to: string };

export function inScope(t: Transaction, scope: StatScope, settleDay: number): boolean {
  if (scope.kind === 'period') return periodKey(t.occurredAt, settleDay) === scope.key;
  if (scope.kind === 'year') return periodKey(t.occurredAt, settleDay).slice(0, 4) === String(scope.year);
  const k = dayKey(t.occurredAt);
  return k >= scope.from && k <= scope.to;
}

/** 範圍內主帳收支加總（全部一般帳戶） */
export function scopeTotals(data: Pick<AppData, 'accounts' | 'transactions' | 'settings'>, scope: StatScope): Totals {
  const kindOf = kindLookup(data.accounts);
  const sd = data.settings.settleDay;
  const r = { income: 0, expense: 0 };
  for (const t of data.transactions) {
    const e = statEffect(t, kindOf);
    if (!e || !inScope(t, scope, sd)) continue;
    r[e.type] += e.amount;
  }
  return r;
}

/** 範圍內分類加總（全部一般帳戶），大到小 */
export function scopeBreakdown(
  data: Pick<AppData, 'accounts' | 'transactions' | 'settings'>,
  type: 'expense' | 'income',
  scope: StatScope,
): CategorySum[] {
  const kindOf = kindLookup(data.accounts);
  const sd = data.settings.settleDay;
  const m = new Map<string, number>();
  let total = 0;
  for (const t of data.transactions) {
    const e = statEffect(t, kindOf);
    if (!e || e.type !== type || !inScope(t, scope, sd)) continue;
    m.set(e.categoryId, (m.get(e.categoryId) ?? 0) + e.amount);
    total += e.amount;
  }
  return [...m.entries()]
    .map(([categoryId, amount]) => ({ categoryId, amount, ratio: total ? amount / total : 0 }))
    .sort((a, b) => b.amount - a.amount);
}

/** 自訂區間的天數（兩端都含） */
export function customDays(from: string, to: string): string[] {
  const out: string[] = [];
  const end = new Date(to + 'T00:00');
  for (let d = new Date(from + 'T00:00'); d <= end && out.length < 4000; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) out.push(dayKey(d));
  return out;
}

/**
 * 長條圖／曲線用的分組：
 * - year：12 根，每根一個結算期（'YYYY-01'～'YYYY-12'）
 * - custom 且天數 ≤ dailyMaxDays：每日；超過：每個結算期一根（頭尾兩期可能只含部分天數）
 * keys：每根的代號（dayKey 或 periodKey）；by：'day' | 'period'
 */
export function scopeSeries(
  data: Pick<AppData, 'accounts' | 'transactions' | 'settings'>,
  scope: Exclude<StatScope, { kind: 'period' }>,
  dailyMaxDays: number,
): { by: 'day' | 'period'; keys: string[]; series: Totals[] } {
  const kindOf = kindLookup(data.accounts);
  const sd = data.settings.settleDay;
  let by: 'day' | 'period';
  let keys: string[];
  if (scope.kind === 'year') {
    by = 'period';
    keys = Array.from({ length: 12 }, (_, i) => `${scope.year}-${pad(i + 1)}`);
  } else {
    const days = customDays(scope.from, scope.to);
    if (days.length <= dailyMaxDays) {
      by = 'day';
      keys = days;
    } else {
      by = 'period';
      keys = [];
      const last = periodKey(scope.to + 'T00:00', sd);
      for (let p = periodKey(scope.from + 'T00:00', sd); p <= last; p = shiftPeriod(p, 1)) keys.push(p);
    }
  }
  const idx = new Map(keys.map((k, i) => [k, i]));
  const series: Totals[] = keys.map(() => ({ income: 0, expense: 0 }));
  for (const t of data.transactions) {
    const e = statEffect(t, kindOf);
    if (!e || !inScope(t, scope, sd)) continue;
    const i = idx.get(by === 'day' ? dayKey(t.occurredAt) : periodKey(t.occurredAt, sd));
    if (i !== undefined) series[i][e.type] += e.amount;
  }
  return { by, keys, series };
}
