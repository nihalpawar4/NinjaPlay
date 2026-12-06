# NinjaPlay

Five sunlit-courtyard 3D arcade worlds, interactive 360° Heroes & Pets, Daily Trials Gauntlets, and live Firebase Realtime Database multiplayer built with React, TypeScript, Vite, Tailwind CSS, Three.js, and Matter.js.

## Quick Start

```bash
npm install
npm run dev
```

## Production Build

```bash
npx tsc --noEmit && npm run build
```

## Deploy to Vercel

1. Import this repository in Vercel (`Framework Preset: Vite`, `Build Command: npm run build`, `Output Directory: dist`).
2. Add the `VITE_FIREBASE_*` environment variables (see `.env.example`) in Vercel Project Settings -> Environment Variables.
3. Add your Vercel deployment domain under **Firebase Console -> Authentication -> Settings -> Authorized domains**.
