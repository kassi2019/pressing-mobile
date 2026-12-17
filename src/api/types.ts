/**
 * Types des données renvoyées par l'API (seulement les champs utilisés par
 * l'application mobile). Les montants DECIMAL arrivent sous forme de texte.
 */
export type Montant = number | string;

export interface Utilisateur {
  id: number;
  matricule: string;
  nom: string;
  prenoms: string | null;
  email: string | null;
  telephone: string | null;
  doitChangerMdp: boolean;
  pressing: { id: number; code: string; nom: string; statut: string; logoUrl: string | null; modeCircuit?: 'SIMPLE' | 'COMPLET'; typeImprimante?: 'THERMIQUE' | 'A4' } | null;
  roles: { code: string; libelle: string }[];
  permissions: string[];
  /** Menus affectés par le gérant (écran Utilisateurs du web) ; null = selon les rôles */
  menus?: string[] | null;
  /** Fonctionnalités du forfait (PROMOTIONS_FIDELITE…) ; null = pas de restriction */
  fonctionnalites?: string[] | null;
  /** Photo de profil présente ; photoVersion change à chaque nouvelle photo */
  aPhoto?: boolean;
  photoVersion?: number | null;
  agences: { id: number; code: string; nom: string }[];
  agenceIds: number[];
}

export interface Session {
  jetonAcces: string;
  jetonRenouvellement: string;
  utilisateur: Utilisateur;
}

export interface Personne {
  matricule: string;
  nom: string;
  prenoms: string | null;
}

export interface TableauDeBord {
  cartes: {
    commandesDuJour: number;
    vetementsEnProduction: number;
    commandesPretes: number;
    commandesEnRetard: number;
    /** Commandes non encore retirées (circuit simple) */
    commandesEnAttente?: number;
    totalEncaisse: number;
  };
  encaissementsParMoyen: Record<string, number>;
  ventes7Jours: { date: string; montant: number; nombre: number }[];
  commandesUrgentes: {
    id: number;
    numero: string;
    priorite: string;
    statut: string;
    retraitPrevuLe: string | null;
    solde: Montant;
    client: { nomComplet: string };
    agence: { nom: string };
  }[];
  vetementsBloques: {
    id: number;
    code: string;
    libelle: string;
    motifBlocage: string | null;
    modifieLe: string;
    commande: { id: number; numero: string };
  }[];
}

export interface VetementAtelier {
  id: number;
  code: string;
  libelle: string;
  statut: string;
  statutDepuis: string;
  motifBlocage: string | null;
  emplacement: string | null;
  couleur: string | null;
  prestation: { nom: string } | null;
  commande: { id: number; numero: string; priorite: string; retraitPrevuLe: string | null; agence: { nom: string } };
  etapeSuivante: string | null;
  statutAvantBlocage: string | null;
}

export interface Atelier {
  colonnes: { statut: string; total: number; vetements: VetementAtelier[] }[];
}

export interface EvenementProduction {
  id: number;
  ancienStatut: string | null;
  nouveauStatut: string;
  source: string;
  commentaire: string | null;
  survenuLe: string;
  utilisateur: Personne | null;
  agence?: { nom: string } | null;
  vetement?: { code: string };
}

export interface Photo {
  id: number;
  type: string;
  legende: string | null;
  creeLe: string;
}

export interface FicheVetement {
  id: number;
  code: string;
  libelle: string;
  statut: string;
  statutDepuis: string;
  motifBlocage: string | null;
  emplacement: string | null;
  couleur: string | null;
  marque: string | null;
  taille: string | null;
  observations: string | null;
  defauts: string | null;
  prixUnitaire: Montant;
  typeVetement: { nom: string } | null;
  prestation: { nom: string } | null;
  commande: {
    id: number;
    numero: string;
    statut: string;
    priorite: string;
    deposeLe: string;
    retraitPrevuLe: string | null;
    observations: string | null;
    agence: { id: number; nom: string };
    client: { nomComplet: string };
    _count: { vetements: number };
  };
  evenements: EvenementProduction[];
  photos: Photo[];
  reclamations: { id: number; type: string; statut: string; creeLe: string }[];
  jeton: string | null;
  etapes: string[];
  etapeSuivante: string | null;
  statutAvantBlocage: string | null;
  modifiable: boolean;
}

