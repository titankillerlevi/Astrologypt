import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.join(root, 'dist');
const configuredApiUrl = process.env.ASTROLOGY_API_BASE_URL?.trim();

if (!configuredApiUrl) {
  throw new Error('Set ASTROLOGY_API_BASE_URL to the deployed Node API origin before building for GitHub Pages.');
}

let apiUrl;
try {
  apiUrl = new URL(configuredApiUrl);
} catch {
  throw new Error('ASTROLOGY_API_BASE_URL must be an absolute HTTPS URL.');
}

if (apiUrl.protocol !== 'https:' || apiUrl.pathname !== '/' || apiUrl.search || apiUrl.hash) {
  throw new Error('ASTROLOGY_API_BASE_URL must be the HTTPS origin of the deployed Node API.');
}

const apiBaseUrl = apiUrl.origin;
rmSync(output, { recursive: true, force: true });
mkdirSync(path.join(output, 'vendor'), { recursive: true });

copyFileSync(path.join(root, 'index.html'), path.join(output, 'index.html'));
copyFileSync(
  path.join(root, 'public', 'horary_with_ai_chatbot.html'),
  path.join(output, 'horary_with_ai_chatbot.html')
);
copyFileSync(path.join(root, 'src', 'main.js'), path.join(output, 'app.js'));
copyFileSync(path.join(root, 'src', 'styles.css'), path.join(output, 'styles.css'));
copyFileSync(
  path.join(root, 'node_modules', 'react', 'umd', 'react.production.min.js'),
  path.join(output, 'vendor', 'react.js')
);
copyFileSync(
  path.join(root, 'node_modules', 'react-dom', 'umd', 'react-dom.production.min.js'),
  path.join(output, 'vendor', 'react-dom.js')
);
writeFileSync(
  path.join(output, 'api-config.js'),
  `window.ASTROLOGY_API_BASE_URL = ${JSON.stringify(apiBaseUrl)};\n` +
    'window.astrologyApiUrl = path => window.ASTROLOGY_API_BASE_URL + path;\n'
);

console.log(`GitHub Pages files built in ${path.relative(root, output)}.`);
