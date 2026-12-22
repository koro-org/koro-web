// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { BirthDateGateView } from '@/features/birth-date/components/birth-date-gate-view';
import { TermsGateView } from '@/features/consent/terms-gate-view';
import { LazyPhoneSection } from '@/features/security/components/phone-section-lazy';
import { SignupDetailsGateView } from '@/features/signup-details/components/signup-details-gate-view';
import { getGetNoticeVersionMockHandler } from '@/lib/api/generated/endpoints/consent/consent.msw';
import tr from '@/messages/tr.json';
import { termsNotice } from '@/test/fixtures/notices';
import { server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

/**
 * Kapı ekranlarının formu inemezse (WEB-214): kapı açılmaz, okur hatayı ve "Tekrar dene"yi görür. İnme `load` ile
 * yürütülür. `React.lazy` ilk sonucu hatırladığı için her kapı bir testte baştan sona izlenir.
 */
const chunk = vi.hoisted(() => ({ load: vi.fn<() => void>() }));
/** Modülün aynısı; `name` okunurken indirme denenir. */
const downloaded = vi.hoisted(
  () => (name: string) => async (original: () => Promise<Record<string, unknown>>) => {
    const actual = await original();
    return Object.defineProperty({ ...actual }, name, {
      get() {
        chunk.load();
        return actual[name];
      },
    });
  },
);
vi.mock('@/features/consent/terms-acceptance', downloaded('TermsAcceptance'));
vi.mock('@/features/birth-date/components/birth-date-prompt', downloaded('BirthDatePrompt'));
vi.mock(
  '@/features/signup-details/components/signup-details-prompt',
  downloaded('SignupDetailsPrompt'),
);
vi.mock('@/features/security/components/phone-section', downloaded('PhoneSection'));
vi.mock('@/i18n/navigation', async () => ({
  ...(await import('@/test/navigation-mock')).navigationMock,
  usePathname: () => '/panel',
}));

const CONTENT = 'Sayfa içeriği';
const page = (
  <main id="main">
    <h1>{CONTENT}</h1>
  </main>
);
const GATES: [string, ReactNode, string][] = [
  [
    'koşul kabulü',
    <TermsGateView key="t" noticeVersionId={termsNotice.notice_version_id}>
      {page}
    </TermsGateView>,
    tr.terms.gate.title,
  ],
  [
    'doğum tarihi',
    <BirthDateGateView key="b">{page}</BirthDateGateView>,
    tr.birthDate.prompt.title,
  ],
  [
    'kayıt bilgileri',
    <SignupDetailsGateView
      key="s"
      details={{ first_name: 'Deniz', last_name: 'Örnek', signup_persona: 'student' }}
    >
      {page}
    </SignupDetailsGateView>,
    tr.signupDetails.prompt.title,
  ],
  [
    'telefon bölümü',
    <main key="p">
      <LazyPhoneSection available reauth="password" />
    </main>,
    tr.security.phone.title,
  ],
];

// Modüller önceden derlenir: ilk `import()`in süresi bekleme sınırına girmesin.
beforeAll(async () => {
  await Promise.all([
    import('@/features/consent/terms-acceptance'),
    import('@/features/birth-date/components/birth-date-prompt'),
    import('@/features/signup-details/components/signup-details-prompt'),
    import('@/features/security/components/phone-section'),
  ]);
});

describe('lazyGateRetry', () => {
  it.each(GATES)('%s inemezse içerik örtülü kalır, "Tekrar dene" getirir', async (_, ui, title) => {
    server.use(getGetNoticeVersionMockHandler(termsNotice));
    chunk.load.mockReset().mockImplementation(() => {
      throw new Error('ChunkLoadError');
    });
    const user = userEvent.setup();
    renderWithProviders(<>{ui}</>);
    const covered = async () => {
      expect((await screen.findByRole('alert')).textContent).toContain(tr.errors.network);
      expect(screen.getAllByRole('main')).toHaveLength(1);
      expect(screen.queryByRole('heading')).toBeNull();
      expect(screen.queryByText(CONTENT)).toBeNull();
    };
    const retry = () => screen.getByRole('button', { name: tr.appShell.actions.retry });
    await covered();

    // Yine inemez: kapı kapalı kalır.
    const tried = chunk.load.mock.calls.length;
    await user.click(retry());
    await waitFor(() => expect(chunk.load.mock.calls.length).toBeGreaterThan(tried));
    await covered();

    chunk.load.mockImplementation(() => undefined);
    await user.click(retry());
    expect(await screen.findByRole('heading', { name: title })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(screen.queryByText(CONTENT)).toBeNull();
  });
});
