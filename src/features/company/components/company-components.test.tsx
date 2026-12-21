// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { WithdrawContactRequest } from '@/features/contact-requests/components/withdraw-action';
import {
  getWithdrawContactRequestMockHandler,
  getWithdrawContactRequestResponseMock,
} from '@/lib/api/generated/endpoints/messaging/messaging.msw';
import { navigationMock } from '@/test/navigation-mock';
import { server } from '@/test/msw';
import { pickOption } from '@/test/combobox';
import { renderWithProviders } from '@/test/render';

import { companyTaxIdState } from '../tax-id-status';
import { AcknowledgeGate } from './acknowledge-gate';
import { CompanySettingsForm, type CompanySettingsView } from './company-settings-form';
import { CompanyTaxIdNotice } from './company-tax-id-notice';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const ORG = '0190a000-0000-7000-8000-00000000c001';

const SECTORS = [
  { value: 'software', label: 'Bilişim ve yazılım' },
  { value: 'energy', label: 'Enerji' },
];

beforeEach(() => navigationMock.router.refresh.mockClear());

describe('AcknowledgeGate (geri alınamaz işlem)', () => {
  it('form yalnız "anladım" işaretlenince çizilir; kaldırınca gider', async () => {
    renderWithProviders(
      <AcknowledgeGate warning="Geri alınamaz." label="Anladım">
        <button type="button">Sahipliği devret</button>
      </AcknowledgeGate>,
    );
    expect(screen.getByText('Geri alınamaz.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sahipliği devret' })).toBeNull();
    const user = userEvent.setup();
    const ack = screen.getByLabelText('Anladım');
    expect(ack.getAttribute('aria-describedby')).toBeTruthy();
    await user.click(ack);
    expect(screen.getByRole('button', { name: 'Sahipliği devret' })).toBeTruthy();
    await user.click(ack);
    expect(screen.queryByRole('button', { name: 'Sahipliği devret' })).toBeNull();
  });
});

