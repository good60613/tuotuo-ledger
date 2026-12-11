// 3.6 記完浮現「這一筆的金額」：記帳頁長按連續記帳的小提示、首頁金額卡共用。不擋點按、自己淡掉。
// 3.6.3 首頁的那一個多了 to：浮出後縮小飛到它的歸屬（同一段動畫），點畫面任一處就跳過。
import { useEffect, useRef, useState } from 'preact/hooks';
import { AMOUNT_FLASH, AMOUNT_FLY } from '../config';
import { planFly, landOn, reducedMotion, type FlyTo } from '../amountFly';

export interface Flash {
  id: number;
  verb: string;
  amt: string;
  /** 顏色：expense 紅、income 綠、transfer 中性（沿用紀錄清單的規則） */
  cls: string;
  /** 3.6.3 要飛去哪（只有回到首頁時給） */
  to?: FlyTo;
}

export const FLASH_TOTAL_MS = AMOUNT_FLASH.inMs + AMOUNT_FLASH.stayMs + AMOUNT_FLASH.outMs;

let seq = 0;
export const makeFlash = (f: Omit<Flash, 'id'>): Flash => ({ id: ++seq, verb: f.verb, amt: f.amt, cls: f.cls, to: f.to });

/** 一次只有一個：後面那筆直接取代前面的 */
export function useFlash(): [Flash | null, (f: Omit<Flash, 'id'>) => void] {
  const [flash, setFlash] = useState<Flash | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  return [
    flash,
    (f) => {
      clearTimeout(timer.current);
      setFlash(makeFlash(f));
      timer.current = setTimeout(() => setFlash(null), FLASH_TOTAL_MS);
    },
  ];
}

/** 呼叫端要用 key={flash.id}，換一筆時動畫才會重新跑（舊的那筆跟著收掉，不疊） */
export function AmountFlash({ flash }: { flash: Flash }) {
  const ref = useRef<HTMLDivElement>(null);
  // 進來那一刻決定：飛（fly）、不飛只標亮目的地（mark，減少動畫時）、或照舊（目的地找不到）
  const [plan] = useState(() => {
    if (!flash.to) return null;
    const p = planFly(flash.to);
    if (!p) return null;
    return { ...p, mode: reducedMotion() ? ('mark' as const) : ('fly' as const) };
  });
  const fly = plan?.mode === 'fly';

  useEffect(() => {
    if (!plan) return;
    const el = ref.current;
    if (!el) return;
    if (plan.mode === 'mark') {
      const t = setTimeout(() => plan.el && landOn(plan.el, true), AMOUNT_FLASH.inMs);
      return () => clearTimeout(t);
    }
    let anim: Animation | undefined;
    let done = false;
    const hide = () => {
      done = true;
      el.style.visibility = 'hidden';
    };
    const t = setTimeout(() => {
      if (done || typeof el.animate !== 'function') return hide();
      const r = el.getBoundingClientRect();
      const dx = plan.x - (r.left + r.width / 2);
      const dy = plan.y - (r.top + r.height / 2);
      anim = el.animate(
        [
          { transform: 'translate(-50%, 0) scale(1)', opacity: 1 },
          { transform: `translate(calc(-50% + ${dx}px), ${dy}px) scale(${AMOUNT_FLY.shrink})`, opacity: 0.4 },
        ],
        { duration: AMOUNT_FLY.flyMs, easing: 'cubic-bezier(.5, 0, .7, 1)', fill: 'forwards' },
      );
      anim.onfinish = () => {
        if (done) return;
        hide();
        if (plan.el) landOn(plan.el);
      };
    }, AMOUNT_FLY.inMs + AMOUNT_FLY.stayMs);
    // 點畫面任一處就跳過（不攔那一下，底下照常按得到）
    const skip = () => {
      clearTimeout(t);
      anim?.cancel();
      hide();
    };
    document.addEventListener('pointerdown', skip, { capture: true, passive: true });
    return () => {
      clearTimeout(t);
      anim?.cancel();
      document.removeEventListener('pointerdown', skip, { capture: true });
    };
  }, []);

  return (
    <div
      ref={ref}
      class={`amount-flash${fly ? ' fly' : ''}`}
      role="status"
      style={
        fly
          ? { '--flash-in': `${AMOUNT_FLY.inMs}ms` }
          : { '--flash-in': `${AMOUNT_FLASH.inMs}ms`, '--flash-out': `${AMOUNT_FLASH.outMs}ms`, '--flash-hold': `${AMOUNT_FLASH.inMs + AMOUNT_FLASH.stayMs}ms` }
      }
    >
      {flash.verb}{flash.amt && <b class={flash.cls}>{flash.amt}</b>}
    </div>
  );
}
