/** Legacy products without status are public; drafts and archived entries are not. */
export const publicProductFilter = { status: { $nin: ['draft', 'archived'] } } as const;
export function isPublicProduct(product: { status?: unknown } | null | undefined): boolean {
  return !!product && product.status !== 'draft' && product.status !== 'archived';
}
export function isActiveOffer(offer: { isActive?: boolean; expiryDate?: Date | string; startDate?: Date | string } | null | undefined, now = new Date()): boolean {
  return !!offer && offer.isActive === true &&
    (!offer.expiryDate || new Date(offer.expiryDate).getTime() > now.getTime()) &&
    (!offer.startDate || new Date(offer.startDate).getTime() <= now.getTime());
}
