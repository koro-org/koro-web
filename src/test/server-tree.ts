import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';

type AsyncComponent = (props: unknown) => Promise<ReactNode>;

const isAsyncComponent = (type: unknown): type is AsyncComponent =>
  typeof type === 'function' && type.constructor.name === 'AsyncFunction';

/**
 * İç içe async sunucu bileşenlerini (ör. `<Suspense>` içindeki veri bölümü, `EventCardList`) testte çözer: async
 * bileşen çağrılıp sonucu yerine konur, diğer öğelerin `children`'ı aynı şekilde gezilir. Sonuç jsdom'da
 * `renderWithProviders` ile çizilebilir. `children` ve öğe taşıyan öteki prop'lar (yuvalar: `actions`, `tabs`,
 * `action` …; WEB-100) gezilir.
 */
export async function resolveServerTree(node: ReactNode): Promise<ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map((n: ReactNode) => resolveServerTree(n)));
  if (!isValidElement(node)) return node;
  const el = node as ReactElement<{ children?: ReactNode }>;
  if (isAsyncComponent(el.type)) return resolveServerTree(await el.type(el.props));
  const slots: Record<string, ReactNode> = {};
  for (const [key, value] of Object.entries(el.props as Record<string, unknown>)) {
    if (key !== 'children' && isValidElement(value)) slots[key] = await resolveServerTree(value);
  }
  const props = Object.keys(slots).length > 0 ? slots : undefined;
  if (el.props.children === undefined) return props ? cloneElement(el, props) : el;
  return cloneElement(el, props, await resolveServerTree(el.props.children));
}
