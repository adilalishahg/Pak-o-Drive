import { isAdminAuthenticated } from '@/lib/adminAuth';
import { NextResponse } from 'next/server';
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
    const product = await Product.findById(id).lean();

    if (!product) {
      return NextResponse.json({ success: false, error: 'Product not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, data: product }, {
      headers: {
        'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300'
      }
    });
  } catch (error: any) {
    console.error('Error fetching single product API:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

import { generateAutoProductSeo, generateAiProductSeo } from '@/lib/productSeoGenerator';

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) return Response.json({ success: false }, { status: 401 });
  try {
    await dbConnect();
    const { id } = await params;
    const body = await request.json();

    if (body.name) {
      const autoSeo = await generateAiProductSeo({
        name: body.name,
        price: body.price,
        category: body.category,
        subcategory: body.subcategory,
        description: body.description,
      });

      if (!body.slug) {
        body.slug = autoSeo.slug;
      }
      if (!body.seoTitle || body.seoTitle.trim().length < 10) {
        body.seoTitle = autoSeo.seoTitle;
      }
      if (!body.seoDescription || body.seoDescription.trim().length < 20) {
        body.seoDescription = autoSeo.seoDescription;
      }
      if (!body.seoKeywords || body.seoKeywords.trim().length < 10) {
        body.seoKeywords = autoSeo.seoKeywords;
      }
    }

    const updatedProduct = await Product.findByIdAndUpdate(
      id,
      { $set: body },
      { new: true, runValidators: true }
    );

    if (!updatedProduct) {
      return NextResponse.json({ success: false, error: 'Product not found' }, { status: 404 });
    }

    purgeCacheTags(['products', 'categories', 'product-' + id, ...(updatedProduct.slug ? ['product-' + updatedProduct.slug] : [])]);
    try {
      revalidatePath('/');
      revalidatePath('/shop');
      revalidatePath('/product/' + id);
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
