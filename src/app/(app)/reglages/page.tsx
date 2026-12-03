"use client";

import { ChevronRight, Download, Plus, RotateCcw, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { EnTete, Page } from "@/components/shell";
import {
  Avatar,
  Bouton,
  BoutonIcone,
  Carte,
  Champ,
  classeInput,
  cx,
  Feuille,
  Interrupteur,
  Pastille,
  TitreSection,
} from "@/components/ui";
import { PARTAGE_ACTIF } from "@/config";
import { formatDuree, JOURS_COURTS, today } from "@/lib/dates";
import { estChef, useStore } from "@/lib/store";
import { SECTEURS, type Chambre, type Donnees, type GenreTache, type JourSemaine, type Tache } from "@/lib/types";

const ONGLETS = ["Filles", "Chambres", "Tâches", "Ménages", "Général"] as const;
type Onglet = (typeof ONGLETS)[number];

const COULEURS = ["#C2474F", "#8B5CC4", "#D9772F", "#4F6D8A", "#2E8A8A", "#C85A7C", "#5B8A5E", "#B0803A"];

/** 1 fille, 2 filles */
const nombre = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

const nouvelId = (prefixe: string) => `${prefixe}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export default function ReglagesPage() {
  const { session } = useStore();
  const router = useRouter();
  const [onglet, setOnglet] = useState<Onglet>("Filles");

  useEffect(() => {
    if (session && !estChef(session)) router.replace("/mes-taches");
  }, [session, router]);

  return (
    <>
      <EnTete titre="Réglages" sousTitre="Tout est modifiable ici" retour="/planning/" />
      <Page>
        <div className="sans-barre -mx-4 overflow-x-auto px-4 pt-2">
          <div className="inline-flex gap-1 rounded-2xl bg-gray-200/70 p-1">
            {ONGLETS.map((o) => (
              <button
                key={o}
                onClick={() => setOnglet(o)}
                aria-pressed={onglet === o}
                className={cx(
                  "min-h-10 whitespace-nowrap rounded-xl px-4 text-sm font-semibold transition-all",
                  onglet === o ? "bg-white text-encre shadow-carte" : "text-doux hover:text-texte"
                )}
              >
                {o}
              </button>
            ))}
          </div>
        </div>

        <div key={onglet} className="animate-apparition pb-6">
          {onglet === "Filles" && <ReglagesFilles />}
          {onglet === "Chambres" && <ReglagesChambres />}
          {onglet === "Tâches" && <ReglagesTaches />}
          {onglet === "Ménages" && <ReglagesMenages />}
          {onglet === "Général" && <ReglagesGeneral />}
        </div>
      </Page>
    </>
  );
}

/* ---------------- Filles ---------------- */

function ReglagesFilles() {
  const { donnees, modifier } = useStore();
  const maj = (id: string, patch: Partial<Donnees["employees"][number]>) =>
    modifier((d) => ({ ...d, employees: d.employees.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));

  return (
    <>
      <TitreSection>Gouvernante</TitreSection>
      <Carte className="p-4">
        <Champ label="Prénom">
          <input
            value={donnees.reglages.nomGouvernante ?? ""}
            onChange={(ev) => modifier((d) => ({ ...d, reglages: { ...d.reglages, nomGouvernante: ev.target.value } }))}
            placeholder="Gouvernante"
            className={classeInput}
          />
        </Champ>
      </Carte>

      <TitreSection>Femmes de chambre</TitreSection>
      <Carte className="divide-y divide-bord/70">
        {donnees.employees.map((e) => (
          <div key={e.id} className="flex items-center gap-3 px-4 py-2.5">
            <button
              aria-label="Changer la couleur"
              onClick={() => maj(e.id, { couleur: COULEURS[(COULEURS.indexOf(e.couleur) + 1) % COULEURS.length] })}
            >
              <Avatar prenom={e.prenom || "?"} couleur={e.couleur} />
            </button>
            <div className="flex min-w-0 flex-1 flex-col">
              <input
                value={e.prenom}
                onChange={(ev) => maj(e.id, { prenom: ev.target.value })}
                className={cx(classeInput, "min-h-10 w-full border-transparent bg-transparent px-2 hover:border-bord")}
                aria-label="Prénom"
              />
              <button
                type="button"
                onClick={() => maj(e.id, { statut: e.statut === "etudiante" ? "fixe" : "etudiante" })}
                className={cx(
                  "ml-2 min-h-8 self-start rounded-lg px-2.5 text-[12px] font-semibold",
                  e.statut === "etudiante" ? "bg-conge-clair text-conge" : "bg-primaire-clair text-primaire"
                )}
              >
                {e.statut === "etudiante" ? "Étudiante / flexi" : "Fixe"}
              </button>
            </div>
            <Interrupteur actif={e.actif} onChange={(v) => maj(e.id, { actif: v })} label={`${e.prenom} active`} />
          </div>
        ))}
      </Carte>
      <p className="mt-2 px-1 text-xs text-doux">
        Touchez la pastille pour changer la couleur, et « Fixe / Étudiante » pour changer le statut. Une étudiante est toujours
        mise avec une fixe dans le même bâtiment (Couvent : 100, 200, 002 · Wellness : 300, 400, 001).
        Désactivez une fille pour la retirer du planning sans perdre son historique.
      </p>
      <Bouton
        variante="secondaire"
        pleineLargeur
        className="mt-4"
        icone={<Plus className="size-4.5" />}
        onClick={() =>
          modifier((d) => ({
            ...d,
            employees: [
              ...d.employees,
              { id: nouvelId("e"), prenom: "Nouvelle", couleur: COULEURS[d.employees.length % COULEURS.length], actif: true, statut: "fixe" },
            ],
          }))
        }
      >
        Ajouter une fille
      </Bouton>
    </>
  );
}

/* ---------------- Chambres ---------------- */

function ReglagesChambres() {
  const { donnees, modifier } = useStore();
  const [numero, setNumero] = useState("");
  const chambres = [...donnees.chambres].sort((a, b) => a.numero.localeCompare(b.numero));
  const cle = (c: Chambre) => (c.secteurs ?? []).join(" + ");
  const groupes = [...new Set([...OPTIONS_SECTEUR.filter(Boolean), ...chambres.map(cle)])]
    .map((g) => ({ g, liste: chambres.filter((c) => cle(c) === g) }))
    .filter((x) => x.liste.length > 0);

  const ajouter = () => {
    const n = numero.trim();
    if (!n || donnees.chambres.some((c) => c.numero === n)) return;
    modifier((d) => ({
      ...d,
      chambres: [...d.chambres, { id: nouvelId("c"), numero: n, etage: Number(n[0]) || 0, secteurs: [], active: true }],
    }));
    setNumero("");
  };

  return (
    <>
      <p className="mt-4 px-1 text-[14px] leading-relaxed text-doux">
        {chambres.length} chambres. Chaque fille fait les chambres de son secteur (une fille par secteur).
      </p>
      {groupes.map(({ g, liste }) => (
        <div key={g || "aucun"}>
          <TitreSection>{g ? `Secteur ${g}` : "Sans secteur"} · {liste.length}</TitreSection>
          <Carte className="divide-y divide-bord/70">
            {liste.map((c) => (
              <div key={c.id} className="flex items-center gap-2 px-4 py-2">
                <span className="flex-1 text-[17px] font-semibold text-encre tabular-nums">{c.numero}</span>
                <select
                  value={cle(c)}
                  aria-label={`Secteur de la chambre ${c.numero}`}
                  onChange={(e) =>
                    modifier((d) => ({
                      ...d,
                      chambres: d.chambres.map((x) =>
                        x.id === c.id ? { ...x, secteurs: e.target.value ? e.target.value.split(" + ") : [] } : x
                      ),
                    }))
                  }
                  className={cx(classeInput, "w-24 px-2 text-center font-semibold")}
                >
                  {[...new Set([...OPTIONS_SECTEUR, cle(c)])].map((o) => (
                    <option key={o} value={o}>
                      {o || "—"}
                    </option>
                  ))}
                </select>
                <Interrupteur
                  actif={c.active}
                  label={`Chambre ${c.numero} active`}
                  onChange={(v) =>
                    modifier((d) => ({ ...d, chambres: d.chambres.map((x) => (x.id === c.id ? { ...x, active: v } : x)) }))
                  }
                />
                <BoutonIcone
                  label={`Supprimer la chambre ${c.numero}`}
                  className="text-pale hover:text-red-600"
                  onClick={() => modifier((d) => ({ ...d, chambres: d.chambres.filter((x) => x.id !== c.id) }))}
                >
                  <Trash2 className="size-4.5" />
                </BoutonIcone>
              </div>
            ))}
          </Carte>
        </div>
      ))}
      <p className="mt-2 px-1 text-xs text-doux">« A + B » : chambre partagée, donnée à la fille A ou B selon le temps de chacune.</p>
      <div className="mt-4 flex gap-2">
        <input
          value={numero}
          onChange={(e) => setNumero(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && ajouter()}
          placeholder="N° de chambre (ex. 211)"
          inputMode="numeric"
          className={cx(classeInput, "flex-1")}
        />
        <Bouton icone={<Plus className="size-4.5" />} onClick={ajouter} disabled={!numero.trim()}>
          Ajouter
        </Bouton>
      </div>
    </>
  );
}

const GENRES: { id: GenreTache; titre: string; aide: string }[] = [
  { id: "matin", titre: "☀️ Tâches du matin", aide: "Une par fille, avant les chambres" },
  { id: "une", titre: "🔄 Tournante", aide: "Une fille (ou plus), à tour de rôle" },
  { id: "tous", titre: "👥 Tout le monde", aide: "Chaque fille, dans ses chambres" },
  { id: "secteur", titre: "📍 Par secteur", aide: "La fille du secteur choisi" },
  { id: "calme", titre: "🌙 Si le temps le permet", aide: "Seulement s'il reste du temps" },
];

const OPTIONS_SECTEUR = ["", ...SECTEURS, "A + B", "B + C", "C + D"];

/* ---------------- Tâches ---------------- */

function ReglagesTaches() {
  const { donnees, modifier } = useStore();
  const [edition, setEdition] = useState<Tache | null>(null);

  const enregistrer = (t: Tache) => {
    modifier((d) => ({
      ...d,
      taches: d.taches.some((x) => x.id === t.id) ? d.taches.map((x) => (x.id === t.id ? t : x)) : [...d.taches, t],
    }));
    setEdition(null);
  };

  return (
    <>
      {GENRES.map((g) => {
        const liste = donnees.taches
          .filter((t) => (t.genre ?? "une") === g.id)
          .sort((x, y) => (x.heure ?? "").localeCompare(y.heure ?? "") || x.jours[0] - y.jours[0]);
        if (liste.length === 0) return null;
        return (
          <div key={g.id}>
            <TitreSection>{g.titre}</TitreSection>
            <Carte className="divide-y divide-bord/70 overflow-hidden">
              {liste.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setEdition(t)}
                  className={cx("flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-gray-50", !t.active && "opacity-50")}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold leading-snug text-encre">{t.nom}</p>
                    <p className="text-[13px] text-doux">
                      {[
                        t.genre === "matin" && t.heure ? t.heure.replace(":", "h") : null,
                        formatDuree(t.dureeMin),
                        t.jours.length === 7 ? "Tous les jours" : t.jours.map((j) => JOURS_COURTS[j]).join(", "),
                        (t.personnes ?? 1) > 1 ? `${t.personnes} filles` : null,
                        t.genre === "secteur" && t.secteur ? `Secteur ${t.secteur}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <ChevronRight className="size-5 text-pale" />
                </button>
              ))}
            </Carte>
          </div>
        );
      })}
      <p className="mt-2 px-1 text-xs text-doux">
        Les durées sont des estimations : corrigez-les pour que la répartition soit juste.
      </p>
      <Bouton
        variante="secondaire"
        pleineLargeur
        className="mt-4"
        icone={<Plus className="size-4.5" />}
        onClick={() =>
          setEdition({ id: nouvelId("t"), nom: "", dureeMin: 20, jours: [0, 1, 2, 3, 4, 5, 6], penible: false, active: true })
        }
      >
        Ajouter une tâche
      </Bouton>

      {edition && (
        <EditeurTache
          tache={edition}
          existe={donnees.taches.some((x) => x.id === edition.id)}
          onFermer={() => setEdition(null)}
          onEnregistrer={enregistrer}
          onSupprimer={() => {
            modifier((d) => ({ ...d, taches: d.taches.filter((x) => x.id !== edition.id) }));
            setEdition(null);
          }}
        />
      )}
    </>
  );
}

