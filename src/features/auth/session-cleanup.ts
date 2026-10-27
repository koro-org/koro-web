'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { cartStore } from '@/features/purchases/cart/store';

/**
 * Oturum bittiğinde (çıkış: `LogoutButton`; Go'nun bütün oturumları kapattığı şirket kaydı: `CompanyCreateForm`,
 * WEB-036) tarayıcıda kişisel durum kalmasın: TanStack önbelleği ve sekme deposundaki şirket sepetleri (WEB-028) silinir.
 */
export function useClearSessionState(): () => void {
  const queryClient = useQueryClient();
  return useCallback(() => {
    queryClient.clear();
    cartStore.clearAll();
  }, [queryClient]);
}
