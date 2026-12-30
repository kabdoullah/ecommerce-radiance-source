import { afterEach, expect, it, vi } from "vitest";
import type { LastOrder } from "./last-order";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

function receipt(number: string, total: number): LastOrder {
  return {
    ok: true,
    order: {
      orderNumber: number,
      createdAt: "2026-12-30T09:00:00Z",
      customerName: `Client ${number}`,
      customerPhone: "+12025550147",
      deliveryAddress: null,
      customerNote: null,
      items: [{ productName: number, unitPrice: total, quantity: 1, lineTotal: total }],
      subtotal: total,
      deliveryFee: 0,
      total,
    },
    whatsappUrl: `https://wa.me/2250712345678?text=${number}`,
    redirected: false,
  };
}

it("replaces a redirected receipt and its WhatsApp link in the same tab", async () => {
  const first = { ...receipt("0005", 6500), redirected: true };
  const second = receipt("0006", 5000);
  let stored = JSON.stringify(first);
  vi.stubGlobal("window", {
    sessionStorage: {
      getItem: () => stored,
      setItem: (_key: string, value: string) => {
        stored = value;
      },
    },
  });
  const { readLastOrder, saveLastOrder, subscribeLastOrder } = await import("./last-order");
  const previous = readLastOrder();
  expect(previous).toEqual(first);
  expect(readLastOrder()).toBe(previous);
  const changed = vi.fn(() => readLastOrder());
  const unsubscribe = subscribeLastOrder(changed);
  saveLastOrder(second);
  expect(changed).toHaveReturnedWith(second);
  expect(readLastOrder()).toEqual(second);
  unsubscribe();
  saveLastOrder({ ...second, redirected: true });
  expect(changed).toHaveBeenCalledTimes(1);
  vi.resetModules();
  expect((await import("./last-order")).readLastOrder()).toEqual({ ...second, redirected: true });
});

it("keeps the latest receipt in memory if session storage is blocked", async () => {
  vi.stubGlobal("window", {
    get sessionStorage() {
      throw new Error("blocked");
    },
  });
  const { readLastOrder, saveLastOrder } = await import("./last-order");
  expect(readLastOrder()).toBeNull();
  saveLastOrder(receipt("0005", 6500));
  saveLastOrder(receipt("0006", 5000));
  expect(readLastOrder()).toEqual(receipt("0006", 5000));
});
