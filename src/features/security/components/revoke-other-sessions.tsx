'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button';
import { useRouter } from '@/i18n/navigation';
import { revokeMyOtherSessions } from '@/lib/api/generated/endpoints/identity/identity';
import { RevokeMyOtherSessionsBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';

import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '../reauth';

/**
 * "Diğer oturumların hepsini kapat" (`revokeMyOtherSessions`, BE-302; WEB-208): onay penceresi yeniden doğrulama kanıtı
 * ister, bu oturum açık kalır. Başarıda liste yeniden okunur. Düğme o anda kaybolabileceği için odak `onRevoked` ile
 * çağıranın başlığına gider; sonuç pencere kapandıktan sonra yazılır (açıkken arkadaki duyuru okunmaz). `available`
 * false (yalnız bu oturum) → düğme yok, duyuru alanı kalır.
 */
export function RevokeOtherSessions({
  available,
  reauth,
  onRevoked,
}: {
  available: boolean;
  reauth: ReauthKind;
  onRevoked: () => void;
}) {
  const t = useTranslations('security.sessions');
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const revoked = useRef(false);

  return (
    <>
      <div role="status">{done ? <p>{t('revokeOthersDone')}</p> : null}</div>
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (next) setDone(false);
          setOpen(next);
        }}
      >
        {available ? (
          <AlertDialogTrigger className={buttonVariants({ variant: 'outline', className: 'mb-4' })}>
            {t('revokeOthers')}
          </AlertDialogTrigger>
        ) : null}
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            if (!revoked.current) return;
            revoked.current = false;
            event.preventDefault();
            onRevoked();
            setDone(true);
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t('revokeOthersTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('revokeOthersIntro')}</AlertDialogDescription>
          </AlertDialogHeader>
          <RevokeForm
            reauth={reauth}
            onRevoked={() => {
              revoked.current = true;
              setOpen(false);
              router.refresh();
            }}
          />
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function RevokeForm({ reauth, onRevoked }: { reauth: ReauthKind; onRevoked: () => void }) {
  const t = useTranslations('security.sessions');
  const reauthLabels = useReauthLabels(reauth);
  const guard = useStepUpGuard();
  const form = useApiForm(
    z.object({ reauth: reauthSchema(RevokeMyOtherSessionsBody.shape.reauth, reauth) }),
    { reauth: EMPTY_REAUTH },
  );
  return (
    <ApiForm
      id="revoke-other-sessions"
      form={form}
      labels={reauthLabels}
      submit={(data) => guard(async () => okData(await revokeMyOtherSessions(data)))}
      onSuccess={onRevoked}
    >
      <ReauthField kind={reauth} />
      <AlertDialogFooter className="mt-4">
        <AlertDialogCancel>{t('revokeOthersCancel')}</AlertDialogCancel>
        <SubmitButton destructive>{t('revokeOthersSubmit')}</SubmitButton>
      </AlertDialogFooter>
    </ApiForm>
  );
}
