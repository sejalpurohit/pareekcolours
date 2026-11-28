import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'node:path';
const alias = { '@frontend': path.resolve('src/frontend'), '@backend': path.resolve('src/backend'), '@shared': path.resolve('src/shared'), 'server-only': path.resolve('tests/setup/empty.ts') };
export default defineConfig({resolve:{alias},plugins:[react()],test:{globals:true,projects:[
 {extends:true,test:{name:'unit',environment:'jsdom',include:['tests/unit/**/*.test.{ts,tsx}'],setupFiles:['./tests/setup/unit.ts']}},
 {extends:true,test:{name:'integration',environment:'node',include:['tests/backend/**/*.test.ts'],setupFiles:['./tests/setup/env.ts'],fileParallelism:false}},
 {extends:true,test:{name:'security',environment:'node',include:['tests/security/**/*.test.ts'],setupFiles:['./tests/setup/env.ts'],fileParallelism:false}}
]}});
