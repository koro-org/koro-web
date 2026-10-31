// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { describe, expect, expectTypeOf, it } from 'vitest';

import type {
  LineStateDTO,
  OrderLineDTO,
  PayoutAdminDTO,
  PayoutDTO,
  SellerLineDTO,
} from '@/lib/api/generated/model';
import en from '@/messages/en.json';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

import { EvidenceFile, EvidenceStateNote } from './components/evidence-file';
import {
  EVIDENCE_PURPOSES,
  evidenceDisplay,
  type EvidenceFileState,
  type EvidencePurpose,
} from './evidence';
import { UPLOAD_RULES } from './upload';

describe('kanıt dosyası durumu (BE-154)', () => {
  it('sözleşmenin *_file_state alanları ortak türe uyar', () => {
    expectTypeOf<NonNullable<PayoutDTO['receipt_file_state']>>().toEqualTypeOf<EvidenceFileState>();
    expectTypeOf<
      NonNullable<PayoutAdminDTO['receipt_file_state']>
    >().toEqualTypeOf<EvidenceFileState>();
    expectTypeOf<
      NonNullable<OrderLineDTO['fulfillment_evidence_file_state']>
    >().toEqualTypeOf<EvidenceFileState>();
    expectTypeOf<
      NonNullable<SellerLineDTO['fulfillment_evidence_file_state']>
    >().toEqualTypeOf<EvidenceFileState>();
    expectTypeOf<
      NonNullable<LineStateDTO['fulfillment_evidence_file_state']>
    >().toEqualTypeOf<EvidenceFileState>();
  });

  it('gösterim: alan yoksa ve clean → indirme; pending ve rejected ayrı', () => {
    expect(evidenceDisplay(undefined)).toBe('download');
    expect(evidenceDisplay('clean')).toBe('download');
    expect(evidenceDisplay('pending')).toBe('pending');
    expect(evidenceDisplay('rejected')).toBe('rejected');
  });

  it('her bağlı tür bir yükleme amacıdır ve tr/en metinleri var', () => {
    const keys = Object.keys(tr.evidence.payout_receipt).sort();
    for (const purpose of EVIDENCE_PURPOSES) {
      expect(UPLOAD_RULES[purpose]).toBeTruthy();
      expect(Object.keys(tr.evidence[purpose]).sort()).toEqual(keys);
      expect(Object.keys(en.evidence[purpose]).sort()).toEqual(keys);
    }
  });

  it('okur (yenileyemeyen): rozet + kimin yenileyeceği; indirme düğmesi çizilmez', () => {
    renderWithProviders(
      <EvidenceFile
        purpose="delivery_evidence"
        state="rejected"
        download={<button type="button">indir</button>}
      />,
    );
    expect(screen.getByText('Teslim kanıtı reddedildi (güvenlik taraması).')).toBeTruthy();
    expect(screen.getByText(/satıcı kanıtı yeniden yükleyecek/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'indir' })).toBeNull();
  });

  it('yenileyebilen: rozet + yenileme eylemi', () => {
    renderWithProviders(
      <EvidenceFile
        purpose="delivery_evidence"
        state="rejected"
        download={<button type="button">indir</button>}
        replace={<button type="button">yenile</button>}
      />,
    );
    expect(screen.getByText(/kanıtı yeniden yükle\./)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'yenile' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'indir' })).toBeNull();
  });

  it('temiz dosyada yalnız indirme; liste notu temizde boş', () => {
    const purpose: EvidencePurpose = 'payout_receipt';
    const { container } = renderWithProviders(
      <>
        <EvidenceFile
          purpose={purpose}
          state="clean"
          download={<button type="button">indir</button>}
          replace={<button type="button">yenile</button>}
        />
        <EvidenceStateNote purpose={purpose} state="clean" />
      </>,
    );
    expect(screen.getByRole('button', { name: 'indir' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'yenile' })).toBeNull();
    expect(container.querySelectorAll('p')).toHaveLength(0);
  });

  it('liste notu: reddedilmiş ve taranmamış', () => {
    renderWithProviders(
      <>
        <EvidenceStateNote purpose="payout_receipt" state="rejected" />
        <EvidenceStateNote purpose="payout_receipt" state="pending" />
      </>,
    );
    expect(screen.getByText('Dekont reddedildi (güvenlik taraması).')).toBeTruthy();
    expect(screen.getByText('Dekont güvenlik taramasında.')).toBeTruthy();
  });

  it('kapalı kayıt (BE-158): yenileme çizilmez, "artık yenilenemez"; yenilenme damgası her durumda', () => {
    const { unmount } = renderWithProviders(
      <EvidenceFile
        purpose="delivery_evidence"
        state="rejected"
        closed
        download={<button type="button">indir</button>}
        replace={<button type="button">yenile</button>}
      />,
    );
    expect(screen.getByText(/artık yenilenemez/)).toBeTruthy();
    expect(screen.queryByText(/satıcı kanıtı yeniden yükleyecek/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'yenile' })).toBeNull();
    unmount();
    const { container } = renderWithProviders(
      <EvidenceFile
        purpose="delivery_evidence"
        state="clean"
        replacedAt="2026-10-30T09:00:00Z"
        download={<button type="button">indir</button>}
      />,
    );
    expect(screen.getByRole('button', { name: 'indir' })).toBeTruthy();
    expect(screen.getByText(/Dosya yenilendi/)).toBeTruthy();
    expect(container.querySelector('time')?.getAttribute('dateTime')).toBe('2026-10-30T09:00:00Z');
  });

  it('yenilenme damgası alanı sözleşmede (BE-158)', () => {
    expectTypeOf<OrderLineDTO['fulfillment_evidence_replaced_at']>().toEqualTypeOf<
      string | undefined
    >();
    expectTypeOf<SellerLineDTO['fulfillment_evidence_replaced_at']>().toEqualTypeOf<
      string | undefined
    >();
  });
});
