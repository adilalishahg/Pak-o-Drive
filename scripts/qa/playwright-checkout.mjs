import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire('C:\\Users\\Adil\\AppData\\Local\\Temp\\pakodrive-qa-deps\\package.json');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { chromium } = require('@playwright/test');

const APP_DIR = 'C:\\Users\\Adil\\Desktop\\PakODrive-Optimized';
const appRequire = createRequire(path.join(APP_DIR, 'package.json'));
const mongoose = appRequire('mongoose');

const PORT = 3547;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_PASS = 'SyntheticTestPass!2026';
const ADMIN_SECRET = 'synthetic-session-secret-1234567890abcdef';

async function waitReady(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('Server timeout');
}

const mongod = await MongoMemoryServer.create();
const mongoUri = mongod.getUri('pakodrive_checkout_qa');
let proc;

try {
  await mongoose.connect(mongoUri);
  const db = mongoose.connection.db;
  await db.collection('categories').insertOne({
    name: 'LED Lights',
    slug: 'led-lights',
    createdAt: new Date(),
  });
  const inserted = await db.collection('products').insertOne({
    name: 'Turbo H4 LED Kit',
    slug: 'turbo-h4-led-kit',
    description: 'High beam automotive LED headlight kit.',
    price: 2500,
    originalPrice: 3200,
    category: 'LED Lights',
    image: '/img/product-1.png',
    images: ['/img/product-1.png'],
    stock: 15,
    isFeatured: true,
    isTopSelling: true,
    isNewArrival: true,
    createdAt: new Date(),
  });

  // Clear Next.js fetch-cache from prior disposable DB runs so fresh ObjectIds are fetched cleanly
  fs.rmSync(path.join(APP_DIR, '.next', 'cache', 'fetch-cache'), { recursive: true, force: true });
  proc = spawn(
    process.execPath,
    ['node_modules\\next\\dist\\bin\\next', 'start', '-H', '127.0.0.1', '-p', String(PORT)],
    {
      cwd: APP_DIR,
      env: {
        ...process.env,
        MONGODB_URI: mongoUri,
        NODE_ENV: 'production',
        DISABLE_CRON_JOBS: 'true',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: ADMIN_PASS,
        ADMIN_SESSION_SECRET: ADMIN_SECRET,
      },
      stdio: 'ignore',
    },
  );
  await waitReady(`${BASE}/`);

  // 1. Verify EVERY admin API returns 401 unauthenticated
  const protectedGets = [
    '/api/admin/ai-copilot',
    '/api/admin/blogs',
    '/api/admin/campaign-offers',
    '/api/admin/products/ads-analytics',
    '/api/admin/social/linkedin-post',
    '/api/admin/social/twitter-post',
    '/api/admin/trending-intelligence',
  ];
  const protectedPosts = [
    '/api/admin/blogs/generate',
    '/api/admin/products/ai-seo',
    '/api/upload',
  ];
  let authPass = 0;
  let authFail = 0;
  for (const p of protectedGets) {
    const r = await fetch(BASE + p);
    if (r.status === 401) authPass++;
    else { authFail++; console.log(`AUTH_FAIL GET ${p} -> ${r.status}`); }
  }
  for (const p of protectedPosts) {
    const r = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (r.status === 401) authPass++;
    else { authFail++; console.log(`AUTH_FAIL POST ${p} -> ${r.status}`); }
  }
  console.log(`ADMIN_AUTH_MATRIX pass=${authPass} fail=${authFail}`);

  // 2. Real Playwright browser cart -> checkout -> order persistence
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  console.log('SEEDED_ID', inserted.insertedId.toString());
  const checkProdApi = await (await fetch(`${BASE}/api/products`)).json();
  console.log('API_PRODUCTS_COUNT', Array.isArray(checkProdApi) ? checkProdApi.length : JSON.stringify(checkProdApi).slice(0, 120));
  await page.goto(`${BASE}/product/${inserted.insertedId.toString()}`, { waitUntil: 'networkidle' });
  const addBtn = page.getByRole('button', { name: /add to cart/i }).first();
  await addBtn.waitFor({ timeout: 10000 });
  await addBtn.click();
  await page.waitForTimeout(800);

  // Navigate to cart & verify item added before checkout
  await page.goto(`${BASE}/cart`, { waitUntil: 'networkidle' });
  const cartBody = await page.innerText('body');
  if (!/Turbo H4 LED Kit/i.test(cartBody)) {
    throw new Error('Added product did not persist in /cart');
  }

  await page.goto(`${BASE}/checkout`, { waitUntil: 'networkidle' });
  await page.getByPlaceholder(/Muhammad Ali/i).fill('Browser QA Buyer');
  await page.getByPlaceholder(/03001234567/i).fill('03005551234');
  await page.getByRole('combobox').first().click();
  const citySearch = page.getByPlaceholder(/Type city name/i).first();
  await citySearch.fill('Rawalpindi');
  await page.waitForTimeout(300);
  await page.locator('[role="listbox"] *, [role="option"], ul li, .dropdown-item').filter({ hasText: /^Rawalpindi$/i }).first().click();
  await page.getByPlaceholder(/House \/ Flat No/i).fill('House 42, Street 7, Saddar');
  let createStatus = 0;
  let createTotal = 0;
  page.on('response', async (res) => {
    if (res.url().includes('/api/orders') && res.request().method() === 'POST') {
      createStatus = res.status();
      const j = await res.json().catch(() => null);
      createTotal = j?.data?.totalAmount ?? 0;
      console.log('ORDER_POST', createStatus, 'total=', createTotal);
    }
  });
  await page.getByRole('button', { name: /place order|confirm order|complete order/i }).first().click();
  await page.waitForTimeout(3000);
  const allOrders = await db.collection('orders').find({}).toArray();
  const storedOrders = allOrders.filter((o) => o?.customerDetails?.phone === '03005551234').length;
  const updatedProd = await db.collection('products').findOne({ _id: inserted.insertedId });
  console.log(`PW_CHECKOUT http=${createStatus} ordersStored=${storedOrders} stockAfter=${updatedProd.stock} total=${createTotal}`);
  if (createStatus !== 200) throw new Error(`Expected POST /api/orders HTTP 200, got ${createStatus}`);
  if (storedOrders !== 1) throw new Error(`Expected 1 stored order, got ${storedOrders}`);
  if (updatedProd.stock !== 14) throw new Error(`Expected stock 15->14, got ${updatedProd.stock}`);
  if (createTotal !== 2500) throw new Error(`Expected totalAmount 2500, got ${createTotal}`);

  await browser.close();
} finally {
  if (proc && !proc.HasExited) proc.kill('SIGTERM');
  await mongoose.disconnect().catch(() => {});
  await mongod.stop();
}
