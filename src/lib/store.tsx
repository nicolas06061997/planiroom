"use client";

/**
 * Stockage des données.
 *
 * Version bêta : les données sont enregistrées dans le navigateur
 * (localStorage). Pour partager les données entre plusieurs téléphones,
 * il suffira de remplacer `charger` / `enregistrer` par une base en ligne
 * (Firebase ou Supabase) : les écrans n'auront pas à changer.
 */
import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { addDays, mondayOf, today } from "./dates";
import { empreinte, fillesPresentes, redistribuerFille, repartir } from "./repartition";
import {
  chambresHotel,
  chambresPourDate,
  conversationsExemple,
  creerDonneesExemple,
  DATA_VERSION,
  equipeHotel,
  MODELE,
  NOUVELLES_COULEURS,
  shiftsPourSemaine,
  tachesHotel,
} from "./sampleData";
import { PARTAGE_ACTIF } from "@/config";
import { installerJournal } from "./journal";
import { renvoyerPhotosEnAttente, supprimerPhoto } from "./photos";
import { Synchro, type EtatSynchro } from "./sync";
import { GOUVERNANTE, NICOLAS, type CarteFille, type Donnees, type ISODate, type Message, type Participant, type Profil, type Repartition, type Session, type Shift, type Signalement } from "./types";

const CLE_DONNEES = "planiroom:donnees";
const CLE_SESSION = "planiroom:session";

function lire<T>(cle: string): T | null {
  try {
    const brut = localStorage.getItem(cle);
    return brut ? (JSON.parse(brut) as T) : null;
  } catch {
    return null;
  }
}

function ecrire(cle: string, valeur: unknown) {
  try {
    if (valeur === null) localStorage.removeItem(cle);
    else localStorage.setItem(cle, JSON.stringify(valeur));
  } catch {
    /* stockage indisponible (navigation privée) : on continue en mémoire */
  }
}

/** Complète les données d'une ancienne version (ex. avant l'arrivée du chat). */
export function normaliser(d: Donnees): Donnees {
  const n = { ...d };
  // Couleurs d'origine des filles remplacées par la nouvelle palette (seulement si jamais modifiées).
  if (n.employees.some((e) => NOUVELLES_COULEURS[e.couleur.toLowerCase()])) {
    n.employees = n.employees.map((e) => ({ ...e, couleur: NOUVELLES_COULEURS[e.couleur.toLowerCase()] ?? e.couleur }));
  }
  if (!Array.isArray(n.conversations) || !Array.isArray(n.messages)) Object.assign(n, conversationsExemple());
  if (!n.profils || typeof n.profils !== "object") n.profils = {};
  // Ancienne liste provisoire → chambres, secteurs et tâches des feuilles de la gouvernante.
  // (Les chambres du jour et répartitions d'essai sont refaites avec les nouvelles chambres.)
  const modele = n.modele ?? 1;
  if (modele < 2) {
    n.chambres = chambresHotel();
    n.taches = tachesHotel();
    n.chambresDuJour = Object.fromEntries(Object.keys(n.chambresDuJour ?? {}).map((date) => [date, chambresPourDate(date)]));
  }
  // Vraie équipe (fixes + étudiantes), chambre 410, prénom de la gouvernante.
  // Les horaires d'essai sont refaits pour la nouvelle équipe.
  if (modele < 3) {
    if (!n.chambres.some((c) => c.numero === "410"))
      n.chambres = [...n.chambres, { id: "c410", numero: "410", etage: 4, secteurs: ["D"], active: true }];
    n.employees = equipeHotel();
    const lundis = [...new Set(n.shifts.map((x) => mondayOf(x.date)))];
    n.shifts = lundis.flatMap(shiftsPourSemaine);
    n.envois = [];
    n.reglages = { ...n.reglages, nomGouvernante: n.reglages.nomGouvernante ?? "Cécile" };
  }
  // Journée type (durées données par la gouvernante) : nouvelles durées des tâches,
  // pause du matin, horaires d'essai 8 h – 16 h 30. Les durées déjà modifiées sont gardées.
  if (modele < 4) {
    const parDefaut = new Map(tachesHotel().map((t) => [t.id, t.dureeMin]));
    const anciennes: Record<string, number> = { matin: 30, tous: 15, secteur: 20 };
    n.taches = n.taches.map((t) => {
      const nouvelle = parDefaut.get(t.id);
      const ancienne = t.genre === "une" ? [30, 45].includes(t.dureeMin) : anciennes[t.genre ?? ""] === t.dureeMin;
      return nouvelle !== undefined && ancienne ? { ...t, dureeMin: nouvelle } : t;
    });
    n.reglages = { ...n.reglages, pauseMatinMin: n.reglages.pauseMatinMin ?? 20 };
    const lundis = [...new Set(n.shifts.map((x) => mondayOf(x.date)))];
    n.shifts = lundis.flatMap(shiftsPourSemaine);
  }
  if (modele < MODELE) {
    n.repartitions = {};
    n.modele = MODELE;
  }
  if (!n.conversations.some((c) => c.type === "groupe")) {
    n.conversations = [
      { id: "groupe", type: "groupe", nom: "Équipe", membres: [], creePar: GOUVERNANTE, creeeLe: new Date().toISOString() },
      ...n.conversations,
    ];
  }
  return n;
}

