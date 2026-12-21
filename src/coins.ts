// 2.5 拖拖硬幣：六種表情＋原版（粉底哭哭）。首頁小語旁的圖示、桌面小工具、手機桌面 App 圖示都從這裡選。
// 0.4.5 起這些是新畫風（小荳重繪）：原圖在 素材/記一下拖拖/2026-12-21/；src/assets/coins/ 是裁切縮小版，Android 那邊另有 coin_*.png、ic_fg_*.png。
import original from './assets/coins/default.png';
import cry from './assets/coins/cry.png';
import happy from './assets/coins/happy.png';
import shock from './assets/coins/shock.png';
import cool from './assets/coins/cool.png';
import love from './assets/coins/love.png';
import note from './assets/coins/note.png';

/** 六種表情（小語會依情境挑一種） */
export type Mood = 'cry' | 'happy' | 'shock' | 'cool' | 'love' | 'note';
/** 可以固定選的圖：六種表情＋原版 */
export type CoinId = Mood | 'original';
/** 首頁圖示、小工具的設定：auto＝跟著心情換 */
export type CoinPick = 'auto' | CoinId;

export const COINS: { id: CoinId; label: string; src: string }[] = [
  { id: 'original', label: '原版', src: original },
  { id: 'cry', label: '哭哭', src: cry },
  { id: 'happy', label: '開心', src: happy },
  { id: 'shock', label: '嚇到', src: shock },
  { id: 'cool', label: '比讚', src: cool },
  { id: 'love', label: '愛心', src: love },
  { id: 'note', label: '記帳', src: note },
];

export const coinSrc = (id: CoinId) => (COINS.find((c) => c.id === id) ?? COINS[0]).src;
export const coinLabel = (id: CoinId) => (COINS.find((c) => c.id === id) ?? COINS[0]).label;

/** 依設定決定要顯示哪一張：auto（預設）＝跟著心情 */
export const resolveCoin = (pick: CoinPick | undefined, mood: Mood): CoinId => (!pick || pick === 'auto' ? mood : pick);

// 0.4.4 新版拖拖的四張臉（小荳修訂）：預設（點點眼一橫嘴）、成功、招手、提醒。
// 預設臉用在「原版」和一般說明；成功／招手／提醒只在對應時刻換臉，其他時候一律預設。
import success from './assets/coins/success.png';
import wave from './assets/coins/wave.png';
import alert from './assets/coins/alert.png';
export const FACE = { default: original, success, wave, alert } as const;
export type Face = keyof typeof FACE;

// 3.1 新增六張（購物、吃飯、交通、投資、撲滿、帳單），先用在統計頁日曆的打卡區。原圖：素材/拖拖硬幣/原圖/3.1新增六張.jpg
import shop31 from './assets/coins31/shop.png';
import eat31 from './assets/coins31/eat.png';
import transit31 from './assets/coins31/transit.png';
import rich31 from './assets/coins31/rich.png';
import piggy31 from './assets/coins31/piggy.png';
import bill31 from './assets/coins31/bill.png';
import type { StreakCoin } from './data/streak';

export const STREAK_COIN_SRC: Record<StreakCoin, string> = {
  shop: shop31, eat: eat31, transit: transit31, rich: rich31, piggy: piggy31, bill: bill31,
};
