export interface VolumePromoConfig {
  active: boolean;
  minQty: number;
  discountPercent: number;
  eligibleProductIds: string[];
}

export interface PromoCartLine {
  productId: string;
  name: string;
  price: number;
  originalPrice?: number;
  discountPercent?: number;
  quantity: number;
}

export function calculateVolumeDiscount(
  items: PromoCartLine[],
  promo: VolumePromoConfig | null
) {
  const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

  if (
    !promo ||
    !promo.active ||
    promo.discountPercent <= 0 ||
    promo.eligibleProductIds.length === 0
  ) {
    return {
      subtotal,
      volumeDiscountAmount: 0,
      discountedUnits: 0,
      finalTotal: subtotal,
      unitsNeededForPromo: 0,
      hasEligibleItems: false,
      hasExcludedCategoryItems: false,
    };
  }
  const selectedInCart = items.filter((item) =>
    promo.eligibleProductIds.includes(item.productId)
  );

  const eligibleItems = selectedInCart.filter(
    (item) => !item.discountPercent || item.discountPercent <= 0
  );

  const hasExcludedCategoryItems = selectedInCart.some(
    (item) => (item.discountPercent || 0) > 0
  );

  if (eligibleItems.length === 0) {
    return {
      subtotal,
      volumeDiscountAmount: 0,
      discountedUnits: 0,
      finalTotal: subtotal,
      unitsNeededForPromo: 0,
      hasEligibleItems: false,
      hasExcludedCategoryItems,
    };
  }

  let volumeDiscountAmount = 0;
  let discountedUnits = 0;
  let minUnitsNeeded = Infinity;

  eligibleItems.forEach((item) => {
    if (item.quantity > promo.minQty) {
      const extraUnits = item.quantity - promo.minQty;
      discountedUnits += extraUnits;
      volumeDiscountAmount += Math.round(
        extraUnits * item.price * (promo.discountPercent / 100)
      );
      minUnitsNeeded = 0;
    } else {
      const needed = promo.minQty + 1 - item.quantity;
      if (needed < minUnitsNeeded) {
        minUnitsNeeded = needed;
      }
    }
  });

  return {
    subtotal,
    volumeDiscountAmount,
    discountedUnits,
    finalTotal: Math.max(0, subtotal - volumeDiscountAmount),
    unitsNeededForPromo: minUnitsNeeded === Infinity ? 0 : minUnitsNeeded,
    hasEligibleItems: true,
    hasExcludedCategoryItems,
  };
}