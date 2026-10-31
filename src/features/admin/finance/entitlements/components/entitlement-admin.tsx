'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { z } from 'zod';

import { SelectField, TextAreaField, TextField } from '@/components/forms/fields';
import { LoadMore } from '@/components/load-more';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { fromZonedInput } from '@/features/events-manage/datetime';
import { DEFAULT_EVENT_TIMEZONE } from '@/features/events-manage/event-form-model';
import { Link, useRouter } from '@/i18n/navigation';
import {
  adminGrantEntitlement,
  adminRevokeEntitlement,
  listOrgEntitlements,
} from '@/lib/api/generated/endpoints/entitlements/entitlements';
import type { EntitlementDTO } from '@/lib/api/generated/model';
import {
  AdminGrantEntitlementBody,
  AdminRevokeEntitlementBody,
} from '@/lib/api/generated/zod/entitlements/entitlements.zod';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';
import { ADMIN_PATHS } from '@/lib/routes';

import { DateTime } from '../../../components/date-time';
import { ADMIN_PAGE_SIZE } from '../../../list';
import { StepAction, StepForm } from '../../components/step-action';

/**
 * Şirketin hakları (03 §5.11 `entitlements.entitlement.*` pad + fin; WEB-017; WEB-015'ten devralınan
 * `adminGrantEntitlement`). Liste `listOrgEntitlements` (ilk sayfa sunucuda, devamı ham istekle); sayılar Go'nun.
 *
 * - **Hak verme** (`Idempotency-Key` zorunlu): çevrim dışı satılan paket (`admin_grant`) ya da promosyon (`promo`);
 *   hemen etkin, [başlangıç, bitiş) aralığında kullanılır (en çok üç yıl). Tür (kota/erişim) sözleşmeye göre seçilir:
 *   keşif erişimi `access`, diğerleri `quota` (Go denetler). Zamanlar Türkiye saatiyle.
 * - **Geri alma** (gerekçe; geri alınamaz): kullanılmış birimler kullanılmış kalır. Siparişle alınmış hak iadesiz
 *   alınır: Go `order_refund_not_started` uyarısı döndürürse iade ayrıca başlatılmalıdır (iade bekleyen para listesi).
 */
const G = AdminGrantEntitlementBody.shape;
const R = AdminRevokeEntitlementBody.shape;
const TZ = DEFAULT_EVENT_TIMEZONE;
const FEATURES = G.feature.options;
const KINDS = G.kind.options;
const SOURCES = G.source_type.options;

