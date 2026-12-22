'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useRef } from 'react';

import { ActionButton } from '@/components/actions/action-button';
import { Amblem } from '@/components/koro/kulup-karti';
import { baglantiClassName, ikincilClassName } from '@/components/koro/panel/sayfa';
import { LoadMore } from '@/components/load-more';
import { toast } from '@/components/ui/toast';
import { publicMediaUrl } from '@/features/public/media';
import { orgPath } from '@/features/public/paths';
import { Link, useRouter } from '@/i18n/navigation';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import {
  listClubInquiryBlocks,
  unblockClubInquiryCompany,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import type { ClubInquiryBlockDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { NO_STORE } from '@/lib/download';
import { cn } from '@/lib/utils';

import { INQUIRY_PAGE_SIZE } from '../model';

/**
 * Kulübün ya da üniversitenin talep almadığı şirketler (WEB-203; BE-292 `listClubInquiryBlocks`), yeniden eskiye.
 * Yeniden açmak geri alınabilir bir iştir, onay sorulmaz; satır kalkınca odak listenin başına gider, sonucu bildirim
 * söyler. Kapanmış talepler geri gelmez.
 */
export function BlockedCompanies({
  orgId,
  first,
  mediaOrigin,
}: {
  orgId: string;
  first: CursorPage<ClubInquiryBlockDTO>;
  mediaOrigin?: string;
}) {
  const t = useTranslations('clubInquiries');
  const format = useFormatter();
  const router = useRouter();
  const list = useRef<HTMLUListElement>(null);
  const pages = useCursorPages(first, (cursor) =>
    listClubInquiryBlocks(orgId, { limit: INQUIRY_PAGE_SIZE, cursor }, NO_STORE),
  );
  return (
    <>
      <ul
        ref={list}
        tabIndex={-1}
        aria-label={t('blocks.title')}
        className="m-0 flex list-none flex-col gap-2 p-0 outline-none"
      >
        {pages.items.map(({ company, created_at }) => {
          const href = orgPath(company.kind, company.slug);
          return (
            <li
              key={company.org_id}
              className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl px-4 py-3 ring-1 ring-border ring-inset"
            >
              <Amblem
                name={company.name}
                seed={company.org_id}
                logoUrl={publicMediaUrl(company.logo_public_url, mediaOrigin)}
                size="sm"
              />
              <span className="flex min-w-40 flex-1 flex-col gap-0.5 break-words">
                {href ? (
                  <Link href={href} className={cn(baglantiClassName, 'w-fit')}>
                    {company.name}
                  </Link>
                ) : (
                  <span className="font-semibold">{company.name}</span>
                )}
                <time dateTime={created_at} className={ikincilClassName}>
                  {t('blocks.since', {
                    date: format.dateTime(new Date(created_at), { dateStyle: 'long' }),
                  })}
                </time>
              </span>
              <ActionButton
                appearance={{ variant: 'secondary', size: 'sm' }}
                run={async () => okData(await unblockClubInquiryCompany(orgId, company.org_id))}
                onDone={() => {
                  toast.success(t('thread.unblocked', { name: company.name }));
                  list.current?.focus();
                  router.refresh();
                }}
              >
                {t('thread.unblock')}
              </ActionButton>
            </li>
          );
        })}
      </ul>
      <LoadMore pages={pages} />
    </>
  );
}
