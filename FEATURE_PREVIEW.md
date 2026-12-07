# Feature preview: channel workspace for admins

This change to Telegram Web A implements the
**[channel workspace for admins](docs/proposals/channel-workspace.md)**: a board and a calendar of drafts that all
admins can edit, with photos and videos, comments on selected words and `@mentions`, the history of what each admin
changed, a preview on phone and desktop, then publish or schedule.

It needs new server methods, described in the proposal. Until they exist, a `FEATURE_PREVIEW=1` build keeps drafts in
the browser, and `?demo` runs the app offline with a sample channel.

## Try it

```sh
npm ci
cp .env.example .env
echo "FEATURE_PREVIEW=1" >> .env
npm run dev
```

- **Offline demo, no account needed:** open <http://localhost:1234/?demo>, open the channel and click the workspace
  button next to search in its header. Any `TELEGRAM_API_ID` and `TELEGRAM_API_HASH` values work, because the demo
  never connects to Telegram.
- **With your account:** set your own `TELEGRAM_API_ID` and `TELEGRAM_API_HASH` from <https://my.telegram.org>, open
  <http://localhost:1234/> and sign in. The workspace appears in channels where you can post; drafts stay in this
  browser only.
- **Always-on demo build**, as on the live demo: `FEATURE_PREVIEW=demo npm run build:production`.

## What changed

| Part | Files |
| --- | --- |
| Workspace window, board, calendar, draft editor, preview | `src/components/modals/channelWorkspace/` |
| Entry points | `src/components/middle/HeaderActions.tsx`, `src/components/right/management/ManageChannel.tsx` |
| Actions and state | `src/global/actions/api/channelDrafts.ts`, `src/api/types/channelDrafts.ts`, `channelDrafts` in the global state, `channelWorkspace` in the tab state |
| Word-level changes between versions | `src/util/textDiff.ts` |
| Stand-in for the server methods | `src/util/featurePreview/channelDrafts.ts` |
| Offline demo | `src/util/featurePreview/demo.ts`, `src/global/featurePreviewDemo.ts`, `public/feature-preview/`, hooks in `src/api/gramjs/worker/connector.ts` and the `initApi` action |

Without `FEATURE_PREVIEW` the app behaves as upstream: the stand-in and the demo are inert.
