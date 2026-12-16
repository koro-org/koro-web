'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { buttonVariants } from '@/components/ui/button';
import {
  HesapBaglanti,
  HesapBaslik,
  HesapDurumu,
  HesapMetin,
} from '@/features/auth/components/hesap';
import { LoginForm } from '@/features/auth/components/login-form';
import { LogoutButton } from '@/features/auth/components/logout-button';
import { clearHashToken, useHashToken } from '@/features/auth/hash-token';
import { useClearSessionState } from '@/features/auth/session-cleanup';
import { signInHref } from '@/features/public/components/sign-in-action';
import { Link, useRouter } from '@/i18n/navigation';
import { acceptOrgInvitation } from '@/lib/api/generated/endpoints/orgs/orgs';
import { AcceptOrgInvitationBody } from '@/lib/api/generated/zod/orgs/orgs.zod';
import { ApiError, okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { LOGIN_PATH, REGISTER_PATH } from '@/lib/routes';

import { acceptedTarget } from '../target';

/**
 * `/davet` (bağlantı `/invitations/accept#token=…`): org davetinin kabulü (`acceptOrgInvitation`, WEB-034).
 *
 * - Belirteç URL **parçasından** okunur (`useHashToken`): sunucuya, loglara, Referer'a ve sorgu dizgesine gitmez;
 *   yalnız düğmeyle POST gövdesinde gider. Ham istek fonksiyonu (mutation hook'u belirteci `MutationCache`'te tutar).
 * - Oturum yoksa (cookie yok ya da Go 401) giriş **bu sayfanın içinde** yapılır (`LoginForm onDone`): adres, dolayısıyla
 *   belirteç yerinde kalır; tarayıcı deposuna hiçbir şey yazılmaz. Kayıt ayrı sayfadadır: e-posta doğrulandıktan sonra
 *   davet bağlantısı yeniden açılır.
 * - Go 404 = davet bu hesabın değil (başka adrese gönderilmiş), kullanılmış ya da geri alınmış: belirteç korunur, başka
 *   hesapla girmek için yerinde çıkış (`LogoutButton onLoggedOut`). Süresi dolmuş 409 `orgs.invitation_expired`,
 *   `orgs.already_member`, `orgs.org_suspended`, `orgs.club_admin_requires_adult_student` ve koşul kapısı formun
 *   ortak hata yolundan (`errors.<code>`).
 * - Görünüm koro-design B31 (WEB-110): hesap kartı, başlık "Daveti kabul et", oturumsuzda giriş formu + "Hesabın yok mu?
 *   Kayıt ol", geçersiz davet tek ekran. Davetin kurumu ve rolü kabulden önce okunamaz (sözleşmede önizleme ucu yok).
 * - Başarıda belirteç adresten silinir, panel türü Go'nun verisinden (`acceptedTarget`) okunur ve panele geçilir. Go
 *   yönetim rollerinde bütün oturumları kapatır: o zaman istemci önbelleği ve sekme sepetleri çıkıştaki gibi silinir
 *   (`useClearSessionState`, WEB-036) ve yeniden giriş bağlantısı gelir (dönüşte aynı panel).
 */
type Phase =
  | { kind: 'ready' }
  | { kind: 'signIn' }
  | { kind: 'notFound' }
  | { kind: 'accepted'; href: string; signedIn: boolean };

type Outcome = Exclude<Phase, { kind: 'ready' }>;

async function accept(body: { token: string }): Promise<Outcome> {
  let orgId: string;
  try {
    orgId = okData(await acceptOrgInvitation(body)).org_id;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return { kind: 'signIn' };
    if (error instanceof ApiError && error.status === 404) return { kind: 'notFound' };
    throw error;
  }
  return { kind: 'accepted', ...(await acceptedTarget(orgId)) };
}

export function InvitationAccept({ signedIn }: { signedIn: boolean }) {
  const t = useTranslations('invitations');
  const token = useHashToken();
  const router = useRouter();
  const clearSessionState = useClearSessionState();
  const [phase, setPhase] = useState<Phase>({ kind: signedIn ? 'ready' : 'signIn' });
  const button = buttonVariants({ className: 'w-full' });

  if (phase.kind === 'accepted') {
    return (
      <HesapDurumu
        icon="onay"
        title={t('acceptedTitle')}
        headingRef={focusOnMount}
        role="status"
        action={
          <Link href={phase.signedIn ? phase.href : signInHref(phase.href)} className={button}>
            {phase.signedIn ? t('panelLink') : t('reloginLink')}
          </Link>
        }
      >
        {phase.signedIn ? null : t('reloginBody')}
      </HesapDurumu>
    );
  }
  if (token === undefined) return <HesapBaslik>{t('title')}</HesapBaslik>;
  if (!token) {
    return (
      <HesapDurumu
        icon="hata"
        tone="hata"
        title={t('invalidTitle')}
        action={
          <Link href={LOGIN_PATH} className={button}>
            {t('loginLink')}
          </Link>
        }
      >
        {t('noToken')}
      </HesapDurumu>
    );
  }

  if (phase.kind === 'signIn') {
    return (
      <>
        <HesapBaslik>{t('title')}</HesapBaslik>
        <HesapMetin>{t('signInIntro')}</HesapMetin>
        <LoginForm onDone={() => setPhase({ kind: 'ready' })} />
        <HesapBaglanti>
          {t('noAccount')} <Link href={REGISTER_PATH}>{t('registerLink')}</Link>
        </HesapBaglanti>
      </>
    );
  }

  if (phase.kind === 'notFound') {
    return (
      <HesapDurumu
        icon="hata"
        tone="hata"
        title={t('invalidTitle')}
        headingRef={focusOnMount}
        action={<LogoutButton onLoggedOut={() => setPhase({ kind: 'signIn' })} />}
      >
        {t('notFoundBody')} {t('switchAccount')}
      </HesapDurumu>
    );
  }

  return (
    <>
      <HesapBaslik>{t('title')}</HesapBaslik>
      <HesapMetin>{t('intro')}</HesapMetin>
      <AcceptForm
        token={token}
        onOutcome={(outcome) => {
          if (outcome.kind === 'accepted') {
            clearHashToken();
            if (outcome.signedIn) router.replace(outcome.href);
            // Go oturumları kapattı (şirket sahibi/yöneticisi, üniversite temsilcisi): kişisel istemci durumu kalmasın.
            else clearSessionState();
          }
          setPhase(outcome);
        }}
      />
    </>
  );
}

function AcceptForm({
  token,
  onOutcome,
}: {
  token: string;
  onOutcome: (outcome: Outcome) => void;
}) {
  const t = useTranslations('invitations');
  const form = useApiForm(AcceptOrgInvitationBody, { token });
  return (
    <ApiForm id="accept-invitation" form={form} labels={{}} submit={accept} onSuccess={onOutcome}>
      <SubmitButton>{t('submit')}</SubmitButton>
    </ApiForm>
  );
}
