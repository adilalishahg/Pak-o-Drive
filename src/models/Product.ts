import mongoose, { Schema, Document } from 'mongoose';
import { IProduct } from '../types';

export interface IProductDocument extends Omit<IProduct, '_id'>, Document {
  createdAt: Date;
  updatedAt: Date;
  socialPublishAt?: Date;
  socialEnqueuedAt?: Date;
}

const ProductSchema = new Schema<IProductDocument>(
  {
    name: { type: String, required: true },
    slug: { type: String, index: true },
    description: { type: String, required: true },
    price: { type: Number, required: true, index: true },
    originalPrice: { type: Number, required: true },
    category: { type: String, required: true, index: true },
    subcategory: { type: String, default: '', index: true },
    image: { type: String, required: true },
    images: { type: [String], default: [] },
    imageAlts: { type: [String], default: [] },
    video: { type: String, default: '' },
    showVideoOnFront: { type: Boolean, default: false },
    // Publishing & indexing status (default 'published' for backward compatibility)
    status: { type: String, enum: ['published', 'draft', 'archived'], default: 'published', index: true },
    seoNoIndex: { type: Boolean, default: false, index: true },
    socialPublishAt: { type: Date, index: true },
    socialEnqueuedAt: { type: Date },
    // Brand & product identifiers (only populate genuine values)
    brand: { type: String, default: '', trim: true },
    sku: { type: String, default: '', trim: true },
    gtin: { type: String, default: '', trim: true },
    mpn: { type: String, default: '', trim: true },
    // Structured SEO fields
    primaryKeyword: { type: String, default: '', trim: true },
    relatedKeywords: { type: [String], default: [] },
    seoTitle: { type: String, default: '' },
    seoDescription: { type: String, default: '' },
    seoKeywords: { type: String, default: '' },
    canonicalUrl: { type: String, default: '', trim: true },
    ogTitle: { type: String, default: '', trim: true },
    ogDescription: { type: String, default: '', trim: true },
    ogImage: { type: String, default: '', trim: true },
    seoManualOverrides: { type: [String], default: [] },
    previousSlugs: { type: [String], default: [], index: true },
    // Content enrichment
    features: { type: [String], default: [] },
    compatibility: { type: String, default: '' },
    usageInstructions: { type: String, default: '' },
    benefits: { type: [String], default: [] },
    faqs: [
      {
        question: { type: String, required: true },
        answer: { type: String, required: true },
      },
    ],
    rating: { type: Number, required: true, default: 5, index: true },
    reviewsCount: { type: Number, required: true, default: 0 },
    isNewArrival: { type: Boolean, default: false, index: true },
    isFeatured: { type: Boolean, default: false, index: true },
    isTopSelling: { type: Boolean, default: false, index: true },
    stock: { type: Number, required: true, default: 10 },
    heroText: { type: String, default: '' },
    specifications: { type: Map, of: String, default: {} },
    variants: [
      {
        name: { type: String, required: true },
        description: { type: String, default: '' },
        price: { type: Number, required: true },
        originalPrice: { type: Number },
        stock: { type: Number, default: 10 },
        image: { type: String, default: '' },
      }
    ],
  },
  {
    timestamps: true,
  }
);

// Deterministic, manual-override-safe auto SEO & slug hook (no paid API required)
ProductSchema.pre('save', async function (this: any) {
  if (this.isNew && (this.status || 'published') === 'published' && !this.seoNoIndex) this.socialPublishAt = new Date();
  try {
    const {
      generateDeterministicProductSeo,
      mergeSeoRespectingManualOverrides,
    } = await import('../lib/seo/productEngine');

    const generated = generateDeterministicProductSeo({
      name: this.name,
      slug: this.slug,
      brand: this.brand || (this.specifications instanceof Map ? this.specifications.get('Brand') : this.specifications?.Brand),
      category: this.category,
      subcategory: this.subcategory,
      description: this.description,
      price: this.price,
      originalPrice: this.originalPrice,
      stock: this.stock,
      image: this.image,
      images: this.images,
      imageAlts: this.imageAlts,
      seoTitle: this.seoTitle,
      seoDescription: this.seoDescription,
      primaryKeyword: this.primaryKeyword,
      relatedKeywords: this.relatedKeywords,
      seoManualOverrides: this.seoManualOverrides,
    });

    const updates = mergeSeoRespectingManualOverrides(
      {
        name: this.name,
        slug: this.slug,
        seoTitle: this.seoTitle,
        seoDescription: this.seoDescription,
        primaryKeyword: this.primaryKeyword,
        relatedKeywords: this.relatedKeywords,
        image: this.image,
        images: this.images,
        imageAlts: this.imageAlts,
        seoManualOverrides: this.seoManualOverrides,
      },
      generated,
      false
    );

    if (updates.slug && !this.slug) this.slug = updates.slug;
    if (updates.primaryKeyword) this.primaryKeyword = updates.primaryKeyword;
    if (updates.relatedKeywords) this.relatedKeywords = updates.relatedKeywords;
    if (updates.seoTitle) this.seoTitle = updates.seoTitle;
    if (updates.seoDescription) this.seoDescription = updates.seoDescription;
    if (updates.imageAlts) this.imageAlts = updates.imageAlts;
  } catch (err) {
    console.warn('Auto SEO generation pre-save warning:', err);
  }
});

// High-speed compound and text indexes for sub-10ms query execution across 10,000+ products
ProductSchema.index({ name: 'text', description: 'text' });
ProductSchema.index({ category: 1, subcategory: 1, createdAt: -1 });
ProductSchema.index({ category: 1, isFeatured: 1, isTopSelling: 1, createdAt: -1 });
ProductSchema.index({ category: 1, price: 1, rating: -1 });
ProductSchema.index({ isFeatured: 1, createdAt: -1 });
ProductSchema.index({ isTopSelling: 1, createdAt: -1 });
ProductSchema.index({ isNewArrival: 1, createdAt: -1 });
ProductSchema.index({ createdAt: -1 });
ProductSchema.index({ createdAt: -1, _id: -1 });
ProductSchema.index({ category: 1, createdAt: -1, _id: -1 });

export default mongoose.models.Product || mongoose.model<IProductDocument>('Product', ProductSchema);
