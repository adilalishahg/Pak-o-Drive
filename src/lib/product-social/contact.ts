/**
 * Customer-facing WhatsApp only. The worker passes the public SiteInfo.whatsapp
 * field (same shop contact as the storefront); never use admin notification,
 * payment, generic phone or customer numbers.
 */
const PUBLIC_STORE_WHATSAPP_FALLBACK = '03218827748'; // verified storefront footer/contact

export type SocialWhatsAppContact = Readonly<{
  digits: string;
  display: string;
  url: string;
}>;

/** Validate the Pakistan mobile number before constructing artwork or a public link. */
export function socialWhatsAppContact(publicShopWhatsApp?:unknown):SocialWhatsAppContact {
  const absent=publicShopWhatsApp===undefined||publicShopWhatsApp===null||
    (typeof publicShopWhatsApp==='string'&&!publicShopWhatsApp.trim());
  const input=absent ? (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.trim()||PUBLIC_STORE_WHATSAPP_FALLBACK) : publicShopWhatsApp;
  // Reject URLs, injected text, arbitrary symbols, extensions and malformed numbers.
  if(typeof input!=='string'||input.length>30||!/^\s*[+\d() -]+\s*$/.test(input)) throw new Error('Public shop WhatsApp contact is invalid');
  const phone=input.trim().replace(/[() -]/g,'');
  let digits:string;
  if(/^03\d{9}$/.test(phone)) digits='92'+phone.slice(1);
  else if(/^(?:\+92|0092|92)3\d{9}$/.test(phone)) digits='92'+phone.slice(-10);
  else if(/^3\d{9}$/.test(phone)) digits='92'+phone;
  else throw new Error('Public shop WhatsApp contact is invalid');
  return Object.freeze({digits,display:`+92 ${digits.slice(2,5)} ${digits.slice(5)}`,url:`https://wa.me/${digits}`});
}
