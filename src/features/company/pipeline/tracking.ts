import type { PipelineItemDTO, PipelineTrackingDTO } from '@/lib/api/generated/model';

import type { PipelineStage } from './model';

/**
 * Takvimdeki etkinliğin izleme özeti (WEB-187; WEB-188'den beri takvim yanıtının `tracking`'i): kaydın kimliği, aşaması,
 * sorumlunun görünen adı ("Ayşe K."), sonraki adım günü ve gecikmiş mi.
 */
export type TrackingSummary = {
  itemId: string;
  stage: PipelineStage;
  assignee?: string;
  nextStepOn?: string;
  overdue?: boolean;
};

type TrackingSource =
  | PipelineTrackingDTO
  | Pick<PipelineItemDTO, 'item_id' | 'stage' | 'assignee' | 'next_step_on' | 'overdue'>;

/** Takvim işareti ya da kayıt (panelde güncellenince) → özet. */
export function trackingOf(source: TrackingSource): TrackingSummary {
  return {
    itemId: source.item_id,
    stage: source.stage,
    ...(source.assignee ? { assignee: source.assignee.display_name } : {}),
    ...(source.next_step_on ? { nextStepOn: source.next_step_on } : {}),
    overdue: source.overdue,
  };
}
