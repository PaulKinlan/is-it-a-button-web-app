import { describe, expect, it, vi } from "vitest";
import {
  CLASSES,
  classifyPixels,
  getTf,
  INPUT_SIZE,
  topPrediction,
} from "../src/lib/classify.ts";
import {
  fakeModel,
  fakeTensor,
  type FakeTensor,
  fakeTf,
  installTf,
} from "./fake-tf.ts";

const pixels = { width: INPUT_SIZE, height: INPUT_SIZE } as ImageData;

describe("topPrediction", () => {
  it("returns the highest scoring class", () => {
    expect(topPrediction([0.75, 0.25])).toEqual({
      classname: "Button",
      score: 0.75,
    });
    expect(topPrediction(Float32Array.from([0.125, 0.875]))).toEqual({
      classname: "Text Link",
      score: 0.875,
    });
  });

  it("labels a class the app does not know about rather than crashing", () => {
    expect(topPrediction([0, 0, 1]).classname).toBe("Class 2");
  });
});

describe("classifyPixels", () => {
  it("feeds the model one normalised greyscale batch", async () => {
    const model = fakeModel([0.25, 0.75]);
    const tf = fakeTf(model);

    const prediction = await classifyPixels(tf, model, pixels);

    expect(prediction).toEqual({ classname: "Text Link", score: 0.75 });
    // One channel (greyscale), scaled to 0..1, with a leading batch dimension.
    expect(tf.browser.fromPixels).toHaveBeenCalledWith(pixels, 1);
    expect(tf.scalar).toHaveBeenCalledWith(255);
    expect(model.predict).toHaveBeenCalledTimes(1);
    const input = vi.mocked(model.predict).mock.calls[0][0] as FakeTensor;
    expect(input.label).toBe("expandDims(pixels:1/255,0)");
  });

  it("disposes every intermediate tensor, even when reading scores fails", async () => {
    const model = fakeModel([1, 0]);
    const tf = fakeTf(model);
    await classifyPixels(tf, model, pixels);
    expect(tf.dispose).toHaveBeenCalledTimes(1);
    expect(tf.dispose.mock.calls[0][0]).toHaveLength(3);

    const failing = fakeTf();
    const broken = {
      predict: () => ({
        ...fakeTensor("prediction"),
        softmax: () => ({
          ...fakeTensor("softmax"),
          data: () => Promise.reject(new Error("backend lost")),
        }),
      }),
    };
    await expect(classifyPixels(failing, broken, pixels)).rejects.toThrow(
      "backend lost",
    );
    expect(failing.dispose).toHaveBeenCalledTimes(1);
  });
});

describe("getTf", () => {
  it("reports a missing CDN script as undefined", () => {
    installTf(undefined);
    expect(getTf()).toBeUndefined();
    const tf = fakeTf();
    installTf(tf);
    expect(getTf()).toBe(tf);
    installTf(undefined);
  });
});

describe("CLASSES", () => {
  it("names both model outputs", () => {
    expect(CLASSES).toEqual({ 0: "Button", 1: "Text Link" });
  });
});
