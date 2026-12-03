/**
 * Données d'exemple, chargées au premier lancement.
 * Tout est modifiable ensuite dans l'écran Réglages.
 */
import { addDays, mondayOf, today, weekDays } from "./dates";
import type {
  Chambre,
  ChambreDuJour,
  Donnees,
  Employee,
  EnvoiHoraire,
  ISODate,
  JourSemaine,
  Shift,
  Tache,
  TypeMenage,
} from "./types";

export const DATA_VERSION = 1;

/** Anciennes couleurs des filles → nouvelles (douces, assorties au thème terracotta). */
export const NOUVELLES_COULEURS: Record<string, string> = {"#0f766e": "#C2474F", "#4f46e5": "#8B5CC4", "#be185d": "#D9772F", "#b45309": "#4F6D8A", "#0369a1": "#2E8A8A"};

/** L'équipe (décembre 2026). Les ids e1, e3, e5 sont gardés pour ne pas perdre l'historique. */
export function equipeHotel(): Employee[] {
  return [
    { id: "e3", prenom: "Ingrid", couleur: "#D9772F", actif: true, statut: "fixe" },
    { id: "e6", prenom: "Céline", couleur: "#8B5CC4", actif: true, statut: "fixe" },
    { id: "e1", prenom: "Nadja", couleur: "#C2474F", actif: true, statut: "fixe" },
    { id: "e7", prenom: "Mallo", couleur: "#4F6D8A", actif: true, statut: "fixe" },
    { id: "e8", prenom: "Geovanna", couleur: "#5B8A5E", actif: true, statut: "fixe" },
    { id: "e9", prenom: "Manon", couleur: "#C85A7C", actif: true, statut: "etudiante" },
    { id: "e10", prenom: "Eryne", couleur: "#B0803A", actif: true, statut: "etudiante" },
    { id: "e5", prenom: "Celia", couleur: "#2E8A8A", actif: true, statut: "etudiante" },
    { id: "e11", prenom: "Charline", couleur: "#6B7FD7", actif: true, statut: "etudiante" },
  ];
}

const employees = equipeHotel();

/** Secteurs (feuilles de la gouvernante) : une fille par secteur. 002 = secteur A ou B. */
const SECTEURS_CHAMBRES: Record<string, string[]> = {
  A: ["101", "102", "103", "104", "105", "106", "107", "108", "109"],
  B: ["110", "117", "201", "202", "203", "204", "205", "210"],
  C: ["301", "302", "303", "304", "305", "306", "307", "308"],
  D: ["001", "310", "404", "405", "406", "407", "408", "410"],
};

export function chambresHotel(): Chambre[] {
  const liste: Chambre[] = [];
  for (const [secteur, nums] of Object.entries(SECTEURS_CHAMBRES)) {
    for (const n of nums) liste.push({ id: `c${n}`, numero: n, etage: Number(n[0]), secteurs: [secteur], active: true });
  }
  liste.push({ id: "c002", numero: "002", etage: 0, secteurs: ["A", "B"], active: true });
  return liste.sort((x, y) => x.numero.localeCompare(y.numero));
}

const chambres = chambresHotel();

const T = [0, 1, 2, 3, 4, 5, 6] as JourSemaine[];
const LUN = 0, MAR = 1, MER = 2, JEU = 3, VEN = 4, SAM = 5, DIM = 6;

/**
 * Tâches des feuilles de la gouvernante.
 * Journée type : 1 h de nettoyage commun le matin, pause 15-20 min, chambres jusqu'à midi,
 * pause 30 min, chambres jusqu'à 15 h, puis 1 h à 1 h 30 de nettoyage (tout le monde + tournante).
 */
