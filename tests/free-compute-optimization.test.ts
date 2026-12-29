import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createBoundedPublicCache, invalidatePublicReadCaches, publicReadCaches} from '../src/lib/boundedPublicCache';

test('category and review cache coalesce, expire, invalidate, and never cache failures', async () => {
  let now = 0, queries = 0;
  const cache = createBoundedPublicCache(2, 30, () => now);
  const load = async () => ++queries;
  assert.deepEqual(await Promise.all([cache.get('x',load),cache.get('x',load),cache.get('x',load)]),[1,1,1]);
  assert.equal(queries,1);
  now=31;
  assert.equal(await cache.get('x',load),2);
  cache.clear();
  assert.equal(await cache.get('x',load),3);
  await assert.rejects(cache.get('error', async () => { throw new Error('db failed'); }));
  assert.equal(await cache.get('error',load),4);
  await cache.get('new',load);
  assert.equal(await cache.get('x',load),6);
});

test('invalidating while lookup is in flight never restores stale data', async () => {
  const cache = createBoundedPublicCache(1, 30);
  let finish!: (v:string)=>void;
  const first=cache.get('x',()=>new Promise<string>(r=>{finish=r}));
  await Promise.resolve();
  cache.clear();
  const second=cache.get('x',async ()=>'new');
  finish('old');
  assert.equal(await first,'old');
  assert.equal(await second,'new');
  assert.equal(await cache.get('x',async ()=>'wrong'),'new');
});

test('existing mutation tag paths invalidate only public data caches', async () => {
  publicReadCaches.categories.clear(); publicReadCaches.reviews.clear();
  await publicReadCaches.categories.get('public',async()=>1);
  await publicReadCaches.reviews.get('sample',async()=>1);
  invalidatePublicReadCaches(['products']);
  assert.equal(await publicReadCaches.categories.get('public',async()=>2),2);
  assert.equal(await publicReadCaches.reviews.get('sample',async()=>2),2);
});

const read=(name:string)=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
test('request entry points preserve auth and public visibility, avoid unneeded work',()=>{
  const admin=read('src/app/admin/layout.tsx'), hook=read('src/hooks/useAdminAiCopilot.ts');
  assert.match(admin,/href=\{item\.path\}\s+prefetch=\{false\}/);
  assert.match(admin,/fetch\('\/api\/admin\/auth', \{ cache: 'no-store' \}\)/);
  assert.match(hook,/if \(isOpen\) void fetchSnapshot\(\)/);
  const categories=read('src/app/api/categories/route.ts'), reviews=read('src/app/api/reviews/route.ts');
  assert.match(categories,/publicReadCaches\.categories\.get/);
  assert.match(categories,/\$match: publicProductFilter/);
  assert.match(reviews,/Product\.findOne\(\{_id:objectId,\.\.\.publicProductFilter\}\)/);
  assert.match(reviews,/objectId\.toHexString\(\) \+ ':' \+ version/);
  assert.match(reviews,/isApproved: true/);
  assert.match(read('src/app/api/admin/reviews/route.ts'),/purgeCacheTags\(\['reviews', 'products'/);
});
test('lightweight blog listing uses summary-only fields and detail before editing',()=> {
  assert.match(read('src/app/api/admin/blogs/route.ts'),/if \(listOnly\) postsQuery\.select\('_id title slug coverImage category isPublished featuredProducts readTimeMinutes createdAt'\)/);
  assert.match(read('src/app/api/admin/blogs/route.ts'),/isAdminAuthenticated/);
  assert.match(read('src/hooks/useAdminBlogs.ts'),/fetch\(`\/api\/admin\/blogs\/\$\{summary\._id\}`, \{cache:'no-store'\}\)/);
  assert.match(read('src/hooks/useAdminBlogs.ts'),/if \(isEditorOpen\) void fetchProducts\(\)/);
});
