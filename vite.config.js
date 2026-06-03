import { defineConfig } from 'vite';

const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), accelerometer=(), gyroscope=(), magnetometer=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

export default defineConfig({
  root: '.',
  base: './', // Makes the build portable (works on GitHub Pages, itch, etc.)

  server: {
    port: 3000,
    open: true,
  },

  preview: {
    port: 4173,
    open: true,
    headers: securityHeaders,
  },

  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,                 // Don't ship source maps in production
    minify: 'esbuild',                // Fast built-in minifier (no extra deps)
    chunkSizeWarningLimit: 600,
    assetsInlineLimit: 4096,          // Small assets stay inline

    // esbuild minifier (fast + zero extra dependencies).
    // It automatically removes `debugger` statements.
    // Console logs are preserved (useful for player error reports).

    rollupOptions: {
      output: {
        // Helps with long-term caching
        entryFileNames: 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: (assetInfo) => {
          const info = assetInfo.name.split('.');
          const ext = info[info.length - 1];
          if (/\.(mp3|wav|ogg)$/.test(assetInfo.name)) {
            return `assets/audio/[name]-[hash].${ext}`;
          }
          return `assets/[name]-[hash].${ext}`;
        },
      },
    },
  },

  // Custom constants usable in code via import.meta.env
  define: {
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version || '1.0.0'),
  },
});
