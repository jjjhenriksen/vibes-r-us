# Contributing

Use Conventional Commits: `type(scope): description`.

- `feat`: user-facing functionality
- `fix`: behavior corrections
- `test`: verification changes
- `docs`: documentation
- `chore`: tooling and configuration
- `refactor`: internal changes that preserve behavior

Keep each commit focused on one feature or fix. Example: `fix(notifications): preserve other schedules when adding an event`.

Before pushing, run:

```
npm ci
npm run build
npm test
npm run validate
```

Build before tests on a fresh checkout: the API tests import the generated page module.

For API changes, also apply local migrations and run `npm run test:api` against a local API server. Never target production with test fixtures. Keep credentials in ignored `.dev.vars` locally and in Site secrets for hosting. Do not commit private keys, generated builds, local databases, test screenshots or temporary files.

Existing applied migrations and their metadata are immutable. Append new migrations for schema changes.
