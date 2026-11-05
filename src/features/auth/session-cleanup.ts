'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { cartStore } from '@/features/purchases/cart/store';
import { forgetWebPush } from '@/features/web-push/client';

/**
 * Oturum bittiğinde (çıkış: `LogoutButton`; Go'nun bütün oturumları kapattığı şirket kaydı: `CompanyCreateForm`,
 * WEB-036) tarayıcıda kişisel durum kalmasın: TanStack önbelleği ve sekme deposundaki şirket sepetleri (WEB-028) silinir,
 * bu tarayıcının web push aboneliği kapatılır (WEB-058; çıkışta Go'daki kayıt `LogoutButton`'da oturum kapanmadan
 * önce silinir, burada yalnız tarayıcı tarafı).
 */
export function useClearSessionState(): () => void {
  const queryClient = useQueryClient();
  return useCallback(() => {
    queryClient.clear();
    cartStore.clearAll();
    void forgetWebPush().catch(() => {});
  }, [queryClient]);
}
