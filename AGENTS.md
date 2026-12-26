# Kostos fork with receipt scanning

An unofficial, public fork of [shynewt/kostos](https://github.com/shynewt/kostos). It adds on-device receipt scanning to the
expense form. See `README.md` for versions and `docs/` for the original documentation.

## Rules

- **This repo is public.** Never commit receipts, photos, raw OCR exports, card digits, real addresses, names or private
  hostnames. Tests use made-up receipts. Check that the commit author is a GitHub no-reply address.
- **Publishing a GitHub release puts it live** without further approval. Only publish when asked, after testing.
  Pushing to a branch builds nothing.
- Work on a branch, not on `main`.
- Keep our code in separate files where possible, and changes to original files small, so that merging new Kostos
  releases stays easy. Follow the style of the surrounding code.
- Don't change how expenses are stored or synced. Going back to the original image must always work.
- Photos are read on the phone and never uploaded. Everything OCR needs is served by our own server.
- The two Cloudflare workflows (`release.yml`, `release-legacy.yml`) and the test for them were deleted on purpose. If merging
  a new Kostos release brings them back, delete them again.
- The Docker image is built for x86 (`linux/amd64`) only, to keep releases fast.

## Versions

Kostos's major and minor number, with a patch number from 100 up: `v3.7.101` is based on Kostos 3.7. For each release, add a
dated row to "Changes from the original" in `README.md`.

With the first release that changes the app, point `SOURCE_URL` in `src/lib/components/site/links.ts` to this fork.

To bring in a new Kostos release, on a branch:

```sh
git remote add upstream https://github.com/shynewt/kostos.git   # once
git fetch upstream --tags
git merge v3.8.0   # the release to merge
```

## Checks

`npm run check` and `npm test`. For browser tests, run `npm run build`, then `npm run test:e2e`.