describe('CompanySettingsForm (updateOrg; ayarlar → şirket profili, WEB-114)', () => {
  const company = { sector_code: 'software', size_band: '11-50', hq_city: 'İstanbul' };
  const renderEditor = (details: Omit<CompanySettingsView, 'name'> = company) =>
    renderWithProviders(
      <CompanySettingsForm
        orgId={ORG}
        sectors={SECTORS}
        company={{ name: 'Örnek', ...details }}
        etag={'"o1"'}
        mfaEnabled={false}
        platformAdmin={false}
      />,
    );

  function patchHandler(seen: { ifMatch: string | null; body: unknown }[]) {
    return http.patch('*/api/v1/orgs/:orgId', async ({ request }) => {
      seen.push({ ifMatch: request.headers.get('if-match'), body: await request.json() });
      return HttpResponse.json(
        { org_id: ORG, kind: 'company', name: 'Örnek', slug: 'ornek', status: 'active' },
        { headers: { ETag: `"o${seen.length + 1}"` } },
      );
    });
  }

  it('If-Match ile yalnız değişen alan; boş e-posta alan adı gönderilmez', async () => {
    const seen: { ifMatch: string | null; body: unknown }[] = [];
    server.use(patchHandler(seen));
    renderEditor();
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Çalışan sayısı'), '51-200');
    await user.click(screen.getByRole('button', { name: 'Değişiklikleri kaydet' }));
    await vi.waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(seen).toEqual([{ ifMatch: '"o1"', body: { size_band: '51-200' } }]);
  });

  it('e-posta alan adı ön dolu, doğrulama durumu görünür; merkez şehri boşaltılınca temizlenir (BE-127)', async () => {
    const seen: { ifMatch: string | null; body: unknown }[] = [];
    server.use(patchHandler(seen));
    renderEditor({
      ...company,
      email_domain: 'ornek.com.tr',
      domain_verified: true,
    });
    expect((screen.getByLabelText('E-posta alan adı') as HTMLInputElement).value).toBe(
      'ornek.com.tr',
    );
    expect(screen.getByText('Alan adı doğrulandı')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Değişiklikleri kaydet' })).toBeNull();
    const user = userEvent.setup();
    await user.clear(screen.getByLabelText('Merkez şehir'));
    expect(screen.getByText('Kaydetmediğin değişiklikler var.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Değişiklikleri kaydet' }));
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]!.body).toEqual({ hq_city: '' });
  });

  it('sektör aramalı seçiciden; değişmeyen sektör gönderilmez (BE-243)', async () => {
    const seen: { ifMatch: string | null; body: unknown }[] = [];
    server.use(patchHandler(seen));
    renderEditor();
    const user = userEvent.setup();
    expect(screen.getByRole('combobox', { name: 'Sektör' }).textContent).toBe('Bilişim ve yazılım');
    await pickOption(user, 'Sektör', 'ENERJİ', 'Enerji');
    await user.click(screen.getByRole('button', { name: 'Değişiklikleri kaydet' }));
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]!.body).toEqual({ sector_code: 'energy' });
  });

  it('katalogdan önceki sektör kodu: ipucunda yazar, seçici boş, başka alan kaydedilince gitmez', async () => {
    const seen: { ifMatch: string | null; body: unknown }[] = [];
    server.use(patchHandler(seen));
    renderEditor({ ...company, sector_code: 'yazilim' });
    const sector = screen.getByRole('combobox', { name: 'Sektör' });
    expect(sector.textContent).toBe('Seç');
    const hint = document.getElementById(sector.getAttribute('aria-describedby')!);
    expect(hint?.textContent).toContain('yazilim');
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Çalışan sayısı'), '51-200');
    await user.click(screen.getByRole('button', { name: 'Değişiklikleri kaydet' }));
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]!.body).toEqual({ size_band: '51-200' });
  });

  it('doğrulanmamış alan adı', () => {
    renderEditor({ ...company, email_domain: 'ornek.com.tr', domain_verified: false });
    expect(screen.getByText('Alan adı doğrulanmadı')).toBeTruthy();
  });

  it('ad ve şirket alanı tek PATCH; ikinci güncelleme yanıtın ETag’iyle gider (412 yok); "Değişiklikleri geri al" geri alır', async () => {
    const seen: { ifMatch: string | null; body: unknown }[] = [];
    server.use(patchHandler(seen));
    renderEditor();
    const user = userEvent.setup();
    await user.clear(screen.getByLabelText('Şirket adı'));
    await user.type(screen.getByLabelText('Şirket adı'), 'Yeni Ad');
    await user.selectOptions(screen.getByLabelText('Çalışan sayısı'), '51-200');
    await user.click(screen.getByRole('button', { name: 'Değişiklikleri kaydet' }));
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    await user.clear(screen.getByLabelText('Merkez şehir'));
    await user.type(screen.getByLabelText('Merkez şehir'), 'Ankara');
    await user.click(screen.getByRole('button', { name: 'Değişiklikleri kaydet' }));
    await vi.waitFor(() => expect(seen).toHaveLength(2));
    expect(seen).toEqual([
      { ifMatch: '"o1"', body: { name: 'Yeni Ad', size_band: '51-200' } },
      { ifMatch: '"o2"', body: { hq_city: 'Ankara' } },
    ]);
    await user.type(screen.getByLabelText('Web sitesi'), 'https://x.example');
    await user.click(screen.getByRole('button', { name: 'Değişiklikleri geri al' }));
    expect((screen.getByLabelText('Web sitesi') as HTMLInputElement).value).toBe('');
  });
});

