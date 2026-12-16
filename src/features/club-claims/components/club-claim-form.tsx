'use client';

import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { FileField, SubmitButton, TextField } from '@/components/forms/fields';
import { fileSchema, maxMegabytes, UPLOAD_RULES, uploadAndAttach } from '@/features/files/upload';
import { useRouter } from '@/i18n/navigation';
import { createClubClaim } from '@/lib/api/generated/endpoints/directory/directory';
import type { CreateClaimInputBody } from '@/lib/api/generated/model';
import { CreateClubClaimBody } from '@/lib/api/generated/zod/directory/directory.zod';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { CLUB_CLAIMS_PATH } from '@/lib/routes';

/**
 * Kulüp sahiplenme başvurusu (`createClubClaim`, WEB-034; 03 k33): kulüpteki rol + kanıt dosyası
 * (`club_claim_evidence`). Kanıt yalnız dosyadır ve zorunludur (koro-design#3 A7, WEB-125): sözleşmenin metin kanıtı
 * (`evidence_text`, dosya yoksa zorunlu) formda sorulmaz. Kim başvurabilir kuralı (doğrulanmış, reşit, kulübün
 * üniversitesinden öğrenci; kulüp başına tek bekleyen talep) Go'dadır: 403 `students.verification_required`, 403
 * `directory.minor_restricted`, 422 `directory.university_mismatch`, 409 `directory.claim_pending` formun hata yolundan
 * (`errors.<code>`). Kanıt dosyası çağıranın kendi dosyası olarak yüklenir, başvuru başarısızsa silinir
 * (`uploadAndAttach`). `Idempotency-Key` gövdeye bağlı (yeniden deneme aynı anahtar). Başarıda taleplerim sayfası.
 */
const schema = z.object({
  role_in_club: CreateClubClaimBody.shape.role_in_club,
  evidence: fileSchema('club_claim_evidence'),
});

export function ClubClaimForm({
  clubId,
  onClaimed,
}: {
  clubId: string;
  /** Başarıda taleplerim sayfası yerine (kulüp sayfasının sahiplenme penceresi, WEB-109). */
  onClaimed?: () => void;
}) {
  const t = useTranslations('clubClaims.form');
  const router = useRouter();
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(schema, { role_in_club: '' });
  return (
    <ApiForm
      id="club-claim"
      form={form}
      labels={{
        role_in_club: t('role'),
        evidence: t('evidenceFile'),
      }}
      submit={(values) => {
        const send = async (evidenceFileId: string) => {
          const body: CreateClaimInputBody = {
            role_in_club: values.role_in_club,
            evidence_file_id: evidenceFileId,
          };
          return okData(
            await createClubClaim(clubId, body, { headers: idempotency.headers(body) }),
          );
        };
        return uploadAndAttach(values.evidence, 'club_claim_evidence', send);
      }}
      onSuccess={() => {
        idempotency.reset();
        if (onClaimed) onClaimed();
        else router.push(CLUB_CLAIMS_PATH);
      }}
    >
      <TextField name="role_in_club" hint={t('roleHint')} autoComplete="off" required />
      <FileField
        name="evidence"
        required
        accept={UPLOAD_RULES.club_claim_evidence.mime_types}
        hint={t('evidenceFileHint', { mb: maxMegabytes('club_claim_evidence') })}
      />
      <SubmitButton>{t('submit')}</SubmitButton>
    </ApiForm>
  );
}
