/**
 * =============================================================================
 * ESC/POS : le langage des imprimantes thermiques (tickets 80 mm et 58 mm)
 * =============================================================================
 *     const t = new TicketEscPos({ largeur: 80, accents: 'PC850' });
 *     t.centre().gras().texte('PRESSING').normal().ligne('Total', '12 500 F');
 *     t.qr('https://…/q/…').couper();
 *     envoyer(t.octets());
 *
 * - Largeur : 48 caractères par ligne en 80 mm, 32 en 58 mm (police A).
 * - Accents : les imprimantes n'utilisent pas l'UTF-8. On choisit une table de
 *   caractères (PC850 ou PC858, communes en Europe et en Afrique de l'Ouest) ;
 *   si l'imprimante imprime mal les accents, le mode « SANS » les retire.
 * - QR Code : dessiné par l'imprimante elle-même (commande GS ( k), net et
 *   rapide même en Bluetooth.
 * =============================================================================
 */

export type JeuCaracteres = 'PC850' | 'PC858' | 'SANS';

const ESC = 0x1b;
const GS = 0x1d;

/** Numéro de table pour ESC t n (normes Epson). */
const TABLE: Record<Exclude<JeuCaracteres, 'SANS'>, number> = { PC850: 2, PC858: 19 };

/** Caractères accentués du français (et quelques signes) dans les tables 850 / 858. */
const CP850: Record<string, number> = {
  'Ç': 0x80, 'ü': 0x81, 'é': 0x82, 'â': 0x83, 'ä': 0x84, 'à': 0x85, 'ç': 0x87, 'ê': 0x88, 'ë': 0x89, 'è': 0x8a,
  'ï': 0x8b, 'î': 0x8c, 'Ä': 0x8e, 'É': 0x90, 'ô': 0x93, 'ö': 0x94, 'û': 0x96, 'ù': 0x97, 'ÿ': 0x98, 'Ö': 0x99,
  'Ü': 0x9a, '×': 0x9e, 'á': 0xa0, 'í': 0xa1, 'ó': 0xa2, 'ú': 0xa3, 'ñ': 0xa4, 'Ñ': 0xa5, '«': 0xae, '»': 0xaf,
  'Á': 0xb5, 'Â': 0xb6, 'À': 0xb7, 'Ê': 0xd2, 'Ë': 0xd3, 'È': 0xd4, 'Í': 0xd6, 'Î': 0xd7, 'Ï': 0xd8, 'Ó': 0xe0,
  'Ô': 0xe2, 'Ú': 0xe9, 'Û': 0xea, 'Ù': 0xeb, '°': 0xf8, '·': 0xfa,
};

/** Signes typographiques remplacés avant l'encodage. */
const REMPLACEMENTS: [RegExp, string][] = [
  [/[–—−]/g, '-'], // tirets, signe moins
  [/[‘’ʼ]/g, "'"],
  [/[“”]/g, '"'],
  [/…/g, '...'],
  [/[\u00a0\u202f\u2009]/g, ' '], // espaces insécables (format français des nombres)
  [/œ/g, 'oe'], [/Œ/g, 'OE'], [/æ/g, 'ae'], [/Æ/g, 'AE'],
  [/€/g, 'EUR'],
  [/✓/g, 'OK'],
];

/** Signes sans équivalent ASCII par simple retrait de l'accent. */
const SANS_ACCENT: Record<string, string> = { '«': '"', '»': '"', '×': 'x', '°': 'o', '·': '-' };

/** Texte → octets de l'imprimante. */
export function encoder(texte: string, jeu: JeuCaracteres): number[] {
  let t = texte;
  for (const [motif, par] of REMPLACEMENTS) t = t.replace(motif, par);
  const octets: number[] = [];
  for (const c of t) {
    const code = c.charCodeAt(0);
    if (code < 0x80) {
      octets.push(code);
    } else if (jeu !== 'SANS' && CP850[c] !== undefined) {
      octets.push(CP850[c]);
    } else {
      // Sans table (ou caractère absent) : la lettre sans son accent, sinon « ? »
      const simple = SANS_ACCENT[c] ?? c.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      octets.push(...[...simple].map((s) => (s.charCodeAt(0) < 0x80 ? s.charCodeAt(0) : 0x3f)));
    }
  }
  return octets;
}

/** Longueur affichée (un caractère = une colonne, accents compris). */
const longueur = (t: string) => [...t].length;

