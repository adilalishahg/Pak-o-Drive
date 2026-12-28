import { DEFAULT_STORE_ANNOUNCEMENT } from '@/lib/storefrontTrustCopy';
import mongoose, { Schema, Document } from 'mongoose';

/* ── Homepage section interfaces ─────────────────────────────── */
export interface IHeroSlideItem {
  _id?: string;
  enabled: boolean;
  productId?: string;
  badge: string;
  title: string;
  subtitle: string;
  buttonText: string;
  buttonLink: string;
  imageType: 'product' | 'custom';
  imageUrl: string;
  bgGradient?: string;
  price?: number;
  originalPrice?: number;
}

export interface IHeroBigSection {
  enabled: boolean;
  badge: string;
  title: string;
  subtitle: string;
  buttonText: string;
  buttonLink: string;
  imageUrl: string;
}

export interface IHeroSmallSection {
  enabled: boolean;
  badge: string;
  title: string;
  highlight: string;
  imageUrl: string;
}

export interface IProductSection {
  enabled: boolean;
  title: string;
  limit: number;
}

export interface IWeeklyDealSection {
  enabled: boolean;
  label: string;
  title: string;
  description: string;
  buttonText: string;
  buttonLink: string;
  imageUrl: string;
}

export interface IOfferBanner {
  enabled: boolean;
  subtitle: string;
  title: string;
  discount: string;
  buttonLink: string;
  imageUrl: string;
}

export interface ISvgLogoSettings {
  enabled: boolean;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  text1: string;
  text2: string;
  fontFamily: string;
  fontWeight: string;
  letterSpacing: number;
  fontSize: number;
  fontStyle: 'normal' | 'italic';
  showIcon: boolean;
  showText: boolean;
  height: number;
}

export interface IHeroSliderSettings {
  sliderEngine?: 'classic' | 'smooothy';
  autoSlideEnabled?: boolean;
  autoSlideIntervalSec?: number;
  showArrows?: boolean;
  showDots?: boolean;
}

export interface IHomepageSections {
  heroSlides?: IHeroSlideItem[];
  heroSliderSettings?: IHeroSliderSettings;
  heroBig: IHeroBigSection;
  heroSmall: IHeroSmallSection;
  trendingProducts: IProductSection;
  collections: { enabled: boolean; title: string };
  weeklyDeal: IWeeklyDealSection;
  moreDeals: IProductSection;
  featuredSection: IProductSection;
  valueProps: { enabled: boolean };
  offerBanner1: IOfferBanner;
  offerBanner2: IOfferBanner;
}

/* ── Main settings interface ─────────────────────────────────── */
export interface ISiteSettings {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  successColor: string;
  fontFamily: string;
  fontSizeBase: string;
  borderRadius: string;
  buttonRadius: string;
  cardRadius: string;
  animationsEnabled: boolean;
  glassmorphismEnabled: boolean;
  shadowIntensity: 'none' | 'light' | 'medium' | 'strong';
  navbarStyle: 'dark' | 'light' | 'gradient';
  footerStyle: 'dark' | 'light';
  heroGradientStart: string;
  heroGradientEnd: string;
  iconLibrary: 'fontawesome' | 'material' | 'bootstrap' | 'remix' | 'phosphor';
  siteTagline: string;
  announcementBarText: string;
  announcementBarEnabled: boolean;
  layoutTheme: 'classic' | 'modern-green' | 'theme1';
  svgLogo: ISvgLogoSettings;
  homepageSections: IHomepageSections;
  updatedAt?: Date;
}

export interface ISiteSettingsDocument extends ISiteSettings, Document {}

