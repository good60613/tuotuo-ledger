// 全域狀態：資料（會存檔）＋畫面狀態（不存檔）。
import { useEffect, useState } from 'preact/hooks';
import type { TypeFilter } from './detailFilter';
import type { AppData } from './data/types';
import type { AccountScope } from './accountScope';
import { detailHome } from './features';
import { saveData, requestPersistence, deviceStorage } from './data/storage';
import { sampleData } from './data/seed';
import { TOAST_MS, TOAST_EXIT_MS, TRANSITION, RECURRING_CHECK_MS } from './config';
import { postDueRecurring } from './data/recurring';
import { makeQuotaAnchor, dayKey, type QuotaAnchor } from './data/calc';
import { makeFlash, FLASH_TOTAL_MS, type Flash } from './components/AmountFlash';
import { flyTargetOf, lightRows } from './amountFly';
import { boot, ensureDailySnapshot, loadSnapshotData, replaceWithSnapshot, type BlockReason } from './data/boot';
import type { SnapshotReason } from './data/snapshots';

export const PAGES = ['待辦', '統計', '首頁', '明細', '設定'] as const;
export const TODO_PAGE = 0;
/** 待辦頁的分頁 */
export type TodoTab = 'reimb' | 'advance' | 'owed' | 'budget' | 'recurring';
/** 中間那格＝首頁（開 App、返回鍵回到這裡）。裡面放哪一頁看設定「首頁使用」 */
export const HOME_PAGE = 2;
export type PageId = (typeof PAGES)[number];
const DETAIL_HOME_ORDER: readonly PageId[] = ['待辦', '統計', '明細', '首頁', '設定'];
/** 2.2 每一格放哪一頁：首頁使用明細頁時，明細移到中間、原首頁（帳戶）放第四格 */
export function pageOrder(settings: AppData['settings']): readonly PageId[] {
  return detailHome(settings) ? DETAIL_HOME_ORDER : PAGES;
}
/** 某一頁目前在第幾格 */
export function pageIndex(id: PageId): number {
  return pageOrder(state.data.settings).indexOf(id);
}
/** 導覽列上的名稱：首頁使用明細頁時，明細叫「首頁」、原首頁叫「帳戶」 */
export function navLabel(id: PageId, settings: AppData['settings']): string {
  if (!detailHome(settings)) return id;
  return id === '明細' ? '首頁' : id === '首頁' ? '帳戶' : id;
}

/** 疊在主頁面上的畫面 */
export type Overlay =
  | {
      kind: 'entry';
      /** expense/income/transfer */
      mode: 'expense' | 'income' | 'transfer';
      accountId: string | null;
      toAccountId?: string | null;
      /** 編輯既有紀錄 */
      txId?: string;
      /** 4.0 從哪類子畫面進來（帳戶選單只列一般＋同類，見 accountScope.ts）；不給＝主 */
      scope?: AccountScope;
    }
  /** 小帳戶子畫面（悠遊卡、電子錢包、投資、儲蓄） */
  | { kind: 'sub'; ball: 'easycard' | 'ewallet' | 'invest' | 'saving' }
  | { kind: 'placeholder'; title: string; lines: string[] };

export interface DetailFilter {
  accountId: string | null; // null = 全部
  categoryId: string | null;
  day: string | null; // YYYY-MM-DD
  /** 結算期 'YYYY-MM'；null＝目前這一期（到結算日會自動換下一期） */
  period?: string | null;
  /** 2.2 類型膠囊；null／缺值＝全部 */
  kind?: TypeFilter | null;
  /** 2.2 搜尋（備註、分類名稱），範圍是全部月份；空＝不搜 */
  q?: string;
}

/** 提示膠囊（2.3）左邊的分類圖示與「已記 醫療 −$450」三段字；沒給＝只顯示 text */
export interface ToastRich {
  icon: string;
  /** 分類顏色底（沒有＝灰底） */
  bg?: string;
  fg?: string;
  verb: string;
  title: string;
  /** 金額字串，例如 −$450 */
  amt: string;
  /** 金額顏色：expense／income／transfer */
  cls: string;
}

export interface Toast {
  id: number;
  text: string;
  undo?: () => void;
  /** 2.5：〔長按刪除〕：按住 HOLD_DELETE_MS 才執行（記完一筆的提示條用，取代〔復原〕） */
  hold?: () => void;
  rich?: ToastRich;
  /** 時間到了、正在淡出往下滑走（這時不能再按復原） */
  leaving?: boolean;
}

