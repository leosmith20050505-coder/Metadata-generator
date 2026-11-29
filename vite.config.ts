import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }

          // Prepare pre-built static bundles for GitHub Pages (/docs and /public/github-pages-bundle)
          try {
            if (fs.existsSync(distDir)) {
              const distIndex = path.resolve(distDir, 'index.html');
              const dist404 = path.resolve(distDir, '404.html');
              if (fs.existsSync(distIndex)) {
                fs.copyFileSync(distIndex, dist404);
              }
              fs.writeFileSync(path.resolve(distDir, '.nojekyll'), '');
              fs.writeFileSync(path.resolve(__dirname, '.nojekyll'), '');

              // Copy compiled JS & CSS to public/github-pages-bundle so raw root index.html works on GitHub Pages
              const assetsDir = path.resolve(distDir, 'assets');
              if (fs.existsSync(assetsDir)) {
                const assetFiles = fs.readdirSync(assetsDir);
                const jsFile = assetFiles.find((f) => f.endsWith('.js'));
                const cssFile = assetFiles.find((f) => f.endsWith('.css'));
                const bundleDir = path.resolve(__dirname, 'public/github-pages-bundle');
                fs.mkdirSync(bundleDir, {recursive: true});
                if (jsFile) {
                  fs.copyFileSync(
                    path.resolve(assetsDir, jsFile),
                    path.resolve(bundleDir, 'app.js')
                  );
                }
                if (cssFile) {
                  fs.copyFileSync(
                    path.resolve(assetsDir, cssFile),
                    path.resolve(bundleDir, 'app.css')
                  );
                }
              }

              // Mirror dist/ into docs/ for GitHub Pages (/docs folder or GitHub Actions deploy)
              const docsDir = path.resolve(__dirname, 'docs');
              fs.rmSync(docsDir, {recursive: true, force: true});
              fs.cpSync(distDir, docsDir, {recursive: true, force: true});
              // Remove duplicate bundle or user chat attachments from docs/ to keep GitHub repo lightweight
              fs.rmSync(path.resolve(docsDir, 'github-pages-bundle'), {recursive: true, force: true});
              fs.rmSync(path.resolve(docsDir, 'assets/aistudio'), {recursive: true, force: true});
            }
          } catch {
            // Ignore non-fatal post-build copy errors
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
