"use client";

/** Carte « Horaires de la semaine » + petites cartes de chiffres (écran Horaire, comme sur la maquette). */
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { fromISO, JOURS_COURTS, JOURS_LONGS, mondayOf, today, weekDays } from "@/lib/dates";
import { fillesPresentes, shiftDe } from "@/lib/repartition";
import { useStore } from "@/lib/store";
import type { ISODate } from "@/lib/types";
import { Avatar, Carte, cx, teinte } from "./ui";

/** "08:00" → "8h", "08:30" → "8h30" */
const heureCourte = (h: string | null) => {
  if (!h) return "";
  const [hh, mm] = h.split(":");
  return `${Number(hh)}h${mm === "00" ? "" : mm}`;
};

/**
 * Horaires de toute l'équipe, un jour à la fois (proposition B).
 * À montrer SEULEMENT à la gouvernante et à Nicolas : les filles ne voient que leurs propres horaires.
 */
export function CarteSemaineEquipe({
  date = today(),
  lienPlanning = true,
  action,
}: {
  date?: ISODate;
  /** Lien « Tout voir » vers le planning. */
  lienPlanning?: boolean;
  /** Bouton sous la liste, pour le jour choisi (ex. « Répartition du jour »). */
  action?: (jour: ISODate) => ReactNode;
}) {
  const { donnees } = useStore();
  const lundi = mondayOf(date);
  const jours = weekDays(lundi);
  const filles = donnees.employees.filter((e) => e.actif);
  const recus = new Set(donnees.envois.filter((e) => e.lundi === lundi).map((e) => e.employeeId));
  const [choisi, setChoisi] = useState<ISODate>(jours.includes(today()) ? today() : lundi);
  const jour = jours.includes(choisi) ? choisi : jours.includes(today()) ? today() : lundi;
  const k = jours.indexOf(jour);

  const infos = (d: ISODate) => {
    const travail = filles.flatMap((f) => {
      const s = shiftDe(donnees, f.id, d);
      return s && !s.conge && s.debut ? [{ f, s }] : [];
    });
    travail.sort((x, y) => (x.s.debut ?? "").localeCompare(y.s.debut ?? "") || x.f.prenom.localeCompare(y.f.prenom));
    return {
      travail,
      conge: filles.filter((f) => shiftDe(donnees, f.id, d)?.conge),
      inconnu: filles.filter((f) => !shiftDe(donnees, f.id, d)),
    };
  };
  const j = infos(jour);

  return (
    <Carte className="overflow-hidden p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="min-w-0 truncate text-[17px] font-bold tracking-tight text-encre">🗓️ Horaires de l&apos;équipe</h2>
        {lienPlanning && (
          <Link
            href={`/planning/?semaine=${lundi}`}
            aria-label="Voir tout le planning"
            className="flex min-h-11 shrink-0 items-center gap-0.5 whitespace-nowrap pl-2 text-[14px] font-medium text-doux"
          >
            <span className="hidden xs:inline">Tout voir</span> <ChevronRight className="h-5 w-5" />
          </Link>
        )}
      </div>

      <div className="-mx-1 grid grid-cols-7 gap-0.5">
        {jours.map((d, i) => {
          const actif = d === jour;
          const n = infos(d).travail.length;
          return (
            <button
              key={d}
              type="button"
              onClick={() => setChoisi(d)}
              aria-pressed={actif}
              aria-label={`${JOURS_LONGS[i]} ${fromISO(d).getDate()} : ${n} au travail`}
              className={cx(
                "flex min-h-16 flex-col items-center justify-center rounded-2xl transition",
                actif ? "bg-primaire text-white shadow-bouton" : d === today() ? "bg-primaire-clair text-encre" : "text-encre active:bg-gray-100"
              )}
            >
              <span className={cx("text-[11px] font-semibold uppercase", actif ? "text-white/80" : "text-doux")}>{JOURS_COURTS[i]}</span>
              <span className="text-[18px] font-bold leading-tight tabular-nums">{fromISO(d).getDate()}</span>
              <span className={cx("text-[11px] font-semibold tabular-nums", actif ? "text-white/90" : "text-primaire")}>{n} 👤</span>
            </button>
          );
        })}
      </div>

      <p className="mb-1 mt-4 text-[13px] font-bold uppercase tracking-wider text-doux">
        {JOURS_LONGS[k]} {fromISO(jour).getDate()} · {j.travail.length} au travail
      </p>
      {j.travail.length === 0 ? (
        <p className="py-3 text-[15px] text-pale">Personne ne travaille ce jour-là.</p>
      ) : (
        <div className="divide-y divide-black/5">
          {j.travail.map(({ f, s }) => (
            <div key={f.id} className="flex min-h-14 items-center gap-3">
              <Avatar prenom={f.prenom} couleur={f.couleur} taille={38} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-semibold text-encre">{f.prenom}</span>
                <span className="block text-[12px] text-doux">{f.statut === "etudiante" ? "Étudiante" : "Fixe"}</span>
              </span>
              <span
                className="shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-[14px] font-bold tabular-nums"
                style={{ background: teinte(f.couleur, 0.14), color: f.couleur }}
              >
                {heureCourte(s.debut)} – {heureCourte(s.fin)}
              </span>
            </div>
          ))}
        </div>
      )}

      {j.conge.length > 0 && (
        <>
          <p className="mb-2 mt-3 text-[13px] font-bold uppercase tracking-wider text-doux">⛱️ En congé</p>
          <div className="flex flex-wrap gap-1.5">
            {j.conge.map((f) => (
              <span key={f.id} className="rounded-full bg-conge-clair px-3 py-1.5 text-[13px] font-semibold text-conge">
                {f.prenom}
              </span>
            ))}
          </div>
        </>
      )}
      {j.inconnu.length > 0 && (
        <p className="mt-3 text-[13px] text-doux">Pas d&apos;horaire : {j.inconnu.map((f) => f.prenom).join(", ")}</p>
      )}

      {action && <div className="mt-4">{action(jour)}</div>}

      <p className="mt-3 text-[12px] text-pale">
        {recus.size}/{filles.length} horaires reçus cette semaine
      </p>
    </Carte>
  );
}

export function ChiffresSemaine({ date = today() }: { date?: ISODate }) {
  const { donnees } = useStore();
  const lundi = mondayOf(date);
  const jours = weekDays(lundi);
  const jour = jours.includes(today()) ? today() : lundi;
  const presentes = fillesPresentes(donnees, jour).length;
  const prets = jours.filter((d) => donnees.repartitions[d]?.statut === "envoyee").length;
  return (
    <div className="grid grid-cols-2 gap-3">
      <Carte className="p-4">
        <p className="text-[15px] font-bold text-encre">👥 Présentes</p>
        <p className="mt-1 text-[32px] font-extrabold leading-none text-primaire tabular-nums">{presentes}</p>
        <p className="mt-1 text-[13px] text-doux">{jour === today() ? "aujourd'hui" : "lundi"}</p>
      </Carte>
      <Carte className="p-4">
        <p className="text-[15px] font-bold text-encre">✨ Complété</p>
        <p className="mt-1 text-[32px] font-extrabold leading-none text-primaire tabular-nums">
          {prets}
          <span className="text-xl text-primaire/60">/7</span>
        </p>
        <p className="mt-1 text-[13px] text-doux">jours de planning</p>
      </Carte>
    </div>
  );
}
