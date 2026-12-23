# Zaysplays Chess Bot

Discord bot for one server. Links members to their Chess.com accounts and shows chess summaries. Findings about the API and platforms are in RESEARCH.md.

## Working with the maintainer
- Drive the build. Ask only blocking questions, batched and numbered, each with a recommended default.
- Small working slices first, then iterate.
- Confirm before anything outward-facing: accounts, Discord applications, inviting the bot, pushing, deploying, registering commands, posting.
- Don't invent facts about the server, channels, roles or members. Ask.
- Text members read is plain and friendly, with no jargon.
- **Never name anything without asking first**: Cloudflare Workers, databases, secrets, routes, Discord apps or commands, repos, branches' public names, domains. Names show up in addresses and are painful to change. Propose names and wait for a yes.

## Ground rules
- **Privacy:** opt-in. Store only Discord user ID, Chess.com username, link/code timestamps, the pending code and cached stats. /unlink deletes everything about the member. No real member data in code, tests, fixtures or screenshots.
- **Discord:** least privilege. No Message Content intent, no reading message history, no scraping.
- **Chess.com:** all calls go through `src/chesscom/client.ts` inside `withGate` (one at a time across all invocations). Use ETags and the cache, and back off on 429. No logo, no hint that the bot is official, no "Chess.com" in its name. Keep "Not affiliated with Chess.com" in the README and /help.
- **Secrets:** only in `.dev.vars` (gitignored) and Cloudflare's secret store. Never log tokens, codes, usernames or IDs; log error names only.
- **Public repo:** nothing private in tracked files.
- **Code:** strict TypeScript, no `any` without a comment, explicit return types on exports. `npm run check` must pass before anything counts as done.
- **Robustness:** validate every input. Friendly replies for unknown players, closed accounts and outages.
- **Git:** Conventional Commits, short-lived branches, `main` always deployable. Semver, 0.x while testing. Add a CHANGELOG.md entry only in the commit that gets pushed.
- **Phones first:** short, single-column embeds.
- **Moderator roles:** ask before using them for admin commands.

## Decisions (24 Dec 2026)
- Cloudflare Workers + D1 on the server's existing account, with this bot's own Worker and database.
- Ownership proof: a code in the public Location field, valid 48 h. Official Chess.com login is a possible later upgrade.
- Commands are named `/zz-link`, `/zz-profile`, `/zz-unlink` and `/zz-help` (24 Dec 2026), so they stand out among the server's many bots. Names live only in `src/commands/names.ts`. /zz-profile replies are public; the others are private.
- User-Agent contact is a Chess.com username in the `CHESS_CONTACT` secret. A deploy requires it.
- Install with the `applications.commands` scope only: no bot permissions, no intents.
- During linking, the typed username's public profile is fetched to check the code. Nothing from it is stored until ownership is proven.
- A row in `links` is the verified flag; unproven links live in `pending`.
- An unproven link never blocks the real owner. Whoever proves ownership last holds the account.
- Archives can be several MB and the free plan allows 10 ms CPU, so measure before building on them.
- Names (agreed): Discord app and bot **ZayZugzwang**; Worker **zayzugzwang** (address `zayzugzwang.zaysplays.workers.dev`); D1 database **zaysplays-chess-bot**, which is only a label in the Cloudflare dashboard because the code uses the binding `DB` and the ID in `wrangler.jsonc`. Renaming the database would mean moving the data, so leave it.
- Chess.com caches profiles per Cloudflare location for hours, beyond the advertised 5 s. Never fetch a member's profile before they have saved their code; `/link` uses the ratings address to check that the player exists.
- Official Chess.com login (OAuth): application submitted by the maintainer on 24 Dec 2026 (redirects also include `http://localhost:8787/oauth/callback` for local testing); waiting for Chess.com's reply. Agreed redirect address: `https://zayzugzwang.zaysplays.workers.dev/oauth/callback`. Do not build the login until Chess.com approves and their guide has been read; the Location code stays as a backup.

## Versions
Pinned to releases at least two weeks old when chosen.

| Package | Version | Note |
|---|---|---|
| typescript | 7.0.2 | 7.1.2 was a week old |
| wrangler | 4.172.1 | |
| vitest | 5.1.2 | |
| @cloudflare/vitest-plugin | 1.11.1 | new name of vitest-pool-workers |
| @cloudflare/workers-types | 5.20261209.1 | |
| discord-api-types | 0.38.62 | the only runtime dependency |
