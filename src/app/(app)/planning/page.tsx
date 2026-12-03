"use client";

import { BandeauInstallation } from "@/components/Installation";
import { ChevronLeft, ChevronRight, Shuffle } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { CarteSemaineEquipe } from "@/components/SemaineEquipe";
import { EnTete, Page } from "@/components/shell";
import { Bouton, CarteAccueil, StatAccueil } from "@/components/ui";
import { addDays, formatSemaineCourte, fromISO, mondayOf, today, weekDays } from "@/lib/dates";
import { fillesPresentes } from "@/lib/repartition";
import { estChef, useStore } from "@/lib/store";

export default function PlanningPage() {
  return (
    <Suspense>
      <Planning />
    </Suspense>
  );
}

function Planning() {
  const { donnees, session } = useStore();
  const router = useRouter();
  const params = useSearchParams();
  const lundi = mondayOf(params.get("semaine") ?? today());
  const jours = weekDays(lundi);
  const estAdmin = estChef(session);

  // Le planning de toute l'équipe : seulement pour la gouvernante et Nicolas.
  useEffect(() => {
    if (session && !estChef(session)) router.replace("/horaire/");
  }, [session, router]);
  const filles = donnees.employees.filter((e) => e.actif);

  const allerSemaine = (n: number) => router.replace(`/planning/?semaine=${addDays(lundi, n * 7)}`, { scroll: false });

  const envoyees = new Set(donnees.envois.filter((e) => e.lundi === lundi).map((e) => e.employeeId));
  const nbRecues = filles.filter((f) => envoyees.has(f.id)).length;
  const jourCible = jours.includes(today()) ? today() : lundi;
  const nbReparties = jours.filter((d) => donnees.repartitions[d]?.statut === "envoyee").length;

  return (
    <>
      <EnTete />
      <Page>
        <CarteAccueil
          className="animate-apparition"
          surtitre={`${lundi === mondayOf(today()) ? "Cette semaine" : "Semaine"} · ${fromISO(lundi).getFullYear()}`}
          titre={formatSemaineCourte(lundi)}
          droite={
            <div className="-mr-2 -mt-1 flex">
              <button
                type="button"
                aria-label="Semaine précédente"
                onClick={() => allerSemaine(-1)}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15 transition active:scale-95"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                aria-label="Semaine suivante"
                onClick={() => allerSemaine(1)}
                className="ml-2 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 transition active:scale-95"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          }
        >
          <div className="flex gap-2.5">
            <StatAccueil valeur={`${nbRecues}/${filles.length}`} libelle="Horaires" />
            <StatAccueil valeur={fillesPresentes(donnees, jourCible).length} libelle={jourCible === today() ? "Présentes" : "Lundi"} />
            <StatAccueil valeur={`${nbReparties}/7`} libelle="Jours prêts" />
          </div>
          <p className="mt-3 text-[14px] text-white/80">
            {nbRecues === filles.length
              ? "Tous les horaires de la semaine sont arrivés."
              : `Horaire attendu : ${filles.filter((f) => !envoyees.has(f.id)).map((f) => f.prenom).join(", ")}`}
          </p>
          {estAdmin && (
            <Bouton
              variante="blanc"
              taille="grand"
              pleineLargeur
              className="mt-4"
              icone={<Shuffle className="h-5 w-5" />}
              onClick={() => router.push(`/repartition/?date=${jourCible}`)}
            >
              Répartir les tâches
            </Bouton>
          )}
        </CarteAccueil>

        <BandeauInstallation className="mt-4" />

        {lundi !== mondayOf(today()) && (
          <button
            type="button"
            className="mx-auto mt-3 block min-h-11 px-4 text-sm font-semibold text-primaire"
            onClick={() => router.replace("/planning/", { scroll: false })}
          >
            Revenir à cette semaine
          </button>
        )}

        <div className="mt-4">
          <CarteSemaineEquipe
            key={lundi}
            date={lundi}
            lienPlanning={false}
            action={(jour) => {
              const rep = donnees.repartitions[jour];
              return (
                <Bouton
                  variante="secondaire"
                  pleineLargeur
                  icone={<Shuffle className="h-4.5 w-4.5" />}
                  onClick={() => router.push(`/repartition/?date=${jour}`)}
                >
                  {rep ? "Répartition du jour" : "Répartir ce jour"}
                </Bouton>
              );
            }}
          />
        </div>
      </Page>
    </>
  );
}
