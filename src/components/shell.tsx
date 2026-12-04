"use client";

import {
  Activity,
  ArrowLeft,
  Lightbulb,
  CalendarClock,
  HelpCircle,
  House,
  CalendarDays,
  Cloud,
  CloudOff,
  ListChecks,
  LogOut,
  MessageCircle,
  RefreshCw,
  Settings,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { BASE, PARTAGE_ACTIF, VERSION } from "@/config";
import { Marque } from "./Marque";
import { useTotalNonLus } from "@/lib/messages";
import { estChef, moiDe, useStore } from "@/lib/store";
import { FeuilleSignalement } from "./Signalement";
import { AlerteMessages } from "./AlerteMessages";
import { BandeauHorsLigne } from "./BandeauHorsLigne";
import { EcranRecuperation } from "./EcranRecuperation";
import { LigneNotifications } from "./CarteNotifications";
import { FeuilleApparence, FondEcran, RestaurerProfil } from "./Apparence";
import { EcranInstallation, estInstallee } from "./Installation";
import { Tutoriel, useTutoriel } from "./Tutoriel";
import { Avatar, BoutonIcone, cx, Feuille } from "./ui";

const ONGLETS = [
  { href: "/horaire/", label: "Horaire", icone: House, actifSi: ["/horaire"] },
  { href: "/planning/", label: "Planning", icone: CalendarDays, actifSi: ["/planning", "/repartition"] },
  { href: "/mes-taches/", label: "Mes tâches", icone: ListChecks, actifSi: ["/mes-taches"] },
  { href: "/messages/", label: "Messages", icone: MessageCircle, actifSi: ["/messages"] },
];
/** Onglet en plus pour Nicolas. */
const ONGLET_SUIVI = { href: "/suivi/", label: "Suivi", icone: Activity, actifSi: ["/suivi"] };

/* ---------- Barre de navigation du bas ---------- */

export function BarreNavigation() {
  const pathname = usePathname();
  const { donnees, session } = useStore();
  const nonLus = useTotalNonLus(donnees, moiDe(session));
  const admin = session?.role === "admin";
  // Les filles n'ont pas l'onglet Planning (horaires des collègues) : seulement leurs propres horaires.
  const onglets = admin
    ? [...ONGLETS.map((o) => (o.href === "/mes-taches/" ? { ...o, label: "Tâches" } : o)), ONGLET_SUIVI]
    : estChef(session)
      ? ONGLETS
      : ONGLETS.filter((o) => o.href !== "/planning/");
  const aRegler = admin ? (donnees.signalements ?? []).filter((x) => !x.regle).length : 0;
  return (
    <nav aria-label="Navigation principale" className="verre-blanc pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-black/5 shadow-nav">
      <ul className={cx("mx-auto grid max-w-2xl px-1", onglets.length === 5 ? "grid-cols-5" : onglets.length === 3 ? "grid-cols-3" : "grid-cols-4")}>
        {onglets.map(({ href, label, icone: Icone, actifSi }) => {
          const actif = actifSi.some((p) => pathname.startsWith(p));
          return (
            <li key={href}>
              <Link
                href={href}
                data-tuto={`nav-${href.replace(/\//g, "")}`}
                aria-current={actif ? "page" : undefined}
                className={cx(
                  "flex min-h-18 flex-col items-center justify-center gap-1 whitespace-nowrap text-[11px] font-semibold transition-colors xs:text-[12px]",
                  actif ? "text-primaire" : "text-doux"
                )}
              >
                <span
                  className={cx(
                    "relative flex h-8 w-14 items-center justify-center rounded-full transition-all duration-200",
                    actif ? "bg-primaire-clair" : "bg-transparent"
                  )}
                >
                  <Icone className="h-5.5 w-5.5" strokeWidth={actif ? 2.3 : 1.9} />
                  {href === "/suivi/" && aRegler > 0 && (
                    <span className="absolute -top-0.5 right-2.5 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-conge px-1 text-[11px] font-bold text-white ring-2 ring-white">
                      {aRegler}
                    </span>
                  )}
                  {href === "/messages/" && nonLus > 0 && (
                    <span className="absolute -top-0.5 right-2.5 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-conge px-1 text-[11px] font-bold text-white ring-2 ring-white">
                      {nonLus}
                    </span>
                  )}
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/* ---------- En-tête ---------- */

export function EnTete({
  titre,
  sousTitre,
  retour,
}: {
  /** Sans titre : affiche le nom de l'appli. */
  titre?: string;
  sousTitre?: string;
  /** Adresse du bouton retour. */
  retour?: string;
}) {
  const router = useRouter();
  const [couleurs, setCouleurs] = useState(false);
  return (
    <header className="pt-safe relative z-20">
      <div className="mx-auto flex min-h-[4.5rem] max-w-2xl items-center gap-2 px-4">
        {retour && (
          <BoutonIcone label="Retour" onClick={() => router.push(retour)} className="-ml-1 bg-white/80 shadow-carte">
            <ArrowLeft className="h-5.5 w-5.5" />
          </BoutonIcone>
        )}
        <div className="min-w-0 flex-1">
          {titre ? (
            <div className="verre-blanc inline-block max-w-full rounded-2xl px-4 py-2 shadow-carte">
              <h1 className="truncate text-[17px] font-bold tracking-tight text-encre">{titre}</h1>
              {sousTitre && <p className="truncate text-[13px] text-doux">{sousTitre}</p>}
            </div>
          ) : (
            <div className="verre-blanc inline-block max-w-full rounded-2xl px-4 py-2 shadow-carte">
              {/* Petit écran : le nom sur deux lignes ; sinon nom + « ✨ partagé » */}
              <span className="block xs:hidden">
                <Marque className="block text-[16px] leading-tight" deuxLignes />
              </span>
              <span className="hidden xs:block">
                <Marque className="block truncate text-lg" />
                <PuceSynchro />
              </span>
            </div>
          )}
        </div>
        <button
          type="button"
          aria-label="Couleurs"
          onClick={() => setCouleurs(true)}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-[22px] shadow-carte transition active:scale-95"
        >
          🎨
        </button>
        <MenuProfil />
      </div>
      <FeuilleApparence ouverte={couleurs} onFermer={() => setCouleurs(false)} />
    </header>
  );
}

/** « Partagé » / « Hors ligne » / « Ce téléphone » à côté du nom de l'appli. */
function PuceSynchro() {
  const { synchro } = useStore();
  const texte =
    synchro === "partage" ? "✨ partagé" : synchro === "connexion" ? "Connexion…" : synchro === "horsligne" ? "Hors ligne" : "✨ sur ce téléphone";
  return <span className={cx("block text-[12px] font-medium", synchro === "horsligne" ? "text-conge" : "text-doux")}>{texte}</span>;
}

/* ---------- Profil ---------- */

export function MenuProfil() {
  const { session, setSession, donnees, synchro } = useStore();
  const { demarrer } = useTutoriel();
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  const [install, setInstall] = useState(false);
  const [signaler, setSignaler] = useState(false);
  if (!session) return null;
  const employee = donnees.employees.find((e) => e.id === session.employeeId);
  const nom =
    session.role === "admin"
      ? "Nicolas"
      : session.role === "gouvernante"
        ? donnees.reglages.nomGouvernante || "Gouvernante"
        : employee?.prenom ?? "";
  const couleur = employee?.couleur ?? "#4B5563";

  return (
    <>
      <button
        type="button"
        data-tuto="profil"
        onClick={() => setOuvert(true)}
        aria-label="Réglages et profil"
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white text-[22px] shadow-carte transition active:scale-95"
      >
        ⚙️
      </button>
      <Feuille ouverte={ouvert} onFermer={() => setOuvert(false)} titre="Mon profil">
        <div className="mb-4 flex items-center gap-3.5 rounded-3xl bg-fond p-4">
          <Avatar prenom={nom} couleur={couleur} taille={48} />
          <div className="min-w-0 flex-1">
            <p className="text-[17px] font-bold text-encre">{nom}</p>
            <p className="text-[13px] text-doux">{session.role === "admin" ? "Suivi de l'appli" : session.role === "gouvernante" ? "Gouvernante · tous les droits" : "Femme de chambre"}</p>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          {session.role === "admin" && (
            <LigneMenu
              icone={<Activity className="h-5 w-5" />}
              onClick={() => {
                setOuvert(false);
                router.push("/suivi/");
              }}
            >
              Suivi de l&apos;appli
              <span className="block text-[13px] font-normal text-doux">Erreurs, vérifications, signalements</span>
            </LigneMenu>
          )}
          {estChef(session) && (
            <LigneMenu
              icone={<Settings className="h-5 w-5" />}
              onClick={() => {
                setOuvert(false);
                router.push("/reglages/");
              }}
            >
              Réglages
              <span className="block text-[13px] font-normal text-doux">Filles, chambres, tâches, durées</span>
            </LigneMenu>
          )}
          <LigneNotifications />
          <LigneMenu
            icone={<HelpCircle className="h-5 w-5" />}
            onClick={() => {
              setOuvert(false);
              setTimeout(demarrer, 250);
            }}
          >
            Revoir le tutoriel
            <span className="block text-[13px] font-normal text-doux">Visite guidée de l&apos;appli</span>
          </LigneMenu>
          {session.role !== "admin" && (
            <LigneMenu
              icone={<Lightbulb className="h-5 w-5" />}
              onClick={() => {
                setOuvert(false);
                setSignaler(true);
              }}
            >
              Signaler un problème ou une idée
              <span className="block text-[13px] font-normal text-doux">Envoyé à Nicolas, qui s&apos;occupe de l&apos;appli</span>
            </LigneMenu>
          )}
          {!estInstallee() && (
            <LigneMenu
              icone={<Smartphone className="h-5 w-5" />}
              onClick={() => {
                setOuvert(false);
                setInstall(true);
              }}
            >
              Installer l&apos;appli sur ce téléphone
            </LigneMenu>
          )}
          <LigneMenu
            icone={<LogOut className="h-5 w-5" />}
            onClick={() => {
              setSession(null);
              router.replace("/");
            }}
          >
            Changer de profil
          </LigneMenu>
        </div>
        <p className="mt-5 text-center text-xs text-pale">
          {PARTAGE_ACTIF
            ? synchro === "partage"
              ? "Données partagées avec toute l'équipe"
              : "Connexion au partage…"
            : "Bêta · données enregistrées sur ce téléphone"}
          {" · "}v{VERSION}
        </p>
      </Feuille>
      {install && <EcranInstallation onFermer={() => setInstall(false)} />}
      <FeuilleSignalement ouverte={signaler} onFermer={() => setSignaler(false)} />
    </>
  );
}

function LigneMenu({ icone, children, onClick }: { icone: ReactNode; children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-14 items-center gap-3.5 rounded-2xl px-3 py-2 text-left text-[15px] font-semibold text-encre transition hover:bg-fond active:bg-gray-100"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-fond text-texte">{icone}</span>
      <span className="flex-1">{children}</span>
    </button>
  );
}

/* ---------- Mise à jour automatique (comme dans Céline) ---------- */

function useMiseAJour() {
  const [dispo, setDispo] = useState(false);
  useEffect(() => {
    if (VERSION === "dev") return;
    const verifier = async () => {
      try {
        const r = await fetch(`${BASE}/version.json?t=${Date.now()}`, { cache: "no-store" });
        const { v } = (await r.json()) as { v: string };
        if (v && v !== VERSION) {
          // Recharge toute seule une fois par version, sinon bandeau.
          const cle = "planiroom:maj";
          let deja: string | null = null;
          try {
            deja = sessionStorage.getItem(cle);
          } catch {}
          if (deja !== v) {
            try {
              sessionStorage.setItem(cle, v);
            } catch {}
            window.location.reload();
          } else setDispo(true);
        }
      } catch {}
    };
    verifier();
    const t = setInterval(verifier, 5 * 60_000);
    const vis = () => document.visibilityState === "visible" && verifier();
    document.addEventListener("visibilitychange", vis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", vis);
    };
  }, []);
  return dispo;
}

function BandeauMiseAJour() {
  const dispo = useMiseAJour();
  if (!dispo) return null;
  return (
    <div className="pt-safe fixed inset-x-0 top-0 z-40 flex justify-center px-4">
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="mt-3 flex animate-apparition items-center gap-2 rounded-full bg-encre px-5 py-3 text-sm font-semibold text-white shadow-flottant"
      >
        <RefreshCw className="h-4 w-4" /> Nouvelle version disponible · Mettre à jour
      </button>
    </div>
  );
}

/* ---------- Enveloppe des écrans connectés ---------- */

export function Coquille({ children }: { children: ReactNode }) {
  const { pret, session, attenteDonnees } = useStore();
  const router = useRouter();
  const pathname = usePathname();
  const pleinEcran = pathname.startsWith("/messages/conversation");

  useEffect(() => {
    if (pret && !session) router.replace("/");
  }, [pret, session, router]);

  if (pret && attenteDonnees) return <EcranRecuperation />;
  if (!pret || !session) return <Chargement />;
  return (
    <Tutoriel>
      <div className={cx("min-h-ecran relative isolate", !pleinEcran && "pb-nav")}>
        <FondEcran />
        <RestaurerProfil />
        {children}
        {!pleinEcran && <BarreNavigation />}
        <AlerteMessages />
        <BandeauHorsLigne pleinEcran={pleinEcran} />
        <BandeauMiseAJour />
      </div>
    </Tutoriel>
  );
}

export function Chargement() {
  return (
    <div className="min-h-ecran flex items-center justify-center">
      <div className="h-9 w-9 animate-spin rounded-full border-3 border-primaire/20 border-t-primaire" />
    </div>
  );
}

/** Contenu centré d'une page. */
export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <main className={cx("mx-auto max-w-2xl px-4 pt-2", className)}>{children}</main>;
}

/** Barre d'actions collée au-dessus de la navigation. */
export function BarreActions({ children }: { children: ReactNode }) {
  return <div className="bottom-nav sticky z-10 mt-6 flex gap-2.5 pb-3">{children}</div>;
}
