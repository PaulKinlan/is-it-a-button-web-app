import { useEffect, useState } from "preact/hooks";

/** TensorFlow.js is loaded as a classic script in routes/_app.tsx. */
// deno-lint-ignore no-explicit-any
declare const tf: any;

type Prediction = {
  classname: string;
  score: number;
};

type PredictionResult = {
  prediction: Prediction;
  fileUrl: string;
};

const CLASSES: Record<number, string> = {
  0: "Button",
  1: "Text Link",
};

/** Model input size in pixels. The model was trained on 256x256 greyscale. */
const INPUT_SIZE = 256;

// deno-lint-ignore no-explicit-any
function analyse(fileUrl: string, model: any): Promise<Prediction> {
  return new Promise<Prediction>((resolve, reject) => {
    const canvas = document.createElement("canvas");
    const img = document.createElement("img");

    img.onerror = () => reject(new Error(`Could not decode image: ${fileUrl}`));
    img.onload = async () => {
      try {
        canvas.width = INPUT_SIZE;
        canvas.height = INPUT_SIZE;

        const context = canvas.getContext("2d");
        if (!context) throw new Error("Could not get a 2D canvas context");
        context.drawImage(img, 0, 0, INPUT_SIZE, INPUT_SIZE);

        const normalizedData = tf.tidy(() => {
          const imgData = context.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE);
          // Single channel: the model was trained on greyscale.
          const tensor = tf.browser.fromPixels(imgData, 1);
          const offset = tf.scalar(255.0);
          const normalized = tensor.div(offset);
          // Add a batch dimension.
          return normalized.expandDims(0);
        });

        const predTensor = model.predict(normalizedData);
        const predSoftmax = predTensor.softmax();
        const data = await predSoftmax.data();

        // Free the intermediates. Without this every classification leaks
        // GPU memory for the lifetime of the page.
        tf.dispose([normalizedData, predTensor, predSoftmax]);

        const scores = Array.from(data as Float32Array);
        const max = Math.max(...scores);
        const maxIdx = scores.indexOf(max);

        resolve({ classname: CLASSES[maxIdx] ?? `Class ${maxIdx}`, score: max });
      } catch (err) {
        reject(err);
      }
    };

    img.src = fileUrl;
  });
}

function Predictions({ results }: { results: PredictionResult[] }) {
  return (
    <table>
      <thead>
        <tr>
          <th>Image</th>
          <th>Prediction</th>
          <th>Confidence</th>
        </tr>
      </thead>
      <tbody>
        {results.map(({ prediction, fileUrl }) => (
          <tr key={fileUrl}>
            <td>
              <img src={fileUrl} alt="" width={96} />
            </td>
            <td>{prediction.classname}</td>
            <td>{(prediction.score * 100).toFixed(2)}%</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

interface TensorFlowProps {
  url: string;
  files: File[];
}

export function TensorFlow({ url, files }: TensorFlowProps) {
  // deno-lint-ignore no-explicit-any
  const [model, setModel] = useState<any>(null);
  const [results, setResults] = useState<PredictionResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Load the model once per URL. The original passed an async function
  // straight to useEffect, which returns a Promise where Preact expects a
  // cleanup function, so the effect could never clean up after itself.
  useEffect(() => {
    let cancelled = false;
    setError(null);
    (async () => {
      try {
        if (typeof tf === "undefined") {
          throw new Error("TensorFlow.js did not load");
        }
        const loaded = await tf.loadLayersModel(url);
        if (!cancelled) setModel(loaded);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [url]);

  // Classify whenever a new set of files arrives. Guarded on the model being
  // ready: previously a drop before the model finished loading called
  // `model.predict` on undefined.
  useEffect(() => {
    if (!model || files.length === 0) return;
    let cancelled = false;
    const urls: string[] = [];

    (async () => {
      setBusy(true);
      setError(null);
      try {
        const next: PredictionResult[] = [];
        for (const file of files) {
          const fileUrl = URL.createObjectURL(file);
          urls.push(fileUrl);
          next.push({ prediction: await analyse(fileUrl, model), fileUrl });
        }
        if (!cancelled) setResults(next);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();

    return () => {
      cancelled = true;
      // Revoke on replacement/unmount rather than eagerly, so the thumbnails
      // still on screen keep rendering.
      for (const u of urls) URL.revokeObjectURL(u);
    };
  }, [files, model]);

  return (
    <div>
      <h2>Prediction</h2>
      {error
        ? <p class="warning">{error}</p>
        : model == null
        ? <p>Loading model…</p>
        : busy
        ? <p>Analysing…</p>
        : results
        ? <Predictions results={results} />
        : null}
    </div>
  );
}
