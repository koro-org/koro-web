'use client';

import type { ComponentProps } from 'react';

import { ConversationView } from '@/features/conversations/components/conversation-view';
import { useRouter } from '@/i18n/navigation';

/**
 * Öğrencinin konuşma ekranı (WEB-111): ortak `ConversationView` + kapanınca sayfa başındaki durum rozeti ve gelen
 * kutusu sunucudan yeniden çizilir (`router.refresh()`).
 */
export function StudentConversation(
  props: Omit<ComponentProps<typeof ConversationView>, 'onChanged'>,
) {
  const router = useRouter();
  return <ConversationView {...props} onChanged={() => router.refresh()} />;
}
