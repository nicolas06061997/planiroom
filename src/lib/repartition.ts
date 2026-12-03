/**
 * Répartition automatique des chambres et des tâches.
 *
 * Principe (simple à ajuster) :
 *  1. On prend les filles présentes ce jour-là et leur temps disponible
 *     (durée du shift moins la pause).
 *  2. Chaque fille reçoit un secteur de chambres (A, B, C, D) et fait les chambres
 *     de son secteur. Une fille en plus n'a pas de chambres ; un secteur sans fille
 *     est partagé entre les autres, selon leur temps disponible.
 *  3. Tâches « tout le monde » : chaque fille qui fait des chambres. Tâches de secteur :
 *     la fille du secteur. Tâches du matin : une par fille, à tour de rôle.
 *  4. Tournante : à celle qui l'a faite le moins souvent ces 4 dernières semaines,
 *     puis à la moins chargée PAR RAPPORT à son temps disponible.
 *  5. Tâches « si le temps le permet » : seulement s'il reste assez de temps.
 */
import { addDays, dureeShift, jourSemaine } from "./dates";
import type {
  CarteFille,
  Chambre,
  Donnees,
  Employee,
  GenreTache,
  ISODate,
  Shift,
  Tache,
  TypeMenage,
} from "./types";

/** Nombre de jours d'historique pris en compte pour la rotation. */
const JOURS_HISTORIQUE = 28;
/** Une pause n'est déduite que pour les shifts d'au moins 6 h. */
const SEUIL_PAUSE_MIN = 6 * 60;

export interface FillePresente {
  employee: Employee;
  shift: Shift;
  /** Temps de travail disponible, en minutes. */
  capacite: number;
}

export function shiftDe(d: Donnees, employeeId: string, date: ISODate): Shift | undefined {
  return d.shifts.find((s) => s.employeeId === employeeId && s.date === date);
}

export function capacite(d: Donnees, shift: Shift): number {
  const brut = dureeShift(shift.debut, shift.fin);
  const pause = brut >= SEUIL_PAUSE_MIN ? d.reglages.pauseMin : 0;
  return Math.max(brut - pause, 30);
}

export function fillesPresentes(d: Donnees, date: ISODate): FillePresente[] {
  return d.employees
    .filter((e) => e.actif)
    .map((employee) => ({ employee, shift: shiftDe(d, employee.id, date) }))
    .filter(
      (x): x is { employee: Employee; shift: Shift } =>
        !!x.shift && !x.shift.conge && dureeShift(x.shift.debut, x.shift.fin) > 0
    )
    .map((x) => ({ ...x, capacite: capacite(d, x.shift) }));
}

export function tachesDuJour(d: Donnees, date: ISODate): Tache[] {
  const j = jourSemaine(date);
  return d.taches.filter((t) => t.active && t.jours.includes(j));
}

export function dureeMenage(d: Donnees, type: TypeMenage): number {
  return d.menages.find((m) => m.type === type)?.dureeMin ?? 0;
}

/** Charge totale d'une carte, en minutes. */
export function chargeCarte(d: Donnees, carte: CarteFille): number {
  const ch = carte.chambres.reduce((s, c) => s + dureeMenage(d, c.type), 0);
  const ta = carte.taches.reduce(
    (s, t) => s + (d.taches.find((x) => x.id === t.tacheId)?.dureeMin ?? 0),
    0
  );
  return ch + ta;
}

/** Clé de rotation : les variantes d'une même tâche comptent ensemble. */
const cleRotation = (t: Tache) => t.groupe ?? t.id;

