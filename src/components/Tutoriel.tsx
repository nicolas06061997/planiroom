"use client";

/**
 * Tutoriel guidé.
 *
 * Il ouvre la vraie page, assombrit le fond, entoure le bon bouton et affiche
 * une bulle qui explique à quoi il sert. « Suivant » passe à l'élément suivant
 * (et change de page tout seul si besoin).
 *
 * Deux parcours : un complet pour la gouvernante / Nicolas (`etapesChef`),
 * un simple pour les filles (`etapesFille`). Les éléments visés portent un
 * attribut `data-tuto="…"` posé dans les pages. Si un élément est absent
 * (page pas encore prête, pas de chambres…), la bulle s'affiche au centre.
 *
 * Vu une fois par personne (`planiroom:tuto:<clé>`), puis « Revoir le tutoriel »
 * dans ⚙️.
 */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { X } from "lucide-react";
import { estChef, useStore } from "@/lib/store";
import { cx } from "./ui";

interface Etape {
  route: string;
  /** Clé data-tuto de l'élément à entourer (rien = bulle au centre). */
  cible?: string;
  emoji: string;
  titre: string;
  texte: string;
}

const etapesFille: Etape[] = [
  { route: "/mes-taches/", emoji: "👋", titre: "Bienvenue !", texte: "Voici ton appli pour le travail. C'est tout simple : tes tâches, tes chambres et ton horaire. Je te montre en 1 minute !" },
  { route: "/mes-taches/", cible: "coche", emoji: "✅", titre: "Coche quand c'est fait", texte: "Touche le rond à gauche de chaque chambre : il devient vert. En haut, tu vois combien il t'en reste." },
  { route: "/mes-taches/", cible: "mes-chambres", emoji: "🧹", titre: "Tes chambres", texte: "Ce sont tes chambres du jour (ton secteur). Tu travailles seule : personne d'autre ne les fait." },
  { route: "/mes-taches/", cible: "note", emoji: "📝", titre: "Laisser une note", texte: "La petite icône note sert à prévenir Cécile sur une chambre (client présent, objet trouvé, manque de produit…)." },
  { route: "/horaire/", cible: "nav-horaire", emoji: "📅", titre: "Ton horaire", texte: "Ici tu vois tes heures de la semaine. Juste les tiennes — c'est privé, tu ne vois pas celles des collègues." },
  { route: "/messages/", cible: "nav-messages", emoji: "💬", titre: "Les messages", texte: "Écris au groupe « Équipe » ou en privé à Cécile ou une collègue. Tu peux même envoyer une photo." },
  { route: "/mes-taches/", cible: "profil", emoji: "🔔", titre: "Notifications & signaler", texte: "Touche ⚙️ : active les notifications pour être prévenue des messages, et « Signaler un problème » pour prévenir d'un souci. C'est tout, bon travail !" },
];

const etapesChef: Etape[] = [
  { route: "/mes-taches/", emoji: "👋", titre: "Bienvenue Cécile !", texte: "C'est ton appli de gestion. Tu vois et gères tout : la répartition, les horaires de toute l'équipe, les messages et les réglages. Je te montre en 1 minute !" },
  { route: "/repartition/", cible: "modifier", emoji: "🔀", titre: "La répartition", texte: "Chaque jour est réparti automatiquement : chacune travaille seule, sans redonner toujours la même chose. Touche « Modifier » pour changer une chambre ou échanger un secteur." },
  { route: "/repartition/", cible: "modifier", emoji: "🤒", titre: "Une fille absente ?", texte: "En mode « Modifier », chaque fille a un bouton « est absente ». Ses chambres sont partagées automatiquement entre les autres. Le reste ne bouge pas." },
  { route: "/horaire/", cible: "nav-horaire", emoji: "📅", titre: "Les horaires de l'équipe", texte: "Toi (et Nicolas) voyez les horaires de tout le monde, un jour à la fois. Les filles ne voient que le leur." },
  { route: "/mes-taches/", cible: "note", emoji: "📝", titre: "Les notes", texte: "Sur chaque chambre, la petite icône note permet de laisser un mot pour l'équipe ou pour toi." },
  { route: "/messages/", cible: "nav-messages", emoji: "💬", titre: "Les messages", texte: "Un groupe « Équipe » pour tout le monde, et des conversations privées. On peut envoyer des photos." },
  { route: "/mes-taches/", cible: "profil", emoji: "🔔", titre: "Notifications & réglages", texte: "Touche ⚙️ : active les notifications pour les messages, et ouvre « Réglages » pour l'équipe, les tâches, les durées, les pauses et la sauvegarde. Voilà, tu sais tout !" },
];

