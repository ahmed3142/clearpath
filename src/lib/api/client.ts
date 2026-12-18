// The ClearPath API, called from the browser. The site is a static export, so there is no
// server of its own: NEXT_PUBLIC_API_URL is fixed into the bundle when `next build` runs.
// Without it the app shows the sample results and makes no network call.

const TIMEOUT_MS = 15_000;

/** The API's base URL without a trailing slash, or undefined when none is configured. */
export function apiBase(): string | undefined {
  const url = process.env.NEXT_PUBLIC_API_URL?.trim();
  return url ? url.replace(/\/+$/, "") : undefined;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type Envelope = { success?: unknown; data?: unknown; error?: unknown };

function isEnvelope(value: unknown): value is Envelope {
  return typeof value === "object" && value !== null && !Array.isArray(value) && "success" in value;
}

/**
 * One signal for the caller's cancel and the time limit. Built by hand: AbortSignal.any and
 * AbortSignal.timeout are missing from browsers the site still supports (Safari before 17.4).
 */
function timeLimit(caller: AbortSignal | undefined, ms: number) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, ms);
  const cancel = () => controller.abort();
  if (caller?.aborted) cancel();
  else caller?.addEventListener("abort", cancel, { once: true });
  return {
    signal: controller.signal,
    timedOut: () => timedOut,
    clear: () => {
      clearTimeout(timer);
      caller?.removeEventListener("abort", cancel);
    },
  };
}

/**
 * Send a request and unwrap the API's {success, data, error} envelope. Throws ApiError
 * with a sentence a user can read: the API's own message, or what went wrong on the way.
 * A request the caller cancels rejects with the browser's own AbortError, never an ApiError.
 */
async function send<T>(
  base: string,
  path: string,
  init: RequestInit,
  signal?: AbortSignal,
  timeoutMs: number = TIMEOUT_MS,
): Promise<T> {
  const limit = timeLimit(signal, timeoutMs);
  // Why the request stopped, whether in the fetch or while its body was read.
  const stopped = (error: unknown, otherwise: ApiError): never => {
    if (signal?.aborted) throw error;
    if (limit.timedOut()) throw new ApiError("The ClearPath API took too long to answer.");
    throw otherwise;
  };
  try {
    const response = await fetch(`${base}${path}`, {
      ...init,
      signal: limit.signal,
    }).catch((error: unknown) => stopped(error, new ApiError("Could not reach the ClearPath API.")));
    const status = response.status;
    const payload: unknown = await response
      .json()
      .catch((error: unknown) =>
        stopped(error, new ApiError(`The ClearPath API answered ${status} without a readable body.`, status)),
      );
    if (!isEnvelope(payload)) {
      throw new ApiError(`The ClearPath API answered ${status} in an unexpected format.`, status);
    }
    if (!response.ok || payload.success !== true || payload.data === null || payload.data === undefined) {
      const said = typeof payload.error === "string" ? payload.error.trim() : "";
      throw new ApiError(said || `The ClearPath API answered ${status}.`, status);
    }
    return payload.data as T;
  } finally {
    limit.clear();
  }
}

/** POST a JSON body. */
export function postJson<T>(base: string, path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const init = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  return send<T>(base, path, init, signal);
}

/** POST a form, such as a file. The browser sets its Content-Type, with the boundary. */
export function postForm<T>(
  base: string,
  path: string,
  body: FormData,
  signal?: AbortSignal,
  timeoutMs?: number,
): Promise<T> {
  return send<T>(base, path, { method: "POST", body }, signal, timeoutMs);
}

/** GET a path. */
export function getJson<T>(base: string, path: string, signal?: AbortSignal): Promise<T> {
  return send<T>(base, path, { method: "GET" }, signal);
}
