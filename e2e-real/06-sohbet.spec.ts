import tr from '@/messages/tr.json' with { type: 'json' };

import { fmt } from './data';
import { DEMO, RUN } from './env';
import { api, myOrgId, openUser, signIn } from './session';
import { expect, test } from './test';

/**
 * Sohbet (kritik akış 7): öğrenci iletişim talebini kabul eder, kabulden doğrudan açılan konuşmaya gider (Go'nun
 * `conversation_id`'si, BE-162b) ve yazar; mesaj şirket tarafında görünür, işe alımcı öğrencinin mesajını şikâyet eder
 * (mesaj şikâyeti, BE-162b). Hazırlık (akışın konusu değil) aynı origin API'den: öğrenci keşfe açılır (`updateMyPrivacy`, yayımlı
 * `discovery_profile` rıza metniyle; metin `e2e-real/prep.sql`), işe alımcı (`demo.ik`, MFA istemeyen rol) keşifte
 * takma adı bulup talep gönderir (`createContactRequest`; `discovery_access` + `contact_request` hakkı prep.sql'de).
 * Keşif toplamda 10'dan az eşleşmede boş döner (k ≥ 10, T-68): eşiği prep.sql'in başka üniversiteden keşfe açtığı 10
 * demo öğrenci doldurur; demo öğrenci, takma adı şirkete özgü olduğundan, profildeki üniversitesiyle seçilir.
 */
type Notice = { notice_version_id: string; body_sha256: string };
type University = { university: { university_id: string } };
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

test('öğrenci iletişim talebini kabul edip mesaj yazar; şirket mesajı görür', async ({
  page,
  browser,
}) => {
  await signIn(page, DEMO.student);
  const own = await api<University>(page, 'GET', '/api/v1/me/student-profile');
  const notices = await api<{ items: Notice[] }>(
    page,
    'GET',
    '/api/v1/notices/current?audience=student&kind=consent_text&purpose_code=discovery_profile',
  );
  const text = notices.items[0];
  if (!text) throw new Error('discovery_profile rıza metni yok (e2e-real/prep.sql koşmadı mı?)');
  await api(page, 'PATCH', '/api/v1/me/privacy', {
    discoverable: true,
    consent: {
      discovery_profile: {
        notice_version_id: text.notice_version_id,
        text_sha256: text.body_sha256,
      },
    },
  });

  const recruiter = await openUser(browser);
  await signIn(recruiter, DEMO.recruiter);
  const orgId = await myOrgId(recruiter, 'company');
  const profiles = await api<{ items: ({ anon_id: string } & University)[] }>(
    recruiter,
    'GET',
    `/api/v1/orgs/${orgId}/discovery/profiles?limit=20`,
  );
  // Keşfe açık öğrenciler: prep.sql'in 10'u (başka üniversite) + yukarıdaki; kendi üniversitesinden tek o.
  const mine = profiles.items.filter(
    (p) => p.university.university_id === own.university.university_id,
  );
  expect(mine).toHaveLength(1);
  const subject = `Gerçek uçtan uca görüşme ${RUN}`;
  const request = await api<{ request_id: string }>(
    recruiter,
    'POST',
    `/api/v1/orgs/${orgId}/contact-requests`,
    {
      anon_id: mine[0]!.anon_id,
      subject,
      message: 'Staj programımız hakkında seninle görüşmek isteriz.',
    },
    { idempotent: true },
  );

  // Öğrenci: talebi kabul eder, konuşmaya yazar.
  await page.goto(`/mesajlar/talepler/${request.request_id}`);
  const main = page.getByRole('main');
  // WEB-111 tek kutu: konu gelen kutusunun satırlarında da yazar; talebin başındaki "Konu: …" satırı ayırt eder.
  await expect(
    main.getByText(fmt(tr.messages.subject, { subject }), { exact: true }),
  ).toBeVisible();
  const respond = tr.messages.respond;
  // WEB-111: "Kabul et" formu gönderir (e-posta paylaşımı ayrı kutu, varsayılan kapalı).
  await main.getByRole('button', { name: respond.accept, exact: true }).click();
  // Kabul yanıtındaki conversation_id ile doğrudan konuşmaya (BE-162b).
  await page.waitForURL(new RegExp(`/mesajlar/${UUID}$`));

  const message = `Merhaba, görüşmeye açığım. (${RUN})`;
  const composer = tr.conversations.composer;
  await main.getByLabel(composer.label, { exact: true }).fill(message);
  await main.getByRole('button', { name: composer.submit, exact: true }).click();
  // Mesajlar bölgesi (geniş ekranda gelen kutusunun satırı da son mesajı gösterir).
  const detail = tr.conversations.detail;
  await expect(
    main.getByRole('region', { name: detail.messagesTitle, exact: true }).getByText(message),
  ).toBeVisible();

  // Şirket tarafı: aynı konuşmada öğrencinin mesajı.
  const conversations = await api<{ items: { conversation_id: string }[] }>(
    recruiter,
    'GET',
    `/api/v1/orgs/${orgId}/conversations?limit=20`,
  );
  const conversationId = conversations.items[0]?.conversation_id;
  if (!conversationId) throw new Error('şirketin konuşma listesi boş');
  await recruiter.goto(`/sirket/${orgId}/konusmalar/${conversationId}`);
  // WEB-114 bölünmüş görünüm: soldaki konuşma satırı da son mesajı gösterir; balonlar konuşmanın mesajlar bölgesinde.
  const thread = recruiter
    .getByRole('main')
    .getByRole('region', { name: detail.messagesTitle, exact: true });
  await expect(thread.getByText(message)).toBeVisible();

  // Mesaj şikâyeti (BE-162b): işe alımcı öğrencinin mesajını şikâyet eder; Go şikâyeti moderasyon kuyruğuna alır.
  const report = tr.feed.report;
  const item = thread.getByRole('listitem').filter({ hasText: message });
  await item.getByRole('button', { name: detail.reportMessage, exact: true }).click();
  await item.getByLabel(report.reasons.spam, { exact: true }).check();
  await item.getByRole('button', { name: report.submit, exact: true }).click();
  await expect(item.getByRole('status')).toHaveText(report.created);
  await recruiter.context().close();
});
