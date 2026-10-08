# Pop Studio website

Chapman-branded notifications with a visual editor, weekday and calendar-date schedules, image uploads, and full-screen notification mode.

## Using the website

Create a notification, choose Every day, Selected weekdays, or Specific calendar dates, then enter its time, and choose **Save & schedule**. Images automatically hide the title and message; the title is used only to identify the saved schedule. All text popups use the Bold style. The bell briefly rings when a text popup appears, respecting reduced-motion preferences. Selected weekdays repeat weekly; specific dates appear once at the chosen time on each date. Supported image formats are PNG, JPG, WebP, and GIF, up to 10 MB. Choose Fit entire image or Fill screen (crop).

Use **Show now** for an immediate alert, or **Notification mode** to keep your display ready for scheduled alerts. Press Escape or click Dismiss to close an alert. Schedules use your device's local time, and the page must stay open. Browsers cannot make a closed website display an alert, or automatically cover another app. Browser throttling or a sleeping device may prevent a scheduled alert; keep notification mode visible and your device awake.

Each signed-in visitor's schedules and uploaded images are stored separately. Delivery claims prevent the same occurrence from appearing in multiple open tabs or devices at once. The site begins private; no audience changes are made by this project.

## Development

```
npm ci
npm run db:local
npm test
npm run build
npm run api
```

In another terminal, `npm run dev` serves the editor at http://127.0.0.1:5174 and proxies local API calls. `npm run db:generate` creates schema migrations; migrations are inspected and included with source. `npm run test:api` checks schedule eligibility and duplicate prevention against the running local API. `npm run validate` validates the packaged Worker output. Publishing uses the Sites workflow and the existing project identity in `.openai/hosting.json`.

The frontend and API are packaged into a Worker; schedules use D1, and uploaded images use R2. The API requires the platform's authenticated user identity. Development-only identity forwarding lives in the Vite development proxy and is not included in the published Worker.

Chapman's logo is included unchanged from its [logo toolkit](https://brand.chapman.edu/logo-and-marks/). Colors follow its [official palette](https://brand.chapman.edu/colors/), and Arial is its [approved fallback typeface](https://brand.chapman.edu/typography/).
