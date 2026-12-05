// 定期（3.6.2，PK 2026-12-05 定案）：定期扣款＋3.6 固定預算合併成一張清單，兩種都只做一件事——時間到了建一筆「未付預算」。
// 建出來的那筆就是一般的預算紀錄（多 recurringId／recurringMonth／recurringKind），之後付款、取消、退回、逾期全部走現有的預算流程。
//
// | | 定期扣款（charge） | 定期預算（budget） |
// | 建立時間 | 扣款日前一天 | 設定日當天 |
// | 預算上的日期 | 真正的扣款日 | 設定日 |
// | 上一期還沒處理 | 照建，每一期各一筆 | 不建，同一條同時最多一筆未付 |
//
// - App 沒開：打開、回到前景、跨日時補。扣款錯過幾期補幾期（日期寫原本的扣款日）；預算最多補一筆（日期寫最近那次）。
// - 同一條同一期只會有一筆：nextMonth 只往前走，另外再比對整本帳的 recurringId@recurringMonth（3.6 以前自動記的支出也算）。
// - 每條自己的開關：關掉的期間不建；重新打開不補關閉期間錯過的（最保守）。
// - 新增規則時，這一期的建立時間已經過了 → 從下一期開始。
// - 29～31 號遇到小月、2/29 遇到平年 → 當月最後一天。
// - 修改只影響之後；刪除規則時，已經建出來的預算保留。
// - 帳戶兩種都只能是一般帳戶（和手動預算一樣）；付款時可以改從任何帳戶付。
// 每一次用一個 key 代表（見 calc.ts 的 occDate／occNext）；欄位名 nextMonth、recurringMonth 沿用舊的。
import type { AppData, CancelVia, Recurring, RecurringFreq, RecurringKind, Transaction } from './types';
import { dayKey, freqOf, isPendingBudget, occDate, occFirstFrom, occKeyValid, occNext, RECURRING_MAX_MONTHS } from './calc';

export class RecurringError extends Error {}

const newId = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const FREQS: RecurringFreq[] = ['week', 'month', 'year'];
const KINDS: RecurringKind[] = ['charge', 'budget'];
const CANCEL_VIAS: CancelVia[] = ['store', 'app', 'web', 'other'];
/** 取消備註最多幾個字（防呆，網址一般遠低於此） */
const CANCEL_NOTE_MAX = 500;

export const KIND_NAME: Record<RecurringKind, string> = { charge: '定期扣款', budget: '定期預算' };

/** 從今天起，第一個還沒到（或就是今天）的月份（範例資料用） */
export function firstMonthFrom(day: number, now: Date): string {
  return occFirstFrom({ day }, now);
}

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** 這一次的「建立日」：扣款＝扣款日前一天；預算＝設定日當天 */
export function occCreateDate(r: Pick<Recurring, 'kind' | 'freq' | 'day' | 'weekday' | 'monthOfYear'>, key: string): Date {
  const d = occDate(r, key);
  return r.kind === 'charge' ? addDays(d, -1) : d;
}

/** 這一次該建了嗎（建立日已到，含今天；以日期比，不看幾點） */
export function occCreateDue(r: Pick<Recurring, 'kind' | 'freq' | 'day' | 'weekday' | 'monthOfYear'>, key: string, now: Date): boolean {
  return dayKey(occCreateDate(r, key)) <= dayKey(now);
}

/** 新規則、重新打開時的第一次：建立日在今天或之後的第一次（扣款的建立日早一天，所以從明天的扣款日找起） */
function firstFrom(kind: RecurringKind, sched: Pick<Recurring, 'freq' | 'day' | 'weekday' | 'monthOfYear'>, now: Date): string {
  return occFirstFrom(sched, kind === 'charge' ? addDays(now, 1) : now);
}

export interface RecurringInput {
  /** 新增時用；修改時不能換種類（照舊） */
  kind: RecurringKind;
  name: string;
  amount: number;
  /** 缺值＝每月 */
  freq?: RecurringFreq;
  /** 每週：0＝日…6＝六 */
  weekday?: number;
  /** 每年：1～12 */
  monthOfYear?: number;
  /** 每月／每年：1～31（每週不用） */
  day: number;
  categoryId: string;
  accountId: string;
  /** 只有定期扣款會存 */
  cancelVia?: CancelVia;
  cancelNote?: string;
  /** 新增時的開關，缺值＝開 */
  enabled?: boolean;
}

const daysInMonth = (m: number) => [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];

