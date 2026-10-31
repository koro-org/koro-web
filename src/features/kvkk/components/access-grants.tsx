'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { LoadMore } from '@/components/load-more';
import { buttonVariants } from '@/components/ui/button';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { orgPath } from '@/features/public/paths';
import { Link, useRouter } from '@/i18n/navigation';
import {
  listMyCompanyBlocks,
  useBlockCompany,
  useUnblockCompany,
} from '@/lib/api/generated/endpoints/messaging/messaging';
import {
  listMyAccessGrants,
  useResumeMyAccessGrant,
  useRevokeMyAccessGrant,
  useUnshareMyAccessGrantContact,
} from '@/lib/api/generated/endpoints/students/students';
import type {
  CompanyBlockList,
  ContactCompanyDTO,
  StudentAccessGrantDTO,
  StudentAccessGrantList,
} from '@/lib/api/generated/model';
import { RevokeMyAccessGrantBody } from '@/lib/api/generated/zod/students/students.zod';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

/**
 * Profilimi gören şirketler (3. düzey erişim; iletişim talebini kabul ettiğinde açılır) ve engellediğim şirketler.
 * - İletişim paylaşımını kaldır (`unshareMyAccessGrantContact`): şirket e-postanı hemen görmez; erişim sürer.
 * - Geri çek (`revokeMyAccessGrant`): erişim hemen biter; isteğe bağlı not şirkete hiç gösterilmez.
 * - Devam ettir (`resumeMyAccessGrant`): doğrulaman bitince askıya alınan erişim, yeniden doğrulandıktan sonra
 *   `resumable_until`'e kadar açık rızayla sürdürülebilir (şirkete bildirilmez).
 * - Engelle / engeli kaldır (`blockCompany` / `unblockCompany`): şirket sana iletişim talebi gönderemez, bekleyen
 *   talepleri reddedilir; şirkete söylenmez.
 * Hangi eylemin geçerli olduğuna Go karar verir; düğmeler yalnız duruma göre gösterilir.
 */
