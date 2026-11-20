import { GrantRoleInputBodyRole } from '@/lib/api/generated/model';

/**
 * Platform rolleri ve yönetim eylemlerinin **ipucu** tablosu (WEB-015; saf, birim testli). Kaynak 03 §5 rol × action
 * tabloları (`mod`, `sup`, `dpo`, `pad`, `fin`, `tal` sütunları). Yalnız menü öğesi/düğme göstermek içindir: gerçek
 * karar her istekte Go'da (`authz.Can`), MFA'lı oturum (k-mfa), yeniden doğrulama (R), break-glass (B) ve dört göz
 * kuralları dahil. Tablo eksik ya da eski kalırsa en kötü sonuç bir düğmenin görünüp Go'dan 403 almasıdır.
 */
export const PLATFORM_ROLES = Object.values(GrantRoleInputBodyRole);
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

/** Verilmesi ve geri alınması iki platform yöneticisi ister (03 §6.1, 06 H-17); hesap işlemleri de dört göze girer (06 H-47). */
export const PRIVILEGED_ROLES = [
  'platform_admin',
  'finance_admin',
  'talent_auditor',
] as const satisfies readonly PlatformRole[];

export function isPlatformRole(value: string): value is PlatformRole {
  return (PLATFORM_ROLES as readonly string[]).includes(value);
}

export function isPrivilegedRole(value: string): boolean {
  return (PRIVILEGED_ROLES as readonly string[]).includes(value);
}

/** `getMe.platform_roles` → bilinen platform rolleri (sözleşmeye yeni rol gelirse ipucuna girmez). */
export function platformRolesOf(roles: readonly string[]): PlatformRole[] {
  return roles.filter(isPlatformRole);
}

