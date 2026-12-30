const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const outputDir = path.join(root, 'dist');
const publicDir = path.join(root, 'web', 'public');
const assets = [
  ['favicon-32.png', 'favicon-32.png'],
  ['manifest.webmanifest', 'manifest.webmanifest'],
  ['pwa-icon-192.png', 'pwa-icon-192.png'],
  ['pwa-icon-512.png', 'pwa-icon-512.png'],
  ['apple-touch-icon.png', 'apple-touch-icon.png'],
];

for (const [source, destination] of assets) {
  const sourcePath = path.join(publicDir, source);
  if (!fs.existsSync(sourcePath)) {
    throw new Error(`Missing PWA asset: ${sourcePath}`);
  }
  fs.copyFileSync(sourcePath, path.join(outputDir, destination));
}

const htmlPath = path.join(outputDir, 'index.html');
let html = fs.readFileSync(htmlPath, 'utf8');
const headTags = [
  '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png?v=4" />',
  '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=4" />',
  '<link rel="apple-touch-icon" sizes="192x192" href="/pwa-icon-192.png?v=4" />',
  '<link rel="manifest" href="/manifest.webmanifest?v=4" />',
  '<meta name="application-name" content="AutoCare" />',
  '<meta name="apple-mobile-web-app-title" content="AutoCare" />',
  '<meta name="apple-mobile-web-app-capable" content="yes" />',
  '<meta name="apple-mobile-web-app-status-bar-style" content="default" />',
];

const missingTags = headTags.filter((tag) => !html.includes(tag));
if (missingTags.length > 0) {
  if (!html.includes('</head>')) {
    throw new Error('Expo web export is missing its closing head tag.');
  }
  html = html.replace('</head>', `\n    ${missingTags.join('\n    ')}\n  </head>`);
  fs.writeFileSync(htmlPath, html);
}
