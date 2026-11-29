import { vi } from "vitest";
import type { TfGlobal, TfLayersModel, TfTensor } from "../src/lib/classify.ts";

export interface FakeTensor extends TfTensor {
  label: string;
}

/** A tensor that records how it was derived instead of holding numbers. */
export function fakeTensor(label: string, scores: number[] = []): FakeTensor {
  return {
    label,
    div: (divisor) => fakeTensor(`${label}/${(divisor as FakeTensor).label}`),
    expandDims: (axis) => fakeTensor(`expandDims(${label},${axis})`),
    softmax: () => fakeTensor(`softmax(${label})`, scores),
    data: () => Promise.resolve(Float32Array.from(scores)),
  };
}

export function fakeModel(scores: number[]): TfLayersModel {
  return {
    predict: vi.fn((input: TfTensor) =>
      fakeTensor(`predict(${(input as FakeTensor).label})`, scores)
    ),
  };
}

export function fakeTf(model: TfLayersModel = fakeModel([0.9, 0.1])) {
  const tidy: TfGlobal["tidy"] = (fn) => fn();
  const tf = {
    tidy,
    scalar: vi.fn((value: number) => fakeTensor(String(value))),
    dispose: vi.fn(),
    loadLayersModel: vi.fn((_url: string) => Promise.resolve(model)),
    browser: {
      fromPixels: vi.fn((_pixels: ImageData, numChannels?: number) =>
        fakeTensor(`pixels:${numChannels}`)
      ),
    },
  } satisfies TfGlobal;
  return tf;
}

export function installTf(tf: TfGlobal | undefined): void {
  (globalThis as { tf?: TfGlobal }).tf = tf;
}
