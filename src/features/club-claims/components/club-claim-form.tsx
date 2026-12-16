'use client';

import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { FileField, SubmitButton, TextAreaField, TextField } from '@/components/forms/fields';
import {
  maxMegabytes,
  optionalFileSchema,
  UPLOAD_RULES,
  uploadAndAttach,
} from '@/features/files/upload';
import { useRouter } from '@/i18n/navigation';
import { createClubClaim } from '@/lib/api/generated/endpoints/directory/directory';
import type { CreateClaimInputBody } from '@/lib/api/generated/model';
import {
  CreateClubClaimBody,
  createClubClaimBodyEvidenceTextMax,
} from '@/lib/api/generated/zod/directory/directory.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { CLUB_CLAIMS_PATH } from '@/lib/routes';

/**
 * Kulüp sahiplenme başvurusu (`createClubClaim`, WEB-034; 03 k33): kulüpteki rol + kanıt (metin ve/veya
 * `club_claim_evidence` dosyası; sözleşme: dosya yoksa metin zorunlu). Kim başvurabilir kuralı (doğrulanmış, reşit,
 * kulübün üniversitesinden öğrenci; kulüp başına tek bekleyen talep) Go'dadır: 403 `students.verification_required`,
 * 403 `directory.minor_restricted`, 422 `directory.university_mismatch`, 409 `directory.claim_pending` formun hata
 * yolundan (`errors.<code>`). Kanıt dosyası çağıranın kendi dosyası olarak yüklenir, başvuru başarısızsa silinir
 * (`uploadAndAttach`). `Idempotency-Key` gövdeye bağlı (yeniden deneme aynı anahtar). Başarıda taleplerim sayfası.
 */
const B = CreateClubClaimBody.shape;
export const EVIDENCE_REQUIRED_KEY = 'clubClaims.form.evidenceRequired';

const schema = z
  .object({
    role_in_club: B.role_in_club,
    evidence_text: blankAsUndefined(B.evidence_text),
    evidence: optionalFileSchema('club_claim_evidence'),
  })
  .superRefine((value, ctx) => {
    if (!value.evidence_text?.trim() && !value.evidence) {
      ctx.addIssue({ code: 'custom', path: ['evidence_text'], message: EVIDENCE_REQUIRED_KEY });
    }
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
  const form = useApiForm(schema, { role_in_club: '', evidence_text: '' });
  return (
    <ApiForm
      id="club-claim"
      form={form}
      labels={{
        role_in_club: t('role'),
        evidence_text: t('evidenceText'),
        evidence: t('evidenceFile'),
      }}
      submit={(values) => {
        const send = async (evidenceFileId?: string) => {
          const body: CreateClaimInputBody = {
            role_in_club: values.role_in_club,
            ...(values.evidence_text ? { evidence_text: values.evidence_text } : {}),
            ...(evidenceFileId ? { evidence_file_id: evidenceFileId } : {}),
          };
          return okData(
            await createClubClaim(clubId, body, { headers: idempotency.headers(body) }),
          );
        };
        return values.evidence
          ? uploadAndAttach(values.evidence, 'club_claim_evidence', send)
          : send();
      }}
      onSuccess={() => {
        idempotency.reset();
        if (onClaimed) onClaimed();
        else router.push(CLUB_CLAIMS_PATH);
      }}
    >
      <TextField name="role_in_club" hint={t('roleHint')} autoComplete="off" required />
      <TextAreaField
        name="evidence_text"
        rows={5}
        hint={t('evidenceTextHint', { max: createClubClaimBodyEvidenceTextMax })}
      />
      <FileField
        name="evidence"
        accept={UPLOAD_RULES.club_claim_evidence.mime_types}
        hint={t('evidenceFileHint', { mb: maxMegabytes('club_claim_evidence') })}
      />
      <SubmitButton>{t('submit')}</SubmitButton>
    </ApiForm>
  );
}
