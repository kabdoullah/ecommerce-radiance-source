"use client";

import { useSyncExternalStore } from "react";
import { getCartProducts } from "@/features/orders/actions";
import {
  MAX_CART_LINES,
  MAX_QUANTITY,
  parseStoredCart,
  removeFromCart,
  setLineQuantity,
  setOrAddLine,
  type CartLine,
} from "./cart-math";

/**
 * Panier anonyme conservé dans le navigateur (identifiants produits et quantités
 * uniquement). Prix et disponibilités sont toujours relus depuis le serveur.
 */
const STORAGE_KEY = "se-cart-v1";
const EMPTY: CartLine[] = [];

let cache: CartLine[] | null = null;
const listeners = new Set<() => void>();

function read(): CartLine[] {
  if (cache === null) {
    try {
      cache = parseStoredCart(window.localStorage.getItem(STORAGE_KEY));
    } catch {
      cache = [];
    }
  }
  return cache;
}

function write(lines: CartLine[]) {
  cache = lines;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
  } catch {
    // Navigation privée ou stockage plein : le panier reste valable pour cet onglet.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      cache = null;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useCart(): CartLine[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

/** Vrai une fois le panier du navigateur chargé (évite d'afficher « panier vide » trop tôt). */
export function useCartReady(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

/** Vérifie le stock réel, puis relit le panier qui a pu changer pendant la requête. */
async function putProduct(productId: string, quantity: number, mode: "add" | "order") {
  const result = await getCartProducts([productId]).catch(() => null);
  if (!result?.ok) return "Impossible de vérifier le stock. Veuillez réessayer.";
  const product = result.products[0];
  if (!product) return "Ce produit n'est plus disponible.";
  if (product.stockQuantity === 0) return "Ce produit est en rupture de stock.";

  const lines = read();
  const existing = lines.find((line) => line.productId === productId);
  if (!existing && lines.length >= MAX_CART_LINES) return "Votre panier est plein.";
  const total = mode === "add" ? (existing?.quantity ?? 0) + quantity : quantity;
  if (product.stockQuantity !== null && total > product.stockQuantity) {
    return `Stock insuffisant. Il en reste ${product.stockQuantity}.`;
  }
  if (total > MAX_QUANTITY) return `Maximum ${MAX_QUANTITY} par produit.`;

  write(setOrAddLine(lines, productId, total));
  return null;
}

export const cartActions = {
  add(productId: string, quantity: number) {
    return putProduct(productId, quantity, "add");
  },
  order(productId: string, quantity: number) {
    return putProduct(productId, quantity, "order");
  },
  setQuantity(productId: string, quantity: number) {
    write(setLineQuantity(read(), productId, quantity));
  },
  remove(productId: string) {
    write(removeFromCart(read(), productId));
  },
  clear() {
    write([]);
  },
};
