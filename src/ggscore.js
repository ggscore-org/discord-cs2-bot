import "dotenv/config";

const RETRYABLE_STATUSES = new Set([408, 500, 502, 503, 504]);
const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function retryAfter(response) {
  const value = Number(response.headers.get("Retry-After"));
  return Number.isFinite(value) && value >= 0 ? value : undefined;
}

function waitDescription(seconds) {
  if (seconds === undefined) return "after the current quota window resets";
  if (seconds < 120) return `in about ${Math.ceil(seconds)} seconds`;
  return `in about ${Math.ceil(seconds / 60)} minutes`;
}

async function responseBody(response) {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return text;
  }
}

function responseDetail(body, fallback) {
  if (!body || typeof body !== "object") return fallback;
  const detail = body.detail || body.message;
  if (typeof detail === "string") return detail;
  if (detail && typeof detail === "object" && typeof detail.message === "string") {
    return detail.message;
  }
  return fallback;
}

export class GGScoreError extends Error {
  constructor(message, { status, retryAfter, transient = false, cause } = {}) {
    super(message, { cause });
    this.name = "GGScoreError";
    this.status = status;
    this.retryAfter = retryAfter;
    this.transient = transient;
  }
}

export class GGScoreClient {
  constructor({
    apiKey = process.env.CS2_MATCH_API_KEY,
    baseUrl = process.env.CS2_MATCH_API_BASE || "https://api.ggscore.net",
    cacheTtlMs = Number(process.env.CACHE_TTL_SECONDS || 120) * 1000,
    maxRetries = 2,
    timeoutMs = 20_000,
    fetchImpl = globalThis.fetch,
    sleepImpl = sleep,
    nowImpl = Date.now,
  } = {}) {
    this.apiKey = apiKey;
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.cacheTtlMs = Math.max(0, cacheTtlMs);
    this.maxRetries = Math.max(0, maxRetries);
    this.timeoutMs = timeoutMs;
    this.fetchImpl = fetchImpl;
    this.sleepImpl = sleepImpl;
    this.nowImpl = nowImpl;
    this.cache = new Map();
  }

  async get(path, params = {}) {
    if (!this.apiKey) {
      throw new GGScoreError("CS2_MATCH_API_KEY is not set");
    }
    const url = new URL(path, this.baseUrl);
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, String(value));
    }
    const cacheKey = url.toString();
    const cached = this.cache.get(cacheKey);
    if (cached && this.nowImpl() - cached.at < this.cacheTtlMs) {
      return { body: cached.body, stale: false };
    }

    let lastError;
    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      try {
        const response = await this.fetchImpl(url, {
          headers: { "X-API-Key": this.apiKey, Accept: "application/json" },
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        const body = await responseBody(response);
        if (response.ok) {
          this.cache.set(cacheKey, { at: this.nowImpl(), body });
          return { body, stale: false };
        }
        const after = retryAfter(response);
        if (response.status === 401) {
          throw new GGScoreError(
            "GGScore authentication failed (401); check CS2_MATCH_API_KEY.",
            { status: 401 },
          );
        }
        if (response.status === 429) {
          throw new GGScoreError(
            `GGScore daily quota reached (429); retry ${waitDescription(after)}. Increase CACHE_TTL_SECONDS or upgrade at https://ggscore.net/pricing.`,
            { status: 429, retryAfter: after },
          );
        }
        lastError = new GGScoreError(
          `GGScore API ${response.status}: ${responseDetail(body, response.statusText)}`,
          {
            status: response.status,
            retryAfter: after,
            transient: RETRYABLE_STATUSES.has(response.status),
          },
        );
      } catch (error) {
        if (error instanceof GGScoreError && !error.transient) throw error;
        lastError = error instanceof GGScoreError
          ? error
          : new GGScoreError(`GGScore network request failed: ${error.message}`, {
              transient: true,
              cause: error,
            });
      }

      if (!lastError.transient) throw lastError;
      if (attempt < this.maxRetries) {
        const delay = lastError.retryAfter === undefined
          ? 250 * 2 ** attempt
          : lastError.retryAfter * 1000;
        await this.sleepImpl(Math.min(delay, 5000));
      }
    }

    if (cached) return { body: cached.body, stale: true };
    throw lastError;
  }
}

const defaultClient = new GGScoreClient();

export async function fetchPlayedMatches(limit = 5) {
  return defaultClient.get("/api/v2/matches", { page: 1, limit });
}

function teamTitle(team) {
  if (!team) return "?";
  if (typeof team === "string") return team;
  return team.title || team.name || "?";
}

export function formatPlayedLines(body) {
  const rows = Array.isArray(body?.data) ? body.data : [];
  if (!rows.length) return ["No matches returned."];
  return rows.slice(0, 5).map((match) => {
    const won = teamTitle(match.team_won);
    const lose = teamTitle(match.team_lose);
    const scoreWon = match.score_won ?? "?";
    const scoreLose = match.score_lose ?? "?";
    const event = match.event?.title || "";
    const when = match.played_at ? match.played_at.slice(0, 10) : "";
    const tail = [event, when].filter(Boolean).join(" · ");
    return `**${won}** ${scoreWon}:${scoreLose} **${lose}**${tail ? ` — ${tail}` : ""}`;
  });
}
