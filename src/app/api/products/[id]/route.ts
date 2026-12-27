import { isAdminAuthenticated } from '@/lib/adminAuth';
import { publicProductFilter } from '@/lib/productVisibility';
import mongoose from 'mongoose';
import { NextResponse, after } from 'next/server';
import { queueNewlyPublishedProduct } from '@/lib/product-social/queue';
import { revalidatePath } from 'next/cache';
import { purgeCacheTags } from '@/lib/cache';
import dbConnect from '../../../../lib/mongodb';
import Product from '../../../../models/Product';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await dbConnect();
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) return NextResponse.json({success:false,error:'Invalid product ID.'},{status:400});
    const includeUnpublished = new URL(request.url).searchParams.get('includeUnpublished') === 'true';
    if (includeUnpublished && !(await isAdminAuthenticated())) return NextResponse.json({success:false,error:'Unauthorized'},{status:401});
    const product = await Product.findOne({ _id:id, ...(includeUnpublished ? {} : publicProductFilter) }).lean();

    if (!product) {
      return NextResponse.json({ success: false, error: 'Product not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: product }, {
      headers: {
        'Cache-Control': includeUnpublished ? 'private, no-store' : 'public, s-maxage=120, stale-while-revalidate=300'
      }
    });
  } catch (error: any) {
    console.error('Error fetching single product API:', error);
    return NextResponse.json({ success: false, error: 'Failed to fetch product.' }, { status: 500 });
  }
}

