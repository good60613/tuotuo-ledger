// 舊資料升級：讀取手機資料、匯入備份時都會經過這裡，舊版資料自動補成新格式。
// 一版一版往上升：v1 → v2 → v3 → v4 → v5 → v6 → v7 → v8。
import type { Account, AppData, Category, Transaction } from './types';
import { DATA_VERSION } from './types';
import { SETTLE } from '../config';
import { normalizeBudgets } from './budget';
import { normalizeOwed } from './owed';
import { normalizeRecurring } from './recurring';
import { monthKey, shiftPeriod } from './calc';
import { DEFAULT_COLOR, MISSING_ICON, isColorKey, withAccountIcon } from '../categoryStyle';
import { emojiToIcon } from './emojiIcons';

type AnyData = Omit<AppData, 'version'> & { version: number };

/**
 * v1 → v2（第二批）：
 * - 設定補上結算日（1 號）、分類自動排序（關閉）。
 * - 備註標籤補上「未釘選」。第一批的常用標籤保留在清單裡，但不自動釘選。
 * - 投資：原本的投資帳戶變成「待投入」；若一個都沒有，補一個待投入。
 */
function v1to2(d: AnyData): AnyData {
  const accounts: Account[] = d.accounts.map((a) => ({ ...a }));
  const inv = accounts.filter((a) => a.kind === 'invest');
  if (inv.length === 0) {
    accounts.push({ id: 'a-invest-cash', name: '待投入', kind: 'invest', subtype: 'cash', initialBalance: 0, order: 0 });
  } else {
    // 第一個當待投入，其餘當標的（初始餘額視為本金與現值）
    inv.forEach((a, i) => (a.subtype = i === 0 ? 'cash' : 'holding'));
  }
  return {
    ...d,
    version: 2,
    accounts,
    noteTags: d.noteTags.map((t) => ({ ...t, pinned: (t as { pinned?: boolean }).pinned ?? false })),
    settings: {
      ...d.settings,
      settleDay: d.settings.settleDay ?? SETTLE.defaultDay,
      autoSortCategories: d.settings.autoSortCategories ?? false,
    },
  };
}

/** v2 → v3（第三批）：分類補上顏色（沒有＝「其他」灰色）；沒有圖示的補問號 */
function v2to3(d: AnyData): AnyData {
  return { ...d, version: 3, categories: d.categories.map(fixCategory) };
}

/** v3 → v4（第四批）：加入預算欄位。舊紀錄沒有欄位＝不是預算，不用補 */
function v3to4(d: AnyData): AnyData {
  return { ...d, version: 4 };
}

/**
 * v4 → v5（2.0 第一批）：加入我先付（reimburseKind）、朋友付（owed、owed_repay）、算式欄位，
 * 設定加外觀、我先付／朋友付開關。舊紀錄、舊設定沒有這些欄位＝報帳／一般紀錄、亮色、開關開啟，不用補。
 */
function v4to5(d: AnyData): AnyData {
  return { ...d, version: 5 };
}

/** v5 → v6（2.0 補強批）：加入定期扣款清單（舊資料沒有＝空的）、定期扣款開關（缺值＝開啟） */
function v5to6(d: AnyData): AnyData {
  return { ...d, version: 6, recurring: Array.isArray(d.recurring) ? d.recurring : [] };
}

/**
 * v6 → v7（2.1）：圖示改用圖示名稱。
 * - 分類：舊 emoji 依對照表換成圖示名稱；對不到的保留原 emoji（照常顯示，使用者之後自己換）。
 * - 帳戶：補 icon（依種類預設）與 iconStyle（圖示）——由 withAccountIcon 補。
 */
function v6to7(d: AnyData): AnyData {
  const categories = d.categories.map((c) => {
    const name = typeof c.icon === 'string' ? emojiToIcon(c.icon) : undefined;
    return name ? { ...c, icon: name } : c;
  });
  return { ...d, version: 7, categories };
}

/** 3.6 固定預算的舊格式（只在 v7 → v8 搬資料時用） */
interface OldFixedBudget {
  id: string;
  name: string;
  amount: number;
  day: number;
  categoryId: string;
  accountId: string;
  enabled: boolean;
  order: number;
  nextMonth: string;
  createdAt: string;
}

/**
 * v7 → v8（3.6.2）：定期扣款＋固定預算合併成一張「定期」清單（PK 2026-12-05）。
 * - 舊的定期扣款 → 類型＝扣款；舊總開關（settings.recurringEnabled）是關的 → 每條扣款都設成關；總開關拿掉。
 * - 3.6 固定預算 → 類型＝預算、每月；其餘欄位照搬（nextMonth 意思一樣：下一次要處理的月份）。
 * - 固定預算長出來的預算（fixedBudgetId）→ 改掛 recurringId＋recurringMonth，接上新規則（不堆疊照算）。
 *   recurringMonth＝那筆的月份，但不晚於規則已經處理過的最後一個月（避免還沒到的月份被當成處理過）。
 * - 已經自動記過的扣款支出原封不動；它們的 recurringId@recurringMonth 讓同一期不會再建預算。
 */
