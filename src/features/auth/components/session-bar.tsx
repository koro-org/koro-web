import { ThemeMenu } from '@/features/theme/theme-menu';

import { getCurrentUser } from '../server/current-user';
import { SiteAccount } from './site-chrome';

/**
 * Panel kabuklarının (`SignedInShell`: kurum panelleri, yönetim) üst çubuğundaki oturum parçası (`SiteHeader` `end`):
 * ana siteyle aynı hesap menüsü (`SiteAccount`: zil, kişisel bağlantılar, `areaLinks` panelleri, çıkış, web push
 * yenilemesi; WEB-094). Yalnız gösterim (yetki kararı yok). WEB-095/096 panel kabuğu kendi kullanıcı menüsünü
 * getirince kalkabilir.
 */
export async function SessionBar() {
  const me = await getCurrentUser();
  return (
    <>
      <ThemeMenu className="size-11" />
      <SiteAccount me={me} />
    </>
  );
}
