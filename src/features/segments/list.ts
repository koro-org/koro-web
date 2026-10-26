import { type SearchParams, STATUS_PARAM, enumParam } from '@/features/org/list';

/**
 * Segment listesinin süzgeci (saf): etkin (varsayılan) ya da arşivlenmiş (`?durum=archived` → Go `archived=true`).
 */
export const SEGMENT_STATES = ['active', 'archived'] as const;
export type SegmentState = (typeof SEGMENT_STATES)[number];

export function segmentState(search: SearchParams): SegmentState {
  return enumParam(search, STATUS_PARAM, SEGMENT_STATES) ?? 'active';
}
