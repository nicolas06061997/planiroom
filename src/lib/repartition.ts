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
import { addDays, dureeShift, jourSemaine, mondayOf, today } from "./dates";
import { BATIMENTS, batimentDe } from "./types";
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
/** Pause de midi pour les shifts d'au moins 6 h, pause du matin dès 4 h. */
const SEUIL_PAUSE_MIN = 6 * 60;
const SEUIL_PAUSE_MATIN = 4 * 60;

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
  const pause =
    (brut >= SEUIL_PAUSE_MIN ? d.reglages.pauseMin : 0) + (brut >= SEUIL_PAUSE_MATIN ? d.reglages.pauseMatinMin ?? 0 : 0);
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
  // Les jours récents comptent plus : hier ≈ 1, il y a 4 semaines ≈ 0.
  let poids = 1;
  const ajouter = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + poids);
  for (let i = 1; i <= JOURS_HISTORIQUE; i++) {
    poids = (JOURS_HISTORIQUE + 1 - i) / JOURS_HISTORIQUE;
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

/** Différence négligeable → égalité. */
const ecart = (x: number) => (Math.abs(x) > 0.01 ? x : 0);

/** Petit nombre « au hasard » mais toujours le même pour une même clé (même résultat sur tous les téléphones). */
function hasard(cle: string): number {
  let h = 2166136261;
  for (let i = 0; i < cle.length; i++) {
    h ^= cle.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Empreinte des infos qui servent à répartir un jour (pour savoir s'il faut refaire la répartition). */
export function empreinte(d: Donnees, date: ISODate): string {
  const filles = fillesPresentes(d, date).map((f) => [f.employee.id, f.employee.statut, f.capacite]);
  const chambres = (d.chambresDuJour[date] ?? []).map((c) => {
    const ch = d.chambres.find((x) => x.id === c.chambreId);
    return [c.chambreId, c.type, ch?.active, ch?.secteurs];
  });
  const taches = tachesDuJour(d, date).map((t) => [t.id, t.dureeMin, t.genre, t.personnes, t.secteur, t.penible, t.heure]);
  const texte = JSON.stringify([filles, chambres, taches, d.menages.map((m) => m.dureeMin), d.reglages.chacunSepare !== false]);
  return Math.floor(hasard(texte) * 1e12).toString(36) + texte.length.toString(36);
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

/**
 * Bâtiments où une étudiante n'a pas de fixe avec elle (ex. « Couvent »).
 * La règle : une étudiante / flexi est toujours avec une fixe dans le même bâtiment.
 */
export function alertesBatiments(d: Donnees, cartes: Pick<CarteFille, "employeeId" | "secteur">[]): string[] {
  const alertes: string[] = [];
  for (const b of BATIMENTS) {
    const filles = cartes
      .filter((c) => (b.secteurs as readonly string[]).includes(c.secteur ?? ""))
      .map((c) => d.employees.find((e) => e.id === c.employeeId));
    const etudiante = filles.some((e) => e?.statut === "etudiante");
    const fixe = filles.some((e) => e && e.statut !== "etudiante");
    if (etudiante && !fixe) alertes.push(b.nom);
  }
  return alertes;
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

  // 1. Secteurs : une fille par secteur, en respectant les bâtiments (une étudiante
  //    est toujours avec une fixe). On essaie toutes les possibilités et on garde la
  //    meilleure : le plus de secteurs couverts, puis la règle des bâtiments, puis
  //    chacune garde le secteur qu'elle a eu le plus souvent, puis les grandes journées.
  const secteurs = secteursUtilises(d);
  let meilleur: { choix: (Etat | null)[]; note: number[] } | null = null;
  const essayer = (i: number, choix: (Etat | null)[], pris: Set<Etat>) => {
    if (i === secteurs.length) {
      const note = [
        choix.filter(Boolean).length,
        -alertesBatiments(
          d,
          choix.flatMap((e, k) => (e ? [{ employeeId: e.fille.employee.id, secteur: secteurs[k] }] : []))
        ).length,
        choix.reduce((s, e, k) => s + (e ? hist.secteur(e.fille.employee.id, secteurs[k]) : 0), 0),
        choix.reduce((s, e) => s + (e ? e.fille.capacite : 0), 0),
      ];
      const k = meilleur ? note.findIndex((v, j) => v !== meilleur!.note[j]) : -1;
      const mieux = !meilleur || (k >= 0 && note[k] > meilleur.note[k]);
      if (mieux) meilleur = { choix: [...choix], note };
      return;
    }
    for (const e of etat) {
      if (pris.has(e)) continue;
      pris.add(e);
      choix.push(e);
      essayer(i + 1, choix, pris);
      choix.pop();
      pris.delete(e);
    }
    // Secteur laissé sans fille (seulement s'il y a moins de filles que de secteurs).
    if (etat.length - pris.size < secteurs.length - i) {
      choix.push(null);
      essayer(i + 1, choix, pris);
      choix.pop();
    }
  };
  essayer(0, [], new Set());
  (meilleur as { choix: (Etat | null)[] } | null)?.choix.forEach((e, k) => {
    if (e) e.carte.secteur = secteurs[k];
  });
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
      // Secteur sans fille : d'abord les filles du même bâtiment.
      const bat = batimentDe(c.chambre.secteurs?.[0]);
      candidates = etat.filter((e) => e.carte.secteur && batimentDe(e.carte.secteur) === bat);
    }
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
        ecart(hist.tache(a.fille.employee.id, t) - hist.tache(b.fille.employee.id, t)) ||
        hasard(`${date}|${t.id}|${a.fille.employee.id}`) - hasard(`${date}|${t.id}|${b.fille.employee.id}`)
    )[0];
    donner(choix, t);
  }

  // 6. Tournante et autres tâches : pénibles d'abord, puis les plus longues.
  // « Chacune dans sa chambre » (par défaut) : une seule personne par tâche, personne
  //    ne travaille ensemble. Cécile peut en ajouter une à la main si elle veut.
  const separe = d.reglages.chacunSepare !== false;
  const autres = [...taches.filter((t) => genre(t) === "une"), ...sansSecteur].sort(
    (a, b) => Number(b.penible) - Number(a.penible) || b.dureeMin - a.dureeMin
  );
  for (const t of autres) {
    const n = separe ? 1 : Math.min(Math.max(1, t.personnes ?? 1), etat.length);
    const choix = [...etat]
      .sort((a, b) => {
        if (t.penible) {
          const h = hist.tache(a.fille.employee.id, t) - hist.tache(b.fille.employee.id, t);
          if (Math.abs(h) > 0.01) return h;
          if (a.penibles !== b.penibles) return a.penibles - b.penibles;
          // À égalité : un peu de hasard, en évitant quand même les journées déjà pleines.
          const r = ratio(a, t.dureeMin) - ratio(b, t.dureeMin);
          if (Math.abs(r) > 0.15) return r;
          return hasard(`${date}|${t.id}|${a.fille.employee.id}`) - hasard(`${date}|${t.id}|${b.fille.employee.id}`);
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

/**
 * Redistribue les chambres et tâches d'une fille (absente de dernière minute) aux AUTRES
 * filles présentes, sans refaire toute la répartition (le reste, déjà personnalisé, ne bouge pas).
 * Sa carte est retirée. Les tâches « tout le monde » ne sont pas recopiées (chacune a déjà la sienne).
 */
export function redistribuerFille(d: Donnees, date: ISODate, cartes: CarteFille[], employeeId: string): CarteFille[] {
  const partante = cartes.find((c) => c.employeeId === employeeId);
  if (!partante) return cartes;

  const chambresById = new Map(d.chambres.map((c) => [c.id, c]));
  const tacheById = new Map(d.taches.map((t) => [t.id, t]));

  type Etat = { carte: CarteFille; capacite: number; charge: number };
  const etat: Etat[] = cartes
    .filter((c) => c.employeeId !== employeeId)
    .map((c) => {
      const s = shiftDe(d, c.employeeId, date);
      const cap = s && !s.conge ? capacite(d, s) : 0;
      return {
        carte: { ...c, chambres: [...c.chambres], taches: [...c.taches] },
        capacite: Math.max(cap, 1),
        charge: chargeCarte(d, c),
      };
    });
  if (etat.length === 0) return cartes; // personne pour reprendre : on ne touche à rien

  // On donne de préférence à celles qui travaillent encore ; sinon, à n'importe laquelle.
  const presentes = etat.filter((e) => e.capacite > 1);
  const cible = presentes.length ? presentes : etat;
  const ratio = (e: Etat, ajout: number) => (e.charge + ajout) / e.capacite;
  const memeBat = (e: Etat, bat: ReturnType<typeof batimentDe>) => !!e.carte.secteur && batimentDe(e.carte.secteur) === bat;

  // Chambres : les plus longues d'abord, de préférence à une fille du même bâtiment.
  for (const ch of [...partante.chambres].sort((a, b) => dureeMenage(d, b.type) - dureeMenage(d, a.type))) {
    const info = chambresById.get(ch.chambreId);
    const bat = info ? batimentDe(info.secteurs?.[0]) : undefined;
    const duree = dureeMenage(d, ch.type);
    const prefere = cible.filter((e) => bat && memeBat(e, bat));
    const choix = [...(prefere.length ? prefere : cible)].sort((a, b) => ratio(a, duree) - ratio(b, duree))[0];
    if (!choix.carte.chambres.some((x) => x.chambreId === ch.chambreId))
      choix.carte.chambres.push({ chambreId: ch.chambreId, type: ch.type, fait: false });
    choix.charge += duree;
  }

  // Tâches.
  for (const t of partante.taches) {
    const tache = tacheById.get(t.tacheId);
    if (!tache || tache.genre === "tous") continue; // « tout le monde » : chacune a déjà la sienne
    const duree = tache.dureeMin;
    let liste = cible;
    if (tache.genre === "secteur") {
      const bat = batimentDe(tache.secteur);
      const p = cible.filter((e) => bat && memeBat(e, bat));
      if (p.length) liste = p;
    }
    const choix = [...liste].sort((a, b) => ratio(a, duree) - ratio(b, duree))[0];
    if (tache.genre === "calme" && choix.charge + duree > choix.capacite) continue; // « si le temps » : on laisse tomber
    if (!choix.carte.taches.some((x) => x.tacheId === t.tacheId)) choix.carte.taches.push({ tacheId: t.tacheId, fait: false });
    choix.charge += duree;
  }

  for (const e of etat) {
    e.carte.chambres.sort((a, b) =>
      (chambresById.get(a.chambreId)?.numero ?? "").localeCompare(chambresById.get(b.chambreId)?.numero ?? "")
    );
    e.carte.taches.sort((a, b) => rangTache(tacheById.get(a.tacheId)).localeCompare(rangTache(tacheById.get(b.tacheId))));
  }
  return etat.map((e) => e.carte);
}

/**
 * La semaine suivante est-elle encore vide pour cette fille (horaire pas encore envoyé) ?
 * Sert au rappel du dimanche.
 */
export function semaineSuivanteVide(d: Donnees, employeeId: string, date: ISODate = today()): boolean {
  const lundiProchain = mondayOf(addDays(mondayOf(date), 7));
  return !d.envois.some((e) => e.employeeId === employeeId && e.lundi === lundiProchain);
}

/** Les filles (actives) dont la semaine suivante est encore vide. */
export function fillesSansHoraireSuivant(d: Donnees, date: ISODate = today()) {
  return d.employees.filter((e) => e.actif && semaineSuivanteVide(d, e.id, date));
}
