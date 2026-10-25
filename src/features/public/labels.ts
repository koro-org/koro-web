/** next-intl çeviricisinin, anahtarı veriden gelen (enum) alt kümesi. Tipli çeviriciler buna atanabilir. */
type Translator = ((key: never) => string) & { has: (key: never) => boolean };

/** Go enum değerinin çevirisi; katalogda yoksa (backend yeni değer ekledi) değerin kendisi. */
export function labelOr(t: Translator, value: string): string {
  return t.has(value as never) ? t(value as never) : value;
}
