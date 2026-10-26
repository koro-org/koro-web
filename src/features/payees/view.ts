import type {
  BankAccountDTO,
  BankAccountDTOStatus,
  PayeeBalanceDTO,
  PayeeDTO,
} from '@/lib/api/generated/model';

/**
 * Alacaklı ve banka hesabı görünüm modelleri (WEB-012; saf, birim testli). Ekrana ve istemci bileşenlerine yalnız
 * izin listesindeki alanlar gider. **Tam IBAN hiçbir görünüm modelinde yok:** Go org rollerine `iban_masked` verir;
 * finans/platform yöneticisi paneli açarsa Go `iban`'ı da döndürebilir (okuma denetlenir), bu alan burada düşer ve
 * HTML'e, RSC yüküne, önbelleğe girmez.
 */
export type BankAccountRow = Pick<
  BankAccountDTO,
  | 'bank_account_id'
  | 'status'
  | 'holder_name'
  | 'bank_name'
  | 'iban_masked'
  | 'submitted_at'
  | 'verified_at'
  | 'approved_at'
  | 'rejected_at'
  | 'rejection_reason'
  | 'revoked_at'
  | 'revoke_reason'
  | 'superseded_at'
>;

export function toBankAccountRow(dto: BankAccountDTO): BankAccountRow {
  return {
    bank_account_id: dto.bank_account_id,
    status: dto.status,
    holder_name: dto.holder_name,
    bank_name: dto.bank_name,
    iban_masked: dto.iban_masked,
    submitted_at: dto.submitted_at,
    verified_at: dto.verified_at,
    approved_at: dto.approved_at,
    rejected_at: dto.rejected_at,
    rejection_reason: dto.rejection_reason,
    revoked_at: dto.revoked_at,
    revoke_reason: dto.revoke_reason,
    superseded_at: dto.superseded_at,
  };
}

/** Dört göz akışında bekleyen başvuru (Go yeni başvuruyu 409 `parties.bank_account_pending` ile reddeder). */
const PENDING: readonly BankAccountDTOStatus[] = ['pending_verification', 'pending_approval'];

export function hasPendingAccount(rows: readonly Pick<BankAccountRow, 'status'>[]): boolean {
  return rows.some((row) => PENDING.includes(row.status));
}

/** Alacaklı özeti: hukuki taraf unvanı, durum, onaylı hesabın maskeli IBAN'ı (Go'nun alanları). */
export type PayeeView = Pick<
  PayeeDTO,
  | 'payee_id'
  | 'status'
  | 'is_default'
  | 'payout_method'
  | 'invoicing_capability'
  | 'verified_at'
  | 'valid_from'
  | 'valid_to'
> & {
  title: string;
  partyId: string;
  account?: { iban_masked: string; bank_name?: string; approved_at?: string };
};

export function toPayeeView(dto: PayeeDTO): PayeeView {
  const account = dto.approved_account;
  return {
    payee_id: dto.payee_id,
    status: dto.status,
    is_default: dto.is_default,
    payout_method: dto.payout_method,
    invoicing_capability: dto.invoicing_capability,
    verified_at: dto.verified_at,
    valid_from: dto.valid_from,
    valid_to: dto.valid_to,
    title: dto.legal_party.title,
    partyId: dto.legal_party.party_id,
    ...(account
      ? {
          account: {
            iban_masked: account.iban_masked,
            bank_name: account.bank_name,
            approved_at: account.approved_at,
          },
        }
      : {}),
  };
}

export type BalanceView = Pick<
  PayeeBalanceDTO,
  'currency' | 'payable_amount' | 'pending_payout_amount' | 'paid_out_amount' | 'receivable_amount'
>;