export interface DialogButton {
  label: string;
  value: string;
  style?: 'primary' | 'danger' | 'secondary';
}
export interface Dialog {
  title: string;
  body?: string;
  buttons: DialogButton[];
  /** 3.5.1 要先打這幾個字，紅色按鈕才按得下去（刪除雲端備份用） */
  confirmText?: string;
  resolve: (v: string | null) => void;
}

export interface State {
  dialog: Dialog | null;
  ready: boolean;
  data: AppData;
  page: number;
  overlays: Overlay[];
  detail: DetailFilter;
  /** 3.6 從某頁「點進」另一頁（例如統計點分類看明細）：返回要回原來那頁。from／to 是第幾格 */
  jumpBack: { from: number; to: number; id: number } | null;
  /** 3.6 短按記完回首頁，金額卡上浮現的那一筆；page＝在哪一頁的金額區顯示 */
  amountFlash: (Flash & { page: PageId }) | null;
  /** 2.3：通知欄「搜尋」按鈕要求明細頁直接打開搜尋；每按一次加 1，明細頁看到變動就打開 */
  searchRequest: number;
  statsAccountId: string | null;
  /** 統計頁看的結算期；null＝目前這一期 */
  statsPeriod: string | null;
  /** 2.2 統計頁檢視：月（預設）／年／自訂區間。只在這次使用中記住 */
  statsMode: 'month' | 'year' | 'custom';
  /** 年檢視看哪一年；null＝目前這一期所在的年 */
  statsYear: number | null;
  /** 自訂區間（兩端都含，YYYY-MM-DD） */
  statsCustom: { from: string; to: string } | null;
  /** 跳頁時用淡入淡出（不滑動） */
  fade: boolean;
  toast: Toast | null;
  /** 拖曳中：鎖住換頁 */
  dragging: boolean;
  /** 待辦頁目前的分頁（首頁點「已圈預算」會切到預算） */
  todoTab: TodoTab;
  /**
   * 資料保護狀態（2.0 修正批）：讀不到、升級失敗、版本比 App 新時不為 null。
   * 這時畫面只顯示保護畫面，任何存檔都會被擋下。
   */
  blocked: { reason: BlockReason; message: string } | null;
  /** 3.0：從別頁要設定頁打開某個畫面（新增第一個帳戶、從其他軟體匯入、說明）；設定頁處理完清成 null */
  settingsIntent: SettingsIntent | null;
  /** 3.0 新手教學是否開著（第一次安裝自動開；說明區可重看） */
  tutorial: boolean;
  /** 3.5 雲端備份的狀態（畫面用；實際的存放見 cloud/sync.ts） */
  cloud: CloudStatus;
}

/** 3.5 雲端備份狀態 */
export interface CloudStatus {
  /** 這一版能用雲端備份（APK，或網頁版有設定用戶端 ID） */
  available: boolean;
  /** 已經連結 Google 雲端 */
  linked: boolean;
  /** idle＝正常；syncing＝傳輸中；needTap＝授權過期，要使用者點一下；offline＝沒網路；error＝其他錯誤 */
  phase: 'idle' | 'syncing' | 'needTap' | 'offline' | 'error';
  /** 上次備份成功的時間（ISO） */
  lastBackupAt: string | null;
  /** 上次備份之後改了幾次資料 */
  pending: number;
  /** 錯誤說明（phase＝error 時） */
  message?: string;
  /** 首頁提示條這次先關掉（下次打開 App 再出現） */
  dismissed: boolean;
}

export type SettingsIntent = 'add-account' | 'import-other' | 'help';

let state: State = {
  dialog: null,
  ready: false,
  data: sampleData(),
  page: HOME_PAGE,
  overlays: [],
  detail: { accountId: null, categoryId: null, day: null },
  jumpBack: null,
  amountFlash: null,
  searchRequest: 0,
  statsAccountId: null,
  statsPeriod: null,
  statsMode: 'month',
  statsYear: null,
  statsCustom: null,
  fade: false,
  toast: null,
  dragging: false,
  todoTab: 'reimb',
  blocked: null,
  settingsIntent: null,
  tutorial: false,
  cloud: { available: false, linked: false, phase: 'idle', lastBackupAt: null, pending: 0, dismissed: false },
};

/** 保護狀態時手機上的原始資料（還原、匯入前要先把它留一份） */
let blockedRaw: unknown = null;

const listeners = new Set<() => void>();
export const getState = () => state;
/** 畫面以外的程式（例如桌面小工具同步）監聽狀態變化 */
export const subscribeState = (fn: () => void) => {
  listeners.add(fn);
};

