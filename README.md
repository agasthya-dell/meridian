# Meridian

**Personal intelligence for what's next.**

Meridian is a technology news and innovation reader that helps you discover developments from around the world, save stories, and organize what you want to learn into a weekly study plan.

## Features

- Live global technology coverage, with regional feeds for 15 countries
- Search, category and date filters, and sort controls
- Article details with links to original sources
- Saved stories and a weekly study plan
- Guest mode with browser-local storage
- Supabase email/password and Google sign-in
- Account data sync across devices, protected by row-level security
- Responsive interface with motion and 3D visual elements

## Tech stack

- React, TypeScript, and Vite
- Express API for news aggregation
- Supabase Auth and Postgres
- Tailwind CSS, Framer Motion, and Three.js

## Getting started

You need [Bun](https://bun.sh/) installed.

```bash
bun install
```

Create a local environment file:

```powershell
Copy-Item .env.example .env.local
```

Set the Supabase URL and publishable (or legacy anon) key in `.env.local`:

```dotenv
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your-publishable-or-anon-key>
```

The key must belong to the same Supabase project as the URL. Never put a `service_role` key in a frontend environment variable or commit credentials.

Start the development server:

```bash
bun run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Supabase setup

1. Create or select a Supabase project and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
2. In the Supabase SQL Editor, run [`supabase/schema.sql`](./supabase/schema.sql) once. It creates the profile, saved article, and study plan tables with row-level security policies.
3. Enable email/password authentication in **Authentication → Providers**.
4. To enable Google sign-in:
   - Enable Google in **Authentication → Providers → Google** and add the OAuth client ID and secret.
   - In Google Cloud, add `https://<your-project-ref>.supabase.co/auth/v1/callback` as an authorized redirect URI for the OAuth web client.
   - In **Authentication → URL Configuration**, set the site URL and add your local and deployed app URLs to the allowed redirect URLs. For example: `http://localhost:3000/**` and `https://your-app.vercel.app/**`.

The OAuth callback belongs to Supabase. The allowed redirect URLs are where Supabase sends users back to Meridian after sign-in.

## Commands

| Command | Description |
| --- | --- |
| `bun run dev` | Start the Express API and Vite development server |
| `bun run lint` | Run the TypeScript check |
| `bun run build` | Build the production frontend into `dist/` |
| `bun run preview` | Preview the Vite production build |

## News API

- `GET /api/news?country=GLOBAL` — fetch the cached feed. Use a supported country code, such as `US`, `IN`, or `GB`, for a regional feed.
- `GET /api/news?country=GLOBAL&refresh=1` — request a manual refresh, subject to a cooldown.
- `GET /api/health` — check API health and feed-cache status.

Global feeds combine curated stories with sources such as Hacker News and technology publications. Regional feeds use Google News technology headlines. The server refreshes feeds on a 30-minute schedule; the client checks for updates periodically.

## Deployment

The repository includes Vercel rewrites for the frontend and `/api/*` endpoints. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the Vercel project’s environment settings, then redeploy after changing them. Configure the deployed site URL in Supabase Auth as described above.

## Data and privacy

Signed-out bookmarks and study plan entries are stored in the browser. When a user signs in, those items can be synced to their account. Supabase row-level security restricts profiles, saved stories, and study plan entries to their owning user.
