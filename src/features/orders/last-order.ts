import type { PlaceOrderResult } from "./actions";

/** Récapitulatif de la dernière commande, conservé pour l'onglet courant uniquement. */
export type LastOrder = Extract<PlaceOrderResult, { ok: true }> & { redirected: boolean };

const KEY = "se-last-order";
let snapshot: LastOrder | null | undefined;
const listeners = new Set<() => void>();

export function subscribeLastOrder(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function saveLastOrder(value: LastOrder) {
  snapshot = value;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    // En navigation privée, la commande reste disponible en mémoire.
  }
  for (const listener of listeners) listener();
}

export function readLastOrder(): LastOrder | null {
  if (snapshot !== undefined) return snapshot;
  try {
    const raw = window.sessionStorage.getItem(KEY);
    snapshot = raw ? (JSON.parse(raw) as LastOrder) : null;
  } catch {
    snapshot = null;
  }
  return snapshot;
}
