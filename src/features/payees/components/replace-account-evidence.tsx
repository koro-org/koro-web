'use client';

import { ReplaceEvidence } from '@/features/files/components/replace-evidence';
import type { ReauthKind } from '@/features/security/reauth';
import { replacePayeeBankAccountEvidence } from '@/lib/api/generated/endpoints/parties/parties';
import type { ReplaceAccountEvidenceInputBody } from '@/lib/api/generated/model';
import { ReplacePayeeBankAccountEvidenceBody } from '@/lib/api/generated/zod/parties/parties.zod';
import { okData } from '@/lib/api/http';

const B = ReplacePayeeBankAccountEvidenceBody.shape;

/**
 * Göz bekleyen banka hesabının reddedilmiş kanıtını yeniden yükle (BE-154b; `replacePayeeBankAccountEvidence`,
 * `parties.bank_account.submit` S·R, yeni action yok). Kanıt başvurudaki gibi alacaklının org'u adına yüklenir; finans
 * yönetimi de aynı org yüzeyi ucunu kullanır (Go: yönetim başvurusunu yalnız fin/pad yeniler). IBAN, hesap sahibi ve
 * başvuran değişmez; ikinci göz bekleyen org başvurusu ilk göze döner, kanıtı yükleyen bu hesabı doğrulayamaz ya da
 * onaylayamaz (403 `authz.four_eyes_violation`). Onaylı hesapta yenileme yok (409 `parties.invalid_state`: yeniden
 * başvurulur).
 */
export function ReplaceBankAccountEvidence({
  orgId,
  payeeId,
  bankAccountId,
  reauth,
}: {
  orgId: string;
  payeeId: string;
  bankAccountId: string;
  reauth: ReauthKind;
}) {
  return (
    <ReplaceEvidence
      id={`account-${bankAccountId}-replace-evidence`}
      target={{ purpose: 'bank_account_evidence', orgId }}
      reauth={{ kind: reauth, contract: B.reauth }}
      send={async (fileId, keyFor, proof) => {
        const body: ReplaceAccountEvidenceInputBody = { evidence_file_id: fileId, reauth: proof };
        return okData(
          await replacePayeeBankAccountEvidence(orgId, payeeId, bankAccountId, body, {
            headers: keyFor(body),
          }),
        );
      }}
    />
  );
}
