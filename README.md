# Is it a button?

An early experiment: a small TensorFlow.js model that looks at a screenshot of
an HTML element and guesses whether it _looks_ like a button or a text link.
The idea is to use it as a Lighthouse accessibility audit that spots an `<a>`
styled as a `<button>`.
[Read the background](https://paul.kinlan.me/button-and-link-scraping-for-ml-training/).

Everything runs in the browser. Images you drop on the page are classified
locally and never uploaded.

## How it works

- `index.html` loads TensorFlow.js 4 from jsDelivr as a classic script (the `tf`
  global) and then the app module.
- `src/` is a small [Preact](https://preactjs.com/) + TypeScript app built by
  [Vite](https://vite.dev/).
  - `src/components/FileDrop.tsx` is the drop zone and file picker. Drag and
    drop comes from the `<file-drop>` custom element, loaded on demand from
    esm.sh; the plain file input keeps working if that fails.
  - `src/components/TensorFlow.tsx` loads the model and shows the results.
  - `src/lib/classify.ts` scales each image to 256×256 greyscale, runs the
    model, and picks the highest-scoring class.
- `public/` is copied to the site root as-is. `public/model/` holds the
  converted Keras model: `model.json` plus four weight shards (about 14 MB).
- `wrangler.jsonc` deploys the built `dist/` directory with
  [Cloudflare Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/).
  There is no Worker script and no server-side code.

## Develop

You need Node.js 22 or newer.

```sh
npm install
npm run dev        # Vite dev server with hot reload
```

| Command             | What it does                                              |
| ------------------- | --------------------------------------------------------- |
| `npm run dev`       | Vite dev server                                           |
| `npm run typecheck` | `tsc --noEmit`                                            |
| `npm test`          | Vitest unit and component tests                           |
| `npm run build`     | Production build into `dist/`                             |
| `npm run preview`   | Build, then serve `dist/` locally with `wrangler dev`     |
| `npm run check`     | Typecheck, test, build, and `wrangler deploy --dry-run`   |
| `npm run deploy`    | Build, then `wrangler deploy`                             |

The tests drive the classifier with a fake `tf`, so they need neither a GPU nor
network access. They also check that every weight shard named in
`public/model/model.json` is present and the right size.

If `wrangler dev` says the configured compatibility date is newer than its
bundled runtime supports, update Wrangler (`npm install --save-dev
wrangler@latest`) or pass an older date for that one run, for example
`npx wrangler dev --compatibility-date 2026-11-11`.

## Deploy

```sh
npx wrangler login   # once
npm run deploy
```

This publishes the Worker `is-it-a-button-web-app` to your account's
`workers.dev` subdomain. To check the package without deploying, run
`npx wrangler deploy --dry-run` after `npm run build`.

## License

Apache-2.0. See [LICENSE](LICENSE).
