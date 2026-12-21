'use client';

import {
  columnVisibilityFeature,
  constructSortFn,
  createColumnHelper,
  createSortedRowModel,
  flexRender,
  rowSelectionFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type ColumnDef,
  type ColumnVisibilityState,
  type OnChangeFn,
  type RowData,
  type RowSelectionState,
  type SortingState,
} from '@tanstack/react-table';
import {
  ArrowDownIcon,
  ArrowUpDownIcon,
  ArrowUpIcon,
  Columns3Icon,
  EllipsisIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { Button } from './button';
import { Checkbox } from './checkbox';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './dropdown-menu';
import { Skeleton } from './skeleton';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowHeader,
} from './table';

/**
 * Veri tablosu (shadcn/ui `DataTable` kalıbı, TanStack Table v9; WEB-093). Yönetim ve kurum panellerinin listeleri:
 * başlığa tıklayarak sıralama, "Sütunlar" menüsüyle gizleme, satır seçimi + toplu eylem çubuğu, satır sonu `⋯` menüsü,
 * iskelet (yükleniyor) ve boş durum. Görünüm duyarlı `Table`'dır: `md` altında her satır bir kart, hücreler
 * "etiket: değer" (yatay kaydırma yok; 360 px kuralı).
 *
 * - Sayfalama tabloda değil: Go imleçlidir (`LoadMore`/`Pager`, "Önceki/Sonraki"). İstemci sıralaması yalnız yüklü
 *   satırları sıralar; sunucu sıralaması için `sorting` + `onSortingChange` verilir (tablo kendisi sıralamaz).
 * - Filtre ve arama `toolbar`'a gelir; kişisel veri araması adrese yazılmaz (bileşen belleği).
 * - Sütun adı `meta.label`: kart etiketi, "Sütunlar" menüsü ve başlık bileşense ekran okuyucu adı. Tutar
 *   `meta.align: 'end'`; ilk tanıtıcı sütun `meta.rowHeader` (`<th scope="row">`).
 * - Seçim kimliği `getRowId` (Go UUID'si): veri yenilense de seçim doğru satırda kalır.
 *
 * ```tsx
 * const col = createDataTableColumnHelper<Source>();
 * const columns = [
 *   col.accessor('name', { header: 'Ad', meta: { rowHeader: true } }),
 *   col.accessor('status', { header: 'Durum', cell: (c) => <Badge …>{t(c.getValue())}</Badge> }),
 * ];
 * <DataTable caption="Kaynaklar" columns={columns} data={rows} getRowId={(r) => r.id} rowLabel={(r) => r.name}
 *   bulkActions={(rows, clear) => <Button size="sm" onClick={…}>Onayla</Button>}
 *   rowActions={(row) => <DropdownMenuItem onSelect={…}>Düzenle</DropdownMenuItem>} />
 * ```
 */
export type DataTableColumnMeta = {
  /** Sütunun adı (başlık metin değilse zorunlu). */
  label?: string;
  /** Tutar ve sayı sağa yaslanır. */
  align?: 'start' | 'end';
  /** Satırın tanıtıcı hücresi (`<th scope="row">`, kartın başlığı). */
  rowHeader?: boolean;
};

const collator = new Intl.Collator('tr', { numeric: true, sensitivity: 'base' });
const isBlank = (v: unknown) => v === null || v === undefined || v === '';

/** Varsayılan sıralama: sayı ve tarih değerce, metin Türkçe harf sırasıyla (ç, ğ, ı, ö, ş, ü); boş değer sonda. */
export function compareTableValues(a: unknown, b: unknown): number {
  if (isBlank(a) || isBlank(b)) return Number(isBlank(a)) - Number(isBlank(b));
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  return collator.compare(String(a), String(b));
}

const dataTableFeatures = tableFeatures({
  rowSortingFeature,
  columnVisibilityFeature,
  rowSelectionFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { koro: constructSortFn({ sort: compareTableValues }) },
  columnMeta: {} as DataTableColumnMeta,
});

export type DataTableFeatures = typeof dataTableFeatures;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- sütunların değer türleri farklı (TanStack kalıbı)
export type DataTableColumnDef<TData extends RowData> = ColumnDef<DataTableFeatures, TData, any>;

/** Tip güvenli sütun tanımı: `const col = createDataTableColumnHelper<Satır>()`. */
export function createDataTableColumnHelper<TData extends RowData>() {
  return createColumnHelper<DataTableFeatures, TData>();
}

const SELECT_COLUMN = '__select';
const ACTIONS_COLUMN = '__actions';

