// 3.6.5 共用環形選單：長按某個東西，旁邊彈出幾顆球。
//   手指不放拖到球上放開 ＝ 選那顆；放在別處 ＝ 球留在原地輕輕浮動，可以直接點；
//   ring.floatMs 沒點就慢慢淡掉；點旁邊空白處也收起（那一下不會按到底下的東西）。
// 用在：首頁帳戶卡（收入／支出／轉帳）、首頁最近紀錄（編輯／刪除）、明細頁紀錄（編輯／刪除／多選）。
// 直接操作 DOM（掛在 body 上），手勢程式（cardDrag、txDrag）和元件都能呼叫。同時只會有一個。
import { RING } from '../config';
import { ICON_SVG } from '../icons';
import { blockClicks } from './guard';
import { vibrate } from './haptics';
import { GESTURE } from '../config';

export interface RingItem {
  key: string;
  label: string;
  /** 圖示名稱（src/icons.ts） */
  icon: string;
  /** 顏色：用 CSS 變數名，例如 'expense'、'accent' */
  tone: string;
  /** 卡片拖曳用：給了就掛 data-drop（cardDrag 用 elementFromPoint 找目標） */
  drop?: string;
}

export type RingPlace =
  /** 帳戶卡：球排在卡片內側（朝畫面中間）的弧上 */
  | { kind: 'side'; rect: { left: number; right: number; top: number; bottom: number } }
  /** 紀錄列：球排在手指上方的弧上（太靠上就改到下方） */
  | { kind: 'point'; x: number; y: number };

export interface RingOptions {
  place: RingPlace;
  items: RingItem[];
  onPick: (key: string) => void;
  /** 收起時（不論選了沒有） */
  onClose?: () => void;
}

export interface Ring {
  /** 手指在 (x, y)：指到哪顆球（沒有＝null） */
  hit: (x: number, y: number) => string | null;
  /** 亮起指到的那顆 */
  hover: (key: string | null) => void;
  /** 選某顆：收起並執行 */
  pick: (key: string) => void;
  /** 放開了但沒選：球留著浮動，等點或淡掉 */
  float: () => void;
  close: () => void;
  /** 淡出收起（拖卡片時用）：馬上不能點、不能當放置目標，畫面上花 RING.dragOutMs 淡掉 */
  dismiss: () => void;
  /** 長按後手指還按著：之後的移動、放開交給選單處理（不讓畫面捲動） */
  track: (pointerId: number, onDone?: () => void) => void;
}

let current: Ring | null = null;

/** 現在有沒有選單（拿著或浮著） */
export const ringOpen = () => current !== null;

/** 依位置算出每顆球的中心點 */
export function ringPositions(place: RingPlace, n: number, vw: number, vh: number): { x: number; y: number }[] {
  const { ballPx, radiusPx, reachPx, spreadDeg, pointSpreadDeg, edgePx } = RING;
  const clampX = (x: number) => Math.min(vw - ballPx / 2 - edgePx, Math.max(ballPx / 2 + edgePx, x));
  const clampY = (y: number) => Math.min(vh - ballPx / 2 - edgePx, Math.max(ballPx / 2 + edgePx, y));
  const mid = (n - 1) / 2;
  if (place.kind === 'side') {
    const r = place.rect;
    const right = (r.left + r.right) / 2 < vw / 2; // 卡在左半邊 → 球往右長
    const s = right ? 1 : -1;
    const cx = (right ? r.right : r.left) - s * reachPx;
    const cy = (r.top + r.bottom) / 2;
    return Array.from({ length: n }, (_, i) => {
      const a = ((i - mid) * spreadDeg * Math.PI) / 180;
      return { x: clampX(cx + s * Math.cos(a) * radiusPx), y: clampY(cy + Math.sin(a) * radiusPx) };
    });
  }
  // 手指上方：正上方為中心左右展開；太靠上（放不下）就改到下方
  const up = place.y - radiusPx - ballPx / 2 > edgePx + 40;
  const base = up ? -90 : 90;
  return Array.from({ length: n }, (_, i) => {
    const a = ((base + (i - mid) * pointSpreadDeg) * Math.PI) / 180;
    return { x: clampX(place.x + Math.cos(a) * radiusPx), y: clampY(place.y + Math.sin(a) * radiusPx) };
  });
}