/** Coupe un texte en lignes de « largeur » colonnes, sans casser les mots si possible. */
export function couperTexte(texte: string, largeur: number): string[] {
  const lignes: string[] = [];
  for (const paragraphe of texte.split('\n')) {
    let ligne = '';
    for (const mot of paragraphe.split(/\s+/).filter(Boolean)) {
      if (!ligne) ligne = mot;
      else if (longueur(ligne) + 1 + longueur(mot) <= largeur) ligne += ` ${mot}`;
      else { lignes.push(ligne); ligne = mot; }
      while (longueur(ligne) > largeur) {
        lignes.push([...ligne].slice(0, largeur).join(''));
        ligne = [...ligne].slice(largeur).join('');
      }
    }
    lignes.push(ligne);
  }
  return lignes;
}

export class TicketEscPos {
  private tampon: number[] = [];
  /** Colonnes en taille normale */
  readonly colonnes: number;
  private jeu: JeuCaracteres;
  private large = false;

  constructor({ largeur, accents }: { largeur: 58 | 80; accents: JeuCaracteres }) {
    this.colonnes = largeur === 58 ? 32 : 48;
    this.jeu = accents;
    this.brut(ESC, 0x40); // initialisation
    // Imprimantes vendues en mode chinois : sans cela, les accents (octets ≥ 0x80)
    // sont lus deux par deux comme des idéogrammes.
    this.brut(0x1c, 0x2e);
    if (accents !== 'SANS') this.brut(ESC, 0x74, TABLE[accents]);
  }

  brut(...octets: number[]) {
    this.tampon.push(...octets);
    return this;
  }

  /** Colonnes disponibles avec la taille de texte actuelle. */
  private get largeurUtile() {
    return this.large ? Math.floor(this.colonnes / 2) : this.colonnes;
  }

  gauche() { return this.brut(ESC, 0x61, 0); }
  centre() { return this.brut(ESC, 0x61, 1); }
  droite() { return this.brut(ESC, 0x61, 2); }
  gras(actif = true) { return this.brut(ESC, 0x45, actif ? 1 : 0); }

  /** Double largeur et double hauteur (titres, numéro). */
  grand() {
    this.large = true;
    return this.brut(GS, 0x21, 0x11);
  }

  /** Double hauteur seulement : même nombre de colonnes, plus lisible. */
  haut() {
    this.large = false;
    return this.brut(GS, 0x21, 0x01);
  }

  /** Retour à la taille et à la graisse normales. */
  normal() {
    this.large = false;
    return this.brut(GS, 0x21, 0x00, ESC, 0x45, 0);
  }

  /** Texte coupé proprement à la largeur du papier. */
  texte(t: string) {
    for (const l of couperTexte(t, this.largeurUtile)) this.brut(...encoder(l, this.jeu), 0x0a);
    return this;
  }

  /** « Libellé ............ montant » : libellé à gauche, valeur alignée à droite. */
  ligne(gaucheTexte: string, droiteTexte: string) {
    const L = this.largeurUtile;
    const d = longueur(droiteTexte);
    const lignes = couperTexte(gaucheTexte, Math.max(8, L - d - 1));
    lignes.forEach((l, i) => {
      if (i < lignes.length - 1) this.brut(...encoder(l, this.jeu), 0x0a);
      else this.brut(...encoder(l + ' '.repeat(Math.max(1, L - longueur(l) - d)) + droiteTexte, this.jeu), 0x0a);
    });
    return this;
  }

  separateur(caractere = '-') {
    return this.brut(...encoder(caractere.repeat(this.colonnes), this.jeu), 0x0a);
  }

  avancer(lignes = 1) {
    return this.brut(ESC, 0x64, Math.max(0, Math.min(255, lignes)));
  }

  /**
   * QR Code dessiné par l'imprimante (modèle 2, correction M).
   * taille : largeur d'un module en points (1 à 16) ; 6 ≈ 3 cm pour une adresse courte.
   */
  qr(contenu: string, taille = 6) {
    const donnees = encoder(contenu, 'SANS');
    const n = donnees.length + 3;
    return this.brut(
      GS, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00, // modèle 2
      GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, Math.max(1, Math.min(16, taille)), // taille des modules
      GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x31, // correction d'erreur M
      GS, 0x28, 0x6b, n & 0xff, (n >> 8) & 0xff, 0x31, 0x50, 0x30, ...donnees, // mémorisation
      GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30, // impression
      0x0a,
    );
  }

  /** Avance le papier au-delà de la lame puis coupe (coupe partielle : le ticket ne tombe pas). */
  couper() {
    return this.brut(GS, 0x56, 0x42, 0x03);
  }

  octets() {
    return Uint8Array.from(this.tampon);
  }
}
