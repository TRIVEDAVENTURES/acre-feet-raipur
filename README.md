# ACRE & FEET – RAIPUR

Mobile-first property marketplace and local realty desk for Raipur, Chhattisgarh.

## Public marketplace
- Responsive ACRE & FEET forest-green and gold brand system, inspired by the supplied circular leaf-and-land logo.
- Mobile-first navigation, property discovery/search, category and locality shortcuts.
- Published inventory section reads only properties with `status='published'` from `GET /api/properties`.
- Buyer requirement and owner property submission forms.
- Call and WhatsApp handoff to +91 83193 41274.
- No sample or invented property listings are presented as real inventory.

## Admin and API
- Node/Express API is deployed as the separate `acre-feet-raipur-api` Render web service.
- PostgreSQL-backed properties, buyer enquiries and owner submissions.
- Private admin at `/admin`: property create/edit/delete, draft/published/sold/archived states, featured flag, enquiry status and owner-submission review.
- Admin secrets are server-side environment variables; never commit credentials.
- Database schema: `schema.sql`.

## Deployment
- Public static site: `acre-feet-raipur` on Render, branch `main`, publish path `.`.
- API web service: `acre-feet-raipur-api` on Render, Node start command `npm start`.
- Required API environment variables: `DATABASE_URL`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `NODE_ENV`, `ALLOWED_ORIGIN`.
- The frontend sends forms to `https://acre-feet-raipur-api.onrender.com`.

## Operational checks still required
- Confirm live API health/database connectivity and test a real buyer enquiry end-to-end.
- Confirm `ALLOWED_ORIGIN` equals the exact public site origin.
- Add real property records through `/admin`; publish only after internal verification.
- Add property image storage/upload if owners need to upload photos directly (currently admin accepts image URLs).
- The uploaded full-resolution logo artwork is represented in the header by a compact vector emblem; the original raster artwork still needs to be placed in the repository's public assets to use it pixel-for-pixel.
