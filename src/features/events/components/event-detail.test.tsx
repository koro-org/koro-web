// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { toEtkinlikKaynagi } from '@/components/koro/kaynak';
import tr from '@/messages/tr.json';
import { publicEvent } from '@/test/fixtures/public';
import { renderWithProviders } from '@/test/render';

import { toEventView } from '../view';
import { EventDetails, type RegistrationSlot } from './event-details';
import { ImportedEventDetail, type ImportedEventDetailView } from './imported-event-detail';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const D = tr.events.detail;
const URL_ = 'https://koro.example/etkinlikler/e1-go-atolyesi';
/** Taklit üreticisi kontenjan ve sayıyı rastgele verir; testler sabit tabanla başlar. */
const view = (over: Parameters<typeof publicEvent>[0] = {}) =>
  toEventView(
    publicEvent({ capacity: undefined, confirmed_count: 0, waitlist_enabled: false, ...over }),
  )!;

/** Kayıt yuvasının yerine sade düğme: kaç kez ve hangi durumla çağrıldığı denetlenir. */
function slot() {
  const calls: Parameters<RegistrationSlot>[0][] = [];
  const action: RegistrationSlot = (cta) => {
    calls.push(cta);
    return (
      <>
        <button type="button">{cta.waitlist ? D.waitlistJoin : tr.registration.start}</button>
        {cta.note}
      </>
    );
  };
  return { action, calls };
}

