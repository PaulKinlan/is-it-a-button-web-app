import { useEffect, useState } from "preact/hooks";
import { IS_BROWSER } from "fresh/runtime";
import { TensorFlow } from "../components/TensorFlow.tsx";

/**
 * Minimal typing for the <file-drop> custom element so JSX accepts it.
 * Fresh 1 kept this in a separate missing-types.ts that augmented the
 * `preact` module; declaring it alongside the only component that uses the
 * element keeps the two together.
 */
interface FileDropEvent extends Event {
  files: File[];
}

declare module "preact" {
  // deno-lint-ignore no-namespace
  namespace JSX {
    interface IntrinsicElements {
      "file-drop": {
        accept?: string;
        multiple?: boolean;
        children?: unknown;
      };
    }
  }
}

interface FileDropProps {
  accept: string;
  multiple?: boolean;
}

export default function FileDrop({ accept, multiple }: FileDropProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [ready, setReady] = useState(false);

  // The custom element is browser-only. Fresh 1 used a top-level await inside
  // an `if (IS_BROWSER)`, which blocks island hydration and has no way to
  // report failure. Loading it in an effect keeps hydration synchronous and
  // lets the drop zone stay usable (via the file input) if the CDN is down.
  useEffect(() => {
    if (!IS_BROWSER) return;
    let cancelled = false;
    import("https://esm.sh/file-drop-element@1.0.1")
      .then(() => !cancelled && setReady(true))
      .catch((err) => console.error("file-drop-element failed to load", err));
    return () => {
      cancelled = true;
    };
  }, []);

  const onFileDrop = (event: Event) => {
    setFiles(Array.from((event as FileDropEvent).files ?? []));
  };

  const onFileSelect = (event: Event) => {
    const input = event.currentTarget as HTMLInputElement;
    setFiles(Array.from(input.files ?? []));
  };

  return (
    <div>
      <file-drop
        // @ts-ignore custom element event, not a standard JSX handler
        onfiledrop={onFileDrop}
        accept={accept}
        multiple={multiple}
        data-ready={ready ? "true" : "false"}
      >
        <input
          id="file-picker"
          class="file-picker__input"
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={onFileSelect}
        />
        <label for="file-picker" class="file-picker__label">
          <h2>
            Drop or select an image and we will tell you if it looks like a
            button.
          </h2>
          <svg viewBox="0 0 24 24" class="file-picker__icon">
            <path d="M19 7v3h-2V7h-3V5h3V2h2v3h3v2h-3zm-3 4V8h-3V5H5a2 2 0 00-2 2v12c0 1.1.9 2 2 2h12a2 2 0 002-2v-8h-3zM5 19l3-4 2 3 3-4 4 5H5z" />
          </svg>
        </label>
      </file-drop>
      <TensorFlow url="/model/model.json" files={files} />
    </div>
  );
}
