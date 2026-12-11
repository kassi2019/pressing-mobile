/**
 * =============================================================================
 * CHARTE GRAPHIQUE DE L'APPLICATION MOBILE
 * =============================================================================
 * Mêmes couleurs de marque que l'application web (bleu PRESSING SMART CI),
 * fonds clairs, coins arrondis et ombres légères pour un rendu doux.
 * Les boutons font au moins 52 px de haut : utilisables avec le pouce,
 * même avec des mains mouillées à l'atelier.
 * =============================================================================
 */
import { Platform, type ViewStyle } from 'react-native';

export const couleurs = {
  primaire: '#0B5C8A',
  primaireFonce: '#084669',
  primaireClair: '#E6F1F8',
  accent: '#14A39A',
  accentClair: '#DDF5F2',

  fond: '#F3F6F9',
  surface: '#FFFFFF',
  bordure: '#E2E8F0',
  texte: '#1F2937',
  texteDoux: '#64748B',
  texteTresDoux: '#94A3B8',

  succes: '#15803D',
  succesClair: '#DCFCE7',
  danger: '#B91C1C',
  dangerClair: '#FEE2E2',
  alerte: '#B45309',
  alerteClair: '#FEF3C7',
};

export const rayons = { petit: 10, moyen: 16, grand: 24, rond: 999 };

export const espaces = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 };

export const textes = {
  titre: { fontSize: 26, fontWeight: '700' as const, color: couleurs.texte, letterSpacing: -0.3 },
  sousTitre: { fontSize: 18, fontWeight: '700' as const, color: couleurs.texte },
  corps: { fontSize: 16, color: couleurs.texte },
  doux: { fontSize: 14, color: couleurs.texteDoux },
  petit: { fontSize: 12, color: couleurs.texteDoux },
  mono: { fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }) },
};

/** Ombre douce, identique sur Android (elevation) et iOS / web (shadow*). */
export const ombre: ViewStyle = Platform.select({
  android: { elevation: 2 },
  default: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.07,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
}) as ViewStyle;

/**
 * Teinte de chaque statut (vêtement ou commande) : fond clair + texte foncé.
 * Les étapes de l'atelier ont chacune leur couleur pour se repérer d'un coup d'œil.
 */
const TEINTES: Record<string, { fond: string; texte: string }> = {
  RECEIVED: { fond: '#E0E7FF', texte: '#3730A3' },
  SORTING: { fond: '#F3E8FF', texte: '#6B21A8' },
  QUEUED: { fond: '#F1F5F9', texte: '#475569' },
  CLEANING: { fond: '#E0F2FE', texte: '#075985' },
  DRYING: { fond: '#CFFAFE', texte: '#155E75' },
  IRONING: { fond: '#FFEDD5', texte: '#9A3412' },
  QUALITY_CHECK: { fond: '#FEF9C3', texte: '#854D0E' },
  PACKAGING: { fond: '#FCE7F3', texte: '#9D174D' },
  READY: { fond: couleurs.succesClair, texte: couleurs.succes },
  DELIVERED: { fond: '#D1FAE5', texte: '#065F46' },
  ON_HOLD: { fond: couleurs.dangerClair, texte: couleurs.danger },
  CANCELLED: { fond: '#F1F5F9', texte: '#64748B' },
  IN_PROGRESS: { fond: couleurs.primaireClair, texte: couleurs.primaire },
  PARTIALLY_DELIVERED: { fond: couleurs.alerteClair, texte: couleurs.alerte },
};

export function teinteStatut(code: string) {
  return TEINTES[code] ?? { fond: couleurs.primaireClair, texte: couleurs.primaire };
}