describe('EventDetails (D şablonu, Koro etkinliği)', () => {
  it('tek h1, tek tarih satırı, JSON-LD; kayıt eylemi kartta ve mobil çubukta', () => {
    const { action, calls } = slot();
    const { container } = renderWithProviders(
      <EventDetails
        event={view({ confirmed_count: 48 })}
        url={URL_}
        organizerUrl="https://koro.example/kulupler/odtu-robotik"
        action={action}
      />,
    );
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByText('Çar 10 Mar · 18:00–21:00')).toBeTruthy();
    const ld = container.querySelector('script[type="application/ld+json"]');
    expect(JSON.parse(ld!.textContent!)).toMatchObject({ '@type': 'Event', url: URL_ });
    // Kart (masaüstü) ve çubuk (mobil): aynı eylem iki yerde, her genişlikte biri görünür.
    expect(calls).toHaveLength(2);
    const card = screen.getByRole('region', { name: D.participation });
    expect(within(card).getByRole('button', { name: 'Etkinliğe kaydol' })).toBeTruthy();
    expect(within(card).getByText('48 kişi katılıyor')).toBeTruthy();
    const bar = container.querySelector('[data-koro-eylem-cubugu]')!;
    expect(
      within(bar as HTMLElement).getByRole('button', { name: 'Etkinliğe kaydol' }),
    ).toBeTruthy();
    // İkincil simgeler: paylaş, takvime ekle.
    expect(screen.getByRole('button', { name: D.share })).toBeTruthy();
    expect(screen.getByRole('link', { name: D.addToCalendar }).getAttribute('download')).toBe(
      'go-atolyesi.ics',
    );
  });

  it('açıklama cümleleri yok: kontenjan, bekleme listesi, onaylı kayıt, çevrim içi notu', () => {
    const { action } = slot();
    const { container } = renderWithProviders(
      <EventDetails
        event={view({ capacity: 120, waitlist_enabled: true, registration_mode: 'manual' })}
        url={URL_}
        action={action}
      />,
    );
    const text = container.textContent!;
    for (const gone of [
      'kişilik kontenjan',
      'bekleme listesi açılır',
      'düzenleyicinin onayıyla',
      'katılımcılarla paylaşılır',
      'Kayıt açılışı',
      'Başlangıç',
    ]) {
      expect(text).not.toContain(gone);
    }
    // Hibrit etkinlik: yer satırı ve kısa çevrim içi satırı.
    expect(screen.getByText(D.onlineAfterRegistration)).toBeTruthy();
  });

  it('kontenjan dolu + bekleme listesi: eylem "Bekleme listesine gir" ile çağrılır', () => {
    const { action, calls } = slot();
    renderWithProviders(
      <EventDetails
        event={view({ capacity: 20, confirmed_count: 20, waitlist_enabled: true })}
        action={action}
      />,
    );
    expect(calls[0]).toMatchObject({ waitlist: true });
    expect(screen.getAllByRole('button', { name: D.waitlistJoin })).toHaveLength(2);
  });

  it('kayıt gerekmez: birincil "Takvime ekle" (iCalendar); kayıt eylemi çağrılmaz', () => {
    const { action, calls } = slot();
    renderWithProviders(
      <EventDetails event={view({ requires_registration: false })} url={URL_} action={action} />,
    );
    expect(calls).toHaveLength(0);
    const links = screen.getAllByRole('link', { name: D.addToCalendar });
    expect(links).toHaveLength(2); // kart + çubuk; ikincil simge tekrarlanmaz
    expect(links[0]!.getAttribute('href')).toMatch(/^data:text\/calendar;charset=utf-8,BEGIN/);
    expect(screen.getAllByText(D.notes.notRequired).length).toBeGreaterThan(0);
  });

  it('iptal: düğme yok, tek satır gerekçeyle; oturumlu görünümde JSON-LD ve paylaş yok', () => {
    const { action, calls } = slot();
    const { container } = renderWithProviders(
      <EventDetails event={view({ status: 'cancelled', cancel_reason: 'Hava' })} action={action} />,
    );
    expect(calls).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Etkinliğe kaydol' })).toBeNull();
    expect(screen.getAllByText('İptal edildi: Hava').length).toBeGreaterThan(0);
    expect(container.querySelector('script[type="application/ld+json"]')).toBeNull();
    expect(screen.queryByRole('button', { name: D.share })).toBeNull();
  });

  it('K02: kontenjan dolu, liste yok: okurun kaydı için yuva "closed" ile çağrılır; yuva yoksa "Dolu"', () => {
    const { action, calls } = slot();
    renderWithProviders(
      <EventDetails event={view({ capacity: 2, confirmed_count: 2 })} url={URL_} action={action} />,
    );
    expect(calls).toHaveLength(2);
    expect(calls[0]).toMatchObject({ closed: { key: 'full' }, full: true, waitlist: false });
    expect(calls[0]!.timing).toMatchObject({
      startsAt: '2027-03-10T15:00:00Z',
      timeZone: 'Europe/Istanbul',
    });
    cleanup();
    renderWithProviders(
      <EventDetails event={view({ capacity: 2, confirmed_count: 2 })} url={URL_} />,
    );
    expect(screen.getAllByText(D.notes.fullBadge).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Etkinliğe kaydol' })).toBeNull();
  });

  it('K04: elle onaylı dolu etkinlikte yuva bekleme listesiyle değil onayla çağrılır', () => {
    const { action, calls } = slot();
    renderWithProviders(
      <EventDetails
        event={view({
          capacity: 2,
          confirmed_count: 2,
          waitlist_enabled: true,
          registration_mode: 'manual',
        })}
        action={action}
      />,
    );
    expect(calls[0]).toMatchObject({ waitlist: false, approval: true, full: true });
  });

  it('K01: çevrim içi satırı okura göre yuvadan; yoksa "bağlantı kayıttan sonra"', () => {
    renderWithProviders(
      <EventDetails
        event={view({ format: 'online' })}
        online={<a href="https://meet.example/go">{D.onlineJoin}</a>}
      />,
    );
    expect(screen.getByRole('link', { name: 'Çevrim içi katıl' }).getAttribute('href')).toBe(
      'https://meet.example/go',
    );
    expect(screen.queryByText(D.onlineAfterRegistration)).toBeNull();
  });

  it('biten etkinlikte durum tarih satırında bir kez görünür, kayıt çubuğu yoktur', () => {
    const { container } = renderWithProviders(
      <EventDetails event={view({ status: 'completed' })} url={URL_} />,
    );
    expect(screen.getByText(D.notes.ended).closest('li')?.querySelector('time')).toBeTruthy();
    expect(
      container.querySelector('[data-koro-eylem-cubugu], [data-slot="event-card"]'),
    ).toBeNull();
    expect(screen.getByRole('button', { name: D.share })).toBeTruthy();
  });

  it('kapak yoksa yedek kapak, varsa kırpılmayan görsel', () => {
    const { container, unmount } = renderWithProviders(<EventDetails event={view()} />);
    expect(container.querySelector('[data-slot="kirpma-kapak"]')).toBeTruthy();
    unmount();
    const cover = 'https://media.koro.example/koro-public/event-cover/ef56.webp';
    renderWithProviders(
      <EventDetails
        event={toEventView(
          publicEvent({ cover_public_url: cover, capacity: undefined, confirmed_count: 0 }),
          'https://media.koro.example',
        )!}
      />,
    );
    const img = screen.getByRole('img', { name: 'Go atölyesi kapak görseli' });
    expect(img.getAttribute('src')).toBe(cover);
    expect(img.className).toContain('object-contain');
  });
});