const JOURS_AUTO = 14;

function nouvelleRepartition(d: Donnees, date: ISODate): Repartition {
  const auto = d.reglages.repartitionAuto !== false;
  const maintenant = new Date().toISOString();
  return {
    date,
    statut: auto ? "envoyee" : "brouillon",
    cartes: repartir(d, date),
    creeeLe: maintenant,
    ...(auto ? { envoyeeLe: maintenant, auto: empreinte(d, date) } : {}),
  };
}

/**
 * Fait (ou refait) les répartitions automatiques qui manquent ou ne sont plus à jour.
 * Renvoie les nouvelles données, ou null si rien ne change.
 */
export function repartitionsAuto(d: Donnees): Donnees | null {
  if (d.reglages.repartitionAuto === false) return null;
  let n = d;
  const debut = today();
  for (let i = 0; i < JOURS_AUTO; i++) {
    const date = addDays(debut, i);
    const r = n.repartitions[date];
    if (r && !r.auto) continue; // modifiée à la main, cochée, ou faite par la gouvernante
    if (fillesPresentes(n, date).length === 0) {
      if (r) {
        const { [date]: _retire, ...reste } = n.repartitions; // eslint-disable-line @typescript-eslint/no-unused-vars
        n = { ...n, repartitions: reste };
      }
      continue;
    }
    if (r && r.auto === empreinte(n, date)) continue;
    n = { ...n, repartitions: { ...n.repartitions, [date]: nouvelleRepartition(n, date) } };
  }
  return n === d ? null : n;
}

/** Données gardées sur ce téléphone, ou null s'il n'y en a pas (premier lancement, téléphone vidé…). */
function charger(): Donnees | null {
  const d = lire<Donnees>(CLE_DONNEES);
  if (d && d.version === DATA_VERSION) return normaliser(d);
  return null;
}

