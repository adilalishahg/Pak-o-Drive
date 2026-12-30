import mongoose, { Schema, Document } from 'mongoose';

export interface ISiteInfo {
  // Brand
  siteName: string;
  siteTagline: string;
  logoText: string;
  logoIcon: string;
  logoImage: string;
  showLogoImage: boolean;
  favicon: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  // Contact
  address: string;
  city: string;
  country: string;
  phone: string;
  phone2: string;
  email: string;
  supportEmail: string;
  website: string;
  whatsapp: string;
  // Social
  facebook: string;
  instagram: string;
  tiktok: string;
  twitter: string;
  youtube: string;

  // Map
  mapEmbedUrl: string;
  // Legal content (rich text / markdown)
  privacyPolicy: string;
  termsConditions: string;
  returnPolicy: string;
  shippingPolicy: string;
  aboutUs: string;
  // Misc & Automations
  newsletterText: string;
  trendingProductLimit: number;
  adminPhones: string;
  copyrightText: string;
  // Dynamic Route & Knowledge Graph SEO
  brandAliases?: string[];
  h1Heading?: string;
  shopSeoTitle?: string;
  shopSeoDescription?: string;
  aboutSeoTitle?: string;
  aboutSeoDescription?: string;
  contactSeoTitle?: string;
  contactSeoDescription?: string;
  trackOrderSeoTitle?: string;
  trackOrderSeoDescription?: string;
  faqItems?: Array<{ question: string; answer: string }>;
  updatedAt?: Date;
}



export interface ISiteInfoDocument extends ISiteInfo, Document { }