function EditeurTache({
  tache,
  existe,
  onFermer,
  onEnregistrer,
  onSupprimer,
}: {
  tache: Tache;
  existe: boolean;
  onFermer: () => void;
  onEnregistrer: (t: Tache) => void;
  onSupprimer: () => void;
}) {
  const [t, setT] = useState(tache);
  const basculerJour = (j: JourSemaine) =>
    setT((x) => ({
      ...x,
      jours: x.jours.includes(j) ? x.jours.filter((y) => y !== j) : ([...x.jours, j].sort() as JourSemaine[]),
    }));

  return (
    <Feuille
      ouverte
      onFermer={onFermer}
      titre={existe ? "Modifier la tâche" : "Nouvelle tâche"}
      pied={
        <Bouton pleineLargeur onClick={() => onEnregistrer(t)} disabled={!t.nom.trim() || t.jours.length === 0}>
          Enregistrer
        </Bouton>
      }
    >
      <div className="flex flex-col gap-4">
        <Champ label="Nom">
          <input
            value={t.nom}
            onChange={(e) => setT({ ...t, nom: e.target.value })}
            placeholder="Ex. Wellness"
            className={classeInput}
            autoFocus={!existe}
          />
        </Champ>
        <div>
          <p className="mb-1.5 text-[13px] font-medium text-texte">Qui la fait ?</p>
          <div className="flex flex-col gap-1.5">
            {GENRES.map((g) => {
              const actif = (t.genre ?? "une") === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  aria-pressed={actif}
                  onClick={() =>
                    setT((x) => ({
                      ...x,
                      genre: g.id,
                      penible: g.id === "matin" || g.id === "une" ? x.penible : false,
                      heure: g.id === "matin" ? x.heure ?? "08:00" : undefined,
                      secteur: g.id === "secteur" ? x.secteur ?? SECTEURS[0] : undefined,
                      personnes: g.id === "une" ? x.personnes : undefined,
                    }))
                  }
                  className={cx(
                    "min-h-12 rounded-xl border px-3.5 py-2 text-left transition-colors",
                    actif ? "border-primaire bg-primaire-clair" : "border-bord bg-white"
                  )}
                >
                  <span className="block text-[15px] font-semibold text-encre">{g.titre}</span>
                  <span className="block text-xs text-doux">{g.aide}</span>
                </button>
              );
            })}
          </div>
        </div>
        {t.genre === "matin" && (
          <Champ label="Heure de début">
            <input
              type="time"
              value={t.heure ?? "08:00"}
              onChange={(e) => setT({ ...t, heure: e.target.value })}
              className={classeInput}
            />
          </Champ>
        )}
        {(t.genre ?? "une") === "une" && (
          <Champ label="Nombre de filles ensemble">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={5}
              value={t.personnes ?? 1}
              onChange={(e) => setT({ ...t, personnes: Math.min(5, Math.max(1, Number(e.target.value))) })}
              className={classeInput}
            />
          </Champ>
        )}
        {t.genre === "secteur" && (
          <div>
            <p className="mb-1.5 text-[13px] font-medium text-texte">Secteur</p>
            <div className="grid grid-cols-4 gap-1.5">
              {SECTEURS.map((sct) => (
                <button
                  key={sct}
                  type="button"
                  aria-pressed={t.secteur === sct}
                  onClick={() => setT({ ...t, secteur: sct })}
                  className={cx(
                    "min-h-11 rounded-lg text-[15px] font-bold transition-colors",
                    t.secteur === sct ? "bg-primaire text-white" : "bg-gray-100 text-doux"
                  )}
                >
                  {sct}
                </button>
              ))}
            </div>
          </div>
        )}
        <Champ label={t.genre === "tous" ? "Durée estimée par fille (minutes)" : "Durée estimée (minutes)"}>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            value={t.dureeMin}
            onChange={(e) => setT({ ...t, dureeMin: Math.max(0, Number(e.target.value)) })}
            className={classeInput}
          />
        </Champ>
        <div>
          <p className="mb-1.5 text-[13px] font-medium text-texte">Jours</p>
          <div className="grid grid-cols-7 gap-1">
            {JOURS_COURTS.map((nom, i) => {
              const actif = t.jours.includes(i as JourSemaine);
              return (
                <button
                  key={nom}
                  onClick={() => basculerJour(i as JourSemaine)}
                  aria-pressed={actif}
                  className={cx(
                    "min-h-11 rounded-lg text-[13px] font-semibold transition-colors",
                    actif ? "bg-primaire text-white" : "bg-gray-100 text-doux"
                  )}
                >
                  {nom}
                </button>
              );
            })}
          </div>
        </div>
        {(t.genre === "matin" || (t.genre ?? "une") === "une") && (
        <div className="flex items-center justify-between rounded-xl bg-fond px-4 py-1">
          <div>
            <p className="text-[15px] font-medium text-encre">À tour de rôle</p>
            <p className="text-xs text-doux">Pas toujours la même fille</p>
          </div>
          <Interrupteur actif={t.penible} onChange={(v) => setT({ ...t, penible: v })} label="À tour de rôle" />
        </div>
        )}
        <div className="flex items-center justify-between rounded-xl bg-fond px-4 py-1">
          <p className="text-[15px] font-medium text-encre">Active</p>
          <Interrupteur actif={t.active} onChange={(v) => setT({ ...t, active: v })} label="Tâche active" />
        </div>
        {existe && (
          <Bouton variante="danger" icone={<Trash2 className="size-4.5" />} onClick={onSupprimer}>
            Supprimer la tâche
          </Bouton>
        )}
      </div>
    </Feuille>
  );
}

