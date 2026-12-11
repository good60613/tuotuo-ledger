import { describe, it, expect } from 'vitest';
import { ringPositions } from '../src/gestures/ring';
import { accIntroMs } from '../src/features';

describe('3.6.5 環形選單位置', () => {
  it('左邊的卡：球往右長；右邊的卡：球往左長', () => {
    const left = ringPositions({ kind: 'side', rect: { left: 14, right: 186, top: 200, bottom: 268 } }, 3, 384, 780);
    expect(left.every((p) => p.x > 150)).toBe(true);
    const right = ringPositions({ kind: 'side', rect: { left: 198, right: 370, top: 200, bottom: 268 } }, 3, 384, 780);
    expect(right.every((p) => p.x < 234)).toBe(true);
    expect(left[0].y).toBeLessThan(left[1].y); // 上：收入、中：支出、下：轉帳
    expect(left[1].y).toBeLessThan(left[2].y);
  });
  it('紀錄列：球在手指上方左右排開；太靠上就改到下方；不超出螢幕', () => {
    const up = ringPositions({ kind: 'point', x: 150, y: 500 }, 3, 384, 780);
    expect(up.every((p) => p.y < 500)).toBe(true);
    expect(up[0].x).toBeLessThan(up[1].x);
    expect(up[1].x).toBeLessThan(up[2].x);
    const down = ringPositions({ kind: 'point', x: 370, y: 60 }, 2, 384, 780);
    expect(down.every((p) => p.y > 60 && p.x <= 384 - 27 - 8)).toBe(true);
  });
});

describe('3.6.5 聚焦時間設定', () => {
  it('預設 1 秒，夾在 0.5～2 秒', () => {
    expect(accIntroMs(undefined)).toBe(1000);
    expect(accIntroMs({ accIntroMs: 1500 })).toBe(1500);
    expect(accIntroMs({ accIntroMs: 100 })).toBe(500);
    expect(accIntroMs({ accIntroMs: 9000 })).toBe(2000);
  });
});
