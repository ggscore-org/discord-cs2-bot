<p align="center">
  <a href="https://ggscore.net"><img src="docs/banner.jpg" alt="GGScore CS2 Discord Bot — match results via REST API" width="800" /></a>
</p>

# CS2 Discord Bot — Match Results via REST API

Runnable **Discord.js** starter that posts recent Counter-Strike 2 series scores using the [GGScore CS2 Match Data API](https://ggscore.net). No HTML scraping or browser automation.

- Website and free key: [ggscore.net](https://ggscore.net/developers?utm_source=github&utm_medium=referral&utm_campaign=discord_bot&utm_content=readme)
- API documentation: [ggscore.net/docs](https://ggscore.net/docs?utm_source=github&utm_medium=referral&utm_campaign=discord_bot&utm_content=readme)
- Step-by-step guide: https://ggscore.net/guides/cs2-discord-bot-api
- Telegram starter: https://github.com/ggscore-org/telegram-cs2-bot
- JavaScript and Python SDKs: [Developers hub](https://ggscore.net/developers?utm_source=github&utm_medium=referral&utm_campaign=discord_bot&utm_content=readme)

## Features

- Global **`/results`** slash command with a formatted Discord embed.
- Environment-based Discord token and `X-API-Key` authentication.
- Per-URL memory cache with configurable TTL (default **120 seconds**).
- Bounded retries for network errors and HTTP `408`, `500`, `502`, `503`, and `504`.
- Last-known-good cached response during a temporary API outage, clearly labelled in the embed.
- No automatic retry for `401` or daily `429`; quota errors include parsed `Retry-After` guidance.
- Node.js 20/22 CI, realistic fixture tests, syntax checks, and a production Dockerfile.

## Example output

The `/results` response is a Discord embed titled **Recent CS2 results**:

```text
Natus Vincere 2:1 FaZe Clan — IEM Cologne · 2026-12-05
G2 Esports 2:0 Team Spirit — BLAST Premier · 2026-12-04

Data: ggscore.net
```

This is illustrative fixture output; the bot renders the live response returned by your API key. If a temporary outage triggers stale-cache fallback, the title changes to **Recent CS2 results (cached)** and the embed explains why.

## Clean-clone setup

Requirements: Node.js 20+, a Discord application, and a GGScore key.

```bash
git clone https://github.com/ggscore-org/discord-cs2-bot.git
cd discord-cs2-bot
npm ci
cp .env.example .env
```

Fill `.env` with `DISCORD_TOKEN`, `DISCORD_APP_ID`, and `CS2_MATCH_API_KEY`. Never commit this file or print its values. Invite the application with both `bot` and `applications.commands` scopes, then register and start:

```bash
npm run register
npm start
```

Run `/results` in a server where the bot is installed. Global command propagation can take a few minutes. `npm start` also attempts registration, so the separate command is optional after the first setup.

## Environment

| Variable | Required | Default |
|----------|----------|---------|
| `DISCORD_TOKEN` | yes | — |
| `DISCORD_APP_ID` | yes for standalone registration | auto-detected after login |
| `CS2_MATCH_API_KEY` | yes | — |
| `CS2_MATCH_API_BASE` | no | `https://api.ggscore.net` |
| `CACHE_TTL_SECONDS` | no | `120` |

The starter requests only `GET /api/v2/matches?page=1&limit=5`. Successful requests consume account quota; fresh cache hits do not. Cache entries are per complete URL, held in memory, and reset when the process restarts. Increase the TTL for production and do not run polling loops against the Free tier.

## Docker deployment

```bash
docker build -t ggscore-discord-bot .
docker run -d --name ggscore-discord --restart unless-stopped --env-file .env ggscore-discord-bot
```

Run the container on any always-on Docker host. Register the slash command once with `npm run register` or let the container register it at startup. Logs never need to contain the API key or Discord token.

## Verification

```bash
npm ci
npm run check
npm test
```

Tests use realistic local fixtures and mocked HTTP responses, so they consume no API quota and require no credentials.

## License

MIT — see [LICENSE](LICENSE).
