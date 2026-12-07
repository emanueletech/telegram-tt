# Feature preview: post insights with link clicks

This change to Telegram Web A implements **[post insights with link clicks](docs/proposals/link-clicks.md)**: a click
count under every channel post that opens a centered window with views, clicks, click-through rate, the comparison
with the channel average, clicks per link and per hour, where clicks come from (the channel or forwards) and the
channel's top posts by clicks.

It needs new fields in the statistics methods, described in the proposal. Until they exist, a `FEATURE_PREVIEW=1`
build fills them with placeholder numbers, and `?demo` runs the app offline with a sample channel.

## Try it

```sh
npm ci
cp .env.example .env
echo "FEATURE_PREVIEW=1" >> .env
npm run dev
```

- **Offline demo, no account needed:** open <http://localhost:1234/?demo>, open the channel and click the click count
  under a post, or right-click a post and choose **Statistics**. Pick another post in *Top posts by clicks* to compare.
  Any `TELEGRAM_API_ID` and `TELEGRAM_API_HASH` values work, because the demo never connects to Telegram.
- **With your account:** set your own `TELEGRAM_API_ID` and `TELEGRAM_API_HASH` from <https://my.telegram.org>, open
  <http://localhost:1234/> and sign in. Posts in channels where you can view statistics show placeholder numbers,
  stable per post and proportional to its views.
- **Always-on demo build**, as on the live demo: `FEATURE_PREVIEW=demo npm run build:production`.

## What changed

| Part | Files |
| --- | --- |
| Post insights window | `src/components/modals/postInsights/` |
| Click count under posts | `src/components/middle/message/PostInsightsChip.tsx`, `Message.tsx` |
| *Statistics* in the post menu | `src/components/middle/message/MessageContextMenu.tsx`, `ContextMenuContainer.tsx`, `openPostInsights` in `src/global/actions/ui/misc.ts` |
| Link clicks in the full statistics | `src/components/right/statistics/StatisticsLinkClicks.tsx`, `StatisticsOverview.tsx`, `MessageStatistics.tsx` |
| Types | `ApiPostLinkClicks` in `src/api/types/statistics.ts` |
| Placeholder numbers until the server reports clicks | `src/util/featurePreview/linkClicks.ts` |
| Offline demo | `src/util/featurePreview/demo.ts`, `src/global/featurePreviewDemo.ts`, hooks in `src/api/gramjs/worker/connector.ts` and the `initApi` action |

Without `FEATURE_PREVIEW` the app behaves as upstream: the placeholders and the demo are inert.