export type DataTableProps<TData extends RowData> = {
  columns: DataTableColumnDef<TData>[];
  data: readonly TData[];
  /** Kalıcı satır kimliği (Go UUID'si). */
  getRowId: (row: TData) => string;
  /** Satırın okunur adı: seçim kutusunun ve `⋯` menüsünün ekran okuyucu adı ("Robotik Kulübü satırını seç"). */
  rowLabel: (row: TData) => string;
  /** Tablonun adı (`<caption>`); görsel başlık zaten varsa `captionHidden`. */
  caption: string;
  captionHidden?: boolean;
  /** İlk yüklemede iskelet satırları (`aria-busy`). */
  loading?: boolean;
  loadingRows?: number;
  /** Kayıt yokken görünen satır: ne olmadığı + gerekiyorsa birincil eylem. */
  empty?: ReactNode;
  /** Tablonun üstünde solda: arama kutusu, filtre düğmesi, görünüm sekmeleri. */
  toolbar?: ReactNode;
  /** "Sütunlar" menüsü (varsayılan açık). */
  columnToggle?: boolean;
  initialSorting?: SortingState;
  initialColumnVisibility?: ColumnVisibilityState;
  /** Sunucu sıralaması (verilirse tablo sıralamaz). */
  sorting?: SortingState;
  onSortingChange?: OnChangeFn<SortingState>;
  /** Satır seçimi açılır; seçili satırlarla toplu eylemler (seçim yokken çubuk görünmez). */
  bulkActions?: (rows: TData[], clearSelection: () => void) => ReactNode;
  /** Satır sonu `⋯` menüsünün öğeleri (`DropdownMenuItem`). */
  rowActions?: (row: TData) => ReactNode;
  className?: string;
};