/** Combien de fois chaque fille a eu chaque tâche (et chaque secteur) récemment. */
function historique(d: Donnees, date: ISODate) {
  const taches = new Map<string, number>();
  const secteurs = new Map<string, number>();
  const ajouter = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  for (let i = 1; i <= JOURS_HISTORIQUE; i++) {
    const r = d.repartitions[addDays(date, -i)];
    if (!r) continue;
    for (const carte of r.cartes) {
      if (carte.secteur) ajouter(secteurs, `${carte.employeeId}|${carte.secteur}`);
      for (const t of carte.taches) {
        const tache = d.taches.find((x) => x.id === t.tacheId);
        ajouter(taches, `${carte.employeeId}|${tache ? cleRotation(tache) : t.tacheId}`);
      }
    }
  }
  return {
    tache: (employeeId: string, t: Tache) => taches.get(`${employeeId}|${cleRotation(t)}`) ?? 0,
    secteur: (employeeId: string, s: string) => secteurs.get(`${employeeId}|${s}`) ?? 0,
  };
}

/** Ordre d'affichage des tâches sur une carte : matin (par heure), puis les autres, « si le temps » à la fin. */
const RANG: Record<GenreTache, number> = { matin: 0, secteur: 1, une: 2, tous: 3, calme: 4 };
export function rangTache(t: Tache | undefined): string {
  if (!t) return "9";
  return `${RANG[t.genre ?? "une"]}${t.heure ?? ""}`;
}

/** Secteurs utilisés par les chambres (A, B, C, D…). */
export function secteursUtilises(d: Donnees): string[] {
  const s = new Set<string>();
  for (const c of d.chambres) if (c.active) for (const x of c.secteurs ?? []) s.add(x);
  return [...s].sort();
}

