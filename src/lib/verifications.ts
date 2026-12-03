/**
 * Vérifications automatiques des données (onglet Suivi de Nicolas) :
 * ce qui pourrait donner une mauvaise répartition ou un oubli.
 */
import { addDays, formatJourMoyen, today } from "./dates";
import { alertesBatiments, chargeCarte, fillesPresentes, tachesDuJour } from "./repartition";
import { SECTEURS, type Donnees } from "./types";

export interface Verification {
  niveau: "erreur" | "attention" | "ok";
  titre: string;
  detail?: string;
}

const JOURS = 7;

export function verifierDonnees(d: Donnees): Verification[] {
  const v: Verification[] = [];
  const nb = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

  const sansSecteur = d.chambres.filter((c) => c.active && !(c.secteurs ?? []).length);
  if (sansSecteur.length)
    v.push({
      niveau: "attention",
      titre: `${nb(sansSecteur.length, "chambre")} sans secteur`,
      detail: sansSecteur.map((c) => c.numero).join(", "),
    });

  const tachesKo = d.taches.filter((t) => t.active && (t.jours.length === 0 || t.dureeMin <= 0));
  if (tachesKo.length)
    v.push({ niveau: "attention", titre: "Tâches sans jour ou sans durée", detail: tachesKo.map((t) => t.nom).join(", ") });

  const secteurKo = d.taches.filter(
    (t) => t.active && t.genre === "secteur" && !(SECTEURS as readonly string[]).includes(t.secteur ?? "")
  );
  if (secteurKo.length) v.push({ niveau: "erreur", titre: "Tâches « par secteur » sans secteur", detail: secteurKo.map((t) => t.nom).join(", ") });

  const sansStatut = d.employees.filter((e) => e.actif && !e.statut);
  if (sansStatut.length)
    v.push({ niveau: "attention", titre: "Filles sans statut fixe / étudiante", detail: sansStatut.map((e) => e.prenom).join(", ") });

  // Les 7 prochains jours
  const sansHoraire: string[] = [];
  const peuDeFilles: string[] = [];
  for (let i = 0; i < JOURS; i++) {
    const date = addDays(today(), i);
    const presentes = fillesPresentes(d, date);
    const jour = formatJourMoyen(date);
    if (presentes.length === 0) {
      sansHoraire.push(jour);
      continue;
    }
    if (presentes.length < SECTEURS.length) peuDeFilles.push(`${jour} (${presentes.length})`);
    const r = d.repartitions[date];
    if (!r) continue;
    const bat = alertesBatiments(d, r.cartes);
    if (bat.length) v.push({ niveau: "attention", titre: `${jour} : étudiante sans fixe`, detail: bat.join(", ") });
    for (const c of r.cartes) {
      const p = presentes.find((x) => x.employee.id === c.employeeId);
      if (!p) {
        v.push({ niveau: "attention", titre: `${jour} : ${prenom(d, c.employeeId)} n'a plus d'horaire`, detail: "Répartition à refaire" });
        continue;
      }
      const charge = chargeCarte(d, c);
      if (charge > p.capacite * 1.15)
        v.push({
          niveau: "attention",
          titre: `${jour} : ${prenom(d, c.employeeId)} trop chargée`,
          detail: `${Math.round(charge / 6) / 10} h de travail pour ${Math.round(p.capacite / 6) / 10} h disponibles`,
        });
    }
    const donnees = new Set(r.cartes.flatMap((c) => c.chambres.map((x) => x.chambreId)));
    const oubliees = (d.chambresDuJour[date] ?? []).filter((c) => !donnees.has(c.chambreId)).length;
    const tachesDonnees = new Set(r.cartes.flatMap((c) => c.taches.map((x) => x.tacheId)));
    const tachesOubliees = tachesDuJour(d, date).filter((t) => t.genre !== "calme" && !tachesDonnees.has(t.id)).length;
    if (oubliees + tachesOubliees)
      v.push({
        niveau: "erreur",
        titre: `${jour} : rien de prévu pour ${nb(oubliees + tachesOubliees, "élément")}`,
        detail: `${nb(oubliees, "chambre")}, ${nb(tachesOubliees, "tâche")} sans personne`,
      });
  }
  if (sansHoraire.length) v.push({ niveau: "attention", titre: "Jours sans aucun horaire", detail: sansHoraire.join(", ") });
  if (peuDeFilles.length)
    v.push({ niveau: "attention", titre: "Moins de 4 filles (un secteur partagé)", detail: peuDeFilles.join(", ") });

  if (v.length === 0) v.push({ niveau: "ok", titre: "Tout est en ordre", detail: `Données et répartitions des ${JOURS} prochains jours` });
  return v;
}

function prenom(d: Donnees, id: string) {
  return d.employees.find((e) => e.id === id)?.prenom ?? "Ancienne collègue";
}
