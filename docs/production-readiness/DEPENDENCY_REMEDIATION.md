# Dependency remediation — Phase 1

## Baseline finding

The branch-regression baseline recorded that `npm audit --omit=dev` failed on unresolved dependency advisories. Dependency remediation was performed in this active working branch; no framework-major upgrade was made.

## Changes

- Updated compatible development-tool ranges; the refreshed lockfile resolves `typescript-eslint` to `8.76.0`, Vite to `7.3.8`, and Vitest to `5.1.2`.
- Added an npm override pinning PostCSS to `8.5.35`.
- Refreshed the lockfile and restored clean-install reproducibility. An initial install issue involving the optional Tailwind WASM package and an out-of-sync lockfile was resolved by regenerating the lockfile and running `npm ci`.
- `npm audit fix --no-fund` completed successfully.

## Verification

- `npm audit --omit=dev` — **0 vulnerabilities**.
- `npm audit` — **0 vulnerabilities**.
- `npm run lint` — passed.
- `npx tsc --noEmit --pretty false` — passed.
- `npm test -- --reporter=dot` — **97 files / 687 tests passed**.
- `npm run build` — passed; generated all **85** static pages. The build emits a non-blocking warning that the Next.js ESLint plugin was not detected.

The audit results describe the current lockfile and package manifest in this working branch. They do not by themselves constitute production-readiness sign-off; see [`PHASE_1_REMEDIATION_STATUS.md`](./PHASE_1_REMEDIATION_STATUS.md) for remaining production blockers.
