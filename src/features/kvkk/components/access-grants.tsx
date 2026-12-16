'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { LoadMore } from '@/components/load-more';
import { type ButtonVariants, buttonVariants } from '@/components/ui/button';
import { KoroDurum } from '@/features/me/components/site-page';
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
  if (pages.items.length === 0) {
    return <p className="m-0 rounded-2xl bg-muted p-5 text-muted-foreground">{t('empty')}</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {pages.items.map((grant) => (
          <AccessGrant key={grant.grant_id} grant={grant} />
        ))}
      </ul>
      <LoadMore pages={pages} />
    </div>
  );
}

/**
 * Erişim satırı (koro-design `koro-erisim`): şirketin adı, "kaynak · durum rozeti", e-posta paylaşım tarihi (askıda:
 * "Paylaşım durduruldu" + devam ettirme son tarihi); sağda ikincil küçük düğmeler.
 */
function AccessGrant({ grant }: { grant: StudentAccessGrantDTO }) {
  const t = useTranslations('kvkk.grants');
  const format = useFormatter();
  const router = useRouter();
  const refresh = () => router.refresh();
  const [revoking, setRevoking] = useState(false);
  const { mutateAsync: unshare } = useUnshareMyAccessGrantContact();
  const { mutateAsync: resume } = useResumeMyAccessGrant();
  const day = (value: string) =>
    format.dateTime(new Date(value), { day: 'numeric', month: 'long' });
  const small = { variant: 'secondary', size: 'sm' } as const;
  const titleId = `grant-${grant.grant_id}`;
  return (
    <li
      aria-labelledby={titleId}
      className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 rounded-2xl p-4 ring-[1.5px] ring-border ring-inset"
    >
      <div className="flex min-w-0 flex-col [&>p]:m-0">
        <p id={titleId} className="text-[17px] leading-6 font-bold">
          {grant.company.name}
        </p>
        <p className="flex flex-wrap items-center gap-1.5 text-sm leading-5 text-muted-foreground">
          {t(`sources.${grant.source}`)} ·{' '}
          <KoroDurum tur={grant.status === 'active' ? 'kayitli' : 'bekleme'}>
            {t(`statuses.${grant.status}`)}
          </KoroDurum>
        </p>
        {grant.status === 'suspended' ? (
          <p className="text-sm leading-5 text-muted-foreground">{t('suspendedNote')}</p>
        ) : grant.contact_shared_at ? (
          <p className="text-sm leading-5 text-muted-foreground">
            {t('contactShared', { date: day(grant.contact_shared_at) })}
          </p>
        ) : null}
        {grant.resumable_until ? (
          <p className="text-sm leading-5 text-muted-foreground">
            {t('resumableUntil', { date: day(grant.resumable_until) })}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-start gap-2">
        {grant.contact_shared_at ? (
          <ActionButton
            run={async () => okData(await unshare({ grantId: grant.grant_id }))}
            onDone={refresh}
            confirm={t('unshareConfirm')}
            appearance={small}
          >
            {t('unshare')}
          </ActionButton>
        ) : null}
        {grant.status === 'suspended' ? (
          <ActionButton
            run={async () => okData(await resume({ grantId: grant.grant_id }))}
            onDone={refresh}
            confirm={t('resumeConfirm', { company: grant.company.name })}
            appearance={small}
          >
            {t('resume')}
          </ActionButton>
        ) : null}
        {!revoking ? (
          <button type="button" onClick={() => setRevoking(true)} className={buttonVariants(small)}>
            {t('revoke')}
          </button>
        ) : null}
        <BlockCompanyButton orgId={grant.company.org_id} appearance={small} />
      </div>
      {revoking ? (
        <div className="basis-full">
          <RevokeGrantForm
            grant={grant}
            onClose={() => setRevoking(false)}
            onRevoked={() => {
              setRevoking(false);
              refresh();
            }}
          />
        </div>
      ) : null}
    </li>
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
      <p className="m-0">{t('revokeIntro', { company: grant.company.name })}</p>
      <TextAreaField name="reason" hint={t('revokeReasonHint')} rows={3} />
      <div className="flex flex-wrap gap-2">
        <SubmitButton className={buttonVariants({ variant: 'destructive', size: 'sm' })}>
          {t('revokeSubmit')}
        </SubmitButton>
        <button
          type="button"
          onClick={onClose}
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        >
          {t('revokeCancel')}
        </button>
      </div>
    </ApiForm>
  );
}

/**
 * Şirketin iletişim taleplerini engelle (`blockCompany`; iki kez engellemek bir şey değiştirmez). İletişim talebi
 * ekranları (WEB-005) da bu düğmeyi kullanabilir.
 */
export function BlockCompanyButton({
  orgId,
  onDone,
  appearance,
}: {
  orgId: string;
  onDone?: () => void;
  appearance?: ButtonVariants;
}) {
  const t = useTranslations('kvkk.blocks');
  const router = useRouter();
  const { mutateAsync } = useBlockCompany();
  return (
    <ActionButton
      run={async () => okData(await mutateAsync({ orgId }))}
      onDone={onDone ?? (() => router.refresh())}
      confirm={t('blockConfirm')}
      appearance={appearance}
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
  // Engellenen şirket yoksa bölüm hiç çizilmez (prototipte yok; boş liste yalnız kalabalık).
  if (pages.items.length === 0) return null;
  return (
    <section aria-labelledby="blocks-title" className="mb-0 flex flex-col pt-4">
      <h3 id="blocks-title" className="mt-0 mb-0 pb-3 text-[17px] leading-6 font-bold">
        {t('title')}
      </h3>
      <ul className="m-0 list-none p-0">
        {pages.items.map((company) => {
          const href = orgPath(company.kind, company.slug);
          return (
            <li
              key={company.org_id}
              className="flex min-h-13 items-center justify-between gap-4 border-t-[1.5px] py-1 text-[15px]"
            >
              {href ? <Link href={href}>{company.name}</Link> : <span>{company.name}</span>}
              <ActionButton
                run={async () => okData(await mutateAsync({ orgId: company.org_id }))}
                onDone={() => router.refresh()}
                appearance={{ variant: 'secondary', size: 'sm' }}
              >
                {t('unblock')}
              </ActionButton>
            </li>
          );
        })}
      </ul>
      <LoadMore pages={pages} />
    </section>
  );
}
