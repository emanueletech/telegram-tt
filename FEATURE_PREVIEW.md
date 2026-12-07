# Feature preview: link clicks and shared channel drafts

This fork of Telegram Web A implements two proposals for channel admins:

- **[Link clicks in post statistics](docs/proposals/link-clicks.md)**: clicks, unique clicks, click-through rate and an
  hourly graph for every link of a post.
- **[Shared drafts for channel admins](docs/proposals/shared-channel-drafts.md)**: drafts that all admins can edit,
  comment on, mark as ready and publish or schedule.

Both need new server methods, described in each proposal. Until they exist, a `FEATURE_PREVIEW=1` build fills the
missing data with stand-ins, and `?demo` runs the app offline with a sample channel.

## Try it

```sh
npm ci
cp .env.example .env
echo "FEATURE_PREVIEW=1" >> .env
npm run dev
```

- **Offline demo, no account needed:** open <http://localhost:1234/?demo>. Any `TELEGRAM_API_ID` and
  `TELEGRAM_API_HASH` values work, because the demo never connects to Telegram.
  - *Link clicks:* open the channel, right-click a post with links and choose **Statistics**.
  - *Shared drafts:* open the channel info, tap **Edit**, then **Drafts**.
- **With your account:** set your own `TELEGRAM_API_ID` and `TELEGRAM_API_HASH` from <https://my.telegram.org>, open
  <http://localhost:1234/> and sign in. Link clicks show placeholder numbers on your posts; drafts are kept in this
  browser only.

## What changed

| Feature | Files |
| --- | --- |
| Link clicks | `src/components/right/statistics/StatisticsLinkClicks.tsx`, `StatisticsOverview.tsx`, `MessageStatistics.tsx`, `src/util/featurePreview/linkClicks.ts` |
| Statistics in the post menu | `src/components/middle/message/MessageContextMenu.tsx`, `ContextMenuContainer.tsx`, `openMessageStatistics` in `src/global/actions/ui/misc.ts` |
| Shared drafts | `src/components/right/management/ManageChannelDrafts.tsx`, `ManageChannelDraft.tsx`, `src/global/actions/api/channelDrafts.ts`, `src/util/featurePreview/channelDrafts.ts` |
| Offline demo | `src/util/featurePreview/demo.ts`, `src/global/featurePreviewDemo.ts`, hooks in `src/api/gramjs/worker/connector.ts` and the `initApi` action |

Without `FEATURE_PREVIEW=1` the app behaves as upstream: the stand-ins and the demo are inert.
