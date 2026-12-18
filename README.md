# Unified Travel

A responsive multimodal discovery and trip-planning application. Search connected transport options, including a clearly labelled illustrative network and supported operator feeds. Compare connected itineraries, inspect routes on a map, save journeys and plan trips.

## What works

- Unified search, one-way/return/multi-city legs, autocomplete, location permission, flexible dates, mode/time/budget/duration/transfer filters and sorting.
- Connected journey calculation with local time zones, transfer buffers, estimated costs, distance and emissions.
- Side-by-side comparisons with configurable rows, best-value highlighting, share links and printing.
- Lazy-loaded OpenStreetMap route maps, destination guides, optional weather, calendar downloads, shareable plans, packing lists and expenses.
- Guest data on the current device. With PostgreSQL configured, email/password accounts, optional Google/GitHub sign-in, session revocation, profiles, saved travellers and preferences are available.
- Moderated reviews, feedback, admin roles, provider toggles, announcements and event analytics.
- A deterministic planning assistant works without credentials. An optional language model can select among validated demo candidates.
- Stripe and Razorpay server-side order and signature-verification adapters are provided for future authorized booking integrations.

## Important data boundaries

The demo network contains synthetic schedules, fares and emissions and is disabled by default. Set `ENABLE_DEMO_NETWORK=true` only for demonstrations. Operator results are labelled separately. Transport for London (TfL) journey planning and London line status are connected to the public API. FlixBus India timetable import is available as an opt-in build integration. Neither source provides seat inventory or a bookable quote here. Return and multi-city searches show each leg separately.

## Live Indian bus and flight search

