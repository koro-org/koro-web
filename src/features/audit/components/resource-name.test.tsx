// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import en from '@/messages/en.json';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

import { ResourceName } from './resource-name';

/**
 * Go'nun denetim kaydına yazdığı bütün `resource_type` değerleri, yazan modüle göre. Sözleşme bu alanı düz metin
 * bırakır (`^[a-z_]+$`), değerler backend kaynağından çıkarıldı: `audit.Event` ve `parties.Revealed` kurucularının
 * `ResourceType` alanı (koro-backend 40f1225). Aynı değeri birden çok modül yazıyorsa ilkinde durur.
 */
const RECORDED: Record<string, string> = {
  audit: 'audit_log',
  billing: 'integration invoice',
  catalog: 'commerce_policy offering service',
  consent: 'consent_purpose consent_record notice_version terms_acceptance',
  directory: 'club club_claim department faculty skill university',
  discovery: 'anon_profile',
  entitlements: 'entitlement',
  events:
    'checkin event event_export event_form event_form_version event_staff form_lint_rule registration ticket',
  feed: 'content_report post',
  files: 'file',
  identity: 'admin_surface edu_verification platform_role_assignment session user',
  ingest: 'imported_event ingest_social_optout ingest_source',
  kvkk: 'breach_incident dsr retention_policy subprocessor',
  ledger: 'payout',
  messaging: 'club_inquiry contact_block contact_request conversation',
  notify: 'email_suppression notification notification_pref push_token web_push_subscription',
  orders: 'order order_line',
  orgs: 'org org_invitation org_member',
  outreach: 'dispatch segment',
  parties: 'bank_account legal_party legal_party_document payee',
  payments:
    'collection_account incoming_transfer payment receivable_collection refund refund_request',
  pipeline: 'pipeline_item pipeline_note',
  students: 'access_grant student_cv student_profile',
  talent: 'talent_config_version talent_distribution talent_subject',
};

/**
 * Sözleşmedeki işlem kodlarının (`x-koro-action`: modül.varlık.iş) varlıkları. Kayıt türü değildir, yeni türün
 * habercisidir: buraya yeni varlık eklenince Go'nun o işlemi hangi `resource_type` ile yazdığına bakılır.
 */
const ENTITIES: Record<string, string> = {
  audit: 'chain event',
  billing: 'integration invoice',
  catalog: 'offering policy service',
  consent: 'iys_webhook notice purpose record',
  directory: 'club club_claim department skill university',
  discovery: 'profile',
  entitlements: 'entitlement usage',
  events:
    'attendance checkin club_event event export form lint_rule registration staff staff_event ticket',
  feed: 'feed follow hide moderation_action mute org post reaction report review_queue save',
  files: 'file upload',
  identity:
    'account edu_verification email email_change mfa mfa_change mfa_recovery password phone platform_role session sms_mfa sms_reset user',
  ingest: 'imported_club imported_event instagram instagram_webhook quick_import source suggestion',
  kvkk: 'breach destruction_log dsr metrics retention_policy subprocessor',
  ledger: 'balance iban journal payable payout',
  messaging:
    'block club_inquiry club_inquiry_block club_inquiry_message club_inquiry_status contact_request conversation message message_report',
  notify: 'delivery in_app preference provider_webhook push_token suppression',
  orders: 'line order',
  orgs: 'company invitation member membership org ownership',
  outreach: 'audience dispatch segment',
  parties: 'bank_account document iban legal_party payee',
  payments: 'collection_account iban payment receivable refund refund_request transfer',
  pipeline: 'calendar item note',
  recommend: 'recommendation',
  stats: 'club company home platform public_summary queues university',
  students: 'access_grant cv privacy profile profile_section',
  talent: 'config distribution neutralization report reversal',
};

const flat = (byModule: Record<string, string>) =>
  Object.entries(byModule).flatMap(([module, names]) =>
    names.split(' ').map((name) => ({ module, name })),
  );

describe('ilgili kaydın adı (WEB-215)', () => {
  const types = flat(RECORDED)
    .map(({ name }) => name)
    .sort();

  /** Backend'in işlem ucu olmadan yazdığı yeni türü ve var olan varlığın yeni türünü bu test göremez. */
  it('Go’nun yazdığı her türün iki dilde adı var; fazlası yok', () => {
    expect(new Set(types).size).toBe(types.length);
    for (const names of [tr.audit.resources, en.audit.resources]) {
      expect(Object.keys(names).sort()).toEqual(types);
      const values = Object.values(names);
      expect(values.filter((name, i) => !name.trim() || values.indexOf(name) !== i)).toEqual([]);
    }
  });

  it('sözleşmeye yeni varlık gelince düşer: kaydının türüne bak, adı yoksa ekle, sonra listeye yaz', () => {
    const contract = readFileSync(join(process.cwd(), 'api/openapi.yaml'), 'utf8');
    const inContract = new Set(
      [...contract.matchAll(/^ +x-koro-action: (\w+\.\w+)\.\w+$/gm)].map((match) => match[1]!),
    );
    expect([...inContract].sort()).toEqual(
      flat(ENTITIES)
        .map(({ module, name }) => `${module}.${name}`)
        .sort(),
    );
  });

  it('okunur ad; kod yalnız istenince, soluk', () => {
    const { container, unmount } = renderWithProviders(<ResourceName type="org_member" />, {
      locale: 'en',
    });
    expect(container.textContent).toBe('Membership');
    unmount();
    renderWithProviders(<ResourceName type="org_member" withCode />);
    expect(screen.getByText('Üyelik')).toBeTruthy();
    const code = document.querySelector('code')!;
    expect(code.textContent).toBe('org_member');
    expect(code.className).toContain('text-muted-foreground');
  });

  it('sözlükte olmayan tür ham hâliyle, bir kez görünür', () => {
    const { container } = renderWithProviders(<ResourceName type="future_thing" withCode />);
    expect(container.textContent).toBe('future_thing');
    expect(container.querySelectorAll('code')).toHaveLength(1);
  });
});
