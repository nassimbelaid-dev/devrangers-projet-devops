# CD – Continuous Deployment

## Overview

The frontend is containerized with Docker, published to Docker Hub, and automatically deployed to Render through GitHub Actions.

- **Production website:** [Scientific Committee](https://devrangers-comite-scientifique.onrender.com/)
- **Docker Hub:** [hadjer1880/comite_scientifique_frontend](https://hub.docker.com/r/hadjer1880/comite_scientifique_frontend)

## Implementation

### 1. Docker

Created a multi-stage `Dockerfile` for the Next.js application.

- Uses Node.js 22 and pnpm 10.8.1.
- Installs dependencies using `pnpm install --frozen-lockfile`.
- Builds the application using `pnpm build`.
- Uses Next.js standalone output to produce a lightweight production image.
- Copies the standalone server, static assets and public directory into the final image.
- Runs the application as a non-root user.
- Exposes port `10000` and listens on `0.0.0.0` for Render.

Added `.dockerignore` to exclude dependencies, build artifacts, Git files, environment files, test reports and documentation from the build context.

The image was built and tested locally before publication.

### 2. Docker Hub

Created a public repository:

`hadjer1880/comite_scientifique_frontend`

The image is built for `linux/amd64` and published with two tags:

- `latest`: Most recently published image.
- Git commit SHA: Identifies the exact source revision used to build the image.

### 3. Render Deployment

Created an image-backed Render Web Service using the public Docker Hub image.

- Configured the production service to run on port `10000`.
- Configured `BASE_URL` with the public Render URL.
- Connected the service to the published Docker image.
- Used a Render Deploy Hook to trigger subsequent deployments.

The initial deployment was performed manually. Subsequent deployments are automated through GitHub Actions.

### 4. GitHub Actions – CI/CD

Extended the existing CI workflow with a `build-and-deploy` job.

**Quality job:**
- ESLint
- TypeScript type checking
- Prettier formatting checks

**Build and deployment job:**

Runs only after successful quality checks and on pushes to the configured deployment branches.

1. Checks out the repository.
2. Sets up Docker Buildx.
3. Authenticates with Docker Hub using GitHub Actions secrets.
4. Builds the Docker image for `linux/amd64`.
5. Passes the production `BASE_URL` as a build argument.
6. Publishes the `latest` and Git SHA image tags.
7. Triggers Render deployment through its Deploy Hook, specifying the newly published image.

GitHub Actions caching is enabled to reduce unnecessary build work.

Docker Hub credentials and the Render Deploy Hook URL are stored as GitHub Actions secrets. Non-sensitive configuration is stored as repository variables.

### 5. Workflow Triggers

**Current configuration:**

| Event | Branches | Behavior |
|---|---|---|
| Push | `cd-setup` | Quality checks + deployment |
| Push | `frontend-static`, `main` | Quality checks + deployment |
| Pull request | `frontend-static`, `main` | Quality checks only |
| Manual dispatch | Any eligible branch | Workflow can be started manually |

The `cd-setup` push trigger is temporary and was added to test the complete CD pipeline independently, without waiting for a pull request to be merged.

Pull request checks are intended for integration branches (`main` or `master-stable`), rather than the temporary implementation branch.

**Future branch configuration:**
- Remove `cd-setup` from deployment triggers after integration.
- Keep deployment on pushes to the official production branch(es).
- Run quality checks on pull requests targeting `main` or `master-stable`, depending on the final integration strategy.
- Pull requests must not publish Docker images or trigger production deployments.

Note: GitHub Actions' `pull_request.branches` filter refers to the PR's target (base) branch.

### Deployment Flow

A push to a configured deployment branch triggers:

1. Quality checks.
2. Docker image build.
3. Docker Hub publication.
4. Render deployment.

A failed quality job prevents the deployment job from running.

## Future Work

The initial implementation was developed and tested on the `cd-setup` branch using the frontend-only version of the application.

It will be merged into `frontend-static` and subsequently adapted for the backend version.

Future backend integration will include Prisma Client generation, PostgreSQL configuration, database testing and production migrations.
