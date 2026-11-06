'use client';

import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { RefreshButton } from '@/components/actions/refresh-button';
import { Badge } from '@/components/ui/badge';
import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { displayText } from '@/features/conversations/model';
import { ExternalLink } from '@/features/public/components/external-link';
import type { DroppedLogoDTO, ReportedOrgDTO } from '@/lib/api/generated/model';
import { isDownloadUrl } from '@/lib/download';

import { changedOrgProfileFields, type OrgProfileField } from '../model';

type ProfileView = {
  name: string;
  description?: string;
  website_url?: string;
  social_links?: Readonly<Record<string, string>>;
};

const usableUrl = (url: string | undefined) => (url && isDownloadUrl(url) ? url : undefined);

/**
 * Kuruluş şikâyetinde moderatörün gördüğü profil (BE-180, `adminGetReport`): şikâyet anındaki kopya (`reported_snapshot`)
 * güncel profille yan yana, değişen alan işaretli; şikâyet açıkken değiştirilen logolar (`dropped_logos`) ayrı bölümde.
 * BE-180 öncesi şikâyette kopya yoktur. Web sitesi ve sosyal bağlantılar şikâyet konusu olabilir: bağlantı yapılmaz,
 * düz metindir (`displayText` + `dir="auto"`). Logo sayfaya gömülmez (`PostMediaList` gibi); ≤ 5 dk'lık imzalı adres
 * yeni sekmede açılır ve yalnız sayfa yeniden okunarak tazelenir (`RefreshButton`).
 */
export function ReportedOrgProfile({ org }: { org: ReportedOrgDTO }) {
  const t = useTranslations('admin.moderation.report.orgProfile');
  const tReport = useTranslations('admin.moderation.report');
  const tMedia = useTranslations('admin.moderation.media');
  const format = useFormatter();
  const snapshot = org.reported_snapshot;
  const dropped = org.dropped_logos ?? [];
  const snapshotLogo = usableUrl(snapshot?.logo_url);
  const currentLogo = usableUrl(org.logo_url);
  const changed = snapshot ? changedOrgProfileFields(snapshot, org) : new Set<OrgProfileField>();
  const anyUrl = snapshotLogo || currentLogo || dropped.some((logo) => usableUrl(logo.url));
  return (
    <>
      <p>{t('linksAsText')}</p>
      <div className="grid grid-cols-1 gap-x-4 md:grid-cols-2">
        <SectionCard aria-labelledby="admin-report-org-snapshot-title">
          <h3 id="admin-report-org-snapshot-title">{t('snapshotTitle')}</h3>
          {snapshot ? (
            <>
              <p>
                {t('takenAt')}{' '}
                <time dateTime={snapshot.taken_at}>
                  {format.dateTime(new Date(snapshot.taken_at), {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </time>
              </p>
              <ProfileFields
                profile={snapshot}
                logo={
                  snapshotLogo ? (
                    <ExternalLink href={snapshotLogo}>{t('openSnapshotLogo')}</ExternalLink>
                  ) : (
                    t(snapshot.logo_file_id ? 'logoGone' : 'none')
                  )
                }
              />
            </>
          ) : (
            <p>{t('noSnapshot')}</p>
          )}
        </SectionCard>
        <SectionCard aria-labelledby="admin-report-org-current-title">
          <h3 id="admin-report-org-current-title">{t('currentTitle')}</h3>
          <ProfileFields
            profile={org}
            changed={changed}
            logo={
              currentLogo ? (
                <ExternalLink href={currentLogo}>{t('openCurrentLogo')}</ExternalLink>
              ) : org.logo_file_id ? (
                tMedia('noUrl')
              ) : (
                t('none')
              )
            }
          />
        </SectionCard>
      </div>
      {dropped.length > 0 ? <DroppedLogos logos={dropped} /> : null}
      {anyUrl ? (
        <p>
          {t('logoUrlsExpire')}{' '}
          <RefreshButton pendingLabel={tReport('refreshingMedia')}>
            {tReport('refreshMedia')}
          </RefreshButton>
        </p>
      ) : null}
    </>
  );
}

/** İki sütun da aynı satırları aynı sırayla gösterir: boş alan da görünür ki karşılaştırma kaymasın. */
function ProfileFields({
  profile,
  logo,
  changed,
}: {
  profile: ProfileView;
  logo: ReactNode;
  changed?: ReadonlySet<OrgProfileField>;
}) {
  const t = useTranslations('admin.moderation.report.orgProfile');
  const term = (field: OrgProfileField) => (
    <dt>
      {t(`fields.${field}`)}
      {changed?.has(field) ? (
        <>
          {' '}
          <Badge variant="warning">{t('changed')}</Badge>
        </>
      ) : null}
    </dt>
  );
  const links = Object.entries(profile.social_links ?? {}).sort(([a], [b]) => a.localeCompare(b));
  return (
    <DescriptionList className="sm:grid-cols-1 sm:[&_dd]:mb-2">
      {term('name')}
      <dd>
        <PlainText text={profile.name} />
      </dd>
      {term('description')}
      <dd>{profile.description ? <PlainText text={profile.description} /> : t('none')}</dd>
      {term('website_url')}
      <dd>{profile.website_url ? <PlainText text={profile.website_url} /> : t('none')}</dd>
      {term('social_links')}
      <dd>
        {links.length > 0 ? (
          <ul className="m-0 list-none p-0">
            {links.map(([network, url]) => (
              <li key={network}>
                {displayText(network)}: <PlainText text={url} />
              </li>
            ))}
          </ul>
        ) : (
          t('none')
        )}
      </dd>
      {term('logo')}
      <dd>{logo}</dd>
    </DescriptionList>
  );
}

function PlainText({ text }: { text: string }) {
  return (
    <span dir="auto" className="[overflow-wrap:anywhere] whitespace-pre-wrap">
      {displayText(text)}
    </span>
  );
}

function DroppedLogos({ logos }: { logos: readonly DroppedLogoDTO[] }) {
  const t = useTranslations('admin.moderation.report.orgProfile');
  const tMedia = useTranslations('admin.moderation.media');
  const format = useFormatter();
  return (
    <SectionCard aria-labelledby="admin-report-org-dropped-title">
      <h3 id="admin-report-org-dropped-title">{t('droppedLogos')}</h3>
      <p>{t('droppedLogosIntro')}</p>
      <ul aria-labelledby="admin-report-org-dropped-title">
        {logos.map((logo, i) => {
          const url = usableUrl(logo.url);
          return (
            <li key={logo.file_id}>
              {t('droppedLogo', { n: i + 1 })}
              {' · '}
              {t('droppedAt')}{' '}
              <time dateTime={logo.dropped_at}>
                {format.dateTime(new Date(logo.dropped_at), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </time>
              {' · '}
              {url ? (
                <ExternalLink href={url}>{t('openDroppedLogo', { n: i + 1 })}</ExternalLink>
              ) : (
                tMedia('noUrl')
              )}
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}