const SiteInfoSchema = new Schema<ISiteInfoDocument>(
  {
    siteName: { type: String, default: 'Pakodrive' },
    siteTagline: { type: String, default: 'Car, Bike, Mobile Accessories & Everyday Gadgets in Pakistan' },
    logoText: { type: String, default: 'Pak-o-Drive' },
    logoIcon: { type: String, default: 'car' },
    logoImage: { type: String, default: '' },
    showLogoImage: { type: Boolean, default: false },
    favicon: { type: String, default: '/favicon.ico' },
    seoTitle: { type: String, default: 'Pakodrive Pakistan | Car, Bike, Mobile Accessories & Everyday Gadgets' },
    seoDescription: { type: String, default: 'Shop car accessories, car perfumes, car care, bike accessories, mobile accessories, electronics and everyday gadgets at Pakodrive with Cash on Delivery in Pakistan.' },
    seoKeywords: { type: String, default: 'pakodrive, car accessories pakistan, car perfume pakistan, bike accessories pakistan, mobile accessories pakistan, everyday gadgets pakistan' },
    brandAliases: {
      type: [String],
      default: ['Pakodrive', 'Pak-o-Drive', 'PakDrive'],
    },
    h1Heading: {
      type: String,
      default: 'Car, Bike, Mobile Accessories & Everyday Gadgets in Pakistan',
    },
    shopSeoTitle: {
      type: String,
      default: 'Shop All Products Online in Pakistan',
    },
    shopSeoDescription: {
      type: String,
      default: 'Browse car accessories, car perfumes, detailing supplies, LED lights, mobile accessories, earbuds, electronics and everyday gadgets with Cash on Delivery across Pakistan.',
    },
    aboutSeoTitle: {
      type: String,
      default: 'About Pakodrive Pakistan',
    },
    aboutSeoDescription: {
      type: String,
      default: 'Learn about Pakodrive — an online store in Pakistan offering car accessories, bike accessories, mobile accessories, electronics and everyday gadgets with Cash on Delivery.',
    },
    contactSeoTitle: {
      type: String,
      default: 'Contact Customer Support',
    },
    contactSeoDescription: {
      type: String,
      default: 'Need help with an order? Contact Pakodrive customer support via WhatsApp, phone, or email.',
    },
    trackOrderSeoTitle: {
      type: String,
      default: 'Track Your Order',
    },
    trackOrderSeoDescription: {
      type: String,
      default: 'Track your Pakodrive parcel status using your order ID and phone number.',
    },
    faqItems: {
      type: [
        {
          question: { type: String, default: '' },
          answer: { type: String, default: '' },
        },
      ],
      default: [
        {
          question: 'Does Pakodrive offer Cash on Delivery across Pakistan?',
          answer: 'Yes. Cash on Delivery is available across major Pakistani cities including Rawalpindi, Islamabad, Lahore, Karachi, Faisalabad, Multan, and Peshawar.',
        },
        {
          question: 'What categories does Pakodrive carry?',
          answer: 'Pakodrive carries car accessories, car perfumes, car care and polish, LED lights, side mirrors, mobile accessories, wireless earbuds, and everyday gadgets.',
        },
      ],
    },
    address: { type: String, default: 'Main Muslim Town, Sadiqabad, Rawalpindi, Punjab, Pakistan' },
    city: { type: String, default: 'Rawalpindi' },
    country: { type: String, default: 'Pakistan' },
    phone: { type: String, default: '03185205667' },
    phone2: { type: String, default: '03218827748' },
    email: { type: String, default: 'support@pakodrive.pk' },
    supportEmail: { type: String, default: 'support@pakodrive.pk' },
    website: { type: String, default: 'https://www.pakodrive.pk' },
    whatsapp: { type: String, default: '03218827748' },
    facebook: { type: String, default: '#' },
    instagram: { type: String, default: '#' },
    tiktok: { type: String, default: '#' },
    twitter: { type: String, default: '#' },
    youtube: { type: String, default: '#' },

    mapEmbedUrl: {
      type: String,
      default:
        'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d13284.629471168434!2d73.0735!3d33.6268!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x38df952136e4f3a7%3A0xb35a09c2dbad7d72!2sMuslim%20Town%2C%20Rawalpindi%2C%20Punjab!5e0!3m2!1sen!2s!4v1700000000000!5m2!1sen!2s',
    },
    privacyPolicy: {
      type: String,
      default: `## Privacy Policy\n\nYour privacy is important to us. Pakodrive collects only the information necessary to process your orders and improve your shopping experience.\n\n### Information We Collect\n- Name, email, phone number and delivery address when placing orders\n- Browsing data to improve site performance\n\n### How We Use It\n- To process and deliver your orders\n- To send order updates via WhatsApp\n- To improve our products and services\n\n### Data Security\nAll data is stored securely. We do not sell or share your personal information with third parties.\n\n### Contact\nFor privacy concerns, email us at support@pakodrive.pk`,
    },
    termsConditions: {
      type: String,
      default: `## Terms & Conditions\n\nBy using Pakodrive, you agree to the following terms:\n\n### Orders\n- All orders are subject to product availability\n- Prices are in PKR and inclusive of applicable taxes\n- We reserve the right to cancel orders if payment issues arise\n\n### Cash on Delivery\n- COD orders must be paid in full upon delivery\n- Refusing delivery without valid reason may result in order restrictions\n\n### Returns\n- Eligible damaged, defective, or wrong items may request return or replacement within 7 days of delivery with supporting evidence\n- Items must be in original condition and packaging\n\n### Limitation of Liability\nPakodrive is not liable for indirect or consequential damages arising from use of our products.`,
    },
    returnPolicy: {
      type: String,
      default: `## Return Policy\n\nEligible damaged, defective, or incorrect items may request a return or replacement within **7 days of delivery** with supporting evidence.\n\n### Eligible Returns\n- Defective or damaged products\n- Wrong item delivered\n- Product materially not as described\n\n### How to Return\n1. Contact us via WhatsApp or email within 7 days of delivery\n2. Share your order ID, issue description, and photo/video evidence\n3. Our team will review and arrange replacement or return instructions\n\n### Non-Returnable Items\n- Products damaged due to misuse\n- Items missing original packaging`,
    },
    shippingPolicy: {
      type: String,
      default: `## Shipping Policy\n\n### Delivery Areas\nWe deliver across Pakistan from our Rawalpindi dispatch hub.\n\n### Estimated Delivery Timeline\n- **Rawalpindi & Islamabad:** Same-day / 1 business day\n- **Lahore, Peshawar, Gujranwala, Faisalabad:** 1-2 business days\n- **Karachi, Multan, Sialkot & Major Cities:** 2-3 business days\n- **Remote Areas, AJK & Gilgit-Baltistan:** 3-5 business days\n\n### Shipping Charges\nFree delivery in Rawalpindi, Islamabad, Wah Cantt and Taxila. Free nationwide at merchandise subtotals of Rs. 5,000+. Below this threshold, regional delivery rates apply; the exact fee is shown at checkout.\n\n### Tracking\nCourier tracking updates are provided after dispatch.`,
    },
    aboutUs: {
      type: String,
      default: `## About Pakodrive\n\nPakodrive (Pak-o-Drive) is an online store in Pakistan offering car accessories, bike accessories, mobile accessories, electronics, and everyday gadgets with Cash on Delivery.\n\n### What We Offer\n- Practical car accessories, perfumes, care products, LED lights, and replacement parts\n- Mobile accessories, wireless earbuds, and useful gadgets\n- Clear PKR pricing and transparent delivery charges at checkout\n- Nationwide Cash on Delivery and WhatsApp customer support`,
    },
    newsletterText: {
      type: String,
      default: 'Subscribe to get VIP alerts on viral car gadgets, LED lighting deals, and exclusive automotive discounts.',
    },
    trendingProductLimit: {
      type: Number,
      default: 10,
    },
    adminPhones: {
      type: String,
      default: '03185205667, 03218827748',
    },
    copyrightText: {
      type: String,
      default: '© 2026 PAKODRIVE. All rights reserved.',
    },
  },

  { timestamps: true }
);

if (mongoose.models && mongoose.models.SiteInfo) {
  delete mongoose.models.SiteInfo;
}

export default mongoose.models.SiteInfo ||
  mongoose.model<ISiteInfoDocument>('SiteInfo', SiteInfoSchema);
