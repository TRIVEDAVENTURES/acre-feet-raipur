# ACRE & FEET – RAIPUR

Mobile-first land discovery website for Raipur, Chhattisgarh.

## Included
- Responsive branded landing page
- Location, property-type and land-size filters against illustrative sample cards
- Large land desk (1 acre+)
- Landowner enquiry form that prepares a WhatsApp message
- Mobile menu and WhatsApp enquiry links

## Required before public marketing
1. Set `WHATSAPP_NUMBER` in `app.js` to the verified business number in international digits-only format (India: 91 + 10 digits).
2. Replace sample listing cards with verified inventory only.
3. Replace sample photos with licensed, relevant property photography.
4. Add a privacy notice and consent wording.
5. Connect a secure backend/database and admin panel before presenting enquiries as saved records.

## Current limitations
This is a static frontend. It does not store leads in a database, authenticate admins, verify title/ownership, or provide live inventory. Enquiries are handed to WhatsApp after the user presses Send.

## Render static deployment
- Build command: `echo static`
- Publish directory: `.`
- Branch: `main`
