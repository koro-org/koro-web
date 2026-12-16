/**
 * Şehir çiplerinin sırası (WEB-112; üniversite ve şirket listeleri): en çok kaydı olan şehir önce, eşitlikte Türkçe
 * ad sırası. Seçili şehir listede yoksa (elle yazılmış adres) sona eklenir, çipi seçili görünür.
 */
export function rankCities(
  cities: readonly (string | undefined)[],
  selected?: string,
): { value: string; label: string }[] {
  const counts = new Map<string, number>();
  for (const city of cities) if (city) counts.set(city, (counts.get(city) ?? 0) + 1);
  if (selected && !counts.has(selected)) counts.set(selected, 0);
  return [...counts.entries()]
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b, 'tr'))
    .map(([city]) => ({ value: city, label: city }));
}