function check(data: AppData, input: RecurringInput) {
  if (!KINDS.includes(input.kind)) throw new RecurringError('請選類型');
  if (!input.name.trim()) throw new RecurringError('請輸入名稱');
  if (!(input.amount > 0) || !Number.isInteger(input.amount)) throw new RecurringError('金額必須是大於 0 的整數');
  const f = input.freq ?? 'month';
  if (!FREQS.includes(f)) throw new RecurringError('請選週期');
  if (f === 'week') {
    if (!Number.isInteger(input.weekday) || input.weekday! < 0 || input.weekday! > 6) throw new RecurringError('請選星期幾');
  } else if (f === 'year') {
    const m = input.monthOfYear;
    if (!Number.isInteger(m) || m! < 1 || m! > 12) throw new RecurringError('月份要在 1～12 月之間');
    if (!Number.isInteger(input.day) || input.day < 1 || input.day > daysInMonth(m!)) throw new RecurringError(`${m} 月沒有 ${input.day} 號`);
  } else if (!Number.isInteger(input.day) || input.day < 1 || input.day > 31) {
    throw new RecurringError('日期要在 1～31 號之間');
  }
  if (input.cancelVia !== undefined && !CANCEL_VIAS.includes(input.cancelVia)) throw new RecurringError('取消方式不對');
  if (data.accounts.find((a) => a.id === input.accountId)?.kind !== 'bank') throw new RecurringError('請選一般帳戶');
  if (!data.categories.some((c) => c.id === input.categoryId && c.type === 'expense')) throw new RecurringError('請選支出分類');
}

/** 把輸入整理成存檔用的欄位（每週的 day 存 1；用不到的欄位不存；取消資訊只有扣款存） */
function schedFields(kind: RecurringKind, input: RecurringInput): Pick<Recurring, 'freq' | 'weekday' | 'monthOfYear' | 'day' | 'cancelVia' | 'cancelNote'> {
  const f = input.freq ?? 'month';
  const note = kind === 'charge' ? input.cancelNote?.trim().slice(0, CANCEL_NOTE_MAX) : undefined;
  return {
    freq: f,
    weekday: f === 'week' ? input.weekday : undefined,
    monthOfYear: f === 'year' ? input.monthOfYear : undefined,
    day: f === 'week' ? 1 : input.day,
    cancelVia: kind === 'charge' ? input.cancelVia : undefined,
    cancelNote: note || undefined,
  };
}

/** 拿掉值是 undefined 的欄位（備份檔乾淨一點） */
function clean<T extends object>(o: T): T {
  const out = { ...o };
  for (const k of Object.keys(out) as (keyof T)[]) if (out[k] === undefined) delete out[k];
  return out;
}

export function addRecurring(data: AppData, input: RecurringInput, now: Date = new Date(), mkId: () => string = newId): { data: AppData; id: string } {
  check(data, input);
  const id = mkId();
  const order = data.recurring.reduce((m, r) => Math.max(m, r.order), -1) + 1;
  const sched = schedFields(input.kind, input);
  const item: Recurring = clean({
    id,
    kind: input.kind,
    enabled: input.enabled !== false,
    name: input.name.trim(),
    amount: input.amount,
    ...sched,
    categoryId: input.categoryId,
    accountId: input.accountId,
    order,
    nextMonth: firstFrom(input.kind, sched, now),
    createdAt: now.toISOString(),
  });
  return { data: { ...data, recurring: [...data.recurring, item] }, id };
}

const sameSched = (a: Recurring, b: Pick<Recurring, 'freq' | 'weekday' | 'monthOfYear' | 'day'>) => {
  const f = freqOf(a);
  if (f !== freqOf(b)) return false;
  if (f === 'week') return a.weekday === b.weekday;
  if (f === 'year') return a.monthOfYear === b.monthOfYear && a.day === b.day;
  return a.day === b.day;
};

/**
 * 修改規則（種類不變）。只影響之後，已經建出來的預算不動。改了日期時，下一次從哪裡開始：
 * - 每月→每月、每年→每年（只改日期）：這一期已經處理過就不再建，新日期的建立日已經過了也不回頭補。
 * - 換週期、或每週改星期幾：還沒建過任何一次＝從今天起第一次；建過＝從「原本下一次」起第一次（已處理的那一期不重複）。
 */
export function updateRecurring(data: AppData, id: string, input: RecurringInput, now: Date = new Date()): AppData {
  const old = data.recurring.find((r) => r.id === id);
  if (!old) throw new RecurringError('找不到這條定期');
  const kind = old.kind;
  check(data, { ...input, kind });
  const sched = schedFields(kind, input);
  let nextMonth = old.nextMonth;
  if (!sameSched(old, sched)) {
    const f = freqOf(sched);
    if (f === freqOf(old) && f !== 'week') {
      const first = firstFrom(kind, sched, now);
      nextMonth = old.nextMonth >= first ? old.nextMonth : first;
    } else {
      const made = data.transactions.some((t) => t.recurringId === id);
      const oldNext = occDate(old, old.nextMonth);
      nextMonth = made && oldNext > now ? occFirstFrom(sched, oldNext) : firstFrom(kind, sched, now);
    }
  }
  return {
    ...data,
    recurring: data.recurring.map((r) =>
      r.id === id
        ? clean({ ...r, name: input.name.trim(), amount: input.amount, ...sched, categoryId: input.categoryId, accountId: input.accountId, nextMonth })
        : r,
    ),
  };
}