export function setState(patch: Partial<State> | ((s: State) => Partial<State>)) {
  const p = typeof patch === 'function' ? patch(state) : patch;
  state = { ...state, ...p };
  listeners.forEach((l) => l());
}

let saveChain: Promise<void> = Promise.resolve();
/** 改資料並存檔。fn 丟出錯誤時資料不變，錯誤往外丟給畫面顯示 */
export function updateData(fn: (d: AppData) => AppData) {
  if (state.blocked || !state.ready) {
    // 保護狀態（或還沒讀完資料）：不改、不存，並說明原因
    showToast('資料保護中：目前不會存任何變更');
    return;
  }
  const next = fn(state.data);
  setState({ data: next });
  saveChain = saveChain.then(() => saveData(next)).catch((e) => {
    console.error(e);
    showToast('存檔失敗，請再試一次');
  });
}

export function useAppState(): State {
  const [, force] = useState(0);
  const seen = state;
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    // 畫面掛上之前狀態就變了（例如資料讀得很快）→ 立刻補一次更新
    if (state !== seen) l();
    return () => {
      listeners.delete(l);
    };
  }, []);
  return state;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
let toastExitTimer: ReturnType<typeof setTimeout> | undefined;
let toastSeq = 0;
/** 目前這則預計什麼時候開始淡出（手指按住時暫停用） */
let toastDeadline = 0;
let toastPausedLeft = 0;
/**
 * 提示膠囊（2.3 新樣式）。TOAST_MS 後開始淡出往下滑走，再過 TOAST_EXIT_MS 才真的拿掉。
 * undo：有給就會出現〔復原〕和倒數線；rich：有給就顯示分類圖示與「已記 醫療 −$450」。
 */
export function showToast(text: string, undo?: () => void, rich?: ToastRich) {
  clearTimeout(toastTimer);
  clearTimeout(toastExitTimer);
  const id = ++toastSeq;
  setState({ toast: { id, text, undo, rich } });
  toastDeadline = performance.now() + TOAST_MS;
  toastTimer = setTimeout(() => dismissToast(id), TOAST_MS);
}

/** 2.5：記完一筆的提示條：右邊是〔長按刪除〕（按住 HOLD_DELETE_MS 才刪） */
export function showHoldToast(text: string, hold: () => void, rich?: ToastRich) {
  clearTimeout(toastTimer);
  clearTimeout(toastExitTimer);
  const id = ++toastSeq;
  setState({ toast: { id, text, hold, rich } });
  toastDeadline = performance.now() + TOAST_MS;
  toastTimer = setTimeout(() => dismissToast(id), TOAST_MS);
}

/** 2.5：手指按在提示條上：先不要自動消失 */
export function pauseToast(id: number) {
  if (state.toast?.id !== id || state.toast.leaving) return;
  clearTimeout(toastTimer);
  toastPausedLeft = Math.max(0, toastDeadline - performance.now());
}
/** 手指放開：把剩下的時間走完（至少留一點時間讓人看到） */
export function resumeToast(id: number) {
  if (state.toast?.id !== id || state.toast.leaving) return;
  clearTimeout(toastTimer);
  const left = Math.max(toastPausedLeft, 1200);
  toastDeadline = performance.now() + left;
  toastTimer = setTimeout(() => dismissToast(id), left);
}
/** 淡出往下滑走（手指往下滑掉、時間到都走這裡）。id 給了就只收那一則 */
export function dismissToast(id?: number) {
  const t = state.toast;
  if (!t || t.leaving || (id !== undefined && t.id !== id)) return;
  clearTimeout(toastTimer);
  setState({ toast: { ...t, leaving: true } });
  toastExitTimer = setTimeout(() => {
    if (state.toast?.id === t.id) setState({ toast: null });
  }, TOAST_EXIT_MS);
}
/** 立刻拿掉（按了復原） */
export const hideToast = () => {
  clearTimeout(toastTimer);
  clearTimeout(toastExitTimer);
  setState({ toast: null });
};

/** 跳出選擇視窗，回傳按下的按鈕 value；按背景關閉回傳 null */
export function ask(title: string, body: string | undefined, buttons: DialogButton[], confirmText?: string): Promise<string | null> {
  return new Promise((resolve) => setState({ dialog: { title, body, buttons, confirmText, resolve } }));
}
export async function confirmDanger(title: string, body: string, okLabel = '刪除'): Promise<boolean> {
  const v = await ask(title, body, [
    { label: '取消', value: 'no', style: 'secondary' },
    { label: okLabel, value: 'yes', style: 'danger' },
  ]);
  return v === 'yes';
}
export function closeDialog(v: string | null) {
  const d = state.dialog;
  setState({ dialog: null });
  d?.resolve(v);
}

