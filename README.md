# Welcome to your Lovable project

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Open your project in the [Lovable editor](https://lovable.dev) and keep building.

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: connect the project to GitHub and every change made in Lovable is committed straight to your repository.
- **Full ownership**: this code is yours. Push to your repository and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Built with

- TanStack Start
- TypeScript
- React
- Tailwind CSS

## Demo preview (GitHub Pages)

A static copy of the app for review, with sample data and no backend. The real routes and
server functions run in the browser against an in-memory database (`src/demo`), so nothing
reaches Supabase or Lovable. The Lovable build never uses these files.

- Build it locally: `npm run build:demo`, then `npm run preview:demo`.
- Sign in with a demo ID (customers CU-00436, CU-00435, CU-00442, CU-01441, CU-09001; staff SO-01, CO-01, SCO-01). Any password works in the demo.
- The **Demo preview** button (bottom left) resets the sample data.
- `.github/workflows/demo-preview.yml` publishes it to GitHub Pages on every push to `main`. Pages needs the repo to be public (or GitHub Pro); while it is private the workflow only builds.
- Sample data: rules, eligibility lists and review rows come from the course CSVs (`scripts/build-demo-seed.py`); names, profiles and tickets are invented (`src/demo/seed.ts`).
