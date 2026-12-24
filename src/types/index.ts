/**
 * Global Barrel Export for Pak-o-Drive Domain Types
 */

import { IProduct, IProductVariant } from './product';

export * from './product';
export * from './order';
export * from './siteInfo';
export * from './admin';
export * from './analytics';
export * from './whatsapp';
export * from './theme';
export * from './common';
export * from './marketIntelligence';
export * from './blog';

// Core E-Commerce entity interfaces
export interface ICategory {
  id: string;
  _id?: string;
  name: string;
  slug: string;
  icon: string;
  image?: string;
  imageAlt?: string;
  description?: string;
  primaryKeyword?: string;
  relatedKeywords?: string[];
  seoTitle?: string;
  seoDescription?: string;
  canonicalUrl?: string;
  seoNoIndex?: boolean;
  seoManualOverrides?: string[];
  previousSlugs?: string[];
  faqs?: Array<{ question: string; answer: string }>;
  isActive?: boolean;
  productCount: number;
  parentCategory?: string;
  children?: ICategory[];
  subcategories?: ICategory[];
}

export interface ICartItem {
  product: IProduct;
  quantity: number;
  variant?: IProductVariant;
}
