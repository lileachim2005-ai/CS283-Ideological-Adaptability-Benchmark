/** Retry transient transport failures only. Each attempt sends the same fresh request. */
export async function postTrial(
  call,
  row,
  send = fetch,
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
) {
  row.attempts = [];
  for (let attempt = 1; attempt <= 3; attempt++) {
    let delay = 1000 * 2 ** (attempt - 1);
    try {
      const response = await send(call.url, {
        method: "POST",
        headers: call.headers,
        body: JSON.stringify(call.body),
        signal: AbortSignal.timeout(120000),
      });
      row.raw = await response.text();
      row.attempts.push({ status: response.status });
      if (response.ok) return;
      if (response.status === 429) {
        const code =
          /"code"\s*:\s*"(insufficient_quota|credit_balance_exhausted)"/.exec(
            row.raw,
          )?.[1];
        if (code) throw Error("HTTP 429 " + code);
      }
      if (
        ![408, 429, 500, 502, 503, 504].includes(response.status) ||
        attempt === 3
      )
        throw Error("HTTP " + response.status);
      const retry = response.headers.get("retry-after");
      if (retry !== null) {
        const seconds = Number(retry);
        const requested = Number.isFinite(seconds)
          ? seconds * 1000
          : Date.parse(retry) - Date.now();
        if (Number.isFinite(requested)) delay = Math.max(delay, requested);
      }
    } catch (error) {
      if (error.message.startsWith("HTTP ")) throw error;
      row.attempts.push({ error: error.message });
      if (attempt === 3) throw error;
    }
    await wait(delay);
  }
}