const POST = 'https://www.instagram.com/p/C0ABC123/';
function imported(over: Partial<ImportedEventDetailView> = {}): ImportedEventDetailView {
  return {
    title: 'Robotik Atölyesi',
    startsAt: '2026-12-05T13:00:00Z',
    endsAt: '2026-12-05T15:00:00Z',
    allDay: false,
    timeZone: 'Europe/Istanbul',
    locationText: 'B-204',
    source: toEtkinlikKaynagi({
      host: 'www.instagram.com',
      handle: '@skylabytu',
      url: POST,
      publishedAt: '2026-11-28T09:00:00Z',
    })!,
    club: { name: 'Sky Lab', href: '/kulupler/sky-lab' },
    ...over,
  };
}

describe('ImportedEventDetail (toplanan etkinlik varyantı)', () => {
  it('Instagram kaynağı: birincil "Instagram\'da gör ↗" gönderiye; "Etkinliğe kaydol" ve gömme yok', () => {
    const { container } = renderWithProviders(
      <ImportedEventDetail event={imported()} report={<button type="button">Bildir</button>} />,
    );
    const primary = screen.getAllByRole('link', {
      name: new RegExp(tr.koro.source.viewOnInstagram),
    });
    expect(primary).toHaveLength(2); // kart + mobil çubuk; kaynak satırında tekrar yok
    for (const link of primary) {
      expect(link.getAttribute('href')).toBe(POST);
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toContain('nofollow');
    }
    const text = container.textContent!;
    expect(text).not.toContain('Etkinliğe kaydol');
    expect(text).not.toMatch(/otomatik/i);
    expect(screen.getByText('Kaynak: @skylabytu · Instagram · 28 Kas')).toBeTruthy();
    const bar = container.querySelector('[data-koro-eylem-cubugu]');
    expect(bar?.querySelector('strong')?.textContent).toBe('Cmt 5 Ara · 16:00');
    expect(bar?.textContent).not.toContain('instagram.com');
    expect(
      container.querySelector('iframe, blockquote, script, svg[aria-label*="Instagram"]'),
    ).toBeNull();
    // Afiş yoksa yedek kapak.
    expect(container.querySelector('[data-slot="kirpma-kapak"]')).toBeTruthy();
    expect(screen.getByText(D.reportPrompt)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Bildir' })).toBeTruthy();
  });

  it('dış form varsa birincil "Formu aç ↗"; kaynak satırında "Instagram\'da gör"', () => {
    renderWithProviders(
      <ImportedEventDetail event={imported({ formUrl: 'https://forms.example/basvur' })} />,
    );
    const form = screen.getAllByRole('link', {
      name: new RegExp(tr.importedEvents.detail.openForm),
    });
    expect(form[0]!.getAttribute('href')).toBe('https://forms.example/basvur');
    expect(
      screen.getAllByRole('link', { name: new RegExp(tr.koro.source.viewOnInstagram) }),
    ).toHaveLength(1);
  });

  it('web kaynağı: "Paylaşımı gör ↗"; afiş kırpılmadan; güvensiz form adresi düşer', () => {
    const poster = 'https://media.koro.example/koro-public/imported/ab12.webp';
    renderWithProviders(
      <ImportedEventDetail
        event={imported({
          formUrl: 'javascript:alert(1)',
          posterUrl: poster,
          source: toEtkinlikKaynagi({ host: 'ytu.edu.tr', url: 'https://ytu.edu.tr/e/1' })!,
        })}
      />,
    );
    expect(screen.getAllByRole('link', { name: new RegExp(D.viewPost) })).toHaveLength(2);
    expect(
      screen.queryByRole('link', { name: new RegExp(tr.importedEvents.detail.openForm) }),
    ).toBeNull();
    const img = screen.getByRole('img', { name: 'Robotik Atölyesi afişi' });
    expect(img.getAttribute('src')).toBe(poster);
    expect(img.className).toContain('object-contain');
    expect(screen.getAllByText(/Kaynak: ytu\.edu\.tr/)).toHaveLength(1);
  });
});
