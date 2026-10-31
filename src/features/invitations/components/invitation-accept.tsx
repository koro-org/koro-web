'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton } from '@/components/forms/fields';
import { ResultPanel } from '@/components/forms/result-panel';
import { SectionCard } from '@/components/ui/card';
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
import { REGISTER_PATH } from '@/lib/routes';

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

  if (phase.kind === 'accepted') {
    return phase.signedIn ? (
      <ResultPanel title={t('acceptedTitle')}>
        <p>
          <Link href={phase.href}>{t('panelLink')}</Link>
        </p>
      </ResultPanel>
    ) : (
      <ResultPanel title={t('acceptedTitle')}>
        <p>{t('reloginBody')}</p>
        <p>
          <Link href={signInHref(phase.href)}>{t('reloginLink')}</Link>
        </p>
      </ResultPanel>
    );
  }
  if (token === undefined) return null;
  if (!token) return <p>{t('noToken')}</p>;

  if (phase.kind === 'signIn') {
    return (
      <>
        <SectionCard aria-labelledby="invitation-sign-in">
          <h2 id="invitation-sign-in">{t('signInTitle')}</h2>
          <p>{t('signInIntro')}</p>
          <LoginForm onDone={() => setPhase({ kind: 'ready' })} />
        </SectionCard>
        <SectionCard aria-labelledby="invitation-register">
          <h2 id="invitation-register">{t('registerTitle')}</h2>
          <p>{t('registerIntro')}</p>
          <p>
            <Link href={REGISTER_PATH}>{t('registerLink')}</Link>
          </p>
        </SectionCard>
      </>
    );
  }

  if (phase.kind === 'notFound') {
    return (
      <ResultPanel title={t('notFoundTitle')}>
        <p>{t('notFoundBody')}</p>
        <p>{t('switchAccount')}</p>
        <LogoutButton onLoggedOut={() => setPhase({ kind: 'signIn' })} />
      </ResultPanel>
    );
  }

  return (
    <>
      <p>{t('intro')}</p>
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
