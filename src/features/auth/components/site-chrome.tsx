import { getTranslations } from 'next-intl/server';

import { SiteAccountMenu } from '@/components/shell/site-account-menu';
import { SiteBottomBar } from '@/components/shell/site-bottom-bar';
import { SiteTopBar } from '@/components/shell/site-header';
import { SiteNav } from '@/components/shell/site-nav';
import { SiteSearch } from '@/components/shell/site-search';
import { SiteBell, unreadText } from '@/components/shell/site-unread';
import { buttonVariants } from '@/components/ui/button';
import { CLUBS_PATH, EVENTS_PATH, UNIVERSITIES_PATH } from '@/features/public/paths';
import { loadUnreadCount } from '@/features/notifications/server/unread';
import { WebPushSync } from '@/features/web-push/components/web-push-sync';
import { Link } from '@/i18n/navigation';
import type { MeDTO } from '@/lib/api/generated/model';
import { serverEnv } from '@/lib/env';
import { LOGIN_PATH, MY_EVENTS_PATH, NOTIFICATIONS_PATH, REGISTER_PATH } from '@/lib/routes';

import { areaLinks } from '../areas';
import { getCurrentUser } from '../server/current-user';

type Me = Pick<MeDTO, 'user_id' | 'first_name' | 'last_name' | 'memberships' | 'platform_roles'>;

/**
 * Ana site ve öğrenci alanının üst çubuğu, oturum durumuna göre (07 §3.1, WEB-094). `me` yoksa: Etkinlikler ·
 * Kulüpler · Üniversiteler, arama, Giriş yap, Kayıt ol (dar ekranda yalnız Giriş). `me` varsa: Etkinlikler ·
 * Kulüpler · Biletler (dar ekranda Biletler alt çubukta), arama, zil (geniş ekranda), hesap menüsü. Yalnız ipucu:
 * yetkiyi her sayfada Go denetler.
 */
export async function SiteHeaderFor({ me }: { me: Me | null }) {
  const t = await getTranslations('site');
  const items = me
    ? [
        { href: EVENTS_PATH, label: t('nav.events') },
        { href: CLUBS_PATH, label: t('nav.clubs') },
        { href: MY_EVENTS_PATH, label: t('nav.tickets'), wide: true },
      ]
    : [
        { href: EVENTS_PATH, label: t('nav.events') },
        { href: CLUBS_PATH, label: t('nav.clubs') },
        { href: UNIVERSITIES_PATH, label: t('nav.universities') },
      ];
  return (
    <SiteTopBar
      nav={<SiteNav label={t('nav.label')} items={items} />}
      search={<SiteSearch />}
      end={me ? <SiteAccount me={me} /> : <SignInLinks />}
    />
  );
}

/** Öğrenci alanının üst çubuğu: `getMe` (geçersiz oturum → giriş; `getCurrentUser`). */
export async function SignedInSiteHeader() {
  return <SiteHeaderFor me={await getCurrentUser()} />;
}

/** Oturumsuz sağ uç: Giriş yap (ikincil) ve tek birincil düğme Kayıt ol (dar ekranda gizli; giriş sayfası bağlar). */
export async function SignInLinks() {
  const t = await getTranslations('site.account');
  return (
    <div className="flex items-center gap-2">
      <Link href={LOGIN_PATH} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
        {t('signIn')}
      </Link>
      <Link
        href={REGISTER_PATH}
        className={buttonVariants({ variant: 'default', size: 'sm', className: 'max-sm:hidden' })}
      >
        {t('register')}
      </Link>
    </div>
  );
}

/**
 * Oturumlu sağ uç (ana site, öğrenci alanı ve WEB-095/096'ya dek panellerin `SessionBar`'ı): zil (okunmamış sayısı
 * ipucu; dar ekranda alt çubukta), hesap menüsü (kişisel bağlantılar + `areaLinks` panelleri + çıkış) ve bu tarayıcının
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
        className="max-md:hidden"
      />
      <SiteAccountMenu
        name={name}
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
