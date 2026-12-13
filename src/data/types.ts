// 資料型別：欄位照「工單/施工工單.md」的〈資料結構與計算規則〉。
import type { CategoryColorKey } from '../categoryStyle';

/** bank＝一般帳戶（首頁卡片）；其餘為五顆小帳戶球的類型 */
export type AccountKind = 'bank' | 'easycard' | 'ewallet' | 'invest' | 'saving' | 'other';

export const SMALL_KINDS: AccountKind[] = ['easycard', 'ewallet', 'invest', 'saving', 'other'];

export const KIND_LABEL: Record<AccountKind, string> = {
  bank: '一般帳戶',
  easycard: '電子卡',
  ewallet: '電子錢包',
  invest: '投資',
  saving: '儲蓄',
  other: '其他',
};

export interface Account {
  id: string;
  name: string;
  kind: AccountKind;
  initialBalance: number;
  order: number;
  /**
   * 同一顆球底下可以有多個帳戶（電子錢包、投資、儲蓄、「其他」都是）。
   * 投資：'cash'＝待投入（固定一個）、'holding'＝標的（例如 0050）。
   * 之後「其他」底下的子項目也用這個欄位分種類。
   */
  subtype?: string;
  /** 儲蓄目標的目標金額（只有 kind='saving' 使用）。儲蓄目標 order 越大越下面（越必要） */
  target?: number;
  /** 帳戶圖示名稱（資料第 7 版起，見 src/icons.ts）；缺值＝依種類的預設圖示 */
  icon?: string;
  /** 顯示方式：'icon' 圖示（預設）／'badge' 縮寫徽章（名稱第一個字，用帳戶顏色） */
  iconStyle?: 'icon' | 'badge';
  /**
   * 預留給小帳戶之後的「小記帳」與特殊功能（下一批再設計）。
   * 試玩版不使用，但匯出/匯入會原樣保留。
   */
  extra?: Record<string, unknown>;
}

/**
 * adjust＝校正產生的「調整」（只影響餘額，不算收支）；
 * valuation＝投資標的「更新市值」（amount＝現值，不影響任何帳戶餘額）。
 */
export type TxType =
  | 'expense' | 'income' | 'transfer' | 'reimburse_in' | 'adjust' | 'valuation'
  /** 朋友付（2.0）：別人先幫我付。不選帳戶（accountId＝''）、不動任何帳戶；不算支出（補強批）；剩餘可用扣掉未還的 */
  | 'owed'
  /** 還朋友錢（2.0）：從某帳戶扣款還錢。用一般帳戶還＝還錢當天算支出（補強批）；owedOfId 指回朋友付那筆 */
  | 'owed_repay';

export interface Transaction {
  id: string;
  type: TxType;
  /** 金額，一律正整數（元） */
  amount: number;
  /** 支出、收入的帳戶；轉帳的來源 */
  accountId: string;
  /** 轉帳的目的；報帳入帳的帳戶 */
  toAccountId?: string;
  categoryId?: string;
  note: string;
  /** ISO 字串 */
  occurredAt: string;
  reimbursable: boolean;
  reimburseStatus?: 'pending' | 'done';
  reimburseBatchId?: string;
  /**
   * 2.0：'advance'＝我先付（我先幫別人付，之後收回）。和報帳共用同一套機制
   * （reimbursable、reimburseStatus、reimburseBatchId），缺值＝報帳。收回那筆 reimburse_in 也帶這個欄位。
   */
  reimburseKind?: 'advance';
  /** 朋友付的狀態（只有 type='owed'）：pending＝還沒還、paid＝已還 */
  owedStatus?: 'pending' | 'paid';
  /** 朋友付：還錢時新增的那筆 owed_repay */
  owedPaidTxId?: string;
  /** 還朋友錢：是哪一筆朋友付 */
  owedOfId?: string;
  /** 2.0 拖拖計算機：記帳時的算式（例如 "1100−600"），只供顯示來龍去脈，不進備註 */
  calcExpr?: string;
  /** 算式裡掛標記的那個數字是第幾項（從 0 起）；一般部分沒有這欄 */
  calcTerm?: number;
  /** 同一個算式拆出來的幾筆共用同一個 id（復原時一起收回） */
  splitId?: string;
  /**
   * 預算（第四批，v4）：只有一般帳戶的支出可以是預算。
   * 預算紀錄本身不扣帳戶、不算當月支出，但「剩餘可用」要扣掉未付的預算。
   * 按「已支付」時另外新增一筆真正的支出（budgetOfId 指回預算），預算改成 paid。
   */
  budget?: boolean;
  budgetStatus?: 'pending' | 'paid';
  /** 預算紀錄：付款時新增的那筆真正支出 */
  budgetPaidTxId?: string;
  /** 真正支出：是哪一筆預算付的款 */
  budgetOfId?: string;
  /** 定期扣款（補強批，v6）自動記的支出：是哪一項定期扣款 */
  recurringId?: string;
  /**
   * 是哪一次（格式同 Recurring.nextMonth）。同一項同一次只會有一筆：
   * 3.6 以前自動記的支出、3.6.2 起「定期」建出來的預算，都用 recurringId＋recurringMonth 對帳。
   */
  recurringMonth?: string;
  /** 3.6.2「定期」建出來的預算是哪一種（小記號用；規則刪掉後也看得出來）。只有預算紀錄有 */
  recurringKind?: RecurringKind;
  /** 調整紀錄的方向：up＝實際比帳上多，down＝實際比帳上少 */
  adjustDir?: 'up' | 'down';
  /**
   * 來源畫面標記。投資：'invest-buy'、'invest-sell'、'invest-dividend'、'invest-fee'；
   * 儲蓄：'saving-in'、'saving-out'、'saving-interest'。
   * 配息、費用、利息不需要分類（見 TX_SOURCE_NO_CATEGORY）。
   */
  source?: string;
  createdAt: string;
}