The server includes a [TBO Universal Bus API](https://apidoc.tektravels.com/Bus/Default.aspx) and [Air API](https://apidoc.tektravels.com/flight/) search adapter. It authenticates with approved agency credentials, resolves bus city IDs, and requests supplier results. Bus results include reported seats, published fares and boarding points when supplied. Flight results currently cover direct domestic economy flights for mapped airports. Prices are search-time amounts in INR and must be revalidated before any booking. Inventory depends on the supplier agreement.

To activate, obtain API access and the applicable production approval from TBO. Set these server-only variables in Netlify Functions, then deploy.

```text
TBO_ENABLED=true
TBO_USERNAME=your_api_username
TBO_PASSWORD=your_api_password
TBO_SERVER_IP=your_supplier_approved_public_server_ip
DATABASE_URL=your_pooled_postgres_connection
```

Run the existing database migration. Production supplier searches use database-backed per-client and global rate limits. Confirm TBO's IP allowlisting requirements with TBO. Netlify's ordinary outbound IPs may change, so a supplier-approved fixed egress arrangement may be needed. Credentials and tokens must never be committed or exposed in browser variables. The adapter uses HTTPS endpoints and does not issue tickets. Live access has not been verified without an approved account.

## Indian Railways

For live train availability and fares, IRCTC provides the [Train Information Enquiry Service policy](https://contents.irctc.co.in/en/TIES_Policy.pdf). Its scheme requires approval, integration charges and an agreement. Booking has separate authorization requirements. No IRCTC credentials or private technical specification are included, so live Indian train search is currently unavailable. Obtain the approved TIES interface specification and test access to implement and verify the rail adapter. Public timetable data cannot establish current seat availability or reservation status.

## Transport sources

- **Transport for London** — London, King’s Cross, Victoria, Waterloo, Paddington, London Bridge and Heathrow searches use the [TfL Journey Planner API](https://api.tfl.gov.uk/swagger/docs/v1). London line status uses the same API. Fares, when supplied, are adult pay-as-you-go estimates in GBP. TfL attribution appears on results. The public endpoint worked without a key during testing. For higher usage, register with the [TfL API portal](https://api-portal.tfl.gov.uk/products) and set `TFL_APP_KEY` in Netlify’s server environment. Check TfL’s applicable terms and limits.
- **FlixBus India** — The publisher’s [GTFS timetable](https://gtfs.gis.flix.tech/gtfs_generic_india.zip) can be imported after confirming permission for your use. It covers direct buses near supported Indian cities, including pickup and drop-off stops. It contains schedules only, without live prices, seats or disruption information. Search with a budget excludes these results because the fare is unknown. Distances are straight-line estimates. Set `FLIX_GTFS_ENABLED=true` in Netlify build environment variables and redeploy to download the current feed at build time. Rebuild periodically to refresh it. The feed is generated locally and is excluded from Git. To test a local copy, set `FLIX_GTFS_FILE` to its ZIP path and run `npm run feeds`, then `npm run dev`. Production builds run the importer automatically. The public URL alone does not establish an open license.
- **Other sources** — [Delhi Open Transit Data](https://otd.delhi.gov.in/data/static/) publishes static transit datasets under its [terms](https://otd.delhi.gov.in/static/assets/terms-and-conditions.pdf). This source is not yet connected. Indian Railways feeds found in public catalogs are unofficial. Amadeus test access is limited and production access requires separate arrangements.

Operator endpoints can be unavailable or lack coverage. Searches retain demo results and report provider failures when possible. Admins can disable individual sources. GBP-to-INR conversion used for sorting and budget filtering is a fixed approximation, not a live exchange rate.

No real tickets are issued or payments collected. Authorized booking APIs, verified quotes, booking lifecycle persistence and payment checkout UI are required before selling tickets. Payment webhook endpoints verify signatures and record delivery hashes only. They never mark a booking confirmed. No provider credentials are included.

The preferred Python/FastAPI and Redis/Celery stack is represented here by a single Next.js server API and PostgreSQL to support a straightforward Netlify deployment. Provider interfaces in `lib/providers.ts`, `lib/live.ts`, `lib/payments.ts` and `lib/assistant.ts` isolate integrations. Add a separate worker or service when live providers require durable jobs.

## Local development

Use Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Guest search, comparison, planning and local storage work immediately.

For accounts and administration, start PostgreSQL and migrate:

```sh
docker compose up -d postgres
cp .env.example .env.local
```

Set `DATABASE_URL=postgresql://travel:local-development-only@localhost:5432/travel` in `.env.local`, then run:

```sh
npm run migrate
npm run dev
```

Register an account, then promote it using a trusted database console:

```sql
UPDATE users SET role = 'admin' WHERE email = 'your-admin-email@example.com';
```

Admin access is enforced server-side. The included Compose password is for local development only.

## Netlify deployment

1. Connect this GitHub repository to a new Netlify project.
2. Use Node 22 and build command `npm run build`. Netlify detects the Next.js runtime from the project.
3. Create a managed PostgreSQL database. Set `DATABASE_URL` and `APP_URL` to the exact HTTPS production origin in Netlify environment variables, including the Functions scope.
4. Run `npm run migrate` from a trusted machine with the production `DATABASE_URL`. This creates the schema without deleting existing data.
5. Deploy. Guest browsing works without a database. Accounts and admin functions require the database and migration.
6. Promote the first administrator using the SQL above.

Use a pooled connection string suitable for serverless deployments. Keep secrets in Netlify environment variables. Redeploy after changing runtime configuration.

## Optional integrations

- Google and GitHub OAuth use `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`, and `GITHUB_CLIENT_SECRET`. Register callback URLs `APP_URL/api/oauth/google` and `APP_URL/api/oauth/github`. Existing password accounts are never linked automatically. Google sign-in accepts authoritative Gmail or Workspace email identities.
- Password recovery uses `RESEND_API_KEY` and `EMAIL_FROM` with a verified sender domain. Reset links expire after 30 minutes and revoke existing sessions.
- Set `LLM_ENDPOINT` to an HTTPS OpenAI-compatible chat completions endpoint with `LLM_API_KEY` and `LLM_MODEL`. The model receives the query and a small list of demo candidates. Only a matching candidate ID is accepted. The offline planner remains available on failure.
- Set `WEATHER_ENDPOINT` to a licensed Open-Meteo-compatible forecast endpoint and optionally `WEATHER_API_KEY`. Check the provider's commercial terms before enabling it. Weather is fetched only on request.
- Stripe and Razorpay keys are server-only. Webhook routes are `/api/webhooks/stripe` and `/api/webhooks/razorpay`. Gateway adapters must receive a server-verified quote from an authorized transport provider before creating an order.

## Validation

```sh
npm test
npm run build
```

Tests cover multimodal routing, time zones, filters, fare totals, validation and disabled providers. A production deployment also needs database/OAuth integration testing, security review, licensed data contracts and load testing.

## Operations and privacy

Passwords use salted scrypt. Sessions use random tokens stored as hashes, secure HTTP-only cookies in production, same-origin mutation checks and database-backed authentication rate limits. OAuth uses state and PKCE. User input is validated and SQL is parameterized. Shared links contain the selected data in the URL fragment, so share them only with intended recipients. Trip sharing omits notes and expense entries.

Use managed PostgreSQL backups with point-in-time recovery and test restores. Restrict database access and rotate secrets. Set retention and deletion policies for accounts, sessions, analytics, rate-limit rows and reviews before public launch. In-app reminders require the app to be open. Email verification, background push, account deletion, additional operator status adapters and automated retention jobs remain deployment work.

Map tiles are requested from OpenStreetMap only when a route map is opened. Review its tile usage policy for production traffic. Destination photography is sourced from Unsplash and stored locally for fast loading. Image identifiers are recorded in `public/images/CREDITS.md`.
