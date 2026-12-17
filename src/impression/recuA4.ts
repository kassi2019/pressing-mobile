/**
 * =============================================================================
 * REÇUS SUR IMPRIMANTE A4 (pressing réglé « A4 » par l'administrateur)
 * =============================================================================
 * Même mise en page que sur le web (pressing-frontend/src/components/RecuDemiA4.vue) :
 * un reçu par DEMI-FEUILLE A4 (210 × 148,5 mm = A5 paysage), au plus 8 lignes
 * d'articles ; au-delà, la suite part sur un 2e reçu (page 1/2, 2/2), seul le
 * dernier porte les totaux, le QR et les conditions.
 *   - feuille neuve (A4) : reçu en haut, ligne de découpe ✂, la moitié du bas
 *     est gardée pour le client suivant ;
 *   - demi-feuille restante (A5) : le reçu occupe toute la page.
 * Le document est imprimé par le service d'impression du téléphone (expo-print) :
 * l'imprimante A4 ne comprend pas l'ESC/POS des imprimantes thermiques.
 * =============================================================================
 */
import QRCode from 'qrcode';
import { date, dateHeure, LIBELLES_MOYEN, montant } from '@/utils/format';
import { urlQr, type CommandeImprimable, type DemandeImpression, type TypeDocument } from './documents';
import { adresseWeb } from './reglages';

export type Support = 'A4' | 'A5';

/** Lignes d'articles au plus par reçu (lisibilité). */
export const LIGNES_PAR_RECU = 8;

/** Taille de page pour expo-print (points à 72 ppp) */
export const TAILLE_PAGE: Record<Support, { width: number; height: number }> = {
  A4: { width: 595, height: 842 },
  A5: { width: 595, height: 420 },
};

type Ligne = { cle: string; quantite: number | null; libelle: string; prixUnitaire: number | null; montant: number; supplement?: boolean; code?: string };

/** Ticket de dépôt : vêtements identiques regroupés, puis suppléments. */
function lignesDepot(c: CommandeImprimable): Ligne[] {
  const groupes = new Map<string, Ligne>();
  for (const v of c.vetements) {
    if (v.statut === 'CANCELLED') continue;
    const cle = `${v.libelle}|${v.prixUnitaire}`;
    const g = groupes.get(cle) ?? { cle, quantite: 0, libelle: v.libelle, prixUnitaire: Number(v.prixUnitaire), montant: 0 };
    g.quantite = (g.quantite ?? 0) + 1;
    g.montant += Number(v.montantLigne);
    groupes.set(cle, g);
  }
  const supplements = c.supplements.map((s) => ({ cle: `s${s.id}`, quantite: null, libelle: s.libelle, prixUnitaire: null, montant: Number(s.montant), supplement: true }));
  return [...groupes.values(), ...supplements];
}

function decouper<T>(lignes: T[], n = LIGNES_PAR_RECU): T[][] {
  const recus: T[][] = [];
  for (let i = 0; i < lignes.length; i += n) recus.push(lignes.slice(i, i + n));
  return recus.length ? recus : [[]];
}

/** Nombre de reçus (demi-feuilles) nécessaires pour ce document. */
export function nombreRecus(type: TypeDocument, d: DemandeImpression, referenceId?: number) {
  if (type === 'TICKET_DEPOT') return decouper(lignesDepot(d.commande)).length;
  if (type === 'RECU_RETRAIT') return decouper(d.commande.retraits.find((r) => r.id === referenceId)?.vetements ?? []).length;
  return 1;
}

/** Après une feuille neuve, reste-t-il une moitié libre ? (dernier reçu seul en haut) */
export const resteDemiFeuille = (recus: number) => recus % 2 === 1;

const e = (t: unknown) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const m = (v: unknown) => e(montant(v as number));
const numeroRecu = (n: number) => String(n).padStart(6, '0');
function nomAbrege(nom: string) {
  const mots = nom.trim().split(/\s+/);
  return mots.length > 1 ? `${mots[0]} ${mots.slice(1).map((x) => `${x[0].toUpperCase()}.`).join(' ')}` : mots[0];
}
const libelleCourt = (l: string) => l.split(' — ')[0];
const prestation = (l: string) => l.split(' — ').slice(1).join(' — ');
const designation = (l: string) => `<strong>${e(libelleCourt(l))}</strong>${prestation(l) ? `<span class="prestation"> — ${e(prestation(l))}</span>` : ''}`;

