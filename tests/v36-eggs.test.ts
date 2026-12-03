// 3.6 彩蛋規則
import { describe, it, expect } from 'vitest';
import { tapCounter, quoteEgg, shakeLevel, pickOther } from '../src/eggs';

describe('連點彩蛋', () => {
  it('停手超過 3 秒歸零', () => {
    const c = tapCounter();
    expect([c.tap(0), c.tap(100), c.tap(3100)]).toEqual([1, 2, 3]);
    expect(c.tap(6101)).toBe(1);
    c.reset();
    expect(c.tap(6102)).toBe(1);
  });
  it('指定次數顯示指定文字，其他次數照常換句', () => {
    expect(quoteEgg(9)).toBeNull();
    expect(quoteEgg(10)).toBe('點那麼多下幹嘛？');
    expect(quoteEgg(40)).toBe('沒有🙄🙄真的……😶');
    expect(quoteEgg(91)).toBeNull();
    expect([95, 96, 97, 98, 99].map(quoteEgg)).toEqual(['95', '96', '97', '98', '99']);
    expect(quoteEgg(100)).toBe('歸零🤭');
    expect(quoteEgg(101)).toBeNull();
  });
  it('抖動三級、有上限', () => {
    expect([1, 3, 4, 6, 7, 500].map(shakeLevel)).toEqual([0, 0, 1, 1, 2, 2]);
  });
  it('拖拖圖示不連續抽到同一個', () => {
    for (const r of [0, 0.5, 0.999]) expect(pickOther(['a', 'b', 'c'], 'b', () => r)).not.toBe('b');
    expect(pickOther(['a'], 'a')).toBe('a');
  });
});
