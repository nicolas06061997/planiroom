/**
 * Modèle de données de l'appli.
 * Tout ce qui est "paramétrable" (filles, chambres, tâches, durées, linge)
 * vit dans les données, jamais en dur dans les écrans.
 */

/** Date au format AAAA-MM-JJ (ex. "2026-11-16"). */
export type ISODate = string;
/** Heure au format HH:MM (ex. "08:00"). */
export type Heure = string;

/** "admin" = Nicolas : suivi de l'appli (erreurs, vérifications), mêmes droits que la gouvernante. */
export type Role = "gouvernante" | "employee" | "admin";

export interface Employee {
  id: string;
  prenom: string;
  /** Couleur d'identification (pastille, avatar). */
  couleur: string;
  actif: boolean;
  /** Fixe ou étudiante / flexi. Une étudiante est toujours avec une fixe dans son bâtiment. */
  statut?: "fixe" | "etudiante";
}

export type TypeMenage = "depart" | "arrivee" | "raff";

export interface Chambre {
  id: string;
  numero: string;
  /** Étage, utilisé pour regrouper les chambres d'une même fille. */
  etage: number;
  /** Secteur(s) de la chambre (ex. ["A"]). Plusieurs = partagée (ex. 002 → A ou B). */
  secteurs?: string[];
  active: boolean;
}

/** Les secteurs de chambres : une fille par secteur. */
export const SECTEURS = ["A", "B", "C", "D"] as const;

/** Bâtiments : deux secteurs chacun. Une étudiante doit y être avec une fixe. */
export const BATIMENTS = [
  { id: "couvent", nom: "Couvent", secteurs: ["A", "B"] },
  { id: "wellness", nom: "Wellness", secteurs: ["C", "D"] },
] as const;

export const batimentDe = (secteur: string | undefined) =>
  BATIMENTS.find((b) => (b.secteurs as readonly string[]).includes(secteur ?? ""));

/** Linge utilisé pour un ménage. Les clés sont libres et modifiables. */
export type Linge = Record<string, number>;

export interface ArticleLinge {
  id: string;
  nom: string;
}

export interface ReglageMenage {
  type: TypeMenage;
  libelle: string;
  /** Durée estimée en minutes. */
  dureeMin: number;
  linge: Linge;
}

/** 0 = lundi … 6 = dimanche */
export type JourSemaine = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/**
 * Façon de donner une tâche :
 *  - "matin" : tâche du matin, une seule par fille, avant les chambres (heure de début) ;
 *  - "une" : une fille (ou plusieurs, voir `personnes`), à tour de rôle si pénible (« tournante ») ;
 *  - "tous" : chaque fille la fait dans ses chambres (« tout le monde ») ;
 *  - "secteur" : la fille du secteur choisi ;
 *  - "calme" : seulement s'il reste du temps.
 */
export type GenreTache = "matin" | "une" | "tous" | "secteur" | "calme";

export interface Tache {
  id: string;
  nom: string;
  dureeMin: number;
  /** Jours où la tâche doit être faite. */
  jours: JourSemaine[];
  /** Tâche pénible : on la fait tourner entre les filles. */
  penible: boolean;
  active: boolean;
  /** Absent = "une". */
  genre?: GenreTache;
  /** Heure de début (tâches du matin). */
  heure?: Heure;
  /** Nombre de filles ensemble (ex. salle de sport : 2). */
  personnes?: number;
  /** Pour genre "secteur". */
  secteur?: string;
  /** Les variantes d'une même tâche partagent ce nom pour la rotation (ex. "musee"). */
  groupe?: string;
}

export interface Reglages {
  /** Pause de midi (minutes), déduite des journées de 6 h ou plus. */
  pauseMin: number;
  /** Pause du matin (minutes), après le nettoyage commun, déduite des journées de 4 h ou plus. */
  pauseMatinMin?: number;
  /** Répartition faite et envoyée automatiquement (par défaut : oui). */
  repartitionAuto?: boolean;
  /** Chacune dans sa chambre : une seule personne par tâche, personne ne travaille ensemble (par défaut : oui). */
  chacunSepare?: boolean;
  /** Prénom de la gouvernante (affiché dans les messages et à la connexion). */
  nomGouvernante?: string;
}

