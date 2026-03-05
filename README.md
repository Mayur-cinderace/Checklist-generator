# ✦ CheckFlow

A fast, beautiful checklist app with AI generation, bulk import, drag-and-drop, and a real database.

## Stack
- **Frontend**: React + Tailwind-style inline styles
- **Database**: Supabase (free Postgres — works like SQLite, no server needed)
- **Hosting**: Netlify (free tier, auto-deploy from GitHub)

---

## 🚀 Setup in 10 minutes

### 1. Set up Supabase (free database)

1. Go to [supabase.com](https://supabase.com) → **New project**
2. Once created, go to **SQL Editor** → **New Query**
3. Paste the contents of `supabase-schema.sql` and click **Run**
4. Go to **Settings → API** and copy:
   - **Project URL** (looks like `https://xxxx.supabase.co`)
   - **anon / public** key

### 2. Configure environment variables

```bash
cp .env .env.local
```

Edit `.env.local`:
```
REACT_APP_SUPABASE_URL=https://your-project-id.supabase.co
REACT_APP_SUPABASE_ANON_KEY=your-anon-key-here
```

### 3. Run locally

```bash
npm install
npm start
```

App opens at http://localhost:3000

---

## 🌐 Deploy to Netlify

### Option A — Netlify UI (easiest)

1. Push this folder to a GitHub repo
2. Go to [netlify.com](https://netlify.com) → **Add new site → Import from Git**
3. Select your repo — build settings are auto-detected from `netlify.toml`
4. Go to **Site settings → Environment variables** and add:
   - `REACT_APP_SUPABASE_URL`
   - `REACT_APP_SUPABASE_ANON_KEY`
5. Click **Deploy** — done!

### Option B — Netlify CLI

```bash
npm install -g netlify-cli
netlify login
netlify init
netlify env:set REACT_APP_SUPABASE_URL "https://xxxx.supabase.co"
netlify env:set REACT_APP_SUPABASE_ANON_KEY "your-key"
netlify deploy --prod
```

---

## 📁 Project Structure

```
checkflow/
├── public/
│   └── index.html
├── src/
│   ├── App.js          # Main app component
│   ├── db.js           # All Supabase database queries
│   ├── supabase.js     # Supabase client
│   └── index.js        # React entry point
├── .env.example        # Environment variable template
├── .gitignore
├── netlify.toml        # Netlify build config
├── package.json
└── supabase-schema.sql # Run this in Supabase SQL Editor
```

---

## ✨ Features

- Create multiple checklists
- Single task entry or bulk paste (numbered, bulleted, plain)
- Section headers (end a line with `:`)
- AI-powered checklist generation
- 6 starter templates
- Drag-and-drop reordering
- Search & filter (all / pending / done)
- Progress bar per checklist
- Export as Markdown or JSON
- Real-time DB status indicator
- Fully persistent — survives refreshes, works across devices
