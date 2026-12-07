# Post insights with link clicks

**Problem.** Channel admins see views, reactions and shares for every post, but not whether anyone opened the
links in it. Today they work around this with URL shorteners and UTM tags, which hide the real destination from
readers and still miss clicks on link previews and buttons.

**Proposal.** Every channel post with links shows its click count right under it (*🔗 1.1K clicks*), visible only to
admins who can view statistics. Tapping it, or *Statistics* in the post menu, opens **Post insights**, a centered
window that answers "did this post work?" at a glance:

- views, link clicks and click-through rate, plus how the post compares with the channel's average clicks;
- every link of the post (in the text, the link preview and URL buttons) with its clicks;
- an hourly graph with one line per link;
- where clicks come from: readers in the channel or copies forwarded to other chats;
- the channel's top posts by clicks; picking one switches the window to that post, so posts are compared without
  leaving the chat.

The full statistics in the right column keep a *Link Clicks* section with the same data.

Clicks are counted only on links that Telegram already opens through its own handler, so no extra tracking reaches the
destination site and readers' privacy is unchanged: admins see only aggregates, never who clicked.

## Proposed API

`stats.messageStats` gains optional fields:

```tl
statsLinkClicks#… url:string clicks:int = StatsLinkClicks;

stats.messageStats#… flags:# views_graph:StatsGraph reactions_by_emotion_graph:StatsGraph
  link_clicks:flags.0?int link_unique_clicks:flags.0?int link_clicks_from_forwards:flags.0?int
  link_clicks_by_url:flags.0?Vector<StatsLinkClicks>
  link_clicks_graph:flags.1?StatsGraph = stats.MessageStats;
```

`link_clicks_graph` uses the same JSON format as the other `StatsGraph` objects, with one series per link, so clients
render it with the charts they already have.

For the chip under posts, the channel average and the top posts, `postInteractionCountersMessage` (already returned
in `recent_posts_interactions` of `stats.broadcastStats`) gains `link_clicks:flags.0?int`, and `messageViews`
(returned by `messages.getMessagesViews`, which clients already poll for view counters) gains the same optional field
for admins. The average is computed by the client over the recent posts that have links.

## In this prototype

| Part | Where |
| --- | --- |
| Types `ApiPostLinkClicks`, `linkClicksGraph` | `src/api/types/statistics.ts` |
| Post insights window | `src/components/modals/postInsights/` |
| Click count under posts | `src/components/middle/message/PostInsightsChip.tsx`, `Message.tsx` |
| *Statistics* in the post context menu | `src/components/middle/message/MessageContextMenu.tsx`, `openPostInsights` action |
| Section in the full statistics | `src/components/right/statistics/StatisticsLinkClicks.tsx` |
| Placeholder data until the server reports clicks | `src/util/featurePreview/linkClicks.ts` (only with `FEATURE_PREVIEW=1`) |

The placeholder numbers are stable per post and follow the post's views, so the screen behaves like it would with
real data. Without `FEATURE_PREVIEW=1`, the section appears only when the server returns link clicks.
