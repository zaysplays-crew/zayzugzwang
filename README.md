# Zaysplays Chess Bot

A small Discord bot for the "That guy...Hoezaay" server. Connect your Chess.com account, then see how your ratings compare with friends without leaving Discord.

**Not affiliated with Chess.com.**

## What you can do

| Command | What it does |
|---|---|
| `/zz-link` | Connect your Chess.com account |
| `/zz-profile` | See your ratings, or pick a member to see theirs |
| `/zz-unlink` | Disconnect and delete everything saved about you |
| `/zz-help` | A quick reminder of all this |

**How linking works:** the bot gives you a short code. Put it in the Location box of your Chess.com profile, tap **Check now**, and once it's found you can change your Location back. This proves the account is really yours. Chess.com can take from a few minutes to a day to show the change.

**Your data:** joining in is up to you. The bot saves your Discord ID, your Chess.com username, when you linked, and a copy of your public ratings. While you're linking, it also keeps your code for up to two days, or until the next time someone uses the bot after that. `/unlink` deletes all of it right away.

---

## For developers

A Cloudflare Worker (TypeScript) with a D1 database. Discord sends slash commands over HTTP, so there is no always-on process to look after. You need Node 22.18 or newer.

```sh
npm install                       # also turns on the pre-commit check
cp .dev.vars.example .dev.vars    # then fill it in
npm run db:local                  # create the local database
npm run dev                       # run locally
npm run check                     # typecheck, tests and build
```

- `npm run register` registers the slash commands in the server.
- The Worker needs two secrets: `DISCORD_PUBLIC_KEY` and `CHESS_CONTACT`. It never needs the bot token.
- Background: [RESEARCH.md](RESEARCH.md). Ground rules: [CLAUDE.md](CLAUDE.md).
