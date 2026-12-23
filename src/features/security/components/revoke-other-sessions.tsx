'use client';

import { useTranslations } from 'next-intl';

import { AlertDialogDescription } from '@/components/ui/alert-dialog';
import { revokeMyOtherSessions } from '@/lib/api/generated/endpoints/identity/identity';
import { RevokeMyOtherSessionsBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { okData } from '@/lib/api/http';

import type { ReauthKind } from '../reauth-kind';
import { RevokeDialog } from './revoke-dialog';

/**
 * "Diğer oturumların hepsini kapat" (`revokeMyOtherSessions`, BE-302; WEB-208). `available` false (yalnız bu oturum) →
 * düğme yok.
 */
export function RevokeOtherSessions(props: {
  available: boolean;
  reauth: ReauthKind;
  onOpen: () => void;
  onRevoked: (result: string) => void;
}) {
  const t = useTranslations('security.sessions');
  return (
    <RevokeDialog
      {...props}
      id="revoke-other-sessions"
      label={t('revokeOthers')}
      triggerClassName="mb-4"
      title={t('revokeOthersTitle')}
      description={<AlertDialogDescription>{t('revokeOthersIntro')}</AlertDialogDescription>}
      submitLabel={t('revokeOthersSubmit')}
      contract={RevokeMyOtherSessionsBody.shape.reauth}
      revoke={async (body) => {
        okData(await revokeMyOtherSessions(body));
        return t('revokeOthersDone');
      }}
    />
  );
}
