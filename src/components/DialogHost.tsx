import { useEffect, useRef, useState } from 'preact/hooks';
import { useAppState, closeDialog, type State } from '../store';
import { useGhostOut } from '../motion';

type DialogState = NonNullable<State['dialog']>;

export function DialogHost() {
  const d = useAppState().dialog;
  if (!d) return null;
  return <DialogView d={d} />;
}

/** 對話框本體。關閉（卸載）時做離場殘影，真正的狀態照常立刻關掉 */
function DialogView({ d }: { d: DialogState }) {
  const ref = useRef<HTMLDivElement>(null);
  useGhostOut(ref, 'dialog');
  // 3.5.1 要先打字確認：打對了紅色按鈕才能按
  const [typed, setTyped] = useState('');
  useEffect(() => setTyped(''), [d]);
  const locked = !!d.confirmText && typed.trim() !== d.confirmText;
  return (
    <div class="dialog-backdrop" data-no-swipe ref={ref} onClick={(e) => e.target === e.currentTarget && closeDialog(null)}>
      <div class="dialog" role="alertdialog">
        <div class="dialog-title">{d.title}</div>
        {d.body && <div class="dialog-body">{d.body}</div>}
        {d.confirmText && (
          <input
            class="dialog-confirm-input"
            value={typed}
            placeholder={`請輸入「${d.confirmText}」`}
            onInput={(e) => setTyped(e.currentTarget.value)}
          />
        )}
        <div class={`dialog-btns${d.buttons.length > 2 ? ' vertical' : ''}`}>
          {d.buttons.map((b) => (
            <button
              key={b.value}
              class={`btn ${b.style ?? 'primary'}`}
              disabled={locked && b.style === 'danger'}
              onClick={() => closeDialog(b.value)}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
