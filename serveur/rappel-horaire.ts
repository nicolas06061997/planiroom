/**
 * Rappel automatique « envoie ton horaire » (Web Push).
 *
 * À appeler une fois par semaine, le DIMANCHE à 18h (heure belge), par un planificateur
 * (cron de l'hébergeur, ou un service gratuit comme cron-job.org qui appelle cette URL).
 * Le service regarde la semaine suivante : il envoie une notification seulement aux filles
 * dont l'horaire n'est pas encore arrivé (aucun envoi pour le lundi prochain).
 *
 * À héberger avec `notifier.ts` et `lire-horaire.ts`. Mêmes variables :
 *   FIREBASE_URL, CODE_HOTEL, APP_URL, VAPID_PUBLIQUE, VAPID_PRIVEE, VAPID_CONTACT.
 * Option : protéger l'appel avec un secret (?cle=...) via la variable RAPPEL_CLE.
 */
import * as webpush from "web-push";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};
const repondre = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { "Content-Type": "application/json", ...CORS } });

interface Abonnement {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** Lundi (AAAA-MM-JJ) de la semaine PROCHAINE, en heure belge. */
function lundiProchain(): string {
  const maintenant = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Brussels" }));
  const jour = (maintenant.getDay() + 6) % 7; // 0 = lundi
  const lundi = new Date(maintenant);
  lundi.setDate(maintenant.getDate() - jour + 7);
  return `${lundi.getFullYear()}-${String(lundi.getMonth() + 1).padStart(2, "0")}-${String(lundi.getDate()).padStart(2, "0")}`;
}

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: CORS });
}

async function traiter(req: Request): Promise<Response> {
  const { FIREBASE_URL, CODE_HOTEL, APP_URL, VAPID_PUBLIQUE, VAPID_PRIVEE, VAPID_CONTACT, RAPPEL_CLE } = process.env;
  if (!FIREBASE_URL || !CODE_HOTEL || !VAPID_PUBLIQUE || !VAPID_PRIVEE) return repondre({ erreur: "Service non configuré." }, 500);
  if (RAPPEL_CLE && new URL(req.url).searchParams.get("cle") !== RAPPEL_CLE) return repondre({ erreur: "Non autorisé." }, 401);

  const fb = FIREBASE_URL.replace(/\/$/, "");
  const lire = async <T,>(chemin: string): Promise<T | null> => {
    const r = await fetch(`${fb}/${chemin}.json`);
    return r.ok ? ((await r.json()) as T | null) : null;
  };

  const lundi = lundiProchain();
  // Déjà envoyé pour ce lundi ? (évite les doublons si le planificateur rappelle plusieurs fois.)
  if (await lire<boolean>(`rappels-envoyes/${CODE_HOTEL}/${lundi}`)) return repondre({ envoyes: 0, deja: true });

  const [employes, envois, abonnements] = await Promise.all([
    lire<Record<string, { prenom: string; actif?: boolean }>>(`hotels/${CODE_HOTEL}/employees`),
    lire<Record<string, { employeeId: string; lundi: string }>>(`hotels/${CODE_HOTEL}/envois`),
    lire<Record<string, Record<string, Abonnement>>>(`push/${CODE_HOTEL}`),
  ]);
  if (!employes) return repondre({ erreur: "Aucune donnée." }, 404);
  await fetch(`${fb}/rappels-envoyes/${CODE_HOTEL}/${lundi}.json`, { method: "PUT", body: "true" });

  const aEnvoye = new Set(Object.values(envois ?? {}).filter((e) => e.lundi === lundi).map((e) => e.employeeId));
  const aPrevenir = Object.entries(employes)
    .filter(([id, e]) => e.actif !== false && !aEnvoye.has(id))
    .map(([id]) => id);

  const charge = JSON.stringify({
    titre: "Housekeeping Infinit",
    corps: "📸 Pense à envoyer ton horaire de la semaine prochaine (capture Shifter).",
    url: `${(APP_URL ?? "").replace(/\/$/, "")}/horaire/`,
    tag: "rappel-horaire",
  });

  webpush.setVapidDetails(VAPID_CONTACT || "mailto:contact@exemple.be", VAPID_PUBLIQUE, VAPID_PRIVEE);
  let envoyes = 0;
  await Promise.all(
    aPrevenir.flatMap((p) =>
      Object.entries(abonnements?.[p] ?? {}).map(async ([id, abo]) => {
        try {
          await webpush.sendNotification(abo, charge, { TTL: 6 * 3600 });
          envoyes++;
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) await fetch(`${fb}/push/${CODE_HOTEL}/${p}/${id}.json`, { method: "DELETE" });
        }
      })
    )
  );
  return repondre({ lundi, aPrevenir: aPrevenir.length, envoyes });
}

export const POST = traiter;
export const GET = traiter; // pratique pour un planificateur qui n'appelle qu'en GET
