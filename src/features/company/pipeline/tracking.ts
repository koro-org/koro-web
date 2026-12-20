import type { PipelineStage } from './model';

/** Takvimdeki etkinliğin takip özeti (WEB-187): kaydın kimliği ve aşaması. */
export type TrackingSummary = { itemId: string; stage: PipelineStage };
