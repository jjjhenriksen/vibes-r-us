# Vibes-R-Us

A full-screen notification scheduler and printer queue display for shared workshop screens. Create recurring or date-specific text and image alerts, start countdowns, or monitor sticker and 3D print queues backed by Google Sheets.

## Run locally

Use Node.js 24 LTS and npm. Start from the unbranded defaults; no live Sheets or cloud accounts are required.

```sh
npm ci
npm run build
npm run db:local
npm run api
```

In a second terminal, run `npm run dev` and open <http://127.0.0.1:5174>. The local preview uses a development-only identity and local D1/R2 bindings. Run `npm test` and `npm run validate` to check the code and packaged Worker. With the local API running, `npm run test:api` exercises schedule storage and delivery.

## Use the display

- Open **Manage** to create and edit a reminder, countdown, or image alert. Choose **Save & schedule** or **Show now**. A scheduled alert uses the device’s local clock; the page must stay open and the device awake. It cannot appear over other apps.
- Switch between both printer queues or a single printer. The queues start disconnected. To connect one, paste a Sheet link in **Manage**, expand **Match the Sheet**, and set its tab, range, headers, and status labels. See the [operator guide](docs/lab-handoff.md).
- Choose **Monthly rotation** or pin a theme in **Manage → Display appearance**. See the [theme calendar and local browser demos](docs/display-themes.md).
- Use **Full screen** to fill the display. Press Escape or choose **Dismiss** to close an alert. The browser may require a click before sound or full screen works.

## Deploy

`npm run build` creates a Worker at `dist/server/index.js`. See the [deployment guide](docs/deployment.md) for trusted authentication, storage, optional branding, queue integration and opt-in hosting metadata. The public build does not bundle any client logo, live Sheet details, or client hosting identity.

[Power Automate design notes](docs/power-automate.md) describe a possible separate cloud messaging integration. The app does not deploy a flow.

## License

Vibes-R-Us code and documentation are [MIT licensed](LICENSE). Third-party dependencies retain their own licenses. Client-supplied names, logos, trademarks, and other assets are not covered by the MIT license, and the license does not imply endorsement by any deployment operator.
