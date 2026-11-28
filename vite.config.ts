import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

/**
 * Dev-only: lets the /editor page save the terrain straight into public/terrain.json, which the
 * site loads at runtime. Not present in production builds.
 */
function terrainEditorSave(): Plugin {
  return {
    name: 'terrain-editor-save',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__editor/save', (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end();
          return;
        }
        let body = '';
        req.on('data', (chunk) => (body += chunk));
        req.on('end', async () => {
          try {
            const doc = JSON.parse(body);
            await writeFile(resolve(server.config.root, 'public/terrain.json'), JSON.stringify(doc, null, 2) + '\n');
            res.statusCode = 204;
          } catch (e) {
            res.statusCode = 400;
            res.setHeader('content-type', 'text/plain');
            res.write(String(e));
          }
          res.end();
        });
      });
    },
  };
}

export default defineConfig({ plugins: [react(), terrainEditorSave()] });
