# GIC Service deployments

[Production website](https://gic-service.akedesign2556.workers.dev/) · [Dashboard](https://gic-service.akedesign2556.workers.dev/dashboard)

The [GitHub Actions workflow](.github/workflows/deploy.yml) builds and tests pushes to `main` before deploying the `gic-service` Worker. The [Wrangler configuration](wrangler.jsonc) defines the static assets, D1 database and R2 bucket.

## Preview

Use the [GIC Service preview](https://gic-service-preview-ake.akedesign.chatgpt.site/) for testing changes. The preview stores test data in the browser.