export function openRing(opt: RingOptions): Ring {
  current?.close();
  const box = document.createElement('div');
  box.className = 'ring-layer';
  box.setAttribute('aria-hidden', 'true');
  box.style.setProperty('--ring-ball', `${RING.ballPx}px`);
  box.style.setProperty('--ring-fade', `${RING.fadeMs}ms`);
  box.style.setProperty('--ring-out', `${RING.dragOutMs}ms`);
  const pos = ringPositions(opt.place, opt.items.length, window.innerWidth, window.innerHeight);
  const balls = opt.items.map((it, i) => {
    const b = document.createElement('div');
    b.className = `ring-ball tone-${it.tone}`;
    b.dataset.ring = it.key;
    if (it.drop) b.dataset.drop = it.drop;
    b.style.left = `${pos[i].x - RING.ballPx / 2}px`;
    b.style.top = `${pos[i].y - RING.ballPx / 2}px`;
    b.style.animationDelay = `${i * 30}ms`;
    b.innerHTML = `<svg class="icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON_SVG[it.icon] ?? ''}</svg><span></span>`;
    b.querySelector('span')!.textContent = it.label;
    box.appendChild(b);
    return b;
  });
  document.body.appendChild(box);

  let closed = false;
  let fadeTimer: ReturnType<typeof setTimeout> | undefined;
  let goneTimer: ReturnType<typeof setTimeout> | undefined;
  let hovered: string | null = null;
  let untrack: (() => void) | null = null;

  const onOutside = (e: PointerEvent) => {
    if ((e.target as Element | null)?.closest?.('.ring-ball')) return;
    // 點旁邊空白處：只收起，那一下不算點到底下的東西
    blockClicks(GESTURE.afterDropCooldownMs);
    ring.close();
  };
  const onBallClick = (e: MouseEvent) => {
    const k = (e.currentTarget as HTMLElement).dataset.ring;
    if (!k || !box.classList.contains('floating')) return;
    e.stopPropagation();
    ring.pick(k);
  };
  balls.forEach((b) => b.addEventListener('click', onBallClick));

  let leaving = false;
  const ring: Ring = {
    hit: (x, y) => {
      if (closed) return null;
      const r = RING.ballPx / 2 + RING.hitPadPx;
      for (let i = 0; i < pos.length; i++) {
        if (Math.hypot(x - pos[i].x, y - pos[i].y) <= r) return opt.items[i].key;
      }
      return null;
    },
    hover: (k) => {
      if (k === hovered) return;
      hovered = k;
      if (k) vibrate(GESTURE.hoverVibrateMs);
      balls.forEach((b) => b.classList.toggle('drop-hover', b.dataset.ring === k));
    },
    pick: (k) => {
      if (closed) return;
      ring.close();
      opt.onPick(k);
    },
    float: () => {
      if (closed || box.classList.contains('floating')) return;
      ring.hover(null);
      box.classList.add('floating');
      // 等這一下放開的 click 過去再開始聽「點旁邊」
      setTimeout(() => !closed && window.addEventListener('pointerdown', onOutside, true), 0);
      fadeTimer = setTimeout(() => {
        box.classList.add('fading');
        goneTimer = setTimeout(() => ring.close(), RING.fadeMs);
      }, RING.floatMs);
    },
    close: () => {
      if (closed) return;
      closed = true;
      untrack?.();
      clearTimeout(fadeTimer);
      clearTimeout(goneTimer);
      window.removeEventListener('pointerdown', onOutside, true);
      if (leaving) {
        balls.forEach((b) => b.removeAttribute('data-drop'));
        box.classList.add('leaving');
        setTimeout(() => box.remove(), RING.dragOutMs);
      } else box.remove();
      if (current === ring) current = null;
      opt.onClose?.();
    },
    dismiss: () => {
      leaving = true;
      ring.close();
    },
    track: (pointerId, onDone) => {
      const stopScroll = (e: TouchEvent) => e.preventDefault();
      const move = (e: PointerEvent) => {
        if (e.pointerId !== pointerId) return;
        ring.hover(ring.hit(e.clientX, e.clientY));
      };
      const end = (e: PointerEvent, cancelled: boolean) => {
        if (e.pointerId !== pointerId) return;
        const k = cancelled ? null : ring.hit(e.clientX, e.clientY);
        untrack?.();
        blockClicks(GESTURE.afterDropCooldownMs);
        onDone?.();
        if (k) ring.pick(k);
        else ring.float();
      };
      const up = (e: PointerEvent) => end(e, false);
      const cancel = (e: PointerEvent) => end(e, true);
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', cancel);
      document.addEventListener('touchmove', stopScroll, { passive: false });
      untrack = () => {
        untrack = null;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', cancel);
        document.removeEventListener('touchmove', stopScroll);
      };
    },
  };
  current = ring;
  return ring;
}
