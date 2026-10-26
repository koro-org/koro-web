import { getLocale, getTranslations } from 'next-intl/server';

import { DateTime } from '@/features/admin/components/date-time';
import { KIND_PARAM } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { AUDIENCE_PARAM, LOCALE_PARAM } from '@/features/admin/privacy/list';
import { OpenNoticeVersion } from '@/features/admin/privacy/notices/components/open-notice-version';
import { readCurrentNotices } from '@/features/admin/privacy/server/notices';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams } from '@/features/org/list';
import { apiLocale } from '@/i18n/api-locale';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';
import {
  ListCurrentNoticesAudience,
  ListCurrentNoticesKind,
  NoticeDTOLocale,
} from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('notices');

const AUDIENCES = Object.values(ListCurrentNoticesAudience);
const KINDS = Object.values(ListCurrentNoticesKind);
const LOCALES = Object.values(NoticeDTOLocale);

/**
 * Aydınlatma / rıza / kullanım koşulları metinleri (WEB-018). Yürürlükteki sürümler kitle ve dil seçimiyle
 * (`listCurrentNotices`; Go eksikte `all` kitlesine ve yedek dile düşer, kalem bunu söyler). Taslaklar ve geçmiş
 * sürümler Go'da listelenmiyor: yeni taslak kendi sayfasına açılır, eski sürüm kimliğiyle açılır (BE önerisi).
 * Yayın ve emeklilik sürüm sayfasında, açık onaylı ve yeniden doğrulamalı.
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
    const [t, notices] = await Promise.all([
      getTranslations('admin.privacy.notices'),
      readCurrentNotices({ audience, ...(kind ? { kind } : {}) }, locale),
    ]);
    const current = { [AUDIENCE_PARAM]: audience, [LOCALE_PARAM]: locale, [KIND_PARAM]: kind };
    return (
      <main id="main">
        <h1>{t('title')}</h1>
        <p>{t('intro')}</p>
        {canHint(ctx.roles, 'noticeManage') ? (
          <p>
            <Link href={ADMIN_PATHS.newNotice}>{t('newLink')}</Link>
          </p>
        ) : null}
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
          {notices.length === 0 ? <p>{t('empty')}</p> : null}
          <ul>
            {notices.map((n) => (
              <li key={n.notice_version_id}>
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
              </li>
            ))}
          </ul>
        </section>
        <OpenNoticeVersion />
      </main>
    );
  });
}
