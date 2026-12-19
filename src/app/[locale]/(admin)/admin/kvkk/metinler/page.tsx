import { getLocale, getTranslations } from 'next-intl/server';

import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { buttonVariants } from '@/components/ui/button';
import { AdminPage } from '@/features/admin/components/admin-page';
import { DateTime } from '@/features/admin/components/date-time';
import { ADMIN_PAGE_SIZE, KIND_PARAM } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { AUDIENCE_PARAM, LOCALE_PARAM } from '@/features/admin/privacy/list';
import { NoticeHistory } from '@/features/admin/privacy/notices/components/notice-history';
import { readCurrentNotices } from '@/features/admin/privacy/server/notices';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { FilterNav } from '@/features/org/components/filter-nav';
import { fetchMine } from '@/features/me/server/fetch';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { apiLocale } from '@/i18n/api-locale';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import {
  type adminListNoticesResponse,
  getAdminListNoticesUrl,
} from '@/lib/api/generated/endpoints/consent/consent';
import {
  type AdminListNoticesParams,
  AdminListNoticesStatus,
  ListCurrentNoticesAudience,
  ListCurrentNoticesKind,
  NoticeDTOLocale,
} from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('notices');

const AUDIENCES = Object.values(ListCurrentNoticesAudience);
const KINDS = Object.values(ListCurrentNoticesKind);
const LOCALES = Object.values(NoticeDTOLocale);
const STATUSES = Object.values(AdminListNoticesStatus);

/**
 * Aydınlatma / rıza / kullanım koşulları metinleri (WEB-018). Yürürlükteki sürümler kitle ve dil seçimiyle
 * (`listCurrentNotices`; Go eksikte `all` kitlesine ve yedek dile düşer, kalem bunu söyler). Bütün sürümler (taslak +
 * yürürlükte + emekli) ayrı bölümde (`adminListNotices`, yalnız DPO, BE-129; başka rolde 403 → bölüm gizlenir): tür ve
 * durum süzgeciyle, bütün kitle ve dillerde, sayfalı. Yayın ve emeklilik sürüm sayfasında, açık onaylı ve yeniden doğrulamalı.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const audience = enumParam(search, AUDIENCE_PARAM, AUDIENCES) ?? 'all';
    const kind = enumParam(search, KIND_PARAM, KINDS);
    const locale =
      enumParam(search, LOCALE_PARAM, LOCALES) ?? apiLocale((await getLocale()) as Locale);
    const status = enumParam(search, STATUS_PARAM, STATUSES);
    const historyQuery: AdminListNoticesParams = {
      ...(kind ? { kind } : {}),
      ...(status ? { status } : {}),
    };
    const [t, notices, history] = await Promise.all([
      getTranslations('admin.privacy.notices'),
      readCurrentNotices({ audience, ...(kind ? { kind } : {}) }, locale),
      fetchMine<adminListNoticesResponse>(
        getAdminListNoticesUrl({ ...historyQuery, limit: ADMIN_PAGE_SIZE }),
        { missing: [403] },
      ),
    ]);
    const current = {
      [AUDIENCE_PARAM]: audience,
      [LOCALE_PARAM]: locale,
      [KIND_PARAM]: kind,
      [STATUS_PARAM]: status,
    };
    return (
      <AdminPage
        title={t('title')}
        intro={t('intro')}
        actions={
          canHint(ctx.roles, 'noticeManage') ? (
            <Link className={buttonVariants({ size: 'sm' })} href={ADMIN_PATHS.newNotice}>
              {t('newLink')}
            </Link>
          ) : null
        }
      >
        <FilterNav
          label={t('audienceFilter')}
          path={ADMIN_PATHS.notices}
          name={AUDIENCE_PARAM}
          current={audience}
          query={current}
          options={AUDIENCES.map((value) => ({ value, label: t(`audiences.${value}`) }))}
        />
        <FilterNav
          label={t('localeFilter')}
          path={ADMIN_PATHS.notices}
          name={LOCALE_PARAM}
          current={locale}
          query={current}
          options={LOCALES.map((value) => ({ value, label: t(`locales.${value}`) }))}
        />
        <FilterNav
          label={t('kindFilter')}
          path={ADMIN_PATHS.notices}
          name={KIND_PARAM}
          current={kind}
          query={current}
          options={[
            { label: t('allKinds') },
            ...KINDS.map((value) => ({ value, label: t(`kinds.${value}`) })),
          ]}
        />
        <section aria-labelledby="admin-notices-current-title">
          <h2 id="admin-notices-current-title">{t('currentTitle')}</h2>
          {notices.length === 0 ? <EmptyState title={t('empty')} /> : null}
          <CardList>
            {notices.map((n) => (
              <CardListItem key={n.notice_version_id}>
                <p>
                  <Link href={ADMIN_PATHS.notice(n.notice_version_id)}>{n.title}</Link>
                  {' · '}
                  {t(`kinds.${n.kind}`)}
                  {n.purpose_code ? (
                    <>
                      {' · '}
                      <code>{n.purpose_code}</code>
                    </>
                  ) : null}
                  {' · '}
                  {t('versionShort', { version: n.version })}
                  {n.published_at ? (
                    <>
                      {' · '}
                      <DateTime iso={n.published_at} date />
                    </>
                  ) : null}
                  {n.audience !== audience ? (
                    <> · {t('fallbackAudience', { audience: t(`audiences.${n.audience}`) })}</>
                  ) : null}
                  {n.locale !== locale ? (
                    <> · {t('fallbackLocale', { locale: t(`locales.${n.locale}`) })}</>
                  ) : null}
                  {n.collectable === false ? <> · {t('notCollectable')}</> : null}
                </p>
              </CardListItem>
            ))}
          </CardList>
        </section>
        {history ? (
          <SectionCard aria-labelledby="admin-notices-history-title">
            <h2 id="admin-notices-history-title">{t('historyTitle')}</h2>
            <p>{t('historyIntro')}</p>
            <FilterNav
              label={t('statusFilter')}
              path={ADMIN_PATHS.notices}
              name={STATUS_PARAM}
              current={status}
              query={current}
              options={[
                { label: t('allStatuses') },
                ...STATUSES.map((value) => ({ value, label: t(`statuses.${value}`) })),
              ]}
            />
            <NoticeHistory
              key={JSON.stringify(historyQuery)}
              params={historyQuery}
              first={history}
            />
          </SectionCard>
        ) : null}
      </AdminPage>
    );
  });
}