interface StoreValue {
  pret: boolean;
  /**
   * Vrai quand le téléphone n'a plus rien en mémoire (historique effacé…) et que les
   * données n'ont pas encore été récupérées en ligne : l'appli attend au lieu d'afficher
   * des données d'exemple (qui risqueraient d'écraser les vraies).
   */
  attenteDonnees: boolean;
  /** Partage entre téléphones : local, connexion, partage, horsligne. */
  synchro: EtatSynchro;
  /** Chemins pas encore envoyés (hors connexion), ex. `messages/<conversation>/<id>`. */
  enAttente: Set<string>;
  donnees: Donnees;
  session: Session | null;
  setSession: (s: Session | null) => void;
  /** Modification générique des données. */
  modifier: (fn: (d: Donnees) => Donnees) => void;
  enregistrerHoraire: (employeeId: string, shifts: Shift[]) => void;
  genererRepartition: (date: ISODate) => void;
  modifierCartes: (date: ISODate, fn: (cartes: CarteFille[]) => CarteFille[]) => void;
  /** Une fille absente de dernière minute : congé ce jour-là + ses tâches données aux autres présentes. */
  redistribuerAbsence: (date: ISODate, employeeId: string) => void;
  envoyerRepartition: (date: ISODate) => void;
  reinitialiser: () => void;
  envoyerMessage: (conversationId: string, auteur: Participant, texte: string, photo?: Message["photo"]) => Message | null;
  /** Crée (ou retrouve) une conversation privée ; renvoie son id. */
  creerConversation: (membres: Participant[], creePar: Participant, nom?: string) => string;
  /** Modifie les réglages personnels d'une personne (gardés en ligne). */
  majProfil: (p: Participant, fn: (profil: Profil) => Profil) => void;
  /** Remplace toutes les données (restauration d'une sauvegarde). */
  restaurer: (d: Donnees) => void;
  /** Envoie un problème ou une idée à Nicolas. */
  signaler: (s: Omit<Signalement, "id" | "creeLe">) => void;
  /** Modifie ou retire (fn renvoie null) un signalement. */
  majSignalement: (id: string, fn: (s: Signalement) => Signalement | null) => void;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [pret, setPret] = useState(false);
  const [donnees, setDonnees] = useState<Donnees>(() => creerDonneesExemple());
  const [session, setSessionState] = useState<Session | null>(null);
  const [synchro, setSynchro] = useState<EtatSynchro>("local");
  const [attenteDonnees, setAttenteDonnees] = useState(false);
  const [enAttente, setEnAttente] = useState<Set<string>>(() => new Set());
  const sync = useRef<Synchro | null>(null);

  useEffect(() => {
    const gardees = charger();
    const locales = gardees ?? creerDonneesExemple();
    // En « transition » : React finit d'afficher la page avant d'appliquer les données
    // (sinon, quand la page arrive instantanément depuis le téléphone, les deux se percutent).
    startTransition(() => {
      setDonnees(locales);
      setSessionState(lire<Session>(CLE_SESSION));
      // Téléphone vidé + partage actif : on attend les vraies données en ligne.
      if (!gardees && PARTAGE_ACTIF) setAttenteDonnees(true);
      setPret(true);
    });
    const s = new Synchro((d) => setDonnees(normaliser(d)), setSynchro, () => setAttenteDonnees(false), setEnAttente);
    sync.current = s;
    s.demarrer(locales);
    renvoyerPhotosEnAttente();
    window.addEventListener("online", renvoyerPhotosEnAttente);
    return () => {
      s.arreter();
      window.removeEventListener("online", renvoyerPhotosEnAttente);
    };
  }, []);

  useEffect(() => {
    if (!pret || attenteDonnees) return;
    ecrire(CLE_DONNEES, donnees);
    sync.current?.local(donnees);
  }, [donnees, pret, attenteDonnees]);

  const setSession = useCallback((s: Session | null) => {
    setSessionState(s);
    ecrire(CLE_SESSION, s);
  }, []);

  const modifier = useCallback((fn: (d: Donnees) => Donnees) => setDonnees(fn), []);

  // Journal des erreurs de ce téléphone (onglet Suivi de Nicolas).
  useEffect(() => installerJournal(), []);

