import { resolve } from 'node:path';
import { defineConfig } from 'wxt';

const decoderWorker = (name: string) => ({
  absoluteSrc: resolve(`node_modules/@mediabunny/${name}/dist/bundles/mediabunny-${name}.worker.js`),
  relativeDest: `mediabunny-${name}.worker.js`,
});

export default defineConfig({
  srcDir: 'src',
  imports: false,
  zip: { artifactTemplate: '{{name}}.zip' },
  hooks: {
    'build:publicAssets': (_wxt, files) => {
      files.push(decoderWorker('ac3'), decoderWorker('dts'));
    },
  },
  manifest: {
    name: 'Projectionist',
    description: 'Speed, volume, audio tracks and viewing tools for any web video.',
    minimum_chrome_version: '123',
    permissions: ['storage', 'tabCapture', 'offscreen'],
    host_permissions: ['<all_urls>'],
    content_security_policy: { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'" },
  },
});
