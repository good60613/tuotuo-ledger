// 計算機的算式處理（純函式，方便測試）。算式用字串存，例如 "120+35×2"。
export type CalcKey =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'
  | '00' | '.' | '+' | '−' | '×' | '÷' | 'AC' | '⌫'
  /** 3.6.3：百分比（比照手機計算機）、等號（把算式換成結果） */
  | '%' | '=';

const OPS = ['+', '−', '×', '÷'];
const MAX_DIGITS = 9;

const lastNumber = (expr: string) => {
  const m = expr.match(/[\d.]*$/);
  return m ? m[0] : '';
};

export function pressKey(expr: string, key: CalcKey): string {
  if (key === 'AC') return '';
  if (key === '⌫') return expr.slice(0, -1);
  if (key === '=') {
    if (!hasOperator(expr)) return expr;
    const r = evaluate(expr);
    // 算不出來（除以 0）或結果是負數：算式留著，讓使用者自己改
    if (r === null || r < 0) return expr;
    return numberToExpr(r);
  }
  if (key === '%') {
    // 只能接在數字後面；末尾的小數點先拿掉；已經是 % 就不重複
    const e = expr.endsWith('.') ? expr.slice(0, -1) : expr;
    if (!/\d$/.test(e)) return expr;
    return e + '%';
  }
  // % 後面只能接運算子
  if (expr.endsWith('%') && !OPS.includes(key)) return expr;
  if (OPS.includes(key)) {
    if (expr === '') return expr;
    if (OPS.includes(expr.slice(-1))) return expr.slice(0, -1) + key;
    if (expr.endsWith('.')) return expr.slice(0, -1) + key;
    return expr + key;
  }
  const num = lastNumber(expr);
  if (key === '.') {
    if (num.includes('.')) return expr;
    return expr + (num === '' ? '0.' : '.');
  }
  const intPart = num.split('.')[0];
  const decPart = num.includes('.') ? num.split('.')[1] : null;
  if (decPart !== null) {
    // 小數最多兩位
    if (decPart.length + key.length > 2) return expr;
    return expr + key;
  }
  if (intPart.length + key.length > MAX_DIGITS) return expr;
  if (key === '00') {
    if (num === '' || num === '0') return expr === '' || OPS.includes(expr.slice(-1)) ? expr + '0' : expr;
    return expr + '00';
  }
  if (num === '0') return expr.slice(0, -1) + key; // 開頭的 0 換掉
  return expr + key;
}

export function hasOperator(expr: string): boolean {
  // 末尾的運算子也算（例如 "12+"）
  return OPS.some((o) => expr.includes(o)) || expr.includes('%');
}

/**
 * 算出結果；算不出來（例如除以 0）回傳 null。
 * 3.6.3 百分比比照手機計算機：
 * - 加減後面的 N%＝「前面算到的結果 × N%」：1000－10%＝900、1000＋10%＝1100
 * - 乘除裡、或單獨的 N%＝N ÷ 100：50%＝0.5、200×10%＝20
 */
export function evaluate(expr: string): number | null {
  if (expr === '') return 0;
  let e = expr;
  while (e && (OPS.includes(e.slice(-1)) || e.endsWith('.'))) e = e.slice(0, -1);
  if (e === '') return 0;
  const tokens = e.split(/([+−×÷])/).filter((t) => t !== '');
  type N = { v: number; pct: boolean };
  const num = (t: string): N => ({ v: parseFloat(t), pct: t.endsWith('%') });
  const plain = (n: N) => (n.pct ? n.v / 100 : n.v);
  // 先乘除。pct＝這一項是單獨的 N%（還沒被乘除用掉）
  const stack: (N | string)[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === '×' || t === '÷') {
      const a = plain(stack.pop() as N);
      const b = plain(num(tokens[++i]));
      if (t === '÷' && b === 0) return null;
      stack.push({ v: t === '×' ? a * b : a / b, pct: false });
    } else if (t === '+' || t === '−') stack.push(t);
    else stack.push(num(t));
  }
  let r = plain(stack[0] as N);
  for (let i = 1; i < stack.length; i += 2) {
    const op = stack[i];
    const n = stack[i + 1] as N;
    const v = n.pct ? (r * n.v) / 100 : n.v;
    r = op === '+' ? r + v : r - v;
  }
  if (!Number.isFinite(r)) return null;
  return Math.round(r * 100) / 100;
}

/** 顯示用：數字加千分位 */
export function displayExpr(expr: string): string {
  if (expr === '') return '0';
  return expr.replace(/\d+(\.\d*)?/g, (m) => {
    const [i, d] = m.split('.');
    const n = Number(i).toLocaleString('en-US');
    return d !== undefined ? `${n}.${d}` : n;
  });
}

export function numberToExpr(n: number): string {
  return n > 0 ? String(n) : '';
}
