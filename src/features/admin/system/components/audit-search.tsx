'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SelectField, SubmitButton, TextField } from '@/components/forms/fields';
import { useHydrated } from '@/components/forms/client-form';
import { useStepUpGuard } from '@/components/forms/step-up';
import { LoadMore } from '@/components/load-more';
import { Button } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ActionName } from '@/features/audit/components/action-name';
import { ResourceName } from '@/features/audit/components/resource-name';
import { dayNumber, dayString } from '@/features/audit/filters';
import { Link } from '@/i18n/navigation';
import {
  adminQueryAuditEvents,
  adminVerifyAuditChain,
} from '@/lib/api/generated/endpoints/audit/audit';
import type { AuditEventDTO, AuditEventList, VerifyDTO } from '@/lib/api/generated/model';
import {
  AdminQueryAuditEventsBody,
  AdminVerifyAuditChainBody,
} from '@/lib/api/generated/zod/audit/audit.zod';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { ADMIN_PATHS } from '@/lib/routes';

import { ADMIN_PAGE_SIZE } from '../../list';

/**
 * Platform denetim kaydı araması (`adminQueryAuditEvents`, POST gövdesi; BE-128; 03 §5.21 `audit.event.list`: DPO + pad) ve zincir doğrulama
 * (`adminVerifyAuditChain`, `audit.chain.verify`). **Her arama Go'da denetlenir** ("kim kimin kaydını aradı"; `search`
 * hız sınırı): arama yalnız düğmeyle ("Ara" ya da "Son 7 günü göster"; WEB-198), sayfa açılınca arama yapılmaz; ölçütler (kişi/org/kaynak kimliği dahil) ve sonuçlar yalnız bu bileşenin
 * belleğinde — adres çubuğuna, geçmişe, önbelleğe, istek dizgisine yazılmaz (ölçütler, `limit`, imleç gövdede). Aralık zorunlu (Türkiye günü, bitiş dahil). DPO'nun
 * haftalık break-glass incelemesi için "yalnız gerekçeli erişimler" süzgeci var (03 §6.3). Satırın teknik ayrıntısı
 * (IP, tarayıcı, Go'nun metadata'sı; sır içermez) açılır bölümde.
 */
const Q = AdminQueryAuditEventsBody.shape;
const OUTCOMES = Q.outcome.unwrap().options;
/** Seçim kutusunun değerleri; gövdede boolean (`break_glass`). */
const BREAK_GLASS = ['true', 'false'] as const;
const DAY = z.iso.date();
const FORM_ID = 'admin-audit-search';
/** "Son 7 günü göster": bugün dahil. */
const RECENT_DAYS = 7;

/** Gövde tipi (üretilen model adı `AdminQueryInputBody` başka modüllerle çakışıp numaralanabilir). */
type AuditSearchBody = Parameters<typeof adminQueryAuditEvents>[0];

const searchSchema = z.object({
  occurred_from: DAY,
  occurred_to: DAY,
  action: blankAsUndefined(Q.action),
  outcome: blankAsUndefined(Q.outcome),
  break_glass: blankAsUndefined(z.enum(BREAK_GLASS).optional()).transform((v) =>
    v === undefined ? undefined : v === 'true',
  ),
  actor_user_id: blankAsUndefined(Q.actor_user_id),
  org_id: blankAsUndefined(Q.org_id),
  resource_type: blankAsUndefined(Q.resource_type),
  resource_id: blankAsUndefined(Q.resource_id),
});

type Search = { params: AuditSearchBody; first: AuditEventList; generation: number };

export function AuditSearch({ from, to, today }: { from: string; to: string; today: string }) {
  const t = useTranslations('admin.audit.search');
  const tOutcome = useTranslations('audit.outcomes');
  const guard = useStepUpGuard();
  const hydrated = useHydrated();
  const [search, setSearch] = useState<Search>();
  const form = useApiForm(searchSchema, {
    occurred_from: from,
    occurred_to: to,
    action: '',
    outcome: '',
    break_glass: '',
    actor_user_id: '',
    org_id: '',
    resource_type: '',
    resource_id: '',
  });
  const { isSubmitting } = form.formState;
  // Yalnız tarihleri değiştirip aynı formu gönderir: öteki ölçütler ekranda göründüğü gibi geçerli kalır.
  const showRecent = () => {
    if (isSubmitting) return;
    form.setValue('occurred_from', dayString(dayNumber(today)! - (RECENT_DAYS - 1)));
    form.setValue('occurred_to', today);
    (document.getElementById(FORM_ID) as HTMLFormElement | null)?.requestSubmit();
  };
  return (
    <>
      <SectionCard aria-labelledby="admin-audit-search-title">
        <h2 id="admin-audit-search-title">{t('title')}</h2>
        <p>{t('intro')}</p>
        <Button
          variant="outline"
          className="mb-6"
          disabled={!hydrated}
          aria-disabled={isSubmitting || undefined}
          onClick={showRecent}
        >
          {t('last7')}
        </Button>
        <ApiForm
          id={FORM_ID}
          form={form}
          labels={{
            occurred_from: t('from'),
            occurred_to: t('to'),
            action: t('action'),
            outcome: t('outcome'),
            break_glass: t('breakGlass'),
            actor_user_id: t('actor'),
            org_id: t('org'),
            resource_type: t('resourceType'),
            resource_id: t('resourceId'),
          }}
          submit={(values) =>
            guard(async () => {
              // Boş süzgeçler `undefined`: JSON gövdesine girmez.
              const params: AuditSearchBody = values;
              const first = okData(
                await adminQueryAuditEvents({ ...params, limit: ADMIN_PAGE_SIZE }),
              );
              return { params, first };
            })
          }
          onSuccess={(result) =>
            setSearch((s) => ({ ...result, generation: (s?.generation ?? 0) + 1 }))
          }
        >
          <TextField name="occurred_from" type="date" required />
          <TextField name="occurred_to" type="date" required />
          <TextField name="action" hint={t('actionHint')} spellCheck={false} autoComplete="off" />
          <SelectField
            name="outcome"
            empty={t('any')}
            options={OUTCOMES.map((value) => ({ value, label: tOutcome(value) }))}
          />
          <SelectField
            name="break_glass"
            empty={t('any')}
            options={BREAK_GLASS.map((value) => ({ value, label: t(`breakGlassValues.${value}`) }))}
          />
          <TextField
            name="actor_user_id"
            hint={t('idHint')}
            spellCheck={false}
            autoComplete="off"
          />
          <TextField name="org_id" hint={t('idHint')} spellCheck={false} autoComplete="off" />
          <TextField
            name="resource_type"
            hint={t('resourceTypeHint')}
            spellCheck={false}
            autoComplete="off"
          />
          <TextField name="resource_id" hint={t('idHint')} spellCheck={false} autoComplete="off" />
          <SubmitButton>{t('submit')}</SubmitButton>
        </ApiForm>
        <p>{t('today', { today })}</p>
      </SectionCard>
      {search ? (
        <AuditResults key={search.generation} params={search.params} first={search.first} />
      ) : null}
    </>
  );
}

