/**
 * Private, authenticated MongoDB archive backup and disposable local restore drill.
 * No network upload, no stored credentials in this repository, no production restore.
 * See docs/readiness-recovery.md before running with customer data.
 */
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { chmod, copyFile, link, lstat, mkdir, mkdtemp, open, readFile, readdir, realpath, rm, stat } from 'node:fs/promises';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { setTimeout as wait } from 'node:timers/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const MAGIC = Buffer.from('PDARCH01', 'ascii');
const IV_SIZE = 12;
const TAG_SIZE = 16;
const MAX_TOOL_MS = 30 * 60_000;
const SAFE_DB = /^[A-Za-z0-9_-]{1,63}$/;

function validDatabase(raw) {
  if (!SAFE_DB.test(raw || '') || ['admin', 'local', 'config'].includes(raw.toLowerCase())) {
    throw new Error('A single non-system database name is required');
  }
  return raw;
}

function outsideRepo(resolved) {
  const rel = path.relative(ROOT, resolved);
  if (!rel || (!rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel))) {
    throw new Error('Private backup data and credentials must be outside this repository');
  }
  return resolved;
}

async function privatePath(raw, { directory = false } = {}) {
  if (!raw || !path.isAbsolute(raw)) throw new Error('An absolute private path is required');
  const info = await lstat(raw);
  if (info.isSymbolicLink() || !(directory ? info.isDirectory() : info.isFile()) ||
      (info.mode & 0o077) !== 0 || (process.getuid && info.uid !== process.getuid())) {
    throw new Error('Private files/directories must be owned by the runner and inaccessible to other users');
  }
  return outsideRepo(await realpath(raw));
}

async function keyFromFile(raw) {
  const key = await readFile(await privatePath(raw));
  if (key.length !== 32) throw new Error('Encryption key must contain exactly 32 random bytes');
  return key;
}

function makeHeader(database, iv) {
  const db = Buffer.from(validDatabase(database), 'ascii');
  return Buffer.concat([MAGIC, Buffer.from([db.length]), db, iv]);
}

/** The entire header is authenticated. Ciphertext is streamed; plaintext never hits a backup file. */
export async function* encryptArchive(source, key, database) {
  const iv = randomBytes(IV_SIZE);
  const header = makeHeader(database, iv);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(header);
  yield header;
  let bytes = 0;
  for await (const chunk of source) {
    bytes += chunk.length;
    yield cipher.update(chunk);
  }
  if (bytes === 0) throw new Error('Refusing empty archive');
  yield cipher.final();
  yield cipher.getAuthTag();
}

async function readExact(fh, length, offset) {
  const buffer = Buffer.alloc(length);
  const { bytesRead } = await fh.read(buffer, 0, length, offset);
  if (bytesRead !== length) throw new Error('Invalid/truncated backup archive');
  return buffer;
}

