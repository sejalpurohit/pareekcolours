import { createClient } from '@supabase/supabase-js';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import type { Database } from '../src/backend/db/database.types';

export function scriptClient(production = process.argv.includes('--production')) {
  const file = resolve(production ? '.env.production.local' : '.env.local');
  if (existsSync(file)) process.loadEnvFile(file);
  const url = process.env.SUPABASE_URL; const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_SECRET_KEY in the selected environment file.');
  console.log(`Database: ${new URL(url).hostname} (${production ? 'production' : 'local'} environment)`);
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
export async function prompt(label: string) {
  const rl = createInterface({ input: stdin, output: stdout });
  try { return (await rl.question(label)).trim(); } finally { rl.close(); }
}
export async function passwordPrompt(label = 'Password (at least 8 characters): '): Promise<string> {
  if (!stdin.isTTY) throw new Error('Passwords must be entered in an interactive terminal.');
  stdout.write(label); stdin.setRawMode(true); stdin.resume(); stdin.setEncoding('utf8');
  return new Promise((resolvePassword, reject) => {
    let value = '';
    function finish() { stdin.off('data', handle); stdin.setRawMode(false); stdin.pause(); stdout.write('\n'); }
    function handle(data: string) {
      for (const char of data) {
        if (char === '\u0003') { finish(); reject(new Error('Cancelled.')); return; }
        if (char === '\r' || char === '\n') { finish(); resolvePassword(value); return; }
        if (char === '\u007f' || char === '\b') value = value.slice(0, -1);
        else if (char >= ' ') value += char;
      }
    }
    stdin.on('data', handle);
  });
}
export async function addAdmin(db: ReturnType<typeof scriptClient>, input: { name: string; email: string; password: string }) {
  const { name, password } = input; const email = input.email.toLowerCase();
  if (!name || name.length > 100 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || password.length < 8) throw new Error('Enter a valid name, email and password of at least 8 characters.');
  const { data: existing, error: lookupError } = await db.from('users').select('id').eq('email', email).maybeSingle();
  if (lookupError) throw lookupError;
  if (existing) throw new Error('This email address already exists.');
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error(error?.message || 'Could not create account.');
  const { error: rowError } = await db.from('users').insert({ id: data.user.id, email, full_name: name, role: 'admin' });
  if (rowError) { await db.auth.admin.deleteUser(data.user.id); throw rowError; }
}
async function main() {
  const command = process.argv.find(a => ['add', 'reset-password', 'delete'].includes(a));
  if (!command) throw new Error('Usage: npm run admin -- add|reset-password|delete [--production]');
  const db = scriptClient();
  if (command === 'add') {
    await addAdmin(db, { name: await prompt('Full name: '), email: await prompt('Email: '), password: await passwordPrompt() });
    console.log('Admin account created.'); return;
  }
  const email = (await prompt('Admin email: ')).toLowerCase();
  const { data: user, error } = await db.from('users').select('*').eq('email', email).eq('role', 'admin').is('deleted_at', null).maybeSingle();
  if (error) throw error; if (!user) throw new Error('Active admin not found.');
  if (command === 'reset-password') {
    const password = await passwordPrompt('New password (at least 8 characters): ');
    if (password.length < 8) throw new Error('Password must be at least 8 characters.');
    const { error: updateError } = await db.auth.admin.updateUserById(user.id, { password });
    if (updateError) throw updateError; console.log('Admin password reset.'); return;
  }
  const { count, error: countError } = await db.from('users').select('id', { count: 'exact', head: true }).eq('role', 'admin').is('deleted_at', null);
  if (countError) throw countError;
  if ((count ?? 0) <= 1) throw new Error('Cannot delete the last active admin.');
  if (await prompt(`Type DELETE to delete ${user.full_name}: `) !== 'DELETE') throw new Error('Cancelled.');
  const { error: deleteError } = await db.rpc('soft_delete_admin', { p_user_id: user.id });
  if (deleteError) throw deleteError;
  const { error: banError } = await db.auth.admin.updateUserById(user.id, { ban_duration: '876000h' });
  if (banError) throw new Error('The admin is deleted, but the additional Auth ban failed. Retry the ban in Supabase.');
  console.log('Admin account deleted. Historical orders are preserved.');
}
if (process.argv[1] && resolve(process.argv[1]) === resolve('scripts/admin.ts')) main().catch(error => { console.error(error instanceof Error ? error.message : 'Admin operation failed.'); process.exitCode = 1; });
