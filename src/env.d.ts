// 3.5.1 打包時由 vite.config.ts 帶進來的版本號（android/app/build.gradle 的 versionName）
declare const __APP_VERSION__: string;

/** 4.2 Lottie 動畫檔（src/assets/lottie/*.json）：只當資料傳給播放器，不需要型別 */
declare module '*.json' {
  const data: unknown;
  export default data;
}
