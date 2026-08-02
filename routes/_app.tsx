import type { PageProps } from "fresh";

/**
 * Document shell.
 *
 * Fresh 1 let a route render its own <body> and used <Head> to inject into
 * the document. Fresh 2 renders routes into this shell instead, so the
 * document-level tags (title, viewport, stylesheet, and the TensorFlow.js
 * script the classifier reads off `globalThis.tf`) live here once.
 */
export default function App({ Component }: PageProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Is it a button?</title>
        <link rel="icon" href="/favicon.ico" />
        <link rel="stylesheet" href="/style.css" />
        {/* TensorFlow.js is loaded from the CDN as a classic script and used
            via the `tf` global by components/TensorFlow.tsx. Pinned to a major
            rather than @latest so a breaking release can't silently change
            inference behaviour. */}
        <script src="https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4/dist/tf.min.js"></script>
      </head>
      <body>
        <Component />
      </body>
    </html>
  );
}
