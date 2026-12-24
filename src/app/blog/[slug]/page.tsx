import { notFound, permanentRedirect } from 'next/navigation';
import { getBlogPostBySlug } from '@/lib/blog';

interface PageProps {
  params: Promise<{ slug: string }>;
}

/**
 * Eliminates duplicate blog URLs by permanently redirecting /blog/[slug]
 * to the canonical hub URL (/auto/[slug] or /general/[slug]).
 */
export default async function BlogPostRedirectPage({ params }: PageProps) {
  const { slug } = await params;
  const post = await getBlogPostBySlug(slug);
  if (!post) {
    return notFound();
  }
  const hubPrefix = post.hub === 'general' ? 'general' : 'auto';
  permanentRedirect(`/${hubPrefix}/${post.slug}`);
}
