import { describe, expect, it } from 'vitest';

import {
  isCurrentPage,
  itemCurrent,
  linkScore,
  locate,
  pageCommands,
  type PanelNav,
} from './panel-nav';

const NAV: PanelNav = {
  groups: [
    {
      key: 'home',
      items: [
        { key: 'overview', href: '/admin', label: 'Genel bakış', icon: 'dashboard', exact: true },
      ],
    },
    {
      key: 'queues',
      label: 'Kuyruklar',
      items: [
        {
          key: 'verification',
          href: '/admin/ogrenci-belgeleri',
          label: 'Doğrulama',
          icon: 'badgeCheck',
          tabs: [
            { key: 'edu', href: '/admin/ogrenci-belgeleri', label: 'Öğrenci belgeleri' },
            { key: 'tax', href: '/admin/kuruluslar?vergi-incelemesi=1', label: 'Vergi kimliği' },
          ],
        },
      ],
    },
    {
      key: 'people',
      label: 'Kişiler',
      items: [
        {
          key: 'orgs',
          href: '/admin/kuruluslar',
          label: 'Kuruluşlar',
          icon: 'building',
          match: ['/admin/kulupler/yeni'],
          tabs: [
            { key: 'orgs', href: '/admin/kuruluslar', label: 'Kuruluşlar' },
            { key: 'unis', href: '/admin/universiteler', label: 'Üniversiteler' },
          ],
        },
      ],
    },
  ],
  footer: [{ key: 'audit', href: '/admin/denetim', label: 'Denetim kaydı', icon: 'scroll' }],
};

const url = (path: string) => {
  const [pathname, query = ''] = path.split('?');
  return { pathname: pathname!, search: new URLSearchParams(query) };
};

describe('panel menüsünde geçerli yer', () => {
  it('en uzun önek kazanır; kök yalnız kendisinde etkin', () => {
    expect(locate(NAV, url('/admin'))?.item.key).toBe('overview');
    expect(locate(NAV, url('/admin/kuruluslar/123'))).toMatchObject({
      item: { key: 'orgs' },
      tab: { key: 'orgs' },
    });
    expect(locate(NAV, url('/admin/bilinmeyen'))).toBeUndefined();
    expect(linkScore(url('/admin/x'), '/admin', true)).toBe(-1);
  });

  it('sorgulu sekme aynı yoldaki sorgusuz öğeden önce gelir; sorgu tutmazsa uymaz', () => {
    expect(locate(NAV, url('/admin/kuruluslar?vergi-incelemesi=1'))).toMatchObject({
      item: { key: 'verification' },
      tab: { key: 'tax' },
    });
    expect(locate(NAV, url('/admin/kuruluslar?vergi-incelemesi=0'))?.item.key).toBe('orgs');
    expect(locate(NAV, url('/admin/kuruluslar?durum=active'))?.item.key).toBe('orgs');
  });

  it('`match` sekmesi olmayan alt rotayı öğeye bağlar; alt öğeler de aranır', () => {
    expect(locate(NAV, url('/admin/kulupler/yeni'))).toEqual({ item: NAV.groups[2]!.items[0] });
    expect(locate(NAV, url('/admin/denetim'))?.item.key).toBe('audit');
  });

  it('aria-current: sayfanın kendisi `page`, alt sayfası `true`, başka öğe yok', () => {
    const orgs = NAV.groups[2]!.items[0]!;
    const here = url('/admin/kuruluslar');
    expect(itemCurrent(here, orgs, locate(NAV, here))).toBe('page');
    const detail = url('/admin/kuruluslar/123');
    expect(itemCurrent(detail, orgs, locate(NAV, detail))).toBe('true');
    const unis = url('/admin/universiteler');
    expect(itemCurrent(unis, orgs, locate(NAV, unis))).toBe('true');
    expect(itemCurrent(unis, NAV.groups[0]!.items[0]!, locate(NAV, unis))).toBeUndefined();
    expect(isCurrentPage(url('/admin/kuruluslar?vergi-incelemesi=1'), '/admin/kuruluslar')).toBe(
      true,
    );
    expect(isCurrentPage(url('/admin/kuruluslar'), '/admin/kuruluslar?vergi-incelemesi=1')).toBe(
      false,
    );
  });
});

describe('komut paletinin sayfaları', () => {
  it('ilk sekmenin ek adlarını aynı hedefte tek arama sonucunda tutar', () => {
    const href = '/universite/x/teklif-onaylari';
    const aliases = ['Kulüp teklifleri', 'Sponsorluk paketleri'];
    const items = [
      {
        key: 'approvals',
        label: 'Onaylar',
        icon: 'badgeCheck' as const,
        href,
        aliases,
        tabs: [
          { key: 'offeringApprovals', href, label: 'Kulüp teklifleri' },
          { key: 'clubClaims', href: '/universite/x/sahiplik-talepleri', label: 'Başvurular' },
        ],
      },
    ];
    const commands = pageCommands({ groups: [{ key: 'main', items }] });
    expect(commands.filter((entry) => entry.href === href)).toEqual([
      expect.objectContaining({ label: 'Onaylar', aliases }),
    ]);
    expect(commands[1]?.aliases).toBeUndefined();
  });

  it('menü öğeleri, sonra öğe adresinden farklı sekmeler (öğe adı ipucu)', () => {
    expect(pageCommands(NAV).map((c) => [c.label, c.href, c.hint])).toEqual([
      ['Genel bakış', '/admin', undefined],
      ['Doğrulama', '/admin/ogrenci-belgeleri', undefined],
      ['Vergi kimliği', '/admin/kuruluslar?vergi-incelemesi=1', 'Doğrulama'],
      ['Kuruluşlar', '/admin/kuruluslar', undefined],
      ['Üniversiteler', '/admin/universiteler', 'Kuruluşlar'],
      ['Denetim kaydı', '/admin/denetim', undefined],
    ]);
  });
});
