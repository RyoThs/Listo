import { useState } from 'react';
import { Sheet } from '../../components/ui/Sheet';

// Page « Confidentialité » (bas de l'accueil). Le texte est un composant à part, rendu dans la fenêtre (règle n° 2).

function PrivacyText() {
  return (
    <div className="space-y-3 pb-4 text-[15px] leading-relaxed">
      <p><strong>Sans compte, tes listes restent sur ton téléphone.</strong> LISTO n’envoie alors jamais tes listes, tes articles, tes prix ni tes cartes sur Internet.</p>
      <p>Elles partent seulement si tu le décides : sauvegarde (un fichier que tu gardes), partage d’une liste par message ou en direct.</p>
      <p>Pour un produit scanné, LISTO demande son nom à Open Food Facts (seulement le code-barres). Pour une recette du monde, il interroge TheMealDB.</p>
      <h3 className="pt-2 font-bold">Partage en direct d’une liste (facultatif)</h3>
      <p>Si tu partages une liste en direct (Options de la liste → « Partager en direct »), <strong>cette liste seulement</strong> est rangée en ligne chez Google Firebase (serveurs en Europe) : son nom, sa couleur, et pour chaque article le nom, la quantité, l’unité, le rayon, la note, le prix, coché ou non. Tes autres listes restent sur ton téléphone.</p>
      <p>Pas d’e-mail ni de nom : chaque téléphone reçoit un numéro anonyme tiré au hasard. Seules les personnes qui ont le lien d’invitation peuvent voir et modifier la liste : envoie-le seulement à tes proches.</p>
      <p>Pour arrêter : « Arrêter le partage sur ce téléphone ». La personne qui a créé le partage peut aussi « Supprimer pour tout le monde » : la liste en ligne est alors effacée (chaque téléphone garde sa copie).</p>
      <h3 className="pt-2 font-bold">Compte et sauvegarde automatique (facultatif)</h3>
      <p>Si tu crées un compte (⚙️ Sauvegarde), LISTO range une copie de tes données (listes, articles, prix, favoris, packs, cartes de fidélité, courses passées) en ligne, chez Google Firebase (serveurs en Europe), pour que tu les retrouves sur un autre téléphone. Seul ton compte peut la lire. Ton e-mail sert uniquement à te connecter.</p>
      <p>Pour tout effacer : ⚙️ Sauvegarde → « Supprimer mon compte ». La sauvegarde en ligne et le compte sont effacés ; tes listes restent sur ton téléphone.</p>
      <h3 className="pt-2 font-bold">Rapports d’erreur (facultatif, avec un compte)</h3>
      <p>Si tu coches « Envoyer les rapports d’erreur » (⚙️ Sauvegarde, désactivé au départ), LISTO envoie, quand une erreur arrive : le message d’erreur, l’endroit de l’appli, la version et le type de téléphone (par exemple « iPhone, iOS 18 »), avec l’identifiant de ton compte. Jamais tes listes, tes articles, tes notes, ton e-mail ni ton mot de passe. 20 envois par jour au plus. Personne ne peut les lire depuis l’appli : seul le créateur de LISTO les consulte pour corriger les problèmes.</p>
      <p>Sur le téléphone, LISTO garde aussi un petit journal des erreurs (30 jours, 50 au plus), qui ne part jamais sans cette case cochée.</p>
      <h3 className="pt-2 font-bold">Compteur anonyme</h3>
      <p>Pour savoir combien de personnes utilisent LISTO, l’appli ajoute « +1 » à un compteur de la semaine, la première fois de la semaine où tu te sers de ta liste. Elle n’envoie que le type de téléphone (« iPhone », « Android » ou « autre »), si c’est la toute première fois, et si LISTO est installé sur l’écran d’accueil.</p>
      <p>Aucun numéro, aucun nom, rien sur tes listes : impossible de savoir qui tu es. Sur le téléphone, LISTO garde seulement la date de la semaine déjà comptée.</p>
    </div>
  );
}

export function PrivacyLink() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="min-h-11 px-3 text-xs text-muted underline underline-offset-2">
        Confidentialité
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Confidentialité">
        <PrivacyText />
      </Sheet>
    </>
  );
}
