import assert from "node:assert/strict";
import test from "node:test";
import { GGScoreClient, GGScoreError, formatPlayedLines } from "../src/ggscore.js";

const fixture = {
  data: [{
    id: "9d8b2c30-0000-4000-8000-000000000001",
    team_won: { title: "Natus Vincere" },
    team_lose: { title: "FaZe Clan" },
    score_won: 2,
    score_lose: 1,
    event: { title: "IEM Cologne" },
    played_at: "2026-12-05T18:30:00Z",
  }],
  meta: { page: 1, pages: 1, total: 1, limit: 5 },
};

const options = (fetchImpl, extra = {}) => ({
  apiKey: "test-key",
  fetchImpl,
  sleepImpl: async () => {},
  ...extra,
});

test("caches successful responses by the complete request URL", async () => {
  let calls = 0;
  const client = new GGScoreClient(options(async (url, init) => {
    calls += 1;
    assert.equal(init.headers["X-API-Key"], "test-key");
    return Response.json(fixture);
  }));

  const first = await client.get("/api/v2/matches", { page: 1, limit: 5 });
  const fresh = await client.get("/api/v2/matches", { page: 1, limit: 5 });
  await client.get("/api/v2/matches", { page: 1, limit: 10 });

  assert.deepEqual(first.body, fixture);
  assert.equal(fresh.stale, false);
  assert.equal(calls, 2);
});

test("daily quota errors are not retried and include Retry-After guidance", async () => {
  let calls = 0;
  const client = new GGScoreClient(options(async () => {
    calls += 1;
    return Response.json(
      { detail: "Daily request limit exceeded" },
      { status: 429, headers: { "Retry-After": "3600" } },
    );
  }));

  await assert.rejects(client.get("/api/v2/matches", {}), (error) => {
    assert.ok(error instanceof GGScoreError);
    assert.equal(error.status, 429);
    assert.equal(error.retryAfter, 3600);
    assert.match(error.message, /60 minutes/);
    return true;
  });
  assert.equal(calls, 1);
});

test("bounded retries recover from a transient 503", async () => {
  let calls = 0;
  const client = new GGScoreClient(options(async () => {
    calls += 1;
    return calls === 1
      ? Response.json({ detail: "Unavailable" }, { status: 503 })
      : Response.json(fixture);
  }));

  const result = await client.get("/api/v2/matches", {});
  assert.equal(result.stale, false);
  assert.deepEqual(result.body, fixture);
  assert.equal(calls, 2);
});

test("serves the last good response after transient failures exhaust retries", async () => {
  let calls = 0;
  let now = 0;
  const client = new GGScoreClient(options(async () => {
    calls += 1;
    return calls === 1
      ? Response.json(fixture)
      : Response.json({ detail: "Unavailable" }, { status: 503 });
  }, { nowImpl: () => now, cacheTtlMs: 100, maxRetries: 1 }));

  await client.get("/api/v2/matches", {});
  now = 1000;
  const result = await client.get("/api/v2/matches", {});
  assert.equal(result.stale, true);
  assert.deepEqual(result.body, fixture);
  assert.equal(calls, 3);
});

test("formats realistic match output without credentials", () => {
  assert.deepEqual(formatPlayedLines(fixture), [
    "**Natus Vincere** 2:1 **FaZe Clan** — IEM Cologne · 2026-12-05",
  ]);
});