describe('CompanySettingsForm vergi kimliği (BE-165, WEB-054)', () => {
  const base = { sector_code: 'software', size_band: '11-50', hq_city: 'İstanbul' };
  const renderEditor = (details: Omit<CompanySettingsView, 'name'>) =>
    renderWithProviders(
      <CompanySettingsForm
        orgId={ORG}
        sectors={SECTORS}
        company={{ name: 'Örnek', ...details }}
        etag={'"o1"'}
        mfaEnabled={false}
        platformAdmin={false}
      />,
    );
  const save = () => screen.getByRole('button', { name: 'Değişiklikleri kaydet' });

  function patchHandler(seen: unknown[], problem?: object) {
    return http.patch('*/api/v1/orgs/:orgId', async ({ request }) => {
      seen.push(await request.json());
      if (problem)
        return HttpResponse.json(problem, {
          status: 422,
          headers: { 'Content-Type': 'application/problem+json' },
        });
      return HttpResponse.json(
        { org_id: ORG, kind: 'company', name: 'Örnek', slug: 'ornek', status: 'active' },
        { headers: { ETag: '"o2"' } },
      );
    });
  }

  it('maskeli VKN ve rozetler görünür; numara ön dolu değil; yeni VKN sadeleşip tek başına gider', async () => {
    const seen: unknown[] = [];
    server.use(patchHandler(seen));
    renderEditor({
      ...base,
      tax_id_kind: 'vkn',
      tax_no: '******7890',
      tax_office: 'Kadıköy',
      tax_id_valid: true,
      domain_verified: false,
    });
    expect(screen.getByText(/Kayıtlı: \*{6}7890/)).toBeTruthy();
    expect(screen.getByText('Vergi kimliği geçerli')).toBeTruthy();
    expect(screen.getByText('Alan adı doğrulanmadı')).toBeTruthy();
    const vkn = screen.getByLabelText('Vergi kimlik numarası') as HTMLInputElement;
    expect(vkn.value).toBe('');
    expect((screen.getByLabelText('Vergi dairesi') as HTMLInputElement).value).toBe('Kadıköy');
    const user = userEvent.setup();
    await user.type(vkn, '9876.543.210');
    await user.click(save());
    await vi.waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(seen).toEqual([{ tax_no: '9876543210' }]);
    await vi.waitFor(() =>
      expect((screen.getByLabelText('Vergi kimlik numarası') as HTMLInputElement).value).toBe(''),
    );
  });

  it('vergi dairesi boşaltılınca boş metin gider; Go 422 orgs.tax_id_required alanda', async () => {
    const seen: unknown[] = [];
    server.use(
      patchHandler(seen, {
        type: 'urn:koro:problem:orgs.tax_id_required',
        title: 'Tax ID required',
        status: 422,
        code: 'orgs.tax_id_required',
        errors: [
          { location: 'body.tax_office', message: 'required', code: 'orgs.tax_id_required' },
        ],
      }),
    );
    renderEditor({ ...base, tax_id_kind: 'vkn', tax_no: '******7890', tax_office: 'Kadıköy' });
    const user = userEvent.setup();
    const office = screen.getByLabelText('Vergi dairesi');
    await user.clear(office);
    await user.click(save());
    await vi.waitFor(() => expect(office.getAttribute('aria-invalid')).toBe('true'));
    expect(seen).toEqual([{ tax_office: '' }]);
  });

  it('kayıtlı TCKN gösterilmez; türü değiştiren yeni türün numarasını yazmadan gönderemez', async () => {
    const seen: unknown[] = [];
    server.use(patchHandler(seen));
    renderEditor({ ...base, tax_id_kind: 'tckn', tax_office: 'Kadıköy', tax_id_valid: true });
    expect(screen.getByText(/Kayıtlı TCKN gösterilmez/)).toBeTruthy();
    expect((screen.getByLabelText('T.C. kimlik numarası') as HTMLInputElement).value).toBe('');
    const user = userEvent.setup();
    await user.click(screen.getByLabelText('Tüzel kişi'));
    const vkn = screen.getByLabelText('Vergi kimlik numarası');
    await user.click(save());
    await vi.waitFor(() => expect(vkn.getAttribute('aria-invalid')).toBe('true'));
    expect(seen).toEqual([]);
  });

  it('vergi kimliği olmayan eski şirket: uyarı; diğer alanlar numarasız kaydedilir', async () => {
    const seen: unknown[] = [];
    server.use(patchHandler(seen));
    renderEditor({ ...base, tax_id_valid: false, domain_verified: false });
    expect(screen.getByText('Vergi kimliği eksik')).toBeTruthy();
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Çalışan sayısı'), '51-200');
    await user.click(save());
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    expect(seen).toEqual([{ size_band: '51-200' }]);
  });
});

