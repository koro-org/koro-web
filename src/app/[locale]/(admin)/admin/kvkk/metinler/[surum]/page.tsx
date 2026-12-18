import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { SectionCard } from '@/components/ui/card';
import { LinkRow } from '@/components/ui/link-row';
import { adminTitle } from '@/features/admin/metadata';
import { NoticeTransition } from '@/features/admin/privacy/notices/components/notice-transition';
import { NoticeFacts } from '@/features/admin/privacy/notices/components/notice-view';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { NoticeBody } from '@/features/consent/notice-body';
import { fetchMine } from '@/features/me/server/fetch';
import { Link } from '@/i18n/navigation';
import {
  getGetNoticeVersionUrl,
  type getNoticeVersionResponse,
} from '@/lib/api/generated/endpoints/consent/consent';
import { isUuid } from '@/lib/ids';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('notice');

/**
 * Metin sürümü (WEB-018; `getNoticeVersion`: taslak yalnız DPO'ya görünür, emekli sürümler kanıt olarak okunur).
 * Önbelleksiz okunur; yayın/emeklilik `NoticeTransition`'da (DPO · açık onay · yeniden doğrulama).
 */
export default async function Page({ params }: AdminRouteParams<{ surum: string }>) {
  const ctx = await openAdminPage(params);
  const { surum } = await params;
  if (!isUuid(surum)) notFound();
  return guardAdminPage(async () => {
    const [t, notice] = await Promise.all([
      getTranslations('admin.privacy.notices'),
      fetchMine<getNoticeVersionResponse>(getGetNoticeVersionUrl(surum)),
    ]);
    return (
      <main id="main">
        <LinkRow>
          <Link href={ADMIN_PATHS.notices}>{t('back')}</Link>
        </LinkRow>
        <h1>{notice.title}</h1>
        <NoticeFacts notice={notice} />
        {canHint(ctx.roles, 'noticeManage') ? (
          <NoticeTransition
            notice={{
              notice_version_id: notice.notice_version_id,
              status: notice.status,
              kind: notice.kind,
            }}
            reauth={ctx.reauth}
          />
        ) : null}
        <SectionCard aria-labelledby="admin-notice-body-title">
          <h2 id="admin-notice-body-title">{t('bodyTitle')}</h2>
          <NoticeBody notice={notice} headingStart={3} />
        </SectionCard>
      </main>
    );
  });
}
