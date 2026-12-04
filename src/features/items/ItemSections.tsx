import { groupByCategory } from '../../lib/sort';
import { getCategory } from '../../lib/categories';
import { ItemRow } from './ItemRow';
import { SortableItems } from './SortableItems';
import type { ShoppingItem, SortMode } from '../../types';

// Les articles d'une liste : ceux à prendre (par rayon, A → Z ou dans mon ordre) puis ceux déjà dans le panier.

type RowProps = { storeMode: boolean; onEdit: (i: ShoppingItem) => void };

/** Les articles encore à prendre, selon le tri choisi. */
export function PendingItems({ items, pending, mode, storeMode, onEdit }: RowProps & { items: ShoppingItem[]; pending: ShoppingItem[]; mode: SortMode }) {
  if (!pending.length) {
    return (
      <div className="rounded-2xl border border-dashed border-line p-8 text-center text-muted">
        {items.length ? 'Tout est dans le panier 🎉' : 'Liste vide. Ajoute un article en bas, ou dicte-le avec le micro.'}
      </div>
    );
  }
  if (mode === 'custom' && !storeMode) return <SortableItems items={pending} storeMode={storeMode} onEdit={onEdit} />;
  if (mode === 'alpha') return <ItemList items={pending} storeMode={storeMode} onEdit={onEdit} />;
  return groupByCategory(pending).map((g) => {
    const c = getCategory(g.category);
    return (
      <section key={g.category} className="mb-3">
        <h3 className="mb-1.5 flex items-center gap-2 px-1 text-xs font-semibold tracking-wider text-muted uppercase">
          <c.icon size={14} style={{ color: c.color }} /> {c.label}
        </h3>
        <ItemList items={g.items} storeMode={storeMode} onEdit={onEdit} />
      </section>
    );
  });
}

/** Les articles déjà dans le panier : grisés en bas, ou masqués (juste le nombre). */
export function DoneItems({ done, display, storeMode, onEdit }: RowProps & { done: ShoppingItem[]; display: 'dim' | 'hide' }) {
  if (!done.length) return null;
  const n = done.length, s = n > 1 ? 's' : '';
  if (display === 'hide') return <p className="mt-4 text-center text-sm text-muted">{n} article{s} pris (masqué{s})</p>;
  return (
    <section className="mt-5">
      <h3 className="mb-1.5 px-1 text-xs font-semibold tracking-wider text-muted uppercase">Dans le panier ({n})</h3>
      <ItemList items={done} storeMode={storeMode} dimmed onEdit={onEdit} />
    </section>
  );
}

function ItemList({ items, storeMode, dimmed, onEdit }: RowProps & { items: ShoppingItem[]; dimmed?: boolean }) {
  return (
    <ul className="overflow-hidden rounded-2xl border border-line">
      {items.map((i) => <ItemRow key={i.id} item={i} storeMode={storeMode} dimmed={dimmed} onEdit={onEdit} />)}
    </ul>
  );
}
