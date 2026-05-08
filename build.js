#!/usr/bin/env node
'use strict';

const sharp = require('sharp');
const archiver = require('archiver');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const readline = require('readline');

// ─── Configuration ────────────────────────────────────────────────────────────
const CONFIG = {
  title: 'Photoshare Demo',
  imagesDir: './images',
  distDir: './dist',
  thumbSize: 400,
  previewSize: 1920,
  thumbQuality: 80,
  previewQuality: 85,
  ogImageWidth: 1200,
  ogImageHeight: 630,
  concurrency: 6,
};
// ─────────────────────────────────────────────────────────────────────────────

function ask(rl, question) {
  return new Promise(resolve => rl.question(question, resolve));
}

function formatBytes(bytes) {
  if (bytes >= 1e9) return (bytes / 1e9).toFixed(1).replace('.', ',') + ' GB';
  if (bytes >= 1e6) return (bytes / 1e6).toFixed(0) + ' MB';
  return Math.round(bytes / 1e3) + ' KB';
}

async function runWithConcurrency(tasks, limit) {
  const results = [];
  const running = new Set();
  for (const task of tasks) {
    const p = task().then(r => { running.delete(p); return r; });
    running.add(p);
    results.push(p);
    if (running.size >= limit) await Promise.race(running);
  }
  return Promise.all(results);
}

async function processImage(srcPath, name, dirs) {
  const thumbPath = path.join(dirs.thumbs, name + '.webp');
  const previewPath = path.join(dirs.previews, name + '.webp');
  const originalDest = path.join(dirs.originals, name + '.jpg');

  const tasks = [];

  if (!fs.existsSync(thumbPath)) {
    tasks.push(
      sharp(srcPath)
        .rotate()
        .resize(CONFIG.thumbSize, CONFIG.thumbSize, { fit: 'cover', position: 'centre' })
        .webp({ quality: CONFIG.thumbQuality })
        .toFile(thumbPath)
    );
  }

  if (!fs.existsSync(previewPath)) {
    tasks.push(
      sharp(srcPath)
        .rotate()
        .resize(CONFIG.previewSize, CONFIG.previewSize, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: CONFIG.previewQuality })
        .toFile(previewPath)
    );
  }

  if (!fs.existsSync(originalDest)) {
    tasks.push(fsp.copyFile(srcPath, originalDest));
  }

  const skipped = tasks.length === 0;
  await Promise.all(tasks);
  return skipped ? 'skipped' : 'processed';
}

function createZip(sourceDir, destPath, files) {
  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(destPath);
    const archive = archiver('zip', { zlib: { level: 0 } });

    output.on('close', resolve);
    archive.on('error', reject);
    archive.pipe(output);

    let done = 0;
    archive.on('progress', ({ entries }) => {
      done = entries.processed;
      process.stdout.write(`\r  ZIP: ${done}/${files.length} files`);
    });

    for (const file of files) {
      archive.file(path.join(sourceDir, file), { name: file });
    }
    archive.finalize();
  });
}