/* ---------------- Ménages & linge ---------------- */

function ReglagesMenages() {
  const { donnees, modifier } = useStore();
  const [nouvelArticle, setNouvelArticle] = useState("");

  return (
    <>
      {donnees.menages.map((m) => (
        <div key={m.type}>
          <TitreSection>{m.libelle}</TitreSection>
          <Carte className="p-4">
            <Champ label="Durée estimée (minutes)">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={m.dureeMin}
                onChange={(e) =>
                  modifier((d) => ({
                    ...d,
                    menages: d.menages.map((x) => (x.type === m.type ? { ...x, dureeMin: Math.max(0, Number(e.target.value)) } : x)),
                  }))
                }
                className={classeInput}
              />
            </Champ>
            <p className="mt-4 mb-2 text-[13px] font-medium text-texte">Linge utilisé</p>
            <div className="grid grid-cols-2 gap-2">
              {donnees.articlesLinge.map((a) => (
                <label key={a.id} className="flex items-center justify-between gap-2 rounded-xl bg-fond py-1 pr-1 pl-3">
                  <span className="truncate text-[13px] text-texte">{a.nom}</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={m.linge[a.id] ?? 0}
                    onChange={(e) =>
                      modifier((d) => ({
                        ...d,
                        menages: d.menages.map((x) =>
                          x.type === m.type ? { ...x, linge: { ...x.linge, [a.id]: Math.max(0, Number(e.target.value)) } } : x
                        ),
                      }))
                    }
                    className="min-h-10 w-14 rounded-lg border border-bord bg-white text-center text-[15px] tabular-nums outline-none focus:border-primaire"
                  />
                </label>
              ))}
            </div>
          </Carte>
        </div>
      ))}

      <TitreSection>Articles de linge</TitreSection>
      <Carte className="divide-y divide-bord/70">
        {donnees.articlesLinge.map((a) => (
          <div key={a.id} className="flex items-center gap-2 px-4 py-1.5">
            <input
              value={a.nom}
              onChange={(e) =>
                modifier((d) => ({
                  ...d,
                  articlesLinge: d.articlesLinge.map((x) => (x.id === a.id ? { ...x, nom: e.target.value } : x)),
                }))
              }
              className={cx(classeInput, "flex-1 border-transparent bg-transparent px-2 hover:border-bord")}
              aria-label="Nom de l'article"
            />
            <BoutonIcone
              label={`Supprimer ${a.nom}`}
              className="text-pale hover:text-red-600"
              onClick={() => modifier((d) => ({ ...d, articlesLinge: d.articlesLinge.filter((x) => x.id !== a.id) }))}
            >
              <Trash2 className="size-4.5" />
            </BoutonIcone>
          </div>
        ))}
      </Carte>
      <div className="mt-3 flex gap-2">
        <input
          value={nouvelArticle}
          onChange={(e) => setNouvelArticle(e.target.value)}
          placeholder="Ex. Peignoirs"
          className={cx(classeInput, "flex-1")}
        />
        <Bouton
          icone={<Plus className="size-4.5" />}
          disabled={!nouvelArticle.trim()}
          onClick={() => {
            modifier((d) => ({ ...d, articlesLinge: [...d.articlesLinge, { id: nouvelId("l"), nom: nouvelArticle.trim() }] }));
            setNouvelArticle("");
          }}
        >
          Ajouter
        </Bouton>
      </div>
    </>
  );
}

