'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { fieldId } from '@/components/forms/api-form';
import { ikincilClassName } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Link } from '@/i18n/navigation';
import { listSentClubInquiries } from '@/lib/api/generated/endpoints/messaging/messaging';
import type { ClubInquiryDTO } from '@/lib/api/generated/model';
import { useEphemeralRead } from '@/lib/api/ephemeral';
import { okData } from '@/lib/api/http';
import { NO_STORE } from '@/lib/download';
import { orgPanelPaths } from '@/lib/routes';

import { currentInquiry, INQUIRY_PAGE_SIZE, type InquiryAccess, isActive } from '../model';
import { InquiryChip } from './inquiry-chip';
import { INQUIRY_FORM_ID, InquiryForm, type InquiryTarget } from './inquiry-form';

/** `null`: bu hedefe hiç yazılmamış. */
type Current = ClubInquiryDTO | null;

/**
 * Şirketin "Kulübe yaz" bölümü (WEB-189): takvimin etkinlik panelinde ve izleme kaydında. Yalnız yazışma açıkken çizilir
 * (çağıran karar verir). Sırayla: kulübü Koro'da yöneten yoksa nedeni; açık talep varsa durumu ve bağlantısı (ikinci
 * talep açılmaz); kapanmış talep varsa durumu ve "Yeniden yaz"; yoksa düğme. Form yerinde açılır.
 *
 * Talep okunamazsa düğme yine çizilir: tek talep kuralını Go uygular (409'da var olan talep gösterilir). Odak: form
 * açılınca ilk alan, vazgeçince düğme, gönderince talebin bağlantısı; sonucu canlı bölge söyler.
 */
export function WriteToHost({
  orgId,
  host,
  target,
  access,
  onSent,
}: {
  orgId: string;
  host: { kind: 'club' | 'university'; managed: boolean };
  target: InquiryTarget;
  access: InquiryAccess;
  onSent?: () => void;
}) {
  const t = useTranslations('clubInquiries.write');
  if (!host.managed) return <p className={ikincilClassName}>{t(`unmanaged.${host.kind}`)}</p>;
  return (
    <ManagedHost orgId={orgId} kind={host.kind} target={target} access={access} onSent={onSent} />
  );
}

function ManagedHost({
  orgId,
  kind,
  target,
  access,
  onSent,
}: {
  orgId: string;
  kind: 'club' | 'university';
  target: InquiryTarget;
  access: InquiryAccess;
  onSent?: () => void;
}) {
  const t = useTranslations('clubInquiries.write');
  const [writing, setWriting] = useState(false);
  const [result, setResult] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const focusNext = useRef<'field' | 'action'>(undefined);

  const load = async (signal?: AbortSignal): Promise<Current> => {
    const page = okData(
      await listSentClubInquiries(
        orgId,
        { ...target, limit: INQUIRY_PAGE_SIZE },
        { ...(signal ? { signal } : {}), ...NO_STORE },
      ),
    );
    return currentInquiry(page.items, { withoutEvent: 'host_org_id' in target }) ?? null;
  };
  const read = useEphemeralRead<Current>(`inquiry:${Object.values(target)[0]}`, load);

  useEffect(() => {
    const target =
      focusNext.current === 'field'
        ? document.getElementById(fieldId(INQUIRY_FORM_ID, 'topic'))
        : focusNext.current && root.current?.querySelector<HTMLElement>('[data-talep-eylemi]');
    if (!target) return;
    focusNext.current = undefined;
    target.focus();
  }, [writing, read.data]);

  const show = (inquiry: ClubInquiryDTO, message: string) => {
    focusNext.current = 'action';
    read.replace(inquiry);
    setWriting(false);
    setResult(message);
  };

  const current = read.data ?? undefined;
  const active = current && isActive(current.status);
  return (
    <div ref={root} className="flex min-w-0 flex-col items-start gap-3">
      <p role="status" className={result ? 'm-0 panel-govde' : 'sr-only'}>
        {result}
      </p>
      {writing ? (
        <div className="w-full">
          <InquiryForm
            orgId={orgId}
            target={target}
            onCancel={() => {
              focusNext.current = 'action';
              setWriting(false);
            }}
            onSent={(inquiry) => {
              show(inquiry, t('sent'));
              onSent?.();
            }}
            onOpenExists={async () => {
              const existing = await load().catch(() => null);
              if (!existing || !isActive(existing.status)) return false;
              show(existing, t('exists'));
              return true;
            }}
          />
        </div>
      ) : read.isPending ? (
        <div aria-busy="true" className="flex w-full flex-col gap-2">
          <span className="sr-only">{t('loading')}</span>
          <Skeleton className="h-9 w-32" />
        </div>
      ) : (
        <>
          {current ? (
            <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className={ikincilClassName}>{t(active ? 'current' : 'last')}</span>
              <InquiryChip status={current.status} side="company" />
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-3">
            {active ? null : access === 'ready' ? (
              <button
                type="button"
                data-talep-eylemi=""
                onClick={() => {
                  focusNext.current = 'field';
                  setResult('');
                  setWriting(true);
                }}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                {t(current ? 'again' : `action.${kind}`)}
              </button>
            ) : (
              <p className={ikincilClassName}>{t(`access.${access}`)}</p>
            )}
            {current ? (
              <Link
                {...(active ? { 'data-talep-eylemi': '' } : {})}
                prefetch={false}
                href={orgPanelPaths('company', orgId).company.clubInquiry(current.club_inquiry_id)}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                {t('open')}
              </Link>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
