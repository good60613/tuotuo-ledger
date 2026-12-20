// 小帳戶子畫面用的「輸入金額」視窗：上方放各畫面自己的欄位，下方是計算機（同記帳頁）。
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Sheet } from './Sheet';
import { Calculator } from './Calculator';
import { pressKey, evaluate, hasOperator, displayExpr, numberToExpr, type CalcKey } from '../calcExpr';
import { roundAmount } from '../data/calc';
import { showToast } from '../store';
import { money } from '../format';

interface Props {
  title: string;
  children?: ComponentChildren;
  /** 起始金額（例如校正時帶入目前餘額） */
  initial?: number;
  /** 允許金額為 0（校正、更新市值） */
  allowZero?: boolean;
  /** 4.2.2 允許負數（校正：信用卡、悠遊卡自動加值等可能是負的）。計算機多一顆「＋／−」鍵 */
  allowNegative?: boolean;
  /** 其他欄位是否填好了 */
  ready?: boolean;
  /** 金額下方的補充說明，例如「差額 +30」 */
  hint?: (amount: number) => string;
  /** 2.5：金額旁的快捷鈕（例如「全部」帶入來源目前金額） */
  quick?: { label: string; amount: number };
  /** 回傳 false 表示不關閉（例如檢查沒過） */
  onSubmit: (amount: number) => boolean | void;
  onClose: () => void;
}

export function AmountForm({ title, children, initial, allowZero, allowNegative, ready = true, hint, quick, onSubmit, onClose }: Props) {
  // 算式只存正數的部分，正負號另外記（neg），送出時才乘上去；起始金額是負的也能正確帶入
  const [expr, setExpr] = useState(initial !== undefined ? numberToExpr(Math.abs(initial)) : '');
  const [neg, setNeg] = useState(!!allowNegative && initial !== undefined && initial < 0);
  const value = evaluate(expr);
  const sign = allowNegative && neg ? -1 : 1;
  const amount = value === null ? 0 : sign * roundAmount(value);
  const pending = hasOperator(expr);
  const valid = ready && expr !== '' && value !== null && (allowNegative ? true : allowZero ? amount >= 0 : amount > 0);

  const ok = () => {
    if (pending) {
      const v = evaluate(expr);
      if (v === null) showToast('無法計算（不能除以 0）');
      else if (v < 0 && allowNegative) { setExpr(numberToExpr(-v)); setNeg((n) => !n); } // 算出負數：轉成正負號
      else setExpr(numberToExpr(v));
      return;
    }
    if (!valid) return;
    if (onSubmit(amount) !== false) onClose();
  };

  return (
    <Sheet title={title} onClose={onClose}>
      {children}
      <div class="amount-line">
        <span class="muted">TWD</span>
        <b class={sign < 0 ? 'expense' : undefined}>{sign < 0 ? '−' : ''}{expr === '' ? '0' : displayExpr(expr)}</b>
        {quick && (
          <button class="pill-btn small amount-quick" onClick={() => setExpr(numberToExpr(Math.max(0, quick.amount)))}>
            {quick.label}
          </button>
        )}
      </div>
      {hint && valid && <div class="muted small amount-hint">{hint(amount)}</div>}
      <Calculator
        onKey={(k: CalcKey) => setExpr((e) => pressKey(e, k))}
        onOk={ok}
        okLabel={pending ? '＝' : 'OK'}
        okDisabled={pending ? expr === '' : !valid}
        onNeg={allowNegative ? () => setNeg((n) => !n) : undefined}
        neg={sign < 0}
      />
    </Sheet>
  );
}

/** 校正：輸入實際餘額，差額自動產生一筆「校正」紀錄（不算收支） */
export function diffText(diff: number): string {
  if (diff === 0) return '和帳上一致，不會產生校正紀錄';
  return `差額 ${diff > 0 ? '+' : '-'}${money(Math.abs(diff))}，會產生一筆「校正」紀錄（不算收支）`;
}
