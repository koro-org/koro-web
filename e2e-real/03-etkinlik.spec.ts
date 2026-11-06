import tr from '@/messages/tr.json' with { type: 'json' };

import { DEMO, RUN } from './env';
import { publishClubEvent, registerForEvent } from './events';
import { myOrgId, openUser, signIn } from './session';
import { expect, test } from './test';

/**
 * Kulüp etkinlik oluşturur, öğrenci kaydolup biletini açar (kritik akışlar 3 + 4). Kulüp: taslak → boş formun ilk sürümü →
 * yayımla (`publishClubEvent`). Öğrenci: public sayfadan kayıt (`registerForEvent`) → bilet (QR + giriş kodu, Go'dan
 * tarayıcıda okunur).
 */
test('kulüp etkinlik açıp yayımlar; öğrenci kaydolur ve biletini görür', async ({
  page,
  browser,
}) => {
  const event = { title: `Gerçek Uçtan Uca Buluşması ${RUN}`, slug: `gercek-uctan-uca-${RUN}` };

  await signIn(page, DEMO.clubAdmin);
  const orgId = await myOrgId(page, 'club', 'club_admin');
  const eventId = await publishClubEvent(page, orgId, event);

  const student = await openUser(browser);
  await signIn(student, DEMO.student);
  const registration = await registerForEvent(student, eventId, event);

  await student.goto(`${registration}/bilet`);
  const studentMain = student.getByRole('main');
  const ticket = tr.myEvents.ticket;
  await expect(studentMain.getByRole('img', { name: ticket.qrLabel })).toBeVisible();
  await expect(studentMain.getByText(ticket.manualCode, { exact: true })).toBeVisible();
  await student.context().close();
});
