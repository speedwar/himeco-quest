import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const rootDir = resolve(import.meta.dirname, '..');
const envFiles = ['.env.local', '.env'];
const outputPath = resolve(rootDir, 'public', 'supabase-config.json');

function parseEnvFile(path) {
  if (!existsSync(path)) return {};

  return readFileSync(path, 'utf8')
    .split(/\r?\n/)
    .reduce((env, line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return env;

      const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
      if (!match) return env;

      const [, key, rawValue] = match;
      env[key] = rawValue.replace(/^['"]|['"]$/g, '');
      return env;
    }, {});
}

const fileEnv = envFiles.reduce(
  (env, file) => ({ ...env, ...parseEnvFile(resolve(rootDir, file)) }),
  {},
);

const url = process.env.VITE_SUPABASE_URL || fileEnv.VITE_SUPABASE_URL;
const anonKey = process.env.VITE_SUPABASE_ANON_KEY || fileEnv.VITE_SUPABASE_ANON_KEY;
const siteUrl = process.env.VITE_SITE_URL || fileEnv.VITE_SITE_URL || 'https://himecoquest.himecotv.com/';

if (!url || !anonKey || url.includes('YOUR_PROJECT_ID') || anonKey.includes('YOUR_SUPABASE_ANON_KEY')) {
  console.warn('[Supabase] Skipped public/supabase-config.json because VITE_SUPABASE_* is missing.');
  process.exit(0);
}

mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(
  outputPath,
  `${JSON.stringify({ url, anonKey, siteUrl }, null, 2)}\n`,
  'utf8',
);

console.log('[Supabase] Wrote public/supabase-config.json for runtime config.');
