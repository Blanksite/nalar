# Get the morning brief in a private Telegram chat

The optional delivery step runs on GitHub Actions. Once the bot is paired, your computer can be off. The first successful scan after 08:00 Jakarta time normally runs around 08:17 WIB. GitHub can delay scheduled jobs. The Indonesian digest highlights up to six projects, includes promise updates and coverage gaps, and links to the full English report.

## Pair once

1. Use [BotFather](https://t.me/BotFather) to [create a dedicated bot](https://core.telegram.org/bots/tutorial#obtain-your-bot-token). Send `/newbot` and follow the prompts. Keep the token private. Use a fresh bot without a webhook or another client polling for updates.
2. On the computer where GitHub CLI is authenticated for `Blanksite/nalar`, run `npm run telegram:setup` with Node.js 24 or later. Open the full loopback URL printed by the command. The setup service listens on 127.0.0.1 for one hour and is separate from the dashboard.
3. Paste the bot token into the masked field and choose **Check bot**. Follow the private link to your bot and press **Start** in Telegram. You can also send the one-time command shown on the page to that bot directly. Keep both links and the command private. The pairing code expires after 15 minutes.
4. Return to the setup page and choose **Save connection and run Nalar**. The helper verifies the exact code in a private message from the chat owner. It rejects groups and ambiguous matches. It uses [GitHub CLI](https://cli.github.com/manual/gh_secret_set) to store `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` as repository Actions secrets through standard input, then requests a check. It never overwrites existing secrets.

The helper reads up to 100 pending Telegram updates without acknowledging them. [Telegram’s API](https://core.telegram.org/bots/api#getupdates) may return earlier pending updates first. Use a separate bot for Nalar to avoid a backlog or webhook conflicts.

## Delivery behavior

- If a daily brief is ready when you pair, the next eligible run sends it. Otherwise, wait for the next morning. The service does not send yesterday’s report as today’s. If the project list expands after publication, the first delivery can link to the expanded hourly snapshot for that day.
- The workflow runs only on `main` via the schedule or manual dispatch. Only the final delivery step receives the two Telegram secrets. On the public reports branch, `dispatch.json` contains just a date and delivery status. Never include tokens, chat IDs, or pairing links in commits, screenshots, chat messages, or workflow inputs.
- Each send reserves the day first. If Telegram confirms success, subsequent scans skip delivery. A definite rejection allows a later check to retry after settings recover. If the result is uncertain, Nalar leaves the reservation in place to avoid a duplicate. Check your chat and the [run history](https://github.com/Blanksite/nalar/actions/workflows/nalar.yml). An unconfirmed send may be missed.
- To turn delivery off, remove both values from [Actions secrets](https://github.com/Blanksite/nalar/settings/secrets/actions). To replace a bot, revoke the old token in BotFather, remove both secrets, and repeat setup. Preserve the existing delivery receipt to avoid duplicate sends.
