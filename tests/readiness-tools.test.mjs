import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtemp, readFile, writeFile, readdir, mkdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { encryptArchive, verifyArchive, backup, restoreDrill, latestArchive } from '../scripts/readiness-backup.mjs';
import { smokeCheck, runLoadStages } from '../scripts/readiness-http.mjs';

const privateDir = async () => mkdtemp(path.join(tmpdir(), 'pd-readiness-test-'));

test('backup stream is confidential, authenticated, and rejects tampering/truncation', async () => {
  const root = await privateDir();
  const file = path.join(root, 'synthetic.pdarchive');
  const key = randomBytes(32);
  const data = Buffer.from('synthetic fixture only\n'.repeat(200));
  try {
    await pipeline(Readable.from(encryptArchive(Readable.from([data]), key, 'readiness')), createWriteStream(file, { mode: 0o600 }));
    assert.deepEqual(await verifyArchive(file, key), { database: 'readiness', archiveBytes: data.length });
    const encrypted = await readFile(file);
    assert.equal(encrypted.includes(Buffer.from('synthetic fixture only')), false);
    await assert.rejects(verifyArchive(file, randomBytes(32)));
    for (const pos of [9, 35, encrypted.length - 1]) {
      const bad = Buffer.from(encrypted);
      bad[pos] ^= 1;
      await writeFile(file, bad);
      await assert.rejects(verifyArchive(file, key));
    }
    await writeFile(file, encrypted.subarray(0, encrypted.length - 20));
    await assert.rejects(verifyArchive(file, key));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('backup safely publishes only successful authenticated archives, never leaking config values', async () => {
  const root = await privateDir();
  const bin = path.join(root, 'bin');
  const destination = path.join(root, 'backups');
  const config = path.join(root, 'db.yml');
  const key = path.join(root, 'key');
  const dump = path.join(bin, 'mongodump');
  const savedPath = process.env.PATH;
  try {
    await mkdir(bin, { mode: 0o700 });
    await mkdir(destination, { mode: 0o700 });
    await writeFile(config, 'uri: synthetic-placeholder\n', { mode: 0o600 });
    await writeFile(key, randomBytes(32), { mode: 0o600 });
    // Fake tool strictly checks argument shape; makes no database connection.
    await writeFile(dump, '#!/bin/sh\n[ "$#" = 6 ] && [ "$1" = --config ] && [ "$3" = --db ] && [ "$4" = readiness ] && [ "$5" = --archive ] && [ "$6" = --gzip ] || exit 2\nprintf "synthetic archive bytes"\n', { mode: 0o700 });
    process.env.PATH = bin + path.delimiter + savedPath;
    const options = { confirmation: 'READ_ONLY_BACKUP_APPROVED', database: 'readiness',
      directory: destination, mongoConfig: config, keyFile: key };
    const result = await backup(options);
    assert.equal(result.archiveBytes, Buffer.byteLength('synthetic archive bytes'));
    assert.equal((await stat(result.file)).mode & 0o777, 0o600);
    assert.equal(await latestArchive(destination, 'readiness'), result.file);
    await assert.rejects(latestArchive(destination, 'unknown'));
    assert.deepEqual(await readdir(destination), [path.basename(result.file)]);
    await writeFile(dump, '#!/bin/sh\nprintf "partial output"\nexit 1\n', { mode: 0o700 });
    await assert.rejects(backup(options));
    assert.deepEqual(await readdir(destination), [path.basename(result.file)]);
    await assert.rejects(backup({ ...options, confirmation: '' }));
    await assert.rejects(backup({ ...options, database: 'admin' }));
    await assert.rejects(restoreDrill({ confirmation: '' }));
  } finally {
    process.env.PATH = savedPath;
    await rm(root, { recursive: true, force: true });
  }
});

async function withHttpFixture(fn) {
  let inFlight = 0, maxInFlight = 0, requests = 0, failAfter = Infinity;
  const server = createServer((req, res) => {
    inFlight++; maxInFlight = Math.max(maxInFlight, inFlight); requests++;
    setTimeout(() => {
      inFlight--;
      if (requests > failAfter) { res.writeHead(503); res.end('synthetic error'); return; }
      if (req.method !== 'GET') { res.writeHead(405); res.end(); return; }
      if (req.url.startsWith('/api/orders')) { res.writeHead(401); res.end(); return; }
      if (req.url.startsWith('/api/products')) {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ success: true, data: [{ slug: 'qa-fixture' }] }));
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<html><title>Pakodrive QA</title><main>' + req.url + '</main></html>');
    }, 20);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const baseUrl = 'http://127.0.0.1:' + server.address().port;
    return await fn({ baseUrl, stats: () => ({ maxInFlight, requests }), failOnNextStage: () => { failAfter = requests + 4; } });
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}

test('release gate checks HTML, catalog and unauthorized orders without side effects', async () => {
  await withHttpFixture(async ({ baseUrl, stats }) => {
    const result = await smokeCheck({ baseUrl, slug: 'qa-fixture' });
    assert.equal(result.ok, true);
    assert.deepEqual(result.checks.map(c => c.status), [200, 200, 200, 200, 200, 401]);
    assert.equal(stats().requests, 6);
  });
});

test('load runner refuses production, unsafe paths, and absent isolation confirmation', async () => {
  const common = { slug: 'qa-fixture', confirmation: 'ISOLATED_SYNTHETIC_ONLY' };
  for (const baseUrl of ['https://www.pakodrive.pk', 'https://preview.appwrite.network', 'http://localhost:3000',
    'http://192.168.0.1:3000', 'http://127.0.0.1:3000/path', 'http://127.0.0.1:3000/?query=1']) {
    await assert.rejects(runLoadStages({ ...common, baseUrl }));
  }
  await assert.rejects(runLoadStages({ ...common, baseUrl:'http://127.0.0.1:3000', slug:'real-product' }));
  await assert.rejects(runLoadStages({ ...common, baseUrl:'http://127.0.0.1:3000', confirmation:'' }));
});

test('10/50/100-user stages actually run concurrent synthetic requests and respect failure gates', async () => {
  await withHttpFixture(async ({ baseUrl, stats }) => {
    const result = await runLoadStages({ baseUrl, slug: 'qa-fixture', confirmation: 'ISOLATED_SYNTHETIC_ONLY' });
    assert.equal(result.ok, true);
    assert.deepEqual(result.stages.map(x => x.users), [10,50,100]);
    assert.deepEqual(result.stages.map(x => x.requests), [40,200,400]);
    assert.ok(stats().maxInFlight >= 10);
    assert.equal(stats().requests, 644);
    for (const stage of result.stages) assert.equal(stage.failures, 0);
    console.log('Mock-only stage metrics:', result.stages.map(({ users, requests, failures, p95Ms }) => ({ users, requests, failures, p95Ms })));
  });
  await withHttpFixture(async ({ baseUrl, failOnNextStage }) => {
    failOnNextStage();
    const result = await runLoadStages({ baseUrl, slug: 'qa-fixture', confirmation: 'ISOLATED_SYNTHETIC_ONLY' });
    assert.equal(result.ok, false);
    assert.equal(result.stages.length, 1);
    assert.equal(result.stages[0].users, 10);
    assert.ok(result.stages[0].failures > 0);
  });
});