const Ctx = createContext<{ demarrer: () => void }>({ demarrer: () => {} });
export const useTutoriel = () => useContext(Ctx);

function cleVu(role: string | undefined, employeeId: string | undefined) {
  return `planiroom:tuto:${role ?? "?"}:${employeeId ?? ""}`;
}

export function Tutoriel({ children }: { children: React.ReactNode }) {
  const { session } = useStore();
  const router = useRouter();
  const pathname = usePathname();
  const rose = !estChef(session); // filles en rose, chef en terracotta
  const etapes = estChef(session) ? etapesChef : etapesFille;

  const [actif, setActif] = useState(false);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const etape = actif ? etapes[i] : null;
  const lanceAuto = useRef(false);

  const demarrer = useCallback(() => {
    setI(0);
    setRect(null);
    setActif(true);
  }, []);

  const marquerVu = useCallback(() => {
    if (!session) return;
    try {
      localStorage.setItem(cleVu(session.role, session.employeeId), "1");
    } catch {}
  }, [session]);

  const fermer = useCallback(() => {
    setActif(false);
    setRect(null);
    marquerVu();
  }, [marquerVu]);

  const suivant = useCallback(() => {
    setI((n) => {
      if (n + 1 >= etapes.length) {
        setActif(false);
        setRect(null);
        marquerVu();
        return n;
      }
      return n + 1;
    });
  }, [etapes.length, marquerVu]);

  // Lancement automatique la première fois.
  useEffect(() => {
    if (!session || lanceAuto.current) return;
    lanceAuto.current = true;
    let vu = true;
    try {
      vu = localStorage.getItem(cleVu(session.role, session.employeeId)) === "1";
    } catch {}
    if (!vu) {
      const t = setTimeout(() => demarrer(), 700);
      return () => clearTimeout(t);
    }
  }, [session, demarrer]);

  // Aller sur la bonne page, puis trouver l'élément visé.
  useEffect(() => {
    if (!etape) return;
    let annule = false;
    const changePage = etape.route && !pathname.startsWith(etape.route);
    if (changePage) router.push(etape.route);
    setRect(null);

    let essais = 0;
    const chercher = () => {
      if (annule) return;
      if (!etape.cible) {
        setRect(null);
        return;
      }
      const el = document.querySelector(`[data-tuto="${etape.cible}"]`) as HTMLElement | null;
      if (el) {
        el.scrollIntoView({ block: "center", behavior: "auto" });
        requestAnimationFrame(() => {
          if (!annule) setRect(el.getBoundingClientRect());
        });
      } else if (essais < 24) {
        essais++;
        setTimeout(chercher, 120);
      } else {
        setRect(null); // introuvable : bulle au centre
      }
    };
    const t = setTimeout(chercher, changePage ? 450 : 60);
    return () => {
      annule = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actif, i]);

  // Suivre l'élément si la page bouge.
  useEffect(() => {
    if (!etape?.cible) return;
    const maj = () => {
      const el = document.querySelector(`[data-tuto="${etape.cible}"]`) as HTMLElement | null;
      if (el) setRect(el.getBoundingClientRect());
    };
    window.addEventListener("resize", maj);
    window.addEventListener("scroll", maj, true);
    return () => {
      window.removeEventListener("resize", maj);
      window.removeEventListener("scroll", maj, true);
    };
  }, [etape]);

  return (
    <Ctx.Provider value={{ demarrer }}>
      {children}
      {etape && (
        <OverlayTuto
          etape={etape}
          rect={rect}
          index={i}
          total={etapes.length}
          rose={rose}
          onSuivant={suivant}
          onFermer={fermer}
        />
      )}
    </Ctx.Provider>
  );
}

function OverlayTuto({
  etape,
  rect,
  index,
  total,
  rose,
  onSuivant,
  onFermer,
}: {
  etape: Etape;
  rect: DOMRect | null;
  index: number;
  total: number;
  rose: boolean;
  onSuivant: () => void;
  onFermer: () => void;
}) {
  const [monte, setMonte] = useState(false);
  const bulleRef = useRef<HTMLDivElement>(null);
  const [bulleH, setBulleH] = useState(230);
  useEffect(() => setMonte(true), []);
  // Mesure la hauteur réelle de la bulle (le texte change à chaque étape).
  useLayoutEffect(() => {
    if (bulleRef.current) setBulleH(bulleRef.current.offsetHeight);
  }, [etape, rect]);
  if (!monte) return null;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = 8;
  const gap = 20; // espace garanti entre l'élément et la bulle
  const fl = 30; // place pour la flèche
  const marge = 14; // marge écran haut/bas
  const accent = rose ? "#E8788A" : "rgb(var(--c-primaire, 184 92 56))";

  const largeur = Math.min(300, vw - 32);
  let bulleTop: number;
  let fleche: "haut" | "bas" | null = null;
  let flecheGauche = vw / 2;

  if (rect) {
    const spotBas = rect.bottom + pad;
    const spotHaut = rect.top - pad;
    const placeDessous = vh - spotBas;
    const placeDessus = spotHaut;
    const besoin = bulleH + gap + fl + marge;
    if (placeDessous >= besoin) {
      // La bulle tient sous l'élément.
      bulleTop = spotBas + gap + fl;
      fleche = "haut";
    } else if (placeDessus >= besoin) {
      // Sinon au-dessus (cas des boutons tout en bas) : jamais par-dessus l'élément.
      bulleTop = spotHaut - gap - fl - bulleH;
      fleche = "bas";
    } else {
      // Ni l'un ni l'autre : on prend le plus grand espace, sans flèche.
      bulleTop = placeDessous >= placeDessus ? Math.min(spotBas + gap, vh - bulleH - marge) : Math.max(marge, spotHaut - gap - bulleH);
    }
    flecheGauche = Math.min(Math.max(rect.left + rect.width / 2, 40), vw - 40);
  } else {
    bulleTop = Math.max(marge, vh / 2 - bulleH / 2);
  }
  bulleTop = Math.min(Math.max(bulleTop, marge), vh - bulleH - marge);
  const bulleGauche = Math.min(Math.max((rect ? rect.left + rect.width / 2 : vw / 2) - largeur / 2, 16), vw - largeur - 16);

  const dernier = index + 1 >= total;

  return createPortal(
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="Tutoriel">
      {/* Fond assombri (+ trou lumineux autour de l'élément). */}
      {rect ? (
        <div
          className="pointer-events-auto absolute rounded-2xl transition-all duration-300"
          style={{
            left: rect.left - pad,
            top: rect.top - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            boxShadow: "0 0 0 9999px rgba(30,20,16,0.74)",
            border: "3px solid #fff",
          }}
        />
      ) : (
        <div className="pointer-events-auto absolute inset-0" style={{ background: "rgba(30,20,16,0.74)" }} />
      )}

      {/* Flèche entre la bulle et l'élément. */}
      {fleche && (
        <div
          className="absolute text-3xl text-white"
          style={{
            left: flecheGauche - 12,
            top: fleche === "haut" ? bulleTop - fl - 2 : bulleTop + bulleH + 2,
            filter: "drop-shadow(0 2px 3px rgba(0,0,0,.4))",
          }}
        >
          {fleche === "haut" ? "↑" : "↓"}
        </div>
      )}

      {/* Bulle. */}
      <div
        ref={bulleRef}
        className="absolute rounded-3xl bg-white p-5 shadow-flottant"
        style={{ left: bulleGauche, top: bulleTop, width: largeur }}
      >
        <button
          type="button"
          onClick={onFermer}
          aria-label="Fermer le tutoriel"
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-fond text-doux active:scale-95"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="mb-2 text-4xl">{etape.emoji}</div>
        <p className="text-[19px] font-extrabold leading-tight text-encre">{etape.titre}</p>
        <p className="mt-2 text-[15px] leading-relaxed text-doux">{etape.texte}</p>
        {/* Points de progression (dans la bulle). */}
        <div className="mt-4 flex justify-center gap-1.5">
          {Array.from({ length: total }).map((_, k) => (
            <span
              key={k}
              className="h-2 rounded-full transition-all"
              style={{ width: k === index ? 20 : 8, background: k === index ? accent : "#e3d6cd" }}
            />
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between">
          <span className="text-[13px] font-bold text-pale">
            {index + 1} / {total}
          </span>
          <div className="flex items-center gap-2">
            {!dernier && (
              <button type="button" onClick={onFermer} className="px-3 py-2 text-[14px] font-semibold text-doux">
                Passer
              </button>
            )}
            <button
              type="button"
              onClick={onSuivant}
              className={cx("rounded-2xl px-5 py-2.5 text-[15px] font-bold text-white active:scale-95")}
              style={{ background: accent }}
            >
              {dernier ? "Terminer" : "Suivant →"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
