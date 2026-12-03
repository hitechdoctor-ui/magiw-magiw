import type { Product } from "@/lib/types/database";

type SizedProduct = Pick<Product, "sizes" | "stock"> & { soldOutSizes?: string[] };

/** True when the size exists for the product and is not marked sold out. */
export function isSizeAvailable(product: SizedProduct, size: string): boolean {
  if (product.stock === 0) return false;
  if (!product.sizes.includes(size)) return false;
  return !(product.soldOutSizes ?? []).includes(size);
}

export function availableSizes(product: SizedProduct): string[] {
  return product.sizes.filter((size) => isSizeAvailable(product, size));
}

/** Shared classes for a sold-out size button: dimmed, struck through, not clickable. */
export const SOLD_OUT_SIZE_CLASSES =
  "disabled:cursor-not-allowed disabled:opacity-35 disabled:line-through";
