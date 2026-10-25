'use client';

import { useTranslations } from 'next-intl';

import { QueryStatus } from '@/components/actions/query-status';
import { useGetNoticeVersion } from '@/lib/api/generated/endpoints/consent/consent';
import { okData } from '@/lib/api/http';

import { NoticeText } from './notice-text';

/** Yürürlükteki kullanım koşullarının metni (salt okunur; `getNoticeVersion`, public). */
export function TermsDocument({ noticeVersionId }: { noticeVersionId: string }) {
  const t = useTranslations('terms.page');
  const notice = useGetNoticeVersion(noticeVersionId, { query: { select: okData } });
  if (!notice.data) return <QueryStatus query={notice} loading={t('loading')} />;
  return <NoticeText notice={notice.data} summary={t('text', { version: notice.data.version })} />;
}
