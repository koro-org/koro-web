'use client';

import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { RefreshButton } from '@/components/actions/refresh-button';
import { SectionCard } from '@/components/ui/card';
import { displayText } from '@/features/conversations/model';
import { ExternalLink } from '@/features/public/components/external-link';
import type { DroppedLogoDTO, ReportedOrgDTO } from '@/lib/api/generated/model';
import { isDownloadUrl } from '@/lib/download';

import { changedOrgProfileFields, type OrgProfileField } from '../model';
import { ComparisonColumns, ComparisonFields, PlainText, plainOrNone } from './report-comparison';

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
  const snapshot = org.reported_snapshot;
  const dropped = org.dropped_logos ?? [];
  const snapshotLogo = usableUrl(snapshot?.logo_url);
  const currentLogo = usableUrl(org.logo_url);
  const changed = snapshot ? changedOrgProfileFields(snapshot, org) : new Set<OrgProfileField>();
  const anyUrl = snapshotLogo || currentLogo || dropped.some((logo) => usableUrl(logo.url));
  return (
    <>
      <p>{t('linksAsText')}</p>
      <ComparisonColumns
        id="admin-report-org"
        snapshotTitle={t('snapshotTitle')}
        currentTitle={t('currentTitle')}
        noSnapshot={t('noSnapshot')}
        takenAt={snapshot?.taken_at}
        snapshot={
          snapshot ? (
            <ProfileFields
              profile={snapshot}
              logo={
                snapshotLogo ? (
                  <ExternalLink href={snapshotLogo}>{t('openSnapshotLogo')}</ExternalLink>
                ) : snapshot.logo_file_id ? (
                  t('logoGone')
                ) : undefined
              }
            />
          ) : null
        }
        current={
          <ProfileFields
            profile={org}
            changed={changed}
            logo={
              currentLogo ? (
                <ExternalLink href={currentLogo}>{t('openCurrentLogo')}</ExternalLink>
              ) : org.logo_file_id ? (
                tMedia('noUrl')
              ) : undefined
            }
          />
        }
      />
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

function ProfileFields({
  profile,
  logo,
  changed,
}: {
  profile: ProfileView;
  logo?: ReactNode;
  changed?: ReadonlySet<OrgProfileField>;
}) {
  const t = useTranslations('admin.moderation.report.orgProfile');
  const row = (field: OrgProfileField, value: ReactNode) => ({
    key: field,
    label: t(`fields.${field}`),
    value,
    changed: changed?.has(field),
  });
  const links = Object.entries(profile.social_links ?? {}).sort(([a], [b]) => a.localeCompare(b));
  return (
    <ComparisonFields
      rows={[
        row('name', <PlainText text={profile.name} />),
        row('description', plainOrNone(profile.description)),
        row('website_url', plainOrNone(profile.website_url)),
        row(
          'social_links',
          links.length > 0 ? (
            <ul className="m-0 list-none p-0">
              {links.map(([network, url]) => (
                <li key={network}>
                  {displayText(network)}: <PlainText text={url} />
                </li>
              ))}
            </ul>
          ) : undefined,
        ),
        row('logo', logo),
      ]}
    />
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
