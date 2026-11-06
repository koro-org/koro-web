'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { Fragment, type ReactNode } from 'react';

import { Badge } from '@/components/ui/badge';
import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { displayText } from '@/features/conversations/model';

/**
 * Şikâyet anındaki kopya ile güncel hâlin karşılaştırması (kuruluş BE-180, gönderi BE-160): iki sütun, değişen alan
 * rozeti, kopya yoksa dürüst boş durum. İçeriğin ne olduğunu çağıran bilir; değişen alan hesabı `model.ts`'te.
 */
export type ComparisonRow = {
  key: string;
  label: string;
  /** Boş (`undefined`) = o anda bu alan yoktu; "Yok" yazılır. */
  value?: ReactNode;
  changed?: boolean;
};

export function ComparisonColumns({
  id,
  snapshotTitle,
  currentTitle,
  noSnapshot,
  takenAt,
  snapshot,
  current,
  currentNote,
}: {
  /** Başlık kimliklerinin öneki; sayfada tekil. */
  id: string;
  snapshotTitle: string;
  currentTitle: string;
  noSnapshot: string;
  /** Kopya yoksa boş. */
  takenAt?: string;
  snapshot?: ReactNode;
  current: ReactNode;
  currentNote?: ReactNode;
}) {
  const t = useTranslations('admin.moderation.report.comparison');
  const format = useFormatter();
  return (
    <div className="grid grid-cols-1 gap-x-4 md:grid-cols-2">
      <SectionCard aria-labelledby={`${id}-snapshot-title`}>
        <h3 id={`${id}-snapshot-title`}>{snapshotTitle}</h3>
        {takenAt ? (
          <>
            <p>
              {t('takenAt')}{' '}
              <time dateTime={takenAt}>
                {format.dateTime(new Date(takenAt), { dateStyle: 'medium', timeStyle: 'short' })}
              </time>
            </p>
            {snapshot}
          </>
        ) : (
          <p>{noSnapshot}</p>
        )}
      </SectionCard>
      <SectionCard aria-labelledby={`${id}-current-title`}>
        <h3 id={`${id}-current-title`}>{currentTitle}</h3>
        {currentNote}
        {current}
      </SectionCard>
    </div>
  );
}

/** İki sütun da aynı satırları aynı sırayla gösterir: boş alan da görünür ki karşılaştırma kaymasın. */
export function ComparisonFields({ rows }: { rows: readonly ComparisonRow[] }) {
  const t = useTranslations('admin.moderation.report.comparison');
  return (
    <DescriptionList className="sm:grid-cols-1 sm:[&_dd]:mb-2">
      {rows.map((row) => (
        <Fragment key={row.key}>
          <dt>
            {row.label}
            {row.changed ? (
              <>
                {' '}
                <Badge variant="warning">{t('changed')}</Badge>
              </>
            ) : null}
          </dt>
          <dd>{row.value ?? t('none')}</dd>
        </Fragment>
      ))}
    </DescriptionList>
  );
}

/** Şikâyet konusu metin: bağlantı ya da biçim olmaz, yön karakteri zararsızlaştırılır. */
export function PlainText({ text }: { text: string }) {
  return (
    <span dir="auto" className="[overflow-wrap:anywhere] whitespace-pre-wrap">
      {displayText(text)}
    </span>
  );
}

/** Boş metin satırı "Yok" olsun diye. */
export const plainOrNone = (text: string | undefined) =>
  text ? <PlainText text={text} /> : undefined;