/** 刪除規則：之後不再建；已經建出來的預算保留（要不要取消由使用者決定） */
export function removeRecurring(data: AppData, id: string): AppData {
  return { ...data, recurring: data.recurring.filter((r) => r.id !== id) };
}

/**
 * 每條自己的開關。重新打開時，下一次移到「建立日在今天或之後的第一次」：
 * 關閉期間錯過的不補（最保守）。
 */
export function setRecurringEnabled(data: AppData, id: string, on: boolean, now: Date = new Date()): AppData {
  return {
    ...data,
    recurring: data.recurring.map((r) => {
      if (r.id !== id || r.enabled === on) return r;
      if (!on) return { ...r, enabled: false };
      const first = firstFrom(r.kind, r, now);
      return { ...r, enabled: true, nextMonth: occKeyValid(r, r.nextMonth) && r.nextMonth >= first ? r.nextMonth : first };
    }),
  };
}

/** 這條現在能不能建（帳戶是一般帳戶、分類都還在） */
export function recurringProblem(data: AppData, r: Recurring): string | null {
  const acc = data.accounts.find((a) => a.id === r.accountId);
  if (!acc) return '帳戶已刪除，請重新選帳戶';
  if (acc.kind !== 'bank') return '預算只能掛在一般帳戶，請改帳戶';
  if (!data.categories.some((c) => c.id === r.categoryId && c.type === 'expense')) return '分類已刪除，請重新選分類';
  return null;
}

/** 這條目前還沒處理的預算（定期預算的「不堆疊」用；沒有＝undefined） */
export function pendingOfRecurring(data: Pick<AppData, 'transactions'>, id: string): Transaction | undefined {
  return data.transactions.find((t) => t.recurringId === id && isPendingBudget(t));
}

/** 建出來的那一筆（就是一般的未付預算），日期＝那一次的日期 */
function makeBudgetTx(r: Recurring, key: string, id: string, nowIso: string): Transaction {
  return {
    id,
    type: 'expense',
    amount: r.amount,
    accountId: r.accountId,
    categoryId: r.categoryId,
    note: r.name,
    occurredAt: occDate(r, key).toISOString(),
    reimbursable: false,
    budget: true,
    budgetStatus: 'pending',
    recurringId: r.id,
    recurringMonth: key,
    recurringKind: r.kind,
    createdAt: nowIso,
  };
}

/**
 * 打開 App、回到前景、跨日時跑：每一條開著的規則，把建立日已經到（含今天）的每一次處理掉。
 * - 扣款：每一次各建一筆。
 * - 預算：只看最近那一次；這條還有未付的就不建，只往前走。
 * 同一條同一次已經有紀錄（含 3.6 以前自動記的支出）的不再建。
 * 帳戶或分類有問題的先跳過（不往前走），改好之後下次再補。
 * 沒有任何變動時回傳原本的 data（呼叫端靠這個判斷要不要存檔）。
 */
export function postDueRecurring(data: AppData, now: Date = new Date(), mkId: () => string = newId): { data: AppData; posted: Transaction[] } {
  if (data.recurring.length === 0) return { data, posted: [] };
  const done = new Set(data.transactions.filter((t) => t.recurringId).map((t) => `${t.recurringId}@${t.recurringMonth}`));
  const nowIso = now.toISOString();
  const posted: Transaction[] = [];
  let changed = false;
  const recurring = data.recurring.map((r) => {
    if (!r.enabled || recurringProblem(data, r)) return r;
    let m = r.nextMonth;
    let latest: string | null = null;
    for (let i = 0; i < RECURRING_MAX_MONTHS && occCreateDue(r, m, now); i++, m = occNext(r, m)) {
      if (r.kind === 'charge') {
        const key = `${r.id}@${m}`;
        if (done.has(key)) continue;
        done.add(key);
        posted.push(makeBudgetTx(r, m, mkId(), nowIso));
      } else {
        latest = m;
      }
    }
    if (latest && !done.has(`${r.id}@${latest}`) && !pendingOfRecurring(data, r.id)) {
      done.add(`${r.id}@${latest}`);
      posted.push(makeBudgetTx(r, latest, mkId(), nowIso));
    }
    if (m === r.nextMonth) return r;
    changed = true;
    return { ...r, nextMonth: m };
  });
  if (!changed) return { data, posted };
  return { data: { ...data, recurring, transactions: [...data.transactions, ...posted] }, posted };
}