/** Eylem → onu yapabilen platform rolleri (03 §5; `B` hücreleri break-glass gerekçesiyle). */
export const ADMIN_ACTIONS = {
  userSearch: ['support', 'dpo', 'platform_admin'],
  userSuspend: ['platform_admin'],
  userRevokeSessions: ['support', 'platform_admin'],
  userResetMfa: ['platform_admin'],
  // B: sup/pad gerekçeyle; dpo gerekçe yerine açık KVKK başvurusunun kimliğiyle (04 §V.5).
  userStudentProfile: ['support', 'platform_admin', 'dpo'],
  // B: sup gerekçeyle; dpo gerekçesiz (03 §5.5 `consent.record.list_admin`).
  userConsents: ['support', 'dpo'],
  userDeliveries: ['support', 'platform_admin'],
  roleList: ['dpo', 'platform_admin'],
  roleManage: ['platform_admin'],
  orgList: ['moderator', 'support', 'platform_admin'],
  orgManage: ['platform_admin'],
  orgModerate: ['moderator', 'platform_admin'],
  // `suspend_org` ve askıdaki org'un güven seviyesi yalnız pad (03 k17).
  orgSuspendPosting: ['platform_admin'],
  clubManage: ['platform_admin'],
  claimList: ['support', 'platform_admin'],
  claimDecide: ['platform_admin'],
  universityManage: ['platform_admin'],
  eduReview: ['support', 'platform_admin'],
  moderation: ['moderator', 'platform_admin'],
  // BE-183: çözülmüş mesaj şikâyetinin kopyası.
  reportedMessagesResolved: ['platform_admin'],
  skillManage: ['platform_admin'],
  serviceManage: ['platform_admin', 'finance_admin'],
  // k23: mali müşavir onayı yalnız finans yöneticisi.
  serviceAccountingReview: ['finance_admin'],
  offeringDecide: ['platform_admin'],
  policyManage: ['platform_admin', 'finance_admin'],
  formLintRules: ['dpo', 'platform_admin'],
  auditList: ['dpo', 'platform_admin'],
  // KVKK/DPO (03 §5.5, §5.22; WEB-018). k32: pad başvuru kuyruğunda yalnız ikinci onay bekleyenleri görür.
  dsrList: ['dpo', 'platform_admin'],
  dsrManage: ['dpo'],
  dsrApprove: ['dpo', 'platform_admin'],
  noticeManage: ['dpo'],
  purposeManage: ['dpo'],
  retentionList: ['dpo', 'platform_admin'],
  retentionManage: ['dpo'],
  destructionLogList: ['dpo', 'platform_admin'],
  breachManage: ['dpo', 'platform_admin'],
  subprocessorList: ['dpo', 'platform_admin'],
  subprocessorManage: ['dpo'],
  // 03 §5.12 Y1: yalnız talent denetçisi (platform yöneticisi asla); bayrak kapalıyken herkese 404.
  talentAudit: ['talent_auditor'],
  integrations: ['platform_admin', 'finance_admin'],
  emailSuppressions: ['support', 'platform_admin'],
  // Otomatik toplama (03 §5.25 `ingest.source.*`, `ingest.imported_event.list_admin|moderate|delete`,
  // `ingest.imported_club.*`; BE-210, WEB-092): yalnız platform yöneticisi.
  ingest: ['platform_admin'],
  // Panel özetleri (BE-163 `stats.platform.read`, BE-164 `kvkk.metrics.read`): yalnız platform yöneticisi.
  platformStats: ['platform_admin'],
  // Finans (WEB-017; 03 §5.11 entitlements, §5.13 parties, §5.15 orders, §5.16 payments, §5.17 ledger, §5.18 billing).
  // Para çıkaran/hedefini değiştiren adımlar dört göz (§6.1): başlatanın onay düğmesi `features/admin/finance/four-eyes.ts`.
  transferList: ['platform_admin', 'finance_admin'],
  // Elle giriş/CSV, eşleştirme (k27), yok sayma, göndericiye iade (k28) ve Model C doğrudan ödeme teyidi yalnız fin.
  transferManage: ['finance_admin'],
  paymentList: ['platform_admin', 'finance_admin'],
  refundList: ['platform_admin', 'finance_admin'],
  refundCreate: ['platform_admin', 'finance_admin'],
  // Onay, ret, EFT kaydı, tamamlanmadan iptal/başarısız: yalnız fin.
  refundManage: ['finance_admin'],
  // Alıcının iade talebi (Q-29, BE-132 `payments.refund_request.list_admin|review|accept|reject`): kuyruk ve karar
  // finans + platform yöneticisi; talebi açan kişi karar veremez (dört göz, `refundRequestSteps`).
  refundRequestList: ['platform_admin', 'finance_admin'],
  refundRequestDecide: ['platform_admin', 'finance_admin'],
  receivableList: ['platform_admin', 'finance_admin'],
  receivableManage: ['finance_admin'],
  payoutList: ['platform_admin', 'finance_admin'],
  // Ödenebilir kalemler, hakediş oluşturma, onay, EFT kaydı, başarısız, iptal: yalnız fin.
  payoutManage: ['finance_admin'],
  bankAccountList: ['platform_admin', 'finance_admin'],
  bankAccountReview: ['platform_admin', 'finance_admin'],
  payeeManage: ['platform_admin', 'finance_admin'],
  legalPartyManage: ['platform_admin', 'finance_admin'],
  // 06 H-60 sahiplik düzeltmesi yalnız pad (BE-037).
  legalPartyOwnership: ['platform_admin'],
  collectionAccountList: ['platform_admin', 'finance_admin'],
  collectionAccountCreate: ['finance_admin'],
  collectionAccountManage: ['platform_admin', 'finance_admin'],
  // Q-27, BE-129 (`parties|payments|ledger.iban.reveal`, B): tam IBAN gerekçeyle, her çağrı denetimde (`IbanReveal`).
  ibanReveal: ['platform_admin', 'finance_admin'],
  orderList: ['support', 'platform_admin', 'finance_admin'],
  orderDispute: ['platform_admin', 'finance_admin'],
  invoiceList: ['platform_admin', 'finance_admin'],
  // Doğrulama (yükleyen ≠ doğrulayan), iptal, Koro'nun belgesini yükleme: yalnız fin.
  invoiceManage: ['finance_admin'],
  ledgerList: ['platform_admin', 'finance_admin'],
  entitlementManage: ['platform_admin', 'finance_admin'],
} as const satisfies Record<string, readonly PlatformRole[]>;

export type AdminAction = keyof typeof ADMIN_ACTIONS;

export function hasAnyRole(roles: readonly string[], allowed: readonly PlatformRole[]): boolean {
  return allowed.some((role) => roles.includes(role));
}

/** Eylemin düğmesi gösterilsin mi (ipucu). */
export function canHint(roles: readonly string[], action: AdminAction): boolean {
  return hasAnyRole(roles, ADMIN_ACTIONS[action]);
}
