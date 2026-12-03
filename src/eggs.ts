// 3.6 彩蛋的規則（連點計數、抖動幾級、抽拖拖圖示）。文字與秒數在 config.ts 的 EGG。不存任何資料。
import { EGG } from './config';

/** 連點計數：停手超過 resetMs 就從頭算 */
export function tapCounter(resetMs: number = EGG.resetMs) {
  let n = 0;
  let at = -Infinity;
  return {
    tap(now: number = Date.now()): number {
      n = now - at > resetMs ? 1 : n + 1;
      at = now;
      return n;
    },
    reset() {
      n = 0;
      at = -Infinity;
    },
  };
}

/** 首頁小語連點到第 n 下要顯示的彩蛋文字；null＝照常換一句 */
export const quoteEgg = (n: number): string | null => EGG.quoteTexts[n] ?? null;

/** 連點第 n 下抖幾級（0＝最小） */
export function shakeLevel(n: number): number {
  let level = 0;
  EGG.shake.from.forEach((from, i) => {
    if (n >= from) level = i;
  });
  return level;
}

/** 隨機挑一個，不跟上一個一樣 */
export function pickOther<T>(list: readonly T[], prev: T | null, rand: () => number = Math.random): T {
  const pool = list.filter((x) => x !== prev);
  const from = pool.length ? pool : list;
  return from[Math.min(from.length - 1, Math.floor(rand() * from.length))];
}
