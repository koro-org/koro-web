import { getOrg } from '@/lib/api/generated/endpoints/orgs/orgs';
import { getMe } from '@/lib/api/generated/endpoints/identity/identity';
import { ApiError, okData } from '@/lib/api/http';
import { NO_STORE } from '@/lib/download';
import { isPanelKind, MEMBERSHIPS_PATH, orgPanelPaths } from '@/lib/routes';

/**
 * Kabul edilen davetin gidilecek paneli (WEB-034). Panel kökü org türündendir (`orgPanelPaths`); tür Go'nun
 * verisinden okunur, rol tablosundan çıkarılmaz. Paneli olmayan tür (platform, STK) ya da okunamayan tür →
 * üyeliklerim. Yanlış türün paneli açılsa da `loadOrgContext` doğru panele yönlendirir.
 */
export function panelHome(kind: string | undefined, orgId: string): string {
  return kind && isPanelKind(kind) ? orgPanelPaths(kind, orgId).home : MEMBERSHIPS_PATH;
}

export type AcceptedTarget = {
  /** Gidilecek yol (dil öneksiz). */
  href: string;
  /**
   * Oturum hâlâ açık mı. Go yönetim rollerinde (şirket sahibi/yöneticisi, üniversite temsilcisi) kabulden sonra
   * kullanıcının bütün oturumlarını kapatır (MFA politikası): o zaman yeniden giriş gerekir.
   */
  signedIn: boolean;
};

/**
 * Kabulden sonra: `getMe` (ham, önbelleksiz) yeni üyeliği türüyle verir. Oturum kapandıysa (401) tür, org'un public
 * okumasından (`getOrg`; Go geçersiz kimlik bilgisini public uçta yok sayar) alınır; okunamazsa üyeliklerim.
 */
export async function acceptedTarget(orgId: string): Promise<AcceptedTarget> {
  try {
    const me = okData(await getMe(NO_STORE));
    const kind = me.memberships?.find((m) => m.org_id === orgId)?.org_kind;
    return { href: panelHome(kind, orgId), signedIn: true };
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 401)) {
      return { href: MEMBERSHIPS_PATH, signedIn: true };
    }
  }
  try {
    const org = okData(await getOrg(orgId, NO_STORE));
    return { href: panelHome(org.kind, orgId), signedIn: false };
  } catch {
    return { href: MEMBERSHIPS_PATH, signedIn: false };
  }
}