export function AdminEntitlementList({
  orgId,
  first,
  canManage,
}: {
  orgId: string;
  first: CursorPage<EntitlementDTO>;
  canManage: boolean;
}) {
  const t = useTranslations('admin.finance.entitlements');
  const te = useTranslations('entitlements');
  const router = useRouter();
  const [notice, setNotice] = useState<ReactNode>();
  const pages = useCursorPages<EntitlementDTO>(first, (cursor) =>
    listOrgEntitlements(orgId, { limit: ADMIN_PAGE_SIZE, cursor }),
  );
  return (
    <>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      {pages.items.length === 0 ? <p>{te('empty')}</p> : null}
      <CardList>
        {pages.items.map((e) => (
          <CardListItem key={e.entitlement_id}>
            <article aria-labelledby={`entitlement-${e.entitlement_id}`}>
              <h3 id={`entitlement-${e.entitlement_id}`}>
                {te(`features.${e.feature}`)} · {te(`statuses.${e.status}`)}
              </h3>
              <p>
                {e.kind === 'quota' && e.quantity_total !== undefined
                  ? te('used', { used: e.quantity_used, total: e.quantity_total })
                  : te('access')}
                {' · '}
                {te(`sources.${e.source_type}`)}
                {' · '}
                <DateTime iso={e.valid_from} /> – <DateTime iso={e.valid_to} />
              </p>
              {canManage && (e.status === 'active' || e.status === 'pending') ? (
                <StepAction
                  id={`entitlement-${e.entitlement_id}-revoke`}
                  label={t('revoke')}
                  warning={{ text: t('revokeWarning'), ack: t('ack') }}
                  schema={z.object({ reason: R.reason })}
                  defaults={{ reason: '' }}
                  labels={{ reason: t('reason') }}
                  run={async (body, keyFor) =>
                    okData(
                      await adminRevokeEntitlement(e.entitlement_id, body, {
                        headers: keyFor(body),
                      }),
                    )
                  }
                  onDone={(result) => {
                    setNotice(
                      result.warning === 'order_refund_not_started' ? (
                        <>
                          {t('revokedNoRefund')}{' '}
                          <Link href={ADMIN_PATHS.finance.refunds}>{t('refundsLink')}</Link>
                        </>
                      ) : (
                        t('revoked')
                      ),
                    );
                    router.refresh();
                  }}
                >
                  <TextAreaField name="reason" hint={t('reasonHint')} rows={2} required />
                </StepAction>
              ) : null}
            </article>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}

/** Zorunlu Türkiye saati girdisi → ISO. */
const zonedRequired = z
  .string()
  .min(1)
  .transform((value, ctx): string => {
    const iso = fromZonedInput(value, TZ);
    if (!iso) {
      ctx.addIssue({ code: 'custom', message: FORM_ERROR_KEYS.format });
      return z.NEVER;
    }
    return iso;
  });

const grantSchema = z.object({
  feature: G.feature,
  kind: G.kind,
  quantity_total: blankAsUndefined(z.coerce.number().pipe(G.quantity_total.unwrap()).optional()),
  source_type: G.source_type,
  valid_from: zonedRequired,
  valid_to: zonedRequired,
  reason: filled(G.reason),
});

export function GrantEntitlementForm({ orgId }: { orgId: string }) {
  const t = useTranslations('admin.finance.entitlements.grant');
  const te = useTranslations('entitlements');
  const router = useRouter();
  const [generation, setGeneration] = useState(0);
  const [notice, setNotice] = useState<string>();
  return (
    <SectionCard aria-labelledby="entitlement-grant-title">
      <h2 id="entitlement-grant-title">{t('title')}</h2>
      <p>{t('intro')}</p>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      <StepForm
        key={generation}
        id="entitlement-grant"
        submitLabel={t('submit')}
        schema={grantSchema}
        defaults={{
          feature: 'targeted_post',
          kind: 'quota',
          quantity_total: '',
          source_type: 'admin_grant',
          valid_from: '',
          valid_to: '',
          reason: '',
        }}
        labels={{
          feature: t('feature'),
          kind: t('kind'),
          quantity_total: t('quantity'),
          source_type: t('source'),
          valid_from: t('validFrom'),
          valid_to: t('validTo'),
          reason: t('reason'),
        }}
        run={async (values, keyFor) =>
          okData(await adminGrantEntitlement(orgId, values, { headers: keyFor(values) }))
        }
        onDone={() => {
          setNotice(t('granted'));
          setGeneration((g) => g + 1);
          router.refresh();
        }}
      >
        <SelectField
          name="feature"
          options={FEATURES.map((value) => ({ value, label: te(`features.${value}`) }))}
          required
        />
        <SelectField
          name="kind"
          options={KINDS.map((value) => ({ value, label: te(`kinds.${value}`) }))}
          hint={t('kindHint')}
          required
        />
        <TextField name="quantity_total" inputMode="numeric" hint={t('quantityHint')} />
        <SelectField
          name="source_type"
          options={SOURCES.map((value) => ({ value, label: te(`sources.${value}`) }))}
          required
        />
        <TextField name="valid_from" type="datetime-local" hint={t('timeHint')} required />
        <TextField name="valid_to" type="datetime-local" hint={t('validToHint')} required />
        <TextAreaField name="reason" hint={t('reasonHint')} rows={2} required />
      </StepForm>
    </SectionCard>
  );
}