export function tachesHotel(): Tache[] {
  const m = (id: string, nom: string, heure: string, groupe: string, jours: JourSemaine[]): Tache => ({
    id, nom, dureeMin: 60, jours, penible: true, active: true, genre: "matin", heure, groupe,
  });
  const tous = (id: string, nom: string, jour: JourSemaine): Tache => ({
    id, nom, dureeMin: 30, jours: [jour], penible: false, active: true, genre: "tous",
  });
  const tour = (id: string, nom: string, dureeMin: number, jours: JourSemaine[], personnes = 1, groupe?: string): Tache => ({
    id, nom, dureeMin, jours, penible: true, active: true, genre: "une", personnes, groupe,
  });
  const sect = (id: string, nom: string, secteur: string, jours: JourSemaine[]): Tache => ({
    id, nom, dureeMin: 30, jours, penible: false, active: true, genre: "secteur", secteur,
  });
  const calme = (id: string, nom: string): Tache => ({
    id, nom, dureeMin: 30, jours: T, penible: false, active: true, genre: "calme",
  });
  return [
    // Matin (une par fille)
    m("m-tapis", "Couloir, entrée wellness, tapis", "08:00", "tapis", [LUN, MAR, VEN, SAM, DIM]),
    m("m-tapis-rec", "Couloir, réception, entrée wellness, tapis", "08:00", "tapis", [MER]),
    m("m-tapis-bur", "Couloir, bureau, entrée wellness, tapis", "08:00", "tapis", [JEU]),
    m("m-cendrier", "Couloir, cendrier, poubelle", "08:00", "cendrier", [LUN, MAR, VEN, SAM, DIM]),
    m("m-cendrier-rec", "Couloir, réception, cendrier, poubelle", "08:00", "cendrier", [MER]),
    m("m-cendrier-bur", "Couloir, bureau, cendrier, poubelle", "08:00", "cendrier", [JEU]),
    m("m-sanitaires", "Sanitaires -1, 0 et wellness", "08:30", "sanitaires", T),
    m("m-musee-eau", "Musée à l'eau + poussière bar", "08:30", "musee", [LUN, MER, VEN]),
    m("m-musee-leffe", "Musée poussière + bar (Leffe, eau)", "08:30", "musee", [MAR, SAM]),
    m("m-musee", "Musée poussière + bar", "08:30", "musee", [JEU, DIM]),
    // Tout le monde (dans ses chambres)
    tous("tous-lun", "Détartrage WC + bouilloire", LUN),
    tous("tous-mar", "Toile, ventilation", MAR),
    tous("tous-mer", "Plinthes + dessus armoire", MER),
    tous("tous-jeu", "Carrelage, joints salle de bain", JEU),
    tous("tous-ven", "Frigo, armoire", VEN),
    tous("tous-sam", "Arrière TV + plateau café + poubelle", SAM),
    tous("tous-dim", "Appuis de fenêtre", DIM),
    // Tournante
    tour("tour-linge", "Linge", 60, [LUN, JEU]),
    tour("tour-sport", "Salle de sport", 60, [MAR], 2),
    tour("tour-sem-petites", "Salle séminaire (2 petites) + couloir -1, escalier", 60, [MER]),
    tour("tour-sem-grande", "Salle séminaire (grande salle)", 60, [VEN]),
    tour("tour-couvent", "Escaliers couvent + wellness", 60, [SAM]),
    // Par secteur (dimanche)
    sect("kot-1", "Kot(s) du 1er étage", "A", [DIM]),
    sect("kot-2", "Kot(s) du 2e étage", "B", [DIM]),
    sect("kot-3", "Kot(s) du 3e étage", "C", [DIM]),
    sect("kot-4", "Kot(s) du 4e étage", "D", [DIM]),
    sect("esc-perso", "Escalier du personnel", "A", [DIM]),
    sect("esc-client", "Escalier client", "B", [DIM]),
    // Si le temps le permet
    calme("calme-12", "Poussières + araignées 1er / 2e"),
    calme("calme-34", "Couloirs 3e / 4e : plinthes, araignées, aspirer"),
  ];
}

const taches = tachesHotel();

/** Version de la liste chambres / tâches (voir normaliser dans store.tsx). */
export const MODELE = 4;

const lingeComplet = { taies: 2, draps: 2, housses: 1, grandes: 2, petites: 2, tapis: 1 };

/** Modèles d'horaires : [début, fin] ou null = congé, du lundi au dimanche. */
const J: [string, string] = ["08:00", "16:30"];
const C: [string, string] = ["08:00", "12:00"];
const modeles: Record<string, ([string, string] | null)[]> = {
  e3: [J, J, null, J, J, null, J],
  e6: [J, null, J, J, null, J, J],
  e1: [null, J, J, null, J, J, null],
  e7: [J, J, J, null, null, J, J],
  e8: [null, null, J, J, J, null, null],
  e9: [null, null, null, null, null, C, C],
  e10: [C, null, null, C, null, null, null],
  e5: [null, C, null, null, C, null, null],
  e11: [null, null, C, null, null, null, null],
};

