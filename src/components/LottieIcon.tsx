// 4.2 少數重點圖示的 Lottie 點擊動畫（記一筆、底部導覽的統計／待辦／明細）。
// - 動畫檔是拖拖自己做的（tools/gen-lottie.mjs 產生，放在 src/assets/lottie/），打包在 App 裡，不連網。
// - 播放器用 lottie-web 的輕量版（MIT 授權），跟動畫檔一樣「動態載入」：拆成獨立的小檔，
//   App 開啟後閒下來才預先載入，第一次點之前不會拖慢啟動。
// - 平常顯示的是一般的靜態圖示；點下去才疊一層 Lottie 播一次，播完拿掉、換回靜態圖示（最後一格跟靜態圖示一樣）。
// - 系統「減少動態效果」或簡約扁平主題：不用 Lottie，改成 CSS 輕輕縮放彈一下。
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './Icon';
import { prefersReducedMotion } from '../motion';
import { LOTTIE } from '../config';

export type LottieName = 'fab-add' | 'nav-stats' | 'nav-todo' | 'nav-detail';

const LOADERS: Record<LottieName, () => Promise<{ default: unknown }>> = {
  'fab-add': () => import('../assets/lottie/fab-add.json'),
  'nav-stats': () => import('../assets/lottie/nav-stats.json'),
  'nav-todo': () => import('../assets/lottie/nav-todo.json'),
  'nav-detail': () => import('../assets/lottie/nav-detail.json'),
};

type Player = typeof import('lottie-web/build/player/lottie_light').default;
let playerP: Promise<Player> | null = null;
const loadPlayer = () => (playerP ??= import('lottie-web/build/player/lottie_light').then((m) => m.default));
const dataCache = new Map<LottieName, Promise<unknown>>();
const loadData = (n: LottieName) => {
  let p = dataCache.get(n);
  if (!p) dataCache.set(n, (p = LOADERS[n]().then((m) => m.default)));
  return p;
};

/** App 開好、閒下來之後才預先載入（不影響啟動）；載入失敗就算了，點的時候再試 */
export function prefetchLottie() {
  if (typeof window === 'undefined') return;
  const go = () => {
    loadPlayer().catch(() => { playerP = null; });
    (Object.keys(LOADERS) as LottieName[]).forEach((n) => loadData(n).catch(() => dataCache.delete(n)));
  };
  setTimeout(() => {
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback;
    if (ric) ric(go);
    else go();
  }, LOTTIE.prefetchDelayMs);
}

/** 這個主題／系統設定能不能用 Lottie（不能＝改用 CSS 彈一下） */
function lottieAllowed(): boolean {
  if (prefersReducedMotion()) return false;
  return typeof document === 'undefined' || document.documentElement.dataset.style !== 'flat';
}

/** CSS 簡單版：輕輕縮放彈一下（減少動態效果時連這個也不做） */
function cssPop(el: HTMLElement | null) {
  if (!el || prefersReducedMotion() || typeof el.animate !== 'function') return;
  el.animate([{ transform: 'scale(1)' }, { transform: 'scale(.88)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: LOTTIE.popMs, easing: 'ease-out' });
}

/**
 * 圖示：平常是靜態圖示；play 數字每變一次就播一次動畫。
 * icon＝靜態圖示名稱（Lucide），name＝對應的 Lottie 動畫。
 */
export function LottieIcon({ name, icon, size, play }: { name: LottieName; icon: string; size: number; play: number }) {
  const box = useRef<HTMLSpanElement>(null);
  const layer = useRef<HTMLSpanElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!play) return;
    if (!lottieAllowed()) {
      cssPop(box.current);
      return;
    }
    let cancelled = false;
    let destroy: (() => void) | null = null;
    Promise.all([loadPlayer(), loadData(name)])
      .then(([lottie, data]) => {
        if (cancelled || !layer.current) return;
        layer.current.innerHTML = '';
        // 每次都用一份新的資料（lottie 會改動傳進去的物件）
        const a = lottie.loadAnimation({ container: layer.current, renderer: 'svg', loop: false, autoplay: true, animationData: JSON.parse(JSON.stringify(data)) });
        setPlaying(true);
        let over = false;
        const done = () => {
          if (over) return;
          over = true;
          a.destroy();
          destroy = null;
          if (!cancelled) setPlaying(false);
        };
        // 保險：萬一沒收到「播完」（例如畫面在背景時動畫暫停），時間到也換回靜態圖示
        const timer = setTimeout(done, LOTTIE.maxMs);
        destroy = () => { clearTimeout(timer); a.destroy(); };
        a.addEventListener('complete', () => { clearTimeout(timer); done(); });
      })
      .catch(() => cssPop(box.current)); // 載入失敗：退回 CSS 彈一下
    return () => {
      cancelled = true;
      destroy?.();
    };
  }, [play]);

  return (
    <span ref={box} class={`lottie-icon${playing ? ' playing' : ''}`} style={{ width: `${size}px`, height: `${size}px` }}>
      <span class="lottie-static"><Icon name={icon} size={size} /></span>
      <span ref={layer} class="lottie-layer" aria-hidden="true" />
    </span>
  );
}