function v7to8(d: AnyData): AnyData {
  const raw = d as AnyData & { fixedBudgets?: unknown; settings: AnyData['settings'] & { recurringEnabled?: unknown } };
  const { recurringEnabled, ...settings } = raw.settings;
  const allOff = recurringEnabled === false;
  const charges = (Array.isArray(d.recurring) ? d.recurring : []).map((r) => ({ ...r, kind: 'charge' as const, enabled: !allOff }));
  const used = new Set(charges.map((r) => r.id));
  const fixed = (Array.isArray(raw.fixedBudgets) ? raw.fixedBudgets : []) as OldFixedBudget[];
  const idMap = new Map<string, string>();
  const nextOf = new Map<string, string>();
  let order = charges.reduce((m, r) => Math.max(m, typeof r.order === 'number' ? r.order : 0), -1) + 1;
  const budgets = fixed
    .filter((f) => f && typeof f === 'object' && typeof f.id === 'string' && f.id)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((f) => {
      let id = f.id;
      while (used.has(id)) id = `${id}-b`;
      used.add(id);
      idMap.set(f.id, id);
      if (typeof f.nextMonth === 'string') nextOf.set(f.id, f.nextMonth);
      return { ...f, id, kind: 'budget' as const, enabled: f.enabled === true, order: order++ };
    });
  const transactions = Array.isArray(d.transactions)
    ? d.transactions.map((t) => {
        const old = t as Transaction & { fixedBudgetId?: string };
        if (old.fixedBudgetId === undefined) return t;
        const { fixedBudgetId, ...rest } = old;
        const id = idMap.get(fixedBudgetId);
        if (!id) return rest as Transaction;
        let m = monthKey(t.occurredAt);
        const next = nextOf.get(fixedBudgetId);
        if (next && /^\d{4}-(0[1-9]|1[0-2])$/.test(next) && m >= next) m = shiftPeriod(next, -1);
        return { ...rest, recurringId: id, recurringMonth: m, ...(rest.budget ? { recurringKind: 'budget' as const } : {}) } as Transaction;
      })
    : d.transactions;
  const { fixedBudgets: _f, ...base } = raw;
  return { ...base, version: 8, settings, transactions, recurring: [...charges, ...budgets] as AnyData['recurring'] };
}


/** 我先付標記只能掛在報帳類紀錄上；亂填的值拿掉 */
function fixAdvance(t: Transaction): Transaction {
  if (t.reimburseKind === undefined) return t;
  const ok = t.reimburseKind === 'advance' && (t.reimbursable || t.type === 'reimburse_in');
  return ok ? t : { ...t, reimburseKind: undefined };
}

/** 預算欄位缺漏或矛盾時修正（v4 資料也會檢查，防手動改過的備份檔） */
function fixBudget(t: Transaction): Transaction {
  if (!t.budget) {
    if (t.budgetStatus || t.budgetPaidTxId) return { ...t, budget: undefined, budgetStatus: undefined, budgetPaidTxId: undefined };
    return t;
  }
  if (t.type !== 'expense') return { ...t, budget: undefined, budgetStatus: undefined, budgetPaidTxId: undefined };
  const status = t.budgetStatus === 'paid' && t.budgetPaidTxId ? 'paid' : 'pending';
  // 預算和報帳不能同時存在：以預算為準
  if (status === t.budgetStatus && !t.reimbursable && (status === 'paid' || !t.budgetPaidTxId)) return t;
  return {
    ...t,
    budgetStatus: status,
    budgetPaidTxId: status === 'paid' ? t.budgetPaidTxId : undefined,
    reimbursable: false,
    reimburseStatus: undefined,
    reimburseBatchId: undefined,
  };
}

/** 分類的圖示、顏色缺漏時補預設值（v3 資料也會檢查，防手動改過的備份檔） */
function fixCategory(c: Category): Category {
  const icon = typeof c.icon === 'string' && c.icon.trim() ? c.icon : MISSING_ICON;
  const color = isColorKey(c.color) ? c.color : DEFAULT_COLOR;
  return icon === c.icon && color === c.color ? c : { ...c, icon, color };
}

export function migrate(raw: unknown): AppData {
  let d = raw as AnyData;
  if (typeof d?.version !== 'number' || d.version < 1 || d.version > DATA_VERSION) {
    throw new Error('不支援的資料版本');
  }
  if (d.version === 1) d = v1to2(d);
  if (d.version === 2) d = v2to3(d);
  if (d.version === 3) d = v3to4(d);
  if (d.version === 4) d = v4to5(d);
  if (d.version === 5) d = v5to6(d);
  if (d.version === 6) d = v6to7(d);
  if (d.version === 7) d = v7to8(d);
  const accounts = d.accounts.map(withAccountIcon);
  const categories = d.categories.map(fixCategory);
  const transactions = Array.isArray(d.transactions) ? d.transactions.map((t) => fixAdvance(fixBudget(t))) : d.transactions;
  return normalizeRecurring(normalizeOwed(normalizeBudgets({ ...d, version: DATA_VERSION, accounts, categories, transactions } as AppData)));
}