  // Nettoyage auto (une fois par jour) : les photos de chat de plus de 30 jours sont supprimées
  // (téléphone + Firebase) pour ne pas remplir le stockage. Les captures Shifter ne sont pas gardées.
  useEffect(() => {
    if (!pret) return;
    const CLE = "planiroom:nettoyage";
    try {
      if (localStorage.getItem(CLE) === today()) return;
      localStorage.setItem(CLE, today());
    } catch {}
    const limite = Date.now() - 30 * 24 * 3600 * 1000;
    const vieilles = donnees.messages.filter((m) => m.photo && Date.parse(m.envoyeLe) < limite);
    if (vieilles.length === 0) return;
    vieilles.forEach((m) => m.photo && supprimerPhoto(m.photo.id));
    setDonnees((d) => ({
      ...d,
      messages: d.messages.map((m) =>
        m.photo && Date.parse(m.envoyeLe) < limite
          ? { ...m, photo: undefined, texte: m.texte || "📷 Photo expirée (gardée 30 jours)" }
          : m
      ),
    }));
  }, [pret, donnees.messages]);

  const enregistrerHoraire = useCallback((employeeId: string, shifts: Shift[]) => {
    setDonnees((d) => {
      const dates = new Set(shifts.map((s) => s.date));
      const lundis = new Set(shifts.map((s) => mondayOf(s.date)));
      return {
        ...d,
        shifts: [
          ...d.shifts.filter((s) => !(s.employeeId === employeeId && dates.has(s.date))),
          ...shifts.map((s) => ({ ...s, employeeId })),
        ],
        envois: [
          ...d.envois.filter((e) => !(e.employeeId === employeeId && lundis.has(e.lundi))),
          ...[...lundis].map((lundi) => ({
            employeeId,
            lundi,
            valideLe: new Date().toISOString(),
          })),
        ],
      };
    });
  }, []);

  const genererRepartition = useCallback((date: ISODate) => {
    setDonnees((d) => ({ ...d, repartitions: { ...d.repartitions, [date]: nouvelleRepartition(d, date) } }));
  }, []);

  // Répartition automatique : chaque jour avec des horaires (aujourd'hui et les 2 semaines suivantes)
  // est réparti et envoyé tout seul, dans l'ordre des jours pour que la rotation tienne compte des précédents.
  useEffect(() => {
    if (!pret || attenteDonnees) return;
    const maj = repartitionsAuto(donnees);
    if (maj) setDonnees(maj);
  }, [pret, attenteDonnees, donnees]);

  const modifierCartes = useCallback(
    (date: ISODate, fn: (cartes: CarteFille[]) => CarteFille[]) => {
      setDonnees((d) => {
        const r = d.repartitions[date];
        if (!r) return d;
        // Modifiée à la main ou cochée : l'appli ne la refait plus toute seule.
        const { auto: _auto, ...reste } = r; // eslint-disable-line @typescript-eslint/no-unused-vars
        return {
          ...d,
          repartitions: { ...d.repartitions, [date]: { ...reste, cartes: fn(r.cartes) } },
        };
      });
    },
    []
  );

  const redistribuerAbsence = useCallback((date: ISODate, employeeId: string) => {
    setDonnees((d) => {
      const r = d.repartitions[date];
      if (!r) return d;
      // 1. La fille passe en congé ce jour-là (absente partout : horaire, binôme…).
      const shifts = d.shifts.map((s) =>
        s.employeeId === employeeId && s.date === date ? { ...s, conge: true, debut: null, fin: null } : s
      );
      const d2 = { ...d, shifts };
      // 2. Ses chambres et tâches vont aux autres présentes, le reste ne bouge pas.
      const cartes = redistribuerFille(d2, date, r.cartes, employeeId);
      const { auto: _auto, ...reste } = r; // eslint-disable-line @typescript-eslint/no-unused-vars
      return { ...d2, repartitions: { ...d2.repartitions, [date]: { ...reste, cartes } } };
    });
  }, []);

  const envoyerRepartition = useCallback((date: ISODate) => {
    setDonnees((d) => {
      const r = d.repartitions[date];
      if (!r) return d;
      return {
        ...d,
        repartitions: {
          ...d.repartitions,
          [date]: { ...r, statut: "envoyee", envoyeeLe: new Date().toISOString() },
        },
      };
    });
  }, []);

