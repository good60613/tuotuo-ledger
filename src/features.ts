// 功能開關集中在這裡。之後若改成付費功能，只要改這個檔案的判斷條件。
import type { Settings } from './data/types';
import { ACC_INTRO } from './config';

/** 我先付／朋友付功能是否開啟（缺值＝開啟）。關掉只影響「能不能新記」，已存在的照常顯示與計算 */
export function advanceOwedOn(settings: Pick<Settings, 'advanceOwedEnabled'> | undefined): boolean {
  return settings?.advanceOwedEnabled !== false;
}

/** 毛玻璃效果是否開啟（缺值＝開啟）。關掉時毛玻璃元素改成實心 */
export function glassOn(settings: Pick<Settings, 'glass'> | undefined): boolean {
  return settings?.glass !== false;
}

/** 明細是否顯示「記帳前餘額」（2.3，缺值＝開啟） */
export function prevBalanceOn(settings: Pick<Settings, 'showPrevBalance'> | undefined): boolean {
  return settings?.showPrevBalance !== false;
}

/** 通知欄快捷列是否開啟（2.3，缺值＝關閉） */
export function notifBarOn(settings: Pick<Settings, 'notifBar'> | undefined): boolean {
  return settings?.notifBar === true;
}

/** 鎖定畫面是否隱藏通知欄上的金額（2.3，缺值＝隱藏） */
export function notifHideLockOn(settings: Pick<Settings, 'notifHideOnLock'> | undefined): boolean {
  return settings?.notifHideOnLock !== false;
}

/** 首頁剩餘可用旁是否顯示「平均／日」（2.6，缺值＝關閉） */
export function dailyAvgOn(settings: Pick<Settings, 'dailyAvg'> | undefined): boolean {
  return settings?.dailyAvg === true;
}

/** 3.6.5 進記帳頁的帳戶聚焦總時間（毫秒）：缺值＝預設，超出範圍就夾回來 */
export function accIntroMs(settings: Pick<Settings, 'accIntroMs'> | undefined): number {
  const v = settings?.accIntroMs;
  if (typeof v !== 'number' || !Number.isFinite(v)) return ACC_INTRO.defaultMs;
  return Math.min(ACC_INTRO.maxMs, Math.max(ACC_INTRO.minMs, v));
}

/** 記帳頁選帳戶是否用方塊排法（3.6，缺值＝條列） */
export function accountGrid(settings: Pick<Settings, 'accountLayout'> | undefined): boolean {
  return settings?.accountLayout === 'grid';
}

/** 明細「分類」篩選選單是否用一排圖示（格狀）排法（缺值＝條列） */
export function detailCatGrid(settings: Pick<Settings, 'detailCatLayout'> | undefined): boolean {
  return settings?.detailCatLayout === 'grid';
}

/** 明細每天小計是否顯示淨額（收入－支出）（缺值＝顯示支出） */
export function detailDayNet(settings: Pick<Settings, 'detailDaySum'> | undefined): boolean {
  return settings?.detailDaySum === 'net';
}

/** 首頁是否用明細頁（2.2，缺值＝帳戶頁） */
export function detailHome(settings: Pick<Settings, 'homePage'> | undefined): boolean {
  return settings?.homePage === 'detail';
}

/** 記帳預設帳戶（2.5，缺值＝上一筆用的帳戶） */
export function entryAccountMode(settings: Pick<Settings, 'entryAccount'> | undefined): 'last' | 'first' {
  return settings?.entryAccount === 'first' ? 'first' : 'last';
}
