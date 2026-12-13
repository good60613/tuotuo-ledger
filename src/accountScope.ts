// 4.0 主／子帳戶規則（規格書分層版的三層：帳戶、轉帳、記帳都照這一套）
//
// 主（首頁記一筆、明細記一筆、小工具記一筆、首頁拖球轉帳）：什麼帳戶都看得到，功能最少、最單純。
// 子（從電子卡、電子錢包、投資、儲蓄的子畫面進去）：只看得到「一般帳戶＋同類帳戶」，功能較多（各子畫面自己的工具）。
//
// 帳戶選單要列哪些帳戶，一律問這裡，不要在各畫面自己寫條件。
import type { AccountKind, AppData } from './data/types';

/** 子帳戶種類（一般帳戶 bank 以外） */
export type SubKind = Exclude<AccountKind, 'bank'>;

/** 'main'＝主；其他＝從哪一類子畫面進來 */
export type AccountScope = 'main' | SubKind;

/** 這個情境看不看得到這個帳戶 */
export function scopeAllows(d: Pick<AppData, 'accounts'>, scope: AccountScope | undefined, accountId: string): boolean {
  if (!scope || scope === 'main') return true;
  const k = d.accounts.find((a) => a.id === accountId)?.kind;
  return k === 'bank' || k === scope;
}

/**
 * 給帳戶選單的 only 參數：主＝undefined（不限制）；子＝一般帳戶＋同類的 id。
 */
export function scopeAccountIds(d: Pick<AppData, 'accounts'>, scope: AccountScope | undefined): string[] | undefined {
  if (!scope || scope === 'main') return undefined;
  return d.accounts.filter((a) => scopeAllows(d, scope, a.id)).map((a) => a.id);
}

/** 子情境帳戶選單底下的一句說明 */
export function scopeFootnote(scope: AccountScope | undefined): string | undefined {
  return !scope || scope === 'main' ? undefined : '從這裡記帳只列一般帳戶和同類帳戶；要用其他帳戶，請從首頁記一筆。';
}
