# Deploying Vibes-R-Us

## Run and authenticate the Worker

Build with `npm run build`, validate with `npm run validate`, and use `dist/server/index.js` as the Worker entry point. Provision a D1 database as `DB` and an R2 bucket as `IMAGES`. Apply the migrations in `drizzle/` before opening the site. The checked-in Wrangler configuration provisions local development bindings only; use your own deployment configuration and bindings for production.

**Do not expose this Worker directly on a public URL.** Its API trusts the `oai-authenticated-user-id` header. Put it behind an authenticated ingress that removes client-supplied identity headers, injects the verified user ID, and prevents direct access to the Worker. The Vite development proxy injects a test identity on loopback only; it is not a production authentication mechanism.

## Optional branding and hours

Put the deployment's public-facing branding JSON and PNG in the ignored `.deployment/` directory or keep them outside the checkout. Example `.deployment/brand.json`:

```json
{
  "venueName": "Example Workshop",
  "logo": "workshop-logo.png",
  "logoAlt": "Example Workshop",
  "accent": "#2854a3",
  "colors": [
    { "value": "#2854a3", "name": "Blue" },
    { "value": "#147858", "name": "Green" },
    { "value": "#67419b", "name": "Purple" },
    { "value": "#252730", "name": "Charcoal" }
  ],
  "queueNames": { "rolando": "Sticker station", "bambu": "3D station" },
  "schedule": {
    "timeZone": "America/New_York",
    "hours": { "weekdays": [1, 2, 3, 4, 5], "opens": "09:00", "closes": "17:00" }
  }
}
```

The file path is explicit: `VIBES_BRAND_FILE=.deployment/brand.json npm run build` (or set it for `npm run dev`). Every field is optional; a logo is relative to the JSON file, must be a PNG no larger than 512 KiB, and needs alt text (falls back to the venue name). The JSON config and logo are bundled into the public frontend, so **never put a secret in the branding file**. Use only assets you're allowed to distribute. The two historical queue IDs stay stable for saved settings and API compatibility. Weekdays are numbered 0–6 starting Sunday; hours are in the configured IANA time zone. Without a schedule, the 3D estimate uses the display’s local time zone and treats the shop as always open.

## Queue sources

Use the app's queue settings or supply Sheet configuration privately at runtime. See [the operator guide](lab-handoff.md) and [the example local settings](../.env.example). Use `PRINTER_QUEUE_` for the sticker queue and `BAMBU_QUEUE_` for the 3D queue, followed by `SHEET_ID`, `SHEET_URL`, `RANGE`, `COLUMNS`, `PUBLIC_READ`, `PUBLIC_QUERY`, `GOOGLE_CREDENTIALS`, or `ALLOWED_STATUSES` as appropriate. Both queues start disconnected unless configured. Store service account credentials as runtime secrets (ignored `.dev.vars` for local work), never in the build args or Git. Grant only the Google Sheet access needed; do not change a private Sheet to public to make it connect.

## Optional hosting manifest

The default build does not produce a hosting manifest. When repackaging for an existing hosting project, obtain its own manifest from the operator and opt in with `VIBES_HOSTING_MANIFEST=.deployment/hosting.json npm run build`. The file is copied to `dist/.openai/hosting.json`. Run validation with the same manifest environment variable to check the package against that input. Preserve the existing site identity, sharing rules, storage bindings, runtime configuration, and secrets separately. Running the build does not deploy anything.
