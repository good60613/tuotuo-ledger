// 3.5 網頁版（給 iPhone 朋友「加入主畫面」用）：註冊離線快取（public/sw.js），沒網路也打得開。
// APK 版不需要（檔案本來就在手機裡），開發模式也不註冊（免得快取住舊程式）。
import { Capacitor } from '@capacitor/core';

export function registerWebApp() {
  if (Capacitor.isNativePlatform() || import.meta.env.DEV) return;
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('離線快取註冊失敗', e));
  });
  watchNewVersion();
}

/** 這一頁正在跑的程式檔名（每次打包檔名都會變） */
const scriptOf = (doc: Document) => doc.querySelector('script[type="module"][src]')?.getAttribute('src') ?? null;

/**
 * 3.5.1 有新版提示：iPhone「加入主畫面」的網頁常常好幾天不重新載入，會一直用舊版。
 * 回到前景時問一下網站現在的首頁，程式檔名跟這頁不同＝有新版，顯示「有新版，點我重新整理」。
 */
function watchNewVersion() {
  const mine = scriptOf(document);
  if (!mine) return;
  let shown = false;
  const check = async () => {
    if (shown || !navigator.onLine) return;
    try {
      const html = await (await fetch('./', { cache: 'no-store' })).text();
      const latest = scriptOf(new DOMParser().parseFromString(html, 'text/html'));
      if (latest && latest !== mine) {
        shown = true;
        const bar = document.createElement('button');
        bar.className = 'web-update-bar';
        bar.textContent = '有新版，點我重新整理';
        bar.onclick = () => location.reload();
        document.body.appendChild(bar);
      }
    } catch {
      /* 沒網路或網站沒回應：下次再看 */
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void check();
  });
  setTimeout(() => void check(), 15_000);
}

/** 是不是從 iPhone／Android 主畫面打開的（不是在瀏覽器分頁裡） */
export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
}
