# ACRE & FEET – RAIPUR

Mobile-first land discovery website for Raipur, Chhattisgarh.

## Frontend
- Responsive branded landing page
- Conversion-led hero and buyer requirement form (name, mobile, location, property type, budget, timeline)
- Landowner submission form
- Location, property-type and land-size filters against illustrative sample cards
- Large land desk (1 acre+)
- WhatsApp enquiry handoff (number intentionally left blank for later configuration)
- Mobile menu

## Admin/API foundation added
- `/admin` private control-desk interface
- Property CRUD API with draft/published/sold/archived states and featured flag
- Enquiry inbox and status updates
- PostgreSQL schema in `schema.sql`
- Session-cookie admin login; credentials are server-side environment variables only

## Important deployment status
The existing Render service `acre-feet-raipur` is a **Static Site**. It will continue serving the public frontend and the new admin HTML/CSS/JS files, but it cannot run `server.js`. Therefore, the admin interface and API are **not live/connected yet**. Do not enter or publish real customer data until the backend is deployed and verified.

The backend is designed as a separate Node web service, leaving the current static website untouched. Before enabling it:
1. Provision a PostgreSQL database (Neon or another PostgreSQL provider) and run `schema.sql`.
2. Deploy this repository as a separate Node web service with build command `npm install` and start command `npm start`.
3. Set server-side environment variables: `DATABASE_URL`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `NODE_ENV=production`, and `ALLOWED_ORIGIN` (the exact public website origin).
4. Configure the frontend/API origin and test login, property create/edit/publish, and enquiry capture.
5. Use a strong unique admin password and session secret. Never put secrets in frontend files or commit them to GitHub.

## Data and listing integrity
- Existing sample listing cards are illustrative, not verified live inventory.
- Property images are currently entered as image URLs; no image upload/storage service is connected.
- The buyer and seller forms are wired for the API contract, but API_BASE_URL in app.js is intentionally blank until the backend is deployed. Until it is configured, forms explicitly warn that submissions are not saved.
- No title/ownership verification is implied.

## WhatsApp
Set `WHATSAPP_NUMBER` in `app.js` only when the business number is ready (India: 91 + 10 digits, digits only).

## Existing Render static deployment
- Build command: `echo static`
- Publish directory: `.`
- Branch: `main`
