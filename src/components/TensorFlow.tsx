import { useEffect, useState } from "preact/hooks";
import {
  classifyImage,
  getTf,
  type Prediction,
  type TfGlobal,
  type TfLayersModel,
} from "../lib/classify.ts";

type PredictionResult = {
  prediction: Prediction;
  fileUrl: string;
};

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
  /** Overridable so tests can classify without decoding real images. */
  classify?: (
    tf: TfGlobal,
    model: TfLayersModel,
    fileUrl: string,
  ) => Promise<Prediction>;
}

export function TensorFlow(
  { url, files, classify = classifyImage }: TensorFlowProps,
) {
  const [model, setModel] = useState<TfLayersModel | null>(null);
  const [results, setResults] = useState<PredictionResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Load the model once per URL. The effect body is synchronous and returns a
  // cleanup function; the async work runs inside it so a late resolution after
  // unmount cannot set state.
  useEffect(() => {
    let cancelled = false;
    setError(null);
    (async () => {
      try {
        const tf = getTf();
        if (!tf) throw new Error("TensorFlow.js did not load");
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
  // ready so a drop before the model finishes loading waits for it.
  useEffect(() => {
    const tf = getTf();
    if (!tf || !model || files.length === 0) return;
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
          next.push({ prediction: await classify(tf, model, fileUrl), fileUrl });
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
  }, [files, model, classify]);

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
