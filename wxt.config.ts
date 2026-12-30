import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  imports: false,
  zip: { artifactTemplate: '{{name}}.zip' },
  manifest: {
    name: 'Projectionist',
    description: 'Speed, volume, audio tracks and viewing tools for any web video.',
    minimum_chrome_version: '123',
    permissions: ['storage', 'tabCapture', 'offscreen'],
    host_permissions: ['<all_urls>'],
  },
});