/* ── Sub-schemas ─────────────────────────────────────────────── */
const SvgLogoSchema = new Schema({
  enabled:        { type: Boolean, default: true },
  primaryColor:   { type: String,  default: '#00A8E8' },
  secondaryColor: { type: String,  default: '#0066CC' },
  accentColor:    { type: String,  default: '#FF7A00' },
  text1:          { type: String,  default: 'PAKO' },
  text2:          { type: String,  default: 'DRIVE' },
  fontFamily:     { type: String,  default: 'Montserrat' },
  fontWeight:     { type: String,  default: '900' },
  letterSpacing:  { type: Number,  default: 5 },
  fontSize:       { type: Number,  default: 105 },
  fontStyle:      { type: String,  enum: ['normal', 'italic'], default: 'normal' },
  showIcon:       { type: Boolean, default: true },
  showText:       { type: Boolean, default: true },
  height:         { type: Number,  default: 38 },
}, { _id: false });

const HeroSlideItemSchema = new Schema({
  enabled:    { type: Boolean, default: true },
  productId:  { type: String,  default: '' },
  badge:      { type: String,  default: 'Featured Product' },
  title:      { type: String,  default: '' },
  subtitle:   { type: String,  default: '' },
  buttonText: { type: String,  default: 'Shop Now' },
  buttonLink: { type: String,  default: '/shop' },
  imageType:  { type: String,  enum: ['product', 'custom'], default: 'product' },
  imageUrl:   { type: String,  default: '' },
  bgGradient: { type: String,  default: '' },
});

const HeroBigSchema = new Schema({
  enabled:    { type: Boolean, default: true },
  badge:      { type: String,  default: 'Featured Product' },
  title:      { type: String,  default: 'Smart Speakers With Google Assistant' },
  subtitle:   { type: String,  default: 'Experience room-filling sound and intelligent voice assistance. Control your smart home with ease.' },
  buttonText: { type: String,  default: 'Shop Now' },
  buttonLink: { type: String,  default: '/shop' },
  imageUrl:   { type: String,  default: 'https://images.unsplash.com/photo-1543512214-318c7553f230?auto=format&fit=crop&w=600&q=80' },
}, { _id: false });

