'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { z } from 'zod';

import { RefreshButton } from '@/components/actions/refresh-button';
import { ApiForm } from '@/components/forms/api-form';
import { CheckboxField, RadioGroup, SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { Notice } from '@/components/ui/notice';
import { Link, useRouter } from '@/i18n/navigation';
import { adminResolveReport } from '@/lib/api/generated/endpoints/feed/feed';
import type { AdminReportDTO, ReportedPostDTO } from '@/lib/api/generated/model';
import { AdminResolveReportBody } from '@/lib/api/generated/zod/feed/feed.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { ADMIN_PATHS } from '@/lib/routes';

import { ActorRef } from '../../components/actor-ref';
import { useEnumLabel } from '../../components/use-enum-label';
import { explainInterested } from '../interested';
import { ModerateOrgForm, ModeratePostForm } from './moderation-forms';
import { PostMediaList } from './post-media';
import { ReportedInquiry } from './reported-inquiry';
import { ReportedMessages } from './reported-messages';
import { ReportedOrgProfile } from './reported-org';
import { ReportedPostContent } from './reported-post';

/**
 * Şikâyetin ayrıntısı ve kararı (`adminGetReport`, `adminResolveReport`; 03 §5.7: moderatör + pad; 04 F.4). Akış:
 * üstlen ("incelemede", istersen kendine ata) → hedefe karar ver (gönderi/org moderasyonu, şikâyete bağlı) → "işlem
 * yapıldı" diye kapat (bağlı karar yoksa Go 409 `feed.moderation_action_required`) ya da reddet. Kapanmış şikâyet
 * değişmez (409 `feed.invalid_state`). Kendi şikâyetine karar veremezsin (Go 403). Şikâyet eden kişi yalnız kimliğiyle
 * (hesap özetine bağlantı); şikâyet edene "ele alındı" bildirimi Go'dan gider.
 *
 * **Mesaj şikâyeti** (BE-162b, `target_type=message`): Go hedef özeti vermez; mesajlar yalnız gerekçeyle okunan kopyadan
 * (`ReportedMessages`). Gönderi/org moderasyon formları yoktur (tedbir başka ekranda: şirket ya da kullanıcı askıya
 * alma); "işlem yapıldı" alınan tedbiri yazan bir sonuç notu ister (Go 422).
 *
 * **Talep mesajı** (BE-292, `target_type=club_inquiry_message`): aynı kurallar, kopya `ReportedInquiry`'de; kişi adı yok.
 *
 * Şikâyetin tarafı olan moderatöre Go her hedefte 403 verir (BE-183 mesaj, BE-194 gönderi/org): sayfa, karar formu ve mesaj kopyası bunu "başka bir moderatör
 * ele almalı" diye söyler (`explainInterested`). Çözülmüş mesaj şikâyetinin kopyasını yalnız platform yöneticisi okur.
 *
 * **Kuruluş şikâyeti** (BE-180, `target_type=org`): şikâyet anındaki profil, güncel profil, saklanan logolar
 * (`ReportedOrgProfile`).
 *
 * **Gönderi şikâyeti** (BE-160, `target_type=post`): şikâyet anındaki içerik ve güncel içerik (`ReportedPostContent`).
 */
const R = AdminResolveReportBody.shape;
const OPEN = ['open', 'in_review'];
/** Mesaj şikâyeti (öğrenci konuşması ya da kurumlar arası talep): hedef özeti yok, kopya gerekçeyle okunur. */
const isMessage = (r: AdminReportDTO) =>
  r.target_type === 'message' || r.target_type === 'club_inquiry_message';

export function ReportDetail({
  report: r,
  me,
  canSuspendOrg,
  canReadUsers,
  canReadResolvedMessages = false,
}: {
  report: AdminReportDTO;
  me: string;
  canSuspendOrg: boolean;
  canReadUsers: boolean;
  /** İpucu: çözülmüş mesaj şikâyetinin kopyası yalnız platform yöneticisine açık (BE-183; karar Go'da). */
  canReadResolvedMessages?: boolean;
}) {
  const t = useTranslations('admin.moderation.report');
  const label = useEnumLabel();
  const format = useFormatter();
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  const date = (iso: string) => (
    <time dateTime={iso}>
      {format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' })}
    </time>
  );
  const done = (key: 'moderated' | 'in_review' | 'actioned' | 'dismissed' | 'open') => {
    setNotice(t(`done.${key}`));
    router.refresh();
  };
  const open = OPEN.includes(r.status);
  const target = r.target;
  return (
    <>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      <DescriptionList>
        <dt>{t('reason')}</dt>
        <dd>{label('admin.moderation.reasonCodes', r.reason)}</dd>
        <dt>{t('status')}</dt>
        <dd>
          <Badge variant={statusBadgeVariant(r.status)}>
            {label('admin.moderation.reports.statuses', r.status)}
          </Badge>
        </dd>
        <dt>{t('createdAt')}</dt>
        <dd>{date(r.created_at)}</dd>
        <dt>{t('reporter')}</dt>
        <dd>{canReadUsers ? <ActorRef userId={r.reporter_user_id} me={me} /> : t('hidden')}</dd>
        {r.assigned_to ? (
          <>
            <dt>{t('assignedTo')}</dt>
            <dd>
              <ActorRef userId={r.assigned_to} me={me} />
            </dd>
          </>
        ) : null}
        {r.details ? (
          <>
            <dt>{t('details')}</dt>
            <dd>{r.details}</dd>
          </>
        ) : null}
        {r.resolved_at ? (
          <>
            <dt>{t('resolvedAt')}</dt>
            <dd>
              {date(r.resolved_at)}
              {r.resolution_note ? (
                <>
                  {' · '}
                  <q>{r.resolution_note}</q>
                </>
              ) : null}
            </dd>
          </>
        ) : null}
      </DescriptionList>
      {target ? (
        <SectionCard aria-labelledby="admin-report-target-title">
          <h2 id="admin-report-target-title">{t('target')}</h2>
          <DescriptionList>
            <dt>{t('org')}</dt>
            <dd>
              <Link href={ADMIN_PATHS.org(target.org.org_id)}>{target.org.name}</Link> ·{' '}
              {label('admin.orgStatuses', target.org_status)} ·{' '}
              {t('trust', { level: label('admin.moderation.trustLevels', target.trust_level) })}
            </dd>
            <dt>{t('openReports')}</dt>
            <dd>{target.open_reports}</dd>
            {target.post ? (
              <>
                <dt>{t('post')}</dt>
                <dd>
                  {target.post.title || t('untitled')} ·{' '}
                  {label('postsManage.statuses', target.post.status)} ·{' '}
                  {label('postsManage.form.kinds', target.post.kind)}
                  {target.post.commercial_flag ? ` · ${t('commercial')}` : null}
                </dd>
                {target.post.edited_at ? (
                  <>
                    <dt>{t('editedAt')}</dt>
                    <dd>{date(target.post.edited_at)}</dd>
                  </>
                ) : null}
              </>
            ) : null}
          </DescriptionList>
          {target.post ? <ReportedPostContent post={target.post} /> : null}
          {target.post ? <ReportedPostMedia post={target.post} /> : null}
          {r.target_type === 'org' ? <ReportedOrgProfile org={target.org} /> : null}
        </SectionCard>
      ) : null}
      {isMessage(r) ? (
        open || canReadResolvedMessages ? (
          r.target_type === 'message' ? (
            <ReportedMessages reportId={r.report_id} me={me} canReadUsers={canReadUsers} />
          ) : (
            <ReportedInquiry reportId={r.report_id} />
          )
        ) : (
          <Notice variant="info">{t('messagesAdminOnly')}</Notice>
        )
      ) : null}
      {open && target?.post ? (
        <SectionCard aria-labelledby="admin-report-post-title">
          <h2 id="admin-report-post-title">{t('moderatePost')}</h2>
          <ModeratePostForm
            id="admin-report-moderate-post"
            postId={target.post.post_id}
            status={target.post.status}
            reportId={r.report_id}
            onDone={() => done('moderated')}
          />
        </SectionCard>
      ) : null}
      {open && target && r.target_type === 'org' ? (
        <SectionCard aria-labelledby="admin-report-org-title">
          <h2 id="admin-report-org-title">{t('moderateOrg')}</h2>
          <ModerateOrgForm
            id="admin-report-moderate-org"
            orgId={target.org.org_id}
            reportId={r.report_id}
            canSuspend={canSuspendOrg}
            onDone={() => done('moderated')}
          />
        </SectionCard>
      ) : null}
      {open ? <ResolveForm report={r} onDone={(status) => done(status)} /> : null}
    </>
  );
}

/**
 * Şikâyet edilen gönderinin görselleri (BE-158): şu an gösterdikleri (`media`) ve yayımdan sonra düzenlemeyle
 * kaldırılanlar (`dropped_media`; okur ve yazar org artık görmez, moderatör için 12 ay ve açık şikâyet sürdükçe
 * saklanır). Adresler 5 dk geçerli: sayfa yeniden okununca (`RefreshButton`) tazelenir. Boş dizi = bölüm yok.
 */
function ReportedPostMedia({ post }: { post: ReportedPostDTO }) {
  const t = useTranslations('admin.moderation.report');
  const { media, dropped_media: dropped } = post;
  if (media.length === 0 && dropped.length === 0) return null;
  return (
    <>
      {media.length > 0 ? (
        <SectionCard aria-labelledby="admin-report-media-title">
          <h3 id="admin-report-media-title">{t('media')}</h3>
          <PostMediaList label={t('media')} media={media} />
        </SectionCard>
      ) : (
        <p>{t('noMedia')}</p>
      )}
      {dropped.length > 0 ? (
        <SectionCard aria-labelledby="admin-report-dropped-title">
          <h3 id="admin-report-dropped-title">{t('droppedMedia')}</h3>
          <p>{t('droppedMediaIntro')}</p>
          <PostMediaList label={t('droppedMedia')} media={dropped} />
        </SectionCard>
      ) : null}
      <p>
        {t('mediaUrlsExpire')}{' '}
        <RefreshButton pendingLabel={t('refreshingMedia')}>{t('refreshMedia')}</RefreshButton>
      </p>
    </>
  );
}

const resolveSchema = z.object({
  status: R.status,
  assign_to_me: z.boolean(),
  resolution_note: blankAsUndefined(R.resolution_note),
});

/**
 * Mesaj şikâyetinde "işlem yapıldı" bir sonuç notu ister (BE-162b: tedbir başka ekranda alınır, not onu anlatır); not
 * incelemeye alınırken yazıldıysa yenisi gerekmez. Asıl kural Go'da (422); bu yalnız erken geri bildirim.
 */
function messageResolveSchema(existingNote: string | undefined) {
  return resolveSchema.superRefine((value, ctx) => {
    if (value.status === 'actioned' && !value.resolution_note && !existingNote) {
      ctx.addIssue({
        code: 'custom',
        path: ['resolution_note'],
        message: FORM_ERROR_KEYS.required,
      });
    }
  });
}

function ResolveForm({
  report: r,
  onDone,
}: {
  report: AdminReportDTO;
  onDone: (status: AdminReportDTO['status']) => void;
}) {
  const t = useTranslations('admin.moderation.report');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const statuses = R.status.options.filter((s) => s !== 'in_review' || r.status === 'open');
  const message = isMessage(r);
  const schema = useMemo(
    () => (message ? messageResolveSchema(r.resolution_note) : resolveSchema),
    [message, r.resolution_note],
  );
  const form = useApiForm(schema, { assign_to_me: true, resolution_note: '' });
  return (
    <SectionCard aria-labelledby="admin-report-resolve-title">
      <h2 id="admin-report-resolve-title">{t('resolveTitle')}</h2>
      <p>{t(message ? 'resolveIntroMessage' : 'resolveIntro')}</p>
      <ApiForm
        id="admin-report-resolve"
        form={form}
        labels={{
          status: t('resolveStatus'),
          assign_to_me: t('assignToMe'),
          resolution_note: t('resolutionNote'),
        }}
        submit={(values) =>
          guard(async () => {
            const body = {
              status: values.status,
              ...(values.status === 'in_review' ? { assign_to_me: values.assign_to_me } : {}),
              ...(values.resolution_note ? { resolution_note: values.resolution_note } : {}),
            };
            return explainInterested(async () =>
              okData(
                await adminResolveReport(r.report_id, body, { headers: idempotency.headers(body) }),
              ),
            );
          })
        }
        onSuccess={(result) => {
          idempotency.reset();
          onDone(result.status);
        }}
      >
        <RadioGroup
          name="status"
          options={statuses.map((value) => ({
            value,
            label: t(`resolutions.${value}`),
            description:
              message && value === 'actioned'
                ? t('resolutionActionedMessage')
                : t(`resolutionDescriptions.${value}`),
          }))}
          required
        />
        <CheckboxField name="assign_to_me" hint={t('assignToMeHint')} />
        <TextAreaField
          name="resolution_note"
          hint={t(message ? 'resolutionNoteHintMessage' : 'resolutionNoteHint')}
          rows={3}
        />
        <SubmitButton>{t('resolveSubmit')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
