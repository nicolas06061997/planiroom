"use client";

import { Send } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { VERSION } from "@/config";
import { lireJournal, resumeAppareil } from "@/lib/journal";
import { moiDe, useStore } from "@/lib/store";
import { Bouton, Feuille } from "./ui";

/** Fenêtre « Signaler un problème ou une idée » : le message arrive dans l'onglet Suivi de Nicolas. */
export function FeuilleSignalement({ ouverte, onFermer }: { ouverte: boolean; onFermer: () => void }) {
  const { session, signaler } = useStore();
  const pathname = usePathname();
  const [texte, setTexte] = useState("");
  const [envoye, setEnvoye] = useState(false);
  const moi = moiDe(session);

  const fermer = () => {
    onFermer();
    setTimeout(() => setEnvoye(false), 300);
  };

  const envoyer = () => {
    if (!moi || !texte.trim()) return;
    signaler({
      auteur: moi,
      texte: texte.trim(),
      page: pathname,
      version: VERSION,
      appareil: resumeAppareil(),
      erreurs: lireJournal()
        .slice(-3)
        .map((e) => `${e.t.slice(0, 16).replace("T", " ")} · ${e.page} · ${e.message}`),
    });
    setTexte("");
    setEnvoye(true);
  };

  return (
    <Feuille
      ouverte={ouverte}
      onFermer={fermer}
      titre={envoye ? "Merci ! 🙏" : "Un problème ? Une idée ?"}
      pied={
        envoye ? (
          <Bouton pleineLargeur onClick={fermer}>
            Fermer
          </Bouton>
        ) : (
          <Bouton pleineLargeur icone={<Send className="h-4.5 w-4.5" />} onClick={envoyer} disabled={!texte.trim()}>
            Envoyer à Nicolas
          </Bouton>
        )
      }
    >
      {envoye ? (
        <p className="text-[15px] leading-relaxed text-texte">Nicolas a bien reçu votre message. Il s&apos;en occupe dès que possible.</p>
      ) : (
        <>
          <p className="mb-3 text-[15px] leading-relaxed text-doux">
            Quelque chose ne marche pas, ou vous avez une idée pour améliorer l&apos;appli ? Expliquez simplement.
          </p>
          <textarea
            value={texte}
            onChange={(e) => setTexte(e.target.value)}
            rows={5}
            placeholder="Ex. Je ne vois pas mes chambres de demain…"
            className="block w-full rounded-2xl border border-bord bg-white p-4 text-base text-encre outline-none focus:border-primaire"
          />
        </>
      )}
    </Feuille>
  );
}