export interface DetailCommande {
  id: number;
  numero: string;
  statut: string;
  priorite: string;
  deposeLe: string;
  retraitPrevuLe: string | null;
  observations: string | null;
  montantTotal: Montant;
  montantPaye: Montant;
  solde: Montant;
  sousTotal?: Montant;
  montantSupplements?: Montant;
  montantRemise?: Montant;
  /** Promotion appliquée (une au plus) et points de fidélité utilisés / gagnés */
  promotion?: { id: number; nom: string; code: string | null } | null;
  montantPromotion?: Montant;
  pointsUtilises?: number;
  montantPoints?: Montant;
  pointsGagnes?: number;
  /** Client prévenu sur WhatsApp (écran Retraits du jour) */
  clientPrevenuLe?: string | null;
  clientPrevenuPar?: Personne | null;
  agence: { id: number; nom: string; telephone?: string | null };
  /** Réglages du pressing utiles à l'écran (retrait partiel autorisé ou non) */
  pressing?: { nom?: string; telephone?: string | null; retraitPartielAutorise: boolean };
  client: { id: number; nomComplet: string; telephone: string; telephoneMasque: string; soldePoints?: number };
  vetements: {
    id: number;
    code: string;
    libelle: string;
    statut: string;
    couleur: string | null;
    prixUnitaire: Montant;
    prestation: { nom: string } | null;
  }[];
  paiements: {
    id: number;
    type: string;
    moyen: string;
    montant: Montant;
    statut: string;
    payeLe: string;
    recuPar: Personne | null;
  }[];
  evenements: EvenementProduction[];
  reclamations: { id: number; type: string; statut: string; creeLe: string; vetement: { code: string } | null }[];
  retraits: { id: number; remisLe: string; retireePar: string | null; vetements: { id: number }[] }[];
  /** Nombre d'impressions réussies par document (TICKET_DEPOT…) : la suivante sera un duplicata */
  impressions: Record<string, number>;
}

export interface ResolutionQr {
  type: 'COMMANDE' | 'VETEMENT' | string;
  commandeId: number;
  numero: string;
  vetementId: number | null;
  codeVetement: string | null;
}

export interface ElementCommande {
  id: number;
  numero: string;
  deposeLe: string;
  retraitPrevuLe: string | null;
  priorite: string;
  statut: string;
  montantTotal: Montant;
  montantPaye: Montant;
  solde: Montant;
  client: { id: number; nomComplet: string; telephone: string };
  agence: { id: number; nom: string };
  _count: { vetements: number };
  vetementsPrets: number;
}

export interface PageCommandes {
  elements: ElementCommande[];
  total: number;
  page: number;
  taille: number;
}

// ------------------------------------------------------------ Réception (E03)
export interface Catalogue {
  /** Délais de traitement : date de retrait proposée */
  delais: { normalHeures: number; expressHeures: number };
  devise: string;
  types: { id: number; nom: string }[];
  prestations: { id: number; nom: string; dureeDefautHeures: number | null }[];
  /** Tarifs en vigueur : prix d'une prestation pour un type (et une variante) */
  tarifs: { id: number; typeVetementId: number; prestationId: number; variante: string | null; prix: Montant }[];
  /** type MONTANT (valeur en F) ou POURCENTAGE (du sous-total) */
  supplements: { id: number; nom: string; type: string; valeur: Montant }[];
}

export interface ClientListe {
  id: number;
  nomComplet: string;
  telephone: string;
  nbCommandes?: number;
  soldeDu?: number;
  soldePoints?: number;
  accepteOffresWhatsapp?: boolean;
}

// ------------------------------------------------------------ Promotions et fidélité
/** POST /promotions/applicables : la plus avantageuse en premier */
export interface PromotionApplicable {
  id: number;
  nom: string;
  description: string | null;
  type: 'POURCENTAGE' | 'MONTANT' | string;
  valeur: number;
  code: string | null;
  montant: number;
}

/** GET /fidelite : barème du pressing ; disponible = activé et inclus dans le forfait */
export interface ReglesFidelite {
  fideliteActive: boolean;
  fideliteMontantParPoint: Montant;
  fideliteValeurPoint: Montant;
  fideliteSeuilPoints: number;
  disponible: boolean;
}

// ------------------------------------------------------------ Retraits du jour (WhatsApp)
export interface CommandeARetirer {
  id: number;
  numero: string;
  deposeLe: string;
  retraitPrevuLe: string | null;
  statut: string;
  montantTotal: Montant;
  solde: Montant;
  clientPrevenuLe: string | null;
  clientPrevenuPar: Personne | null;
  client: { id: number; nomComplet: string; telephone: string | null; soldePoints: number };
  agence: { id: number; nom: string; telephone: string | null };
  _count: { vetements: number };
  vetementsPrets: number;
  enRetard: boolean;
}

export interface RetraitsDuJour {
  pressing: { nom: string; telephone: string | null; modeCircuit: string };
  jour: string;
  commandes: CommandeARetirer[];
}
