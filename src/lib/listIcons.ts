import { ShoppingBasket, Pill, Hammer, Gift, Baby, PawPrint, House, Wine, type LucideIcon } from 'lucide-react';

export const LIST_ICONS: Record<string, LucideIcon> = {
  basket: ShoppingBasket, pharmacy: Pill, tools: Hammer, gift: Gift,
  baby: Baby, pet: PawPrint, home: House, party: Wine,
};
export const LIST_COLORS = ['#4E7F60', '#C27C4E', '#5B7FB0', '#A0617E', '#8A7A3E', '#5E8F8F', '#7A6BAE', '#6B716D'];
/** Vrai seulement pour une icône de LISTO. `Object.hasOwn` et pas `in` : sinon « __proto__ » ou « constructor » passent. */
export const isListIcon = (id: unknown): id is string => typeof id === 'string' && Object.hasOwn(LIST_ICONS, id);
export const getListIcon = (id?: string) => (isListIcon(id) ? LIST_ICONS[id] : ShoppingBasket);