// 疊層畫面與手機「返回鍵」連動：開畫面時記一筆瀏覽紀錄，按返回就關掉最上層。
export function openOverlay(o: Overlay) {
  setState((s) => ({ overlays: [...s.overlays, o] }));
  try {
    history.pushState({ overlay: state.overlays.length, jump: state.jumpBack?.id }, '');
  } catch { /* ignore */ }
}
export function closeOverlay() {
  if (state.overlays.length === 0) return;
  if (typeof history !== 'undefined' && history.state && typeof history.state.overlay === 'number') history.back();
  else setState((s) => ({ overlays: s.overlays.slice(0, -1) }));
}
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (state.dialog) closeDialog(null);
    const depth = typeof history.state?.overlay === 'number' ? history.state.overlay : 0;
    if (state.overlays.length > depth) setState((s) => ({ overlays: s.overlays.slice(0, depth) }));
    // 3.6 瀏覽紀錄退到「點進來」之前 → 回原來那一頁
    if (state.jumpBack && history.state?.jump !== state.jumpBack.id) restoreJump();
  });
}
/** 換主頁面（導覽列、滑動）。換到別頁＝放棄「返回原來那頁」 */
export function goPage(page: number, fade = false) {
  const p = Math.max(0, Math.min(PAGES.length - 1, page));
  if (state.jumpBack && p !== state.page) dropJump();
  showPage(p, fade);
}
function showPage(p: number, fade: boolean) {
  if (!fade) return setState({ page: p });
  setState({ page: p, fade: true });
  setTimeout(() => setState({ fade: false }), TRANSITION.fadeMs);
}

let flashTimer: ReturnType<typeof setTimeout> | undefined;
/** 3.6 記完一筆回到首頁：金額區浮現這一筆。底下那頁沒有首頁金額區（例如在統計頁記的）就不顯示；後一筆取代前一筆 */
export function flashAmount(f: Omit<Flash, 'id'> | undefined, ids: string[] = []) {
  if (!f) return;
  const page = pageOrder(state.data.settings)[state.page];
  // 3.6.3 回到明細頁：不飛，新的那一列亮一下
  if (page === '明細') lightRows(ids);
  if (page !== '首頁' && !(detailHome(state.data.settings) && page === '明細')) return;
  clearTimeout(flashTimer);
  // 3.6.3 回到首頁：浮出後飛到它的歸屬
  const to = page === '首頁' ? flyTargetOf(state.data, state.data.transactions.filter((t) => ids.includes(t.id))) : undefined;
  setState({ amountFlash: { ...makeFlash({ ...f, to }), page } });
  // 多留一點時間：記帳頁關掉後金額區才露出來
  flashTimer = setTimeout(() => setState({ amountFlash: null }), FLASH_TOTAL_MS + 100);
}

// ---- 3.6「點進去」與返回 ----
const histState = () => (typeof history !== 'undefined' ? history.state : null);
let jumpSeq = 0;
/**
 * 從某頁點內容跳到另一頁：之後按返回（畫面鈕、手機返回、瀏覽器返回）回到原來那頁。
 * 原本那頁是首頁時，返回本來就回首頁，不用另外記。五個主頁面一直掛著，回去後狀態與捲動位置原樣。
 */
export function jumpPage(page: number, fade = false) {
  const from = state.page;
  if (page === from || from === HOME_PAGE) return goPage(page, fade);
  const id = ++jumpSeq;
  const reuse = !!histState()?.jumpStale; // 上次沒用掉的那筆紀錄直接蓋掉，避免越疊越多
  setState({ jumpBack: { from, to: page, id } });
  try {
    if (reuse) history.replaceState({ jump: id }, '');
    else history.pushState({ jump: id }, '');
  } catch { /* ignore */ }
  showPage(page, fade);
}
function dropJump() {
  setState({ jumpBack: null });
  try {
    const h = histState();
    if (h?.jump !== undefined && h.overlay === undefined) history.replaceState({ jumpStale: true }, '');
  } catch { /* ignore */ }
}
function restoreJump() {
  const j = state.jumpBack;
  if (!j) return;
  setState({ jumpBack: null });
  showPage(j.from, true);
}
/** 回到點進來之前那一頁 */
export function returnJump() {
  const j = state.jumpBack;
  if (!j) return;
  const h = histState();
  if (h?.jump === j.id && h.overlay === undefined) history.back(); // popstate 會接手
  else restoreJump();
}

