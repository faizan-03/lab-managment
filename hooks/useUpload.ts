import { useEffect, useRef, useState } from "react";

class UploadXHRError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UploadXHRError";
  }
}

export type UploadState = {
  uploading: boolean;
  progress: number;
  error: string | null;
};

export function useUpload() {
  const [state, setState] = useState<UploadState>({
    uploading: false,
    progress: 0,
    error: null,
  });
  const mountedRef = useRef(true);
  const xhrRef = useRef<XMLHttpRequest | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      xhrRef.current?.abort();
    };
  }, []);

  const safeSetState = (updater: UploadState | ((prev: UploadState) => UploadState)) => {
    if (mountedRef.current) setState(updater as Parameters<typeof setState>[0]);
  };

  const upload = async (
    url: string,
    formData: FormData,
    options?: RequestInit,
  ): Promise<Response> => {
    safeSetState({ uploading: true, progress: 0, error: null });

    try {
      // Create XMLHttpRequest for progress tracking
      return await new Promise<Response>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhrRef.current = xhr;

        xhr.upload.addEventListener("progress", (e) => {
          if (e.lengthComputable) {
            const progress = Math.round((e.loaded / e.total) * 100);
            safeSetState((prev) => ({ ...prev, progress }));
          }
        });

        xhr.addEventListener("load", () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            safeSetState({ uploading: false, progress: 100, error: null });
            resolve(
              new Response(xhr.response, {
                status: xhr.status,
                statusText: xhr.statusText,
              }),
            );
          } else {
            const error = `Upload failed: ${xhr.statusText}`;
            safeSetState({ uploading: false, progress: 0, error });
            reject(new UploadXHRError(error));
          }
        });

        xhr.addEventListener("error", () => {
          const error = "Network error during upload";
          safeSetState({ uploading: false, progress: 0, error });
          reject(new UploadXHRError(error));
        });

        xhr.addEventListener("abort", () => {
          const error = "Upload cancelled";
          safeSetState({ uploading: false, progress: 0, error });
          reject(new UploadXHRError(error));
        });

        xhr.open(options?.method || "POST", url);

        // Add custom headers if provided
        if (options?.headers) {
          const headers = new Headers(options.headers);
          headers.forEach((value, key) => {
            xhr.setRequestHeader(key, value);
          });
        }

        xhr.send(formData);
      });
    } catch (error) {
      // XHR event listeners already called safeSetState — skip for those.
      // Only update state for errors that originate outside the XHR handlers.
      if (!(error instanceof UploadXHRError)) {
        const errorMessage = error instanceof Error ? error.message : "Upload failed";
        safeSetState({ uploading: false, progress: 0, error: errorMessage });
      }
      throw error;
    }
  };

  const reset = () => {
    setState({ uploading: false, progress: 0, error: null });
  };

  return { ...state, upload, reset };
}
