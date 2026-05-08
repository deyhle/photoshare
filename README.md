# photoshare

A static photo gallery generator for sharing event photos privately — built for family occasions like weddings, confirmations, and birthdays.

**[→ Live Demo](https://deyhle.github.io/photoshare/)**

![GitHub Actions](https://github.com/deyhle/photoshare/actions/workflows/demo.yml/badge.svg)

## Features

- Responsive grid with lazy-loaded WebP thumbnails
- Lightbox with keyboard, swipe, and pinch-to-zoom support (up to 5×)
- Bulk download of all originals as ZIP
- Open Graph tags for rich previews in WhatsApp, iMessage, etc.
- Privacy-first: `robots.txt` blocks crawlers, `noindex` meta tag
- Incremental builds — already-processed images are skipped

## Requirements

- Node.js ≥ 18

## Quick Start

```bash
# 1. Install dependencies (once)
npm install

# 2. Put your JPEG photos into images/
cp /path/to/your/photos/*.jpg images/

# 3. Build
node build.js
# → Prompts for OG preview image selection and base URL

# 4. Upload dist/ to your web server (FTP, rsync, etc.)
```

## Configuration

Edit the `CONFIG` block at the top of `build.js`:

| Option | Default | Description |
|--------|---------|-------------|
| `title` | `'Photoshare Demo'` | Gallery title shown in header and OG tags |
| `imagesDir` | `'./images'` | Source directory for JPEG files |
| `distDir` | `'./dist'` | Build output directory |
| `thumbSize` | `400` | Thumbnail size in px (square crop) |
| `previewSize` | `1920` | Max lightbox preview size in px |
| `thumbQuality` | `80` | WebP quality for thumbnails (1–100) |
| `previewQuality` | `85` | WebP quality for previews (1–100) |
| `concurrency` | `6` | Parallel image processing workers |

## CI / Non-Interactive Build

When `CI=true`, the build skips all prompts and reads from environment variables:

| Variable | Default | Description |
|----------|---------|-------------|
| `PHOTOSHARE_TITLE` | `CONFIG.title` | Gallery title |
| `PHOTOSHARE_OG_INDEX` | `0` | Zero-based index of the OG preview image |
| `PHOTOSHARE_URL` | *(none)* | Full base URL of the deployed gallery |

## Output Structure

```
dist/
├── index.html       # Generated gallery page
├── gallery.js       # Interaction logic
├── style.css        # Styles
├── og-image.jpg     # 1200×630 Open Graph image
├── robots.txt       # Blocks all crawlers
├── all.zip          # All original JPEGs for bulk download
├── thumbs/          # 400×400 WebP thumbnails
├── previews/        # Max 1920×1920 WebP previews
└── originals/       # Unmodified original JPEGs
```

## Privacy

photoshare relies on "security through obscurity":

- Deploy to a randomized URL path (e.g. `/your-event-a3f8x2k1/`)
- Share only via private message — no public links
- `robots.txt` blocks all search engine crawlers
- `noindex, nofollow, noarchive` meta tag

There is no login system and no backend.

## GitHub Pages Demo

The included workflow (`.github/workflows/demo.yml`) automatically builds a demo gallery using freely-licensed photos from [picsum.photos](https://picsum.photos) and deploys it to GitHub Pages on every push to `main`.

To enable it: go to **Settings → Pages** in your repository and set the source to the `gh-pages` branch.

## License

MIT
