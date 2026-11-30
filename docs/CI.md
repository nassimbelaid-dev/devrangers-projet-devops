# CI Pipeline

## Local checks

Before committing, run:

```bash
pnpm check
```

This runs the following checks locally:

- **ESLint** – checks for code issues.
- **TypeScript** – checks types (`tsc --noEmit`).
- **Prettier** – verifies formatting and offers to apply fixes if needed.
- **Prisma validation** – validates the Prisma schema.

If formatting fails, the script can offer to fix the files automatically.

## GitHub Actions

The CI pipeline runs automatically when changes are pushed to `master-stable`. It can also be triggered manually from GitHub Actions.

Currently, the pipeline consists of two parallel jobs:

### Quality checks

- Installs dependencies.
- Generates the Prisma Client.
- Runs ESLint, TypeScript, Prettier and Prisma validation.

### Database tests

- Installs dependencies and generates Prisma Client.
- Starts PostgreSQL using Docker Compose.
- Creates the dedicated test database.
- Runs the existing database test suite.
- Stops the database and cleans up.

Both jobs must succeed for the pipeline to be considered successful.

## Workflow

Developers are encouraged to run `pnpm check` locally before committing. GitHub Actions independently verifies the checks and database tests after pushing.

The CI currently does not include Playwright E2E tests or Docker image publishing.