function generateHtml({ imageNames, zipSizeFormatted, ogImageUrl, baseUrl }) {
  const gridItems = imageNames.map((name, i) =>
    `  <figure class="photo-item" data-index="${i}">\n    <img src="thumbs/${name}.webp" alt="Foto ${i + 1}" loading="${i < 12 ? 'eager' : 'lazy'}">\n  </figure>`
  ).join('\n');

  const ogUrl = baseUrl ? `  <meta property="og:url" content="${baseUrl}">\n` : '';

  return `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="robots" content="noindex, nofollow, noarchive">
  <title>${CONFIG.title}</title>
  <meta property="og:title" content="${CONFIG.title}">
  <meta property="og:type" content="website">
  <meta property="og:image" content="${ogImageUrl}">
  <meta property="og:image:width" content="${CONFIG.ogImageWidth}">
  <meta property="og:image:height" content="${CONFIG.ogImageHeight}">
${ogUrl}  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <header class="site-header">
    <h1 class="site-title">${CONFIG.title}</h1>
    <a href="all.zip" download class="btn-download">
      Alle Fotos herunterladen
      <span class="zip-size">(ZIP, ${zipSizeFormatted})</span>
    </a>
    <span class="photo-count">${imageNames.length} Foto${imageNames.length !== 1 ? 's' : ''}</span>
  </header>

  <main class="gallery-grid" id="gallery">
${gridItems}
  </main>

  <div class="lightbox" id="lightbox" hidden>
    <button class="lightbox-close" id="lb-close" aria-label="Schließen">&#x2715;</button>
    <button class="lightbox-prev" id="lb-prev" aria-label="Vorheriges Foto">&#8249;</button>
    <button class="lightbox-next" id="lb-next" aria-label="Nächstes Foto">&#8250;</button>
    <div class="lightbox-image-wrap" id="lb-wrap">
      <div class="lb-strip" id="lb-strip">
        <div class="lb-slide"><img id="lb-prev-img" alt=""></div>
        <div class="lb-slide"><img id="lb-curr-img" alt=""></div>
        <div class="lb-slide"><img id="lb-next-img" alt=""></div>
      </div>
    </div>
    <div class="lightbox-footer">
      <button class="lightbox-footer-nav" id="lb-footer-prev" aria-label="Vorheriges Foto">&#8249;</button>
      <span class="lightbox-counter" id="lb-counter"></span>
      <a href="" class="lightbox-download" id="lb-download">&#x2193; Original</a>
      <button class="lightbox-footer-nav" id="lb-footer-next" aria-label="N&#228;chstes Foto">&#8250;</button>
    </div>
  </div>

  <script>const IMAGES = ${JSON.stringify(imageNames)};</script>
  <script src="gallery.js"></script>
</body>
</html>`;
}

