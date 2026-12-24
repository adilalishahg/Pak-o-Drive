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

    if (body.icon || body.name) {
      body.icon = await resolveCategoryIcon(body.name || '', body.icon);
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
