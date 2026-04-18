# Image to PDF Converter

A polished React + TypeScript app for converting multiple images into a single downloadable PDF.

## Features

- Upload JPG, PNG, and WEBP images
- Drag-and-drop image upload
- Live camera capture with preview
- Reorder images by dragging thumbnails
- Remove individual files before export
- Generate a single PDF with A4 or Letter page sizes
- Responsive mobile-first layout with dark mode
- Local session storage for temporary image save
- Optional image compression for faster export

## Setup

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Build for production:

```bash
npm run build
```

Run tests:

```bash
npm run test
```

## Deployment

Recommended deployment platforms:

- Vercel
- Netlify

## Notes

- The app uses browser APIs like `getUserMedia` for camera capture.
- If camera access is denied, use drag-and-drop or file upload instead.
- The project targets modern browsers and is built with React 19 and Vite.
