import { getTranslations } from 'next-intl/server';

import { PathNav } from '@/components/path-nav';
import { WebPushSync } from '@/features/web-push/components/web-push-sync';
import { serverEnv } from '@/lib/env';

import { areaLinks } from '../areas';
import { getCurrentUser } from '../server/current-user';
import { LogoutButton } from './logout-button';

/**
 * Oturumlu alanların üst çubuğundaki oturum parçası (`SiteHeader` `end`): alan değiştirici (kişisel alan / kulüp,
 * şirket, üniversite paneli / yönetim; `areaLinks` ipucu), kim olarak giriş yapıldığı ve çıkış. Yalnız gösterim (yetki
 * kararı yok). Bu tarayıcıda açılmış web push aboneliği varsa Go'ya yeniden bildirilir (`WebPushSync`, WEB-058).
 */
export async function SessionBar() {
  const [me, t] = await Promise.all([getCurrentUser(), getTranslations()]);
  const areas = areaLinks(me).map((area) => ({
    href: area.href,
    label: t(`shell.areas.${area.key}`),
  }));
  return (
    <>
      {areas.length > 0 ? (
        <PathNav label={t('shell.areas.label')} items={areas} variant="header" />
      ) : null}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t pt-3 lg:border-0 lg:pt-0">
        <p className="text-sm text-muted-foreground">
          {t('auth.session.signedInAs', { name: me.first_name })}
        </p>
        <LogoutButton />
      </div>
      <WebPushSync userId={me.user_id} serviceWorker={serverEnv().KORO_SERVICE_WORKER} />
    </>
  );
}
