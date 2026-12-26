import dotenv from 'dotenv';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import mongoose from 'mongoose';
import AdminUser from '../src/models/AdminUser';
import { hashPassword } from '../src/lib/passwordHash';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 && idx + 1 < process.argv.length ? process.argv[idx + 1] : undefined;
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not set in .env.local or .env');
  }

  const username = (getArg('--username') || process.env.ADMIN_USERNAME || 'admin')
    .trim()
    .toLowerCase();
  const name = (getArg('--name') || 'Administrator').trim();
  const role = getArg('--role') === 'superadmin' ? 'superadmin' : 'admin';

  const providedPassword = getArg('--password') || process.env.ADMIN_PASSWORD;
  const generated = !providedPassword;
  const password = providedPassword || randomBytes(12).toString('base64url');

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000, family: 4 });
  const dbName = mongoose.connection.db?.databaseName;

  const passwordHash = hashPassword(password);
  const existing = await AdminUser.findOne({ username });

  if (existing) {
    existing.passwordHash = passwordHash;
    existing.name = name;
    existing.role = role;
    existing.isActive = true;
    await existing.save();
    console.log(`Updated admin user in database "${dbName}":`);
  } else {
    await AdminUser.create({
      username,
      passwordHash,
      name,
      role,
      isActive: true,
    });
    console.log(`Created admin user in database "${dbName}":`);
  }

  console.log(`  username: ${username}`);
  console.log(`  role:     ${role}`);
  if (generated) {
    console.log(`  password: ${password}`);
  } else {
    console.log('  password: (set from --password / ADMIN_PASSWORD)');
  }

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error('Failed to seed admin user:', err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});

