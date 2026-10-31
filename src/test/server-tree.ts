import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';

type AsyncComponent = (props: unknown) => Promise<ReactNode>;

const isAsyncComponent = (type: unknown): type is AsyncComponent =>
  typeof type === 'function' && type.constructor.name === 'AsyncFunction';

/**
 * İç içe async sunucu bileşenlerini (ör. `<Suspense>` içindeki veri bölümü, `EventCardList`) testte çözer: async
 * bileşen çağrılıp sonucu yerine konur, diğer öğelerin `children`'ı aynı şekilde gezilir. Sonuç jsdom'da
 * `renderWithProviders` ile çizilebilir. Yalnız `children` gezilir (başka prop'taki öğe çözülmez).
 */
export async function resolveServerTree(node: ReactNode): Promise<ReactNode> {
  if (Array.isArray(node)) return Promise.all(node.map((n: ReactNode) => resolveServerTree(n)));
  if (!isValidElement(node)) return node;
  const el = node as ReactElement<{ children?: ReactNode }>;
  if (isAsyncComponent(el.type)) return resolveServerTree(await el.type(el.props));
  if (el.props.children === undefined) return el;
  return cloneElement(el, undefined, await resolveServerTree(el.props.children));
}
