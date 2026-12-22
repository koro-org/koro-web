import { PassThrough } from 'node:stream';

import { lazy, type ReactNode, Suspense } from 'react';
import { renderToPipeableStream } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { ArriveWhole, pendingRows } from './arrive-whole';

/** Sonradan gelen satır: Next'in sunucu çizimi gelmemiş satırı ağaçta böyle tembel öğe olarak bulur. */
function row(content: ReactNode) {
  const { promise, resolve, reject } = Promise.withResolvers<{ default: ReactNode }>();
  promise.catch(() => undefined);
  const node = lazy(() => promise as never) as unknown as ReactNode;
  return { node, arrive: () => resolve({ default: content }), fail: reject };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 10));

/** Sayfa `loading.tsx` altında akar; `steps` yedek gittikten sonra sırayla olur. */
async function stream(page: ReactNode, steps: readonly (() => void)[]) {
  let html = '';
  const out = new PassThrough();
  out.on('data', (chunk: Buffer) => (html += chunk.toString()));
  const ended = new Promise((resolve) => out.on('end', resolve));
  await new Promise<void>((resolve, reject) => {
    const { pipe } = renderToPipeableStream(
      // `<body>` şart: kökteki sınır `<html>` taşıyabilir diye React onu beklerdi.
      <html lang="tr">
        <body>
          <Suspense fallback={<p>yükleniyor</p>}>{page}</Suspense>
        </body>
      </html>,
      {
        onShellReady: () => {
          pipe(out);
          resolve();
        },
        onShellError: reject,
        onError: () => undefined,
      },
    );
  });
  for (const step of steps) {
    await tick();
    step();
  }
  await ended;
  return html;
}

const PLACEHOLDER = /<template id="P:/;

describe('ArriveWhole', () => {
  const build = () => {
    const inner = row(<b>iç</b>);
    const outer = row(<td>{inner.node}</td>);
    const prop = row(<a href="#x">öznitelik</a>);
    const Card = ({ action, children }: { action: ReactNode; children: ReactNode }) => (
      <section>
        {children}
        {action}
      </section>
    );
    const tree = (
      <main>
        <Card action={prop.node}>
          <table>
            <tbody>
              <tr>{outer.node}</tr>
            </tbody>
          </table>
        </Card>
      </main>
    );
    return { tree, steps: [outer.arrive, inner.arrive, prop.arrive] };
  };

  it('sarmasız sayfada geç gelen satır yer tutucu bırakır (kusurun kendisi)', async () => {
    const { tree, steps } = build();
    expect(await stream(tree, steps)).toMatch(PLACEHOLDER);
  });

  it('içeriği tek parça yazar: iç içe, tablo içi ve öznitelikteki satırlar yerinde', async () => {
    const { tree, steps } = build();
    const html = await stream(<ArriveWhole>{tree}</ArriveWhole>, steps);
    expect(html).toContain('<p>yükleniyor</p>');
    expect(html).not.toMatch(PLACEHOLDER);
    expect(html).toContain(
      '<main><section><table><tbody><tr><td><b>iç</b></td></tr></tbody></table><a href="#x">öznitelik</a></section></main>',
    );
  });

  it('içteki <Suspense> içeriğini beklemez, yedeğini bekler', () => {
    const late = row(<p>geç</p>);
    const fallback = row(<p>yedek</p>);
    const tree = (
      <div>
        <Suspense fallback={fallback.node}>{late.node}</Suspense>
      </div>
    );
    expect(pendingRows(tree)).toHaveLength(1);
    expect(pendingRows(<Suspense fallback={null}>{late.node}</Suspense>)).toEqual([]);
  });

  it('düşen satır ötekileri kilitlemez: hata çizilirken fırlar', async () => {
    const bad = row(null);
    const good = row(<p>sağlam</p>);
    const html = await stream(
      <ArriveWhole>
        <main>
          <Suspense fallback={<i>bölüm</i>}>{bad.node}</Suspense>
          {good.node}
        </main>
      </ArriveWhole>,
      [() => bad.fail(new Error('okunamadı')), good.arrive],
    );
    expect(html).toContain('<p>sağlam</p>');
    expect(html).not.toMatch(PLACEHOLDER);
  });

  it('döngülü ve düz veride takılmaz', () => {
    const data: Record<string, unknown> = { at: new Date(), map: new Map() };
    data.self = data;
    expect(pendingRows([data, 'metin', 3, null])).toEqual([]);
  });
});
