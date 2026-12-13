// 4.0 共用頁面版型（規格書分層版）：上方吸頂資訊列 → 中間內容 → 右下記一筆 → 底部工具列
// 首頁、統計、待辦、明細都套這個殼。殼本身不加任何標籤或樣式：輸出的畫面跟各頁原本手寫的一模一樣，
// 之後要改「每頁共同的排法」改這裡就好。
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { LottieIcon } from './LottieIcon';

interface Props {
  /** 最外層的 class（例如 "page-pad detail has-bar"、"home"） */
  class: string;
  /** 上方：吸頂資訊列（CollapseHead）或頁首資訊區 */
  head?: ComponentChildren;
  /** 中間內容 */
  children?: ComponentChildren;
  /** 右下記一筆（用 <Fab>） */
  fab?: ComponentChildren;
  /** 底部工具列（用 <BottomBar>） */
  bar?: ComponentChildren;
  /** 疊在最後的東西（彈出視窗等），不屬於版面 */
  after?: ComponentChildren;
}

export function PageLayout(p: Props) {
  return (
    <div class={p.class}>
      {p.head}
      {p.children}
      {p.fab}
      {p.bar}
      {p.after}
    </div>
  );
}

/** 右下「記一筆」浮動按鈕（明細、小帳戶子畫面共用） */
export function Fab({ onClick, label = '記一筆', class: cls }: { onClick: () => void; label?: string; class?: string }) {
  // 4.2 按下去就播 Lottie（＋轉一圈、小點噴出），不等放開，記帳頁照常馬上打開
  const [play, setPlay] = useState(0);
  return (
    <button class={cls ? `fab ${cls}` : 'fab'} onPointerDown={() => setPlay((n) => n + 1)} onClick={onClick} aria-label={label}>
      <LottieIcon name="fab-add" icon="plus" size={28} play={play} />
    </button>
  );
}
