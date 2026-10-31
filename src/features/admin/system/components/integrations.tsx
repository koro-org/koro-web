'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { DEFAULT_EVENT_TIMEZONE, zonedTime } from '@/features/events-manage/event-form-model';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { useRouter } from '@/i18n/navigation';
import { adminPutIntegration } from '@/lib/api/generated/endpoints/billing/billing';
import type { IntegrationDTO } from '@/lib/api/generated/model';
import {
  AdminPutIntegrationBody,
  AdminPutIntegrationParams,
} from '@/lib/api/generated/zod/billing/billing.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

import { ToggleSection } from '../../components/toggle-section';

/**
 * Entegrasyon bağlantıları (`adminListIntegrations`, `adminPutIntegration`; 03 §5.18 `billing.integration.manage`:
 * pad + finans · R). Go hesabı ve belirteç **durumunu** döndürür, gizli değerleri asla. Yeni belirteç yalnız yazılır:
 * alanlar boş başlar, parola alanı gibi (tarayıcı kaydetmez), ham istek fonksiyonuyla gönderilir (sorgu/mutation
 * önbelleği yok), başarıdan sonra form sıfırlanır; Go zarf şifrelemeyle saklar (anahtar yoksa 503). Boş bırakılan
 * belirteç gönderilmez.
 */
const B = AdminPutIntegrationBody.shape;
const CRED = B.credentials.shape;
const PROVIDERS = AdminPutIntegrationParams.shape.provider.options;

export function IntegrationList({
  integrations,
  reauth,
}: {
  integrations: readonly IntegrationDTO[];
  reauth: ReauthKind;
}) {
  const t = useTranslations('admin.integrations');
  const format = useFormatter();
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  const date = (iso: string) => (
    <time dateTime={iso}>
      {format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' })}
    </time>
  );
  return (
    <>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      <CardList>
        {PROVIDERS.map((provider) => {
          const i = integrations.find((x) => x.provider === provider);
          return (
            <CardListItem key={provider}>
              <article aria-labelledby={`integration-${provider}`}>
                <h2 id={`integration-${provider}`}>{t(`providers.${provider}`)}</h2>
                {i ? (
                  <DescriptionList>
                    {i.external_account ? (
                      <>
                        <dt>{t('account')}</dt>
                        <dd>{i.external_account}</dd>
                      </>
                    ) : null}
                    <dt>{t('tokens')}</dt>
                    <dd>
                      {t('tokenState', {
                        access: String(i.has_access_token),
                        refresh: String(i.has_refresh_token),
                      })}
                    </dd>
                    {i.expires_at ? (
                      <>
                        <dt>{t('expiresAt')}</dt>
                        <dd>{date(i.expires_at)}</dd>
                      </>
                    ) : null}
                    {i.rotated_at ? (
                      <>
                        <dt>{t('rotatedAt')}</dt>
                        <dd>{date(i.rotated_at)}</dd>
                      </>
                    ) : null}
                    <dt>{t('updatedAt')}</dt>
                    <dd>{date(i.updated_at)}</dd>
                  </DescriptionList>
                ) : (
                  <p>{t('notConnected')}</p>
                )}
                <ToggleSection label={t('update')}>
                  {(close) => (
                    <IntegrationForm
                      provider={provider}
                      account={i?.external_account}
                      reauth={reauth}
                      onCancel={close}
                      onDone={() => {
                        setNotice(t('saved', { provider: t(`providers.${provider}`) }));
                        close();
                        router.refresh();
                      }}
                    />
                  )}
                </ToggleSection>
              </article>
            </CardListItem>
          );
        })}
      </CardList>
    </>
  );
}

type Provider = (typeof PROVIDERS)[number];

function IntegrationForm({
  provider,
  account,
  reauth,
  onCancel,
  onDone,
}: {
  provider: Provider;
  account?: string;
  reauth: ReauthKind;
  onCancel: () => void;
  onDone: () => void;
}) {
  const t = useTranslations('admin.integrations');
  const guard = useStepUpGuard();
  const reauthLabels = useReauthLabels(reauth);
  const form = useApiForm(
    z.object({
      external_account: blankAsUndefined(B.external_account),
      access_token: blankAsUndefined(CRED.access_token),
      refresh_token: blankAsUndefined(CRED.refresh_token),
      expires_at: zonedTime(DEFAULT_EVENT_TIMEZONE, false),
      reauth: reauthSchema(B.reauth, reauth),
    }),
    {
      external_account: account ?? '',
      access_token: '',
      refresh_token: '',
      expires_at: '',
      reauth: EMPTY_REAUTH,
    },
  );
  return (
    <ApiForm
      id={`integration-form-${provider}`}
      form={form}
      labels={{
        external_account: t('account'),
        access_token: t('accessToken'),
        refresh_token: t('refreshToken'),
        expires_at: t('expiresAt'),
        ...reauthLabels,
      }}
      submit={({ external_account, access_token, refresh_token, expires_at, reauth: proof }) =>
        // Ham fonksiyon: belirteçler yalnız bu isteğin gövdesinde (önbellek yok).
        guard(async () =>
          okData(
            await adminPutIntegration(provider, {
              ...(external_account ? { external_account } : {}),
              credentials: { access_token, refresh_token, expires_at },
              reauth: proof,
            }),
          ),
        )
      }
      onSuccess={() => {
        form.reset();
        onDone();
      }}
    >
      <TextField name="external_account" autoComplete="off" spellCheck={false} />
      <TextField
        name="access_token"
        type="password"
        autoComplete="new-password"
        spellCheck={false}
        hint={t('tokenHint')}
      />
      <TextField
        name="refresh_token"
        type="password"
        autoComplete="new-password"
        spellCheck={false}
        hint={t('tokenHint')}
      />
      <TextField name="expires_at" type="datetime-local" />
      <ReauthField kind={reauth} />
      <SubmitButton>{t('save')}</SubmitButton>
      <button type="button" onClick={onCancel} className={buttonVariants({ variant: 'outline' })}>
        {t('cancel')}
      </button>
    </ApiForm>
  );
}
