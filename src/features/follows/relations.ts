import type { OrgRelationDTO } from '@/lib/api/generated/model';

/** Okurun bir org'la ilişkisi (`listMyOrgRelations`; BE-122): düğmelerin başlangıç durumu. */
export type OrgRelation = {
  following: boolean;
  muted: boolean;
  membership: OrgRelationDTO['membership_status'];
};

export const NO_RELATION: OrgRelation = { following: false, muted: false, membership: 'none' };

export const toOrgRelation = (dto: OrgRelationDTO): OrgRelation => ({
  following: dto.following,
  muted: dto.muted,
  membership: dto.membership_status,
});
