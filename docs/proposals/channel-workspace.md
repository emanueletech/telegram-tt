# Channel workspace for admins

**Problem.** Channels run by a team prepare posts outside Telegram (a group chat, a shared document, Saved Messages)
and paste them in when they are ready. Composer drafts are personal, so a co-admin can't review a post, see what
someone changed, comment on a sentence, plan when it goes out or check how it will look.

**Proposal.** A workspace for the admins who can post, opened from the channel header (or *Manage Channel →
Workspace*), in a window at the center of the screen:

- **Board.** Drafts in two columns, *In progress* and *Ready to publish*, next to the posts already scheduled. Drag a
  draft between columns to change its state. Cards show the cover photo, the planned date, who worked on the draft
  and the open comments.
- **Calendar.** A week with scheduled posts and planned drafts. Drag a draft from *Not planned* onto a day to plan it,
  or to another day to move it.
- **Draft editor.**
  - Photos and videos: drop them in, reorder them, remove them.
  - Comments for admins only: select words in the post to comment on them, `@mention` an admin, resolve a thread when
    it's done.
  - History: every save is a version. Selecting a version shows what that admin changed, in their color: added words
    highlighted, removed words struck through, added and removed media marked. Any version can be restored.
  - Preview: the post as subscribers will see it, on a phone or a desktop, in light or dark mode.
  - Publish now or schedule; the draft then leaves the workspace and the post follows the normal flow (signatures,
    admin log, scheduled messages).

Subscribers never see drafts, versions or comments.

## Proposed API

```tl
channelDraftMedia#… id:long media:InputMedia = ChannelDraftMedia;
channelDraftVersion#… id:long editor_id:long date:int message:string entities:flags.0?Vector<MessageEntity>
  media_ids:Vector<long> = ChannelDraftVersion;
channelDraftComment#… flags:# resolved:flags.0?true id:long author_id:long date:int message:string
  quote:flags.1?string mentions:flags.2?Vector<long> = ChannelDraftComment;
channelDraft#… flags:# ready:flags.0?true id:long author_id:long last_editor_id:long date:int edit_date:int
  planned_date:flags.1?int message:string entities:flags.2?Vector<MessageEntity> media:Vector<MessageMedia>
  comments_count:int unresolved_comments_count:int versions_count:int = ChannelDraft;

channels.getDrafts#… channel:InputChannel hash:long = channels.Drafts;
channels.saveDraft#… flags:# channel:InputChannel id:flags.0?long message:string
  entities:flags.1?Vector<MessageEntity> media:Vector<InputMedia> = ChannelDraft;
channels.setDraftState#… flags:# ready:flags.0?true channel:InputChannel id:long = ChannelDraft;
channels.setDraftPlannedDate#… flags:# channel:InputChannel id:long planned_date:flags.0?int = ChannelDraft;
channels.deleteDraft#… channel:InputChannel id:long = Bool;
channels.getDraftVersions#… channel:InputChannel id:long = Vector<ChannelDraftVersion>;
channels.restoreDraftVersion#… channel:InputChannel id:long version_id:long = ChannelDraft;
channels.getDraftComments#… channel:InputChannel id:long = Vector<ChannelDraftComment>;
channels.addDraftComment#… flags:# channel:InputChannel id:long message:string quote:flags.0?string
  mentions:flags.1?Vector<InputUser> = ChannelDraftComment;
channels.toggleDraftCommentResolved#… channel:InputChannel id:long comment_id:long resolved:Bool = Bool;

updateChannelDraft#… channel_id:long draft:ChannelDraft = Update;
updateChannelDraftDeleted#… channel_id:long draft_id:long = Update;
updateChannelDraftComment#… channel_id:long draft_id:long comment:ChannelDraftComment = Update;
```

A mention notifies the mentioned admin. Publishing reuses `messages.sendMessage` / `messages.sendMultiMedia` (with
`schedule_date` for scheduling) followed by `channels.deleteDraft`, or a `publish` flag on `channels.deleteDraft` if the
server should do both atomically.

## In this prototype

| Part | Where |
| --- | --- |
| Types | `src/api/types/channelDrafts.ts` |
| Actions | `src/global/actions/api/channelDrafts.ts` |
| Workspace window, board, calendar | `src/components/modals/channelWorkspace/` |
| Draft editor, history, preview | `DraftEditor.tsx`, `DraftPreview.tsx` in the same folder |
| Word-level changes | `src/util/textDiff.ts` |
| Entry points | `src/components/middle/HeaderActions.tsx`, `src/components/right/management/ManageChannel.tsx` |
| Stand-in for the server methods above | `src/util/featurePreview/channelDrafts.ts` (only with `FEATURE_PREVIEW=1`) |

The stand-in keeps drafts in `localStorage`, so in the prototype they are shared between tabs of one browser, not yet
between admins. Each of its functions matches one method above, so replacing it with `callApi` is the only change the
real feature needs on the client.
