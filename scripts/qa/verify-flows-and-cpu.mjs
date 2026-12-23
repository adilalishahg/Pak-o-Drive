import { execSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire('C:\\Users\\Adil\\AppData\\Local\\Temp\\pakodrive-qa-deps\\package.json');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { chromium } = require('@playwright/test');

const APP_DIR = 'C:\\Users\\Adil\\AppData\\Local\\Temp\\pakodrive-audit-gi';
const appRequire = createRequire(path.join(APP_DIR, 'package.json'));
const mongoose = appRequire('mongoose');

const PORT = 3525;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_PASS = 'SyntheticTestPass!2026';
const ADMIN_SECRET = 'synthetic-session-secret-1234567890abcdef';

function getProcCpuSec(pid) {
  try {
    const out = execSync(
      `powershell -NoProfile -Command "(Get-Process -Id ${pid}).CPU"`,
      { encoding: 'utf8' },
    ).trim();
    return Number.parseFloat(out) || 0;
  } catch {
    return 0;
  }
}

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
const mongoUri = mongod.getUri('pakodrive_cpu_qa');
let proc;

try {
  await mongoose.connect(mongoUri);
  const db = mongoose.connection.db;
  await db.collection('categories').insertMany(
    Array.from({ length: 20 }, (_, i) => ({
      name: `Category ${i + 1}`,
      slug: `category-${i + 1}`,
      createdAt: new Date(),
    })),
  );
  await db.collection('products').insertMany(
    Array.from({ length: 500 }, (_, i) => ({
      name: i === 0 ? 'LED Headlight Turbo H4' : `QA Product ${i + 1}`,
      slug: `qa-product-${i + 1}`,
      description: `Synthetic description ${i + 1}`,
      price: 1200 + (i % 10) * 100,
      originalPrice: 1500 + (i % 10) * 100,
      category: `Category ${(i % 20) + 1}`,
      image: '/img/product-1.png',
      images: ['/img/product-1.png'],
      stock: 20,
      isFeatured: i < 12,
      isTopSelling: i >= 12 && i < 24,
      isNewArrival: i >= 24 && i < 36,
      createdAt: new Date(Date.now() - i * 60000),
    })),
  );
  await db.collection('blogs').insertMany(
    Array.from({ length: 50 }, (_, i) => ({
      title: `QA Guide ${i + 1}`,
      slug: `qa-guide-${i + 1}`,
      content: 'Synthetic content',
      hub: i % 2 === 0 ? 'auto' : 'general',
      published: true,
      status: 'published',
      createdAt: new Date(),
    })),
  );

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

  // 1. Measure real server CPU time for 60 identical page requests (20x /, 20x /shop, 20x /about)
  const cpuBefore = getProcCpuSec(proc.pid);
  const t0 = performance.now();
  for (let i = 0; i < 20; i++) {
    for (const r of ['/', '/shop', '/about']) {
      await (await fetch(BASE + r)).arrayBuffer();
    }
  }
  const wallMs = (performance.now() - t0).toFixed(1);
  const cpuDelta = (getProcCpuSec(proc.pid) - cpuBefore).toFixed(3);
  console.log(`CPU_BENCH requests=60 wall_ms=${wallMs} cpu_sec=${cpuDelta}`);

  // 2. Real API functional checks: search, category filter, order creation, stock decrement, duplicate guard, protected admin endpoint
  const searchRes = await (await fetch(`${BASE}/api/products?search=Turbo`)).json();
  console.log(`API_SEARCH status=${Array.isArray(searchRes) || searchRes?.products ? 'PASS' : 'FAIL'} found=${JSON.stringify(searchRes).includes('LED Headlight Turbo H4')}`);

  const catRes = await fetch(`${BASE}/api/categories`);
  console.log(`API_CATEGORIES http=${catRes.status}`);

  const targetProduct = await db.collection('products').findOne({ name: 'LED Headlight Turbo H4' });
  const orderPayload = {
    customerDetails: {
      name: 'QA Buyer',
      phone: '03001234567',
      address: 'Synthetic Street 1',
      city: 'Rawalpindi',
    },
    items: [
      {
        product: targetProduct._id.toString(),
        productId: targetProduct._id.toString(),
        name: targetProduct.name,
        price: targetProduct.price,
        quantity: 2,
      },
    ],
    paymentMethod: 'COD',
  };
  const orderRes = await fetch(`${BASE}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(orderPayload),
  });
  const orderJson = await orderRes.json();
  const orderDup = await fetch(`${BASE}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(orderPayload),
  });
  const dupJson = await orderDup.json();
  const ordersStored = await db.collection('orders').countDocuments({ 'customerDetails.phone': '03001234567' });
  const updatedProduct = await db.collection('products').findOne({ _id: targetProduct._id });
  console.log(
    `API_ORDER_FLOW http=${orderRes.status} success=${orderJson.success} dupSameId=${dupJson.orderId === orderJson.orderId} ordersStored=${ordersStored} stockBefore=${targetProduct.stock} stockAfter=${updatedProduct.stock}`,
  );

  // Protected admin API: 401 without session, 200 with HttpOnly session cookie
  const unauth = await fetch(`${BASE}/api/admin/products/ads-analytics`);
  console.log(`ADMIN_API_UNAUTH http=${unauth.status}`);
  const loginRes = await fetch(`${BASE}/api/admin/auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: ADMIN_PASS }),
  });
  const setCookie = loginRes.headers.get('set-cookie')?.split(';')[0] || '';
  const authed = await fetch(`${BASE}/api/admin/products/ads-analytics`, {
    headers: { cookie: setCookie },
  });
  console.log(`ADMIN_API_AUTHED login=${loginRes.status} endpoint=${authed.status}`);

  // 3. Measure total transferred HTML + CSS + JS bytes on `/` via Playwright Edge
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const totals = { document: 0, stylesheet: 0, script: 0, total: 0, reqs: 0 };
  page.on('response', async (res) => {
    try {
      const rt = res.request().resourceType();
      if (['document', 'stylesheet', 'script'].includes(rt)) {
        const len = (await res.body().catch(() => Buffer.alloc(0))).length;
        totals[rt] += len;
        totals.total += len;
        totals.reqs += 1;
      }
    } catch {}
  });
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  console.log(
    `TRANSFER_HOME reqs=${totals.reqs} html=${totals.document} css=${totals.stylesheet} js=${totals.script} total=${totals.total}`,
  );
  await browser.close();
} finally {
  if (proc && !proc.HasExited) proc.kill('SIGTERM');
  await mongoose.disconnect().catch(() => {});
  await mongod.stop();
}
