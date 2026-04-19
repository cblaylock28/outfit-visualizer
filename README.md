# OutfitAI — AI-Powered Outfit Visualizer

Upload your wardrobe, set your style constraints, and get **3 AI-generated outfit ideas** built from your actual clothing items — powered by Google Gemini.

---

## Defaults & Limits

| Setting | Default | Override via |
|---|---|---|
| Max clothing items per request | **15** | `MAX_CLOTHING_ITEMS` env var |
| Max file size per image | **10 MB** | `MAX_FILE_SIZE_MB` env var |
| Number of outfits generated | **3** | `NUM_OUTFITS` env var |
| Accepted image formats | JPEG, PNG, WebP | — |
| Analysis model | `gemini-2.5-flash` | `GEMINI_ANALYSIS_MODEL` env var |
| Image generation model | `gemini-2.0-flash-preview-image-generation` | `GEMINI_IMAGE_MODEL` env var |

---

## What This MVP Actually Does

This is an **AI outfit visualization / synthesis** tool — not a lab-grade garment warping or virtual try-on system.

**What it does:**
1. Sends your clothing photos to Gemini, which describes each garment (category, color, fit, formality).
2. Given those descriptions + your style constraints, Gemini plans 3 distinct outfit combinations from your wardrobe.
3. Gemini's image generation model produces a fashion-lookbook-style illustration for each outfit, guided by the specific garment descriptions.

**Honest limits:**
- The generated images are AI illustrations that reflect the *described* garments, not pixel-level composites of your actual photos.
- True "virtual try-on" (warping your exact garments onto a body scan) requires specialized models not available in the Gemini API.
- The quality of outfit suggestions improves with clear, well-lit clothing photos taken individually.

---

## Privacy

**No data is ever stored.**  
All uploaded images are processed ephemerally in server memory for the duration of a single request and discarded immediately after. No database, no file system writes, no persistent storage of any kind.

---

## Architecture

```
Browser (React + Vite)
    │  POST /api/outfits/generate
    │  multipart: person_image, clothing_images[], style, weather, time_of_day, occasion, notes
    ▼
FastAPI (Python)
    │  Validates file types, sizes, counts
    │  Reads all images into memory (never to disk)
    ▼
Gemini Service (services/gemini.py)
    ├─ Step 1: gemini-2.5-flash  ← all clothing images → garment descriptions
    ├─ Step 2: gemini-2.5-flash  ← descriptions + person photo + constraints → 3 outfit plans (JSON)
    └─ Step 3: gemini-2.0-flash-preview-image-generation (×3, parallel)
                                 ← outfit plan text prompts → 3 base64 images
    ▼
FastAPI response: JSON { outfits: [ { name, items_used, styling_notes, image_data (base64), … } ] }
    ▼
Browser renders gallery of 3 outfit cards with download option
```

---

## Setup

### Prerequisites

