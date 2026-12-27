import { NextResponse } from 'next/server';
import dbConnect from '../../../../lib/mongodb';
import Product from '../../../../models/Product';
import { publicProductFilter } from '@/lib/productVisibility';
import { createCatalogCache, normalizeSearchQuery } from '@/lib/searchSafety';
import { checkSearchRateLimit } from '@/lib/searchRateLimit';

interface CachedProduct {
  id: string;
  name: string;
  slug: string;
  price: number;
  originalPrice?: number;
  image: string;
  category: string;
  searchKeywords: string;
}

// Cache bounded public catalog summaries only. Validate winning IDs again before
// returning them so a recently archived product or old price cannot leak via cache.
const CATALOG_CACHE_TTL = 60_000;
const CATALOG_LIMIT = 2000;
const CATALOG_PROJECTION = '_id name slug price originalPrice image category subcategory seoTitle seoKeywords';

function mapProduct(doc: any): CachedProduct {
  return {
    id: String(doc._id),
    name: doc.name || '',
    slug: doc.slug || String(doc._id),
    price: Number(doc.price) || 0,
    originalPrice: doc.originalPrice ? Number(doc.originalPrice) : undefined,
    image: doc.image || '/img/product-placeholder.png',
    category: doc.category || 'General',
    searchKeywords: `${doc.name} ${doc.category} ${doc.subcategory || ''} ${doc.seoTitle || ''} ${doc.seoKeywords || ''}`.toLowerCase(),
  };
}

const catalogCache = createCatalogCache(CATALOG_CACHE_TTL, async () => {
  await dbConnect();
  const docs = await Product.find({ ...publicProductFilter, stock: { $gt: -1 } })
    .select(CATALOG_PROJECTION)
    .sort({ createdAt: -1, _id: -1 })
    .limit(CATALOG_LIMIT)
    .maxTimeMS(2000)
    .lean();
  return docs.map(mapProduct);
});

const STOP_WORDS = new Set([
  'ka', 'ki', 'ke', 'ko', 'se', 'me', 'mein', 'par', 'pe', 'aur', 'or',
  'wala', 'wali', 'wale', 'chahiye', 'karna', 'karo', 'kahan', 'hai', 'hain',
  'the', 'for', 'in', 'of', 'and', 'with', 'to', 'a', 'an'
]);

// Pakistani Automotive Synonym & Intent Dictionary
const AUTOMOTIVE_SYNONYMS: Record<string, string[]> = {
  miror: ['mirror', 'side door mirror', 'side mirror'],
  sheesha: ['mirror', 'side door mirror', 'side mirror'],
  sheeshey: ['mirror', 'side door mirror', 'side mirror'],
  aaina: ['mirror', 'side door mirror'],
  mehran: ['suzuki mehran', 'replacement side door mirror', 'mehran mirror'],
  chargr: ['charger', 'fast charger', 'car charger', 'retractable'],
  cable: ['charging cable', 'usb', 'type c'],
  light: ['led', 'cob', 'ambient', 'parking lights', 'daytime running'],
  lights: ['led', 'cob', 'ambient', 'parking lights'],
  freshenr: ['freshener', 'air freshener', 'solar', 'perfume', 'fragrance'],
  khushbu: ['perfume', 'air freshener', 'solar freshener', 'fragrance'],
  khushboo: ['perfume', 'air freshener', 'solar freshener', 'fragrance'],
  tape: ['foam tape', 'double sided', '3m'],
  wax: ['car wax', 'polish', 'cleaning', 'cosmic'],
  dhoop: ['sun shade', 'solar', 'uv protection'],
  safai: ['cleaning', 'microfiber', 'car wash', 'foam gun'],
  kapra: ['microfiber', 'towel', 'cleaning cloth'],
};

function expandQueryTokens(query: string) {
  const cleanQ = query.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').trim();
  const rawWords = cleanQ.split(/\s+/).filter((w) => w.length > 0 && !STOP_WORDS.has(w));
  const expanded = new Set(rawWords);

  rawWords.forEach((w) => {
    if (Object.hasOwn(AUTOMOTIVE_SYNONYMS, w)) {
      AUTOMOTIVE_SYNONYMS[w].forEach((syn) => {
        syn.split(/\s+/).forEach((sw) => expanded.add(sw));
      });
    }
  });

  return { originalQuery: cleanQ, rawWords, expandedTokens: Array.from(expanded) };
}

