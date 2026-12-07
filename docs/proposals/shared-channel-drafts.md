# Shared drafts for channel admins

**Problem.** Channels run by a team prepare posts outside Telegram (in a group chat, a shared document, Saved
Messages) and copy them into the channel when they are ready. Drafts in the composer are personal, so a co-admin can't
review a post, fix a typo or say "ready" before it goes out.

**Proposal.** *Manage Channel → Drafts* is a space visible only to admins who can post:

- any of them can start a draft; the others see it, edit it and mark it *Ready to publish*;
- every draft has a thread of comments for admins only, so reviews stay next to the post;
- the list shows who edited each draft last, when, its state and the number of comments;
- from a draft, an admin publishes it now or schedules it; the draft then disappears from the list.

Subscribers never see drafts or comments. Publishing uses the normal flow, so signatures, scheduling and the admin log
keep working as today.

## Proposed API

```tl
channelDraft#… flags:# id:long author_id:long last_editor_id:long date:int edit_date:int ready:flags.0?true
  message:string entities:flags.1?Vector<MessageEntity> comments_count:int = ChannelDraft;
channelDraftComment#… id:long author_id:long date:int message:string = ChannelDraftComment;

channels.getDrafts#… channel:InputChannel hash:long = channels.Drafts;
channels.saveDraft#… flags:# ready:flags.0?true channel:InputChannel id:flags.1?long message:string
  entities:flags.2?Vector<MessageEntity> = ChannelDraft;
channels.deleteDraft#… channel:InputChannel id:long = Bool;
channels.getDraftComments#… channel:InputChannel draft_id:long = Vector<ChannelDraftComment>;
channels.addDraftComment#… channel:InputChannel draft_id:long message:string = ChannelDraftComment;

updateChannelDraft#… channel_id:long draft:ChannelDraft = Update;
updateChannelDraftDeleted#… channel_id:long draft_id:long = Update;
```

Publishing reuses `messages.sendMessage` (with `schedule_date` for scheduling) followed by `channels.deleteDraft`, or a
`publish` flag on `channels.deleteDraft` if the server should do both atomically.

## In this prototype

| Part | Where |
| --- | --- |
| Types `ApiChannelDraft`, `ApiChannelDraftComment` | `src/api/types/channelDrafts.ts` |
| Actions `loadChannelDrafts`, `saveChannelDraft`, `deleteChannelDraft`, `addChannelDraftComment`, `publishChannelDraft` | `src/global/actions/api/channelDrafts.ts` |
| Drafts list and draft screens | `src/components/right/management/ManageChannelDrafts.tsx`, `ManageChannelDraft.tsx` |
| Entry in *Manage Channel* | `src/components/right/management/ManageChannel.tsx` |
| Stand-in for the server methods above | `src/util/featurePreview/channelDrafts.ts` (only with `FEATURE_PREVIEW=1`) |

The stand-in keeps drafts in `localStorage`, so in the prototype they are shared between tabs of one browser, not yet
between admins. Each of its functions matches one method above, so replacing it with `callApi` is the only change the
real feature needs on the client.