- Python 3.11+
- Node.js 18+
- A [Google AI Studio](https://aistudio.google.com/) API key with access to Gemini models

### 1. Clone / open the project

```bash
cd Hackathon
```

### 2. Backend setup

```bash
cd backend

# Create and activate a virtual environment
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS / Linux:
source .venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Configure environment
cp .env.example .env
# Edit .env and set GEMINI_API_KEY=your_key_here
```

### 3. Frontend setup

```bash
cd frontend
npm install
```

---

## Running Locally

Open **two terminals**:

**Terminal 1 — Backend**
```bash
cd backend
source .venv/bin/activate   # or .venv\Scripts\activate on Windows
uvicorn main:app --reload --port 8000
```

**Terminal 2 — Frontend**
```bash
cd frontend
npm run dev
```

Then open **http://localhost:5173** in your browser.

The Vite dev server proxies `/api/*` requests to `http://localhost:8000`, so no CORS issues during development.

### Running the API in Docker

The Gemini key is **not** copied into the image. It is read at **container start** from `backend/.env` (which stays on your machine and remains gitignored).

1. **If Google reported a leaked key:** create a **new** API key in [Google AI Studio](https://aistudio.google.com/apikey). Retire the old key; do not reuse it in git or in public URLs.
2. `cd` to the repo root and ensure `backend/.env` exists with **only** `GEMINI_API_KEY=<your_new_key>` (copy from `.env.example` as a template if needed).
3. From the repo root:

   ```bash
   docker compose up --build
   ```

4. API: `http://localhost:8000` (`GET /health` to verify). Run the frontend locally with `npm run dev` in `frontend/`; it still proxies `/api` to port 8000.

**Rules that avoid “leaked key” detection:** never commit `backend/.env`, never paste a real key into `.env.example`, and never put the key in query strings or client-side code (this app keeps the key server-side only).

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | **Yes** | Your Google Gemini API key |
| `GEMINI_ANALYSIS_MODEL` | No | Model for clothing analysis & outfit planning (default: `gemini-2.5-flash`) |
| `GEMINI_IMAGE_MODEL` | No | Model for image generation (default: `gemini-2.0-flash-preview-image-generation`) |
| `MAX_CLOTHING_ITEMS` | No | Max number of clothing uploads per request (default: `15`) |
| `MAX_FILE_SIZE_MB` | No | Max size per image in MB (default: `10`) |
| `NUM_OUTFITS` | No | Number of outfit suggestions to generate (default: `3`) |

---

## API Reference

### `POST /api/outfits/generate`

Accepts `multipart/form-data`:

| Field | Type | Description |
|---|---|---|
| `person_image` | File | Full-body photo of the user |
| `clothing_images` | File[] | One or more clothing item photos (max 15) |
| `style` | string | Style preset: `casual`, `streetwear`, `minimalist`, `business-casual`, `formal`, `bohemian`, `athleisure` |
| `weather` | string | Weather: `cold`, `cool`, `mild`, `hot`, `rainy` |
| `time_of_day` | string | Time: `morning`, `afternoon`, `evening`, `night` |
| `occasion` | string | Occasion: `everyday`, `work`, `date`, `gym`, `travel`, `party`, `outdoors` |
| `notes` | string | Optional free-text notes (max 300 chars) |

**Response:**
```json
{
  "outfits": [
    {
      "index": 1,
      "name": "Weekend Minimalist",
      "items_used": ["Item 2: white linen shirt", "Item 5: slim black trousers"],
      "styling_notes": "Tuck in the shirt, roll sleeves to elbow.",
      "image_data": "<base64 PNG>",
      "image_mime": "image/png",
      "has_image": true,
      "caption": "...",
      "error": null
    }
    // ... 2 more
  ],
  "count": 3
}
```

### `GET /health`

Returns `{ "status": "ok" }` — useful for confirming the server is running.

---

## Tips for Best Results

- **One item per photo** — individual flat-lays or hung garments work much better than group shots.
- **Good lighting** — natural light or a plain background helps Gemini accurately identify colors and patterns.
- **Full-body photo** — the person image should show your full silhouette for better fit matching.
- **Be specific in notes** — e.g. "prefer earth tones", "no logos", "I run warm" all help the AI.

---

## Project Structure

```
Hackathon/
├── docker-compose.yml        # API service; injects backend/.env at runtime
├── backend/
│   ├── Dockerfile
│   ├── main.py               # FastAPI app, CORS, router registration
│   ├── routers/
│   │   └── outfits.py        # POST /api/outfits/generate — validation & orchestration
│   ├── services/
│   │   └── gemini.py         # All Gemini API calls (analyze → plan → generate images)
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── index.html
│   ├── vite.config.js        # Dev proxy: /api → localhost:8000
│   └── src/
│       ├── App.jsx            # Step state machine, API call
│       ├── App.css            # All styles
│       ├── index.css          # CSS variables, reset
│       └── components/
│           ├── Stepper.jsx    # Progress indicator
│           ├── Step1Person.jsx
│           ├── Step2Closet.jsx
│           ├── Step3Constraints.jsx
│           └── Step4Results.jsx
└── README.md
```
