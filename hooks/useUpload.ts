import { useCallback, useEffect, useRef, useState } from "react";

// ─── Error types ─────────────────────────────────────────────────────────────

export type UploadErrorCode =
  | "NETWORK_ERROR"
  | "SERVER_ERROR"
  | "ABORTED"
  | "VALIDATION_ERROR"
  | "TIMEOUT"
  | "UNKNOWN";

export class UploadError extends Error {
  readonly code: UploadErrorCode;
  readonly statusCode?: number;

  constructor(message: string, code: UploadErrorCode, statusCode?: number) {
    super(message);
    this.name = "UploadError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

// ─── State ───────────────────────────────────────────────────────────────────

export type UploadState = {
  uploading: boolean;
  /** 0–100 */
  progress: number;
  /** Bytes transferred so far */
  bytesUploaded: number;
  /** Total bytes to transfer (0 if unknown) */
  totalBytes: number;
  /** Upload speed in bytes/second */
  speedBps: number;
  /** Estimated seconds remaining (Infinity if unknown) */
  etaSeconds: number;
  /** Current retry attempt (0 = first attempt) */
  retryAttempt: number;
  error: UploadError | null;
  /** Whether the last upload was manually aborted */
  aborted: boolean;
};

const INITIAL_STATE: UploadState = {
  uploading: false,
  progress: 0,
  bytesUploaded: 0,
  totalBytes: 0,
  speedBps: 0,
  etaSeconds: Infinity,
  retryAttempt: 0,
  error: null,
  aborted: false,
};

// ─── Options ─────────────────────────────────────────────────────────────────

export type UploadOptions = {
  /** HTTP method (default: "POST") */
  method?: string;
  /** Additional request headers */
  headers?: HeadersInit;
  /** Max file size in bytes. Rejects before sending if exceeded. */
  maxSizeBytes?: number;
  /** Allowed MIME types e.g. ["image/png", "image/jpeg"] */
  allowedTypes?: string[];
  /** Request timeout in milliseconds (default: none) */
  timeoutMs?: number;
  /** Number of retry attempts on network/server errors (default: 0) */
  retries?: number;
  /** Base delay in ms for exponential backoff (default: 1000) */
  retryDelayMs?: number;
  /** HTTP status codes that should NOT trigger a retry (default: [400,401,403,404,422]) */
  noRetryStatuses?: number[];
};

// ─── Hook ────────────────────────────────────────────────────────────────────

export function useUpload() {
  const [state, setState] = useState<UploadState>(INITIAL_STATE);

  const mountedRef = useRef(true);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const abortedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      xhrRef.current?.abort();
    };
  }, []);

  const safeSetState = useCallback(
    (updater: UploadState | ((prev: UploadState) => UploadState)) => {
      if (mountedRef.current) setState(updater as Parameters<typeof setState>[0]);
    },
    [],
  );

  // ── Validation ──────────────────────────────────────────────────────────────

  const validate = (formData: FormData, options: UploadOptions): UploadError | null => {
    const { maxSizeBytes, allowedTypes } = options;
    if (!maxSizeBytes && !allowedTypes) return null;

    for (const value of formData.values()) {
      if (!(value instanceof File)) continue;

      if (maxSizeBytes && value.size > maxSizeBytes) {
        const limitMb = (maxSizeBytes / 1024 / 1024).toFixed(1);
        return new UploadError(
          `"${value.name}" exceeds the ${limitMb} MB limit.`,
          "VALIDATION_ERROR",
        );
      }

      if (allowedTypes && !allowedTypes.includes(value.type)) {
        return new UploadError(
          `"${value.name}" has an unsupported type (${value.type || "unknown"}).`,
          "VALIDATION_ERROR",
        );
      }
    }

    return null;
  };

  // ── Single XHR attempt ─────────────────────────────────────────────────────

  const attemptUpload = (
    url: string,
    formData: FormData,
    options: UploadOptions,
    attempt: number,
  ): Promise<Response> => {
    return new Promise<Response>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhrRef.current = xhr;

      const startTime = Date.now();
      let lastLoaded = 0;
      let lastTime = startTime;

      if (options.timeoutMs) {
        xhr.timeout = options.timeoutMs;
        xhr.addEventListener("timeout", () => {
          reject(new UploadError("Upload timed out", "TIMEOUT"));
        });
      }

      xhr.upload.addEventListener("progress", (e) => {
        const now = Date.now();
        const elapsed = (now - lastTime) / 1000; // seconds

        if (e.lengthComputable) {
          const progress = Math.round((e.loaded / e.total) * 100);
          const delta = e.loaded - lastLoaded;
          const speedBps = elapsed > 0 ? delta / elapsed : 0;
          const remaining = e.total - e.loaded;
          const etaSeconds = speedBps > 0 ? remaining / speedBps : Infinity;

          lastLoaded = e.loaded;
          lastTime = now;

          safeSetState((prev) => ({
            ...prev,
            progress,
            bytesUploaded: e.loaded,
            totalBytes: e.total,
            speedBps: Math.round(speedBps),
            etaSeconds: Math.round(etaSeconds),
            retryAttempt: attempt,
          }));
        }
      });

      xhr.addEventListener("load", () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          safeSetState((prev) => ({
            ...prev,
            uploading: false,
            progress: 100,
            speedBps: 0,
            etaSeconds: 0,
            error: null,
            aborted: false,
          }));
          resolve(
            new Response(xhr.response, {
              status: xhr.status,
              statusText: xhr.statusText,
            }),
          );
        } else {
          reject(
            new UploadError(
              `Upload failed: ${xhr.statusText || `HTTP ${xhr.status}`}`,
              "SERVER_ERROR",
              xhr.status,
            ),
          );
        }
      });

      xhr.addEventListener("error", () => {
        reject(new UploadError("Network error during upload", "NETWORK_ERROR"));
      });

      xhr.addEventListener("abort", () => {
        reject(new UploadError("Upload cancelled", "ABORTED"));
      });

      xhr.open(options.method || "POST", url);

      if (options.headers) {
        const headers = new Headers(options.headers);
        headers.forEach((value, key) => xhr.setRequestHeader(key, value));
      }

      xhr.send(formData);
    });
  };

  // ── Public upload ──────────────────────────────────────────────────────────

  const upload = async (
    url: string,
    formData: FormData,
    options: UploadOptions = {},
  ): Promise<Response> => {
    abortedRef.current = false;

    // Validate before sending
    const validationError = validate(formData, options);
    if (validationError) {
      safeSetState((prev) => ({
        ...prev,
        error: validationError,
        uploading: false,
        aborted: false,
      }));
      throw validationError;
    }

    const maxRetries = options.retries ?? 0;
    const baseDelay = options.retryDelayMs ?? 1000;
    const noRetryStatuses = options.noRetryStatuses ?? [400, 401, 403, 404, 422];

    safeSetState({
      ...INITIAL_STATE,
      uploading: true,
    });

    let lastError: UploadError | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      if (abortedRef.current) break;

      if (attempt > 0) {
        // Exponential backoff: 1s, 2s, 4s…
        const delay = baseDelay * Math.pow(2, attempt - 1);
        await new Promise((r) => setTimeout(r, delay));
        safeSetState((prev) => ({ ...prev, retryAttempt: attempt, progress: 0 }));
      }

      try {
        const response = await attemptUpload(url, formData, options, attempt);
        return response;
      } catch (err) {
        const uploadErr =
          err instanceof UploadError
            ? err
            : new UploadError(
                err instanceof Error ? err.message : "Upload failed",
                "UNKNOWN",
              );

        lastError = uploadErr;

        // Don't retry on abort or non-retryable status codes
        const isAbort = uploadErr.code === "ABORTED";
        const isNonRetryable =
          uploadErr.statusCode !== undefined &&
          noRetryStatuses.includes(uploadErr.statusCode);

        if (isAbort || isNonRetryable || attempt >= maxRetries) {
          safeSetState((prev) => ({
            ...prev,
            uploading: false,
            progress: 0,
            speedBps: 0,
            etaSeconds: Infinity,
            error: uploadErr,
            aborted: isAbort,
          }));
          throw uploadErr;
        }
        // else loop continues to next retry
      }
    }

    // Should only reach here when abortedRef is true mid-retry delay
    const abortErr = lastError ?? new UploadError("Upload cancelled", "ABORTED");
    safeSetState((prev) => ({
      ...prev,
      uploading: false,
      error: abortErr,
      aborted: true,
    }));
    throw abortErr;
  };

  // ── abort / reset ──────────────────────────────────────────────────────────

  const abort = useCallback(() => {
    abortedRef.current = true;
    xhrRef.current?.abort();
  }, []);

  const reset = useCallback(() => {
    abortedRef.current = false;
    setState(INITIAL_STATE);
  }, []);

  return { ...state, upload, abort, reset };
}
