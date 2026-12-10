// 測試用：astro:content 是 Astro 建置時才有的虛擬模組，測試裡由 vi.mock 取代。
export const defineCollection = <T>(c: T) => c;
