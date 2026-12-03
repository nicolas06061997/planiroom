"use client";

/**
 * Journal des erreurs de CE téléphone (pour l'onglet Suivi de Nicolas).
 * Les erreurs sont gardées dans le téléphone (50 au maximum) et jointes aux signalements.
 */

export interface ErreurJournal {
  t: string;
  message: string;
  page: string;
}

const CLE = "planiroom:erreurs";
const MAX = 50;

/** Erreurs connues et sans effet visible (voir CLAUDE.md) : pas la peine d'inquiéter. */
const IGNOREES = [/Minified React error #418/, /ResizeObserver loop/];

export function lireJournal(): ErreurJournal[] {
  try {
    return JSON.parse(localStorage.getItem(CLE) ?? "[]") as ErreurJournal[];
  } catch {
    return [];
  }
}

export function viderJournal() {
  try {
    localStorage.removeItem(CLE);
  } catch {}
}

export function noterErreur(message: string) {
  if (!message || IGNOREES.some((r) => r.test(message))) return;
  try {
    const liste = lireJournal();
    const page = location.pathname.replace(/^\/planiroom/, "") + location.search;
    // Même erreur sur la même page juste avant : on ne la répète pas.
    const der = liste[liste.length - 1];
    if (der && der.message === message && der.page === page && Date.now() - Date.parse(der.t) < 60_000) return;
    liste.push({ t: new Date().toISOString(), message: message.slice(0, 500), page });
    localStorage.setItem(CLE, JSON.stringify(liste.slice(-MAX)));
  } catch {}
}

let installe = false;
export function installerJournal() {
  if (installe || typeof window === "undefined") return;
  installe = true;
  window.addEventListener("error", (e) => noterErreur(e.message || String(e.error ?? "Erreur")));
  window.addEventListener("unhandledrejection", (e) => {
    const r = e.reason as { message?: string } | undefined;
    noterErreur(r?.message ?? String(e.reason ?? "Promesse rejetée"));
  });
}

/** Petit résumé du téléphone, joint aux signalements. */
export function resumeAppareil(): string {
  if (typeof navigator === "undefined") return "";
  const ua = navigator.userAgent;
  const os = /iPhone|iPad/.test(ua)
    ? `iPhone iOS ${(ua.match(/OS (\d+)_(\d+)/) ?? []).slice(1, 3).join(".")}`
    : /Android/.test(ua)
      ? `Android ${(ua.match(/Android ([\d.]+)/) ?? [])[1] ?? ""}`
      : "Ordinateur";
  const nav = /CriOS|Chrome/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : /Firefox/.test(ua) ? "Firefox" : "Navigateur";
  return `${os} · ${nav} · ${window.innerWidth}×${window.innerHeight}`;
}