function AuditResults({ params, first }: { params: AuditSearchBody; first: AuditEventList }) {
  const t = useTranslations('admin.audit.search');
  const tOutcome = useTranslations('audit.outcomes');
  const format = useFormatter();
  const pages = useCursorPages<AuditEventDTO>(first, (cursor) =>
    adminQueryAuditEvents({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  return (
    <SectionCard aria-labelledby="admin-audit-results-title" aria-live="polite">
      <h2 id="admin-audit-results-title">{t('results')}</h2>
      {params.action ? (
        <p>
          {t('action')}: <ActionName action={params.action} />
        </p>
      ) : null}
      {pages.items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <ol>
        {pages.items.map((e, i) => (
          <li key={`${e.occurred_at}-${e.action}-${i}`}>
            <p>
              <time dateTime={e.occurred_at}>
                {format.dateTime(new Date(e.occurred_at), {
                  dateStyle: 'medium',
                  timeStyle: 'medium',
                })}
              </time>
              {' · '}
              <ActionName action={e.action} />
              {' · '}
              {tOutcome(e.outcome)}
            </p>
            <p>
              {t('actorLabel')}{' '}
              {e.actor.user_id ? (
                <Link href={ADMIN_PATHS.user(e.actor.user_id)}>
                  {e.actor.display ?? t('unknownActor')}
                </Link>
              ) : (
                t('system')
              )}
              {e.resource_type ? (
                <>
                  {' · '}
                  {t('resourceLabel')} <ResourceName type={e.resource_type} withCode />
                  {e.resource_id ? (
                    <>
                      {' '}
                      <code>{e.resource_id}</code>
                    </>
                  ) : null}
                </>
              ) : null}
            </p>
            {e.reason ? (
              <p>
                {t('reasonLabel')} <q>{e.reason}</q>
              </p>
            ) : null}
            {e.ip || e.user_agent || e.metadata !== undefined ? (
              <details>
                <summary>{t('technical')}</summary>
                {e.ip ? <p>{t('ip', { ip: e.ip })}</p> : null}
                {e.user_agent ? <p>{t('userAgent', { ua: e.user_agent })}</p> : null}
                {e.metadata !== undefined ? <pre>{JSON.stringify(e.metadata, null, 2)}</pre> : null}
              </details>
            ) : null}
          </li>
        ))}
      </ol>
      <LoadMore pages={pages} />
    </SectionCard>
  );
}

const verifySchema = z.object({
  from_day: AdminVerifyAuditChainBody.shape.from_day,
  to_day: AdminVerifyAuditChainBody.shape.to_day,
});

/**
 * Zincir doğrulama: seçilen günlerin (en çok 31 gün) hash zinciri ve imzalı günlük kökleri Go'da yeniden hesaplanır.
 * Sonuç: tutarlı mı, kaç satır denetlendi, bozuksa ilk bozuk sıra numarası.
 */
export function AuditChainVerify({ from, to }: { from: string; to: string }) {
  const t = useTranslations('admin.audit.verify');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const [result, setResult] = useState<VerifyDTO>();
  const form = useApiForm(verifySchema, { from_day: from, to_day: to });
  return (
    <SectionCard aria-labelledby="admin-audit-verify-title">
      <h2 id="admin-audit-verify-title">{t('title')}</h2>
      <p>{t('intro')}</p>
      <ApiForm
        id="admin-audit-verify"
        form={form}
        labels={{ from_day: t('from'), to_day: t('to') }}
        submit={(body) =>
          guard(async () => {
            setResult(undefined);
            return okData(
              await adminVerifyAuditChain(body, { headers: idempotency.headers(body) }),
            );
          })
        }
        onSuccess={(value) => {
          idempotency.reset();
          setResult(value);
        }}
      >
        <TextField name="from_day" type="date" required />
        <TextField name="to_day" type="date" required />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
      <div role="status">
        {result ? (
          <p>
            {result.ok
              ? t('ok', { rows: result.checked_rows })
              : t('broken', { rows: result.checked_rows, seq: result.first_bad_chain_seq ?? 0 })}
          </p>
        ) : null}
      </div>
    </SectionCard>
  );
}