const HeroSmallSchema = new Schema({
  enabled:   { type: Boolean, default: true },
  badge:     { type: String,  default: 'Special Discount' },
  title:     { type: String,  default: 'TWS Earbuds' },
  highlight: { type: String,  default: '50% Off' },
  imageUrl:  { type: String,  default: 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=400&q=80' },
}, { _id: false });

const ProductSectionSchema = new Schema({
  enabled: { type: Boolean, default: true },
  title:   { type: String,  default: 'Products' },
  limit:   { type: Number,  default: 4 },
}, { _id: false });

const CollectionsSchema = new Schema({
  enabled: { type: Boolean, default: true },
  title:   { type: String,  default: 'The Top Collections' },
}, { _id: false });

const WeeklyDealSchema = new Schema({
  enabled:     { type: Boolean, default: true },
  label:       { type: String,  default: 'The Big Deal This Week' },
  title:       { type: String,  default: 'Apple iPhone 12 Pro Max 128GB Blue Edition' },
  description: { type: String,  default: 'Get the ultimate photography and performance package. Limited stock available at a special discount.' },
  buttonText:  { type: String,  default: 'Shop Now' },
  buttonLink:  { type: String,  default: '/shop' },
  imageUrl:    { type: String,  default: 'https://images.unsplash.com/photo-1605787020600-b9ebd5df1d07?auto=format&fit=crop&w=500&q=80' },
}, { _id: false });

const ValuePropsSchema = new Schema({
  enabled: { type: Boolean, default: true },
}, { _id: false });

const OfferBannerSchema = new Schema({
  enabled:    { type: Boolean, default: true },
  subtitle:   { type: String,  default: '' },
  title:      { type: String,  default: '' },
  discount:   { type: String,  default: '' },
  buttonLink: { type: String,  default: '' },
  imageUrl:   { type: String,  default: '' },
}, { _id: false });

const HeroSliderSettingsSchema = new Schema({
  sliderEngine:         { type: String, enum: ['classic', 'smooothy'], default: 'smooothy' },
  autoSlideEnabled:     { type: Boolean, default: true },
  autoSlideIntervalSec: { type: Number,  default: 5 },
  showArrows:           { type: Boolean, default: true },
  showDots:             { type: Boolean, default: true },
}, { _id: false });

/* ── Main schema ─────────────────────────────────────────────── */
const SiteSettingsSchema = new Schema<ISiteSettingsDocument>(
  {
    primaryColor:          { type: String, default: '#ea580c' },
    secondaryColor:        { type: String, default: '#0f172a' },
    accentColor:           { type: String, default: '#3b82f6' },
    successColor:          { type: String, default: '#10b981' },
    fontFamily:            { type: String, default: 'Inter' },
    fontSizeBase:          { type: String, default: '16px' },
    borderRadius:          { type: String, default: '16px' },
    buttonRadius:          { type: String, default: '50px' },
    cardRadius:            { type: String, default: '16px' },
    animationsEnabled:     { type: Boolean, default: true },
    glassmorphismEnabled:  { type: Boolean, default: true },
    shadowIntensity:       { type: String, enum: ['none', 'light', 'medium', 'strong'], default: 'medium' },
    navbarStyle:           { type: String, enum: ['dark', 'light', 'gradient'], default: 'dark' },
    footerStyle:           { type: String, enum: ['dark', 'light'], default: 'dark' },
    heroGradientStart:     { type: String, default: '#fff7ed' },
    heroGradientEnd:       { type: String, default: '#ffffff' },
    iconLibrary:           { type: String, enum: ['fontawesome', 'material', 'bootstrap', 'remix', 'phosphor'], default: 'fontawesome' },
    siteTagline:           { type: String, default: "Pakistan's Trusted Electronics Store" },
    announcementBarText:   { type: String, default: DEFAULT_STORE_ANNOUNCEMENT },
    announcementBarEnabled:{ type: Boolean, default: true },
    layoutTheme:           { type: String, enum: ['classic', 'modern-green', 'theme1'], default: 'classic' },
    svgLogo:               { type: SvgLogoSchema, default: () => ({}) },
    homepageSections: {
      heroSlides:         { type: [HeroSlideItemSchema], default: [] },
      heroSliderSettings: { type: HeroSliderSettingsSchema, default: () => ({}) },
      heroBig:            { type: HeroBigSchema,       default: () => ({}) },
      heroSmall:        { type: HeroSmallSchema,     default: () => ({}) },
      trendingProducts: { type: ProductSectionSchema, default: () => ({ title: 'Trending Products', limit: 4 }) },
      collections:      { type: CollectionsSchema,   default: () => ({}) },
      weeklyDeal:       { type: WeeklyDealSchema,    default: () => ({}) },
      moreDeals:        { type: ProductSectionSchema, default: () => ({ title: 'More Active Deals', limit: 4 }) },
      featuredSection:  { type: ProductSectionSchema, default: () => ({ title: 'Featured Products', limit: 8, enabled: true }) },
      valueProps:       { type: ValuePropsSchema,    default: () => ({}) },
      offerBanner1:     { type: OfferBannerSchema,   default: () => ({
        subtitle: 'Special Discount',
        title: 'TWS Earbuds',
        discount: '50% Off',
        buttonLink: '/shop?category=headphones',
        imageUrl: '/img/product-1.png',
      }) },
      offerBanner2:     { type: OfferBannerSchema,   default: () => ({
        subtitle: 'Find The Best Smartwatches for You!',
        title: 'Smart Wearables',
        discount: '20% Off',
        buttonLink: '/shop?category=smartwatches',
        imageUrl: '/img/product-2.png',
      }) },
    },
  },
  { timestamps: true }
);

export default mongoose.models.SiteSettings ||
  mongoose.model<ISiteSettingsDocument>('SiteSettings', SiteSettingsSchema);
