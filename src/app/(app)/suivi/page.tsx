"use client";

import { AlertTriangle, Check, CheckCircle2, Download, RefreshCw, Trash2, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { EnTete, Page } from "@/components/shell";
import { Avatar, Bouton, BoutonIcone, Carte, CarteAccueil, cx, StatAccueil, TitreSection } from "@/components/ui";
import { PARTAGE_ACTIF, VERSION } from "@/config";
import { addDays, today } from "@/lib/dates";
import { lireJournal, resumeAppareil, viderJournal, type ErreurJournal } from "@/lib/journal";
import { couleurParticipant, nomParticipant } from "@/lib/messages";
import { useStore } from "@/lib/store";
import { verifierDonnees } from "@/lib/verifications";

const quand = (iso: string) =>
  new Date(iso).toLocaleString("fr-BE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export default function SuiviPage() {
  const { donnees, session, synchro, enAttente, majSignalement } = useStore();
  const router = useRouter();
  const [journal, setJournal] = useState<ErreurJournal[]>([]);
  const [infos, setInfos] = useState({ appareil: "", stockage: 0, horsLigne: false, installee: false });
  const [voirRegles, setVoirRegles] = useState(false);

  useEffect(() => {
    if (session && session.role !== "admin") router.replace("/");
  }, [session, router]);

  useEffect(() => {
    setJournal(lireJournal().reverse());
    let stockage = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) ?? "";
        stockage += k.length + (localStorage.getItem(k)?.length ?? 0);
      }
    } catch {}
    setInfos({
      appareil: resumeAppareil(),
      stockage,
      horsLigne: !!navigator.serviceWorker?.controller,
      installee: window.matchMedia("(display-mode: standalone)").matches,
    });
  }, []);

  const verifs = useMemo(() => verifierDonnees(donnees), [donnees]);
  const signalements = [...(donnees.signalements ?? [])].sort((a, b) => b.creeLe.localeCompare(a.creeLe));
  const aRegler = signalements.filter((s) => !s.regle);
  const visibles = voirRegles ? signalements : aRegler;
  const problemes = verifs.filter((v) => v.niveau !== "ok").length;

  const repJours = Array.from({ length: 14 }, (_, i) => donnees.repartitions[addDays(today(), i)]).filter(Boolean);
  const auto = repJours.filter((r) => r.auto).length;

  const forcerMiseAJour = async () => {
    try {
      const regs = (await navigator.serviceWorker?.getRegistrations()) ?? [];
      await Promise.all(regs.map((r) => r.unregister()));
      const cles = (await caches?.keys()) ?? [];
      await Promise.all(cles.map((k) => caches.delete(k)));
    } catch {}
    location.reload();
  };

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
  };

  return (
    <>
      <EnTete titre="Suivi de l'appli" sousTitre="Espace de Nicolas" />
      <Page>
        <CarteAccueil
          className="animate-apparition"
          surtitre={`Version ${VERSION}`}
          titre={aRegler.length + problemes === 0 ? "Tout va bien ✨" : "À regarder 👀"}
          sousTitre={PARTAGE_ACTIF ? (synchro === "partage" ? "Partage en ligne actif" : "Connexion au partage…") : "Mode d'essai : données sur ce téléphone"}
        >
          <div className="flex gap-2.5">
            <StatAccueil valeur={aRegler.length} libelle="À régler" />
            <StatAccueil valeur={problemes} libelle="Alertes" />
            <StatAccueil valeur={journal.length} libelle="Erreurs" />
          </div>
        </CarteAccueil>

        <TitreSection
          action={
            signalements.length > aRegler.length ? (
              <button type="button" onClick={() => setVoirRegles((v) => !v)} className="min-h-11 text-[13px] font-semibold text-primaire">
                {voirRegles ? "Masquer les réglés" : "Voir les réglés"}
              </button>
            ) : undefined
          }
        >
          💬 Signalements de l&apos;équipe
        </TitreSection>
        {visibles.length === 0 ? (
          <Carte className="p-5 text-[15px] text-doux">
            Aucun signalement pour l&apos;instant. Chacune peut en envoyer depuis ⚙️ → « Signaler un problème ou une idée ».
          </Carte>
        ) : (
          <div className="flex flex-col gap-3">
            {visibles.map((s) => (
              <Carte key={s.id} className={cx("p-4", s.regle && "opacity-60")}>
                <div className="flex items-center gap-3">
                  <Avatar prenom={nomParticipant(donnees, s.auteur)} couleur={couleurParticipant(donnees, s.auteur)} taille={38} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-bold text-encre">{nomParticipant(donnees, s.auteur)}</p>
                    <p className="text-[12px] text-doux">{quand(s.creeLe)}</p>
                  </div>
                  <BoutonIcone
                    label={s.regle ? "Remettre à régler" : "Marquer comme réglé"}
                    onClick={() => majSignalement(s.id, (x) => ({ ...x, regle: !x.regle }))}
                    className={s.regle ? "text-doux" : "bg-primaire-clair text-primaire"}
                  >
                    {s.regle ? <Undo2 className="h-5 w-5" /> : <Check className="h-5 w-5" />}
                  </BoutonIcone>
                  <BoutonIcone label="Supprimer" onClick={() => majSignalement(s.id, () => null)} className="text-pale">
                    <Trash2 className="h-4.5 w-4.5" />
                  </BoutonIcone>
                </div>
                <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed text-encre">{s.texte}</p>
                <p className="mt-2 text-[12px] leading-snug text-doux">
                  {[s.page, s.version && `v${s.version}`, s.appareil].filter(Boolean).join(" · ")}
                </p>
                {!!s.erreurs?.length && (
                  <div className="mt-2 rounded-xl bg-red-50 p-2.5 font-mono text-[11px] leading-snug text-red-800">
                    {s.erreurs.map((e, i) => (
                      <p key={i} className="break-words">
                        {e}
                      </p>
                    ))}
                  </div>
                )}
              </Carte>
            ))}
          </div>
        )}

        <TitreSection>🔎 Vérifications automatiques</TitreSection>
        <Carte className="divide-y divide-bord/70">
          {verifs.map((v, i) => (
            <div key={i} className="flex items-start gap-3 px-4 py-3">
              {v.niveau === "ok" ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className={cx("mt-0.5 h-5 w-5 shrink-0", v.niveau === "erreur" ? "text-red-600" : "text-amber-500")} />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold leading-snug text-encre">{v.titre}</p>
                {v.detail && <p className="text-[13px] leading-snug text-doux">{v.detail}</p>}
              </div>
            </div>
          ))}
        </Carte>

        <TitreSection
          action={
            journal.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  viderJournal();
                  setJournal([]);
                }}
                className="min-h-11 text-[13px] font-semibold text-primaire"
              >
                Vider
              </button>
            ) : undefined
          }
        >
          🐞 Erreurs de ce téléphone
        </TitreSection>
        <Carte className="divide-y divide-bord/70">
          {journal.length === 0 ? (
            <p className="p-4 text-[15px] text-doux">Aucune erreur enregistrée sur ce téléphone.</p>
          ) : (
            journal.slice(0, 20).map((e, i) => (
              <div key={i} className="px-4 py-3">
                <p className="text-[12px] text-doux">
                  {quand(e.t)} · {e.page}
                </p>
                <p className="break-words font-mono text-[12px] leading-snug text-red-800">{e.message}</p>
              </div>
            ))
          )}
        </Carte>
        <p className="mt-2 px-1 text-xs text-doux">
          Les erreurs des autres téléphones arrivent avec leurs signalements.
        </p>

        <TitreSection>📊 En chiffres</TitreSection>
        <Carte className="grid grid-cols-2 gap-2 p-3">
          {[
            ["Filles actives", donnees.employees.filter((e) => e.actif).length],
            ["Chambres", donnees.chambres.filter((c) => c.active).length],
            ["Tâches", donnees.taches.filter((t) => t.active).length],
            ["Répartitions (14 j)", `${repJours.length} · ${auto} auto`],
            ["Messages", donnees.messages.length],
            ["En attente d'envoi", enAttente.size],
          ].map(([l, v]) => (
            <div key={String(l)} className="rounded-2xl bg-fond px-3.5 py-3">
              <p className="text-[12px] text-doux">{l}</p>
              <p className="text-lg font-bold text-encre tabular-nums">{v}</p>
            </div>
          ))}
        </Carte>

        <TitreSection>📱 Ce téléphone</TitreSection>
        <Carte className="divide-y divide-bord/70 text-[14px]">
          {[
            ["Appareil", infos.appareil],
            ["Appli installée", infos.installee ? "Oui" : "Non (navigateur)"],
            ["Marche sans internet", infos.horsLigne ? "Oui" : "Pas encore"],
            ["Place utilisée", `${Math.round(infos.stockage / 1024)} Ko sur ~5 000 Ko`],
          ].map(([l, v]) => (
            <div key={l} className="flex justify-between gap-3 px-4 py-3">
              <span className="text-doux">{l}</span>
              <span className="text-right font-semibold text-encre">{v}</span>
            </div>
          ))}
        </Carte>

        <TitreSection>🛠️ Outils</TitreSection>
        <div className="flex flex-col gap-2 pb-6">
          <Bouton variante="secondaire" icone={<RefreshCw className="h-4.5 w-4.5" />} onClick={forcerMiseAJour}>
            Forcer la mise à jour de l&apos;appli
          </Bouton>
          <Bouton variante="secondaire" icone={<Download className="h-4.5 w-4.5" />} onClick={telecharger}>
            Télécharger une sauvegarde
          </Bouton>
        </div>
      </Page>
    </>
  );
}
