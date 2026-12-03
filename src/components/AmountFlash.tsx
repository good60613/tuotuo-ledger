// 3.6 記完浮現「這一筆的金額」：記帳頁長按連續記帳的小提示、首頁金額卡共用。不擋點按、自己淡掉。
import { useEffect, useRef, useState } from 'preact/hooks';
import { AMOUNT_FLASH } from '../config';

export interface Flash {
  id: number;
  verb: string;
  amt: string;
  /** 顏色：expense 紅、income 綠、transfer 中性（沿用紀錄清單的規則） */
  cls: string;
}

export const FLASH_TOTAL_MS = AMOUNT_FLASH.inMs + AMOUNT_FLASH.stayMs + AMOUNT_FLASH.outMs;

let seq = 0;
export const makeFlash = (f: Omit<Flash, 'id'>): Flash => ({ id: ++seq, verb: f.verb, amt: f.amt, cls: f.cls });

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

/** 呼叫端要用 key={flash.id}，換一筆時動畫才會重新跑 */
export function AmountFlash({ flash }: { flash: Flash }) {
  return (
    <div
      class="amount-flash"
      role="status"
      style={{ '--flash-in': `${AMOUNT_FLASH.inMs}ms`, '--flash-out': `${AMOUNT_FLASH.outMs}ms`, '--flash-hold': `${AMOUNT_FLASH.inMs + AMOUNT_FLASH.stayMs}ms` }}
    >
      {flash.verb}{flash.amt && <b class={flash.cls}>{flash.amt}</b>}
    </div>
  );
}
