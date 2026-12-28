/** Render known legacy default copy without promising unconfirmed return or delivery terms.
 * Keep actual merchant policies and custom announcement text unchanged in storage.
 */
export const DEFAULT_STORE_ANNOUNCEMENT = '🎉 Free Delivery in Rawalpindi & Islamabad | 📦 View delivery and return policy | Shop Now →';

export function storefrontAnnouncement(text: string): string {
  return text
    .replace(/Free Shipping on orders above PKR 5,000/gi, 'Free Delivery in Rawalpindi & Islamabad')
    .replace(/30-Day Easy Returns/gi, 'View return policy');
}
