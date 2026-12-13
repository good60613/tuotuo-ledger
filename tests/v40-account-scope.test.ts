// 4.0 主／子帳戶規則：主＝全部；子＝一般帳戶＋同類
import { describe, it, expect } from 'vitest';
import { scopeAllows, scopeAccountIds } from '../src/accountScope';
import type { Account } from '../src/data/types';

const acc = (id: string, kind: Account['kind']): Account => ({ id, name: id, kind, initialBalance: 0, order: 0 });
const d = { accounts: [acc('b1', 'bank'), acc('b2', 'bank'), acc('e1', 'easycard'), acc('w1', 'ewallet'), acc('w2', 'ewallet'), acc('i1', 'invest'), acc('s1', 'saving'), acc('o1', 'other')] };

describe('主／子帳戶規則', () => {
  it('主：不限制', () => {
    expect(scopeAccountIds(d, 'main')).toBeUndefined();
    expect(scopeAccountIds(d, undefined)).toBeUndefined();
    expect(scopeAllows(d, 'main', 'i1')).toBe(true);
  });
  it('子：一般＋同類', () => {
    expect(scopeAccountIds(d, 'easycard')).toEqual(['b1', 'b2', 'e1']);
    expect(scopeAccountIds(d, 'ewallet')).toEqual(['b1', 'b2', 'w1', 'w2']);
    expect(scopeAccountIds(d, 'saving')).toEqual(['b1', 'b2', 's1']);
    expect(scopeAllows(d, 'ewallet', 'e1')).toBe(false);
    expect(scopeAllows(d, 'ewallet', 'nope')).toBe(false);
  });
});
