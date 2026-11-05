'use client';

import { useEffect } from 'react';

import { serviceWorkerAllowed } from '@/features/pwa/worker';
import { getMyWebPushConfig } from '@/lib/api/generated/endpoints/notify/notify';
import { okData } from '@/lib/api/http';
import { NO_STORE } from '@/lib/download';

import { syncWebPush } from '../client';

/** Sayfa yüklemesi başına bir kez, hesap başına (alanlar arası geçişte yeniden çalışmaz). */
let syncedFor: string | undefined;

/**
 * Oturumlu kabuğun (`SessionBar`) web push yenilemesi (WEB-058, Web notu 3): bu tarayıcıda bu hesapla açılmış bir
 * abonelik varsa onu Go'ya yeniden bildirir (yeni oturuma bağlar), yoksa hiçbir şey yapmaz. İzin istemez, görünür çıktısı
 * yok; hata sessiz (bir sonraki açılışta yeniden denenir).
 */
export function WebPushSync({ userId, serviceWorker }: { userId: string; serviceWorker: boolean }) {
  useEffect(() => {
    if (syncedFor === userId) return;
    syncedFor = userId;
    void syncWebPush({
      userId,
      serviceWorker: serviceWorkerAllowed(serviceWorker),
      loadConfig: async () => okData(await getMyWebPushConfig(NO_STORE)),
    }).catch(() => {});
  }, [userId, serviceWorker]);
  return null;
}
