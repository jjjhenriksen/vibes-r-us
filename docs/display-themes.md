# Display themes and browser demos

In **Manage → Display appearance**, choose **Monthly rotation** (the default for a new browser) or pin any theme, including Standard. The choice and optional Christmas snow are saved in that browser. Existing saved Standard, Halloween, and Christmas choices are treated as explicit selections; switch them to Monthly rotation to opt in. The rotation uses the display’s local date, just like the reminder scheduler.

- Jan–Apr: Fresh Build, Sticker Valentine, Slice of Luck, Poppy Circuit.
- May–Aug: Prism Lab, Tide Pool, Mission Control, Rubber Duck Debugging.
- Sep–Dec: Back to the Workbench, Halloween, Riso Night, Christmas.
- Christmas uses December 1–25. December 26–31 uses Standard.

The ten new themes bring illustrated characters, patterned backgrounds, coordinated queue surfaces, and decorative trim to the display. Job order, status logic, and full-screen reminder colors are independent of the theme. **Pause background motion** stops the decorative animation; the browser’s reduced-motion preference is also respected. The original Halloween artwork and Christmas snow still work.

## Reproduce the local browser demo

```sh
npm ci
npm run build
npx playwright-core install chromium
npm run test:e2e
```

The demo starts the built Worker against a fresh, loopback-only Wrangler database and object store. It substitutes fictional read-only printer rows and intentionally leaves the external Sheets connection disconnected. The other API operations go through the real local Worker. It checks theme switching, local-date rotation, paused/reduced motion, mobile layout, staff editor, scheduling, countdown and image alerts, idle-message persistence, and the disconnected Sheet view. No production configuration or credentials are used.

Set `VIBES_E2E_VIDEO_DIR=/absolute/path/to/output` to record WebM clips for the theme tour and staff workflows. The recordings use real motion and include fictional printer data, not actual lab records. Capture files are review artifacts, not application assets. To use an existing Chromium executable, set `VIBES_E2E_CHROMIUM=/path/to/chromium`; recordings still require `npx playwright-core install ffmpeg`.
