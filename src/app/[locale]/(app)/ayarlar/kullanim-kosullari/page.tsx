import { getFormatter, getTranslations } from 'next-intl/server';

import { wholePage } from '@/components/shell/whole-page';
import { getCurrentUser } from '@/features/auth/server/current-user';
import { SettingsPage } from '@/features/settings/components/settings-page';
import { TermsDocument } from '@/features/consent/terms-document';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';

export const generateMetadata = titleMetadata('settings.sections.terms.title');

/**
 * Go `/me/terms` (BE-124 `notify.MyTermsLink()`; bildirim ve e-posta) → yürürlükteki kullanım koşulları ve kabul
 * durumu. Kabul gerekiyorsa `(app)` düzenindeki `TermsGate` bu sayfanın yerine kabul ekranını çizer; burası yalnız
 * kabul edilmiş durumu gösterir.
 */
async function Page({ params }: LocaleParams) {
  await initLocale(params);
  const [t, format, me] = await Promise.all([
    getTranslations('terms.page'),
    getFormatter(),
    getCurrentUser(),
  ]);
  const terms = me.terms;
  return (
    <SettingsPage title={t('title')}>
      {terms?.current_notice_version_id ? (
        <>
          {terms.accepted_at &&
          terms.accepted_notice_version_id === terms.current_notice_version_id ? (
            <p>
              {t('accepted', {
                version: terms.current_version ?? '',
                date: format.dateTime(new Date(terms.accepted_at), { dateStyle: 'medium' }),
              })}
            </p>
          ) : null}
          <TermsDocument noticeVersionId={terms.current_notice_version_id} />
        </>
      ) : (
        <p>{t('none')}</p>
      )}
    </SettingsPage>
  );
}

export default wholePage(Page);
