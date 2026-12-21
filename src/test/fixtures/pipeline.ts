import type { PipelineItemDTO } from '@/lib/api/generated/model';

const CLUB = '0192f0a4-2222-7000-8000-000000000001';

/** İzleme kaydı örneği (WEB-187 testleri): `n` kimliğin son hanesi ve etkinlik adı. */
export function pipelineItem(n: number, over: Partial<PipelineItemDTO> = {}): PipelineItemDTO {
  return {
    item_id: `0192f0a4-4444-7000-8000-00000000000${n}`,
    stage: 'interested',
    overdue: false,
    host: { org_id: CLUB, kind: 'club', name: 'Robotik Kulübü', slug: 'robotik' },
    event: {
      event_id: `0192f0a4-3333-7000-8000-00000000000${n}`,
      live: true,
      deleted: false,
      title: `Etkinlik ${n}`,
      starts_at: '2026-12-28T09:00:00Z',
    },
    last_activity_at: `2026-12-1${n}T10:00:00Z`,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: `2026-12-1${n}T10:00:00Z`,
    ...over,
  };
}
