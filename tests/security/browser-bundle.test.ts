import { test,expect } from 'vitest';
import { globSync,readFileSync } from 'node:fs';
test('the built browser code contains no server credential names or configured secret values',()=>{
 const files=globSync('.next/static/**/*.js');expect(files.length,'Run npm run build before test:security').toBeGreaterThan(0);
 for(const file of files){const code=readFileSync(file,'utf8');expect(code).not.toMatch(/SUPABASE_SECRET_KEY|SUPABASE_PUBLISHABLE_KEY|VAPID_PRIVATE_KEY|META_APP_SECRET|WHATSAPP_TOKEN/);for(const name of ['SUPABASE_SECRET_KEY','VAPID_PRIVATE_KEY','META_APP_SECRET','WHATSAPP_TOKEN']){const value=process.env[name];if(value&&value.length>8)expect(code).not.toContain(value);}}
});