/**
 * 匯入備份、升級資料時修正定期清單：
 * - 缺清單＝空的；壞掉的項目（缺名稱、金額不對）拿掉
 * - 種類不認得＝扣款；開關不是 true/false＝開
 * - 週期不認得＝每月；日期、星期、月份超出範圍夾回範圍；nextMonth 格式不對＝從今天起算
 * - 取消方式不認得＝沒填；備註超長截斷；預算不存取消資訊
 */
export function normalizeRecurring<T extends { recurring?: unknown }>(data: T, now: Date = new Date()): T & { recurring: Recurring[] } {
  const raw = Array.isArray(data.recurring) ? (data.recurring as Partial<Recurring>[]) : [];
  const out: Recurring[] = [];
  const seen = new Set<string>();
  const clamp = (v: unknown, lo: number, hi: number, dflt: number) => Math.min(hi, Math.max(lo, Math.round(typeof v === 'number' && Number.isFinite(v) ? v : dflt)));
  raw.forEach((r, i) => {
    if (!r || typeof r !== 'object') return;
    if (typeof r.id !== 'string' || !r.id || seen.has(r.id)) return;
    if (typeof r.name !== 'string' || !r.name.trim()) return;
    if (typeof r.amount !== 'number' || !(r.amount > 0)) return;
    seen.add(r.id);
    const kind: RecurringKind = KINDS.includes(r.kind as RecurringKind) ? (r.kind as RecurringKind) : 'charge';
    const freq: RecurringFreq = FREQS.includes(r.freq as RecurringFreq) ? (r.freq as RecurringFreq) : 'month';
    const weekday = freq === 'week' ? clamp(r.weekday, 0, 6, 0) : undefined;
    const monthOfYear = freq === 'year' ? clamp(r.monthOfYear, 1, 12, 1) : undefined;
    const day = freq === 'week' ? 1 : clamp(r.day, 1, freq === 'year' ? daysInMonth(monthOfYear!) : 31, 1);
    const sched = { kind, freq, weekday, monthOfYear, day };
    const note = kind === 'charge' && typeof r.cancelNote === 'string' ? r.cancelNote.trim().slice(0, CANCEL_NOTE_MAX) : '';
    out.push(
      clean({
        id: r.id,
        kind,
        enabled: r.enabled !== false,
        name: r.name,
        amount: Math.round(r.amount),
        // 舊資料沒有週期＝每月，存檔保持原樣（不多寫 freq）
        freq: r.freq === undefined ? undefined : freq,
        weekday,
        monthOfYear,
        day,
        cancelVia: kind === 'charge' && CANCEL_VIAS.includes(r.cancelVia as CancelVia) ? r.cancelVia : undefined,
        cancelNote: note || undefined,
        categoryId: typeof r.categoryId === 'string' ? r.categoryId : '',
        accountId: typeof r.accountId === 'string' ? r.accountId : '',
        order: typeof r.order === 'number' ? r.order : i,
        nextMonth: occKeyValid(sched, r.nextMonth) ? r.nextMonth : firstFrom(kind, sched, now),
        createdAt: typeof r.createdAt === 'string' ? r.createdAt : now.toISOString(),
      }),
    );
  });
  return { ...data, recurring: out };
}

/**
 * 匯入「只有設定」時：同一條在現在的資料裡已經處理到比較後面 → 用比較後面的，避免舊設定檔讓已處理過的再建一次。
 * 週期一樣（每週除外）直接比 key；否則比日期，從現在資料的下一次起算第一次。
 */
export function laterNext(incoming: Recurring, current: Recurring): Recurring {
  const f = freqOf(incoming);
  if (f === freqOf(current) && f !== 'week') return current.nextMonth > incoming.nextMonth ? { ...incoming, nextMonth: current.nextMonth } : incoming;
  if (!occKeyValid(current, current.nextMonth) || !occKeyValid(incoming, incoming.nextMonth)) return incoming;
  const cd = occDate(current, current.nextMonth);
  return cd > occDate(incoming, incoming.nextMonth) ? { ...incoming, nextMonth: occFirstFrom(incoming, cd) } : incoming;
}

/** 這條下一次的日期（扣款＝真正的扣款日，不是建立日；清單上「下次 11/7」用） */
export function nextChargeDate(r: Recurring): Date {
  return occDate(r, r.nextMonth);
}

/** 清單上的週期文字：每週三／每月 12 號／每年 3/15 */
export function scheduleLabel(r: Pick<Recurring, 'freq' | 'weekday' | 'monthOfYear' | 'day'>): string {
  const f = freqOf(r);
  if (f === 'week') return `每週${'日一二三四五六'[r.weekday ?? 0]}`;
  if (f === 'year') return `每年 ${r.monthOfYear ?? 1}/${r.day}`;
  return `每月 ${r.day} 號`;
}

export const CANCEL_VIA_LABEL: Record<CancelVia, string> = { store: '應用商城', app: 'App 內', web: '網頁', other: '其他' };
