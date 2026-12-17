import { afterEach, describe, expect, test, vi } from "vitest";
import { ApiError, apiBase, postJson } from "./client";

function answer(status: number, body: unknown): Response {
  return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
}

/** A fetch that never answers on its own: it rejects only when its signal aborts. */
function hangingFetch() {
  return vi.fn().mockImplementation(
    (_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
      }),
  );
}

/**
 * A fetch whose answer arrives but whose body never finishes reading until the signal aborts.
 * Like a real Response, reading a body whose request was already aborted rejects at once.
 */
function hangingBody() {
  return vi.fn().mockImplementation(async (_url: string, init: RequestInit) => ({
    ok: true,
    status: 200,
    json: () =>
      new Promise((_resolve, reject) => {
        const aborted = () => reject(new DOMException("Aborted", "AbortError"));
        if (init.signal?.aborted) aborted();
        else init.signal?.addEventListener("abort", aborted);
      }),
  }));
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("apiBase", () => {
  test("is undefined until the API's URL is set, and drops a trailing slash", () => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "");
    expect(apiBase()).toBeUndefined();
    vi.stubEnv("NEXT_PUBLIC_API_URL", " https://api.example.test/ ");
    expect(apiBase()).toBe("https://api.example.test");
  });
});

describe("postJson", () => {
  test("posts JSON and returns the envelope's data", async () => {
    const fetch = vi.fn().mockResolvedValue(answer(200, { success: true, data: { total: 1 }, error: null }));
    vi.stubGlobal("fetch", fetch);

    await expect(postJson("https://api.test", "/v1/x", { a: 1 })).resolves.toEqual({ total: 1 });
    expect(fetch.mock.calls[0][0]).toBe("https://api.test/v1/x");
    expect(fetch.mock.calls[0][1]).toMatchObject({ method: "POST", body: '{"a":1}' });
  });

  test("passes on the API's own error message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(answer(422, { success: false, data: null, error: "No permit rule has the id x" })),
    );

    const error = await postJson("https://api.test", "/v1/x", {}).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ message: "No permit rule has the id x", status: 422 });
  });

  test("says plainly when the API cannot be reached or answers oddly", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(postJson("https://api.test", "/v1/x", {})).rejects.toThrow("Could not reach the ClearPath API.");

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(answer(502, "<html>Bad gateway</html>")));
    await expect(postJson("https://api.test", "/v1/x", {})).rejects.toThrow("answered 502 without a readable body");

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(answer(200, ["not", "an", "envelope"])));
    await expect(postJson("https://api.test", "/v1/x", {})).rejects.toThrow("in an unexpected format");
  });

  test("lets a cancelled request stay cancelled", async () => {
    const controller = new AbortController();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() => {
        controller.abort();
        return Promise.reject(new DOMException("Aborted", "AbortError"));
      }),
    );

    const error = await postJson("https://api.test", "/v1/x", {}, controller.signal).catch((e: unknown) => e);

    expect(error).not.toBeInstanceOf(ApiError);
  });

  test("gives up after 15 seconds, while connecting or while reading the answer", async () => {
    vi.useFakeTimers();
    for (const fetch of [hangingFetch(), hangingBody()]) {
      vi.stubGlobal("fetch", fetch);
      const pending = postJson("https://api.test", "/v1/x", {}).catch((e: unknown) => e);

      await vi.advanceTimersByTimeAsync(15_000);

      await expect(pending).resolves.toMatchObject({ message: "The ClearPath API took too long to answer." });
    }
  });

  test("a request cancelled while its answer is read is not reported as an API error", async () => {
    vi.stubGlobal("fetch", hangingBody());
    const controller = new AbortController();
    const pending = postJson("https://api.test", "/v1/x", {}, controller.signal).catch((e: unknown) => e);

    await Promise.resolve();
    controller.abort();
    const error = await pending;

    expect(error).not.toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ name: "AbortError" });
  });

  test("refuses an envelope that failed or carries no data, even with status 200", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(answer(200, { success: false, data: null, error: "Nope" })));
    await expect(postJson("https://api.test", "/v1/x", {})).rejects.toMatchObject({ message: "Nope", status: 200 });

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(answer(200, { success: true, data: null, error: null })));
    await expect(postJson("https://api.test", "/v1/x", {})).rejects.toThrow("The ClearPath API answered 200.");
  });

  test("shows only a real sentence from the API, never a blank or an object", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(answer(422, { success: false, data: null, error: "  " })));
    await expect(postJson("https://api.test", "/v1/x", {})).rejects.toThrow("The ClearPath API answered 422.");

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(answer(500, { success: false, data: null, error: { a: 1 } })));
    await expect(postJson("https://api.test", "/v1/x", {})).rejects.toThrow("The ClearPath API answered 500.");
  });
});
