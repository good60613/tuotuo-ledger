import { useEffect, useRef, useState } from 'preact/hooks';
import type { CalcKey } from '../calcExpr';
import { CALC, LONG_OK } from '../config';
import { Icon } from './Icon';
import { UI_ICONS } from '../icons';

interface Props {
  onKey: (k: CalcKey) => void;
  onOk: () => void;
  /** 算式裡有運算子時，OK 先變成「＝」 */
  okLabel: string;
  okDisabled: boolean;
  /** 3.6 長按 OK：給了才有長按（編輯舊紀錄時不給） */
  onOkHold?: () => void;
  /** 4.2.2 負號鍵（＋／−切換）：給了才出現在左上角空格（校正用；記帳不給） */
  onNeg?: () => void;
  /** 目前是負的（負號鍵亮起） */
  neg?: boolean;
}

/**
 * OK 鍵。短按照舊；按住時邊框慢慢填滿，按滿就呼叫 onHold，提早放開當作沒按。
 * 不能按的時候不用 disabled 屬性（那樣收不到長按、給不了「為什麼不能記」的提示），改用樣式＋略過點擊。
 */
function OkKey({ label, off, onOk, onHold }: { label: string; off: boolean; onOk: () => void; onHold?: () => void }) {
  const [charging, setCharging] = useState(false);
  const press = useRef<{ x: number; y: number; at: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  /** 這次手勢已經用掉了（長按記了、或取消了）：後面跟著的 click 不算數 */
  const swallow = useRef(false);
  const hold = useRef(onHold);
  hold.current = onHold;
  const end = () => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
    setCharging(false);
  };
  useEffect(() => () => clearTimeout(press.current?.timer), []);
  const cancel = () => {
    if (!press.current) return;
    swallow.current = true;
    end();
  };
  return (
    <button
      class={`calc-key ok${off ? ' off' : ''}${charging ? ' charging' : ''}`}
      aria-disabled={off}
      style={{ '--charge-delay': `${LONG_OK.chargeDelayMs}ms`, '--charge-ms': `${LONG_OK.holdMs - LONG_OK.chargeDelayMs}ms` }}
      onPointerDown={(e) => {
        swallow.current = false;
        if (!hold.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
        end();
        press.current = {
          x: e.clientX,
          y: e.clientY,
          at: performance.now(),
          timer: setTimeout(() => {
            swallow.current = true;
            end();
            hold.current?.();
          }, LONG_OK.holdMs),
        };
        setCharging(true);
      }}
      onPointerMove={(e) => {
        const p = press.current;
        if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > LONG_OK.movePx) cancel();
      }}
      onPointerUp={() => {
        const p = press.current;
        if (!p) return;
        if (performance.now() - p.at > LONG_OK.tapMaxMs) swallow.current = true;
        end();
      }}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        if (swallow.current) {
          swallow.current = false;
          return;
        }
        if (!off) onOk();
      }}
    >
      {label}
      {charging && (
        <svg class="ok-ring" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <rect x="4" y="4" width="92" height="92" rx="10" pathLength={100} />
        </svg>
      )}
    </button>
  );
}

// 3.6.3 五欄五列：左三欄數字、第四欄運算（÷ × − + ＝）、第五欄 AC／退格／OK（OK 佔第 3～5 列）。
// null＝保留格：空白、按了沒反應，位置留著
const TOP: (CalcKey | null)[] = [null, null, '%', '÷', 'AC', '7', '8', '9', '×', '⌫', '4', '5', '6', '−'];
const BOTTOM: CalcKey[] = ['1', '2', '3', '+', '00', '0', '.', '='];

function Key({ k, onKey }: { k: CalcKey | null; onKey: (k: CalcKey) => void }) {
  if (k === null) return <div class="calc-key blank" aria-hidden="true" />;
  return (
    <button
      class={`calc-key${'÷×−+=%'.includes(k) ? ' op' : k === 'AC' || k === '⌫' ? ' fn' : ''}`}
      onClick={() => onKey(k)}
      aria-label={k === '⌫' ? '退格' : undefined}
    >
      {k === '⌫' ? <Icon name={UI_ICONS['退格']} size={22} /> : k}
    </button>
  );
}

export function Calculator({ onKey, onOk, okLabel, okDisabled, onOkHold, onNeg, neg }: Props) {
  return (
    <div
      class="calc"
      data-no-swipe
      style={{ '--calc-row': `${CALC.rowHeightPx}px`, '--calc-row-short': `${CALC.shortRowHeightPx}px`, '--calc-gap': `${CALC.gapPx}px` }}
    >
      {TOP.map((k, i) =>
        i === 0 && onNeg ? (
          <button key={i} class={`calc-key op neg-key${neg ? ' on' : ''}`} onClick={onNeg} aria-label="正負號" aria-pressed={!!neg}>
            ＋／−
          </button>
        ) : (
          <Key key={i} k={k} onKey={onKey} />
        ),
      )}
      <OkKey label={okLabel} off={okDisabled} onOk={onOk} onHold={onOkHold} />
      {BOTTOM.map((k) => <Key key={k} k={k} onKey={onKey} />)}
    </div>
  );
}
