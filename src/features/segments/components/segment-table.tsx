import { useFormatter, useTranslations } from 'next-intl';

import { kitleTahmini } from '@/components/koro/grafik/sayi';
import { SayiMetni } from '@/components/koro/grafik/sayi-metni';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowHeader,
} from '@/components/ui/table';
import { Link } from '@/i18n/navigation';
import type { SegmentDTO } from '@/lib/api/generated/model';

/** Kitleler tablosu (WEB-113): ad (ayrıntıya), Go'nun saklı tahmini ("yaklaşık N" / "10’dan az"), son sayım. */
export function SegmentTable({
  items,
  href,
}: {
  items: readonly SegmentDTO[];
  href: (segmentId: string) => string;
}) {
  const t = useTranslations('segments');
  const format = useFormatter();
  return (
    <Table>
      <TableCaption className="sr-only">{t('list.title')}</TableCaption>
      <TableHead>
        <tr>
          <TableHeader scope="col">{t('form.name')}</TableHeader>
          <TableHeader scope="col">{t('summary.estimate')}</TableHeader>
          <TableHeader scope="col">{t('summary.lastCounted')}</TableHeader>
        </tr>
      </TableHead>
      <TableBody>
        {items.map((s) => (
          <TableRow key={s.segment_id}>
            <TableRowHeader>
              <Link href={href(s.segment_id)} className="font-medium">
                {s.name}
              </Link>
            </TableRowHeader>
            <TableCell label={t('summary.estimate')} className="whitespace-nowrap">
              <SayiMetni sayi={kitleTahmini(s.count)} birim="ogrenci" />
            </TableCell>
            <TableCell label={t('summary.lastCounted')}>
              {s.last_counted_at
                ? format.dateTime(new Date(s.last_counted_at), {
                    dateStyle: 'medium',
                    timeZone: 'Europe/Istanbul',
                  })
                : '—'}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
