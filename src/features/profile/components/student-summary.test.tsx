// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import { cloneElement, Fragment, type ReactElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getListMyRegistrationsMockHandler } from '@/lib/api/generated/endpoints/events/events.msw';
import { getGetMeResponseMock } from '@/lib/api/generated/endpoints/identity/identity.msw';
import { getListMyContactRequestsMockHandler } from '@/lib/api/generated/endpoints/messaging/messaging.msw';
import { getGetMyPrivacyMockHandler } from '@/lib/api/generated/endpoints/students/students.msw';
import type {
  ContactRequestStudentDTO,
  MeDTO,
  RegistrationSelfDTO,
  StudentPrivacyDTO,
} from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { problem, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

const incoming = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock('next/headers', () => ({ headers: async () => incoming.headers }));
vi.mock('@/i18n/navigation', async () => ({
  ...(await import('@/test/navigation-mock')).navigationMock,
  redirect: ({ href }: { href: string }) => {
    throw Object.assign(new Error('NEXT_REDIRECT'), {
      digest: `NEXT_REDIRECT;replace;${href};307;`,
    });
  },
}));
vi.mock('next-intl/server', () => ({
  getLocale: async () => 'tr',
  getFormatter: async () => createFormatter({ locale: 'tr', timeZone: 'Europe/Istanbul' }),
  getTranslations: async (arg?: string | { namespace?: string }) =>
    createTranslator({
      locale: 'tr',
      messages: tr,
      namespace: (typeof arg === 'string' ? arg : arg?.namespace) as never,
    }),
}));

const { ACTIVE_REGISTRATION_STATUSES, loadUpcomingRegistrations, SUMMARY_SIZE } =
  await import('../server/summary');
const { StudentSummary } = await import('./student-summary');
const { Dashboard } = await import('./dashboard');

const S = tr.profile.dashboard.summary;
const REGISTRATIONS = '/api/v1/me/registrations';
const REQUESTS = '/api/v1/me/contact-requests';
const PRIVACY = '/api/v1/me/privacy';

const registration: RegistrationSelfDTO = {
  registration_id: 'r1',
  status: 'confirmed',
  ticket_available: true,
  waitlist_position: null,
  created_at: '2026-11-01T09:00:00Z',
  event: {
    event_id: 'e1',
    slug: 'kariyer',
    title: 'Kariyer Günü',
    starts_at: '2026-12-10T09:00:00Z',
    ends_at: '2026-12-10T15:00:00Z',
    display_timezone: 'Europe/Istanbul',
    status: 'published',
  },
};

const request = {
  request_id: 'c1',
  status: 'pending',
  subject: 'Staj görüşmesi',
  message: 'Merhaba',
  company: { name: 'Örnek A.Ş.' },
  created_at: '2026-11-01T09:00:00Z',
  expires_at: '2026-11-15T09:00:00Z',
} as ContactRequestStudentDTO;

const privacy: StudentPrivacyDTO = {
  discoverable: true,
  show_contact_on_grant: false,
  show_clubs_on_grant: false,
  recommendation_choice: 'default',
  activity_ranking_choice: 'disabled',
};

function allOk() {
  server.use(
    getListMyRegistrationsMockHandler({ items: [registration] }),
    getListMyContactRequestsMockHandler({ items: [request] }),
    getGetMyPrivacyMockHandler(privacy),
  );
}

async function draw(node: ReactNode) {
  return renderWithProviders((await resolveServerTree(node)) as ReactElement);
}

const card = (name: string) => within(screen.getByRole('region', { name }));

beforeEach(() => {
  incoming.headers = new Headers({ cookie: '__Host-koro_session=tok' });
});

describe('öğrenci paneli özeti', () => {
  it('kayıt, talep ve gizlilik kartları ilgili sayfalara bağlanır', async () => {
    allOk();
    await draw(<StudentSummary isMinor={false} />);

    const registrations = card(S.registrationsTitle);
    expect(registrations.getByRole('link', { name: 'Kariyer Günü' }).getAttribute('href')).toBe(
      '/biletler/r1',
    );
    expect(registrations.getByText(tr.myEvents.statuses.confirmed)).toBeTruthy();
    expect(
      registrations.getByRole('link', { name: tr.myEvents.ticketLink }).getAttribute('href'),
    ).toBe('/biletler/r1');
    expect(registrations.getByRole('link', { name: S.allRegistrations }).getAttribute('href')).toBe(
      '/biletler',
    );

    const requests = card(S.requestsTitle);
    expect(requests.getByRole('link', { name: 'Staj görüşmesi' }).getAttribute('href')).toBe(
      '/mesajlar/talepler/c1',
    );
    expect(requests.getByText(/Örnek A\.Ş\./)).toBeTruthy();
    expect(requests.getByRole('link', { name: S.allRequests }).getAttribute('href')).toBe(
      '/mesajlar',
    );

    const status = card(S.privacyTitle);
    expect(status.getAllByText(S.on)).toHaveLength(1);
    expect(status.getAllByText(S.off)).toHaveLength(2);
    expect(status.getByText(tr.privacy.settings.rankingOptions.disabled)).toBeTruthy();
    expect(status.getByRole('link', { name: S.privacyLink }).getAttribute('href')).toBe(
      '/ayarlar/gizlilik',
    );
  });

  it('uzunluğu bilinmeyen kart işaretli, gelen kart değil: altındakiler yalnız onu bekler (WEB-214)', async () => {
    allOk();
    // Yükleniyor hâli: `Suspense` yedekleri (veri kartları hiç çizilmeden).
    const summary = await StudentSummary({ isMinor: false });
    const cards = (summary.props as { children: ReactElement<{ fallback: ReactElement }>[] })
      .children;
    const { container, unmount } = renderWithProviders(
      cloneElement(
        summary,
        undefined,
        cards.map((slot, i) => <Fragment key={i}>{slot.props.fallback}</Fragment>),
      ),
    );
    expect(container.querySelectorAll('[data-sirali] > [data-uzunluk="belirsiz"]')).toHaveLength(3);
    unmount();
    const drawn = await draw(<StudentSummary isMinor={false} />);
    expect(drawn.container.querySelector('[data-sirali]')).not.toBeNull();
    expect(drawn.container.querySelector('[data-uzunluk]')).toBeNull();
  });

  it('kayıtlar yaklaşan + geçerli durumlarla, talepler yalnız bekleyen olarak ve sınırlı okunur', async () => {
    let registrationUrl: URL | undefined;
    let requestUrl: URL | undefined;
    server.use(
      getListMyRegistrationsMockHandler(({ request: r }) => {
        registrationUrl = new URL(r.url);
        return { items: [] };
      }),
      getListMyContactRequestsMockHandler(({ request: r }) => {
        requestUrl = new URL(r.url);
        return { items: [] };
      }),
      getGetMyPrivacyMockHandler(privacy),
    );
    await draw(<StudentSummary isMinor={false} />);
    expect(registrationUrl?.searchParams.get('upcoming')).toBe('true');
    expect(registrationUrl?.searchParams.get('limit')).toBe(String(SUMMARY_SIZE));
    expect(registrationUrl?.searchParams.getAll('status')).toEqual([
      ...ACTIVE_REGISTRATION_STATUSES,
    ]);
    expect(requestUrl?.searchParams.get('status')).toBe('pending');
    expect(requestUrl?.searchParams.get('limit')).toBe(String(SUMMARY_SIZE));
  });

  it('boş durumlar: kayıt ve talep yoksa ne olmadığını söyler, bağlantılar kalır', async () => {
    server.use(
      getListMyRegistrationsMockHandler({ items: [] }),
      getListMyContactRequestsMockHandler({ items: [] }),
      getGetMyPrivacyMockHandler(privacy),
    );
    await draw(<StudentSummary isMinor={false} />);
    const registrations = card(S.registrationsTitle);
    expect(registrations.getByText(S.registrationsEmpty)).toBeTruthy();
    expect(registrations.getByRole('link', { name: S.browseEvents }).getAttribute('href')).toBe(
      '/etkinlikler',
    );
    expect(card(S.requestsTitle).getByText(S.requestsEmpty)).toBeTruthy();
    expect(card(S.requestsTitle).getByRole('link', { name: S.allRequests })).toBeTruthy();
  });

  it('doğrulaması olmayan öğrencide gizlilik kartı gerekçeyi gösterir, eylemi tekrarlamaz', async () => {
    allOk();
    server.use(problem('get', PRIVACY, { status: 403, code: 'students.verification_required' }));
    await draw(<StudentSummary isMinor={false} />);
    const status = card(S.privacyTitle);
    expect(status.getByText(S.privacyUnverified)).toBeTruthy();
    expect(status.queryByRole('link')).toBeNull();
    expect(screen.queryByText(S.failed)).toBeNull();
  });

  it.each([
    [REGISTRATIONS, S.registrationsTitle],
    [REQUESTS, S.requestsTitle],
    [PRIVACY, S.privacyTitle],
  ])('%s hatası yalnız kendi kartını düşürür', async (path, title) => {
    allOk();
    server.use(problem('get', path, { status: 503, code: 'unavailable' }));
    await draw(<StudentSummary isMinor={false} />);
    expect(card(title).getByText(S.failed)).toBeTruthy();
    expect(screen.getAllByText(S.failed)).toHaveLength(1);
    // Düşen kartın sayfa bağlantısı durur; öteki kartlar veriyle çizilir.
    expect(within(screen.getByRole('region', { name: title })).getByRole('link')).toBeTruthy();
    if (path !== REGISTRATIONS) {
      expect(screen.getByRole('link', { name: 'Kariyer Günü' })).toBeTruthy();
    }
    if (path !== REQUESTS) {
      expect(screen.getByRole('link', { name: 'Staj görüşmesi' })).toBeTruthy();
    }
  });

  it('Go 401 kartta yutulmaz: girişe yönlendirme sinyali yeniden fırlar', async () => {
    server.use(problem('get', REGISTRATIONS, { status: 401, code: 'auth.unauthenticated' }));
    await expect(loadUpcomingRegistrations()).rejects.toMatchObject({
      digest: expect.stringContaining('NEXT_REDIRECT'),
    });
  });
});

describe('panel', () => {
  const me = (over: Partial<MeDTO>): MeDTO =>
    getGetMeResponseMock({
      first_name: 'Deniz',
      last_name: 'Yılmaz',
      email: 'deniz@ornek.edu.tr',
      email_verified_at: undefined,
      is_minor: false,
      mfa_enabled: false,
      platform_roles: [],
      ...over,
    });

  it('öğrencide özet görünür', async () => {
    allOk();
    await draw(
      <Dashboard
        me={me({ signup_persona: 'student', student: { status: 'none' } as MeDTO['student'] })}
        edu={null}
      />,
    );
    expect(screen.getByRole('region', { name: S.privacyTitle })).toBeTruthy();
  });

  it.each([false, true])(
    'e-posta doğrulanmış, öğrencilik ayrı ve tek işlem var (incelemede: %s)',
    async (pending) => {
      allOk();
      server.use(problem('get', PRIVACY, { status: 403, code: 'students.verification_required' }));
      await draw(
        <Dashboard
          me={me({
            signup_persona: 'student',
            email_verified_at: '2026-10-01T00:00:00Z',
            student: { status: 'none' } as MeDTO['student'],
          })}
          edu={pending ? { status: 'pending' } : null}
        />,
      );
      const labels = tr.profile.dashboard;
      const account = card(labels.accountTitle);
      expect(account.getByText(/tarihinde doğrulandı/)).toBeTruthy();
      expect(account.getByText(labels.studentFeatures)).toBeTruthy();
      const verify = account.getByRole('link', {
        name: pending ? labels.studentTrack : labels.studentVerifyLink,
      });
      expect(verify.getAttribute('href')).toBe('/profil/ogrenci-dogrulama');
      expect(
        screen
          .getAllByRole('link')
          .filter((link) => link.getAttribute('href') === '/profil/ogrenci-dogrulama'),
      ).toEqual([verify]);
      expect(!!account.queryByText(labels.studentPending)).toBe(pending);
    },
  );

  it('öğrenci olmayan hesapta özet ve okuması yok', async () => {
    // Özet okuması olsaydı işlenmeyen istek testi kırardı (`test/msw.ts`).
    await draw(
      <Dashboard
        me={me({ signup_persona: 'company', student: { status: 'none' } as MeDTO['student'] })}
        edu={null}
      />,
    );
    expect(screen.queryByRole('region', { name: S.privacyTitle })).toBeNull();
    expect(screen.getByRole('region', { name: tr.profile.dashboard.accountTitle })).toBeTruthy();
  });
});
