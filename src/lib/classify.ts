/**
 * The slice of the TensorFlow.js API this app uses.
 *
 * TensorFlow.js is loaded as a classic script from index.html and exposed as
 * the `tf` global, so these types describe that global rather than an npm
 * dependency. Keeping the surface this small is what lets the tests drive the
 * classifier with a fake.
 */
export interface TfTensor {
  div(divisor: TfTensor): TfTensor;
  expandDims(axis: number): TfTensor;
  softmax(): TfTensor;
  data(): Promise<ArrayLike<number>>;
}

export interface TfLayersModel {
  predict(input: TfTensor): TfTensor;
}

export interface TfGlobal {
  tidy<T>(fn: () => T): T;
  scalar(value: number): TfTensor;
  dispose(tensors: TfTensor[]): void;
  loadLayersModel(url: string): Promise<TfLayersModel>;
  browser: {
    fromPixels(pixels: ImageData, numChannels?: number): TfTensor;
  };
}

/** Returns the `tf` global, or undefined when the CDN script did not load. */
export function getTf(): TfGlobal | undefined {
  return (globalThis as { tf?: TfGlobal }).tf;
}

export type Prediction = {
  classname: string;
  score: number;
};

export const CLASSES: Record<number, string> = {
  0: "Button",
  1: "Text Link",
};

/** Model input size in pixels. The model was trained on 256x256 greyscale. */
export const INPUT_SIZE = 256;

/** Picks the highest-scoring class from the model's softmax output. */
export function topPrediction(scores: ArrayLike<number>): Prediction {
  const values = Array.from(scores);
  const max = Math.max(...values);
  const maxIdx = values.indexOf(max);
  return { classname: CLASSES[maxIdx] ?? `Class ${maxIdx}`, score: max };
}

/** Runs the model over one INPUT_SIZE x INPUT_SIZE frame of pixels. */
export async function classifyPixels(
  tf: TfGlobal,
  model: TfLayersModel,
  pixels: ImageData,
): Promise<Prediction> {
  const normalizedData = tf.tidy(() => {
    // Single channel: the model was trained on greyscale.
    const tensor = tf.browser.fromPixels(pixels, 1);
    const offset = tf.scalar(255.0);
    const normalized = tensor.div(offset);
    // Add a batch dimension.
    return normalized.expandDims(0);
  });

  const predTensor = model.predict(normalizedData);
  const predSoftmax = predTensor.softmax();
  try {
    return topPrediction(await predSoftmax.data());
  } finally {
    // Free the intermediates. Without this every classification leaks GPU
    // memory for the lifetime of the page.
    tf.dispose([normalizedData, predTensor, predSoftmax]);
  }
}

/** Decodes an image URL, scales it to the model input, and classifies it. */
export function classifyImage(
  tf: TfGlobal,
  model: TfLayersModel,
  fileUrl: string,
): Promise<Prediction> {
  return new Promise<Prediction>((resolve, reject) => {
    const canvas = document.createElement("canvas");
    const img = document.createElement("img");

    img.onerror = () => reject(new Error(`Could not decode image: ${fileUrl}`));
    img.onload = () => {
      try {
        canvas.width = INPUT_SIZE;
        canvas.height = INPUT_SIZE;

        const context = canvas.getContext("2d");
        if (!context) throw new Error("Could not get a 2D canvas context");
        context.drawImage(img, 0, 0, INPUT_SIZE, INPUT_SIZE);

        const pixels = context.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE);
        classifyPixels(tf, model, pixels).then(resolve, reject);
      } catch (err) {
        reject(err);
      }
    };

    img.src = fileUrl;
  });
}