/* ---------------- Général ---------------- */

function ReglagesGeneral() {
  const { donnees, modifier, reinitialiser, restaurer } = useStore();
  const [confirmer, setConfirmer] = useState(false);
  const [aRestaurer, setARestaurer] = useState<Donnees | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const fichierRef = useRef<HTMLInputElement>(null);

  const telecharger = () => {
    const contenu = JSON.stringify({ appli: "housekeeping-infinit", sauvegardeLe: new Date().toISOString(), donnees }, null, 1);
    const url = URL.createObjectURL(new Blob([contenu], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `sauvegarde-housekeeping-${today()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setMessage("Sauvegarde téléchargée. Gardez le fichier en lieu sûr (Google Drive, e-mail…).");
  };

  const lireFichier = async (f: File | undefined) => {
    if (!f) return;
    setMessage(null);
    try {
      const brut = JSON.parse(await f.text());
      const d = (brut?.donnees ?? brut) as Donnees;
      if (!Array.isArray(d?.employees) || !Array.isArray(d?.chambres) || !Array.isArray(d?.shifts)) throw new Error();
      setARestaurer(d);
    } catch {
      setMessage("Ce fichier n'est pas une sauvegarde de l'appli.");
    }
  };
  return (
    <>
      <TitreSection>Temps de travail</TitreSection>
      <Carte className="p-4">
        <p className="mb-3 text-[14px] leading-relaxed text-doux">
          Journée type : 1 h de nettoyage commun, pause du matin, chambres jusqu&apos;à midi, pause de midi, chambres jusqu&apos;à 15 h,
          puis 1 h à 1 h 30 de nettoyage.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Champ label="Pause du matin (min)" aide="Dès 4 h de travail.">
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={donnees.reglages.pauseMatinMin ?? 0}
              onChange={(e) =>
                modifier((d) => ({ ...d, reglages: { ...d.reglages, pauseMatinMin: Math.max(0, Number(e.target.value)) } }))
              }
              className={classeInput}
            />
          </Champ>
          <Champ label="Pause de midi (min)" aide="Dès 6 h de travail.">
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={donnees.reglages.pauseMin}
              onChange={(e) =>
                modifier((d) => ({ ...d, reglages: { ...d.reglages, pauseMin: Math.max(0, Number(e.target.value)) } }))
              }
              className={classeInput}
            />
          </Champ>
        </div>
      </Carte>

      <TitreSection>🔀 Répartition</TitreSection>
      <Carte className="p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[15px] font-semibold text-encre">Automatique</p>
            <p className="text-[13px] leading-snug text-doux">
              Chaque jour est réparti et envoyé tout seul. Les tâches tournent au hasard, sans redonner toujours la même chose à
              la même personne. On peut toujours modifier à la main.
            </p>
          </div>
          <Interrupteur
            actif={donnees.reglages.repartitionAuto !== false}
            onChange={(v) => modifier((d) => ({ ...d, reglages: { ...d.reglages, repartitionAuto: v } }))}
            label="Répartition automatique"
          />
        </div>
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-black/5 pt-4">
          <div>
            <p className="text-[15px] font-semibold text-encre">Chacune dans sa chambre</p>
            <p className="text-[13px] leading-snug text-doux">
              Chaque fille travaille seule : une seule personne par chambre et par tâche, personne ne travaille ensemble. Vous
              pouvez toujours ajouter quelqu'un à la main sur une tâche.
            </p>
          </div>
          <Interrupteur
            actif={donnees.reglages.chacunSepare !== false}
            onChange={(v) => modifier((d) => ({ ...d, reglages: { ...d.reglages, chacunSepare: v } }))}
            label="Chacune dans sa chambre"
          />
        </div>
      </Carte>

      <TitreSection>💾 Sauvegarde</TitreSection>
      <Carte className="p-4">
        <p className="text-[14px] leading-relaxed text-doux">
          {PARTAGE_ACTIF
            ? "Tout est déjà gardé en ligne. Une sauvegarde en plus, de temps en temps, ne fait pas de mal."
            : "Bêta : les données sont sur ce téléphone uniquement. Si l'historique de Chrome est effacé, elles disparaissent : téléchargez une sauvegarde régulièrement."}
        </p>
        <div className="mt-3 flex flex-col gap-2">
          <Bouton icone={<Download className="h-4.5 w-4.5" />} onClick={telecharger}>
            Télécharger une sauvegarde
          </Bouton>
          <Bouton variante="secondaire" icone={<Upload className="h-4.5 w-4.5" />} onClick={() => fichierRef.current?.click()}>
            Restaurer une sauvegarde
          </Bouton>
        </div>
        <input
          ref={fichierRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            lireFichier(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {message && <p className="mt-3 rounded-2xl bg-fond px-4 py-3 text-[14px] text-encre">{message}</p>}
      </Carte>

      <TitreSection>Données d&apos;exemple</TitreSection>
      <Carte className="p-4">
        <p className="text-sm text-doux">Réinitialiser remet les données d&apos;exemple (à éviter une fois l&apos;appli utilisée pour de vrai).</p>
        <Bouton variante="danger" className="mt-3" icone={<RotateCcw className="size-4.5" />} onClick={() => setConfirmer(true)}>
          Réinitialiser les données
        </Bouton>
      </Carte>

      <Feuille
        ouverte={!!aRestaurer}
        onFermer={() => setARestaurer(null)}
        titre="Restaurer cette sauvegarde ?"
        pied={
          <div className="flex gap-2">
            <Bouton variante="secondaire" className="flex-1" onClick={() => setARestaurer(null)}>
              Annuler
            </Bouton>
            <Bouton
              className="flex-1"
              onClick={() => {
                if (aRestaurer) restaurer(aRestaurer);
                setARestaurer(null);
                setMessage("Sauvegarde restaurée.");
              }}
            >
              Restaurer
            </Bouton>
          </div>
        }
      >
        <p className="text-[15px] leading-relaxed text-texte">
          Les données actuelles seront remplacées par celles du fichier ({nombre(aRestaurer?.employees.length ?? 0, "fille")},{" "}
          {nombre(aRestaurer?.shifts.length ?? 0, "jour")} d&apos;horaire, {nombre(Object.keys(aRestaurer?.repartitions ?? {}).length, "répartition")},{" "}
          {nombre(aRestaurer?.messages?.length ?? 0, "message")}).
        </p>
      </Feuille>

      <Feuille
        ouverte={confirmer}
        onFermer={() => setConfirmer(false)}
        titre="Tout réinitialiser ?"
        pied={
          <div className="flex gap-2">
            <Bouton variante="secondaire" className="flex-1" onClick={() => setConfirmer(false)}>
              Annuler
            </Bouton>
            <Bouton
              variante="danger"
              className="flex-1"
              onClick={() => {
                reinitialiser();
                setConfirmer(false);
              }}
            >
              Réinitialiser
            </Bouton>
          </div>
        }
      >
        <p className="text-[15px] text-texte">
          Les horaires, répartitions et réglages seront remplacés par les données d&apos;exemple.
        </p>
      </Feuille>
    </>
  );
}
