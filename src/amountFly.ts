// 3.6.3 記完一筆：金額浮出後縮小飛到它的歸屬。只動畫面，不碰資料。
// 一筆帳只飛一個地方，由上往下判斷：有先付／先欠／預算／報帳 → 底部「待辦」；轉帳 → 轉入帳戶；其他 → 該帳戶。
import type { AppData, Transaction } from './data/types';
import { AMOUNT_FLY } from './config';

export type FlyTo = { kind: 'todo' } | { kind: 'account'; id: string; ball: string | null };

/** 剛記的那幾筆要飛去哪；找不到帳戶就不飛 */
export function flyTargetOf(d: AppData, txs: Transaction[]): FlyTo | undefined {
  if (txs.length === 0) return undefined;
  if (txs.some((t) => t.type === 'owed' || t.reimbursable || t.budget)) return { kind: 'todo' };
  const t = txs[0];
  const id = t.type === 'transfer' ? t.toAccountId : t.accountId;
  const acc = id ? d.accounts.find((a) => a.id === id) : undefined;
  if (!acc) return undefined;
  return { kind: 'account', id: acc.id, ball: acc.kind === 'bank' ? null : acc.kind };
}

export const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface FlyPlan {
  /** 飛到的點（畫面座標） */
  x: number;
  y: number;
  /** 到了要彈一下／標亮的東西；目標不在畫面上、改飛到入口時是 null */
  el: HTMLElement | null;
}

const center = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
const visible = (r: DOMRect) => r.width > 0 && r.height > 0;

/** 找目的地。目標被捲出去或收起來：飛到最近的入口（帳戶卡區的上緣或下緣），不自動捲動 */
export function planFly(to: FlyTo): FlyPlan | null {
  if (typeof document === 'undefined') return null;
  if (to.kind === 'todo') {
    const btn = document.querySelector<HTMLElement>('.bottom-nav [data-nav="待辦"]');
    const icon = btn?.querySelector<HTMLElement>('.nav-icon') ?? btn;
    if (!icon || !visible(icon.getBoundingClientRect())) return null;
    return { ...center(icon.getBoundingClientRect()), el: icon };
  }
  if (to.ball) {
    const ball = document.querySelector<HTMLElement>(`.balls [data-drop="ball:${to.ball}"] .ball-dot`);
    if (!ball || !visible(ball.getBoundingClientRect())) return null;
    return { ...center(ball.getBoundingClientRect()), el: ball };
  }
  const box = document.querySelector<HTMLElement>('.cards');
  if (!box) return null;
  const br = box.getBoundingClientRect();
  if (!visible(br)) return null;
  const card = box.querySelector<HTMLElement>(`[data-drop="account:${to.id}"]`);
  if (!card) return null;
  const cr = card.getBoundingClientRect();
  const c = center(cr);
  if (c.y >= br.top && c.y <= br.bottom) return { ...c, el: card };
  // 捲出去了：飛到帳戶區靠近它的那一邊
  return { x: c.x, y: c.y < br.top ? br.top + 6 : br.bottom - 6, el: null };
}

/** 目的地輕彈一下（減少動畫時改成短暫標亮） */
export function landOn(el: HTMLElement, mark = false) {
  const cls = mark ? 'fly-mark' : 'fly-land';
  el.classList.remove(cls);
  void el.offsetWidth; // 重新觸發動畫
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), mark ? AMOUNT_FLY.markMs : AMOUNT_FLY.landMs);
}

/** 在明細頁記完：新的那幾列亮一下（不捲動） */
export function lightRows(ids: string[]) {
  if (typeof document === 'undefined' || ids.length === 0) return;
  // 等記帳頁關掉、清單畫好
  setTimeout(() => {
    const page = document.querySelector('section[data-page="明細"]');
    if (!page) return;
    for (const id of ids) {
      page.querySelectorAll<HTMLElement>(`[data-tx="${id}"], [data-id="${id}"]`).forEach((el) => {
        el.classList.remove('tx-new');
        void el.offsetWidth;
        el.classList.add('tx-new');
        setTimeout(() => el.classList.remove('tx-new'), AMOUNT_FLY.rowMs);
      });
    }
  }, 80);
}
