// vite 的 ?raw 匯入：回傳檔案文字內容。
declare module '*?raw' {
  const content: string;
  export default content;
}

// vitest（vite）提供的 import.meta.glob；api 套件不引入 vite/client 型別，只宣告用到的形狀。
interface ImportMeta {
  glob<T>(pattern: string, options: { query: '?raw'; import: 'default'; eager: true }): Record<string, T>;
}