/** Un reçu (une demi-feuille). */
function recu(type: TypeDocument, d: DemandeImpression, referenceId: number | undefined, lignes: Ligne[], page: number, pages: number, qrSvg: string) {
  const c = d.commande;
  const dernier = page === pages;
  const p = type === 'RECU_PAIEMENT' ? c.paiements.find((x) => x.id === referenceId) : undefined;
  const r = type === 'RECU_RETRAIT' ? c.retraits.find((x) => x.id === referenceId) : undefined;
  const pieces = c.vetements.filter((v) => v.statut !== 'CANCELLED').length;
  const nonRetires = c.vetements.filter((v) => !['DELIVERED', 'CANCELLED'].includes(v.statut)).length;
  const tel = c.agence.telephone || c.pressing.telephone;
  const coord = [`Agence ${c.agence.nom}`, tel && `Tél. ${tel}`, c.agence.adresse].filter(Boolean).join('  ·  ');
  const logo = c.pressing.logoUrl ? (c.pressing.logoUrl.startsWith('/') ? `${adresseWeb()}${c.pressing.logoUrl}` : c.pressing.logoUrl) : '';

  const titre = type === 'TICKET_DEPOT' ? 'REÇU DE DÉPÔT' : type === 'RECU_RETRAIT' ? 'REÇU DE RETRAIT'
    : p?.type === 'REMBOURSEMENT' ? 'REÇU DE REMBOURSEMENT' : 'REÇU DE PAIEMENT';
  const reference = p ? `N° P${numeroRecu(p.id)} · ${dateHeure(p.payeLe)}` : r ? `N° R${numeroRecu(r.id)} · ${dateHeure(r.remisLe)}` : '';
  const qui = type === 'TICKET_DEPOT' ? `Reçu par ${c.creePar.matricule}` : p ? `Encaissé par ${p.recuPar.matricule}` : `Remis par ${r!.remisPar.matricule}`;
  const auteur = d.impression.duplicata ? `${qui} · réimprimé le ${dateHeure(d.impression.creeLe)}` : qui;

  const info = (etiquette: string, valeur: string, extra = '', classe = '') =>
    `<div class="info ${classe}"><span class="etiquette">${e(etiquette)}</span><span class="valeur">${e(valeur)}</span>${extra}</div>`;
  let infos = info('Client', nomAbrege(c.client.nomComplet), `<span class="sous">${e(c.client.telephoneMasque)}</span>`);
  if (type === 'TICKET_DEPOT') {
    infos += info('Déposé le', dateHeure(c.deposeLe)) + info('Retrait prévu', date(c.retraitPrevuLe), '', 'fort')
      + info('Pièces', String(pieces), c.priorite === 'EXPRESS' ? '<span class="express">EXPRESS</span>' : '');
  } else if (p) {
    infos += info('Moyen', LIBELLES_MOYEN[p.moyen] ?? p.moyen) + info('Déposé le', date(c.deposeLe)) + info('Pièces', String(pieces));
  } else if (r) {
    infos += info('Remis à', r.retireePar || nomAbrege(c.client.nomComplet)) + info('Pièces remises', String(r.vetements.length)) + info('Restent au pressing', String(nonRetires));
  }

  let corps = '';
  if (type === 'TICKET_DEPOT') {
    corps = `<table class="articles"><thead><tr><th class="qte">Qté</th><th>Désignation</th><th class="d pu">P.U.</th><th class="d mt">Montant</th></tr></thead><tbody>${lignes
      .map((l) => `<tr><td class="qte">${l.quantite ?? ''}</td><td>${l.supplement ? `<em>Supplément :</em> ${e(l.libelle)}` : designation(l.libelle)}</td><td class="d pu">${l.prixUnitaire != null ? m(l.prixUnitaire) : ''}</td><td class="d mt">${m(l.montant)}</td></tr>`)
      .join('')}</tbody></table>`;
  } else if (r) {
    corps = `<table class="articles"><thead><tr><th class="code">Code</th><th>Vêtement remis</th></tr></thead><tbody>${lignes
      .map((l) => `<tr><td class="code mono">${e(l.code)}</td><td>${designation(l.libelle)}</td></tr>`).join('')}</tbody></table>`;
  } else if (p) {
    const rendu = p.montantRecu ? Number(p.montantRecu) - Number(p.montant) : 0;
    corps = `<section class="paiement"><div class="montant-paye"><span class="etiquette">${p.type === 'REMBOURSEMENT' ? 'Montant remboursé' : 'Montant payé'}</span><span class="somme">${m(p.montant)}</span></div><dl class="details">${
      (p.reference ? `<dt>Référence</dt><dd>${e(p.reference)}</dd>` : '')
      + (p.montantRecu ? `<dt>Montant reçu</dt><dd>${m(p.montantRecu)}</dd><dt>Monnaie rendue</dt><dd>${m(rendu)}</dd>` : '')
      + (p.motif ? `<dt>Motif</dt><dd>${e(p.motif)}</dd>` : '')}</dl></section>`;
  }

  let bas = '';
  if (!dernier) {
    bas = `<section class="suite">Suite des articles sur le reçu suivant (page ${page + 1}/${pages}) →</section>`;
  } else {
    let gauche = '';
    let totaux = '';
    if (type === 'TICKET_DEPOT') {
      const moyens = [...new Set(c.paiements.filter((x) => x.statut === 'CONFIRME').map((x) => LIBELLES_MOYEN[x.moyen] ?? x.moyen))].join(', ');
      gauche = `<div class="bloc-qr">${qrSvg ? `<div class="qr">${qrSvg}</div>` : ''}<div class="texte-qr"><strong>Conservez ce reçu</strong><span>Présentez-le (ou ce QR code) pour retirer vos vêtements.</span>${moyens ? `<span class="moyens">Payé par : ${e(moyens)}</span>` : ''}</div></div>`;
      totaux = (Number(c.montantRemise) > 0 ? `<tr><td>Remise</td><td class="d">− ${m(c.montantRemise)}</td></tr>` : '')
        + (Number(c.montantPromotion) > 0 ? `<tr><td>${e(c.promotion?.nom || 'Promotion')}</td><td class="d">− ${m(c.montantPromotion)}</td></tr>` : '')
        + (Number(c.montantPoints) > 0 ? `<tr><td>Points fidélité (${e(c.pointsUtilises)})</td><td class="d">− ${m(c.montantPoints)}</td></tr>` : '')
        + `<tr class="total"><td>TOTAL</td><td class="d">${m(c.montantTotal)}</td></tr><tr><td>${Number(c.solde) > 0 ? 'Avance' : 'Payé'}</td><td class="d">${m(c.montantPaye)}</td></tr><tr class="reste"><td>RESTE À PAYER</td><td class="d">${m(c.solde)}</td></tr>`;
    } else if (p) {
      // Situation AU MOMENT du paiement
      let paye = 0;
      for (const x of c.paiements) {
        if (x.statut !== 'CONFIRME') continue;
        paye += Number(x.montant) * (x.type === 'REMBOURSEMENT' ? -1 : 1);
        if (x.id === p.id) break;
      }
      gauche = '<div class="bloc-qr"><div class="texte-qr"><strong>Merci pour votre paiement</strong><span>Conservez ce reçu comme justificatif.</span></div></div>';
      totaux = `<tr><td>Total commande</td><td class="d">${m(c.montantTotal)}</td></tr><tr><td>Total payé</td><td class="d">${m(paye)}</td></tr><tr class="reste"><td>RESTE À PAYER</td><td class="d">${m(Number(c.montantTotal) - paye)}</td></tr>`;
    } else if (r) {
      gauche = `<div class="signature"><span class="etiquette">Signature du client</span>${Number(r.soldeRestant) > 0 ? `<p class="credit">Crédit autorisé : ${e(r.motifCredit)}</p>` : ''}</div>`;
      totaux = `<tr><td>Total commande</td><td class="d">${m(c.montantTotal)}</td></tr>${r.paiement ? `<tr><td>Payé au retrait</td><td class="d">${m(r.paiement.montant)}</td></tr>` : ''}<tr class="reste"><td>RESTE DÛ</td><td class="d">${m(r.soldeRestant)}</td></tr>`;
    }
    bas = `<section class="bas">${gauche}<table class="totaux"><tbody>${totaux}</tbody></table></section>`;
    const conditions = c.pressing.conditionsTicket?.trim();
    if (type === 'TICKET_DEPOT' && conditions) bas += `<p class="conditions${conditions.length > 420 ? ' longues' : ''}">${e(conditions)}</p>`;
  }

  const merci = type === 'TICKET_DEPOT' ? c.pressing.piedTicket || 'Merci de votre confiance !' : 'Merci de votre confiance !';
  return `<article class="recu">
<header class="entete">
  <div class="marque">${logo ? `<img class="logo" src="${e(logo)}" alt="" />` : ''}<div><div class="nom">${e(c.pressing.nom)}</div>${c.pressing.enteteTicket ? `<div class="slogan">${e(c.pressing.enteteTicket)}</div>` : ''}<div class="coord">${e(coord)}</div></div></div>
  <div class="cartouche"><div class="titre">${titre}</div><div class="numero">${e(c.numero)}</div>${reference ? `<div class="ref">${e(reference)}</div>` : ''}${d.impression.duplicata ? `<div class="duplicata">DUPLICATA n° ${d.impression.numeroCopie}</div>` : ''}${pages > 1 ? `<div class="ref">Page ${page}/${pages}</div>` : ''}</div>
</header>
<section class="infos">${infos}</section>
${corps}
${bas}
<footer class="pied"><span>${e(auteur)}</span><span class="merci">${e(merci)}</span></footer>
</article>`;
}

