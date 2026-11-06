'use client';

import { useTranslations } from 'next-intl';

import { Badge } from '@/components/ui/badge';
import type { ReportedPostDTO, ReportedSnapshotDTO } from '@/lib/api/generated/model';

import { useEnumLabel } from '../../components/use-enum-label';
import { changedPostContentFields, editedAfterSnapshot, type PostContentField } from '../model';
import {
  ComparisonColumns,
  ComparisonFields,
  plainOrNone,
  type ComparisonRow,
} from './report-comparison';

type PostContent = Pick<ReportedSnapshotDTO, 'title' | 'body_text' | 'event_id' | 'opportunity'>;

/**
 * Gönderi şikâyetinde moderatörün gördüğü içerik (BE-160, `adminGetReport`): şikâyet anındaki kopya (`reported_snapshot`)
 * güncel gönderiyle yan yana, değişen alan işaretli. BE-160 öncesi şikâyette kopya yoktur; güncel metin şikâyet edilen
 * metinmiş gibi gösterilmez. Metin düz gösterilir; fırsatın dış bağlantısı şikâyet konusu olabilir, tıklanamaz. Görseller
 * ayrı bölümde (`ReportedPostMedia`, BE-158). Etkinlik yalnız kimliğiyle: sözleşme başka bilgi vermez.
 */
export function ReportedPostContent({ post }: { post: ReportedPostDTO }) {
  const t = useTranslations('admin.moderation.report.postContent');
  const snapshot = post.reported_snapshot;
  const changed = snapshot ? changedPostContentFields(snapshot, post) : new Set<PostContentField>();
  const withEvent = Boolean(post.event_id || snapshot?.event_id);
  const withOpportunity = Boolean(post.opportunity || snapshot?.opportunity);
  const shape = { withEvent, withOpportunity };
  return (
    <>
      {withOpportunity ? <p>{t('linksAsText')}</p> : null}
      <ComparisonColumns
        id="admin-report-post-content"
        snapshotTitle={t('snapshotTitle')}
        currentTitle={t('currentTitle')}
        noSnapshot={t('noSnapshot')}
        takenAt={snapshot?.taken_at}
        snapshot={snapshot ? <PostContentFields content={snapshot} {...shape} /> : null}
        current={<PostContentFields content={post} changed={changed} {...shape} />}
        currentNote={
          snapshot && editedAfterSnapshot(post, snapshot) ? (
            <p>
              <Badge variant="warning">{t('editedAfterReport')}</Badge>
            </p>
          ) : null
        }
      />
    </>
  );
}

function PostContentFields({
  content,
  changed,
  withEvent,
  withOpportunity,
}: {
  content: PostContent;
  /** Rozet yalnız güncel sütunda. */
  changed?: ReadonlySet<PostContentField>;
  withEvent: boolean;
  withOpportunity: boolean;
}) {
  const t = useTranslations('admin.moderation.report.postContent');
  const tForm = useTranslations('postsManage.form');
  const label = useEnumLabel();
  const o = content.opportunity;
  const row = (field: PostContentField, value: ComparisonRow['value']): ComparisonRow => ({
    key: field,
    label: t(`fields.${field}`),
    value,
    changed: changed?.has(field),
  });
  const years = [...(o?.eligible_years ?? [])].sort((a, b) => a - b);
  const rows = [
    row('title', plainOrNone(content.title)),
    row('body_text', plainOrNone(content.body_text)),
    ...(withEvent ? [row('event_id', plainOrNone(content.event_id))] : []),
    ...(withOpportunity
      ? [
          row('type', o ? label('feed.opportunityTypes', o.type) : undefined),
          row('apply_via', o ? label('postsManage.form.applyVias', o.apply_via) : undefined),
          row('external_url', plainOrNone(o?.external_url)),
          row(
            'deadline',
            o?.deadline ? <time dateTime={o.deadline}>{o.deadline}</time> : undefined,
          ),
          row('city', plainOrNone(o?.city)),
          row('work_mode', o?.work_mode ? label('feed.workModes', o.work_mode) : undefined),
          row(
            'eligible_years',
            years.length > 0 ? years.map((year) => tForm('year', { year })).join(', ') : undefined,
          ),
        ]
      : []),
  ];
  return <ComparisonFields rows={rows} />;
}