import {
  generateDeterministicProductSeo,
  mergeSeoRespectingManualOverrides,
} from '@/lib/seo/productEngine';
import { generateSeoSlug, isValidCanonicalUrl } from '@/lib/seo/config';

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) return Response.json({ success: false }, { status: 401 });
  try {
    await dbConnect();
    const { id } = await params;
    const body = await request.json();

    const existing = await Product.findById(id).lean<any>();
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Product not found' }, { status: 404 });
    }

    if (body.canonicalUrl !== undefined && !isValidCanonicalUrl(body.canonicalUrl)) {
      return NextResponse.json(
        { success: false, error: 'Invalid canonical URL format. Must start with http:// or https://.' },
        { status: 400 }
      );
    }

    const oldSlug = (existing.slug || '').trim();
    const nextSlug = body.slug !== undefined && String(body.slug).trim()
      ? generateSeoSlug(String(body.slug))
      : oldSlug;

    if (nextSlug && nextSlug !== oldSlug) {
      const collision = await Product.findOne({ slug: nextSlug, _id: { $ne: id } }).select('_id').lean();
      if (collision) {
        return NextResponse.json(
          { success: false, error: `Slug "${nextSlug}" is already used by another product.` },
          { status: 409 }
        );
      }
      body.slug = nextSlug;
      const prevSlugs = new Set<string>(Array.isArray(existing.previousSlugs) ? existing.previousSlugs : []);
      if (oldSlug) prevSlugs.add(oldSlug);
      prevSlugs.delete(nextSlug);
      body.previousSlugs = Array.from(prevSlugs);
    }

    // Track manual SEO overrides safely without overwriting untouched manual fields
    const mergedManualOverrides = Array.isArray(body.seoManualOverrides)
      ? body.seoManualOverrides
      : Array.isArray(existing.seoManualOverrides)
        ? existing.seoManualOverrides
        : [];

    const generated = generateDeterministicProductSeo({
      name: body.name ?? existing.name,
      slug: body.slug ?? existing.slug,
      brand: body.brand ?? existing.brand ?? existing.specifications?.Brand,
      price: body.price ?? existing.price,
      originalPrice: body.originalPrice ?? existing.originalPrice,
      stock: body.stock ?? existing.stock,
      category: body.category ?? existing.category,
      subcategory: body.subcategory ?? existing.subcategory,
      description: body.description ?? existing.description,
      image: body.image ?? existing.image,
      images: body.images ?? existing.images,
      imageAlts: body.imageAlts ?? existing.imageAlts,
    });

    const autoFill = mergeSeoRespectingManualOverrides(
      {
        name: body.name ?? existing.name,
        slug: body.slug ?? existing.slug,
        seoTitle: body.seoTitle ?? existing.seoTitle,
        seoDescription: body.seoDescription ?? existing.seoDescription,
        primaryKeyword: body.primaryKeyword ?? existing.primaryKeyword,
        relatedKeywords: body.relatedKeywords ?? existing.relatedKeywords,
        image: body.image ?? existing.image,
        images: body.images ?? existing.images,
        imageAlts: body.imageAlts ?? existing.imageAlts,
        seoManualOverrides: mergedManualOverrides,
      },
      generated,
      false
    );

    if (autoFill.slug && !body.slug && !existing.slug) body.slug = autoFill.slug;
    if (autoFill.seoTitle && body.seoTitle === undefined) body.seoTitle = autoFill.seoTitle;
    if (autoFill.seoDescription && body.seoDescription === undefined) body.seoDescription = autoFill.seoDescription;
    if (autoFill.primaryKeyword && body.primaryKeyword === undefined) body.primaryKeyword = autoFill.primaryKeyword;
    if (autoFill.relatedKeywords && body.relatedKeywords === undefined) body.relatedKeywords = autoFill.relatedKeywords;
    if (autoFill.imageAlts && body.imageAlts === undefined) body.imageAlts = autoFill.imageAlts;

    // Never accept a client-supplied automation timestamp.
    delete body.socialPublishAt;
    delete body.socialEnqueuedAt;
    const nextStatus = body.status ?? existing.status ?? 'published';
    const nextNoIndex = body.seoNoIndex ?? existing.seoNoIndex;
    if ((existing.status === 'draft' || existing.status === 'archived' || existing.seoNoIndex) && nextStatus === 'published' && !nextNoIndex && !existing.socialPublishAt) {
      body.socialPublishAt = new Date();
    }
    const updatedProduct = await Product.findByIdAndUpdate(
      id,
      { $set: body },
      { new: true, runValidators: true }
    );

    if (!updatedProduct) {
      return NextResponse.json({ success: false, error: 'Product not found' }, { status: 404 });
    }

    if(body.socialPublishAt && process.env.PRODUCT_SOCIAL_AUTO_PUBLISH==='true') {
      after(async()=>{ await queueNewlyPublishedProduct(id); });
    }

    purgeCacheTags([
      'products',
      'categories',
      'product-' + id,
      ...(oldSlug ? ['product-' + oldSlug] : []),
      ...(updatedProduct.slug ? ['product-' + updatedProduct.slug] : []),
    ]);
    try {
      revalidatePath('/');
      revalidatePath('/shop');
      revalidatePath('/product/' + id);
      if (oldSlug) revalidatePath('/product/' + oldSlug);
      if (updatedProduct.slug) revalidatePath('/product/' + updatedProduct.slug);
      revalidatePath('/sitemap.xml');
      revalidatePath('/sitemap-products.xml');
      revalidatePath('/sitemap-categories.xml');
      revalidatePath('/feeds/google-shopping.xml');
        revalidatePath('/feeds/meta-catalog.csv');
    } catch (err) {
      console.warn('Revalidation warning on PUT:', err);
    }

    return NextResponse.json({ success: true, message: 'Product updated successfully!', data: updatedProduct });
  } catch (error: any) {
    console.error('Error updating product API:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) return Response.json({ success: false }, { status: 401 });
  try {
    await dbConnect();
    const { id } = await params;
    const deletedProduct = await Product.findByIdAndDelete(id);

    if (!deletedProduct) {
      return NextResponse.json({ success: false, error: 'Product not found' }, { status: 404 });
    }

    purgeCacheTags(['products', 'categories', 'product-' + id]);
    try {
      revalidatePath('/');
      revalidatePath('/shop');
      revalidatePath('/product/' + id);
    } catch (err) {
      console.warn('Revalidation warning on DELETE:', err);
    }

    return NextResponse.json({ success: true, message: 'Product deleted successfully!', data: deletedProduct });
  } catch (error: any) {
    console.error('Error deleting product API:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
