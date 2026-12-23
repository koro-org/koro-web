import { getTranslations } from 'next-intl/server';

import { Link } from '@/components/shell/shell-parts';
import { SiteAccountMenu } from '@/components/shell/site-account-menu';
import { SiteBottomBar } from '@/components/shell/site-bottom-bar';
import { SiteTopBar } from '@/components/shell/site-header';
import { SiteNav } from '@/components/shell/site-nav';
import { SiteSearch, SiteSearchButton } from '@/components/shell/site-search';
import { SiteBell, unreadText } from '@/components/shell/site-unread';
import { buttonVariants } from '@/components/ui/button';
import { SESSION_PENDING_CLASS } from '@/features/public/components/sign-in-action';
import { CLUBS_PATH, EVENTS_PATH, UNIVERSITIES_PATH } from '@/features/public/paths';
import { loadUnreadCount } from '@/features/notifications/server/unread';
import { ThemeMenu } from '@/features/theme/theme-menu';
import { WebPushSync } from '@/features/web-push/components/web-push-sync';
import type { MeDTO } from '@/lib/api/generated/model';
import { serverEnv } from '@/lib/env';
import { LOGIN_PATH, TICKETS_PATH, NOTIFICATIONS_PATH, REGISTER_PATH } from '@/lib/routes';
import { cn } from '@/lib/utils';

import { areaLinks } from '../areas';
import { getCurrentUser } from '../server/current-user';

type Me = Pick<
  MeDTO,
  'user_id' | 'first_name' | 'last_name' | 'memberships' | 'platform_roles' | 'student'
>;

/**
 * Ana site ve öğrenci alanının üst çubuğu, oturum durumuna göre (koro-design S1, WEB-107). `me` yoksa: Etkinlikler ·
 * Kulüpler · Üniversiteler, geniş ekranda arama kutusu, Ara düğmesi (dar ekranda), Giriş yap, Hesap oluştur (1024 px
 * altında gizli). `me` varsa: Etkinlikler · Kulüpler · Biletler, Ara düğmesi, zil, hesap menüsü. Arama düğmesinden
 * sonra her iki durumda tema seçici (`ThemeMenu`, WEB-183). Menü adları
 * prototipten, adresler bugünkü rota sabitlerinden (Q-98/Q-99). Yalnız ipucu: yetkiyi her sayfada Go denetler.
 */
export async function SiteHeaderFor({
  me,
  pending = false,
}: {
  me: Me | null;
  /** Oturum okunurken (`PublicHeader` yedeği): Giriş yap / Hesap oluştur görünür ama etkisiz (WEB-151). */
  pending?: boolean;
}) {
  const t = await getTranslations('site');
  const items = me
    ? [
        { href: EVENTS_PATH, label: t('nav.events') },
        { href: CLUBS_PATH, label: t('nav.clubs') },
        { href: TICKETS_PATH, label: t('nav.tickets') },
      ]
    : [
        { href: EVENTS_PATH, label: t('nav.events') },
        { href: CLUBS_PATH, label: t('nav.clubs') },
        { href: UNIVERSITIES_PATH, label: t('nav.universities') },
      ];
  return (
    <SiteTopBar
      signedIn={me !== null}
      nav={<SiteNav label={t('nav.label')} items={items} />}
      search={me ? undefined : <SiteSearch />}
      end={
        <>
          <SiteSearchButton signedIn={me !== null} />
          <ThemeMenu className="size-11" />
          {me ? <SiteAccount me={me} /> : <SignInLinks pending={pending} />}
        </>
      }
    />
  );
}

/** Öğrenci alanının üst çubuğu: `getMe` (geçersiz oturum → giriş; `getCurrentUser`). */
export async function SignedInSiteHeader() {
  return <SiteHeaderFor me={await getCurrentUser()} />;
}

/**
 * Oturumsuz sağ uç (koro-design `koro-dugme--sessiz koro-dugme--kucuk` + `koro-ust-cubuk__kayit`): Giriş yap (sessiz)
 * ve Hesap oluştur (1024 px altında gizli). Dolgu, sayfanın birincil eylemine ayrılır.
 */
export async function SignInLinks({ pending = false }: { pending?: boolean } = {}) {
  const t = await getTranslations('site.account');
  return (
    <>
      <Link
        href={LOGIN_PATH}
        className={cn(
          buttonVariants({ variant: 'secondary', size: 'sm' }),
          pending && SESSION_PENDING_CLASS,
        )}
      >
        {t('signIn')}
      </Link>
      <Link
        href={REGISTER_PATH}
        className={cn(
          buttonVariants({ variant: 'outline', size: 'sm', className: 'max-lg:hidden' }),
          pending && SESSION_PENDING_CLASS,
        )}
      >
        {t('register')}
      </Link>
    </>
  );
}

/**
 * Oturumlu sağ uç (ana site, öğrenci alanı): zil (okunmamış sayısı ipucu; prototipte dar ekranda da üst çubukta),
 * hesap menüsü (kişisel bağlantılar + `areaLinks` panelleri + çıkış) ve bu tarayıcının
 * web push kaydının yenilenmesi (`WebPushSync`, WEB-058).
 */
export async function SiteAccount({ me }: { me: Me }) {
  const [t, tAuth, unread] = await Promise.all([
    getTranslations('site'),
    getTranslations('auth.session'),
    loadUnreadCount(),
  ]);
  const name = [me.first_name, me.last_name].filter(Boolean).join(' ');
  return (
    <>
      <SiteBell
        href={NOTIFICATIONS_PATH}
        count={unread}
        label={unread > 0 ? t('bell.unread', { count: unreadText(unread) }) : t('bell.label')}
      />
      <SiteAccountMenu
        name={name}
        subtitle={me.student.university_name}
        labels={{
          trigger: t('account.menu'),
          profile: t('account.profile'),
          clubs: t('account.clubs'),
          messages: t('account.messages'),
          settings: t('account.settings'),
          logout: tAuth('logout'),
        }}
        panels={areaLinks(me).map((area) => ({ href: area.href, label: t(`panels.${area.key}`) }))}
      />
      <WebPushSync userId={me.user_id} serviceWorker={serverEnv().KORO_SERVICE_WORKER} />
    </>
  );
}

/** Mobil alt çubuk (yalnız oturum açıkken; 07 §3.1). Bildirim sayısı zille aynı okumadan (istek başına bir kez). */
export async function SiteBottomBarFor() {
  const [t, unread] = await Promise.all([getTranslations('site.bottomBar'), loadUnreadCount()]);
  return (
    <SiteBottomBar
      unread={unread}
      labels={{
        label: t('label'),
        discover: t('discover'),
        tickets: t('tickets'),
        notifications: t('notifications'),
        profile: t('profile'),
        ...(unread > 0 ? { unread: t('unread', { count: unreadText(unread) }) } : {}),
      }}
    />
  );
}
