import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getCartProducts, type CartProduct } from "@/features/orders/actions";
import { cartActions } from "./cart-store";

vi.mock("@/features/orders/actions", () => ({ getCartProducts: vi.fn() }));

const product: CartProduct = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Savon noir",
  slug: "savon-noir",
  subtitle: "",
  price: 2000,
  compareAtPrice: null,
  stockQuantity: 3,
  image: null,
};
const lookup = vi.mocked(getCartProducts);
let stored: string;

beforeEach(() => {
  vi.stubGlobal("window", {
    localStorage: {
      setItem: (_key: string, value: string) => {
        stored = value;
      },
    },
  });
  cartActions.clear();
  lookup.mockResolvedValue({ ok: true, products: [product] });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it("rejects a repeated add above stock without changing the cart", async () => {
  await cartActions.add(product.id, 3);
  const error = await cartActions.add(product.id, 2);
  expect(JSON.parse(stored)).toEqual([{ productId: product.id, quantity: 3 }]);
  expect(error).toBeTruthy();
});

it("checks live stock again for both add and quick order", async () => {
  await cartActions.add(product.id, 1);
  lookup.mockResolvedValue({ ok: true, products: [{ ...product, stockQuantity: 1 }] });
  expect(await cartActions.add(product.id, 1)).toBeTruthy();
  expect(await cartActions.order(product.id, 2)).toBeTruthy();
  expect(JSON.parse(stored)).toEqual([{ productId: product.id, quantity: 1 }]);
});

it("rechecks the current cart when two stock lookups finish together", async () => {
  const results = await Promise.all([cartActions.add(product.id, 2), cartActions.add(product.id, 2)]);
  expect(results.filter(Boolean)).toHaveLength(1);
  expect(JSON.parse(stored)).toEqual([{ productId: product.id, quantity: 2 }]);
});

it("allows exact-stock additions and quick orders that replace the quantity", async () => {
  await cartActions.add(product.id, 2);
  expect(await cartActions.add(product.id, 1)).toBeNull();
  expect(JSON.parse(stored)).toEqual([{ productId: product.id, quantity: 3 }]);
  expect(await cartActions.order(product.id, 2)).toBeNull();
  expect(JSON.parse(stored)).toEqual([{ productId: product.id, quantity: 2 }]);
});

it("refuses unavailable products and failed lookups without writing a line", async () => {
  lookup
    .mockResolvedValueOnce({ ok: true, products: [] })
    .mockResolvedValueOnce({ ok: true, products: [{ ...product, stockQuantity: 0 }] })
    .mockRejectedValueOnce(new Error("offline"));
  expect(await cartActions.add(product.id, 1)).toBeTruthy();
  expect(await cartActions.order(product.id, 1)).toBeTruthy();
  expect(await cartActions.add(product.id, 1)).toBeTruthy();
  expect(JSON.parse(stored)).toEqual([]);
});
