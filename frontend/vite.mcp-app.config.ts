import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** One HTML file with the bundle inside: MCP hosts load a view as a single document whose
 * CSP allows inline scripts and styles but no other files. */
function inlineBundle(): Plugin {
  return {
    name: 'radicle-mcp-app-inline',
    apply: 'build',
    enforce: 'post',
    // Last: Vite fills its own placeholders (such as the preload helper) in this hook too.
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const page = Object.values(bundle).find((file) => file.fileName.endsWith('.html'));
        if (!page || page.type !== 'asset') return;
        let code = '';
        for (const [name, file] of Object.entries(bundle)) {
          if (file.type !== 'chunk') continue;
          code += file.code;
          delete bundle[name];
        }
        const script = `<script type="module">${code.replaceAll('</script', '<\\/script')}</script>`;
        page.source = String(page.source)
          .replace(/<script[^>]*\ssrc="[^"]*"[^>]*><\/script>/g, '')
          .replace(/<link rel="modulepreload"[^>]*>/g, '')
          .replace('</body>', () => `${script}</body>`);
        page.fileName = 'view-blocks.html';
      },
    },
  };
}

// The views in the chat (RAD-177), built after the app into dist/mcp-apps; the backend
// serves them as ui:// resources.
export default defineConfig({
  plugins: [react(), inlineBundle()],
  publicDir: false,
  build: {
    outDir: 'dist/mcp-apps',
    emptyOutDir: true,
    chunkSizeWarningLimit: 2000,
    modulePreload: false,
    rollupOptions: {
      input: 'mcp-app.html',
      output: { inlineDynamicImports: true },
    },
  },
});
