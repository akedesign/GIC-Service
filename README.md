# GIC Service

Company audit workflow web application — source snapshot v358.

## Run locally

```sh
python3 -m http.server 8000 --directory dist
```

Open http://localhost:8000. No build step is required.

## Included

- Application HTML, CSS, JavaScript, fonts and images in `dist/`
- Regression checks in `tests/`
- Customer and job lifecycle storage notes in `docs/`

## Storage

This version stores operational data in browser localStorage and IndexedDB. Customer records, uploaded documents, signatures and runtime history from a user's browser are **not included** in this repository. Multi-device database sync and Cloudflare Workers/D1 migration are not implemented yet.

Default local demo accounts are provided for testing; this browser-only authentication is not a production server security boundary.

Source: deployed Sites v358, commit `4cb58ca22123d4cc22344e64a488f9b059f1fa1a`.