/**
 * 定期（3.6.2）：打開 App、回到前景、跨日、每隔一段時間各檢查一次，時間到了建未付預算。
 * 補建日期是原本的日期，同一條同一次只建一次（見 data/recurring.ts）。
 */
export function runRecurring(now: Date = new Date()) {
  if (state.blocked) return;
  const r = postDueRecurring(state.data, now);
  if (r.data === state.data) return;
  updateData(() => r.data);
  if (r.posted.length) showToast(`定期建了 ${r.posted.length} 筆預算`);
}

// ===== 4.0 今日額度的起點（存這台裝置；讀寫失敗當作沒有，首頁會現算） =====
const QUOTA_KEY = 'toto.quotaAnchor';

export function quotaAnchor(): QuotaAnchor | null {
  try {
    const v = JSON.parse(localStorage.getItem(QUOTA_KEY) ?? 'null');
    return v && typeof v.day === 'string' && Number.isFinite(v.start) && Number.isFinite(v.net0) ? v : null;
  } catch {
    return null;
  }
}

/** 當天第一次開 App（或跨日、資料整份換掉）時定下今日額度的起點；當天已有就不動 */
function ensureQuotaAnchor(force = false) {
  if (state.blocked || !state.ready) return;
  const now = new Date();
  if (!force && quotaAnchor()?.day === dayKey(now)) return;
  try { localStorage.setItem(QUOTA_KEY, JSON.stringify(makeQuotaAnchor(state.data, now))); } catch { /* 略過 */ }
}

/** 3.6 App 一直開著跨過 0 點：馬上補跑自動記帳並重畫 */
function armMidnight() {
  const n = new Date();
  const next = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1, 0, 0, 1);
  setTimeout(() => {
    runRecurring();
    ensureQuotaAnchor();
    setState({});
    armMidnight();
  }, next.getTime() - n.getTime());
}

/** 每天第一次開啟（含 App 一直開著跨日後回到前景）留一份 */
function dailySnapshot() {
  if (state.blocked || !state.ready) return;
  ensureDailySnapshot(deviceStorage, state.data).catch((e) => console.error('每日留底失敗', e));
}

let running = false;
/** 讀到資料之後才開始的背景工作（定期扣款、每日留底）；只會啟動一次 */
function startRunning() {
  if (running) return;
  running = true;
  runRecurring();
  ensureQuotaAnchor();
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      dailySnapshot();
      runRecurring();
      ensureQuotaAnchor();
      setState({}); // 3.6 可能跨日了：畫面重算（今日、今日額度）
    });
    setInterval(runRecurring, RECURRING_CHECK_MS);
    armMidnight();
  }
}

/**
 * 開啟 App：讀資料（見 data/boot.ts）。讀不到、升級失敗、版本太新 → 保護狀態，絕不寫入；
 * 第一次使用才載入範例。重試也走這裡。
 */
export async function initStore() {
  const r = await boot(deviceStorage);
  if (r.kind === 'blocked') {
    blockedRaw = r.raw;
    setState({ ready: true, blocked: { reason: r.reason, message: r.message } });
    return;
  }
  blockedRaw = null;
  setState({ data: r.data, ready: true, blocked: null });
  if (r.warnings.length) showToast(r.warnings.join('；'));
  requestPersistence();
  startRunning();
}

/**
 * 整份取代（匯入完整備份、匯入設定、清空、載入範例、還原留底）：
 * 先把目前資料自動留一份，再存新的。留底失敗就不取代，丟錯給畫面顯示。
 * 保護狀態下也能用（用來救回資料），留的是手機上原本那份。
 */
export async function replaceData(next: AppData, reason: SnapshotReason) {
  await saveChain; // 等前面還在排隊的存檔寫完，避免舊的蓋掉新的
  const current = state.blocked ? blockedRaw : state.data;
  const p = replaceWithSnapshot(deviceStorage, current, next, reason);
  saveChain = p.catch(() => undefined);
  await p;
  const wasBlocked = !!state.blocked;
  blockedRaw = null;
  setState({ data: next, blocked: null, ready: true });
  ensureQuotaAnchor(true); // 4.0 整份換掉：今日額度重新定起點
  if (wasBlocked) {
    requestPersistence();
    startRunning();
  }
}

/** 從某份自動存檔還原（還原前會先把目前資料再留一份） */
export async function restoreSnapshot(id: string) {
  const data = await loadSnapshotData(deviceStorage, id);
  await replaceData(data, 'pre-restore');
}

/** 保護畫面「從範例開始」：只有找不到主資料時才提供 */
export async function startFresh() {
  await replaceData(sampleData(), 'pre-sample');
}