export function shiftsPourSemaine(lundi: ISODate): Shift[] {
  const jours = weekDays(lundi);
  return employees.flatMap((e) =>
    jours.map((date, i) => {
      const m = modeles[e.id][i];
      return { employeeId: e.id, date, debut: m?.[0] ?? null, fin: m?.[1] ?? null, conge: !m };
    })
  );
}

/** Générateur pseudo-aléatoire stable (même date = mêmes chambres). */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

export function chambresPourDate(date: ISODate): ChambreDuJour[] {
  const rnd = seeded(Number(date.replaceAll("-", "")));
  const result: ChambreDuJour[] = [];
  for (const c of chambres) {
    const r = rnd();
    let type: TypeMenage | null = null;
    if (r < 0.28) type = "depart";
    else if (r < 0.4) type = "arrivee";
    else if (r < 0.75) type = "raff";
    if (type) result.push({ chambreId: c.id, type });
  }
  return result;
}

/** Groupe de l'équipe (toujours présent) + quelques messages d'exemple. */
export function conversationsExemple(): Pick<Donnees, "conversations" | "messages"> {
  const il = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
  return {
    conversations: [
      { id: "groupe", type: "groupe", nom: "Équipe", membres: [], creePar: "gouvernante", creeeLe: il(60 * 24 * 7) },
      { id: "p-e1-e3", type: "prive", membres: ["e1", "e3"], creePar: "e1", creeeLe: il(60 * 5) },
    ],
    messages: [
      { id: "m1", conversationId: "groupe", auteur: "gouvernante", texte: "Bonjour à toutes ! La répartition de demain est envoyée, pensez à la regarder.", envoyeLe: il(60 * 3) },
      { id: "m2", conversationId: "groupe", auteur: "e3", texte: "Merci ! Il manque des taies au 1er étage.", envoyeLe: il(60 * 2 + 40) },
      { id: "m3", conversationId: "groupe", auteur: "gouvernante", texte: "Je m'en occupe.", envoyeLe: il(60 * 2 + 30) },
      { id: "m4", conversationId: "p-e1-e3", auteur: "e3", texte: "Tu peux prendre la 105 à ma place ? Je finis à 14h.", envoyeLe: il(60 * 4) },
      { id: "m5", conversationId: "p-e1-e3", auteur: "e1", texte: "Oui pas de souci.", envoyeLe: il(60 * 3 + 50) },
    ],
  };
}

export function creerDonneesExemple(): Donnees {
  const lundi = mondayOf(today());
  const lundiSuivant = addDays(lundi, 7);
  const jours = [...weekDays(lundi), ...weekDays(lundiSuivant)];

  const envois: EnvoiHoraire[] = ["e1", "e3", "e6"].map((id) => ({
    employeeId: id,
    lundi,
    valideLe: new Date().toISOString(),
  }));

  return {
    version: DATA_VERSION,
    employees,
    chambres,
    menages: [
      { type: "depart", libelle: "Départ", dureeMin: 35, linge: { ...lingeComplet } },
      { type: "arrivee", libelle: "Arrivée", dureeMin: 20, linge: { ...lingeComplet } },
      { type: "raff", libelle: "Raff", dureeMin: 15, linge: { grandes: 2, petites: 2, tapis: 1 } },
    ],
    articlesLinge: [
      { id: "taies", nom: "Taies" },
      { id: "draps", nom: "Draps" },
      { id: "housses", nom: "Housses" },
      { id: "grandes", nom: "Grandes serviettes" },
      { id: "petites", nom: "Petites serviettes" },
      { id: "tapis", nom: "Tapis" },
    ],
    taches,
    reglages: { pauseMin: 30, pauseMatinMin: 20, nomGouvernante: "Cécile" },
    shifts: [...shiftsPourSemaine(lundi), ...shiftsPourSemaine(lundiSuivant)],
    envois,
    chambresDuJour: Object.fromEntries(jours.map((d) => [d, chambresPourDate(d)])),
    repartitions: {},
    ...conversationsExemple(),
    profils: {},
    modele: MODELE,
  };
}