async function parseArchive(file) {
  const size = (await stat(file)).size;
  const fh = await open(file, 'r');
  try {
    const prefix = await readExact(fh, MAGIC.length + 1, 0);
    if (!prefix.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('Unknown backup format');
    const dbSize = prefix[MAGIC.length];
    if (dbSize < 1 || dbSize > 63) throw new Error('Invalid backup database field');
    const header = await readExact(fh, prefix.length + dbSize + IV_SIZE, 0);
    const database = validDatabase(header.subarray(prefix.length, prefix.length + dbSize).toString('ascii'));
    if (size <= header.length + TAG_SIZE) throw new Error('Invalid/truncated backup archive');
    return {
      database,
      header,
      iv: header.subarray(-IV_SIZE),
      dataStart: header.length,
      dataEnd: size - TAG_SIZE - 1,
      tag: await readExact(fh, TAG_SIZE, size - TAG_SIZE),
    };
  } finally {
    await fh.close();
  }
}

async function* decode(file, key, meta) {
  const decipher = createDecipheriv('aes-256-gcm', key, meta.iv);
  decipher.setAAD(meta.header);
  decipher.setAuthTag(meta.tag);
  for await (const chunk of createReadStream(file, { start: meta.dataStart, end: meta.dataEnd })) {
    yield decipher.update(chunk);
  }
  yield decipher.final();
}

/** Authentication check BEFORE any restore writes are attempted. The caller owns a private immutable copy. */
export async function verifyArchive(file, key) {
  const meta = await parseArchive(file);
  let bytes = 0;
  for await (const chunk of decode(file, key, meta)) bytes += chunk.length;
  return { database: meta.database, archiveBytes: bytes };
}

function toolEnvironment() {
  // Never pass unrelated app/provider credentials to a database tool.
  return Object.fromEntries(['PATH', 'HOME', 'LANG', 'LC_ALL', 'SYSTEMROOT'].filter(k => process.env[k]).map(k => [k, process.env[k]]));
}

function startTool(program, args, stdio) {
  const child = spawn(program, args, { stdio, env: toolEnvironment() });
  const done = new Promise((resolve, reject) => {
    child.once('error', () => reject(new Error(program + ' could not start; install MongoDB tools on the trusted runner')));
    child.once('close', (code) => code === 0 ? resolve() : reject(new Error(program + ' failed; check the runner privately')));
  });
  // Attach a handler immediately; the caller awaits done alongside its streaming pipe.
  done.catch(() => {});
  return { child, done };
}

async function boundedTool(tool, action) {
  const timer = setTimeout(() => tool.child.kill('SIGKILL'), MAX_TOOL_MS);
  try {
    await Promise.all([tool.done, action]);
  } catch (error) {
    tool.child.kill('SIGKILL');
    await tool.done.catch(() => {});
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function backup(config) {
  if (config.confirmation !== 'READ_ONLY_BACKUP_APPROVED') throw new Error('Explicit read-only backup approval is required');
  const database = validDatabase(config.database);
  const directory = await privatePath(config.directory, { directory: true });
  const yaml = await privatePath(config.mongoConfig);
  const key = await keyFromFile(config.keyFile);
  const date = new Date().toISOString().replace(/[:.]/g, '-');
  const destination = path.join(directory, `${database}_${date}_${randomBytes(4).toString('hex')}.pdarchive`);
  const temp = destination + '.partial';
  const reserve = await open(temp, 'wx', 0o600);
  await reserve.close();
  try {
    // Only dump one named DB. --config keeps the URI/password out of command arguments.
    const tool = startTool('mongodump', ['--config', yaml, '--db', database, '--archive', '--gzip'], ['ignore', 'pipe', 'ignore']);
    await boundedTool(tool, pipeline(Readable.from(encryptArchive(tool.child.stdout, key, database)), createWriteStream(temp, { flags: 'r+' })));
    const info = await verifyArchive(temp, key);
    const handle = await open(temp, 'r+');
    try { await handle.sync(); } finally { await handle.close(); }
    // Publish a complete authenticated archive without overwriting a prior backup.
    await link(temp, destination);
    const dirHandle = await open(directory, 'r');
    try { await dirHandle.sync(); } finally { await dirHandle.close(); }
    return { result: 'encrypted backup verified', file: destination, ...info, encryptedBytes: (await stat(destination)).size };
  } finally {
    key.fill(0);
    await rm(temp, { force: true });
  }
}

async function getLocalPort() {
  const s = createServer();
  return await new Promise((resolve, reject) => {
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(err => err ? reject(err) : resolve(p));
    });
  });
}

export async function restoreDrill(config) {
  if (config.confirmation !== 'DISPOSABLE_ENCRYPTED_LOCAL_RESTORE_APPROVED') {
    throw new Error('Restore drill requires an approved isolated machine and encrypted scratch volume');
  }
  const scratchRoot = await privatePath(config.scratchRoot, { directory: true });
  const input = await privatePath(config.file);
  const key = await keyFromFile(config.keyFile);
  const scratch = await mkdtemp(path.join(scratchRoot, 'readiness-'));
  await chmod(scratch, 0o700);
  let server, client;
  try {
    // Authenticate private immutable copy before opening any database.
    const archive = path.join(scratch, 'verify.pdarchive');
    await copyFile(input, archive);
    await chmod(archive, 0o600);
    const verified = await verifyArchive(archive, key);
    if (config.expectedDatabase && verified.database !== validDatabase(config.expectedDatabase)) {
      throw new Error('Selected archive database does not match the expected backup source');
    }
    const meta = await parseArchive(archive);

    const port = await getLocalPort();
    const dataDir = path.join(scratch, 'db');
    await mkdir(dataDir, { mode: 0o700 });
    server = startTool('mongod', ['--bind_ip', '127.0.0.1', '--port', String(port), '--dbpath', dataDir,
      '--nounixsocket'], ['ignore', 'ignore', 'ignore']);
    const mongoose = (await import('mongoose')).default;
    client = new mongoose.mongo.MongoClient(`mongodb://127.0.0.1:${port}/?directConnection=true`,
      { serverSelectionTimeoutMS: 1200 });
    let ready = false;
    for (let i = 0; i < 25; i++) {
      if (server.child.exitCode !== null || server.child.signalCode !== null || !server.child.pid) break;
      try {
        const status = await client.db('admin').command({ serverStatus: 1 });
        // Never restore into an existing service that won the port race.
        if (status.pid !== server.child.pid) throw new Error('Wrong local server process');
        ready = true;
        break;
      } catch (error) {
        if (error.message === 'Wrong local server process') throw error;
        await wait(300);
      }
    }
    if (!ready) throw new Error('Could not verify disposable local MongoDB process');

    const database = 'readiness_restore_' + randomBytes(8).toString('hex');
    const tool = startTool('mongorestore', ['--host', '127.0.0.1', '--port', String(port), '--archive', '--gzip',
      '--nsInclude', meta.database + '.*', '--nsFrom', meta.database + '.*', '--nsTo', database + '.*',
      '--stopOnError'], ['pipe', 'ignore', 'ignore']);
    // No --drop; destination is a fresh random namespace on our own process.
    await boundedTool(tool, pipeline(Readable.from(decode(archive, key, meta)), tool.child.stdin));
    const db = client.db(database);
    const collections = (await db.listCollections({}, { nameOnly: true }).toArray()).map(c => c.name);
    const counts = {};
    for (const name of ['products', 'orders', 'categories', 'adminusers']) {
      if (collections.includes(name)) counts[name] = await db.collection(name).countDocuments();
    }
    if (!counts.products) throw new Error('Restore validation failed: no products restored');
    return { result: 'isolated restore verified (counts only)', sourceDatabase: verified.database, collections: collections.length, counts };
  } finally {
    key.fill(0);
    await client?.close().catch(() => {});
    if (server) {
      server.child.kill('SIGTERM');
      const kill = setTimeout(() => server.child.kill('SIGKILL'), 15_000);
      await server.done.catch(() => {});
      clearTimeout(kill);
    }
    await rm(scratch, { recursive: true, force: true });
  }
}

export async function latestArchive(directory, rawDatabase) {
  const database = validDatabase(rawDatabase);
  const root = await privatePath(directory, { directory: true });
  const prefix = database + '_';
  // Filenames use a UTC ISO timestamp and random suffix; lexical order is chronological.
  const files = (await readdir(root)).filter(name => name.startsWith(prefix) &&
    /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z_[a-f0-9]{8}\.pdarchive$/.test(name.slice(prefix.length))).sort().reverse();
  if (!files.length) throw new Error('No completed archive for the specified database');
  return await privatePath(path.join(root, files[0]));
}

async function main() {
  const mode = process.argv[2];
  const env = process.env;
  if (mode === 'backup') {
    console.log(JSON.stringify(await backup({
      confirmation: env.READINESS_BACKUP_CONFIRM,
      database: env.READINESS_BACKUP_DB,
      directory: env.READINESS_BACKUP_DIR,
      mongoConfig: env.READINESS_MONGO_CONFIG,
      keyFile: env.READINESS_BACKUP_KEY,
    })));
  } else if (mode === 'restore-drill' || mode === 'restore-latest-drill') {
    const file = mode === 'restore-latest-drill'
      ? await latestArchive(env.READINESS_BACKUP_DIR, env.READINESS_BACKUP_DB)
      : env.READINESS_RESTORE_FILE;
    console.log(JSON.stringify(await restoreDrill({
      confirmation: env.READINESS_RESTORE_CONFIRM,
      file,
      expectedDatabase: mode === 'restore-latest-drill' ? env.READINESS_BACKUP_DB : undefined,
      scratchRoot: env.READINESS_ENCRYPTED_SCRATCH,
      keyFile: env.READINESS_BACKUP_KEY,
    })));
  } else throw new Error('Usage: node scripts/readiness-backup.mjs backup|restore-drill|restore-latest-drill');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    // Unexpected database/cipher errors can contain sensitive text. Expose only a generic failure.
    console.error('Readiness backup/restore failed. Verify private configuration, MongoDB tools, disk space, and role access.');
    process.exitCode = 1;
  });
}
