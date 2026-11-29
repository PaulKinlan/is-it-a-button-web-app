import { useEffect, useState } from "preact/hooks";
import { TensorFlow } from "./TensorFlow.tsx";

/** Pinned so a new release of the custom element can't change behaviour. */
export const FILE_DROP_ELEMENT_URL = "https://esm.sh/file-drop-element@1.0.1";

/**
 * Minimal typing for the <file-drop> custom element so JSX accepts it. It is
 * declared alongside the only component that uses the element.
 */
interface FileDropEvent extends Event {
  files: File[];
}

declare module "preact" {
  namespace JSX {
    interface IntrinsicElements {
      "file-drop": {
        accept?: string;
        multiple?: boolean;
        onfiledrop?: (event: Event) => void;
        "data-ready"?: string;
        children?: ComponentChildren;
      };
    }
  }
}

interface FileDropProps {
  accept: string;
  multiple?: boolean;
  /** Overridable so tests don't reach for the CDN. */
  loadElement?: () => Promise<unknown>;
}

function loadFileDropElement(): Promise<unknown> {
  return import(/* @vite-ignore */ FILE_DROP_ELEMENT_URL);
}

export default function FileDrop(
  { accept, multiple, loadElement = loadFileDropElement }: FileDropProps,
) {
  const [files, setFiles] = useState<File[]>([]);
  const [ready, setReady] = useState(false);

  // The custom element only adds drag-and-drop. Loading it in an effect keeps
  // the first render synchronous and leaves the drop zone usable (via the
  // file input) if the CDN is down.
  useEffect(() => {
    let cancelled = false;
    loadElement()
      .then(() => !cancelled && setReady(true))
      .catch((err) => console.error("file-drop-element failed to load", err));
    return () => {
      cancelled = true;
    };
  }, [loadElement]);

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
