import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { readFileSync } from 'node:fs';

// 3.5.1 網頁版也顯示版本號：跟 APK 用同一個來源（android/app/build.gradle 的 versionName）
const appVersion = /versionName "([^"]+)"/.exec(readFileSync('android/app/build.gradle', 'utf8'))?.[1] ?? '';

// base 用相對路徑，之後 Capacitor 打包時（webDir = dist）不需要改。
export default defineConfig({
  base: './',
  plugins: [preact()],
  define: { __APP_VERSION__: JSON.stringify(appVersion) },
  server: { host: true, port: 5173 },
  test: { environment: 'node' },
});
