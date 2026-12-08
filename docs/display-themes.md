# Display themes and browser demos

The public display switches themes automatically using the display’s local calendar, just like the reminder scheduler. No theme picker, saved preference, or page reload is needed. The public display shows seasonal decorations, not the calendar theme name.

- Jan–Apr: Fresh Build, Sticker Valentine, Slice of Luck, Poppy Circuit.
- May–Aug: Prism Lab, Tide Pool, Mission Control, Rubber Duck Debugging.
- Sep: Back to the Workbench. Oct: Halloween.
- Nov–Dec: Christmas runs November 1 through December 31. Fresh Build returns January 1.

The nine new themes follow the original holiday layout: garlands and small illustrations sit behind the queues, with a light palette for each month. There are no title banners, text taglines, or footer decorations. The decorations span both printers as one scene, while the queues stay separate and readable. A single-printer view uses the same artwork. Job order, status logic, and full-screen reminder colors are independent of the theme. **Pause background motion** stops the decorative animation; the browser’s reduced-motion preference is also respected. Halloween keeps its bunting, bats, and moon, with an illustrated pumpkin in the margin. Christmas keeps its lights and snow, with an illustrated ornament cluster in the same spot. Snow runs during Christmas unless motion is paused or the browser requests reduced motion.

## Reproduce the local browser demo

```sh
npm ci
npm run build
npx playwright-core install chromium
npm run test:e2e
```

The demo starts the built Worker against a fresh, loopback-only Wrangler database and object store. It substitutes fictional read-only printer rows and intentionally leaves the external Sheets connection disconnected. The other API operations go through the real local Worker. It checks automatic local-date rotation, paused/reduced motion, mobile layout, staff editor, scheduling, countdown and image alerts, idle-message persistence, and the disconnected Sheet view. No production configuration or credentials are used.

Set `VIBES_E2E_VIDEO_DIR=/absolute/path/to/output` to record WebM clips for the theme tour and staff workflows. The recordings use real motion and include fictional printer data, not actual lab records. Capture files are review artifacts, not application assets. To use an existing Chromium executable, set `VIBES_E2E_CHROMIUM=/path/to/chromium`; recordings still require `npx playwright-core install ffmpeg`.