/** Document HTML complet pour expo-print (feuilles A4 ou demi-feuille A5). */
export async function htmlRecuA4(type: TypeDocument, d: DemandeImpression, referenceId: number | undefined, support: Support) {
  const c = d.commande;
  const qrSvg = type === 'TICKET_DEPOT' && c.jeton ? await QRCode.toString(urlQr(c.jeton), { type: 'svg', margin: 0, errorCorrectionLevel: 'M' }) : '';
  const lignes: Ligne[] = type === 'TICKET_DEPOT' ? lignesDepot(c)
    : type === 'RECU_RETRAIT' ? (c.retraits.find((r) => r.id === referenceId)?.vetements ?? []).map((v) => ({ cle: `v${v.id}`, code: v.code, libelle: v.libelle, quantite: null, prixUnitaire: null, montant: 0 }))
    : [];
  const recus = decouper(lignes);
  const html = recus.map((l, i) => recu(type, d, referenceId, l, i + 1, recus.length, qrSvg));

  let feuilles: string;
  if (support === 'A5') {
    feuilles = html.map((h) => `<section class="feuille a5"><div class="demi">${h}</div></section>`).join('');
  } else {
    const groupes: string[][] = [];
    for (let i = 0; i < html.length; i += 2) groupes.push(html.slice(i, i + 2));
    feuilles = groupes.map((g) => `<section class="feuille a4">${g.map((h) => `<div class="demi">${h}</div>`).join('')}<div class="decoupe"><span>✂</span></div></section>`).join('');
  }
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8" /><style>${CSS}
@page { size: ${support === 'A5' ? 'A5 landscape' : 'A4 portrait'}; margin: 0; }</style></head><body>${feuilles}</body></html>`;
}

const CSS = `
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; -webkit-print-color-adjust: exact; }
.feuille { position: relative; width: 210mm; overflow: hidden; page-break-after: always; break-after: page; }
.feuille:last-child { page-break-after: auto; break-after: auto; }
.feuille.a4 { height: 296.5mm; }
.feuille.a5 { height: 147.5mm; }
.demi { height: 148.25mm; }
.a5 .demi { height: 147.5mm; }
.decoupe { position: absolute; left: 0; right: 0; top: 148.25mm; border-top: 0.3mm dashed #555; height: 0; }
.decoupe span { position: absolute; left: 5mm; top: -2.6mm; font-size: 11pt; line-height: 1; background: #fff; padding: 0 1mm; color: #333; }
.recu { width: 210mm; height: 100%; padding: 8.5mm 11mm 7mm; overflow: hidden; display: flex; flex-direction: column; gap: 2.2mm;
  color: #111; font-family: 'Roboto', 'Segoe UI', Arial, Helvetica, sans-serif; font-size: 9pt; line-height: 1.3; }
.mono { font-family: 'Roboto Mono', Consolas, 'Courier New', monospace; }
.entete { display: flex; justify-content: space-between; align-items: stretch; gap: 6mm; padding-bottom: 2.2mm; border-bottom: 0.5mm solid #111; }
.marque { display: flex; align-items: center; gap: 3.5mm; min-width: 0; }
.logo { max-height: 17mm; max-width: 30mm; object-fit: contain; }
.nom { font-size: 16pt; font-weight: 800; letter-spacing: 0.02em; text-transform: uppercase; line-height: 1.1; }
.slogan { font-size: 8.5pt; font-style: italic; color: #333; white-space: pre-line; margin-top: 0.5mm; }
.coord { font-size: 8.5pt; color: #333; margin-top: 1mm; }
.cartouche { flex: none; min-width: 58mm; text-align: center; border: 0.4mm solid #111; border-radius: 2mm; padding: 1.8mm 3mm; display: flex; flex-direction: column; justify-content: center; gap: 0.4mm; }
.cartouche .titre { font-size: 10.5pt; font-weight: 800; letter-spacing: 0.06em; }
.cartouche .numero { font-family: 'Roboto Mono', Consolas, 'Courier New', monospace; font-size: 13pt; font-weight: 700; }
.cartouche .ref { font-size: 8pt; color: #333; }
.cartouche .duplicata { font-size: 8.5pt; font-weight: 800; border-top: 0.2mm solid #111; margin-top: 0.6mm; padding-top: 0.6mm; }
.infos { display: flex; border: 0.25mm solid #999; border-radius: 1.5mm; }
.info { flex: 1; display: flex; flex-direction: column; padding: 1.3mm 2.5mm; border-left: 0.25mm solid #999; min-width: 0; position: relative; }
.info:first-child { flex: 1.4; border-left: none; }
.etiquette { font-size: 7pt; text-transform: uppercase; letter-spacing: 0.07em; color: #555; }
.valeur { font-size: 9.5pt; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sous { font-size: 8pt; color: #444; }
.info.fort .valeur { font-size: 11pt; font-weight: 800; }
.express { position: absolute; right: 2mm; top: 50%; transform: translateY(-50%) rotate(-6deg); border: 0.45mm solid #111; padding: 0.3mm 1.6mm; font-weight: 800; font-size: 9pt; letter-spacing: 0.08em; }
.articles { width: 100%; border-collapse: collapse; }
.articles th { font-size: 7pt; text-transform: uppercase; letter-spacing: 0.07em; color: #444; font-weight: 700; text-align: left; padding: 0 1.5mm 1mm; border-bottom: 0.35mm solid #111; }
.articles td { padding: 0.75mm 1.5mm; border-bottom: 0.2mm dotted #999; vertical-align: top; font-size: 9pt; }
.articles .d { text-align: right; white-space: nowrap; }
.articles .qte { width: 11mm; text-align: center; font-weight: 700; }
.articles .pu { width: 24mm; }
.articles .mt { width: 27mm; font-weight: 600; }
.articles .code { width: 36mm; }
.prestation { color: #444; }
.paiement { display: flex; gap: 6mm; align-items: center; padding: 2mm 0; }
.montant-paye { display: flex; flex-direction: column; border: 0.45mm solid #111; border-radius: 2mm; padding: 2.5mm 6mm; min-width: 70mm; }
.montant-paye .somme { font-size: 20pt; font-weight: 800; }
.details { display: grid; grid-template-columns: auto 1fr; gap: 1mm 4mm; margin: 0; font-size: 9pt; }
.details dt { color: #555; }
.details dd { margin: 0; font-weight: 600; }
.suite { margin-top: auto; text-align: right; font-weight: 700; font-style: italic; padding: 2mm 0; border-top: 0.35mm solid #111; }
.bas { margin-top: auto; display: flex; justify-content: space-between; align-items: flex-end; gap: 6mm; }
.bloc-qr { display: flex; align-items: center; gap: 3mm; min-width: 0; }
.qr { width: 21mm; height: 21mm; flex: none; }
.qr svg { width: 100%; height: 100%; display: block; }
.texte-qr { display: flex; flex-direction: column; gap: 0.6mm; font-size: 8.5pt; max-width: 70mm; }
.texte-qr strong { font-size: 9.5pt; }
.moyens { color: #444; }
.signature { flex: 1; max-width: 85mm; height: 21mm; border: 0.3mm solid #777; border-radius: 1.5mm; padding: 1.2mm 2.5mm; display: flex; flex-direction: column; justify-content: space-between; }
.credit { margin: 0; font-size: 8pt; }
.totaux { width: 76mm; border-collapse: collapse; flex: none; }
.totaux td { padding: 0.7mm 2mm; font-size: 9.5pt; }
.totaux .d { text-align: right; white-space: nowrap; }
.totaux .total td { font-weight: 800; font-size: 11pt; border-top: 0.35mm solid #111; padding-top: 1.2mm; }
.totaux .reste td { font-weight: 800; font-size: 12pt; border: 0.45mm solid #111; padding: 1.3mm 2mm; }
.totaux .reste td:first-child { border-right: none; }
.totaux .reste td:last-child { border-left: none; }
.conditions { margin: 0; font-size: 6.8pt; line-height: 1.25; color: #333; white-space: pre-line; border-top: 0.2mm solid #bbb; padding-top: 1.2mm; max-height: 12mm; overflow: hidden; }
.conditions.longues { font-size: 6pt; max-height: 15mm; }
.pied { display: flex; justify-content: space-between; gap: 4mm; font-size: 7.5pt; color: #444; border-top: 0.2mm solid #bbb; padding-top: 1.2mm; }
.pied .merci { font-weight: 700; color: #111; text-align: right; white-space: pre-line; }
`;
