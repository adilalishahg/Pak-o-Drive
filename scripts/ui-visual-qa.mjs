/** Browser screenshot and layout smoke checks; only disposable local fixture. */
import assert from 'node:assert/strict';
import {mkdir, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';

const base = 'http://127.0.0.1:3578';
assert.equal(process.env.READINESS_SEED_CONFIRM, 'ISOLATED_SYNTHETIC_ONLY');
assert.equal(process.env.READINESS_BASE_URL, base);
assert.equal(process.env.MONGODB_URI, 'mongodb://127.0.0.1:27017/readiness_qa_catalog?replicaSet=readiness-qa');
const toolsPath = process.env.PD_PLAYWRIGHT_TOOLS;
assert.ok(toolsPath, 'Set PD_PLAYWRIGHT_TOOLS to the dedicated, pinned local QA tools directory.');
const {chromium} = createRequire(resolve(toolsPath,'package.json'))('playwright');
const output = resolve('ui-qa-artifacts');
await mkdir(output,{recursive:true});
const browser = await chromium.launch({headless:true});
const findings=[];
const routes=[
  {name:'home',path:'/',expected:/QA Accessor/i},
  {name:'category',path:'/shop?category=qa-accessories',expected:/QA Accessories/i},
  {name:'product',path:'/product/qa-product-1',expected:/QA Accessory 1/i},
  {name:'cart-empty',path:'/cart',expected:/Your Cart is Empty/i},
  {name:'checkout-empty',path:'/checkout',expected:/cart is empty/i},
];
try {
  for (const width of [320, 360, 390, 430, 768, 1280]) {
    const context=await browser.newContext({viewport:{width,height:width<768?844:900},hasTouch:width<768,isMobile:width<768,deviceScaleFactor:1,reducedMotion:'reduce',serviceWorkers:'block'});
    // No browser calls to any external host, even from the synthetic storefront.
    await context.route('**/*',route=>{
      let url;
      try{url=new URL(route.request().url());}catch{return route.abort();}
      return url.origin===base ? route.continue() : route.abort();
    });
    const page=await context.newPage();
    try {
      for (const item of routes) {
        const issues=[];
        const notes=[];
        try {
          const response=await page.goto(base+item.path,{waitUntil:'domcontentloaded',timeout:45_000});
          assert.ok(response?.ok(), 'HTTP '+response?.status());
          await page.getByText(item.expected).filter({visible:true}).first().waitFor({state:'visible',timeout:20_000});
          // Cards are ordinary product navigation, not independently marked-up
          // products. Check raw HTML (search crawlers) and the hydrated page.
          const html=await response.text();
          assert.doesNotMatch(html, /itemtype=["']https?:\/\/schema\.org\/Product["']/i, 'Incomplete Product card microdata found in initial HTML');
          const productScopes=page.locator('[itemscope][itemtype="https://schema.org/Product"], [itemscope][itemtype="http://schema.org/Product"]');
          assert.equal(await productScopes.count(),0,'Incomplete Product card microdata found after hydration');
          if(item.name==='home'||item.name==='category'||item.name==='product'){
            const products=await page.locator('script[type="application/ld+json"]').evaluateAll(nodes=>
              nodes.map(node=>JSON.parse(node.textContent)).filter(ld=>ld['@type']==='Product'||ld['@type']==='ProductGroup')
            );
            assert.equal(products.length,item.name==='product'?1:0,'Only the authoritative product detail schema should describe a Product');
            if(item.name==='product'){
              const [product]=products;
              assert.equal(product.offers.price,500);
              assert.equal(product.offers.priceCurrency,'PKR');
              assert.equal(product.offers.availability,'https://schema.org/InStock');
              assert.equal(product.aggregateRating,undefined,'Do not invent fixture reviews');
              assert.equal(product.review,undefined,'Do not invent fixture reviews');
            }
            notes.push('Product card microdata absent; authoritative product detail JSON-LD preserved');
          }
          await page.evaluate(()=>document.fonts.ready);
          const metrics=await page.evaluate(()=>{
            const visible=e=>{const r=e.getBoundingClientRect();const s=getComputedStyle(e);return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'};
            const vw=document.documentElement.clientWidth;
            const mainOverflow=document.documentElement.scrollWidth-vw;
            const selectors=['.pd-category-view-all','.product-card-btn','.pd-shop-toolbar input[type="search"]','.pd-mobile-buy-bar button'];
            const tooSmall=Array.from(document.querySelectorAll(selectors.join(','))).filter(visible).filter(e=>e.getBoundingClientRect().height<43.5).map(e=>e.className||e.tagName);
            const hiddenOverflows=Array.from(document.querySelectorAll('main, .pd-shop-toolbar, .category-section-block, .pd-product-page, .product-card-container')).filter(visible).filter(e=>e.scrollWidth>e.clientWidth+3&&getComputedStyle(e).overflowX==='hidden').map(e=>e.className||e.tagName);
            return {vw,mainOverflow,tooSmall,hiddenOverflows};
          });
          if(metrics.mainOverflow>2)issues.push('document overflow '+metrics.mainOverflow+'px');
          if(width<768 && metrics.tooSmall.length)issues.push('short mobile controls: '+metrics.tooSmall.slice(0,5).join(', '));
          if(metrics.hiddenOverflows.length)issues.push('clipped layout containers: '+metrics.hiddenOverflows.slice(0,5).join(', '));
          // Current first-page content, not merely an HTTP 200 or a loading placeholder.
          if(item.name==='category') await page.locator('.product-card-container').first().waitFor({state:'visible',timeout:15_000});
          if(item.name==='product') {
            await page.locator('.pd-product-detail').first().waitFor({state:'visible',timeout:15_000});
            // Assert the actual storefront route emits truthful product JSON-LD.
            const schema = await page.locator('script[type="application/ld+json"]').evaluateAll(nodes =>
              nodes.map(node => JSON.parse(node.textContent)).find(ld => ld['@type'] === 'Product')
            );
            assert.ok(schema, 'Product JSON-LD missing on fixture page');
            assert.equal(schema.offers.price, 500);
            assert.equal(schema.offers.priceCurrency, 'PKR');
            assert.equal(schema.offers.availability, 'https://schema.org/InStock');
            assert.equal(Object.hasOwn(schema.offers, 'shippingDetails'), false, 'Do not advertise one nationwide fee for city-dependent checkout');
            assert.ok(schema.offers.hasMerchantReturnPolicy, 'Return policy must remain intact');
            notes.push('Product JSON-LD checked: price, currency, availability, return policy; no misleading nationwide shipping fee');
          }
        } catch(error){issues.push(String(error.message||error))}
        // Screenshots contain only fixture inventory and empty local carts.
        try{await page.screenshot({path:resolve(output,`${width}-${item.name}.png`),animations:'disabled',fullPage:false,timeout:20_000})}
        catch(error){issues.push('screenshot: '+error.message)}
        // Capture the specific below-fold regions customers reported.
        for (const [label,selector] of (item.name==='home' ? [['featured','.pd-category-block-header']] : item.name==='product' ? [['purchase','.pd-product-detail'],['reviews','#customer-reviews'],['related','.pd-related-grid']] : [])) {
          try {
            const target=page.locator(selector).first();
            if(label==='related' && await target.count()===0){notes.push('related rail not present for fixture');continue;}
            await target.waitFor({state:'visible',timeout:8_000});
            await target.scrollIntoViewIfNeeded();
            await page.screenshot({path:resolve(output,`${width}-${item.name}-${label}.png`),animations:'disabled',timeout:15_000});
          } catch(error){issues.push(label+' evidence: '+error.message)}
        }
        if(item.name==='category'&&width===360){
          try {
            await page.getByRole('button',{name:'List View',exact:true}).click();
            const listCard=page.locator('.product-card-list-item').first();
            await listCard.waitFor({state:'visible',timeout:15_000});
            assert.ok(await listCard.locator('a[href^="/product/"]').count(), 'List card still links to product page');
            assert.equal(await page.locator('[itemscope][itemtype="https://schema.org/Product"]').count(),0,'List cards cannot emit incomplete Product microdata');
            assert.match(await listCard.innerText(),/Rs\./);
            await page.getByRole('button',{name:'Grid View',exact:true}).click();
            await page.locator('.shop-grid .product-card-container').first().waitFor({state:'visible',timeout:15_000});
            notes.push('360px list-card switch verified: link, price, no incomplete Product microdata');
          } catch(error){issues.push('List card SEO verification: '+error.message)}
        }
        if(item.name==='home'){
          try{
            const link=page.locator('a.pd-category-view-all[href*="qa-accessories"]').first();
            await link.waitFor({state:'visible',timeout:12000});
            const start=performance.now();
            await link.click();
            await page.waitForURL(url=>url.pathname==='/shop'&&url.searchParams.get('category')==='qa-accessories',{timeout:25000});
            await page.locator('.product-card-container').first().waitFor({state:'visible',timeout:25000});
            notes.push('View All fixture navigation: '+Math.round(performance.now()-start)+'ms (not real-user speed)');
          }catch(error){issues.push('View All navigation: '+error.message)}
        }
        findings.push({width,screen:item.name,issues,notes});
      }
    } finally {await context.close()}
  }
} finally {
  await browser.close();
  await writeFile(resolve(output,'report.json'),JSON.stringify(findings,null,2));
}
const failed=findings.filter(r=>r.issues.length);
console.log(JSON.stringify({checks:findings.length,failed},null,2));
assert.equal(failed.length,0,'Review UI QA screenshot/report artifacts before release.');
