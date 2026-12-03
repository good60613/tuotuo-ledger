// 3.6 底部導覽列「首頁」鈕的彩蛋：點了會抖、連點愈抖；每累計幾下，圖示變成拖拖硬幣幾秒。
// 只管圖示的樣子，換頁照舊由導覽列處理。
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './Icon';
import { EGG } from '../config';
import { COINS, coinSrc, type CoinId } from '../coins';
import { tapCounter, shakeLevel, pickOther } from '../eggs';

function shake(el: Element, level: number) {
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const { deg, scale, ms, reducedScale } = EGG.shake;
  const a = deg[level], s = scale[level];
  const frames = reduced
    ? [{ transform: 'scale(1)' }, { transform: `scale(${reducedScale})` }, { transform: 'scale(1)' }]
    : [0, -1, 1, -0.6, 0.6, 0].map((k) => ({ transform: k === 0 ? 'none' : `rotate(${k * a}deg) scale(${s})` }));
  el.animate?.(frames, { duration: ms, easing: 'ease-in-out' });
}

/** tick：「首頁」鈕被點了幾次（導覽列每點一下加一） */
export function HomeNavIcon({ name, tick }: { name: string; tick: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const combo = useRef(tapCounter());
  const lastCoin = useRef<CoinId | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const [coin, setCoin] = useState<CoinId | null>(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (tick === 0) return;
    if (ref.current) shake(ref.current, shakeLevel(combo.current.tap()));
    if (tick % EGG.coinEvery !== 0) return;
    const next = pickOther(COINS.map((c) => c.id), lastCoin.current);
    lastCoin.current = next;
    setCoin(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCoin(null), EGG.coinMs);
  }, [tick]);
  return (
    <span class="nav-icon" ref={ref}>
      {coin ? <img class="nav-coin" src={coinSrc(coin)} alt="" /> : <Icon name={name} size={22} />}
    </span>
  );
}
