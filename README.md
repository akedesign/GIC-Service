# GIC Service

[Open GIC Service](https://gic-service.akedesign2556.workers.dev/) · [Dashboard](https://gic-service.akedesign2556.workers.dev/dashboard)

GIC Service manages the company’s audit workflow. The production application runs on Cloudflare Workers, with D1 for shared records and R2 for uploaded files. Pushes to `main` trigger the [Cloudflare deployment workflow](.github/workflows/deploy.yml).

## Run locally

Use Node.js 24 and run these commands from the repository root.

```sh
npm ci
npm run db:migrate:local
npm run dev
```

Open the local URL printed by Wrangler. See [deployment details](DEPLOYMENT.md).