describe('CompanySettingsForm vergi kimliği değişimi (BE-183, WEB-078)', () => {
  const NEW_VKN = '1234567890';
  const company: Omit<CompanySettingsView, 'name'> = {
    sector_code: 'software',
    size_band: '11-50',
    hq_city: 'İstanbul',
    tax_id_kind: 'vkn',
    tax_no: '******7890',
    tax_office: 'Kadıköy',
    tax_id_valid: true,
  };
  type Seen = { ifMatch: string | null; body: Record<string, unknown> };
  const renderEditor = (mfaEnabled = false, platformAdmin = false) =>
    renderWithProviders(
      <CompanySettingsForm
        orgId={ORG}
        sectors={SECTORS}
        company={{ name: 'Örnek', ...company }}
        etag={'"o1"'}
        mfaEnabled={mfaEnabled}
        platformAdmin={platformAdmin}
      />,
    );
  const save = () => screen.getByRole('button', { name: 'Değişiklikleri kaydet' });
  const problemResponse = (code: string, status: number) =>
    HttpResponse.json(
      { type: `urn:koro:problem:${code}`, title: code, status, code },
      { status, headers: { 'Content-Type': 'application/problem+json' } },
    );

  /**
   * Go'nun akışı: kanıtsız 403 required; yanlış parola 403 failed; doğru kanıtla şirket `active` kalır (BE-206), üyenin
   * değişikliğinde inceleme bayrağı (`company.tax_id_review_requested_at`), platform yöneticisininkinde bayrak yok.
   */
  function goHandler(seen: Seen[], review: boolean) {
    return http.patch('*/api/v1/orgs/:orgId', async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      seen.push({ ifMatch: request.headers.get('if-match'), body });
      const reauth = body.reauth as { password?: string; totp_code?: string } | undefined;
      if (!reauth) return problemResponse('identity.reauth_required', 403);
      if (reauth.password === 'yanlis') return problemResponse('identity.reauth_failed', 403);
      return HttpResponse.json(
        {
          org_id: ORG,
          kind: 'company',
          name: 'Örnek',
          slug: 'ornek',
          status: 'active',
          verified: true,
          company: {
            domain_verified: false,
            tax_id_valid: true,
            ...(review ? { tax_id_review_requested_at: '2026-11-11T09:00:00Z' } : {}),
          },
        },
        { headers: { ETag: '"o2"' } },
      );
    });
  }

  it('kanıtsız 403: form korunur, kanıt istenir; yanlış ve doğru parola aynı ETag ile; sonra incelemeye gönderildi (BE-206)', async () => {
    const seen: Seen[] = [];
    server.use(goHandler(seen, true));
    renderEditor();
    expect(screen.queryByLabelText('Mevcut parola')).toBeNull();
    const user = userEvent.setup();
    const number = screen.getByLabelText('Vergi kimlik numarası') as HTMLInputElement;
    await user.type(number, NEW_VKN);
    await user.click(save());

    const proof = await screen.findByLabelText(/parola/i);
    expect(number.value).toBe(NEW_VKN);
    // BE-206 (WEB-091): şirket açık kalır; eski "yeniden incelemeye düşer, profil kapanır" metni yok.
    expect(screen.getByText(/şirketin açık kalır/)).toBeTruthy();
    expect(screen.queryByText(/incelemeye düşer|profil kapalı/)).toBeNull();
    expect(seen[0]!.body).toEqual({ tax_no: NEW_VKN });

    await user.type(proof, 'yanlis');
    await user.click(save());
    await vi.waitFor(() => expect(seen).toHaveLength(2));
    expect(await screen.findByText('Parola ya da doğrulama kodu hatalı.')).toBeTruthy();
    expect(number.value).toBe(NEW_VKN);

    await user.clear(proof);
    await user.type(proof, 'dogru-parola');
    await user.click(save());
    expect(await screen.findByText(/incelenmek üzere Koro ekibine gönderildi/)).toBeTruthy();
    expect(seen.map((s) => s.ifMatch)).toEqual(['"o1"', '"o1"', '"o1"']);
    expect(seen[2]!.body).toEqual({ tax_no: NEW_VKN, reauth: { password: 'dogru-parola' } });
    expect(screen.queryByLabelText(/parola/i)).toBeNull();
    expect(number.value).toBe('');
  });

  it('MFA hesabında kanıt TOTP; platform yöneticisi şirket düşmez, inceleme uyarısı yok', async () => {
    const seen: Seen[] = [];
    server.use(goHandler(seen, false));
    renderEditor(true, true);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Vergi kimlik numarası'), NEW_VKN);
    await user.click(save());
    const proof = await screen.findByRole('textbox', { name: /Doğrulama kodu/ });
    expect(screen.getByText(/durumu değişmez/)).toBeTruthy();
    await user.type(proof, '123456');
    await user.click(save());
    await vi.waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    await vi.waitFor(() => expect(seen).toHaveLength(2));
    expect(seen[1]!.body).toEqual({ tax_no: NEW_VKN, reauth: { totp_code: '123456' } });
    expect(screen.queryByText(/incelenmek üzere Koro ekibine gönderildi/)).toBeNull();
  });

  it('numara silinince kanıt adımı kapanır, diğer alan kanıtsız gider', async () => {
    const seen: Seen[] = [];
    server.use(
      http.patch('*/api/v1/orgs/:orgId', async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        seen.push({ ifMatch: request.headers.get('if-match'), body });
        if (body.tax_no) return problemResponse('identity.reauth_required', 403);
        return HttpResponse.json(
          { org_id: ORG, kind: 'company', name: 'Örnek', slug: 'ornek', status: 'active' },
          { headers: { ETag: '"o2"' } },
        );
      }),
    );
    renderEditor();
    const user = userEvent.setup();
    const number = screen.getByLabelText('Vergi kimlik numarası');
    await user.type(number, NEW_VKN);
    await user.click(save());
    await screen.findByLabelText(/parola/i);
    await user.clear(number);
    expect(screen.queryByLabelText(/parola/i)).toBeNull();
    await user.selectOptions(screen.getByLabelText('Çalışan sayısı'), '51-200');
    await user.click(save());
    await vi.waitFor(() => expect(seen).toHaveLength(2));
    expect(seen[1]!.body).toEqual({ size_band: '51-200' });
  });

  it('e-posta alan adı 422 (kodsuz alan hatası): alanın kuralı söylenir', async () => {
    server.use(
      http.patch('*/api/v1/orgs/:orgId', () =>
        HttpResponse.json(
          {
            type: 'urn:koro:problem:validation_failed',
            title: 'Validation failed',
            status: 422,
            code: 'validation_failed',
            errors: [{ location: 'body.email_domain', message: 'free provider' }],
          },
          { status: 422, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );
    renderEditor();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('E-posta alan adı'), 'outlook.de');
    await user.click(save());
    expect((await screen.findAllByText(/Şirketinin kendi alan adını yaz/)).length).toBeGreaterThan(
      0,
    );
    expect(screen.queryByText(/Bu değer geçersiz/)).toBeNull();
  });
});

