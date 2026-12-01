# Raksha AI

Criminal network intelligence for investigators. Raksha AI reads FIRs, call records, financial transactions,
vehicle records, surveillance reports and social media posts, resolves the people in them, and builds one
knowledge graph per case. It then flags the people at the centre of each network and the people, phones and
vehicles that link one case to another.

- `raksha_ai_demo/`: the API (FastAPI). Loads the 150-case `dataset_v2` bundle at start-up. Uses Neo4j when
  one is reachable and an in-memory graph (networkx) otherwise, so it runs with no database.
- `frontend/`: the web app (React, Vite, Tailwind). Teal and sand theme, dark by default with a light toggle.

See [INTEGRATION_README.md](INTEGRATION_README.md) for how the pipeline works.

## Run it locally

```bash
# 1. API (http://localhost:8000)
cd raksha_ai_demo
pip install -r requirements.txt
DEMO_SEED_EVIDENCE=true uvicorn demo_app:app --reload

# 2. Web app (http://localhost:3000), in a second terminal
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

Visitors are signed in as a **Guest investigator** automatically. To try a password login, sign out and use
`demo@example.com` / `demosecure@123` (or `ANL-001` with the same password, MFA code `123456`).

## Deployment

The API runs on **Render** (free plan) and the web app on **Vercel**.

**1. API on Render**
1. In Render, choose **New > Blueprint** and pick this repository. Render reads `render.yaml` and creates the
   `raksha-ai-api` web service.
2. When it asks for `GEMINI_API_KEY` and `CORS_ORIGINS`, leave both empty for now.
3. Wait for the deploy to go live, then open `https://<your-service>.onrender.com/health`. It should show
   `{"status":"ok","cases":150}`.

**2. Web app on Vercel**
1. In Vercel, choose **Add New > Project** and import this repository.
2. Set **Root Directory** to `frontend`. Vercel detects Vite from `vercel.json`.
3. Add the environment variable `VITE_API_BASE` = your Render URL (no trailing slash), then deploy.

**3. Connect them**
In Render, set `CORS_ORIGINS` on the API to your Vercel URL (for example `https://raksha-ai.vercel.app`) and
save. Preview deployments whose name starts with `raksha-ai` are already allowed by `CORS_ORIGIN_REGEX`.

The free Render plan sleeps after 15 minutes without traffic. The first visit after that shows a
"Waking up" screen for about a minute while the 150 case graphs load. Everything is held in memory, so
uploaded evidence and new accounts reset when the service restarts.
