'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { QueryStatus } from '@/components/actions/query-status';
import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { Amblem } from '@/components/koro/kulup-karti';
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
import { useEphemeralRead } from '@/lib/api/ephemeral';
import { acceptOrgInvitation, previewOrgInvitation } from '@/lib/api/generated/endpoints/orgs/orgs';
import type { InvitationPreviewDTO } from '@/lib/api/generated/model';
import { AcceptOrgInvitationBody } from '@/lib/api/generated/zod/orgs/orgs.zod';
import { ApiError, okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { isPanelKind, LOGIN_PATH, REGISTER_PATH } from '@/lib/routes';

import { acceptedTarget } from '../target';

/**
 * `/davet` (bağlantı `/invitations/accept#token=…`): org davetinin kabulü (`acceptOrgInvitation`, WEB-034).
 *
 * - Belirteç URL **parçasından** okunur (`useHashToken`): sunucuya, loglara, Referer'a ve sorgu dizgesine gitmez;
 *   yalnız POST gövdesinde gider. Ham istek fonksiyonu (hook belirteci sorgu/mutation önbelleğinde tutar).
 * - Kabulden önce özet (`previewOrgInvitation`, BE-241, WEB-129): kurum ve rol. Salt okumadır, oturum ister; kabulle
 *   ortak hız sınırından (IP başına saatte 20) harcadığı için davet başına **bir kez** okunur (`useEphemeralRead`,
 *   yeniden çizim tekrar sormaz; hatada yalnız "Tekrar dene"). Özet okunamasa da kabul edilebilir. Kabul yalnız düğmeyle.
 * - Oturum yoksa (cookie yok ya da Go 401) giriş **bu sayfanın içinde** yapılır (`LoginForm onDone`): adres, dolayısıyla
 *   belirteç yerinde kalır; tarayıcı deposuna hiçbir şey yazılmaz. Kayıt ayrı sayfadadır: e-posta doğrulandıktan sonra
 *   davet bağlantısı yeniden açılır.
 * - Go 404 (özet ya da kabul) = davet bu hesabın değil (başka adrese gönderilmiş), kullanılmış, süresi dolmuş ya da geri
 *   alınmış; Go hangisi olduğunu söylemez: belirteç korunur, başka
 *   hesapla girmek için yerinde çıkış (`LogoutButton onLoggedOut`). Süresi dolmuş 409 `orgs.invitation_expired`,
 *   `orgs.already_member`, `orgs.org_suspended`, `orgs.club_admin_requires_adult_student` ve koşul kapısı formun
 *   ortak hata yolundan (`errors.<code>`).
 * - Görünüm koro-design B31 (WEB-110): hesap kartı, başlık "Daveti kabul et", kurum kutusu (`koro-kayit-ozet`),
 *   oturumsuzda giriş formu + "Hesabın yok mu? Kayıt ol", geçersiz davet tek ekran. Amblem baş harflerle (imzalı `logo_url` okunmaz).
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

/** Özet ve kabulün ortak cevabı: 401 → giriş, 404 → geçersiz davet; başka hata çağıranın. */
function rejectedOutcome(error: unknown): Outcome | undefined {
  if (error instanceof ApiError && error.status === 401) return { kind: 'signIn' };
  if (error instanceof ApiError && error.status === 404) return { kind: 'notFound' };
  return undefined;
}

async function accept(body: { token: string }): Promise<Outcome> {
  let orgId: string;
  try {
    orgId = okData(await acceptOrgInvitation(body)).org_id;
  } catch (error) {
    const outcome = rejectedOutcome(error);
    if (outcome) return outcome;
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
        title={t('missingTitle')}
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
      <PendingInvitation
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

/**
 * Geçerli oturumla açılan davet: özet bir kez okunur, gelince kurum + rol + kabul düğmesi. Özet 401/404 dışında bir
 * nedenle okunamazsa (ör. kabulle ortak hız sınırı) hata ve "Tekrar dene" ile birlikte kabul düğmesi yine çizilir: davet
 * özete bağlı değildir, kararı kabulde Go verir.
 */
function PendingInvitation({
  token,
  onOutcome,
}: {
  token: string;
  onOutcome: (outcome: Outcome) => void;
}) {
  const t = useTranslations('invitations');
  const preview = useEphemeralRead(token, async (signal) => {
    try {
      return okData(await previewOrgInvitation({ token }, { signal }));
    } catch (error) {
      const outcome = signal.aborted ? undefined : rejectedOutcome(error);
      if (outcome) onOutcome(outcome);
      throw error;
    }
  });
  if (preview.isPending) return <QueryStatus query={preview} loading={t('summary.loading')} />;
  return (
    <>
      {preview.data ? (
        <InvitationSummary invitation={preview.data} />
      ) : (
        <>
          <QueryStatus query={preview} loading={t('summary.loading')} />
          <HesapMetin>{t('summary.unavailable')}</HesapMetin>
        </>
      )}
      <AcceptForm token={token} onOutcome={onOutcome} />
    </>
  );
}

/** Kurum kutusu (S1 `koro-kayit-ozet`): amblem, ad, "Yönetici daveti · Rol" ve kabulün sonucu. */
function InvitationSummary({ invitation: { org, role } }: { invitation: InvitationPreviewDTO }) {
  const t = useTranslations('invitations');
  const tRoles = useTranslations('org.roles');
  const intro = role === 'member' ? 'member' : isPanelKind(org.kind) ? org.kind : undefined;
  return (
    <>
      <div className="flex items-center gap-4 rounded-[20px] bg-secondary p-4 text-secondary-foreground">
        <Amblem name={org.name} seed={org.org_id} size="sm" />
        <div className="min-w-0">
          <p className="m-0 text-[17px] leading-[22px] font-bold break-words">{org.name}</p>
          <p className="m-0 text-sm leading-5 text-muted-foreground">
            {role === 'member' ? t('summary.member') : t('summary.manager', { role: tRoles(role) })}
          </p>
        </div>
      </div>
      {intro ? <HesapMetin>{t(`introFor.${intro}`)}</HesapMetin> : null}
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
