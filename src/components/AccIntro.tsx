// 3.6.3 進記帳頁時，畫面中央浮出目前帳戶（圖示＋名稱）再淡掉，提醒記帳前看一下帳戶對不對。
// 取代 3.6.2 的帳戶按鈕閃爍。播放中整層蓋住畫面：點任何地方只會收掉它，不會順便按到底下的鍵。
import { useEffect, useRef, useState } from 'preact/hooks';
import { ACC_INTRO } from '../config';
import type { Account } from '../data/types';
import { AccountIcon } from './AccountIcon';

export function AccIntro({ account, transfer }: { account: Account; transfer: boolean }) {
  const [phase, setPhase] = useState<'show' | 'closing' | 'gone'>('show');
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => {
    timer.current = setTimeout(() => setPhase('gone'), ACC_INTRO.inMs + ACC_INTRO.stayMs + ACC_INTRO.outMs);
    return () => clearTimeout(timer.current);
  }, []);
  if (phase === 'gone') return null;

  // 按下去先淡掉；整層留到這一下的 click 也被吃掉才拿掉（萬一 click 沒來，稍後自己拿掉）
  const swallow = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <div
      class={`acc-intro${phase === 'closing' ? ' closing' : ''}`}
      data-no-swipe
      aria-hidden="true"
      onPointerDown={(e) => {
        swallow(e);
        setPhase('closing');
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setPhase('gone'), 600);
      }}
      onPointerMove={swallow}
      onClick={(e) => {
        swallow(e);
        clearTimeout(timer.current);
        setPhase('gone');
      }}
      onContextMenu={swallow}
    >
      <div
        class={`acc-intro-card${transfer ? ' transfer' : ''}`}
        style={{ '--intro-in': `${ACC_INTRO.inMs}ms`, '--intro-out': `${ACC_INTRO.outMs}ms`, '--intro-hold': `${ACC_INTRO.inMs + ACC_INTRO.stayMs}ms` }}
      >
        {transfer && <span class="muted">從</span>}
        <AccountIcon account={account} />
        <span>{account.name}</span>
      </div>
    </div>
  );
}