export function AccessGrants({ first }: { first: StudentAccessGrantList }) {
  const t = useTranslations('kvkk.grants');
  const pages = useCursorPages<StudentAccessGrantDTO>(first, (cursor) =>
    listMyAccessGrants({ cursor }),
  );
  return (
    <section aria-labelledby="grants-title">
      <h2 id="grants-title">{t('title')}</h2>
      <p>{t('intro')}</p>
      {pages.items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {pages.items.map((grant) => (
          <CardListItem key={grant.grant_id}>
            <AccessGrant grant={grant} />
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </section>
  );
}

function AccessGrant({ grant }: { grant: StudentAccessGrantDTO }) {
  const t = useTranslations('kvkk.grants');
  const format = useFormatter();
  const router = useRouter();
  const refresh = () => router.refresh();
  const [revoking, setRevoking] = useState(false);
  const { mutateAsync: unshare } = useUnshareMyAccessGrantContact();
  const { mutateAsync: resume } = useResumeMyAccessGrant();
  const date = (value: string) => (
    <time dateTime={value}>{format.dateTime(new Date(value), { dateStyle: 'medium' })}</time>
  );
  const titleId = `grant-${grant.grant_id}`;
  return (
    <article aria-labelledby={titleId}>
      <h3 id={titleId}>{grant.company.name}</h3>
      <DescriptionList>
        <dt>{t('status')}</dt>
        <dd>{t(`statuses.${grant.status}`)}</dd>
        <dt>{t('source')}</dt>
        <dd>{t(`sources.${grant.source}`)}</dd>
        <dt>{t('grantedAt')}</dt>
        <dd>{date(grant.granted_at)}</dd>
        <dt>{t('contact')}</dt>
        <dd>
          {grant.contact_shared_at
            ? t('contactSharedSince', {
                date: format.dateTime(new Date(grant.contact_shared_at), { dateStyle: 'medium' }),
              })
            : t('contactNotShared')}
        </dd>
        {grant.suspended_at ? (
          <>
            <dt>{t('suspendedAt')}</dt>
            <dd>{date(grant.suspended_at)}</dd>
          </>
        ) : null}
        {grant.resumable_until ? (
          <>
            <dt>{t('resumableUntil')}</dt>
            <dd>{date(grant.resumable_until)}</dd>
          </>
        ) : null}
      </DescriptionList>
      <p>
        {grant.contact_shared_at ? (
          <ActionButton
            run={async () => okData(await unshare({ grantId: grant.grant_id }))}
            onDone={refresh}
            confirm={t('unshareConfirm')}
          >
            {t('unshare')}
          </ActionButton>
        ) : null}{' '}
        {grant.status === 'suspended' ? (
          <ActionButton
            run={async () => okData(await resume({ grantId: grant.grant_id }))}
            onDone={refresh}
            confirm={t('resumeConfirm', { company: grant.company.name })}
          >
            {t('resume')}
          </ActionButton>
        ) : null}{' '}
        {!revoking ? (
          <button
            type="button"
            onClick={() => setRevoking(true)}
            className={buttonVariants({ variant: 'outline' })}
          >
            {t('revoke')}
          </button>
        ) : null}{' '}
        <BlockCompanyButton orgId={grant.company.org_id} />
      </p>
      {revoking ? (
        <RevokeGrantForm
          grant={grant}
          onClose={() => setRevoking(false)}
          onRevoked={() => {
            setRevoking(false);
            refresh();
          }}
        />
      ) : null}
    </article>
  );
}

const revokeSchema = z.object({
  reason: blankAsUndefined(RevokeMyAccessGrantBody.shape.reason),
});

function RevokeGrantForm({
  grant,
  onClose,
  onRevoked,
}: {
  grant: StudentAccessGrantDTO;
  onClose: () => void;
  onRevoked: () => void;
}) {
  const t = useTranslations('kvkk.grants');
  const guard = useStepUpGuard();
  const { mutateAsync } = useRevokeMyAccessGrant();
  const form = useApiForm(revokeSchema, { reason: '' });
  return (
    <ApiForm
      id={`grant-revoke-${grant.grant_id}`}
      form={form}
      labels={{ reason: t('revokeReason') }}
      submit={(data) =>
        guard(async () => okData(await mutateAsync({ grantId: grant.grant_id, data })))
      }
      onSuccess={onRevoked}
    >
      <p>{t('revokeIntro', { company: grant.company.name })}</p>
      <TextAreaField name="reason" hint={t('revokeReasonHint')} rows={3} />
      <SubmitButton>{t('revokeSubmit')}</SubmitButton>{' '}
      <button type="button" onClick={onClose} className={buttonVariants({ variant: 'outline' })}>
        {t('revokeCancel')}
      </button>
    </ApiForm>
  );
}

/**
 * Şirketin iletişim taleplerini engelle (`blockCompany`; iki kez engellemek bir şey değiştirmez). İletişim talebi
 * ekranları (WEB-005) da bu düğmeyi kullanabilir.
 */
export function BlockCompanyButton({ orgId, onDone }: { orgId: string; onDone?: () => void }) {
  const t = useTranslations('kvkk.blocks');
  const router = useRouter();
  const { mutateAsync } = useBlockCompany();
  return (
    <ActionButton
      run={async () => okData(await mutateAsync({ orgId }))}
      onDone={onDone ?? (() => router.refresh())}
      confirm={t('blockConfirm')}
    >
      {t('block')}
    </ActionButton>
  );
}

export function CompanyBlocks({ first }: { first: CompanyBlockList }) {
  const t = useTranslations('kvkk.blocks');
  const router = useRouter();
  const { mutateAsync } = useUnblockCompany();
  const pages = useCursorPages<ContactCompanyDTO>(first, (cursor) =>
    listMyCompanyBlocks({ cursor }),
  );
  return (
    <section aria-labelledby="blocks-title">
      <h2 id="blocks-title">{t('title')}</h2>
      <p>{t('intro')}</p>
      {pages.items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {pages.items.map((company) => {
          const href = orgPath(company.kind, company.slug);
          return (
            <CardListItem key={company.org_id}>
              {href ? <Link href={href}>{company.name}</Link> : company.name}{' '}
              <ActionButton
                run={async () => okData(await mutateAsync({ orgId: company.org_id }))}
                onDone={() => router.refresh()}
              >
                {t('unblock')}
              </ActionButton>
            </CardListItem>
          );
        })}
      </CardList>
      <LoadMore pages={pages} />
    </section>
  );
}
