'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useRef, useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { buttonVariants } from '@/components/ui/button';
import { useRouter } from '@/i18n/navigation';
import type { ReauthOnlyInputBody } from '@/lib/api/generated/model';
import { useApiForm } from '@/lib/forms/use-api-form';

import {
  EMPTY_REAUTH,
  type ReauthContract,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '../reauth';

type RevokeFormProps = {
  id: string;
  reauth: ReauthKind;
  /** Ucun kendi sözleşme şeması (`…Body.shape.reauth`). */
  contract: ReauthContract;
  submitLabel: string;
  /** İsteği gönderir, duyurulacak sonucu döndürür. Ham istek fonksiyonuyla: kanıt istek önbelleğine girmez. */
  revoke: (body: ReauthOnlyInputBody) => Promise<string>;
};

/**
 * Oturum kapatmanın onay penceresi: tek oturum (`RevokeSession`) ve ötekilerin hepsi (`RevokeOtherSessions`). Yeniden
 * doğrulama kanıtı ister, bu oturum açık kalır. Başarıda liste yeniden okunur. Düğme o anda kaybolabileceği için odağı
 * ve sonucu çağıran alır (`onRevoked`), pencere kapandıktan sonra: açıkken arkadaki duyuru okunmaz. Vazgeçince odak
 * düğmeye döner. `available` false → düğme yok.
 */
export function RevokeDialog({
  available = true,
  label,
  triggerClassName,
  title,
  description,
  onOpen,
  onRevoked,
  ...form
}: RevokeFormProps & {
  available?: boolean;
  label: string;
  triggerClassName?: string;
  title: string;
  /** `AlertDialogDescription`. */
  description: ReactNode;
  onOpen: () => void;
  onRevoked: (result: string) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const revoked = useRef<string>(undefined);

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (next) onOpen();
        setOpen(next);
      }}
    >
      {available ? (
        <AlertDialogTrigger
          className={buttonVariants({ variant: 'outline', className: triggerClassName })}
        >
          {label}
        </AlertDialogTrigger>
      ) : null}
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          const result = revoked.current;
          if (result === undefined) return;
          revoked.current = undefined;
          event.preventDefault();
          onRevoked(result);
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description}
        </AlertDialogHeader>
        <RevokeForm
          {...form}
          onRevoked={(result) => {
            revoked.current = result;
            setOpen(false);
            router.refresh();
          }}
        />
      </AlertDialogContent>
    </AlertDialog>
  );
}

function RevokeForm({
  id,
  reauth,
  contract,
  submitLabel,
  revoke,
  onRevoked,
}: RevokeFormProps & { onRevoked: (result: string) => void }) {
  const t = useTranslations('security.sessions');
  const reauthLabels = useReauthLabels(reauth);
  const guard = useStepUpGuard();
  const form = useApiForm(z.object({ reauth: reauthSchema(contract, reauth) }), {
    reauth: EMPTY_REAUTH,
  });
  return (
    <ApiForm
      id={id}
      form={form}
      labels={reauthLabels}
      submit={(data) => guard(() => revoke(data))}
      onSuccess={onRevoked}
    >
      <ReauthField kind={reauth} />
      <AlertDialogFooter className="mt-4">
        <AlertDialogCancel>{t('revokeCancel')}</AlertDialogCancel>
        <SubmitButton destructive>{submitLabel}</SubmitButton>
      </AlertDialogFooter>
    </ApiForm>
  );
}
