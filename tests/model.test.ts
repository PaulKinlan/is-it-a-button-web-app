// @vitest-environment node
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CLASSES, INPUT_SIZE } from "../src/lib/classify.ts";

const publicDir = fileURLToPath(new URL("../public/", import.meta.url));

interface WeightSpec {
  name: string;
  shape: number[];
  dtype: string;
}

interface ModelJson {
  format: string;
  modelTopology: {
    model_config: {
      config: {
        layers: Array<{
          class_name: string;
          config: { batch_input_shape?: Array<number | null>; units?: number };
        }>;
      };
    };
  };
  weightsManifest: Array<{ paths: string[]; weights: WeightSpec[] }>;
}

const model = JSON.parse(
  readFileSync(`${publicDir}model/model.json`, "utf8"),
) as ModelJson;

describe("bundled TensorFlow.js model", () => {
  it("is a layers model whose input matches what the app feeds it", () => {
    expect(model.format).toBe("layers-model");
    const layers = model.modelTopology.model_config.config.layers;
    expect(layers[0].config.batch_input_shape).toEqual([
      null,
      INPUT_SIZE,
      INPUT_SIZE,
      1,
    ]);
    // One output per class label.
    expect(layers.at(-1)?.config.units).toBe(Object.keys(CLASSES).length);
  });

  it("ships every weight shard the manifest refers to, at full size", () => {
    for (const group of model.weightsManifest) {
      expect(group.paths.length).toBeGreaterThan(0);
      const shardBytes = group.paths.reduce(
        (total, path) => total + statSync(`${publicDir}model/${path}`).size,
        0,
      );
      const expectedBytes = group.weights.reduce((total, weight) => {
        expect(weight.dtype).toBe("float32");
        return total + 4 * weight.shape.reduce((a, b) => a * b, 1);
      }, 0);
      // A truncated or missing shard makes loadLayersModel() fail at runtime.
      expect(shardBytes).toBe(expectedBytes);
    }
  });

  it("keeps each shard under the 25 MiB Workers static asset limit", () => {
    for (const path of model.weightsManifest.flatMap((group) => group.paths)) {
      expect(statSync(`${publicDir}model/${path}`).size).toBeLessThan(
        25 * 1024 * 1024,
      );
    }
  });
});

describe("index.html", () => {
  const html = readFileSync(
    fileURLToPath(new URL("../index.html", import.meta.url)),
    "utf8",
  );

  it("loads TensorFlow.js before the app module", () => {
    const tfScript = html.indexOf(
      "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4/dist/tf.min.js",
    );
    const appScript = html.indexOf('type="module" src="/src/main.tsx"');
    expect(tfScript).toBeGreaterThan(-1);
    expect(appScript).toBeGreaterThan(tfScript);
    expect(html).toContain('<div id="app"></div>');
  });

  it("only references static files that exist in public/", () => {
    for (const [, path] of html.matchAll(/(?:href|src)="\/([^"]+)"/g)) {
      if (path.startsWith("src/")) continue;
      expect(statSync(`${publicDir}${path}`).isFile()).toBe(true);
    }
  });
});
