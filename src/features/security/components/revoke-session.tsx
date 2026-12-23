'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { AlertDialogDescription } from '@/components/ui/alert-dialog';
import { useRouter } from '@/i18n/navigation';
import { revokeMySession } from '@/lib/api/generated/endpoints/identity/identity';
import { RevokeMySessionBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { ApiError, okData } from '@/lib/api/http';

import type { ReauthKind } from '../reauth-kind';
import { RevokeDialog } from './revoke-dialog';

/**
 * Tek oturumu kapatma (`revokeMySession`, BE-321; WEB-232): pencere hangi oturumun kapanacağını listedeki adı ve
 * zamanlarıyla yazar. Oturum bu arada kapanmışsa (404) pencere kapanır, sonuç duyurulur, liste yenilenir. 401'de sayfa
 * yeniden okunur: oturum kapanmışsa giriş açılır, yalnız çerez yenilendiyse sayfa kalır.
 */
export function RevokeSession({
  sessionId,
  device,
  times,
  ...props
}: {
  sessionId: string;
  device: string;
  times: ReactNode;
  reauth: ReauthKind;
  onOpen: () => void;
  onRevoked: (result: string) => void;
}) {
  const t = useTranslations('security.sessions');
  const router = useRouter();
  return (
    <RevokeDialog
      {...props}
      id="revoke-session"
      label={t('revoke')}
      title={t('revokeTitle')}
      description={
        <AlertDialogDescription asChild>
          <div className="flex flex-col gap-1.5">
            <p className="font-semibold wrap-anywhere text-foreground">{device}</p>
            <p>{times}</p>
            <p>{t('revokeIntro')}</p>
          </div>
        </AlertDialogDescription>
      }
      submitLabel={t('revoke')}
      contract={RevokeMySessionBody.shape.reauth}
      revoke={async (body) => {
        try {
          okData(await revokeMySession(sessionId, body));
          return t('revokeDone');
        } catch (error) {
          if (error instanceof ApiError && error.status === 404) return t('revokeGone');
          if (error instanceof ApiError && error.status === 401) router.refresh();
          throw error;
        }
      }}
    />
  );
}