export function DataTable<TData extends RowData>({
  columns,
  data,
  getRowId,
  rowLabel,
  caption,
  captionHidden = false,
  loading = false,
  loadingRows = 5,
  empty,
  toolbar,
  columnToggle = true,
  initialSorting = [],
  initialColumnVisibility = {},
  sorting,
  onSortingChange,
  bulkActions,
  rowActions,
  className,
}: DataTableProps<TData>) {
  const t = useTranslations('ui');
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});

  const allColumns: DataTableColumnDef<TData>[] = [
    ...(bulkActions
      ? [
          {
            id: SELECT_COLUMN,
            enableSorting: false,
            enableHiding: false,
            meta: { label: t('selectColumn') },
            header: ({ table }) => (
              <Checkbox
                aria-label={t('selectAll')}
                checked={table.getIsAllRowsSelected()}
                indeterminate={table.getIsSomeRowsSelected()}
                onChange={table.getToggleAllRowsSelectedHandler()}
              />
            ),
            cell: ({ row }) => (
              <Checkbox
                aria-label={t('selectRow', { name: rowLabel(row.original) })}
                checked={row.getIsSelected()}
                disabled={!row.getCanSelect()}
                onChange={row.getToggleSelectedHandler()}
              />
            ),
          } satisfies DataTableColumnDef<TData>,
        ]
      : []),
    ...columns,
    ...(rowActions
      ? [
          {
            id: ACTIONS_COLUMN,
            enableSorting: false,
            enableHiding: false,
            meta: { label: t('actionsColumn'), align: 'end' },
            header: () => <span className="sr-only">{t('actionsColumn')}</span>,
            cell: ({ row }) => (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t('rowActions', { name: rowLabel(row.original) })}
                  >
                    <EllipsisIcon aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">{rowActions(row.original)}</DropdownMenuContent>
              </DropdownMenu>
            ),
          } satisfies DataTableColumnDef<TData>,
        ]
      : []),
  ];

  const table = useTable({
    features: dataTableFeatures,
    columns: allColumns,
    data: data as TData[],
    getRowId: (row) => getRowId(row),
    defaultColumn: { sortFn: 'koro' },
    initialState: { sorting: initialSorting, columnVisibility: initialColumnVisibility },
    state: { rowSelection, ...(sorting ? { sorting } : {}) },
    onRowSelectionChange: setRowSelection,
    ...(onSortingChange ? { onSortingChange } : {}),
    manualSorting: sorting !== undefined,
    enableRowSelection: Boolean(bulkActions),
  });

  const columnLabel = (column: {
    id: string;
    columnDef: { header?: unknown; meta?: DataTableColumnMeta };
  }) =>
    column.columnDef.meta?.label ??
    (typeof column.columnDef.header === 'string' ? column.columnDef.header : column.id);

  const rows = table.getRowModel().rows;
  const selected = table.getSelectedRowModel().rows.map((row) => row.original);
  const visibleColumnCount = table.getVisibleLeafColumns().length;
  const hideable = table.getAllLeafColumns().filter((column) => column.getCanHide());
  const clearSelection = () => table.resetRowSelection();

  return (
    <div data-slot="data-table" className={cn('mb-6 flex min-w-0 flex-col gap-3', className)}>
      {toolbar || (columnToggle && hideable.length > 0) ? (
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{toolbar}</div>
          {columnToggle && hideable.length > 0 ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">
                  <Columns3Icon aria-hidden="true" />
                  {t('columns')}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>{t('visibleColumns')}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {hideable.map((column) => (
                  <DropdownMenuCheckboxItem
                    key={column.id}
                    checked={column.getIsVisible()}
                    onCheckedChange={(value) => column.toggleVisibility(Boolean(value))}
                    onSelect={(event) => event.preventDefault()}
                  >
                    {columnLabel(column)}
                  </DropdownMenuCheckboxItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      ) : null}

      {bulkActions && selected.length > 0 ? (
        <div
          data-slot="data-table-bulk-bar"
          className="flex flex-wrap items-center gap-2 rounded-xl border bg-secondary px-3 py-2 text-secondary-foreground"
        >
          <span className="mr-auto text-sm font-semibold" aria-live="polite">
            {t('selectedCount', { count: selected.length })}
          </span>
          {bulkActions(selected, clearSelection)}
          <Button variant="ghost" size="sm" onClick={clearSelection}>
            {t('clearSelection')}
          </Button>
        </div>
      ) : null}

      {/* Sütunlar sığmazsa sözcük bölünmez, sayfa değil tablo kayar (1024 px'te sekiz sütun; WEB-193).
          `relative`: görünmez başlık ve etiketler de kabın içinde kalsın. */}
      <div className="relative -m-1 min-w-0 p-1 md:overflow-x-auto md:[overflow-wrap:break-word]">
        <Table aria-busy={loading || undefined} className="mb-0">
          <TableCaption className={cn(captionHidden && 'sr-only md:sr-only')}>
            {caption}
          </TableCaption>
          <TableHead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const meta = header.column.columnDef.meta;
                  const sorted = header.column.getIsSorted();
                  const content = header.isPlaceholder
                    ? null
                    : flexRender(header.column.columnDef.header, header.getContext());
                  return (
                    <TableHeader
                      key={header.id}
                      aria-sort={
                        sorted === 'asc'
                          ? 'ascending'
                          : sorted === 'desc'
                            ? 'descending'
                            : undefined
                      }
                      className={cn(
                        meta?.align === 'end' && 'text-end',
                        (header.column.id === SELECT_COLUMN ||
                          header.column.id === ACTIONS_COLUMN) &&
                          'w-12',
                      )}
                    >
                      {header.column.getCanSort() ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className={cn(
                            '-mx-2 inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 font-semibold hover:bg-accent hover:text-accent-foreground [&_svg]:size-3.5 [&_svg]:shrink-0',
                            sorted && 'text-foreground',
                          )}
                        >
                          {content}
                          {sorted === 'asc' ? (
                            <ArrowUpIcon aria-hidden="true" />
                          ) : sorted === 'desc' ? (
                            <ArrowDownIcon aria-hidden="true" />
                          ) : (
                            <ArrowUpDownIcon aria-hidden="true" className="opacity-50" />
                          )}
                        </button>
                      ) : (
                        content
                      )}
                    </TableHeader>
                  );
                })}
              </tr>
            ))}
          </TableHead>
          <TableBody>
            {loading ? (
              Array.from({ length: loadingRows }, (_, index) => (
                <TableRow key={`loading-${index}`} aria-hidden="true">
                  {table.getVisibleLeafColumns().map((column) => (
                    <TableCell key={column.id}>
                      <Skeleton className="h-5 w-full max-w-40" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={visibleColumnCount}
                  className="py-8 text-center text-muted-foreground"
                >
                  {empty ?? t('tableEmpty')}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow
                  key={row.id}
                  data-state={row.getIsSelected() ? 'selected' : undefined}
                  className="data-[state=selected]:bg-accent/60"
                >
                  {row.getVisibleCells().map((cell) => {
                    const meta = cell.column.columnDef.meta;
                    const value = flexRender(cell.column.columnDef.cell, cell.getContext());
                    const control =
                      cell.column.id === SELECT_COLUMN || cell.column.id === ACTIONS_COLUMN;
                    if (meta?.rowHeader) {
                      return <TableRowHeader key={cell.id}>{value}</TableRowHeader>;
                    }
                    return (
                      <TableCell
                        key={cell.id}
                        label={control ? undefined : columnLabel(cell.column)}
                        className={cn(
                          meta?.align === 'end' && 'md:text-end md:whitespace-nowrap',
                          control && 'md:w-12',
                          cell.column.id === ACTIONS_COLUMN && 'self-end md:self-auto',
                        )}
                      >
                        {value}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      {loading ? (
        <p role="status" className="sr-only">
          {t('loading')}
        </p>
      ) : null}
    </div>
  );
}
