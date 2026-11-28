import { readFile } from 'node:fs/promises';
import { scriptClient, prompt, passwordPrompt, addAdmin } from './admin';
import type { CatalogType } from '../src/shared/types';
function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') { if (quoted && text[i + 1] === '"') { field += '"'; i++; } else quoted = !quoted; }
    else if (c === ',' && !quoted) { row.push(field); field = ''; }
    else if ((c === '\n' || c === '\r') && !quoted) { if (c === '\r' && text[i + 1] === '\n') i++; row.push(field); if (row.some(v => v.trim())) rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (quoted) throw new Error('The catalogue CSV has an unclosed quote.');
  row.push(field); if (row.some(v => v.trim())) rows.push(row); return rows;
}
async function main() {
  const db = scriptClient(true);
  const rows = parseCsv((await readFile('data/catalog.csv', 'utf8')).replace(/^\uFEFF/, ''));
  const headers = rows.shift(); if (!headers || headers.join(',') !== 'type,name,sort_order') throw new Error('CSV header must be type,name,sort_order.');
  const items = rows.map((row, i) => {
    const [type, rawName, order] = row; const name = rawName?.trim().replace(/\s+/g, ' '); const sort_order = Number(order || 0);
    if (row.length !== 3 || !['product', 'shade', 'pack_size', 'quality'].includes(type) || !name || name.length > 100 || !Number.isInteger(sort_order)) throw new Error(`Invalid catalogue row ${i + 2}.`);
    return { type: type as CatalogType, name, sort_order };
  });
  console.log('This loads the real catalogue and creates up to two admin accounts. It does not load demo users or orders.');
  const { error: settingsError } = await db.from('settings').upsert({ id: true }, { onConflict: 'id', ignoreDuplicates: true });
  if (settingsError) throw settingsError;
  const { count, error: countError } = await db.from('users').select('id', { count: 'exact', head: true }).eq('role', 'admin').is('deleted_at', null);
  if (countError) throw countError;
  for (let n = count ?? 0; n < 2; n++) {
    console.log(`Admin ${n + 1} of 2`);
    await addAdmin(db, { name: await prompt('Full name: '), email: await prompt('Email: '), password: await passwordPrompt() });
  }
  for (const item of items) {
    const { error } = await db.from('catalog').insert(item);
    if (error && error.code !== '23505') throw error;
  }
  console.log(`Setup complete. Processed ${items.length} catalogue rows; existing names were preserved.`);
}
main().catch(error => { console.error(error instanceof Error ? error.message : 'Production setup failed.'); process.exitCode = 1; });
