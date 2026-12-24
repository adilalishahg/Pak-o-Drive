import React from 'react';
import Link from 'next/link';

export interface ProductBreadcrumbProps {
  category: string;
  productName: string;
}

export function ProductBreadcrumb({ category, productName }: ProductBreadcrumbProps) {
  return (
    <div style={{ background: '#fff', borderBottom: '1px solid #e2e8f0', padding: '10px 0' }}>
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <nav aria-label="breadcrumb">
          <ol className="breadcrumb mb-0" style={{ fontSize: '0.75rem', flexWrap: 'nowrap', overflow: 'hidden' }}>
            <li className="breadcrumb-item flex-shrink-0">
              <Link href="/" className="text-decoration-none text-muted">Home</Link>
            </li>
            <li className="breadcrumb-item flex-shrink-0">
              <Link href="/shop" className="text-decoration-none text-muted">Shop</Link>
            </li>
            <li className="breadcrumb-item flex-shrink-0">
              <Link
                href={`/category/${encodeURIComponent(category.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''))}`}
                className="text-decoration-none text-muted text-capitalize"
              >
                {category.replace(/-/g, ' ')}
              </Link>
            </li>
            <li
              className="breadcrumb-item active text-dark fw-semibold"
              style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
            >
              {productName}
            </li>
          </ol>
        </nav>
      </div>
    </div>
  );
}
