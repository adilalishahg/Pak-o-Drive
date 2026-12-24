import mongoose, { Schema, Document } from 'mongoose';
import { ICategory } from '../types';

export interface ICategoryDocument extends Omit<ICategory, 'id' | '_id'>, Document {
  createdAt: Date;
  updatedAt: Date;
}

const CategorySchema = new Schema<ICategoryDocument>(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true, index: true },
    icon: { type: String, default: 'fas fa-tag' },
    image: { type: String, default: '' },
    imageAlt: { type: String, default: '' },
    description: { type: String, default: '' },
    primaryKeyword: { type: String, default: '' },
    relatedKeywords: { type: [String], default: [] },
    seoTitle: { type: String, default: '' },
    seoDescription: { type: String, default: '' },
    canonicalUrl: { type: String, default: '' },
    seoNoIndex: { type: Boolean, default: false },
    seoManualOverrides: { type: [String], default: [] },
    previousSlugs: { type: [String], default: [], index: true },
    faqs: [
      {
        question: { type: String, required: true },
        answer: { type: String, required: true },
      },
    ],
    isActive: { type: Boolean, default: true, index: true },
    productCount: { type: Number, default: 0 },
    parentCategory: { type: String, default: '', index: true },
  },
  {
    timestamps: true,
  }
);

// Map virtual id to _id
CategorySchema.virtual('id').get(function (this: any) {
  return this._id.toHexString();
});

CategorySchema.index({ parentCategory: 1, slug: 1 });
CategorySchema.index({ productCount: -1 });

export default mongoose.models.Category || mongoose.model<ICategoryDocument>('Category', CategorySchema);