/** Un jour d'horaire d'une fille (lu depuis Shifter ou saisi). */
export interface Shift {
  employeeId: string;
  date: ISODate;
  debut: Heure | null;
  fin: Heure | null;
  conge: boolean;
}

/** Une fille a validé son horaire pour la semaine qui commence ce lundi. */
export interface EnvoiHoraire {
  employeeId: string;
  lundi: ISODate;
  valideLe: string;
}

/** Une chambre à faire un jour donné. */
export interface ChambreDuJour {
  chambreId: string;
  type: TypeMenage;
}

export interface ItemChambre {
  chambreId: string;
  type: TypeMenage;
  fait: boolean;
  note?: string;
}

export interface ItemTache {
  tacheId: string;
  fait: boolean;
  note?: string;
}

export interface CarteFille {
  employeeId: string;
  /** Secteur de chambres donné à la fille ce jour-là. */
  secteur?: string;
  chambres: ItemChambre[];
  taches: ItemTache[];
  note?: string;
}

export type StatutRepartition = "brouillon" | "envoyee";

export interface Repartition {
  date: ISODate;
  statut: StatutRepartition;
  cartes: CarteFille[];
  creeeLe: string;
  envoyeeLe?: string;
  /**
   * Faite automatiquement : « empreinte » des infos utilisées (horaires, chambres, tâches…).
   * Si elles changent, l'appli refait la répartition (tant que rien n'est coché ni modifié à la main).
   */
  auto?: string;
}

/** Une personne dans le chat : l'id d'une fille, ou "gouvernante". */
export type Participant = string;
export const GOUVERNANTE: Participant = "gouvernante";
export const NICOLAS: Participant = "nicolas";

export interface Conversation {
  id: string;
  /** "groupe" = toute l'équipe ; "prive" = seulement les membres choisis. */
  type: "groupe" | "prive";
  nom?: string;
  membres: Participant[];
  creePar: Participant;
  creeeLe: string;
}

export interface Message {
  id: string;
  conversationId: string;
  auteur: Participant;
  /** Peut être vide si le message est une photo. */
  texte: string;
  envoyeLe: string;
  /** Photo jointe (le contenu est rangé à part, voir src/lib/photos.ts). */
  photo?: { id: string; l: number; h: number };
}

/**
 * Réglages personnels de chaque personne, enregistrés avec les données partagées :
 * ils reviennent même si le téléphone a été vidé (historique Chrome effacé, nouveau téléphone…).
 */
export interface Profil {
  /** Couleur choisie (bouton palette). */
  couleur?: string;
  /** Photo de fond (id dans le rangement des photos) et flou. */
  fondPhoto?: string;
  fondFlou?: boolean;
  /** Notifications activées par cette personne. */
  notifs?: boolean;
  /** Dernière lecture de chaque conversation (messages non lus). */
  lus?: Record<string, string>;
}

/** Un problème ou une idée signalé à Nicolas depuis l'appli. */
export interface Signalement {
  id: string;
  auteur: Participant;
  texte: string;
  creeLe: string;
  /** Page où était la personne, version de l'appli, téléphone. */
  page?: string;
  version?: string;
  appareil?: string;
  /** Dernières erreurs de ce téléphone au moment du signalement. */
  erreurs?: string[];
  regle?: boolean;
}

export interface Donnees {
  version: number;
  employees: Employee[];
  chambres: Chambre[];
  menages: ReglageMenage[];
  articlesLinge: ArticleLinge[];
  taches: Tache[];
  reglages: Reglages;
  shifts: Shift[];
  envois: EnvoiHoraire[];
  /** Chambres à faire, par date. */
  chambresDuJour: Record<ISODate, ChambreDuJour[]>;
  repartitions: Record<ISODate, Repartition>;
  conversations: Conversation[];
  messages: Message[];
  /** Réglages personnels, par personne (id d'une fille ou "gouvernante"). */
  profils: Record<Participant, Profil>;
  /** Problèmes et idées envoyés à Nicolas. */
  signalements?: Signalement[];
  /** Version de la liste chambres / tâches (2 = feuilles de la gouvernante, décembre 2026). */
  modele?: number;
}

export interface Session {
  role: Role;
  /** Renseigné quand role = "employee". */
  employeeId?: string;
}
