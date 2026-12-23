import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = resolve(root, 'dist');
const html = readFileSync(resolve(dist, 'index.html'), 'utf8');
const scriptTag = html.match(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/)?.[0];
const styleTag = html.match(/<link\b[^>]*\brel="stylesheet"[^>]*>/)?.[0];

if (!scriptTag || !styleTag) {
  throw new Error('Le build Vite ne contient pas les assets JavaScript et CSS attendus.');
}

const scriptHref = scriptTag.match(/\bsrc="([^"]+)"/)?.[1];
const styleHref = styleTag.match(/\bhref="([^"]+)"/)?.[1];
if (!scriptHref || !styleHref) {
  throw new Error('Impossible de localiser les assets du build Vite.');
}

function assetPath(href) {
  const relative = href.replace(/^\.\//, '').replace(/^\//, '');
  const path = resolve(dist, relative);
  if (path !== dist && !path.startsWith(`${dist}${sep}`)) {
    throw new Error(`Asset hors du répertoire dist refusé : ${href}`);
  }
  return path;
}

const javascript = readFileSync(assetPath(scriptHref), 'utf8');
const css = readFileSync(assetPath(styleHref), 'utf8');
if (/^\s*import\s/m.test(javascript)) {
  throw new Error('Le bundle contient un import externe et ne peut pas être autonome.');
}

const output = html
  .replace(/<link\b[^>]*rel="modulepreload"[^>]*>\s*/g, '')
  .replace(scriptTag, () => `<script type="module">\n${javascript.replace(/<\/script/gi, '<\\/script')}\n</script>`)
  .replace(styleTag, () => `<style>\n${css}\n</style>`);

if (!output.includes('<div id="root"></div>')) {
  throw new Error('La racine React est absente du document autonome.');
}
if (/<script\b[^>]*\bsrc\s*=/i.test(output) || /<link\b[^>]*rel="stylesheet"/i.test(output)) {
  throw new Error('Le document autonome contient encore un script ou une feuille de style externe.');
}
if (/<(?:script|link|img|iframe)\b[^>]*(?:src|href)="https?:\/\//i.test(output)) {
  throw new Error('Le document autonome contient une ressource distante.');
}

writeFileSync(resolve(root, 'standalone.html'), output);
writeFileSync(resolve(dist, 'standalone.html'), output);
console.log(`Fichier autonome généré : standalone.html (${(Buffer.byteLength(output) / 1024).toFixed(1)} Ko)`);
