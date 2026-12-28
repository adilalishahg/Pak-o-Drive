import { isAdminAuthenticated } from '@/lib/adminAuth';
import { publicProductFilter } from '@/lib/productVisibility';
import { NextResponse, after } from 'next/server';
import { queueNewlyPublishedProduct } from '@/lib/product-social/queue';
import { revalidatePath } from 'next/cache';
import { shopProjection, purgeCacheTags, getShopCategorySlugs, getShopStart, withApprovedRatings } from '@/lib/cache';
import dbConnect from '../../../lib/mongodb';
import Product from '../../../models/Product';
import Category from '../../../models/Category';
import { getAllDescendantSlugs } from '@/lib/categoryTree';
import Review from '@/models/Review';
import { SHOP_PAGE_SIZE } from '@/lib/shopNavigation';
import { expandSearchQuery } from '@/lib/searchDictionary';
import { normalizeSearchQuery, parseProductPagination, parseOptionalNumber } from '@/lib/searchSafety';
import { checkSearchRateLimit } from '@/lib/searchRateLimit';
import { generateAutoProductSeo, generateAiProductSeo } from '@/lib/productSeoGenerator';



export async function GET(request: Request) {
  const quota = checkSearchRateLimit(request, 'products');
  if (!quota.allowed) return NextResponse.json({ success: false, error: 'Too many catalog requests. Please try again shortly.' }, { status: 429, headers: { 'Retry-After': String(quota.retryAfter), 'Cache-Control': 'no-store' } });
  try {
    const { searchParams } = new URL(request.url);

    // Parsing parameters
    const category = searchParams.get('category');
    const search = normalizeSearchQuery(searchParams.get('search') ?? '');
    const minPrice = parseOptionalNumber(searchParams.get('minPrice'), 0, 1_000_000_000);
    const maxPrice = parseOptionalNumber(searchParams.get('maxPrice'), 0, 1_000_000_000);
    const rating = parseOptionalNumber(searchParams.get('rating'), 0, 5);
    const pagination = parseProductPagination(searchParams);
    if (search === null || minPrice === null || maxPrice === null || rating === null || pagination === null
      || (category !== null && normalizeSearchQuery(category) === null)
      || (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice)) {
      return NextResponse.json({ success: false, error: 'Invalid catalog filters.' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
    }
    const { page, limit, skip } = pagination;
    const isNewArrival = searchParams.get('isNewArrival');
    const isFeatured = searchParams.get('isFeatured');
    const isTopSelling = searchParams.get('isTopSelling');

    // Build query object
    const includeUnpublished = searchParams.get('includeUnpublished') === 'true';
    if (includeUnpublished && !(await isAdminAuthenticated())) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }
    const cards = searchParams.get('view') === 'cards';
    const sort = searchParams.get('sort');
    const simpleFirstPage = !includeUnpublished && cards && page === 1 && limit === SHOP_PAGE_SIZE
      && !search && minPrice === undefined && maxPrice === undefined && rating === undefined
      && !sort && isNewArrival !== 'true' && isFeatured !== 'true' && isTopSelling !== 'true';
    if (!simpleFirstPage) await dbConnect();
    const query: any = includeUnpublished ? {} : { ...publicProductFilter };

    if (category && !simpleFirstPage) {
      // Administrative reads require the current category tree; public reads
      // share the bounded tree cache with the server-rendered shop.
      const allCategorySlugs = includeUnpublished
        ? [category, ...getAllDescendantSlugs(category, await Category.find({}).maxTimeMS(2000).lean())]
        : await getShopCategorySlugs(category);
      query.$or = [
        { category: { $in: allCategorySlugs } },
        { subcategory: { $in: allCategorySlugs } },
      ];
    }

    if (search && search.trim()) {
      const cleanSearch = search.trim();
      const literal = (v: string) => v.replace(/[.*+?^\x24{}()|[\]\\]/g, '\\$&');
      const rawWords = cleanSearch.toLowerCase().replace(/[^\w\s]/g, ' ').split(/\s+/).filter(Boolean);

      let searchConditions: any[] = [];

      if (rawWords.length >= 2) {
        // Multi-word search (e.g. "Side mirror"): Require all words so unrelated items (like tape) don't match
        const allTokensConditions = rawWords.map((w) => ({
          $or: [
            { name: { $regex: `\\b${w}`, $options: 'i' } },
            { description: { $regex: `\\b${w}`, $options: 'i' } },
            { seoKeywords: { $regex: w, $options: 'i' } },
          ],
        }));

        searchConditions = [
          { $and: allTokensConditions },
          { name: { $regex: literal(cleanSearch), $options: 'i' } },
          { seoKeywords: { $regex: literal(cleanSearch), $options: 'i' } },
        ];
      } else {
        const tokens = expandSearchQuery(cleanSearch);
        if (!tokens.length) tokens.push(cleanSearch);
        const regexList = tokens.map((t) => new RegExp(literal(t), 'i'));
        searchConditions = [
          { name: { $in: regexList } },
          { description: { $in: regexList } },
          { category: { $in: regexList } },
          { subcategory: { $in: regexList } },
        ];
      }

      if (query.$or) {
        query.$and = [{ $or: query.$or }, { $or: searchConditions }];
        delete query.$or;
      } else {
        query.$or = searchConditions;
      }
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      query.price = {};
      if (minPrice !== undefined) query.price.$gte = minPrice;
      if (maxPrice !== undefined) query.price.$lte = maxPrice;
    }

    if (rating !== undefined && includeUnpublished) {
      query.rating = { $gte: rating };
    }

    if (isNewArrival === 'true') {
      query.isNewArrival = true;
    }

    if (isFeatured === 'true') {
      query.isFeatured = true;
    }

    if (isTopSelling === 'true') {
      query.isTopSelling = true;
    }

    const order: Record<string, 1 | -1> = { createdAt: -1, _id: -1 };
    if (sort === 'price-asc' || sort === 'price-desc' || sort === 'rating-desc') {
      delete order.createdAt;
      delete order._id;
      order[sort === 'rating-desc' ? 'rating' : 'price'] = sort === 'price-asc' ? 1 : -1;
      order._id = 1;
    }

    let totalProducts: number;
    let products: any[];
    if (simpleFirstPage) {
      const first = await getShopStart(category);
      totalProducts = first.total;
      products = first.items;
    } else if (!includeUnpublished && (rating !== undefined || sort === 'rating-desc')) {
      // Rating filtering/sorting must use the same approved summaries displayed
      // on cards, before pagination, rather than stale imported product counters.
      const pipeline: import('mongoose').PipelineStage[] = [
        { $match: query },
        { $lookup: {
          from: Review.collection.name,
          localField: '_id', foreignField: 'productId',
          pipeline: [{ $match: { isApproved: true } }, { $group: {
            _id: null, count: { $sum: 1 }, average: { $avg: '$rating' },
          } }],
          as: '_approvedSummary',
        } },
        { $set: {
          rating: { $round: [{ $ifNull: [{ $arrayElemAt: ['$_approvedSummary.average', 0] }, 0] }, 1] },
          reviewsCount: { $ifNull: [{ $arrayElemAt: ['$_approvedSummary.count', 0] }, 0] },
        } },
        { $unset: '_approvedSummary' },
        ...(rating !== undefined ? [{ $match: { rating: { $gte: rating } } }] : []),
        { $facet: {
          total: [{ $count: 'value' }],
          items: [
            { $sort: order },
            { $skip: skip },
            { $limit: limit },
            ...(cards ? [{ $project: Object.fromEntries(shopProjection.split(' ').map(field => [field, 1])) }] : []),
          ],
        } },
      ];
      const [result] = await Product.aggregate(pipeline).option({ maxTimeMS: 2500 });
      totalProducts = result?.total[0]?.value ?? 0;
      products = result?.items ?? [];
    } else {
      [totalProducts, products] = await Promise.all([
        Product.countDocuments(query).maxTimeMS(2500),
        Product.find(query, cards ? shopProjection : undefined)
          .sort(order).skip(skip).limit(limit).maxTimeMS(2500).lean(),
      ]);
      if (!includeUnpublished) products = await withApprovedRatings(products);
    }

    if (!sort && search && search.trim() && products.length > 1) {
      const qLower = search.toLowerCase().trim();
      products.sort((a: any, b: any) => {
        const aName = (a.name || '').toLowerCase();
        const bName = (b.name || '').toLowerCase();
        const aExact = aName.includes(qLower) ? 1 : 0;
        const bExact = bName.includes(qLower) ? 1 : 0;
        if (aExact !== bExact) return bExact - aExact;
        return 0;
      });
    }

    return NextResponse.json({ 
      success: true, 
      count: products.length, 
      pagination: {
        total: totalProducts,
        page,
        limit,
        pages: Math.ceil(totalProducts / limit)
      },
      data: products,
      products: cards ? undefined : products
    }, {

      headers: {
        'Cache-Control': includeUnpublished || search ? 'private, no-store' : 'public, s-maxage=30, stale-while-revalidate=30'
      }
    });
  } catch (error: any) {
    console.error('Error fetching products API:', error);
    return NextResponse.json({ success: false, error: 'Failed to fetch products.' }, { status: 500 });
  }
}

// POST trigger to create a product OR seed if body/parameters indicate seeding
export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) return Response.json({ success: false }, { status: 401 });
  try {
    await dbConnect();

    // Check if there is a JSON body or a seed query parameter
    const url = new URL(request.url);
    const shouldSeed = url.searchParams.get('seed') === 'true';
    if (shouldSeed && process.env.NODE_ENV === 'production') return Response.json({ success: false }, { status: 403 });

    let body: any = null;
    try {
      body = await request.json();
    } catch (e) {
      // Body is empty or not JSON, which is fine if we want to trigger seed
    }

    if (body && body.name && body.price !== undefined) {
      // Validate required fields
      const {
        name,
        description,
        price,
        originalPrice,
        category,
        subcategory,
        image,
        images,
        video,
        seoTitle,
        seoDescription,
        seoKeywords,
        rating,
        reviewsCount,
        isNewArrival,
        isFeatured,
        isTopSelling,
        stock,
        specifications,
        variants,
      } = body;

      if (!name || !description || price === undefined || !category || !image) {
        return NextResponse.json(
          { success: false, error: 'Please provide all required fields: name, description, price, category, image.' },
          { status: 400 }
        );
      }

      // Auto-create Main Category & Subcategory if they do not exist
      const categoryName = (category || 'General').trim();
      const categorySlug = categoryName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

      let existingCategory = await Category.findOne({
        $or: [{ slug: categorySlug }, { name: new RegExp(`^${categoryName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }],
      });

      if (!existingCategory) {
        existingCategory = await Category.create({
          name: categoryName.replace(/-/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase()),
          slug: categorySlug,
          icon: 'fas fa-tag',
          image: image || '',
          parentCategory: '',
          productCount: 1,
        });
      } else {
        await Category.updateOne({ _id: existingCategory._id }, { $inc: { productCount: 1 } });
      }

      let finalSubcategorySlug = '';
      if (subcategory && subcategory.trim()) {
        const subName = subcategory.trim();
        const subSlug = subName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

        let existingSub = await Category.findOne({
          $or: [{ slug: subSlug }, { name: new RegExp(`^${subName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }],
        });

        if (!existingSub) {
          existingSub = await Category.create({
            name: subName.replace(/-/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase()),
            slug: subSlug,
            icon: 'fas fa-angle-right',
            image: image || '',
            parentCategory: existingCategory.slug,
            productCount: 1,
          });
        } else {
          if (!existingSub.parentCategory) {
            await Category.updateOne({ _id: existingSub._id }, { parentCategory: existingCategory.slug, $inc: { productCount: 1 } });
          } else {
            await Category.updateOne({ _id: existingSub._id }, { $inc: { productCount: 1 } });
          }
        }
        finalSubcategorySlug = existingSub.slug;
      }

      // Build deterministic SEO defaults (fast, no paid API dependency)
      const autoSeo = generateAutoProductSeo({
        name: name.trim(),
        price: Number(price),
        category: existingCategory.slug,
        subcategory: finalSubcategorySlug,
        description: description.trim(),
        brand: body.brand || specifications?.Brand,
        stock: stock !== undefined ? Number(stock) : 10,
        image,
        images: images || [],
      });

      const resolvedSlug = (body.slug && body.slug.trim()) ? body.slug.trim() : autoSeo.slug;

      // Create new product
      const newProduct = new Product({
        name: name.trim(),
        slug: resolvedSlug,
        description: description.trim(),
        price: Number(price),
        originalPrice: originalPrice !== undefined ? Number(originalPrice) : Number(price),
        category: existingCategory.slug,
        subcategory: finalSubcategorySlug,
        image,
        images: images || [],
        imageAlts: Array.isArray(body.imageAlts) && body.imageAlts.length > 0 ? body.imageAlts : autoSeo.imageAlts,
        video: video || '',
        status: body.status || 'published',
        seoNoIndex: Boolean(body.seoNoIndex),
        brand: body.brand || specifications?.Brand || '',
        sku: body.sku || '',
        gtin: body.gtin || '',
        mpn: body.mpn || '',
        primaryKeyword: (body.primaryKeyword && body.primaryKeyword.trim()) ? body.primaryKeyword.trim() : autoSeo.primaryKeyword,
        relatedKeywords: Array.isArray(body.relatedKeywords) ? body.relatedKeywords : (autoSeo.relatedKeywords || []),
        seoTitle: (seoTitle && seoTitle.trim().length > 10) ? seoTitle.trim() : autoSeo.seoTitle,
        seoDescription: (seoDescription && seoDescription.trim().length > 20) ? seoDescription.trim() : autoSeo.seoDescription,
        seoKeywords: (seoKeywords && seoKeywords.trim().length > 10) ? seoKeywords.trim() : autoSeo.seoKeywords,
        canonicalUrl: body.canonicalUrl || '',
        ogTitle: body.ogTitle || '',
        ogDescription: body.ogDescription || '',
        ogImage: body.ogImage || '',
        seoManualOverrides: Array.isArray(body.seoManualOverrides) ? body.seoManualOverrides : [],
        features: Array.isArray(body.features) ? body.features : [],
        compatibility: body.compatibility || '',
        usageInstructions: body.usageInstructions || '',
        benefits: Array.isArray(body.benefits) ? body.benefits : [],
        faqs: Array.isArray(body.faqs) ? body.faqs : [],
        rating: rating !== undefined ? Number(rating) : 0,
        reviewsCount: reviewsCount !== undefined ? Number(reviewsCount) : 0,
        isNewArrival: !!isNewArrival,
        isFeatured: !!isFeatured,
        isTopSelling: !!isTopSelling,
        stock: stock !== undefined ? Number(stock) : 10,
        specifications: specifications || {},
        variants: variants || [],
      });

      const saved = await newProduct.save();
      if(saved.socialPublishAt && process.env.PRODUCT_SOCIAL_AUTO_PUBLISH==='true') {
        const socialId=String(saved._id);
        after(async()=>{ await queueNewlyPublishedProduct(socialId); });
      }

      purgeCacheTags(['products', 'categories']);
      try {
        revalidatePath('/');
        revalidatePath('/shop');
        revalidatePath('/sitemap.xml');
        revalidatePath('/sitemap-products.xml');
        revalidatePath('/sitemap-categories.xml');
        revalidatePath('/feeds/google-shopping.xml');
        revalidatePath('/feeds/meta-catalog.csv');
      } catch (err) {
        console.warn('Path revalidation warning:', err);
      }

      return NextResponse.json({ success: true, message: 'Product created successfully!', data: saved }, { status: 201 });


    }


    // Default to seeding if requested or if no body provided
    const count = await Product.countDocuments();
    if (count > 0 && !shouldSeed) {
      return NextResponse.json({
        success: true,
        message: 'Database already seeded. To force seed, pass ?seed=true',
        count,
      });
    }

    const mockProducts = [
      {
        name: 'Sony WH-1000XM5 Wireless Noise Canceling Headphones',
        description: 'Industry-leading noise canceling wireless headphones with Alexa built-in. Features auto noise canceling optimizer, crystal clear hands-free calling, and up to 30 hours of battery life.',
        price: 85000,
        originalPrice: 95000,
        category: 'headphones',
        image: '/img/product-3.png',
        rating: 5,
        reviewsCount: 124,
        isNewArrival: true,
        isFeatured: true,
        isTopSelling: true,
        stock: 15,
        specifications: {
          Brand: 'Sony',
          Model: 'WH-1000XM5',
          Color: 'Black',
          Battery: 'Up to 30 hours',
          Connection: 'Bluetooth 5.2',
        },
      },
      {
        name: 'Anker PowerPort III 65W Fast Charger',
        description: 'Compact 3-port wall charger with GaN technology. Charges smartphones, tablets, and USB-C notebooks at top speed. Features dynamic power allocation and safety systems.',
        price: 6800,
        originalPrice: 8500,
        category: 'chargers',
        image: '/img/product-4.png',
        rating: 4,
        reviewsCount: 88,
        isNewArrival: false,
        isFeatured: true,
        isTopSelling: true,
        stock: 40,
        specifications: {
          Brand: 'Anker',
          Ports: '2x USB-C, 1x USB-A',
          Wattage: '65W Max',
          Technology: 'GaN II Fast Charging',
        },
      },
      {
        name: 'Pioneer AVH-Z5250BT Double-DIN Car Media Receiver',
        description: 'High-performance car touchscreen receiver featuring Apple CarPlay, Android Auto, Bluetooth, WebLink, and Full HD playback from USB. Perfect for dashboard entertainment and navigation.',
        price: 49500,
        originalPrice: 55000,
        category: 'automotive',
        image: '/img/product-8.png',
        rating: 5,
        reviewsCount: 42,
        isNewArrival: true,
        isFeatured: true,
        isTopSelling: false,
        stock: 8,
        specifications: {
          Brand: 'Pioneer',
          Screen: '6.8-inch Touchscreen',
          Compatibility: 'Apple CarPlay, Android Auto',
          Features: 'Bluetooth, FLAC Support, Spotify control',
        },
      },
      {
        name: 'Samsung Galaxy Watch 6 Classic',
        description: 'Premium smartwatch with rotation bezel, body composition analysis, sleep tracking, heart rate monitor, and custom workout coaching. Up to 40 hours battery life with fast charging.',
        price: 48000,
        originalPrice: 52000,
        category: 'smartwatches',
        image: '/img/product-2.png',
        rating: 4,
        reviewsCount: 65,
        isNewArrival: true,
        isFeatured: false,
        isTopSelling: true,
        stock: 22,
        specifications: {
          Brand: 'Samsung',
          Size: '43mm',
          OS: 'Wear OS 4',
          Connectivity: 'Bluetooth, Wi-Fi, NFC',
        },
      },
      {
        name: 'Premium USB-C to USB-C Braided Cable 2m',
        description: 'Ultra-durable nylon braided USB-C cable supporting up to 100W Power Delivery (PD) fast charging and 480Mbps data sync speed. Extended strain relief joints prevent fraying.',
        price: 1500,
        originalPrice: 2000,
        category: 'chargers',
        image: '/img/product-12.png',
        rating: 4,
        reviewsCount: 152,
        isNewArrival: false,
        isFeatured: false,
        isTopSelling: true,
        stock: 120,
        specifications: {
          Length: '2 Meters',
          Material: 'Nylon Braided',
          Capacity: '100W Power Delivery',
        },
      },
      {
        name: 'JBL Tune 760NC Over-Ear Wireless ANC Headphones',
        description: 'Active Noise Cancelling wireless over-ear headphones with JBL Pure Bass sound. Lightweight foldable design offers up to 35 hours of battery life with noise canceling on.',
        price: 24500,
        originalPrice: 28000,
        category: 'headphones',
        image: '/img/product-5.png',
        rating: 4,
        reviewsCount: 54,
        isNewArrival: false,
        isFeatured: false,
        isTopSelling: false,
        stock: 30,
        specifications: {
          Brand: 'JBL',
          Type: 'Over-Ear',
          Battery: 'Up to 35 hours ANC',
          Weight: '220g',
        },
      },
      {
        name: 'Xiaomi Mi 37W Dual Port Car Charger',
        description: 'High-speed metal car charger featuring dual USB outputs. Charging port 1 supports 10W and port 2 supports up to 27W fast charging. Compatible with all standard cigarette lighter outlets.',
        price: 2500,
        originalPrice: 3200,
        category: 'automotive',
        image: '/img/product-13.png',
        rating: 5,
        reviewsCount: 97,
        isNewArrival: false,
        isFeatured: true,
        isTopSelling: true,
        stock: 75,
        specifications: {
          Brand: 'Xiaomi',
          Input: '12V-24V',
          Outputs: 'Dual USB ports',
          MaxOutput: '37W Total',
        },
      },
      {
        name: 'SanDisk Ultra Dual Drive Luxe USB Type-C 128GB',
        description: 'All-metal 2-in-1 flash drive with reversible USB Type-C and traditional Type-A connectors. Move content seamlessly between smartphones, tablets, Macs, and computers.',
        price: 3500,
        originalPrice: 4500,
        category: 'accessories',
        image: '/img/product-10.png',
        rating: 4,
        reviewsCount: 201,
        isNewArrival: true,
        isFeatured: false,
        isTopSelling: true,
        stock: 90,
        specifications: {
          Brand: 'SanDisk',
          Capacity: '128GB',
          ReadSpeed: 'Up to 150MB/s',
          Material: 'Metal casing',
        },
      },
    ];

    // Delete existing products if forcing seed
    if (shouldSeed) {
      await Product.deleteMany({});
    }

    const inserted = await Product.insertMany(mockProducts);
    return NextResponse.json({
      success: true,
      message: 'Database seeded successfully with default electronic products!',
      count: inserted.length,
      data: inserted,
    });
  } catch (error: any) {
    console.error('Error in products POST API:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
