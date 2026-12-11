// 3.6.4 長按首頁帳戶卡：卡片旁彈出三顆球（收入、支出、轉帳），手指不放拖到球上＝用這個帳戶記那一類。
// 左邊那張的球往右長、右邊那張往左長（朝畫面中間）。拖到另一張卡＝轉帳（照舊）。
// 球掛在 body 上（避開頁面的縮放動畫），自己不吃點擊；拖曳判斷靠 data-drop。
import { createPortal } from 'preact/compat';
import { HOME } from '../config';
import { Icon } from './Icon';

const BALLS = [
  { kind: 'income', label: '收入', icon: 'plus' },
  { kind: 'expense', label: '支出', icon: 'minus' },
  { kind: 'transfer', label: '轉帳', icon: 'arrow-left-right' },
] as const;

export interface RingAnchor {
  /** 被拿起那張卡在畫面上的位置 */
  rect: { left: number; right: number; top: number; bottom: number };
  /** 球往哪邊長：卡在左半邊 → right */
  dir: 'left' | 'right';
}

/** 依卡片位置決定球往哪邊長 */
export function ringAnchor(el: Element): RingAnchor {
  const r = el.getBoundingClientRect();
  const mid = (r.left + r.right) / 2;
  return { rect: { left: r.left, right: r.right, top: r.top, bottom: r.bottom }, dir: mid < window.innerWidth / 2 ? 'right' : 'left' };
}

export function LiftRing({ anchor }: { anchor: RingAnchor }) {
  const { ballPx, reachPx, spreadDeg, radiusPx } = HOME.ring;
  const s = anchor.dir === 'right' ? 1 : -1;
  const edge = anchor.dir === 'right' ? anchor.rect.right : anchor.rect.left;
  // 圓心在卡片內側邊緣往卡片裡面 reachPx；三顆球排在往外的弧上（上：收入、中：支出、下：轉帳）
  const cx = edge - s * reachPx;
  const cy = (anchor.rect.top + anchor.rect.bottom) / 2;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 400;
  return createPortal(
    <div class="lift-ring" aria-hidden="true" style={{ '--ring-ball': `${ballPx}px` }}>
      {BALLS.map((b, i) => {
        const a = ((i - 1) * spreadDeg * Math.PI) / 180;
        const x = Math.min(vw - ballPx / 2 - 4, Math.max(ballPx / 2 + 4, cx + s * Math.cos(a) * radiusPx));
        const y = Math.min(vh - ballPx / 2 - 8, Math.max(ballPx / 2 + 8, cy + Math.sin(a) * radiusPx));
        return (
          <div
            key={b.kind}
            class={`ring-ball ring-${b.kind}`}
            data-drop={b.kind}
            style={{ left: `${x - ballPx / 2}px`, top: `${y - ballPx / 2}px`, animationDelay: `${i * 30}ms` }}
          >
            <Icon name={b.icon} size={20} />
            <span>{b.label}</span>
          </div>
        );
      })}
    </div>,
    document.body,
  );
}