export type CategoryType = 'expense' | 'income';

export interface Category {
  id: string;
  type: CategoryType;
  name: string;
  /** 圖示名稱（資料第 7 版起，見 src/icons.ts）；升版時對不到的舊 emoji 原樣保留 */
  icon: string;
  /** 顏色標籤（只是視覺標記，不影響統計）；舊資料沒有時為「其他」灰色 */
  color: CategoryColorKey;
  order: number;
}

/**
 * 備註的設定資料（記憶模式）。備註清單本身從紀錄推算，這裡只存「釘選」與「刪除」，
 * 以及第一批手動加過、還沒用過的常用標籤。
 */
export interface NoteTag {
  id: string;
  text: string;
  /** 釘選之間的排序 */
  order: number;
  /** 加星星＝釘選：所有分類都看得到，排在 5 格最前面 */
  pinned: boolean;
  /** 從清單刪除的時間；之後若又用到這個備註，會重新出現 */
  hiddenAt?: string;
}

export interface Settings {
  /** 預設報帳帳戶；null＝不設定 */
  defaultReimburseAccountId: string | null;
  /** 明細頁選「全部」時，快速記帳用上次使用的帳戶 */
  lastUsedAccountId: string | null;
  /** 結算日（每月幾號開始新的一期），預設 1。該月沒有這天時用該月最後一天 */
  settleDay: number;
  /** 分類自動排序：開啟時依最近 90 天使用次數排序，預設關閉 */
  autoSortCategories: boolean;
  /** 手機條碼載具號碼（例 /ABC1234）；沒有＝未設定。第七批加入，舊資料與舊備份缺這欄就當未設定 */
  carrierCode?: string;
  /** 外觀：亮色／暗色／跟隨系統。2.0 加入，舊資料與舊備份缺這欄＝亮色 */
  theme?: ThemeMode;
  /** 我先付／朋友付功能開關，缺值＝開啟。判斷一律用 features.ts 的 advanceOwedOn() */
  advanceOwedEnabled?: boolean;
  /** 毛玻璃效果（2.1），缺值＝開啟。判斷一律用 features.ts 的 glassOn() */
  glass?: boolean;
  /**
   * 首頁使用（2.2）：'accounts'＝帳戶頁（預設，原本的首頁）、'detail'＝明細頁。
   * 缺值或其他值＝帳戶頁。判斷一律用 features.ts 的 detailHome()。舊資料、舊備份不用升版
   */
  homePage?: 'accounts' | 'detail';
  /** 明細顯示記帳前餘額（2.3），缺值＝開啟。判斷一律用 features.ts 的 prevBalanceOn()。舊資料、舊備份不用升版 */
  showPrevBalance?: boolean;
  /** 記帳預設帳戶（2.5）：'last'＝上一筆用的帳戶、'first'＝第一個帳戶；缺值＝'last'。判斷一律用 features.ts 的 entryAccountMode()。舊資料、舊備份不用升版 */
  entryAccount?: 'last' | 'first';
  /** 拖拖硬幣（2.5）：首頁小語旁、桌面小工具的圖示；缺值或 'auto'＝跟著心情換。值見 src/coins.ts。舊資料、舊備份不用升版 */
  coinHome?: string;
  coinWidget?: string;
  /** 手機桌面 App 圖示（2.5）；缺值＝'original'。只是記住選了哪個，真正切換在 Android 端 */
  appIcon?: string;
  /** 通知欄快捷列（2.3），缺值＝關閉。判斷一律用 features.ts 的 notifBarOn()。舊資料、舊備份不用升版 */
  notifBar?: boolean;
  /** 鎖定畫面隱藏金額（2.3），缺值＝開啟。判斷一律用 features.ts 的 notifHideLockOn() */
  notifHideOnLock?: boolean;
  /** 首頁「平均／日」（2.6），缺值＝關閉。判斷一律用 features.ts 的 dailyAvgOn()。舊資料、舊備份不用升版 */
  dailyAvg?: boolean;
  /** 3.6.5 進記帳頁時中央帳戶聚焦的總時間（毫秒），缺值＝1000。判斷一律用 features.ts 的 accIntroMs()。不升資料版本 */
  accIntroMs?: number;
  /** App 字體（2.6）：缺值或 'system'＝跟隨系統；其他值見 src/fonts.ts。只存選了哪套，字體檔另外下載存在手機裡 */
  appFont?: string;
  /** 3.0：目前是範例資料（首頁上方顯示「目前是範例資料｜清空」）。清空範例、清空紀錄、清空所有資料後消失。缺值＝不是範例 */
  sample?: boolean;
  /** 3.0 新手教學：'pending'＝第一次安裝、還沒看；看完或跳過＝'done'。缺值（舊使用者、舊備份）＝不自動出現 */
  tutorial?: 'pending' | 'done';
  /** 3.3 開機自動檢查更新：缺值＝開啟，只有 false 才關。判斷一律 `autoUpdateCheck === false`。舊資料、舊備份不用升版 */
  autoUpdateCheck?: boolean;
  /** 3.3 UI 風格（毛玻璃／簡約扁平／手帳紙本／像素風；舊資料若存 liquid 也當預設）；缺值或不認得的值＝'glass'（現行外觀）。與亮暗色獨立。舊資料、舊備份不用升版 */
  uiStyle?: UiStyleId;
  /** 3.6 記帳頁選帳戶的排法：'grid'＝方塊（一排兩格）；缺值＝條列。判斷一律用 features.ts 的 accountGrid() */
  accountLayout?: 'list' | 'grid';
  /** 明細底部「分類」篩選選單的排法：'grid'＝一排圖示（格狀）；缺值＝條列（現行）。判斷一律用 features.ts 的 detailCatGrid()。舊資料、舊備份不用升版 */
  detailCatLayout?: 'list' | 'grid';
  /** 明細時間軸每天小計顯示什麼：'net'＝淨額（收入－支出）；缺值＝支出（現行）。判斷一律用 features.ts 的 detailDayNet()。舊資料、舊備份不用升版 */
  detailDaySum?: 'expense' | 'net';
}

