const TIMEOUT_MS = 20_000;
const MAX_BYTES = 8_000_000;
export const USER_AGENT = 'Mozilla/5.0 (compatible; BlockLive/1.0)';

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

export const fetchWithTimeout: Fetcher = async (url, init = {}) => {
  const response = await fetch(url, {
    ...init,
    headers: { 'User-Agent': USER_AGENT, ...init.headers },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response;
};

/** Stops reading as soon as a response grows past the limit. */
export async function readText(response: Response): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new Error('Response too large');
    }
    text += decoder.decode(value, { stream: true });
  }
}

export async function readBody(response: Response): Promise<unknown> {
  return JSON.parse(await readText(response));
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
