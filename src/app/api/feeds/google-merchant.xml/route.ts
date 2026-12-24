import { GET as getUnifiedFeed } from '@/app/feeds/google-shopping.xml/route';

export const revalidate = 3600;

export async function GET() {
  return getUnifiedFeed();
}
