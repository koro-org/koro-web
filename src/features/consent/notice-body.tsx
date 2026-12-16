import type { ComponentProps, ComponentType, ReactNode } from 'react';
import Markdown, { type Components, type ExtraProps, type Options } from 'react-markdown';
import remarkGfm from 'remark-gfm';

import type { NoticeDTO } from '@/lib/api/generated/model';
import { cn } from '@/lib/utils';

/**
 * Hukuki metin gövdesinin (aydınlatma, rıza, kullanım koşulları; Go'nun `body_md`'si) tek işleyicisi (WEB-081).
 * Kayıt formu, koşul kabulü, rıza yönetimi, herkese açık hukuk sayfaları ve DPO önizlemesi aynı bileşeni çizer:
 * yayımlanan metin her yerde aynı görünür.
 *
 * Güvenlik (metni DPO yazar ama yine de güvenilmeyen girdi sayılır):
 * - Çıktı React öğesidir; `dangerouslySetInnerHTML` yok, HTML dizgisi hiç üretilmez.
 * - Ham HTML işlenmez: `<script>`, `<iframe>`, `<img>` … düz metin olarak görünür (hukuki metinden sessizce bir şey
 *   düşmesin; DPO önizlemede görür ve düzeltir).
 * - İzin listesi dışındaki öğe (görsel, onay kutusu, dipnot bölümü …) çizilmez; içeriği varsa metin olarak kalır.
 * - Bağlantı yalnız mutlak `http:`/`https:`/`mailto:`; diğerleri (`javascript:`, `data:`, göreli yol, `#çapa`)
 *   bağlantısız metne döner. Web bağlantısı yeni sekmede (formdaki girdi kaybolmasın), `rel="noopener noreferrer"`.
 * - Satır içi stil yok (CSP `style-src`'de `unsafe-inline` yok): tablo hizası sınıfa çevrilir.
 *
 * Desteklenen biçim: CommonMark + GFM tabloları, üstü çizili, otomatik bağlantı; dipnotlar yerinde üst simge olur.
 * Paragraf içindeki tek satır sonu korunur (eski düz metin gösterimiyle aynı; metin kutusunda yazıldığı gibi).
 */

/** Markdown başlığının ilk düzeyi: `#` bu düzeyde çizilir (sayfada `h1` zaten metnin başlığıdır). */
export type NoticeHeadingStart = 2 | 3;

/**
 * Bölüm çapaları (WEB-112, hukuk sayfalarının içindekiler listesi): kaynak satır numarası (1'den) → başlık kimliği
 * (`noticeOutline` üretir). Listede olmayan başlık çapasız çizilir.
 */
export type NoticeAnchors = { lines: Readonly<Record<number, string>> };

export function NoticeBody({
  notice,
  headingStart = 2,
  anchors,
  className,
}: {
  notice: Pick<NoticeDTO, 'body_md' | 'locale'>;
  headingStart?: NoticeHeadingStart;
  anchors?: NoticeAnchors;
  className?: string;
}) {
  return (
    <div lang={notice.locale} className={cn('break-words', className)}>
      <Markdown
        {...MARKDOWN_OPTIONS}
        components={
          anchors ? anchored(COMPONENTS[headingStart], anchors) : COMPONENTS[headingStart]
        }
      >
        {notice.body_md}
      </Markdown>
    </div>
  );
}

const SAFE_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:', 'mailto:']);

/** Yalnız mutlak http(s)/mailto adresi geçer (normalleşmiş hâliyle); geri kalan her şey boş dizgi = bağlantı yok. */
export function safeNoticeUrl(value: string): string {
  try {
    const url = new URL(value);
    return SAFE_PROTOCOLS.has(url.protocol) ? url.href : '';
  } catch {
    return ''; // göreli yol, çapa, bozuk adres
  }
}

/** Çizilen öğeler; listede olmayan öğe kaldırılır, çocukları yerinde kalır (`unwrapDisallowed`). */
const ALLOWED_ELEMENTS = [
  'p',
  'br',
  'strong',
  'em',
  'del',
  'sup',
  'code',
  'pre',
  'blockquote',
  'ul',
  'ol',
  'li',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'a',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
];

type MdNode = {
  type: string;
  children?: MdNode[];
  label?: string | null;
  identifier?: string;
  value?: string;
  data?: { hName?: string };
};

function footnoteMark(node: MdNode): MdNode {
  return {
    type: 'emphasis',
    data: { hName: 'sup' },
    children: [{ type: 'text', value: node.label ?? node.identifier ?? '' }],
  };
}

/**
 * GFM dipnotları yerinde kalır: başvuru üst simge, tanım bulunduğu yerde üst simgeyle başlayan paragraf. Varsayılan
 * dipnot bölümü İngilizce etiket ("Footnotes") ve sayfada çakışan `id`'ler üretirdi (kayıt formunda iki metin yan yana).
 */
