# Unified Travel

A responsive travel search and planning application. Search live supplier bus and flight inventory, compare returned itineraries, save journeys and plan trips.

## Live data and coverage

Search results come exclusively from the configured TBO supplier. There is no demo fallback. Existing demo journeys are hidden without deleting stored account data.

- **Buses** use the [TBO Bus API](https://apidoc.tektravels.com/Bus/Default.aspx) city list and live search. The location picker also searches 558,036 GeoNames populated-place records in India, including villages and distinct same-name locations. A bus search returns results only when the selected places match supplier cities. Routes, seats, fares and boarding points depend on supplier coverage.
- **Flights** use the [TBO Air API](https://apidoc.tektravels.com/flight/) with a worldwide IATA airport catalog. Domestic and international one-way searches support connecting flights. Results are limited to supplier offers in INR, economy, and up to nine adults. Each return or multi-city leg is searched separately.
- **Trains** remain unavailable. The [IRCTC TIES policy](https://contents.irctc.co.in/en/TIES_Policy.pdf) requires approval, an agreement and charges. The approved technical specification and credentials are needed to implement live rail queries.

The supplier must return the requested inventory. No service guarantees coverage of every Indian village or every international route. Times are interpreted in airport time zones. Distances shown on maps are straight-line estimates. Prices and seats can change after search. Booking and ticket issuance are unavailable.

## Activate live bus and flight search

Obtain TBO API approval and production credentials. Set these server-only variables in Netlify Functions and deploy.

```text
TBO_ENABLED=true
TBO_USERNAME=your_api_username
TBO_PASSWORD=your_api_password
TBO_SERVER_IP=your_supplier_approved_public_server_ip
DATABASE_URL=your_pooled_postgres_connection
```

Run the database migration. Production search uses database-backed per-client and global rate limits. Confirm TBO's IP allowlisting requirements. Netlify's ordinary outbound IPs may change, so a supplier-approved fixed egress arrangement may be necessary. Keep credentials in server environment variables. Live inventory has not been verified without approved credentials.

## Location catalog attribution

Airport metadata is derived from [mwgg/Airports](https://github.com/mwgg/Airports), distributed under the MIT license in `data/AIRPORTS-LICENSE.txt`. Indian populated-place coordinates are derived from [GeoNames](https://www.geonames.org/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The catalogs have been filtered, reduced and compressed. They supply location metadata only and never transport fares or schedules.

To rebuild them from the upstream files, run

```sh
python scripts/build-location-catalog.py --airports airports.json --india IN.zip --admin admin1CodesASCII.txt
```

## Features

- Bus and flight location autocomplete, one-way, return and multi-city searches, filters and sorting.
- Side-by-side comparisons, map previews, calendar downloads, saved journeys and trip plans.
- Guest data on the current device. With PostgreSQL configured, accounts, optional Google/GitHub sign-in, session revocation and profiles are available.
- Moderated reviews, feedback, admin roles and announcements.
- Stripe and Razorpay server-side adapters are available for future authorized booking integrations.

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
- Set `WEATHER_ENDPOINT` to a licensed Open-Meteo-compatible forecast endpoint and optionally `WEATHER_API_KEY`. Check the provider's commercial terms before enabling it. Weather is fetched only on request.
- Stripe and Razorpay keys are server-only. Webhook routes are `/api/webhooks/stripe` and `/api/webhooks/razorpay`. Gateway adapters must receive a server-verified quote from an authorized transport provider before creating an order.

## Validation

```sh
npm test
npm run build
```

Tests cover location catalogs, supplier response mapping, time zones, filters, fare totals and validation. A production deployment also needs database/OAuth integration testing, security review, licensed data contracts and load testing.

## Operations and privacy

Passwords use salted scrypt. Sessions use random tokens stored as hashes, secure HTTP-only cookies in production, same-origin mutation checks and database-backed authentication rate limits. OAuth uses state and PKCE. User input is validated and SQL is parameterized. Shared links contain the selected data in the URL fragment, so share them only with intended recipients. Trip sharing omits notes and expense entries.

Use managed PostgreSQL backups with point-in-time recovery and test restores. Restrict database access and rotate secrets. Set retention and deletion policies for accounts, sessions, analytics, rate-limit rows and reviews before public launch. In-app reminders require the app to be open. Email verification, background push, account deletion, additional operator status adapters and automated retention jobs remain deployment work.

Map tiles are requested from OpenStreetMap only when a route map is opened. Review its tile usage policy for production traffic. Destination photography is sourced from Unsplash and stored locally for fast loading. Image identifiers are recorded in `public/images/CREDITS.md`.
