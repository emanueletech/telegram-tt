# Link clicks in post statistics

**Problem.** Channel admins see views, reactions and shares for every post, but not whether anyone opened the
links in it. Today they work around this with URL shorteners and UTM tags, which hide the real destination from
readers and still miss clicks on link previews and buttons.

**Proposal.** The statistics of a post gain a *Link Clicks* section:

- total clicks, unique clicks and the click-through rate (unique clicks ÷ views);
- every link of the post (in the text, the link preview and URL buttons) with its clicks and share of the total;
- an hourly graph with one line per link, next to the existing *Interactions* graph.

Posts open the statistics directly from their context menu (*Statistics*), as in the mobile apps.

Clicks are counted only on links that Telegram already opens through its own handler, so no extra tracking reaches the
destination site and readers' privacy is unchanged: admins see only aggregates, never who clicked.

## Proposed API

`stats.messageStats` gains optional fields:

```tl
statsLinkClicks#… url:string clicks:int = StatsLinkClicks;

stats.messageStats#… flags:# views_graph:StatsGraph reactions_by_emotion_graph:StatsGraph
  link_clicks:flags.0?int link_unique_clicks:flags.0?int link_clicks_by_url:flags.0?Vector<StatsLinkClicks>
  link_clicks_graph:flags.1?StatsGraph = stats.MessageStats;
```

`link_clicks_graph` uses the same JSON format as the other `StatsGraph` objects, with one series per link, so clients
render it with the charts they already have.

## In this prototype

| Part | Where |
| --- | --- |
| Types `ApiPostLinkClicks`, `linkClicksGraph` | `src/api/types/statistics.ts` |
| Section in post statistics | `src/components/right/statistics/StatisticsLinkClicks.tsx` |
| *Statistics* in the post context menu | `src/components/middle/message/MessageContextMenu.tsx`, `openMessageStatistics` action |
| Placeholder data until the server reports clicks | `src/util/featurePreview/linkClicks.ts` (only with `FEATURE_PREVIEW=1`) |

The placeholder numbers are stable per post and follow the post's views, so the screen behaves like it would with
real data. Without `FEATURE_PREVIEW=1`, the section appears only when the server returns link clicks.
