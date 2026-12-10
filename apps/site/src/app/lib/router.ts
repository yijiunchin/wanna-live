// 極小的 hash router：#/today、#/invite/ABC123
import { useEffect, useState } from 'react';

export function currentPath(): string {
  const h = typeof location !== 'undefined' ? location.hash.replace(/^#/, '') : '';
  return h.startsWith('/') ? h : '/today';
}

export function useHashPath(): string {
  const [path, setPath] = useState(currentPath);
  useEffect(() => {
    const on = () => setPath(currentPath());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return path;
}

export function navigate(to: string) {
  if (location.hash !== `#${to}`) location.hash = to;
}

export const href = (to: string) => `#${to}`;