async function main() {
  const nonInteractive = process.env.CI === 'true';
  if (process.env.PHOTOSHARE_TITLE) CONFIG.title = process.env.PHOTOSHARE_TITLE;

  const rl = nonInteractive ? null : readline.createInterface({ input: process.stdin, output: process.stdout });

  // Read images
  const allFiles = fs.readdirSync(CONFIG.imagesDir);
  const imageFiles = allFiles
    .filter(f => /\.(jpe?g)$/i.test(f))
    .sort();

  if (imageFiles.length === 0) {
    console.error('No JPEG files found in', CONFIG.imagesDir);
    if (rl) rl.close();
    process.exit(1);
  }

  console.log(`\n${imageFiles.length} photo(s) found:\n`);
  imageFiles.forEach((f, i) => console.log(`  [${i + 1}] ${f}`));

  // Select OG image
  let ogImageFile;
  if (nonInteractive) {
    const idx = parseInt(process.env.PHOTOSHARE_OG_INDEX || '0', 10);
    ogImageFile = imageFiles[Math.max(0, Math.min(idx, imageFiles.length - 1))];
    console.log(`OG preview image: ${ogImageFile}`);
  } else {
    while (!ogImageFile) {
      const input = await ask(rl,
        `\nWhich photo should be used as the OG preview image?\n` +
        `[Number 1–${imageFiles.length}, filename, or Enter for image 1]: `
      );
      const trimmed = input.trim();
      if (!trimmed) {
        ogImageFile = imageFiles[0];
      } else if (/^\d+$/.test(trimmed)) {
        const idx = parseInt(trimmed, 10) - 1;
        if (idx >= 0 && idx < imageFiles.length) {
          ogImageFile = imageFiles[idx];
        } else {
          console.log(`Please enter a number between 1 and ${imageFiles.length}.`);
        }
      } else if (imageFiles.includes(trimmed)) {
        ogImageFile = trimmed;
      } else {
        console.log('File not found. Please try again.');
      }
    }
    console.log(`OG preview image: ${ogImageFile}`);
  }

  // Base URL (optional, for absolute OG image link)
  let baseUrl;
  if (nonInteractive) {
    baseUrl = (process.env.PHOTOSHARE_URL || '').trim().replace(/\/$/, '');
  } else {
    const baseUrlInput = await ask(rl,
      '\nWhat is the full URL of the gallery page?\n' +
      '(e.g. https://example.com/photoshare-abc123/)\n' +
      '[Enter to skip]: '
    );
    baseUrl = baseUrlInput.trim().replace(/\/$/, '');
  }

  if (rl) rl.close();

  // Create output directories
  const { distDir } = CONFIG;
  const dirs = {
    thumbs: path.join(distDir, 'thumbs'),
    previews: path.join(distDir, 'previews'),
    originals: path.join(distDir, 'originals'),
  };
  for (const dir of [distDir, ...Object.values(dirs)]) {
    fs.mkdirSync(dir, { recursive: true });
  }

  // Process images
  console.log('\nProcessing images...');
  let processedCount = 0;
  let skippedCount = 0;
  let doneCount = 0;

  const tasks = imageFiles.map(file => async () => {
    const srcPath = path.join(CONFIG.imagesDir, file);
    const name = path.basename(file, path.extname(file));
    const status = await processImage(srcPath, name, dirs);
    if (status === 'skipped') skippedCount++; else processedCount++;
    doneCount++;
    process.stdout.write(`\r  ${doneCount}/${imageFiles.length} photos processed`);
  });

  await runWithConcurrency(tasks, CONFIG.concurrency);
  console.log(`\n  ${processedCount} new, ${skippedCount} unchanged (skipped)`);

  // Generate OG image
  console.log('\nGenerating OG preview image...');
  const ogSrcPath = path.join(CONFIG.imagesDir, ogImageFile);
  await sharp(ogSrcPath)
    .rotate()
    .resize(CONFIG.ogImageWidth, CONFIG.ogImageHeight, { fit: 'cover', position: 'centre' })
    .jpeg({ quality: 85 })
    .toFile(path.join(distDir, 'og-image.jpg'));
  console.log('  og-image.jpg created (1200×630px)');

  // Create ZIP archive
  console.log('\nCreating ZIP archive...');
  const zipPath = path.join(distDir, 'all.zip');
  await createZip(CONFIG.imagesDir, zipPath, imageFiles);
  const zipSize = fs.statSync(zipPath).size;
  const zipSizeFormatted = formatBytes(zipSize);
  console.log(`\n  all.zip created: ${zipSizeFormatted}`);

  // robots.txt
  fs.writeFileSync(path.join(distDir, 'robots.txt'), 'User-agent: *\nDisallow: /\n');

  // Copy static files
  const srcDir = './src';
  fs.copyFileSync(path.join(srcDir, 'style.css'), path.join(distDir, 'style.css'));
  fs.copyFileSync(path.join(srcDir, 'gallery.js'), path.join(distDir, 'gallery.js'));

  // Generate index.html
  const imageNames = imageFiles.map(f => path.basename(f, path.extname(f)));
  const ogImageUrl = baseUrl ? `${baseUrl}/og-image.jpg` : 'og-image.jpg';
  const html = generateHtml({ imageNames, zipSizeFormatted, ogImageUrl, baseUrl });
  fs.writeFileSync(path.join(distDir, 'index.html'), html);

  // Done
  console.log('\n✓ Build complete!');
  console.log(`  ${imageNames.length} photos | ZIP: ${zipSizeFormatted}`);
  console.log(`  → Upload the contents of "${distDir}/" to your web server.\n`);

  if (!baseUrl) {
    console.log(
      'Note: No URL provided — OG preview images may not display correctly\n' +
      'in all messengers. Provide the URL on the next (incremental) build.\n'
    );
  }
}

main().catch(err => {
  console.error('\nBuild error:', err.message || err);
  process.exit(1);
});
