# Government Scheme Finder (सरकारी योजना खोजक)

An accessible, bilingual (English & Hindi), AI-assisted web application that helps Indian citizens discover relevant Central and State/Union Territory government schemes based on their personal eligibility details.

> **Important Reliability Notice**: This project includes a clearly identified sample dataset of real Indian Central and State welfare schemes for preliminary informational guidance. It is not an official government portal, and final eligibility verification and approval rest solely with the respective Government Department on the linked official `.gov.in` / `.nic.in` portal.

---

## Key Features

- **Modern Civic Homepage**: Introduces the platform, target citizen groups, key scheme categories, and the 3-step preliminary eligibility workflow.
- **Personalized Eligibility Finder**: Collects age, annual family income, State/UT, occupation, gender, social category, and optional household indicators (BPL card, agricultural land ownership, girl child under 10) to evaluate matching schemes transparently.
- **Scheme Category Browser & Directory**: Browse 8 major welfare categories (Agriculture, Education, Healthcare, Women & Child, Entrepreneurship, Employment & Skills, Senior Citizens, Housing) with search and filtering by category, state, occupation, and Central/State level.
- **Detailed Scheme Pages**: Displays benefits, eligibility criteria, required document checklists, step-by-step application procedures, and verified official government application links.
- **AI Government Scheme Assistant**: Server-side integration with the Gemini API (`@google/genai`) answering citizen questions in English or Hindi about eligibility, required documents, and application steps.
- **Bilingual Support (English & हिंदी)**: Instant UI and scheme-content switching between English and Hindi.
- **Citizen Desk**: Saves bookmarked schemes and recent eligibility profiles locally in the browser without storing sensitive personal identifiers on the server.

---

## Project Structure

```text
├── .env.example                 # Environment variable template
├── index.html                   # HTML entry point with metadata & fonts
├── metadata.json                # Application manifest
├── package.json                 # Dependencies & npm scripts
├── server.ts                    # Express server + API routes + Vite middleware
├── server/
│   ├── data/
│   │   ├── schemesDataset.ts    # Expandable bilingual sample dataset of 16 real schemes
│   │   └── states.ts            # All 28 States and 8 Union Territories (EN/HI)
│   ├── models/
│   │   └── SchemeModel.ts       # Mongoose schema & MongoDB/sample-store repository
│   ├── services/
│   │   ├── eligibilityService.ts# Transparent rule-matching engine
│   │   └── geminiService.ts     # Server-side @google/genai AI assistant service
│   └── types/
│       └── scheme.ts            # Shared backend TypeScript types
└── src/
    ├── App.tsx                  # Root application layout & state
    ├── index.css                # Tailwind CSS & typography configuration
    ├── main.tsx                 # React entry point
    ├── i18n/
    │   └── translations.ts      # Complete EN/HI dictionary
    ├── types/
    │   └── index.ts             # Frontend TypeScript types
    ├── utils/
    │   └── url.ts               # Safe external URL & INR formatting helpers
    └── components/
        ├── AiChatbot.tsx        # AI Government Scheme Assistant UI
        ├── CategoryBrowser.tsx  # Category grid with scheme counts
        ├── DashboardSummary.tsx # Citizen Desk (saved schemes & local profile)
        ├── EditorialImage.tsx   # Image container with graceful fallback
        ├── EligibilityFinder.tsx# Citizen input form & matched results
        ├── Footer.tsx           # Official portal directory & disclaimer
        ├── HomePage.tsx         # Landing page
        ├── Navbar.tsx           # Header navigation & EN/HI utility ribbon
        ├── SchemeCard.tsx       # Reusable scheme summary card
        ├── SchemeCatalog.tsx    # Searchable & filterable scheme directory
        └── SchemeDetailView.tsx # Full scheme breakdown & official link
```

---

## Backend API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Returns server status, active storage mode, and AI availability |
| `GET` | `/api/states` | Returns all 36 Indian States & UTs in English and Hindi |
| `GET` | `/api/schemes` | Filters schemes by `search`, `category`, `state`, `occupation`, and `level` |
| `GET` | `/api/schemes/:id` | Returns complete bilingual details for a specific scheme |
| `POST` | `/api/schemes/match` | Evaluates citizen eligibility profile against scheme rules |
| `POST` | `/api/chat` | Sends citizen questions to the server-side Gemini AI assistant |

---

## Environment Variables

Copy `.env.example` to `.env` and configure:

- `GEMINI_API_KEY`: Required for the AI Government Scheme Assistant (`/api/chat`).
- `MONGODB_URI` *(Optional)*: MongoDB connection string. If omitted, the backend automatically uses the built-in expandable sample dataset.
- `PORT` *(Optional)*: Server port (defaults to `3000`).

---

## Running Locally

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment variables** in `.env` (or Settings > Secrets).
3. **Start the development server** (runs Express + Vite on port 3000):
   ```bash
   npm run dev
   ```
4. **Type-check and build for production**:
   ```bash
   npm run lint
   npm run build
   ```
5. **Run the production build**:
   ```bash
   NODE_ENV=production npm start
   ```

---

## Deployment

1. Provision a Node.js hosting environment (e.g., Google Cloud Run, Render, Railway) and optionally a MongoDB Atlas cluster.
2. Set `GEMINI_API_KEY` (and `MONGODB_URI` if using MongoDB) in your platform's secret manager.
3. Run `npm run build` during the build step and `NODE_ENV=production node server.ts` (or `npx tsx server.ts`) as the start command on port `3000`.