function inlineFootnotes(node: MdNode): void {
  if (!node.children) return;
  node.children = node.children.flatMap((child): MdNode[] => {
    if (child.type === 'footnoteReference') return [footnoteMark(child)];
    if (child.type === 'footnoteDefinition') {
      const blocks = child.children ?? [];
      const mark = footnoteMark(child);
      const first = blocks[0];
      if (first?.type === 'paragraph') {
        first.children = [mark, { type: 'text', value: ' ' }, ...(first.children ?? [])];
      } else {
        blocks.unshift({ type: 'paragraph', children: [mark] });
      }
      blocks.forEach(inlineFootnotes);
      return blocks;
    }
    inlineFootnotes(child);
    return [child];
  });
}

function remarkInlineFootnotes() {
  return (tree: MdNode) => inlineFootnotes(tree);
}

const MARKDOWN_OPTIONS = {
  remarkPlugins: [remarkGfm, remarkInlineFootnotes],
  allowedElements: ALLOWED_ELEMENTS,
  unwrapDisallowed: true,
  skipHtml: false, // ham HTML metin olarak görünür (react-markdown `raw` → `text`)
  urlTransform: safeNoticeUrl,
} satisfies Options;

function NoticeLink({ href, children }: ComponentProps<'a'> & ExtraProps) {
  if (!href) return <>{children}</>;
  const web = !href.startsWith('mailto:');
  return (
    <a href={href} target={web ? '_blank' : undefined} rel="noopener noreferrer">
      {children}
    </a>
  );
}

/** GFM hizası (`:---:`) satır içi stil olarak gelir; CSP için sınıfa çevrilir, stil düşer. */
const ALIGN_CLASS: Readonly<Record<string, string>> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

function alignClass(style: ComponentProps<'td'>['style']): string | undefined {
  const align = style?.textAlign;
  return typeof align === 'string' ? ALIGN_CLASS[align] : undefined;
}

const HEADING_CLASS = 'mt-4 mb-2 font-semibold';

type HeadingTag = 'h2' | 'h3' | 'h4' | 'h5' | 'h6';

type HeadingProps = { children?: ReactNode; id?: string };

function heading(Tag: HeadingTag) {
  function NoticeHeading({ children, id }: HeadingProps) {
    return (
      <Tag id={id} className={Tag === 'h2' || Tag === 'h3' ? undefined : HEADING_CLASS}>
        {children}
      </Tag>
    );
  }
  return NoticeHeading;
}

/** Markdown `#` (derinlik 0) → `h<start>`; en derin `h6`. */
function headings(start: NoticeHeadingStart): Components {
  const at = (depth: number) => heading(`h${Math.min(start + depth, 6)}` as HeadingTag);
  return { h1: at(0), h2: at(1), h3: at(2), h4: at(3), h5: at(4), h6: at(5) };
}

const SHARED: Components = {
  a: NoticeLink,
  p: ({ children }) => <p className="whitespace-pre-line">{children}</p>,
  blockquote: ({ children }) => (
    <blockquote className="mb-4 border-s-4 ps-3 text-muted-foreground">{children}</blockquote>
  ),
  pre: ({ children }) => <pre className="mb-4 whitespace-pre-wrap">{children}</pre>,
  table: ({ children }) => (
    <table className="mb-4 w-full border-collapse text-sm">{children}</table>
  ),
  th: ({ children, style }) => (
    <th
      scope="col"
      className={cn('border px-2 py-1 text-start align-bottom font-semibold', alignClass(style))}
    >
      {children}
    </th>
  ),
  td: ({ children, style }) => (
    <td className={cn('border px-2 py-1 align-top', alignClass(style))}>{children}</td>
  ),
};

const COMPONENTS: Readonly<Record<NoticeHeadingStart, Components>> = {
  2: { ...SHARED, ...headings(2) },
  3: { ...SHARED, ...headings(3) },
};

/**
 * Çapalı başlıklar: kimlik başlığın kaynak satırından (react-markdown `node.position`), sayaç yok: aynı metin her
 * çizimde aynı kimlikleri verir.
 */
function anchored(base: Components, { lines }: NoticeAnchors): Components {
  const wrap = (Inner: ComponentType<HeadingProps>) =>
    function AnchoredHeading({ children, node }: HeadingProps & ExtraProps) {
      const id = node?.position ? lines[node.position.start.line] : undefined;
      return <Inner id={id}>{children}</Inner>;
    };
  const out: Components = { ...base };
  for (const key of ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const) {
    const Inner = base[key];
    if (Inner) out[key] = wrap(Inner as ComponentType<HeadingProps>);
  }
  return out;
}
