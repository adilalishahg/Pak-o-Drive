import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { MongoMemoryServer } = require('mongodb-memory-server');
const { chromium } = require('@playwright/test');

const APP_DIR = 'C:\\Users\\Adil\\AppData\\Local\\Temp\\pakodrive-audit-gi';
const appRequire = createRequire(path.join(APP_DIR, 'package.json'));
const mongoose = appRequire('mongoose');
const SHOTS_DIR = 'C:\\Users\\Adil\\AppData\\Local\\Temp\\pakodrive-qa-shots';
fs.mkdirSync(SHOTS_DIR, { recursive: true });

const PORT = 3521;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_PASS = 'SyntheticTestPass!2026';
const ADMIN_SECRET = 'synthetic-session-secret-1234567890abcdef';

const pct = (arr, p) => {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * p))];
};

async function waitReady(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Server did not become ready at ${url}`);
}

const mongod = await MongoMemoryServer.create();
const mongoUri = mongod.getUri('pakodrive_qa');
console.log('MONGO_MEMORY_STARTED');

let serverProc;
try {
  // 1. Seed 20 categories, 500 products, 50 blog posts directly via mongoose driver
  await mongoose.connect(mongoUri);
  const db = mongoose.connection.db;

  const categories = Array.from({ length: 20 }, (_, i) => ({
    name: `Category ${i + 1}`,
    slug: `category-${i + 1}`,
    description: `Synthetic automotive category ${i + 1}`,
    icon: 'fas fa-car',
    image: '',
    createdAt: new Date(),
  }));
  await db.collection('categories').insertMany(categories);

  const products = Array.from({ length: 500 }, (_, i) => ({
    name: `QA Product ${i + 1}`,
    slug: `qa-product-${i + 1}`,
    description: `Synthetic car accessory description for product ${i + 1}`,
    price: 500 + (i % 40) * 100,
    originalPrice: 700 + (i % 40) * 120,
    category: `Category ${(i % 20) + 1}`,
    subcategory: '',
    image: '/img/product-1.png',
    images: ['/img/product-1.png'],
    stock: 25,
    rating: 4.8,
    reviewsCount: 12,
    isFeatured: i < 12,
    isTopSelling: i >= 12 && i < 24,
    isNewArrival: i >= 24 && i < 36,
    createdAt: new Date(Date.now() - i * 60000),
  }));
  await db.collection('products').insertMany(products);

  const blogs = Array.from({ length: 50 }, (_, i) => ({
    title: `QA Auto Guide ${i + 1}`,
    slug: `qa-auto-guide-${i + 1}`,
    excerpt: `Synthetic guide excerpt ${i + 1}`,
    content: `# Guide ${i + 1}\n\nPractical automotive tips for Pakistan.`,
    hub: i % 2 === 0 ? 'auto' : 'general',
    published: true,
    status: 'published',
    createdAt: new Date(Date.now() - i * 3600000),
  }));
  await db.collection('blogs').insertMany(blogs);

  await db.collection('siteinfos').insertOne({
    siteName: 'PAK-O-DRIVE QA',
    siteTagline: 'Synthetic QA Environment',
    phone: '03000000000',
    city: 'Rawalpindi',
    country: 'Pakistan',
  });
  await db.collection('sitesettings').insertOne({
    layoutTheme: 'modern-green',
    primaryColor: '#0f766e',
  });

  console.log(
    `SEEDED categories=${await db.collection('categories').countDocuments()} products=${await db.collection('products').countDocuments()} blogs=${await db.collection('blogs').countDocuments()}`,
  );

  // 2. Start optimized Next.js server against disposable MongoMemoryServer
  serverProc = spawn(
    process.execPath,
    ['node_modules\\next\\dist\\bin\\next', 'start', '-H', '127.0.0.1', '-p', String(PORT)],
    {
      cwd: APP_DIR,
      env: {
        ...process.env,
        MONGODB_URI: mongoUri,
        NODE_ENV: 'production',
        DISABLE_CRON_JOBS: 'true',
        CRON_SECRET: 'qa-cron-secret-123456',
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: ADMIN_PASS,
        ADMIN_SESSION_SECRET: ADMIN_SECRET,
      },
      stdio: 'ignore',
    },
  );
  await waitReady(`${BASE}/`);
  console.log('NEXT_SERVER_READY');

  // 3. Cold + Warm Benchmarks
  for (const route of ['/', '/shop', '/cart', '/about']) {
    const tCold = performance.now();
    const rCold = await fetch(BASE + route);
    const bCold = Buffer.from(await rCold.arrayBuffer());
    const coldMs = (performance.now() - tCold).toFixed(1);

    const warm = [];
    for (let i = 0; i < 15; i++) {
      const t0 = performance.now();
      const r = await fetch(BASE + route);
      await r.arrayBuffer();
      warm.push(performance.now() - t0);
    }
    const avg = (warm.reduce((a, b) => a + b, 0) / warm.length).toFixed(1);
    const p95 = pct(warm, 0.95).toFixed(1);
    const gz = zlib.gzipSync(bCold).length;
    console.log(
      `BENCH ${route} status=${rCold.status} cold=${coldMs}ms avg=${avg}ms p95=${p95}ms raw=${bCold.length} gzip=${gz} cc="${rCold.headers.get('cache-control') || ''}"`,
    );
  }

  // 4. Verify analytics batching (10 events = 1 HTTP req + 1 MongoDB insertMany write)
  const batchPayload = {
    batch: Array.from({ length: 10 }, (_, i) => ({
      type: 'interaction',
      interactionType: 'view_product',
      path: `/product/qa-product-${i + 1}`,
      session_id: 'qa-batch-sess',
      device: 'Desktop',
    })),
  };
  const bRes = await fetch(`${BASE}/api/analytics`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(batchPayload),
  });
  const bJson = await bRes.json();
  const insertedCount = await db.collection('analytics').countDocuments({ session_id: 'qa-batch-sess' });
  console.log(`ANALYTICS_BATCH status=${bRes.status} recorded=${bJson.recorded} mongoDocs=${insertedCount}`);

  // 5. Playwright regression & responsive suite on Microsoft Edge
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  let pwPass = 0;
  let pwFail = 0;
  const runPw = async (name, fn) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      await fn(page);
      pwPass += 1;
      console.log(`PW_PASS: ${name}`);
    } catch (e) {
      pwFail += 1;
      console.log(`PW_FAIL: ${name} -> ${e.message}`);
    } finally {
      await ctx.close();
    }
  };

  await runPw('Homepage desktop 1280px loads & screenshot', async (page) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const res = await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    if (res.status() !== 200) throw new Error(`HTTP ${res.status()}`);
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(SHOTS_DIR, 'home-1280.png'), fullPage: false });
  });

  await runPw('Shop & Cart & Checkout routes render HTTP 200', async (page) => {
    for (const p of ['/shop', '/cart', '/checkout']) {
      const res = await page.goto(`${BASE}${p}`, { waitUntil: 'domcontentloaded' });
      if (res.status() !== 200) throw new Error(`${p} HTTP ${res.status()}`);
    }
    await page.goto(`${BASE}/shop`, { waitUntil: 'domcontentloaded' });
    await page.screenshot({ path: path.join(SHOTS_DIR, 'shop-1280.png'), fullPage: false });
  });

  for (const w of [320, 360, 390]) {
    await runPw(`Homepage mobile overflow check ${w}px`, async (page) => {
      await page.setViewportSize({ width: w, height: 740 });
      await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(400);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      if (w === 390) {
        await page.screenshot({ path: path.join(SHOTS_DIR, 'home-390.png'), fullPage: false });
      }
      if (overflow > 4) throw new Error(`Horizontal overflow: ${overflow}px`);
    });
  }

  await runPw('Admin login -> server HttpOnly session -> logout', async (page) => {
    await page.goto(`${BASE}/admin/login`, { waitUntil: 'domcontentloaded' });
    await page.fill('input[type="text"]', 'admin');
    await page.fill('input[type="password"]', ADMIN_PASS);
    await page.click('button[type="submit"]');
    await page.waitForURL(`${BASE}/admin`, { timeout: 10000 });
    const me = await page.evaluate(async () => (await fetch('/api/admin/auth')).json());
    if (!me.authenticated) throw new Error('Expected server session authenticated=true');
    await page.screenshot({ path: path.join(SHOTS_DIR, 'admin-1280.png'), fullPage: false });
    await page.evaluate(async () => fetch('/api/admin/auth', { method: 'DELETE' }));
    const after = await page.evaluate(async () => (await fetch('/api/admin/auth')).json());
    if (after.authenticated) throw new Error('Expected authenticated=false after logout');
  });

  await browser.close();
  console.log(`PW_SUMMARY pass=${pwPass} fail=${pwFail}`);
} finally {
  if (serverProc && !serverProc.HasExited) serverProc.kill('SIGTERM');
  await mongoose.disconnect().catch(() => {});
  await mongod.stop();
}
