'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useMemo, useRef, useState } from 'react';

import { ApiForm } from '@/components/forms/api-form';
import { RadioGroup, SubmitButton } from '@/components/forms/fields';
import { ResultPanel } from '@/components/forms/result-panel';
import { useStepUpGuard } from '@/components/forms/step-up';
import { LoadMore } from '@/components/load-more';
import { Button } from '@/components/ui/button';
import {
  createDataTableColumnHelper,
  DataTable,
  type DataTableColumnDef,
} from '@/components/ui/data-table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { STATUS_PARAM } from '@/features/org/list';
import { Link, useRouter } from '@/i18n/navigation';
import {
  adminListSocialOptOuts,
  adminWithdrawSocialOptOut,
} from '@/lib/api/generated/endpoints/ingest/ingest';
import type {
  AdminListSocialOptOutsParams,
  SocialOptOutItemDTO,
  SocialOptOutList,
  SocialOptOutWithdrawalDTO,
} from '@/lib/api/generated/model';
import { AdminWithdrawSocialOptOutBody } from '@/lib/api/generated/zod/ingest/ingest.zod';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { ApiError, okData } from '@/lib/api/http';
import { FormMessageError } from '@/lib/forms/problem-fields';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { ADMIN_PATHS } from '@/lib/routes';

import { DateTime } from '../../components/date-time';
import { ADMIN_PAGE_SIZE } from '../../list';
import { queueTabHref } from '../list';

const col = createDataTableColumnHelper<SocialOptOutItemDTO>();
const schema = AdminWithdrawSocialOptOutBody.pick({ reason: true });
const REASONS = schema.shape.reason.options;

/**
 * Çıkış listesi (`adminListSocialOptOuts`, pad; WEB-135, BE-253), en yeni önce: hesap, platform, tarih, tuttuğu kaynak
 * sayısı. `sources: 0` → "adı denetle" (hiç kaynak olmadı ya da ad yanlış yazıldı). Satırda "Geri al"
 * (`WithdrawDialog`); sonuç listenin üstünde, çünkü satır düşer. Hesap adı yalnız yanıtta ve istek gövdesinde: adrese
 * ve öğe kimliklerine yazılmaz, devam imleci de adreste değil.
 */
