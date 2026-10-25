import { getTranslations } from 'next-intl/server';

import { getCurrentUser } from '../server/current-user';
import { LogoutButton } from './logout-button';

/** Oturumlu alanların üst şeridi: kim olarak giriş yapıldığı + çıkış. Yalnız gösterim (yetki kararı yok). */
export async function SessionBar() {
  const [me, t] = await Promise.all([getCurrentUser(), getTranslations('auth.session')]);
  return (
    <header>
      <p>{t('signedInAs', { name: me.first_name })}</p>
      <LogoutButton />
    </header>
  );
}
