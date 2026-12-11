import { describe, it, expect } from 'vitest';
import { evaluate, pressKey, type CalcKey } from '../src/calcExpr';
import { parseTerms, canMark } from '../src/splitCalc';

const type = (keys: CalcKey[]) => keys.reduce((e, k) => pressKey(e, k), '');

describe('3.6.3 計算機百分比與等號', () => {
  it('加減後面的 % 以前面結果為基準', () => {
    expect(evaluate('1000−10%')).toBe(900);
    expect(evaluate('1000+10%')).toBe(1100);
    expect(evaluate('200+300−10%')).toBe(450);
  });
  it('單獨或乘除裡的 % 是除以 100', () => {
    expect(evaluate('50%')).toBe(0.5);
    expect(evaluate('200×10%')).toBe(20);
    expect(evaluate('200÷10%')).toBe(2000);
    expect(evaluate('10%×200')).toBe(20);
  });
  it('按鍵規則', () => {
    expect(type(['1', '0', '0', '0', '−', '1', '0', '%'])).toBe('1000−10%');
    expect(type(['%'])).toBe('');
    expect(type(['5', '+', '%'])).toBe('5+');
    expect(type(['5', '%', '%'])).toBe('5%');
    expect(type(['5', '%', '3'])).toBe('5%');
    expect(type(['5', '.', '%'])).toBe('5%');
    expect(type(['1', '0', '0', '0', '−', '1', '0', '%', '='])).toBe('900');
    expect(type(['1', '2', '+', '3', '='])).toBe('15');
    expect(type(['1', '2', '='])).toBe('12');
    expect(type(['5', '−', '9', '='])).toBe('5−9');
    expect(type(['5', '÷', '0', '='])).toBe('5÷0');
  });
  it('接 % 的數字不能掛標記', () => {
    const t = parseTerms('1000−10%');
    expect(canMark(t[0])).toBe(true);
    expect(canMark(t[1])).toBe(false);
  });
});

import { flyTargetOf } from '../src/amountFly';
import type { AppData, Transaction } from '../src/data/types';

describe('3.6.3 記完飛去哪', () => {
  const d = { accounts: [{ id: 'b', kind: 'bank' }, { id: 'w', kind: 'ewallet' }] } as unknown as AppData;
  const tx = (p: Partial<Transaction>) => ({ type: 'expense', accountId: 'b', reimbursable: false, ...p }) as Transaction;
  it('有標記飛待辦', () => {
    expect(flyTargetOf(d, [tx({ budget: true })])).toEqual({ kind: 'todo' });
    expect(flyTargetOf(d, [tx({}), tx({ reimbursable: true })])).toEqual({ kind: 'todo' });
    expect(flyTargetOf(d, [tx({ type: 'owed', accountId: '' })])).toEqual({ kind: 'todo' });
  });
  it('轉帳飛轉入帳戶、一般飛該帳戶', () => {
    expect(flyTargetOf(d, [tx({ type: 'transfer', toAccountId: 'w' })])).toEqual({ kind: 'account', id: 'w', ball: 'ewallet' });
    expect(flyTargetOf(d, [tx({})])).toEqual({ kind: 'account', id: 'b', ball: null });
  });
});
