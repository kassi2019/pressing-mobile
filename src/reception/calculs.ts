/**
 * =============================================================================
 * RÉCEPTION : lignes saisies et montants (même calcul que le serveur)
 * =============================================================================
 * Le serveur recalcule tout à l'enregistrement et fait foi : ces calculs
 * servent seulement à afficher le total et le reste à payer pendant la saisie.
 * =============================================================================
 */
import type { Catalogue } from '@/api/types';
import type { PhotoPrete } from '@/utils/photos';

export interface Ligne {
  cle: number;
  /** Article hors catalogue (nom et prix saisis) */
  libre: boolean;
  typeVetementId: number | null;
  prestationId: number | null;
  variante: string | null;
  libelle: string;
  prixUnitaire: number | null;
  dureeHeures: number | null;
  quantite: number;
  couleur: string;
  marque: string;
  taille: string;
  defauts: string;
  observations: string;
  /**
   * Photos de constat prises pendant la saisie, gardées sur le téléphone et
   * envoyées juste après l'enregistrement. piece : 1 à quantite (une ligne
   * « 3 chemises » donne 3 vêtements).
   */
  photos: PhotoLigne[];
}

export interface PhotoLigne {
  cle: number;
  piece: number;
  photo: PhotoPrete;
}

/** Même limite que le serveur : 10 photos par vêtement. */
export const MAX_PHOTOS_PIECE = 10;

/** Nouvelle quantité : les photos des pièces retirées sont abandonnées. */
export const avecQuantite = (l: Ligne, quantite: number): Ligne =>
  ({ ...l, quantite, photos: l.photos.filter((p) => p.piece <= quantite) });

/**
 * Rang de chaque pièce dans la commande, dans l'ordre de saisie : le serveur
 * crée les vêtements ligne par ligne (codes -01, -02, …).
 * Renvoie, pour chaque photo, le rang (0, 1, 2…) du vêtement concerné.
 */
export function photosParRang(lignes: Ligne[]) {
  const resultat: { rang: number; photo: PhotoPrete }[] = [];
  let debut = 0;
  for (const l of lignes) {
    for (const p of l.photos) resultat.push({ rang: debut + p.piece - 1, photo: p.photo });
    debut += l.quantite;
  }
  return resultat;
}

export const QUANTITE_MAX = 50;

export const arrondir = (n: number) => Math.round(n * 100) / 100;

export const aDesDetails = (l: Ligne) => !!(l.couleur || l.marque || l.taille || l.defauts || l.observations || l.photos.length);

export const resumeDetails = (l: Ligne) =>
  [
    l.photos.length && `${l.photos.length} photo${l.photos.length > 1 ? 's' : ''}`,
    l.couleur, l.marque, l.taille, l.defauts && `défaut : ${l.defauts}`,
  ].filter(Boolean).join(' · ');

export const nbPieces = (lignes: Ligne[]) => lignes.reduce((s, l) => s + (l.quantite || 0), 0);

/**
 * reductions : promotion et points de fidélité (en F), retirés après la remise
 * manuelle. base = montant après suppléments et remise : c'est sur lui que
 * le serveur calcule les promotions.
 */
export function montants(
  catalogue: Catalogue | null, lignes: Ligne[], supplementIds: number[], remise: number, avance: number,
  reductions: { promotion?: number; points?: number } = {},
) {
  const sousTotal = arrondir(lignes.reduce((s, l) => s + (l.prixUnitaire ?? 0) * (l.quantite || 0), 0));
  const supplements = (catalogue?.supplements ?? [])
    .filter((s) => supplementIds.includes(s.id))
    .map((s) => ({
      ...s,
      montant: s.type === 'POURCENTAGE' ? arrondir((sousTotal * Number(s.valeur)) / 100) : Number(s.valeur),
    }));
  const totalSupplements = arrondir(supplements.reduce((s, x) => s + x.montant, 0));
  const base = Math.max(0, arrondir(sousTotal + totalSupplements - (remise || 0)));
  const total = Math.max(0, arrondir(base - (reductions.promotion || 0) - (reductions.points || 0)));
  return { sousTotal, supplements, base, total, reste: arrondir(total - (avance || 0)) };
}

// ------------------------------------------------------------ Date de retrait
/** Jour « AAAA-MM-JJ » (heure d'Abidjan = UTC). */
export const jour = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * Délai du pressing : express = délai express ; normal = le plus long entre
 * le délai normal et la durée des prestations choisies.
 */
export function jourPropose(catalogue: Catalogue | null, priorite: string, lignes: Ligne[]) {
  if (!catalogue) return jour(Date.now());
  const { normalHeures, expressHeures } = catalogue.delais;
  const heures = priorite === 'EXPRESS' ? expressHeures : Math.max(normalHeures, ...lignes.map((l) => l.dureeHeures ?? 0));
  return jour(Date.now() + heures * 3_600_000);
}

/** Comme sur le web : retrait prévu à 18 h le jour choisi. */
export const jourVersIso = (j: string) => `${j}T18:00:00.000Z`;

const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];

/** « 2026-12-14 » → { semaine: 'lun.', date: '14/12' } */
export function libelleJour(j: string) {
  const d = new Date(`${j}T12:00:00Z`);
  return { semaine: JOURS[d.getUTCDay()], date: `${j.slice(8, 10)}/${j.slice(5, 7)}` };
}
