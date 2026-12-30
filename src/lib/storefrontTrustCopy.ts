/** Render known legacy default copy without promising unconfirmed return or delivery terms.
 * Keep actual merchant policies and custom announcement text unchanged in storage.
 */
export const DEFAULT_STORE_ANNOUNCEMENT = '🎉 Free Local Delivery | Nationwide Rs. 5,000+ | 📦 7-Day Returns: Eligibility Applies | Shop Now →';

export function storefrontAnnouncement(text: string): string {
  return text
    .replace(/Free Shipping on orders above PKR 5,000/gi, 'Free nationwide delivery on Rs. 5,000+')
    .replace(/30-Day Easy Returns/gi, '7-Day Returns: Eligibility Applies');
}