export function OptOutList({
  params,
  first,
  empty,
}: {
  params: AdminListSocialOptOutsParams;
  first: SocialOptOutList;
  empty: ReactNode;
}) {
  const t = useTranslations('admin.ingest.optOuts');
  const tPlatform = useTranslations('admin.ingest.optOut.platforms');
  const router = useRouter();
  const pages = useCursorPages<SocialOptOutItemDTO>(first, (cursor) =>
    adminListSocialOptOuts({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  const [target, setTarget] = useState<SocialOptOutItemDTO>();
  const [result, setResult] = useState<SocialOptOutWithdrawalDTO>();
  const opener = useRef<HTMLButtonElement>(null);
  const resultBox = useRef<HTMLDivElement>(null);

  // Sabit sütunlar: her çizimde yeni hücre bileşeni satır düğmesini yeniden kurar, pencere kapanınca odak kaybolur.
  const columns = useMemo<DataTableColumnDef<SocialOptOutItemDTO>[]>(
    () => [
      col.accessor('handle', {
        header: t('columns.handle'),
        meta: { rowHeader: true },
        cell: (c) => <span className="break-all">{c.getValue()}</span>,
      }),
      col.accessor('platform', {
        header: t('columns.platform'),
        cell: (c) => tPlatform(c.getValue()),
      }),
      col.accessor('created_at', {
        header: t('columns.createdAt'),
        cell: (c) => <DateTime iso={c.getValue()} />,
      }),
      col.accessor('sources', {
        header: t('columns.sources'),
        cell: (c) =>
          c.getValue() > 0 ? <span className="tabular-nums">{c.getValue()}</span> : t('noSource'),
      }),
      col.display({
        id: 'withdraw',
        header: t('columns.action'),
        meta: { label: t('columns.action'), align: 'end' },
        cell: (c) => {
          const item = c.row.original;
          return (
            <Button
              variant="outline"
              size="sm"
              onClick={(event) => {
                opener.current = event.currentTarget;
                setResult(undefined);
                setTarget(item);
              }}
            >
              {t('withdraw.open')}
              <span className="sr-only">
                {t('withdraw.openFor', { platform: tPlatform(item.platform), handle: item.handle })}
              </span>
            </Button>
          );
        },
      }),
    ],
    [t, tPlatform],
  );

  return (
    <>
      {result ? (
        <div ref={resultBox}>
          <ResultPanel title={t('result.title')}>
            <p className="my-1 text-sm font-medium break-words">
              {tPlatform(result.platform)} · {result.handle}
            </p>
            <p className="my-1 text-sm">
              {t('result.sources', { sources: result.sources_paused })}
            </p>
            <p className="my-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {result.sources_paused > 0 ? (
                <Link
                  href={{
                    pathname: ADMIN_PATHS.ingestSources,
                    query: { [STATUS_PARAM]: 'paused' },
                  }}
                >
                  {t('result.sourcesLink')}
                </Link>
              ) : null}
              <Link href={queueTabHref('hidden')}>{t('result.eventsLink')}</Link>
            </p>
          </ResultPanel>
        </div>
      ) : null}
      <DataTable
        caption={t('caption')}
        captionHidden
        columns={columns}
        data={pages.items}
        getRowId={(item) => `${item.platform}:${item.handle}`}
        rowLabel={(item) => item.handle}
        columnToggle={false}
        empty={empty}
      />
      <LoadMore pages={pages} />
      <Dialog open={target !== undefined} onOpenChange={(open) => !open && setTarget(undefined)}>
        {target ? (
          <DialogContent
            // Pencereyi satırdaki düğme açar; geri alınınca satır düşer, odak sonuca geçer.
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              (resultBox.current?.querySelector('h2') ?? opener.current)?.focus();
            }}
          >
            <WithdrawForm
              item={target}
              onCancel={() => setTarget(undefined)}
              onDone={(done) => {
                setResult(done);
                setTarget(undefined);
                router.refresh();
              }}
              onGone={() => router.refresh()}
            />
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  );
}

/**
 * Çıkışı geri al (`adminWithdrawSocialOptOut`): kayıt silinir, gerekçe zorunlu. Go hiçbir şeyi kendiliğinden açmaz:
 * kaynaklar duraklatılmış (`optout` → `admin`), etkinlikler gizli kalır; pencere bunu gönderimden önce söyler. 404 =
 * kayıt bu arada geri alınmış (liste yenilenir).
 */
function WithdrawForm({
  item,
  onCancel,
  onDone,
  onGone,
}: {
  item: SocialOptOutItemDTO;
  onCancel: () => void;
  onDone: (result: SocialOptOutWithdrawalDTO) => void;
  onGone: () => void;
}) {
  const t = useTranslations('admin.ingest.optOuts.withdraw');
  const tPlatform = useTranslations('admin.ingest.optOut.platforms');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(schema, {});
  return (
    <>
      <DialogHeader>
        <DialogTitle className="break-words">{t('title', { handle: item.handle })}</DialogTitle>
        <DialogDescription>
          {t('description', { platform: tPlatform(item.platform) })}
        </DialogDescription>
      </DialogHeader>
      <ul className="m-0 flex list-disc flex-col gap-1 ps-5 text-sm">
        <li>{t('sources')}</li>
        <li>{t('events')}</li>
        <li>{t('again')}</li>
      </ul>
      <ApiForm
        id="ingest-opt-out-withdraw"
        form={form}
        labels={{ reason: t('reason') }}
        submit={({ reason }) =>
          guard(async () => {
            const body = { platform: item.platform, handle: item.handle, reason };
            try {
              return okData(
                await adminWithdrawSocialOptOut(body, { headers: idempotency.headers(body) }),
              );
            } catch (error) {
              if (!(error instanceof ApiError) || error.status !== 404) throw error;
              onGone();
              throw new FormMessageError('admin.ingest.optOuts.withdraw.notFound');
            }
          })
        }
        onSuccess={onDone}
      >
        <RadioGroup
          name="reason"
          options={REASONS.map((value) => ({ value, label: t(`reasons.${value}`) }))}
          required
        />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            {t('cancel')}
          </Button>
          <SubmitButton>{t('submit')}</SubmitButton>
        </DialogFooter>
      </ApiForm>
    </>
  );
}
