import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire('C:\\Users\\Adil\\AppData\\Local\\Temp\\pakodrive-qa-deps\\package.json');
const { MongoMemoryServer } = require('mongodb-memory-server');

const APP_DIR = 'C:\\Users\\Adil\\Desktop\\PakODrive-Optimized';
const appRequire = createRequire(path.join(APP_DIR, 'package.json'));
const mongoose = appRequire('mongoose');

const PORT = 3555;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_PASS = 'SyntheticTestPass!2026';
const ADMIN_SECRET = 'synthetic-session-secret-1234567890abcdef';

function makeExpiredCookie() {
  const payload = Buffer.from(JSON.stringify({ sub: 'admin', exp: Date.now() - 60000 })).toString('base64url');
  const sig = createHmac('sha256', ADMIN_SECRET).update(payload).digest('base64url');
  return `pakodrive_admin_session=${payload}.${sig}`;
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
const mongoUri = mongod.getUri('pakodrive_auth_stock_qa');
let proc;

try {
  await mongoose.connect(mongoUri);
  const db = mongoose.connection.db;
  const prod = await db.collection('products').insertOne({
    name: 'QA Stock Test Bulb',
    slug: 'qa-stock-test-bulb',
    description: 'Synthetic bulb for stock/auth matrix',
    price: 1000,
    originalPrice: 1200,
    category: 'LED Lights',
    image: '/img/product-1.png',
    images: ['/img/product-1.png'],
    stock: 3,
    createdAt: new Date(),
  });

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

  // 1. Auth matrix: missing, expired, and valid session cookie across protected admin API methods
  const loginRes = await fetch(`${BASE}/api/admin/auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: ADMIN_PASS }),
  });
  const validCookie = loginRes.headers.get('set-cookie')?.split(';')[0] || '';
  const expiredCookie = makeExpiredCookie();

  const endpoints = [
    ['GET', '/api/admin/ai-copilot', [200]],
    ['POST', '/api/admin/ai-copilot', [400, 200]],
    ['GET', '/api/admin/blogs', [200]],
    ['POST', '/api/admin/blogs', [400, 200, 201]],
    ['POST', '/api/admin/blogs/generate', [400]],
    ['GET', '/api/admin/campaign-offers', [200]],
    ['POST', '/api/admin/campaign-offers', [400, 200, 201]],
    ['GET', '/api/admin/products/ads-analytics', [200]],
    ['POST', '/api/admin/products/ai-seo', [400]],
    ['GET', '/api/admin/social/linkedin-post', [200]],
    ['GET', '/api/admin/social/twitter-post', [200]],
    ['GET', '/api/admin/trending-intelligence', [200]],
    ['POST', '/api/upload', [400]],
  ];

  let pass = 0;
  let fail = 0;
  for (const [method, ep, allowedStatuses] of endpoints) {
    const opts = (cookie) => ({
      method,
      headers: {
        ...(cookie ? { cookie } : {}),
        ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(method === 'POST' ? { body: '{}' } : {}),
    });
    const rMiss = await fetch(BASE + ep, opts(''));
    const rExp = await fetch(BASE + ep, opts(expiredCookie));
    const rVal = await fetch(BASE + ep, opts(validCookie));
    const valBody = await rVal.json().catch(() => null);
    const ok =
      rMiss.status === 401 &&
      rExp.status === 401 &&
      rVal.status !== 500 &&
      allowedStatuses.includes(rVal.status) &&
      valBody !== null &&
      typeof valBody === 'object';
    if (ok) pass++;
    else {
      fail++;
      console.log(`MATRIX_FAIL ${method} ${ep} miss=${rMiss.status} exp=${rExp.status} val=${rVal.status} expected=${allowedStatuses.join('/')}`);
    }
  }
  console.log(`SESSION_MATRIX pass=${pass} fail=${fail}`);
  if (fail > 0) process.exitCode = 1;

  // 2. Order stock deduction, duplicate prevention, and insufficient-stock 400
  const baseOrder = (phone, qty) => ({
    customerDetails: { name: 'Stock QA', phone, address: 'St 1', city: 'Rawalpindi' },
    items: [{ product: prod.insertedId.toString(), productId: prod.insertedId.toString(), name: 'QA Stock Test Bulb', price: 1000, quantity: qty }],
    paymentMethod: 'COD',
  });

  const post = (path, body) => fetch(BASE + '/api/' + path, {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)
  });
  for (const qty of [-1,0,1.5,'2']) {
    assert.equal((await post('orders',baseOrder('03001112222',qty))).status,400);
  }
  const partial = baseOrder('03001112222',1);
  partial.items.push({...partial.items[0],productId:'not-present'});
  assert.equal((await post('orders',partial)).status,404);
  assert.equal((await db.collection('products').findOne({_id:prod.insertedId})).stock,3);
  // Order qty 2 from stock 3 -> 200, stock becomes 1
  const o1 = await fetch(`${BASE}/api/orders`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(baseOrder('03001112222', 2)) });
  const o1Json = await o1.json();
  // Duplicate same phone within 20s -> returns same orderId, stock stays 1
  const oDup = await fetch(`${BASE}/api/orders`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(baseOrder('03001112222', 2)) });
  const oDupJson = await oDup.json();
  // Insufficient stock: different phone tries qty 5 when stock=1 -> HTTP 400
  const oLow = await fetch(`${BASE}/api/orders`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(baseOrder('03009998888', 5)) });
  assert.equal(oDupJson.data?.customerDetails,undefined);
  const code=o1Json.orderId.slice(-8);
  const phone='03001112222';
  assert.equal((await post('orders/track',{phone})).status,400);
  assert.equal((await post('orders/track',{phone:'03000000000',code})).status,404);
  const lookup=await post('orders/track',{phone,code});
  assert.equal(lookup.status,200);
  const info=await lookup.json();
  assert.equal(info.data.length,1);
  assert.equal(info.data[0].customerDetails,undefined);
  assert.equal((await fetch(BASE+'/api/chat/sync?sessionId=legacy')).status,400);
  const chat = await post('chat',{sessionId:'web_'+'a'.repeat(32),message:phone});
  const chatBody = await chat.json();
  assert.equal(chat.status,200);
  assert.equal(chatBody.orderData,undefined);
  assert.ok(chatBody.reply.includes('/track-order'));
  console.log('PRIVACY and stock rollback PASS');
  const stockNow = (await db.collection('products').findOne({ _id: prod.insertedId })).stock;
  const orderCount = await db.collection('orders').countDocuments({});
  console.log(`STOCK_MATRIX o1=${o1.status} dupSame=${oDupJson.orderId === o1Json.orderId} insufficient=${oLow.status} stockAfter=${stockNow} orders=${orderCount}`);
  if (o1.status !== 200 || oDupJson.orderId !== o1Json.orderId || oLow.status !== 400 || stockNow !== 1 || orderCount !== 1) {
    process.exitCode = 1;
  }
} finally {
  if (proc && !proc.HasExited) proc.kill('SIGTERM');
  await mongoose.disconnect().catch(() => {});
  await mongod.stop();
}
