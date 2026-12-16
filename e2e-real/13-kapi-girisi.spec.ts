import tr from '@/messages/tr.json' with { type: 'json' };
import { MY_STAFF_EVENTS_PATH, orgPanelPaths } from '@/lib/routes';

import { startsWith } from './data';
import { DEMO, RUN } from './env';
import { publishClubEvent, registerForEvent } from './events';
import { myOrgId, openUser, registerAccount, signIn } from './session';
import { expect, test } from './test';

/**
 * Kapı girişi (WEB-071; uyum #116, #20). Kulüp yöneticisi kapı kontrolü açık etkinlik yayımlar ve kulüp üyesi olmayan bir
 * hesabı e-postasıyla "bilet okutma" görevlisi yapar; öğrenci kaydolup biletindeki elle giriş kodunu alır. Görevli
 * "Görevli olduğum etkinlikler"den kapı ekranını açar: bilinmeyen kod reddedilir, öğrencinin kodu girişi kaydeder, aynı
 * kodun yeniden okutulması ilk okutmayı söyler ve ikinci giriş yazmaz. Öğrenci biletini "Katıldın" görür. Kamera ile QR okuma
 * web'de yok (`checkin-desk.tsx`), mobil issue'su ayrı.
 */
test('görevli elle kodla girişi kaydeder; ikinci okutma reddedilir, öğrenci katıldı görünür', async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  const event = { title: `Gerçek Kapı Buluşması ${RUN}`, slug: `gercek-kapi-${RUN}` };
  const checkin = tr.checkin;

  const door = await openUser(browser);
  const staffEmail = await registerAccount(door, 'student', { label: 'gorevli' });

  await signIn(page, DEMO.clubAdmin);
  const orgId = await myOrgId(page, 'club', 'club_admin');
  const eventId = await publishClubEvent(page, orgId, { ...event, checkin: true });

  await test.step('kulüp görevli ekler', async () => {
    const staff = tr.eventsManage.staff;
    const main = page.getByRole('main');
    await page.goto(orgPanelPaths('club', orgId).event(eventId).staff);
    await main.getByLabel(staff.email, { exact: true }).fill(staffEmail);
    await main.getByRole('button', { name: staff.add, exact: true }).click();
    await expect(main.getByText(staff.added, { exact: true })).toBeVisible();
  });

  const student = await openUser(browser);
  const { registration, code } =
    await test.step('öğrenci kaydolur, bilet kodunu alır', async () => {
      await signIn(student, DEMO.student);
      const registration = await registerForEvent(student, eventId, event);
      await student.goto(registration);
      const shown = student
        .getByRole('main')
        .getByText(tr.tickets.detail.manualCode, { exact: true })
        .locator('xpath=following-sibling::strong');
      return { registration, code: (await shown.innerText()).trim() };
    });
  expect(code).not.toBe('');

  const main = door.getByRole('main');
  await test.step('görevli kapı ekranını açar', async () => {
    const staff = tr.myEvents.staff;
    await signIn(door, staffEmail);
    await door.goto(MY_STAFF_EVENTS_PATH);
    const card = main
      .getByRole('article')
      .filter({ has: door.getByRole('heading', { name: event.title }) });
    await expect(card.getByText(staff.doorAccesses.scanner, { exact: true })).toBeVisible();
    await card.getByRole('link', { name: staff.doorLink, exact: true }).click();
    await door.waitForURL(`**${orgPanelPaths('club', orgId).event(eventId).door}`);
    await expect(main.getByRole('heading', { name: checkin.desk.title })).toBeVisible();
  });

  const scan = async (value: string) => {
    await main.getByLabel(checkin.desk.code, { exact: true }).fill(value);
    await main.getByRole('button', { name: checkin.desk.submit, exact: true }).click();
  };
  const result = (text: string) => main.getByRole('status').getByText(text, { exact: true });
  const counter = main
    .getByRole('region', { name: checkin.stats.title })
    .locator(`dt:text-is("${checkin.stats.checkedIn}") + dd`);
  const scans = main
    .getByRole('region', { name: checkin.list.title })
    .getByText(checkin.list.methods.manual_code, { exact: true });

  await test.step('bilinmeyen kod reddedilir, giriş yazılmaz', async () => {
    await scan('ZZZZZZZZ');
    await expect(result(checkin.results.not_found)).toBeVisible();
    await expect(counter).toHaveText('0');
  });

  await test.step('biletin kodu girişi kaydeder', async () => {
    await scan(code);
    await expect(result(checkin.results.ok)).toBeVisible();
    await expect(counter).toHaveText('1');
    await expect(scans).toHaveCount(1);
  });

  await test.step('aynı kod ilk okutmayı söyler, ikinci giriş yazılmaz', async () => {
    await scan(code);
    await expect(result(checkin.results.already_checked_in)).toBeVisible();
    await expect(
      main.getByRole('status').getByText(startsWith(checkin.results.previous.split('{')[0]!)),
    ).toBeVisible();
    await door.reload();
    await expect(counter).toHaveText('1');
    await expect(scans).toHaveCount(1);
  });

  await test.step('öğrenci kaydını katıldı görür', async () => {
    // Bilet sayfası (koro-design `bilet.html`, WEB-110): giriş yapılan kaydın bileti "Katıldın" der.
    const ticket = tr.tickets.detail;
    await student.goto(registration);
    await expect(
      student
        .getByRole('main')
        .getByRole('group', { name: ticket.ticketLabel, exact: true })
        .getByText(ticket.attended, { exact: true }),
    ).toBeVisible();
  });

  for (const other of [door, student]) await other.context().close();
});
