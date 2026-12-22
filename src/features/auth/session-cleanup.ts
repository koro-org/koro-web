'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { clearAllCarts } from '@/features/purchases/cart/state';
import { forgetWebPush } from '@/features/web-push/client';

/**
 * Oturum bittiğinde (çıkış: `LogoutButton`; Go'nun bütün oturumları kapattığı şirket kaydı: `CompanyCreateForm`,
 * WEB-036) tarayıcıda kişisel durum kalmasın: TanStack önbelleği ve sekme deposundaki şirket sepetleri (WEB-028) silinir,
 * bu tarayıcının web push aboneliği kapatılır (WEB-058; çıkışta Go'daki kayıt oturum kapanmadan önce `closeSession`'da
 * silinir, burada yalnız tarayıcı tarafı). Çıkışta oturum kapatılamasa da çalışır (WEB-223).
 */
export function useClearSessionState(): () => void {
  const queryClient = useQueryClient();
  return useCallback(() => {
    queryClient.clear();
    clearAllCarts();
    void forgetWebPush().catch(() => {});
  }, [queryClient]);
}
