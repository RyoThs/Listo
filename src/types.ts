// Les « formes » des données de LISTO (le cahier des charges + les ajouts validés).

export type Unit = 'unité' | 'kg' | 'g' | 'L';
export type SortMode = 'category' | 'alpha' | 'custom';

export interface ShoppingItem {
  id: string;
  listId: string;
  name: string;
  category: string;
  quantity: number;
  unit?: Unit;
  estimatedPrice?: number; // prix de la ligne, en euros
  note?: string; // précision courte : « bio », « marque X »…
  isCompleted: boolean;
  createdAt: number;
  // Ajouts : ordre personnel, date de modification, effacement doux (pour le futur partage)
  order: number;
  updatedAt: number;
  deletedAt?: number;
}

export interface ShoppingList {
  id: string;
  title: string;
  color: string;
  icon?: string;
  createdAt: number;
  updatedAt: number;
  sortMode: SortMode;
  deletedAt?: number;
  /** Partage en direct (v0.18.0) : identifiant de la liste en ligne, absent = liste seulement sur ce téléphone. */
  shareId?: string;
  /** Code du lien d'invitation (chaque membre peut inviter quelqu'un d'autre). */
  shareCode?: string;
  /** Ce téléphone a créé le partage (peut le supprimer pour tout le monde). */
  shareOwner?: boolean;
  /** Nombre de personnes dans la liste partagée (moi compris), pour la pastille de l'accueil. */
  shareMembers?: number;
  /** Date (serveur) du dernier changement reçu, pour ne redemander que la suite. */
  shareCursor?: string;
}

/** Un article mémorisé dans une liste favorite (sans état coché). */
export interface FavoriteItem {
  name: string;
  category: string;
  quantity: number;
  unit?: Unit;
  estimatedPrice?: number;
  note?: string;
}

/** Liste favorite : un modèle réutilisable (ex. « Courses de la semaine »). */
export interface Favorite {
  id: string;
  title: string;
  color: string;
  icon?: string;
  items: FavoriteItem[];
  sourceListId?: string; // la liste d'où il vient (pour le mettre à jour au lieu d'en créer un 2e)
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

/** Mémoire des articles déjà tapés, pour les suggestions. */
export interface Suggestion {
  key: string; // nom en minuscules, sans accents
  name: string;
  category: string;
  unit?: Unit;
  count: number;
  lastUsed: number;
  /** Dernier prix payé pour 1 unité (1 pièce, 1 kg, 1 L…), pour pré-remplir le prix la fois suivante. */
  unitPrice?: number;
  /** L'unité dans laquelle ce prix a été noté (le prix au kg ne sert pas pour des pièces). */
  priceUnit?: Unit;
}

/** Un changement en attente d'envoi (quand le partage en ligne existera). */
export interface SyncOp {
  id?: number;
  table: 'lists' | 'items' | 'favorites';
  recordId: string;
  action: 'put' | 'delete';
  at: number;
}

/** Une carte de fidélité : le nom du magasin et son numéro (LISTO en dessine le code-barres). */
export interface LoyaltyCard {
  id: string;
  name: string;
  color: string;
  number?: string; // absent seulement pour d'anciennes cartes « photo » : l'appli demande alors le numéro
  /** Format du code-barres dessiné à partir du numéro (absent = automatique). */
  format?: 'auto' | 'ean13' | 'code128';
  createdAt: number;
  updatedAt: number;
  deletedAt?: number;
}

/** Le bilan d'une course (enregistré en quittant le mode Magasin). */
export interface Trip {
  id: string;
  listId: string;
  listTitle: string;
  startedAt: number;
  endedAt: number;
  taken: number;     // articles dans le panier
  forgotten: string[]; // noms des articles pas pris
  spent?: number;    // total des articles pris qui ont un prix
}

/** Un produit déjà scanné : son code-barres et le nom choisi (marche ensuite sans internet). */
export interface KnownProduct {
  code: string;
  name: string;
  category: string;
  updatedAt: number;
}
