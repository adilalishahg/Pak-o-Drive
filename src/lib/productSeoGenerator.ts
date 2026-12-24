/**
 * Backward-compatible Product SEO generator adapter.
 * Delegates deterministic generation to src/lib/seo/productEngine.ts.
 * Zero paid API requirement, zero fake claims, zero keyword stuffing.
 */

import { generateSeoSlug, stripBrandSuffix } from './seo/config';
import { generateDeterministicProductSeo } from './seo/productEngine';
import { callMultiProviderAI } from './multiAiEngine';

export interface ProductSeoData {
  slug: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  primaryKeyword?: string;
  relatedKeywords?: string[];
  imageAlts?: string[];
}

export function generateSlug(name: string): string {
  return generateSeoSlug(name);
}

export function generateExpandedKeywords(product: {
  name: string;
  category?: string;
  subcategory?: string;
  price?: number;
  brand?: string;
}): string[] {
  const res = generateDeterministicProductSeo(product);
  return Array.from(new Set([res.primaryKeyword, ...res.relatedKeywords])).filter(Boolean);
}

export function generateAutoProductSeo(product: {
  name: string;
  price?: number;
  category?: string;
  subcategory?: string;
  description?: string;
  brand?: string;
  stock?: number;
  image?: string;
  images?: string[];
}): ProductSeoData {
  const res = generateDeterministicProductSeo(product);
  return {
    slug: res.slug,
    seoTitle: res.seoTitle,
    seoDescription: res.seoDescription,
    seoKeywords: res.relatedKeywords.join(', '),
    primaryKeyword: res.primaryKeyword,
    relatedKeywords: res.relatedKeywords,
    imageAlts: res.imageAlts,
  };
}

/**
 * Optional AI-assisted SEO refinement with 100% deterministic fallback.
 * Never fabricates specs, ratings, reviews, guarantees, or delivery promises.
 */
export async function generateAiProductSeo(product: {
  name: string;
  price?: number;
  category?: string;
  subcategory?: string;
  description?: string;
  brand?: string;
  stock?: number;
  image?: string;
  images?: string[];
}): Promise<ProductSeoData> {
  const fallback = generateAutoProductSeo(product);
  const name = (product.name || '').trim();
  if (!name) return fallback;

  try {
    const systemPrompt = `You are an e-commerce SEO editor for Pakodrive Pakistan, a general online store (car, bike, mobile, electronics, home & daily-use products).
Generate accurate, natural, non-stuffed metadata using ONLY the verified product facts provided.
Never invent specs, brands, reviews, ratings, guarantees, or "#1" claims.
Return ONLY valid raw JSON:
{
  "slug": "clean-lowercase-hyphenated-slug",
  "seoTitle": "40-60 char title WITHOUT trailing brand suffix",
  "seoDescription": "120-158 char natural summary with PKR price if provided and Pakistan availability",
  "primaryKeyword": "one natural main search phrase",
  "relatedKeywords": ["5-10 relevant phrases"]
}`;

    const userMessage = `Product Name: ${name}
Brand: ${product.brand || 'Not specified'}
Price: ${product.price ? `PKR ${product.price}` : 'Not specified'}
Category: ${product.category || 'General'}
Subcategory: ${product.subcategory || ''}
Description: ${(product.description || '').slice(0, 400)}`;

    const aiRes = await callMultiProviderAI(systemPrompt, userMessage);
    if (!aiRes.text) return fallback;

    const jsonMatch = aiRes.text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return fallback;

    const parsed = JSON.parse(jsonMatch[0]);
    const slug = parsed.slug && typeof parsed.slug === 'string' ? generateSeoSlug(parsed.slug) : fallback.slug;
    const seoTitle = parsed.seoTitle && typeof parsed.seoTitle === 'string'
      ? stripBrandSuffix(parsed.seoTitle.trim())
      : fallback.seoTitle;
    const seoDescription = parsed.seoDescription && typeof parsed.seoDescription === 'string'
      ? parsed.seoDescription.trim().slice(0, 160)
      : fallback.seoDescription;
    const primaryKeyword = parsed.primaryKeyword && typeof parsed.primaryKeyword === 'string'
      ? parsed.primaryKeyword.trim()
      : fallback.primaryKeyword;
    const relatedKeywords = Array.isArray(parsed.relatedKeywords)
      ? parsed.relatedKeywords.map((k: any) => String(k).trim()).filter(Boolean).slice(0, 12)
      : fallback.relatedKeywords || [];

    return {
      slug,
      seoTitle: seoTitle || fallback.seoTitle,
      seoDescription: seoDescription || fallback.seoDescription,
      seoKeywords: relatedKeywords.join(', '),
      primaryKeyword,
      relatedKeywords,
      imageAlts: fallback.imageAlts,
    };
  } catch {
    return fallback;
  }
}
