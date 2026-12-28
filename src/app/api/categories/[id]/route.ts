import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { purgeCacheTags } from '@/lib/cache';
import { resolveCategoryIcon } from '@/lib/categoryIconService';
import dbConnect from '../../../../lib/mongodb';
import Category from '../../../../models/Category';
import { isAdminAuthenticated } from '@/lib/adminAuth';

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    await dbConnect();
    const { id } = await params;
    const body = await request.json();

    const existing = await Category.findById(id).lean<any>();
    if (!existing) {
      return NextResponse.json({ success: false, error: 'Category not found' }, { status: 404 });
    }

    // Partial metadata/name updates must preserve an existing icon. Resolve only a supplied icon.
    if (body.icon) {
      body.icon = await resolveCategoryIcon(body.name || existing.name || '', body.icon);
    }

    if (body.slug && String(body.slug).trim() && String(body.slug).trim() !== existing.slug) {
      const nextSlug = String(body.slug).toLowerCase().trim().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
      const collision = await Category.findOne({ slug: nextSlug, _id: { $ne: id } }).select('_id').lean();
      if (collision) {
        return NextResponse.json({ success: false, error: `Category slug "${nextSlug}" already exists.` }, { status: 409 });
      }
      const prevSlugs = new Set<string>(Array.isArray(existing.previousSlugs) ? existing.previousSlugs : []);
      if (existing.slug) prevSlugs.add(existing.slug);
      prevSlugs.delete(nextSlug);
      body.slug = nextSlug;
      body.previousSlugs = Array.from(prevSlugs);
    }

    const updatedCategory = await Category.findByIdAndUpdate(
      id,
      { $set: body },
      { new: true, runValidators: true }
    );

    if (!updatedCategory) {
      return NextResponse.json({ success: false, error: 'Category not found' }, { status: 404 });
    }

    purgeCacheTags(['categories', 'products']);
    try {
      revalidatePath('/');
      revalidatePath('/shop');
      revalidatePath('/sitemap.xml');
      revalidatePath('/sitemap-categories.xml');
      if (existing.slug) revalidatePath('/category/' + existing.slug);
      if (updatedCategory.slug) revalidatePath('/category/' + updatedCategory.slug);
    } catch (err) {
      console.warn('Category revalidation warning on PUT:', err);
    }

    return NextResponse.json({ success: true, message: 'Category updated successfully!', data: updatedCategory });
  } catch (error: any) {
    console.error('Error updating category API:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
  try {
    await dbConnect();
    const { id } = await params;
    const deletedCategory = await Category.findByIdAndDelete(id);

    if (!deletedCategory) {
      return NextResponse.json({ success: false, error: 'Category not found' }, { status: 404 });
    }

    // Safely unassign products pointing to this category or subcategory
    try {
      const Product = (await import('@/models/Product')).default;
      await Product.updateMany(
        { category: deletedCategory.slug },
        { $set: { category: 'general' } }
      );
      await Product.updateMany(
        { subcategory: deletedCategory.slug },
        { $set: { subcategory: '' } }
      );
      // If any child subcategories had this as parent, detach them
      await Category.updateMany(
        { parentCategory: deletedCategory.slug },
        { $set: { parentCategory: '' } }
      );
    } catch (cleanupErr) {
      console.warn('Post-delete category product cleanup warning:', cleanupErr);
    }

    purgeCacheTags(['categories', 'products']);
    try {
      revalidatePath('/');
      revalidatePath('/shop');
    } catch (err) {
      console.warn('Category revalidation warning on DELETE:', err);
    }

    return NextResponse.json({ success: true, message: 'Category deleted successfully!', data: deletedCategory });
  } catch (error: any) {
    console.error('Error deleting category API:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
