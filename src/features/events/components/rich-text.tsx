import { Fragment, type ReactNode } from 'react';

import { ExternalLink } from '@/features/public/components/external-link';

import type { RichBlock, RichInline } from '../rich-text';

/**
 * Kapalı ağacı (`toRichBlocks`) semantik HTML'e çevirir; `dangerouslySetInnerHTML` yok. İçerik başlıkları sayfa
 * ana hatlarına uysun diye bir düzey aşağı kayar (h2 → h3, h3 → h4): sayfada h1 başlık, h2 "Açıklama".
 */
function Inlines({ items }: { items: RichInline[] }) {
  return items.map((item, i) => {
    if (item.type === 'break') return <br key={i} />;
    let node: ReactNode = item.text;
    if (item.italic) node = <em>{node}</em>;
    if (item.bold) node = <strong>{node}</strong>;
    if (item.href) node = <ExternalLink href={item.href}>{node}</ExternalLink>;
    return <Fragment key={i}>{node}</Fragment>;
  });
}

export function RichText({ blocks }: { blocks: RichBlock[] }) {
  return blocks.map((block, i) => {
    switch (block.type) {
      case 'paragraph':
        return (
          <p key={i}>
            <Inlines items={block.content} />
          </p>
        );
      case 'heading': {
        const H = block.level === 2 ? 'h3' : 'h4';
        return (
          <H key={i}>
            <Inlines items={block.content} />
          </H>
        );
      }
      case 'list': {
        const items = block.items.map((item, j) => (
          <li key={j}>
            <RichText blocks={item} />
          </li>
        ));
        return block.ordered ? (
          <ol key={i} start={block.start}>
            {items}
          </ol>
        ) : (
          <ul key={i}>{items}</ul>
        );
      }
      case 'quote':
        return (
          <blockquote key={i}>
            <RichText blocks={block.content} />
          </blockquote>
        );
    }
  });
}
