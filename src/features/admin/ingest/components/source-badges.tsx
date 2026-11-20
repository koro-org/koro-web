'use client';

import { useTranslations } from 'next-intl';

import { Badge } from '@/components/ui/badge';

import { type SourceBadge, sourceBadges } from '../list';

/** Kaynağın durum rozetleri (`sourceBadges`; metin durumu söyler, renk yalnız destek). */
export function SourceBadges({ source }: { source: Parameters<typeof sourceBadges>[0] }) {
  const t = useTranslations('admin.ingest.badges');
  const tReasons = useTranslations('admin.ingest.pausedReasons');
  const text = (b: SourceBadge): string => {
    switch (b.key) {
      case 'enabled':
      case 'disabled':
        return t(b.key);
      case 'paused':
        return t('paused', {
          reason: tReasons.has(b.reason as never) ? tReasons(b.reason as never) : b.reason,
        });
      case 'failures':
        return t('failures', { count: b.count });
      case 'zeroYield':
        return t('zeroYield', { count: b.count });
      case 'lastError':
        return t('lastError', { code: b.code });
    }
  };
  const variant = (b: SourceBadge) =>
    b.key === 'enabled' ? 'success' : b.key === 'disabled' ? 'outline' : 'warning';
  return (
    <span className="inline-flex flex-wrap gap-1">
      {sourceBadges(source).map((b) => (
        <Badge key={b.key} variant={variant(b)} className="max-w-full whitespace-normal break-all">
          {text(b)}
        </Badge>
      ))}
    </span>
  );
}
