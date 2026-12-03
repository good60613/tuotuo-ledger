// 3.6 圓餅圖：每個分類各一塊，太小的撐到看得見，整圈長度不變
import { describe, it, expect } from 'vitest';
import { donutArcs } from '../src/components/Charts';

const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);

describe('donutArcs', () => {
  it('沒有小塊時就是照比例', () => {
    expect(donutArcs([50, 30, 20], 100)).toEqual([50, 30, 20]);
  });
  it('不到 1% 的塊撐到最小寬度，總長仍是一整圈', () => {
    const r = donutArcs([9980, 10, 10], 100, 0.012);
    expect(r[1]).toBeCloseTo(1.2);
    expect(r[2]).toBeCloseTo(1.2);
    expect(sum(r)).toBeCloseTo(100);
  });
  it('超多小塊時，撐寬的總和不超過上限', () => {
    const r = donutArcs([100000, ...Array(100).fill(1)], 100, 0.012, 0.5);
    expect(sum(r.slice(1))).toBeLessThanOrEqual(50);
    expect(r[0]).toBeGreaterThanOrEqual(50);
    expect(sum(r)).toBeCloseTo(100);
  });
  it('空的或 0 元', () => {
    expect(donutArcs([], 100)).toEqual([]);
    expect(donutArcs([0, 0], 100)).toEqual([0, 0]);
  });
});
