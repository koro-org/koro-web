/**
 * Filtre çubuğunun adres sorgusu (saf). Değerler kişisel olmayan filtre ölçütleridir (mimari kural: kişisel veri
 * sorguya yazılmaz); boş değer sorguya girmez. Sıra sabit kalır (aynı filtre = aynı adres).
 */
export type FilterQuery = Readonly<Record<string, string>>;

/** Boş ve tanımsız değerleri atar. */
export function compactQuery(entries: Record<string, string | undefined>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(entries).filter((entry): entry is [string, string] => !!entry[1]),
  );
}

/** `name`'i `value` yapar; `value` yoksa parametreyi kaldırır. */
export function withParam(
  query: FilterQuery,
  name: string,
  value: string | undefined,
): Record<string, string> {
  const rest = Object.fromEntries(Object.entries(query).filter(([key]) => key !== name));
  return value ? { ...rest, [name]: value } : rest;
}
