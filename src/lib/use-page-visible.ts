'use client';

import { useEffect, useState } from 'react';

/**
 * Sekme görünür mü (`visibilitychange`). Yoklama (konuşmalar, yönetimin kuyruk kartı), okundu işareti ve canlı
 * bağlantı yalnız görünürken.
 */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === 'visible');
    update();
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return visible;
}