  const signaler = useCallback((sig: Omit<Signalement, "id" | "creeLe">) => {
    const id = `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    setDonnees((d) => ({ ...d, signalements: [...(d.signalements ?? []), { ...sig, id, creeLe: new Date().toISOString() }] }));
  }, []);

  const majSignalement = useCallback((id: string, fn: (s: Signalement) => Signalement | null) => {
    setDonnees((d) => ({
      ...d,
      signalements: (d.signalements ?? []).flatMap((x) => {
        if (x.id !== id) return [x];
        const r = fn(x);
        return r ? [r] : [];
      }),
    }));
  }, []);

  const majProfil = useCallback((p: Participant, fn: (profil: Profil) => Profil) => {
    setDonnees((d) => ({ ...d, profils: { ...d.profils, [p]: fn(d.profils?.[p] ?? {}) } }));
  }, []);

  const restaurer = useCallback((d: Donnees) => {
    setDonnees(normaliser({ ...d, version: DATA_VERSION }));
  }, []);

  const reinitialiser = useCallback(() => {
    setDonnees(creerDonneesExemple());
  }, []);

  const envoyerMessage = useCallback((conversationId: string, auteur: Participant, texte: string, photo?: Message["photo"]) => {
    const t = texte.trim();
    if (!t && !photo) return null;
    const id = `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const message: Message = {
      id,
      conversationId,
      auteur,
      texte: t.slice(0, 2000),
      envoyeLe: new Date().toISOString(),
      ...(photo ? { photo } : {}),
    };
    setDonnees((d) => ({ ...d, messages: [...d.messages, message] }));
    return message;
  }, []);

  const creerConversation = useCallback(
    (membres: Participant[], creePar: Participant, nom?: string) => {
      const tous = [...new Set([...membres, creePar])].sort();
      // Une conversation avec exactement les mêmes personnes existe déjà ? On la rouvre.
      const existante = donnees.conversations.find(
        (c) => c.type === "prive" && !c.nom && !nom && [...c.membres].sort().join("|") === tous.join("|")
      );
      if (existante) return existante.id;
      const id = `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
      setDonnees((d) => ({
        ...d,
        conversations: [
          ...d.conversations,
          { id, type: "prive", membres: tous, creePar, creeeLe: new Date().toISOString(), ...(nom?.trim() ? { nom: nom.trim() } : {}) },
        ],
      }));
      return id;
    },
    [donnees.conversations]
  );

  const value = useMemo<StoreValue>(
    () => ({
      pret,
      attenteDonnees,
      synchro,
      enAttente,
      donnees,
      session,
      setSession,
      modifier,
      enregistrerHoraire,
      genererRepartition,
      modifierCartes,
      redistribuerAbsence,
      envoyerRepartition,
      reinitialiser,
      envoyerMessage,
      creerConversation,
      majProfil,
      restaurer,
      signaler,
      majSignalement,
    }),
    [
      pret,
      attenteDonnees,
      synchro,
      enAttente,
      donnees,
      session,
      setSession,
      modifier,
      enregistrerHoraire,
      genererRepartition,
      modifierCartes,
      redistribuerAbsence,
      envoyerRepartition,
      reinitialiser,
      envoyerMessage,
      creerConversation,
      majProfil,
      restaurer,
      signaler,
      majSignalement,
    ]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore doit être utilisé dans <StoreProvider>");
  return ctx;
}

/** La personne connectée, comme participant du chat. */
export function moiDe(session: Session | null): Participant | null {
  if (!session) return null;
  if (session.role === "admin") return NICOLAS;
  return session.role === "gouvernante" ? GOUVERNANTE : session.employeeId ?? null;
}

/** La gouvernante (la chef) et Nicolas peuvent tout faire : planning, répartition, réglages. */
export function estChef(session: Session | null): boolean {
  return session?.role === "gouvernante" || session?.role === "admin";
}

/** Petits raccourcis pratiques pour les écrans. */
export function useEmployee(id: string | undefined) {
  const { donnees } = useStore();
  return donnees.employees.find((e) => e.id === id);
}
