'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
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
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import { listEventRegistrations } from '@/lib/api/generated/endpoints/events/events';
import type { ListEventRegistrationsStatusItem } from '@/lib/api/generated/model';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { orgPanelPaths, type PanelKind } from '@/lib/routes';

import { type RegistrationRow, toRegistrationRow } from '../registrations';

/**
 * Etkinliğin kayıtları (`listEventRegistrations`, yeniler önce; WEB-010). Go her listeyi denetim kaydına yazar; özel
 * nitelikli yanıtlar listede hiç yoktur. Satırlar `toRegistrationRow` ile azaltılır (yanıt yok); devam sayfaları ham
 * istekle, bileşen belleğinde (sorgu önbelleği yok, imleç URL'de değil).
 */
export function RegistrationListView({
  orgId,
  kind,
  eventId,
  status,
  first,
}: {
  orgId: string;
  kind: PanelKind;
  eventId: string;
  status?: ListEventRegistrationsStatusItem;
  first: CursorPage<RegistrationRow>;
}) {
  const t = useTranslations('eventsManage.registrations');
  const tStatus = useTranslations('myEvents.statuses');
  const format = useFormatter();
  const pages = useCursorPages(first, async (cursor) => {
    const page = okData(
      await listEventRegistrations(eventId, {
        limit: ORG_PAGE_SIZE,
        cursor,
        sort: '-created_at',
        ...(status ? { status: [status] } : {}),
      }),
    );
    return {
      status: 200,
      data: { items: page.items.map(toRegistrationRow), next_cursor: page.next_cursor },
    };
  });
  if (pages.items.length === 0) return <EmptyState title={t('empty')} />;
  const paths = orgPanelPaths(kind, orgId).event(eventId);
  return (
    <>
      <Table>
        <TableCaption>{t('caption')}</TableCaption>
        <TableHead>
          <tr>
            <TableHeader>{t('name')}</TableHeader>
            <TableHeader>{t('university')}</TableHeader>
            <TableHeader>{t('status')}</TableHeader>
            <TableHeader>{t('createdAt')}</TableHeader>
          </tr>
        </TableHead>
        <TableBody>
          {pages.items.map((r) => (
            <TableRow key={r.registrationId}>
              <TableRowHeader>
                <Link href={paths.registration(r.registrationId)}>{r.name}</Link>
              </TableRowHeader>
              <TableCell label={t('university')}>{r.university ?? ''}</TableCell>
              <TableCell label={t('status')}>
                <Badge variant={statusBadgeVariant(r.status)} className="panel:whitespace-nowrap">
                  {tStatus(r.status)}
                </Badge>
              </TableCell>
              <TableCell label={t('createdAt')} className="md:whitespace-nowrap">
                <time dateTime={r.createdAt}>
                  {format.dateTime(new Date(r.createdAt), {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                </time>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <LoadMore pages={pages} />
    </>
  );
}
