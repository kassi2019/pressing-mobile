/**
 * =============================================================================
 * CODE SAISI À LA MAIN (accueil, scanner)
 * =============================================================================
 * Accepte indifféremment :
 *   - un code vêtement imprimé sur l'étiquette : MAR26-000125-01 ;
 *   - un numéro de commande imprimé sur le ticket : PSC-MAR-2026-000125,
 *     ou seulement sa fin : 125 / 000125.
 * Le code vêtement est essayé d'abord ; sinon on cherche la commande.
 * Plusieurs commandes trouvées → la liste des commandes, filtrée.
 * =============================================================================
 */
import { api, ErreurApi } from '@/api/client';
import type { PageCommandes } from '@/api/types';

export type ResultatCode =
  | { type: 'vetement'; id: number; code: string }
  | { type: 'commande'; id: number; numero: string }
  | { type: 'plusieurs'; recherche: string };

export async function chercherCode(saisie: string): Promise<ResultatCode> {
  const texte = saisie.trim().toUpperCase();

  // 1. Code vêtement
  if (!/^\d+$/.test(texte)) {
    try {
      const v = await api.get<{ id: number; code: string }>(`/vetements/code/${encodeURIComponent(texte)}`);
      return { type: 'vetement', id: v.id, code: v.code };
    } catch (e) {
      if (!(e instanceof ErreurApi) || ![400, 404].includes(e.statut)) throw e;
    }
  }

  // 2. Numéro de commande (« 125 » → « 000125 », la fin du numéro)
  const recherche = /^\d{1,6}$/.test(texte) ? texte.padStart(6, '0') : texte;
  const page = await api.get<PageCommandes>(`/commandes?recherche=${encodeURIComponent(recherche)}`);
  const exacte = page.elements.find((c) => c.numero.toUpperCase() === texte)
    ?? (page.elements.length === 1 ? page.elements[0] : undefined)
    ?? (/^\d+$/.test(recherche) ? seulElement(page.elements.filter((c) => c.numero.endsWith(`-${recherche}`))) : undefined);
  if (exacte) return { type: 'commande', id: exacte.id, numero: exacte.numero };
  if (page.elements.length > 1) return { type: 'plusieurs', recherche };
  throw new ErreurApi(`Aucun vêtement ni commande ne correspond à « ${saisie.trim()} ».`, 404);
}

/** Le seul élément de la liste, sinon rien. */
function seulElement<T>(liste: T[]) {
  return liste.length === 1 ? liste[0] : undefined;
}
