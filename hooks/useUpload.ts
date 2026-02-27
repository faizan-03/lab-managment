import { useState } from "react";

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

  const upload = async (
    url: string,
    formData: FormData,
    options?: RequestInit,
  ): Promise<Response> => {
    setState({ uploading: true, progress: 0, error: null });

    try {
      // Create XMLHttpRequest for progress tracking
      return await new Promise<Response>((resolve, reject) => {
        const xhr = new XMLHttpRequest();

        xhr.upload.addEventListener("progress", (e) => {
          if (e.lengthComputable) {
            const progress = Math.round((e.loaded / e.total) * 100);
            setState((prev) => ({ ...prev, progress }));
          }
        });

        xhr.addEventListener("load", () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            setState({ uploading: false, progress: 100, error: null });
            resolve(
              new Response(xhr.response, {
                status: xhr.status,
                statusText: xhr.statusText,
              }),
            );
          } else {
            const error = `Upload failed: ${xhr.statusText}`;
            setState({ uploading: false, progress: 0, error });
            reject(new Error(error));
          }
        });

        xhr.addEventListener("error", () => {
          const error = "Network error during upload";
          setState({ uploading: false, progress: 0, error });
          reject(new Error(error));
        });

        xhr.addEventListener("abort", () => {
          const error = "Upload cancelled";
          setState({ uploading: false, progress: 0, error });
          reject(new Error(error));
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
      const errorMessage =
        error instanceof Error ? error.message : "Upload failed";
      setState({ uploading: false, progress: 0, error: errorMessage });
      throw error;
    }
  };

  const reset = () => {
    setState({ uploading: false, progress: 0, error: null });
  };

  return { ...state, upload, reset };
}
