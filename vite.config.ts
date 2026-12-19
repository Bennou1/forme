import preact from '@preact/preset-vite';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

// Les fichiers perso/ (séances Hevy, profil, photo de fond) ne sont servis qu'en local par le serveur
// de développement : ils ne sont jamais copiés dans le build publiable.
const donneesPerso = (): Plugin => ({
  name: 'donnees-perso',
  configureServer(server) {
    // Dev seulement : l'appli locale dépose ici l'export complet de ses données (pour le paquet chiffré).
    server.middlewares.use('/perso-export', (req, res) => {
      if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
      const morceaux: Buffer[] = [];
      req.on('data', (c: Buffer) => morceaux.push(c));
      req.on('end', () => { writeFileSync('perso/export.json', Buffer.concat(morceaux)); res.end('ok'); });
    });
    server.middlewares.use('/perso/', (req, res) => {
      const nom = (req.url ?? '').replace(/^\//, '').split('?')[0];
      const f = `perso/${nom}`;
      if (!/^[\w.-]+$/.test(nom) || !existsSync(f)) { res.statusCode = 404; res.end(); return; }
      res.setHeader('content-type', nom.endsWith('.json') ? 'application/json' : nom.endsWith('.png') ? 'image/png' : 'image/jpeg');
      res.end(readFileSync(f));
    });
  },
});

export default defineConfig({
  base: './',
  plugins: [preact(), donneesPerso()],
  server: { host: true },
});
