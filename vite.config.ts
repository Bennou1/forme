import preact from '@preact/preset-vite';
import { readFileSync, existsSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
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

// Au build : la liste de tous les fichiers de l'appli est écrite dans sw.js, pour tout mettre en cache dès l'installation
// (l'appli marche alors hors ligne dès la première ouverture). Le nom du cache change à chaque version.
const horsLigne = (): Plugin => ({
  name: 'hors-ligne',
  apply: 'build',
  closeBundle() {
    const liste: string[] = [];
    const parcourir = (dossier: string, prefixe: string) => {
      for (const f of readdirSync(dossier)) {
        const chemin = `${dossier}/${f}`, rel = `${prefixe}${f}`;
        if (statSync(chemin).isDirectory()) { if (f !== 'd') parcourir(chemin, `${rel}/`); }
        else if (rel !== 'sw.js' && !f.startsWith('.')) liste.push(`./${rel}`);
      }
    };
    parcourir('dist', '');
    const version = createHash('sha256').update(liste.map((f) => f + statSync(`dist/${f}`).size).join()).digest('hex').slice(0, 10);
    const sw = readFileSync('dist/sw.js', 'utf8')
      .replace("const CACHE = 'forme-dev';", `const CACHE = 'forme-${version}';`)
      .replace('const FICHIERS = [];', `const FICHIERS = ${JSON.stringify(liste.map((f) => (f === './index.html' ? './' : f)))};`);
    writeFileSync('dist/sw.js', sw);
  },
});

export default defineConfig({
  base: './',
  plugins: [preact(), donneesPerso(), horsLigne()],
  server: { host: true },
});