describe('şirketin vergi kimliği bandı (BE-206, BE-208; WEB-091)', () => {
  const AT = '2026-11-10T09:00:00Z';

  it('durum Go’nun: inceleme yalnız etkin, ret yalnız askıdaki şirkette; alan yoksa band yok', () => {
    expect(companyTaxIdState('active', { tax_id_review_requested_at: AT })).toEqual({
      kind: 'review',
      since: AT,
    });
    expect(
      companyTaxIdState('suspended', {
        tax_id_rejected_at: AT,
        tax_id_rejection_reason: '  Vergi levhası eşleşmiyor. ',
      }),
    ).toEqual({ kind: 'rejected', at: AT, reason: 'Vergi levhası eşleşmiyor.' });
    expect(companyTaxIdState('suspended', { tax_id_rejected_at: AT })).toEqual({
      kind: 'rejected',
      at: AT,
    });
    // Savunma: alan başka durumda gelirse band yanlış şey söylemez (Go göndermez).
    expect(companyTaxIdState('active', { tax_id_rejected_at: AT })).toBeUndefined();
    expect(companyTaxIdState('suspended', { tax_id_review_requested_at: AT })).toBeUndefined();
    expect(companyTaxIdState('active', {})).toBeUndefined();
    expect(companyTaxIdState('active', undefined)).toBeUndefined();
  });

  it('incelemede şirket açık kalır; retta gerekçe ve ne yapılacağı', () => {
    const { unmount } = renderWithProviders(
      <CompanyTaxIdNotice state={{ kind: 'review', since: AT }} />,
    );
    expect(screen.getByRole('status').textContent).toMatch(
      /10 Kas 2026 tarihinden beri Koro ekibi inceliyor; bu sürede şirketin açık kalır/,
    );
    unmount();
    renderWithProviders(
      <CompanyTaxIdNotice
        state={{ kind: 'rejected', at: AT, reason: 'Vergi levhası eşleşmiyor.' }}
      />,
    );
    const band = screen.getByRole('status');
    expect(band.textContent).toContain('reddedildi ve şirketin askıya alındı');
    expect(band.textContent).toContain('Gerekçe: Vergi levhası eşleşmiyor.');
    expect(band.textContent).toContain('Koro destek ekibine ilet');
  });
});

describe('WithdrawContactRequest', () => {
  it('onay adımından sonra geri çeker; sayfa yenilenir', async () => {
    const withdrawn = vi.fn();
    server.use(
      getWithdrawContactRequestMockHandler(
        () => (withdrawn(), getWithdrawContactRequestResponseMock({ status: 'withdrawn' })),
      ),
    );
    renderWithProviders(
      <WithdrawContactRequest orgId={ORG} requestId="0190a000-0000-7000-8000-0000000000e9" />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Geri çek' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Talebi geri çekmek istiyor musun?',
    });
    expect(dialog.textContent).toContain('Kullandığın hak iade edilmez');
    // İlk odak Vazgeç (koro-design: Vazgeç birincilden önce).
    expect(document.activeElement?.textContent).toBe('Vazgeç');
    expect(withdrawn).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Talebi geri çek' }));
    await vi.waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(withdrawn).toHaveBeenCalledTimes(1);
  });
});
