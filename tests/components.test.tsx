import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/app.tsx";
import FileDrop from "../src/components/FileDrop.tsx";
import { TensorFlow } from "../src/components/TensorFlow.tsx";
import type { Prediction } from "../src/lib/classify.ts";
import { fakeModel, fakeTf, installTf } from "./fake-tf.ts";

let container: HTMLDivElement;

/** Lets pending promise callbacks and the effects they schedule settle. */
async function settle(): Promise<void> {
  for (let turn = 0; turn < 5; turn++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

function imageFile(name: string): File {
  return new File(["not really a png"], name, { type: "image/png" });
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
});

afterEach(() => {
  render(null, container);
  container.remove();
  installTf(undefined);
  vi.restoreAllMocks();
});

describe("<TensorFlow>", () => {
  it("explains when the TensorFlow.js script did not load", async () => {
    installTf(undefined);
    await act(() => {
      render(<TensorFlow url="/model/model.json" files={[]} />, container);
    });
    await settle();
    expect(container.querySelector(".warning")?.textContent).toBe(
      "TensorFlow.js did not load",
    );
  });

  it("shows a loading state, then loads the model from the given URL once", async () => {
    let finishLoading!: () => void;
    const model = fakeModel([1, 0]);
    const tf = fakeTf(model);
    tf.loadLayersModel.mockImplementation(() =>
      new Promise((resolve) => {
        finishLoading = () => resolve(model);
      })
    );
    installTf(tf);

    await act(() => {
      render(<TensorFlow url="/model/model.json" files={[]} />, container);
    });
    expect(container.textContent).toContain("Loading model…");

    finishLoading();
    await settle();
    expect(container.textContent).not.toContain("Loading model…");
    expect(container.querySelector("table")).toBeNull();
    expect(tf.loadLayersModel).toHaveBeenCalledTimes(1);
    expect(tf.loadLayersModel).toHaveBeenCalledWith("/model/model.json");
  });

  it("surfaces a model that fails to load", async () => {
    const tf = fakeTf();
    tf.loadLayersModel.mockRejectedValue(new Error("404 model.json"));
    installTf(tf);
    await act(() => {
      render(<TensorFlow url="/model/model.json" files={[]} />, container);
    });
    await settle();
    expect(container.querySelector(".warning")?.textContent).toBe(
      "404 model.json",
    );
  });

  it("classifies every file and tabulates class and confidence", async () => {
    const model = fakeModel([1, 0]);
    const tf = fakeTf(model);
    installTf(tf);
    const answers: Prediction[] = [
      { classname: "Button", score: 0.98765 },
      { classname: "Text Link", score: 0.5 },
    ];
    const classify = vi.fn(() => Promise.resolve(answers.shift()!));
    const files = [imageFile("a.png"), imageFile("b.png")];

    await act(() => {
      render(
        <TensorFlow url="/model/model.json" files={files} classify={classify} />,
        container,
      );
    });
    await settle();

    expect(classify).toHaveBeenCalledTimes(2);
    expect(classify.mock.calls[0].slice(0, 2)).toEqual([tf, model]);
    const rows = [...container.querySelectorAll("tbody tr")].map((row) =>
      [...row.querySelectorAll("td")].slice(1).map((cell) => cell.textContent)
    );
    expect(rows).toEqual([["Button", "98.77%"], ["Text Link", "50.00%"]]);
    const thumbnails = [...container.querySelectorAll("tbody img")];
    expect(thumbnails).toHaveLength(2);
    for (const thumbnail of thumbnails) {
      expect(thumbnail.getAttribute("src")).toMatch(/^blob:/);
    }
  });

  it("reports an image that cannot be classified", async () => {
    installTf(fakeTf());
    const classify = vi.fn(() =>
      Promise.reject(new Error("Could not decode image: blob:x"))
    );
    await act(() => {
      render(
        <TensorFlow
          url="/model/model.json"
          files={[imageFile("broken.png")]}
          classify={classify}
        />,
        container,
      );
    });
    await settle();
    expect(container.querySelector(".warning")?.textContent).toBe(
      "Could not decode image: blob:x",
    );
  });

  it("revokes object URLs when the results are replaced", async () => {
    installTf(fakeTf());
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    const classify = vi.fn(() =>
      Promise.resolve({ classname: "Button", score: 1 })
    );
    await act(() => {
      render(
        <TensorFlow
          url="/model/model.json"
          files={[imageFile("a.png")]}
          classify={classify}
        />,
        container,
      );
    });
    await settle();
    expect(revoke).not.toHaveBeenCalled();

    await act(() => {
      render(null, container);
    });
    expect(revoke).toHaveBeenCalledTimes(1);
  });
});

describe("<FileDrop>", () => {
  it("renders a labelled picker and marks the drop zone ready once the element loads", async () => {
    installTf(fakeTf());
    const loadElement = vi.fn(() => Promise.resolve());
    await act(() => {
      render(
        <FileDrop accept="image/*" multiple loadElement={loadElement} />,
        container,
      );
    });
    const zone = container.querySelector("file-drop")!;
    const input = container.querySelector<HTMLInputElement>("#file-picker")!;
    expect(input.type).toBe("file");
    expect(input.accept).toBe("image/*");
    expect(input.multiple).toBe(true);
    expect(container.querySelector('label[for="file-picker"]')).not.toBeNull();

    await settle();
    expect(loadElement).toHaveBeenCalledTimes(1);
    expect(zone.getAttribute("data-ready")).toBe("true");
  });

  it("stays usable through the file input when the custom element fails to load", async () => {
    installTf(fakeTf());
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    await act(() => {
      render(
        <FileDrop
          accept="image/*"
          loadElement={() => Promise.reject(new Error("CDN down"))}
        />,
        container,
      );
    });
    await settle();
    expect(logged).toHaveBeenCalled();
    expect(container.querySelector("file-drop")?.getAttribute("data-ready"))
      .toBe("false");
    expect(container.querySelector("#file-picker")).not.toBeNull();
  });

  it("starts analysing files delivered by the filedrop event", async () => {
    installTf(fakeTf());
    await act(() => {
      render(
        <FileDrop accept="image/*" loadElement={() => Promise.resolve()} />,
        container,
      );
    });
    await settle();
    expect(container.textContent).not.toContain("Analysing…");

    const dropped = Object.assign(new Event("filedrop"), {
      files: [imageFile("dropped.png")],
    });
    await act(() => {
      container.querySelector("file-drop")!.dispatchEvent(dropped);
    });
    await settle();
    // happy-dom never decodes the image, so the classifier stays in flight.
    expect(container.textContent).toContain("Analysing…");
  });
});

describe("<App>", () => {
  it("renders the page copy around the classifier", async () => {
    installTf(fakeTf());
    // The default loader imports the custom element from a CDN URL, which the
    // test runner refuses; the component logs that and carries on.
    vi.spyOn(console, "error").mockImplementation(() => {});
    await act(() => {
      render(<App />, container);
    });
    await settle();
    expect(container.querySelector("h1.title")?.textContent).toBe(
      "Is it a button?",
    );
    expect(container.querySelector('[role="main"] file-drop')).not.toBeNull();
    expect(
      container.querySelector(
        'a[href="https://paul.kinlan.me/button-and-link-scraping-for-ml-training/"]',
      ),
    ).not.toBeNull();
  });
});