export type ThemeMode = 'light' | 'dark' | 'system';

/** UI 風格 id（見 src/uiStyle.ts） */
/** 4.2.1 只剩預設主題（其他三套保留在 git 標籤 v4.2.0-四主題）。舊資料存別的值 → normalizeUiStyle 退回 glass */
export type UiStyleId = 'glass';

/** 3.6.2「定期」的種類：charge＝定期扣款（扣款日前一天建預算，每期各一筆）、budget＝定期預算（設定日當天建，同一條最多一筆未付） */
export type RecurringKind = 'charge' | 'budget';
/** 定期週期（3.x）：每週／每月／每年。缺值＝每月 */
export type RecurringFreq = 'week' | 'month' | 'year';
/** 定期扣款「在哪取消」（3.x）：應用商城／App 內／網頁／其他；缺值＝沒填 */
export type CancelVia = 'store' | 'app' | 'web' | 'other';

/**
 * 定期（3.6.2 起：定期扣款＋3.6 固定預算合併，見 data/recurring.ts）。兩種都只做一件事：時間到了建一筆未付預算。
 * 每月：day 號；每週：weekday 那天；每年：monthOfYear 月 day 號。
 * 當月沒有那天（例如 31 號遇到 11 月、2/29 遇到平年）＝當月最後一天。
 */
export interface Recurring {
  id: string;
  /** 種類（資料第 8 版起一定有） */
  kind: RecurringKind;
  /** 這條自己的開關（資料第 8 版起一定有；取代舊的總開關） */
  enabled: boolean;
  name: string;
  /** 每次的金額（正整數元） */
  amount: number;
  /** 週期（3.x），缺值＝每月。判斷一律用 calc.ts 的 freqOf() */
  freq?: RecurringFreq;
  /** 每週：星期幾（0＝日…6＝六） */
  weekday?: number;
  /** 每年：幾月（1～12），搭配 day */
  monthOfYear?: number;
  /** 每月／每年：幾號（1～31）；每週不用（存 1） */
  day: number;
  /** 在哪取消（3.x，只有定期扣款用；只是記給自己看，不影響金額） */
  cancelVia?: CancelVia;
  /** 其他備註（3.x，例如取消網址） */
  cancelNote?: string;
  /** 支出分類 */
  categoryId: string;
  /** 預算掛在哪個一般帳戶（3.6.2 起兩種都只能是一般帳戶；付款時可以改從別的帳戶付） */
  accountId: string;
  order: number;
  /**
   * 下一次要處理的那一次（欄位名沿用舊的，內容依週期：每月 'YYYY-MM'、每年 'YYYY'、每週那天 'YYYY-MM-DD'）。
   * 比它早的都已經處理過，只往前走，所以 App 很久沒開、補建時也不會重複。
   */
  nextMonth: string;
  createdAt: string;
}

export interface AppData {
  version: 8;
  accounts: Account[];
  transactions: Transaction[];
  categories: Category[];
  noteTags: NoteTag[];
  /** 定期清單（v6 起；v8 起定期扣款與 3.6 固定預算合併在這裡，用 kind 分） */
  recurring: Recurring[];
  settings: Settings;
}

export const DATA_VERSION = 8;

/** 不需要分類的紀錄來源（投資配息、費用、儲蓄利息） */
export const TX_SOURCE_NO_CATEGORY = ['invest-dividend', 'invest-fee', 'saving-interest'];
