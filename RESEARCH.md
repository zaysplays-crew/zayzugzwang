# Research: a chess bot for the server

Checked 23-24 December 2026 with live calls to famous public accounts. **Unconfirmed** marks anything I couldn't verify.

**Short answer:** Cloudflare Workers + D1 with slash commands over HTTP fits. Nothing on the feature menu needs a permanent connection to Discord. Ownership can be proven with a code in the public Location field, but how fast Chess.com shows the change is unconfirmed.

## 1. API tour

| Area | Works? | What it returns | max-age seen |
|---|---|---|---|
| Player profile | Yes | Name, title, country, optional location, status, league, last online | 5 s |
| Player stats | Yes | Rating, best and win/loss/draw per time control, puzzles, FIDE. Unused modes are left out | 5 s |
| Online status | **Removed** (404, still in the docs) | Use "last online" instead | - |
| Current and to-move games | Yes | Daily games only | 5 s |
| Archive list / month / PGN | Yes | Every finished game with moves, ratings and usually accuracy | 60 s / 5 s / 5 s |
| Player's clubs, matches, tournaments | Yes | Lists | 5 s |
| Club, members, matches | Yes | Details; members grouped by recent activity | 5 s |
| Tournaments, rounds, groups | Yes | Settings and standings | 5 s to 1 h |
| Team matches and boards | Yes | Teams, scores, games | 1 h |
| Countries and their players | Yes | Code, name; list of usernames | 1 h |
| Country clubs | **Partly** | Worked for Iceland, failed twice with a 500 for India | - |
| Daily and random puzzle | Yes | Position, image, and moves **including the solution** | 5 s |
| Leaderboards, streamers, titled players | Yes | Rankings; who is live; usernames | 5 s |

- **Freshness:** max-age only says how long the CDN waits before rechecking. The docs give two limits: at most every 12 hours in one place, 24 hours in another [1]. What I saw was fresher: profiles were 2 to 70 minutes old, and one busy player's archive had a game from 24 minutes earlier.
- **Errors:** unknown player 404; malformed username 410. Closed accounts have the status `closed` or `closed:fair_play_violations` [1] (from the docs, not seen live).

## 2. Rules

| Topic | Finding |
|---|---|
| Rate limits | One request at a time is unlimited. Parallel requests may get a 429 [1] |
| Caching | ETag and Last-Modified are supported [1]. A repeat request with an ETag returned 304 |
| User-Agent | Must include a contact email and/or Chess.com username since 20 June 2023, or risk a 403 [2]. My test calls without one still worked, but the bot should follow the rule |
| Name and logo | No use of their trademarks without permission, and links must not suggest affiliation [3]. So: no logo, and no "Chess.com" in the bot's name. Mentioning the name in plain text is my reading of what's reasonable, not legal advice |
| Data use | Non-commercial only; automated access needs permission [3]. A help article allows API apps that don't spam, disrupt or copy Chess.com [4]. **Unconfirmed:** I saw that article only through search results |
| Daily puzzle | Posts must credit Chess.com with a visible text link to the puzzle [1] |

## 3. Proving ownership

- **Recommended: a code in the Location field.** The field appeared for 6 of 7 famous accounts (it's optional). At least one other Discord bot uses a similar idea [5].
- **Unconfirmed:** the delay between saving and the API showing it. Expect minutes, allow for a day. We'll time it in the test channel.
- **Official login (OAuth)** exists, through a request form [6]. **Unconfirmed:** whether hobby projects qualify, how long approval takes, and what details it shares.

## 4. Feature menu

| When | Feature | Value | Cost |
|---|---|---|---|
| MVP | /link, /unlink, /profile, /help | The core | 0-2 calls per command |
| Next | /leaderboard by time control | Friendly rivalry | 1 call per member per refresh |
| Next | Recent games | Quick bragging | 1-2 calls, but files can be large |
| Next | Daily puzzle post | Something every day | 1 call a day; hide the solution |
| Next | Rating milestones (opt-in) | Celebrate progress | 1 call per member per check |
| Later | Head-to-head | Fun between friends | Many monthly archives; needs saved results |
| Later | Notable wins, weekly recap | Keeps people coming back | Regular archive checks |
| Later | Server club, challenges, tournaments | Events | Needs a club. The API is read-only, so the bot can only post links |

## 5. Hosting and stack

| Workers free plan [7][8] | Limit | What it means |
|---|---|---|
| Requests | 100,000 a day | Plenty |
| CPU time | 10 ms per run | Fine for profiles. A 650-game month (2.7 MB) took about 6 ms to read on a PC, so archives are risky |
| Outside requests | 50 per run | Check members in small batches |
| Scheduled jobs | 5 per **account** | Shared with the server's website |
| D1 database | 5 million reads and 100,000 writes a day | Plenty |

- Discord wants a first answer within 3 seconds, then allows 15 minutes to finish it [9]. The bot answers "thinking" first.
- Without a permanent connection the bot can't see members leave. Their link stays until they use /unlink; a scheduled check could fix that later.
- A permanent connection is only needed to react to live messages, joins or presence. That means an always-on process, which this plan doesn't cover. If only the limits get tight, Workers Paid starts at $5 a month [10].

## 6. Questions and answers

1. **Contact for the User-Agent?** Default: a Chess.com username. **Accepted.**
2. **Ownership proof?** Default: Location code now, official login maybe later. **Accepted.**
3. **Who sees /profile replies?** Default: everyone in the channel. **Accepted.**
4. **Where to host?** Default: the existing Cloudflare account, with a separate Worker and database. **Accepted.**

## Sources

1. https://www.chess.com/news/view/published-data-api
2. https://www.chess.com/news/view/breaking-change-user-agent-contact-info-required
3. https://www.chess.com/legal/user-agreement
4. https://support.chess.com/en/articles/9650547-what-is-the-pubapi-and-how-do-i-use-it
5. https://github.com/eyal282/Chess-ELO-Discord-Bot
6. https://www.chess.com/clubs/forum/view/guide-applying-for-oauth-access
7. https://developers.cloudflare.com/workers/platform/limits/
8. https://developers.cloudflare.com/d1/platform/pricing/
9. https://docs.discord.com/developers/interactions/receiving-and-responding
10. https://developers.cloudflare.com/workers/platform/pricing/
