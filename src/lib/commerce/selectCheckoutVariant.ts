export function selectCheckoutVariant(product: any, variantId?: string, variantName?: string) {
  const variants = Array.isArray(product.variants) ? product.variants : [];
  if (!variants.length) return undefined;
  if (variantId) return variants.find((v:any)=>String(v._id)===String(variantId));
  if (variantName) return variants.find((v:any)=>v.name===variantName);
  // A single option is unambiguous; multiple options must be chosen by the buyer.
  return variants.length===1 ? variants[0] : undefined;
}
