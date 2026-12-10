// vite 的 ?raw 匯入：回傳檔案文字內容。
declare module '*?raw' {
  const content: string;
  export default content;
}
