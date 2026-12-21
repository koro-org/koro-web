// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getDownloadLegalPartyDocumentMockHandler,
  getUploadLegalPartyDocumentMockHandler,
} from '@/lib/api/generated/endpoints/parties/parties.msw';
import type { LegalPartyDTO } from '@/lib/api/generated/model';
import { hardNavigate } from '@/lib/hard-navigate';
import { ensureWebCrypto, FILE_ID, pdf, UPLOAD_URL, uploadHandlers } from '@/test/files';
import { recorder, server } from '@/test/msw';
import { navigationMock } from '@/test/navigation-mock';
import { renderWithProviders } from '@/test/render';

import { DocumentUploadForm } from './components/documents';
import { LegalPartyDetails } from './components/legal-party-details';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('@/lib/hard-navigate', () => ({ hardNavigate: vi.fn() }));

beforeAll(ensureWebCrypto);
beforeEach(() => {
  navigationMock.router.refresh.mockReset();
  vi.mocked(hardNavigate).mockReset();
});

const ORG = '0190a000-0000-7000-8000-00000000c001';
const PARTY = '0190a000-0000-7000-8000-00000000004a';
const DOC = '0190a000-0000-7000-8000-0000000000da';

const party: LegalPartyDTO = {
  party_id: PARTY,
  kind: 'payee',
  legal_type: 'foundation',
  status: 'verified',
  title: 'Örnek Üniversitesi Vakfı',
  tax_office: 'Çankaya',
  tax_no: '******7890',
  tax_ids_masked: true,
  vat_status: 'vat_exempt',
  created_at: '2026-10-01T09:00:00Z',
  updated_at: '2026-10-01T09:00:00Z',
  documents: [{ document_id: DOC, kind: 'tax_certificate', uploaded_at: '2026-10-02T09:00:00Z' }],
};

describe('hukuki taraf', () => {
  it('Go’nun maskeli vergi kimliği; belge indirme yalnız tıklanınca, önbelleksiz', async () => {
    const url = 'https://s3.koro.example/party/d1.pdf?X-Amz-Signature=p';
    server.use(
      getDownloadLegalPartyDocumentMockHandler({ url, expires_at: '2026-10-26T09:05:00Z' }),
    );
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderWithProviders(<LegalPartyDetails orgId={ORG} party={party} canUpload />);
    expect(screen.getByText('******7890')).toBeTruthy();
    expect(screen.getByText(/yalnız son 4 hanesi gösterilir/)).toBeTruthy();
    expect(screen.getByText('Vergi levhası')).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Belgeyi indir' }));
    await vi.waitFor(() => expect(hardNavigate).toHaveBeenCalledWith(url));
    expect(fetchSpy.mock.calls[0]?.[1]?.cache).toBe('no-store');
    fetchSpy.mockRestore();
  });

  it('belge yükleme: party_document org adına, gövde dosya + tür', async () => {
    const api = uploadHandlers();
    const added = recorder();
    server.use(
      http.put(UPLOAD_URL.split('?')[0]!, () => new HttpResponse(null, { status: 200 })),
      ...api.handlers,
      getUploadLegalPartyDocumentMockHandler(async (info) => {
        await added.record(info);
        return {
          document_id: DOC,
          kind: 'signature_circular',
          uploaded_at: '2026-10-26T09:00:00Z',
        };
      }),
    );
    renderWithProviders(<DocumentUploadForm orgId={ORG} partyId={PARTY} />);
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Belge türü'), 'signature_circular');
    await user.upload(screen.getByLabelText('Dosya'), pdf('imza.pdf'));
    await user.click(screen.getByRole('button', { name: 'Belgeyi yükle' }));
    await waitFor(() => expect(navigationMock.router.refresh).toHaveBeenCalled());
    expect(api.create.bodies).toEqual([
      expect.objectContaining({ purpose: 'party_document', org_id: ORG }),
    ]);
    expect(added.bodies).toEqual([{ file_id: FILE_ID, kind: 'signature_circular' }]);
  });
});
