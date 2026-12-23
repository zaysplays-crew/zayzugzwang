# Changelog

All changes members would notice are listed here. The bot is in testing, so versions start with 0.

## 0.1.1 – 2026-12-24

- Commands now start with `zz-` so they stand out among the server's other bots: `/zz-link`, `/zz-profile`, `/zz-unlink` and `/zz-help`.
- `/zz-unlink` now asks first, with a red **Unlink & delete my data** button and a grey **Cancel** button. Nothing is deleted until you press the red one.
- Linking should usually be quicker. The instructions now say to wait about a minute after saving your code before tapping **Check now**, because tapping too early can leave an old copy of your profile in Chess.com's cache for up to about half an hour.

## 0.1.0 – 2026-12-24

First version, for testing in a private channel.

- `/link` connects your Chess.com account. You prove it's yours by putting a short code in the Location box of your Chess.com profile, then tapping **Check now**.
- `/profile` shows your chess ratings, or another member's.
- `/unlink` disconnects your account and deletes everything saved about you.
- `/help` explains the above.
