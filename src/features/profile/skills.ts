/**
 * Beceri adı (saf; istemci formu da kullanır): okurun dilindeki katalog (`loadSkillCatalog`) → profildeki ad
 * (`StudentSkillDTO.name`, BE-123; Türkçe, katalogdan kalkmışsa boş) → kimlik.
 */
export function skillName(
  catalog: readonly { skillId: string; name: string }[],
  profile: readonly { skill_id: string; name: string }[],
): (skillId: string) => string {
  const fromCatalog = new Map(catalog.map((s) => [s.skillId, s.name]));
  const fromProfile = new Map(profile.map((s) => [s.skill_id, s.name]));
  return (id) => fromCatalog.get(id) || fromProfile.get(id) || id;
}