function scoreProduct(
  item: CachedProduct,
  cleanQ: string,
  rawWords: string[],
  expandedTokens: string[]
) {
  const nameLower = item.name.toLowerCase();
  const keywordsLower = item.searchKeywords;
  const nameWords = new Set(nameLower.match(/[\p{L}\p{N}]+/gu) || []);
  let score = 0;

  // 1. Exact phrase matches (Highest priority)
  if (nameLower.includes(cleanQ)) {
    score += 10000;
  }
  if (keywordsLower.includes(cleanQ)) {
    score += 4000;
  }

  // 2. Multi-word phrase matches from synonym dictionary
  for (const [key, synList] of Object.entries(AUTOMOTIVE_SYNONYMS)) {
    if (cleanQ.includes(key)) {
      for (const syn of synList) {
        if (nameLower.includes(syn)) {
          score += 3000;
        }
      }
    }
  }

  // 3. Raw word token matches (whole word boundary preferred)
  let rawMatchCount = 0;
  for (const w of rawWords) {
    if (nameWords.has(w)) {
      rawMatchCount += 1;
      score += 1000;
    } else if (nameLower.includes(w)) {
      rawMatchCount += 0.5;
      score += 400;
    } else if (keywordsLower.includes(w)) {
      rawMatchCount += 0.3;
      score += 150;
    }
  }

  // 4. Expanded synonym token matches
  for (const t of expandedTokens) {
    if (nameWords.has(t)) {
      score += 500;
    } else if (keywordsLower.includes(t)) {
      score += 100;
    }
  }

  const coverage = rawWords.length > 0 ? rawMatchCount / rawWords.length : 0;
  return { item, score, coverage, rawMatchCount };
}

// Precision Relevance Matching (0 Tokens, 0ms)
function searchInMemoryCatalog(catalog: CachedProduct[], query: string) {
  const { originalQuery, rawWords, expandedTokens } = expandQueryTokens(query);
  if (rawWords.length === 0) {
    return { products: [], categories: [] };
  }

  const scored = catalog.map((p) => scoreProduct(p, originalQuery, rawWords, expandedTokens));

  // Determine if any product has high coverage (>= 0.7) on original words
  const maxCoverage = Math.max(0, ...scored.map((s) => s.coverage));
  const hasStrongMatch = maxCoverage >= 0.7;

  // Filter products: When multi-word query has strong matches, exclude weak single-word noise
  const filtered = scored.filter((s) => {
    if (rawWords.length >= 2 && hasStrongMatch) {
      return s.coverage >= 0.7 || s.score >= 3000;
    }
    return s.score > 300;
  });

  filtered.sort((a, b) => b.score - a.score);

  const matchedProducts = filtered.slice(0, 12).map((f) => f.item);
  const categories = Array.from(new Set(matchedProducts.map((p) => p.category))).slice(0, 3);

  return {
    products: matchedProducts,
    categories,
  };
}

const emptyResults = { products: [], categories: [], hasMatches: false, isAiAssisted: false };

export async function GET(request: Request) {
  const limit = checkSearchRateLimit(request, 'suggestions');
  if (!limit.allowed) return NextResponse.json({ success: false, error: 'Too many searches. Please try again shortly.', ...emptyResults }, {
    status: 429, headers: { 'Retry-After': String(limit.retryAfter), 'Cache-Control': 'no-store' },
  });

  try {
    const { searchParams } = new URL(request.url);
    const query = normalizeSearchQuery(searchParams.get('q') ?? searchParams.get('search') ?? '');
    if (query === null) return NextResponse.json({ success: false, error: 'Invalid search query.', ...emptyResults }, { status: 400 });
    if (!query) return NextResponse.json({ success: true, query, ...emptyResults });

    // A public unauthenticated search must never trigger external AI calls, pass
    // a customer query to an AI provider, or consume provider tokens/credits.
    const catalog = await catalogCache.get();
    const candidates = searchInMemoryCatalog(catalog, query).products;
    if (!candidates.length) return NextResponse.json({ success: true, query, ...emptyResults }, { headers: { 'Cache-Control': 'no-store' } });

    const currentDocs = await Product.find({
      ...publicProductFilter,
      _id: { $in: candidates.map(p => p.id) },
      stock: { $gt: -1 },
    }).select(CATALOG_PROJECTION).maxTimeMS(2000).lean();
    const current = new Map(currentDocs.map(doc => [String(doc._id), mapProduct(doc)]));
    const ranked = candidates.map(p => current.get(p.id)).filter((p): p is CachedProduct => !!p);
    const products = searchInMemoryCatalog(ranked, query).products.slice(0, 6).map(({ searchKeywords, ...product }) => product);
    const categories = Array.from(new Set(products.map(p => p.category))).slice(0, 3);
    return NextResponse.json({
      success: true, query, products, categories, hasMatches: products.length > 0, isAiAssisted: false,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    // Never expose DB driver messages, infrastructure details or user query strings.
    console.error('Search suggestions unavailable');
    return NextResponse.json({ success: false, error: 'Search is temporarily unavailable.', ...emptyResults }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
