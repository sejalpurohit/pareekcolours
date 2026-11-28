import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { parse } from 'dotenv';
import { generateVAPIDKeys } from 'web-push';

// Only creates a new local environment file; existing secrets are never replaced.
if (existsSync('.env.local')) {
  console.error('.env.local already exists. Keep it, or move it aside deliberately before generating a new local environment.');
  process.exit(1);
}

let rawStatus;
try {
  rawStatus = execFileSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['--no-install', 'supabase', 'status', '-o', 'env'], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32',
  });
} catch {
  console.error('Could not read the local database status. Start Docker, then run npm run db:start.');
  process.exit(1);
}
const status = parse(rawStatus);
const databaseUrl = status.API_URL || status.SUPABASE_URL;
const publishableKey = status.PUBLISHABLE_KEY || status.ANON_KEY;
const secretKey = status.SECRET_KEY || status.SERVICE_ROLE_KEY;
if (!databaseUrl || !publishableKey || !secretKey || !['127.0.0.1', 'localhost', '[::1]'].includes(new URL(databaseUrl).hostname)) {
  console.error('The database status must contain local API credentials. No file was written.');
  process.exit(1);
}
const vapid = generateVAPIDKeys();
const defaults = parse(readFileSync(new URL('../.env.example', import.meta.url)));
const values = {
  ...defaults,
  SUPABASE_URL: databaseUrl,
  SUPABASE_PUBLISHABLE_KEY: publishableKey,
  SUPABASE_SECRET_KEY: secretKey,
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: vapid.publicKey,
  VAPID_PRIVATE_KEY: vapid.privateKey,
  WHATSAPP_DRY_RUN: 'true',
  WHATSAPP_TOKEN: '',
  WHATSAPP_PHONE_NUMBER_ID: '',
  META_APP_SECRET: randomBytes(32).toString('hex'),
  WHATSAPP_VERIFY_TOKEN: randomBytes(24).toString('hex'),
};
const content = '# Local test environment only. Never commit this file.\n' + Object.entries(values).map(([key, value]) => `${key}=${JSON.stringify(value)}`).join('\n') + '\n';
writeFileSync('.env.local', content, { mode: 0o600, flag: 'wx' });
console.info('Created .env.local using the local database and a new local push key pair. Credentials were not displayed.');
