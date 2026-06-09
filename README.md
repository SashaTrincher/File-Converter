# Convert — Local File Converter

A privacy-first file converter that runs entirely in your browser. No server, no upload.

## Supported conversions

- **Image**: PNG, JPG, WebP, GIF, BMP → PNG / JPG / WebP
- **Data**: JSON ↔ CSV
- **Text**: Markdown → HTML, any file → Base64, Markdown → plain text

## Setup

Requires Node.js 18+.

```bash
npm install
npm run dev
```

Open http://localhost:5173.

## Build

```bash
npm run build
npm run preview
```

The `dist/` folder is a static site — drop it on any static host (Netlify, Vercel, GitHub Pages, S3, etc.).

## Stack

- Vite 6
- React 18
- Tailwind CSS 3
- lucide-react (icons)

## Structure

```
file-converter/
├── index.html
├── package.json
├── vite.config.js
├── tailwind.config.js
├── postcss.config.js
└── src/
    ├── main.jsx           # React entry
    ├── index.css          # Tailwind directives
    └── FileConverter.jsx  # Main component (UI + converters)
```