export function repartir(d: Donnees, date: ISODate): CarteFille[] {
  const filles = fillesPresentes(d, date);
  if (filles.length === 0) return [];

  const etat = filles.map((f) => ({
    fille: f,
    charge: 0,
    penibles: 0,
    matin: false,
    carte: { employeeId: f.employee.id, chambres: [], taches: [] } as CarteFille,
    etages: new Set<number>(),
  }));
  type Etat = (typeof etat)[number];
  const ratio = (e: Etat, ajout: number) => (e.charge + ajout) / e.fille.capacite;
  const hist = historique(d, date);

  const donner = (e: Etat, t: Tache) => {
    e.carte.taches.push({ tacheId: t.id, fait: false });
    e.charge += t.dureeMin;
    if (t.penible) e.penibles++;
    if (t.genre === "matin") e.matin = true;
  };

  // 1. Secteurs : une fille par secteur. Chacune garde de préférence le secteur
  //    qu'elle a eu le plus souvent ; les plus grandes journées d'abord.
  const secteurs = secteursUtilises(d);
  const libres = [...etat].sort((a, b) => b.fille.capacite - a.fille.capacite);
  const restants = [...secteurs];
  while (restants.length && libres.length) {
    let meilleur: { e: Etat; s: string; n: number } | null = null;
    for (const e of libres) {
      for (const s of restants) {
        const n = hist.secteur(e.fille.employee.id, s);
        if (!meilleur || n > meilleur.n) meilleur = { e, s, n };
      }
    }
    if (!meilleur) break;
    meilleur.e.carte.secteur = meilleur.s;
    libres.splice(libres.indexOf(meilleur.e), 1);
    restants.splice(restants.indexOf(meilleur.s), 1);
  }
  const deSecteur = (s: string) => etat.find((e) => e.carte.secteur === s);
  const avecChambres = () => etat.filter((e) => e.carte.secteur || e.carte.chambres.length > 0);

  // 2. Chambres : dans le secteur de la fille ; sinon (secteur sans fille) à la moins chargée.
  const chambresById = new Map<string, Chambre>(d.chambres.map((c) => [c.id, c]));
  const chambres = (d.chambresDuJour[date] ?? [])
    .filter((c) => chambresById.get(c.chambreId)?.active)
    .map((c) => ({ ...c, chambre: chambresById.get(c.chambreId)!, duree: dureeMenage(d, c.type) }))
    .sort(
      (a, b) =>
        (a.chambre.secteurs?.length ?? 0) - (b.chambre.secteurs?.length ?? 0) ||
        b.duree - a.duree ||
        a.chambre.numero.localeCompare(b.chambre.numero)
    );

  for (const c of chambres) {
    const duSecteur = (c.chambre.secteurs ?? []).map(deSecteur).filter((e): e is Etat => !!e);
    let candidates = duSecteur;
    if (candidates.length === 0) {
      // Pas de fille pour ce secteur : on évite celle qui n'a pas de chambres (« 5e », comme la gouvernante).
      candidates = avecChambres();
      if (candidates.length === 0) candidates = etat;
    }
    const score = (e: Etat) => {
      let malus = 0;
      if (duSecteur.length === 0 && e.etages.size > 0 && !e.etages.has(c.chambre.etage)) malus = 0.06;
      return ratio(e, c.duree) + malus;
    };
    const choix = [...candidates].sort((a, b) => score(a) - score(b))[0];
    choix.carte.chambres.push({ chambreId: c.chambreId, type: c.type, fait: false });
    choix.charge += c.duree;
    choix.etages.add(c.chambre.etage);
  }

  const taches = tachesDuJour(d, date);
  const genre = (t: Tache) => t.genre ?? "une";

  // 3. « Tout le monde » : chaque fille qui fait des chambres.
  const pourToutes = avecChambres().length ? avecChambres() : etat;
  for (const t of taches.filter((t) => genre(t) === "tous")) for (const e of pourToutes) donner(e, t);

  // 4. Tâches du secteur.
  const sansSecteur: Tache[] = [];
  for (const t of taches.filter((t) => genre(t) === "secteur")) {
    const e = t.secteur ? deSecteur(t.secteur) : undefined;
    if (e) donner(e, t);
    else sansSecteur.push(t);
  }

  // 5. Tâches du matin : une par fille, à tour de rôle.
  for (const t of taches.filter((t) => genre(t) === "matin").sort((a, b) => (a.heure ?? "").localeCompare(b.heure ?? ""))) {
    const choix = [...etat].sort(
      (a, b) =>
        Number(a.matin) - Number(b.matin) ||
        hist.tache(a.fille.employee.id, t) - hist.tache(b.fille.employee.id, t) ||
        ratio(a, t.dureeMin) - ratio(b, t.dureeMin)
    )[0];
    donner(choix, t);
  }

  // 6. Tournante et autres tâches : pénibles d'abord, puis les plus longues.
  const autres = [...taches.filter((t) => genre(t) === "une"), ...sansSecteur].sort(
    (a, b) => Number(b.penible) - Number(a.penible) || b.dureeMin - a.dureeMin
  );
  for (const t of autres) {
    const n = Math.min(Math.max(1, t.personnes ?? 1), etat.length);
    const choix = [...etat]
      .sort((a, b) => {
        if (t.penible) {
          const h = hist.tache(a.fille.employee.id, t) - hist.tache(b.fille.employee.id, t);
          if (h !== 0) return h;
          if (a.penibles !== b.penibles) return a.penibles - b.penibles;
        }
        return ratio(a, t.dureeMin) - ratio(b, t.dureeMin);
      })
      .slice(0, n);
    for (const e of choix) donner(e, t);
  }

  // 7. Si le temps le permet : à celle à qui il reste le plus de temps (sinon non attribuée).
  for (const t of taches.filter((t) => genre(t) === "calme")) {
    const choix = [...etat].sort((a, b) => ratio(a, t.dureeMin) - ratio(b, t.dureeMin))[0];
    if (choix && choix.charge + t.dureeMin <= choix.fille.capacite) donner(choix, t);
  }

  // 8. Ordre logique : chambres par numéro, tâches du matin d'abord.
  const tacheById = new Map(d.taches.map((t) => [t.id, t]));
  for (const e of etat) {
    e.carte.chambres.sort((a, b) =>
      (chambresById.get(a.chambreId)?.numero ?? "").localeCompare(chambresById.get(b.chambreId)?.numero ?? "")
    );
    e.carte.taches.sort((a, b) => rangTache(tacheById.get(a.tacheId)).localeCompare(rangTache(tacheById.get(b.tacheId))));
    if (!e.carte.secteur) delete e.carte.secteur;
  }

  return etat.map((e) => e.carte);
}
