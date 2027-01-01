# Dependency graph

Which Use Cases call which Facades. Update this whenever a feature or use case is added.

The audit log is **infrastructure**, not a feature: it lives in `src/lib/activity` beside
`lib/auth-guards` and `lib/mailer`, so any layer may write a history line. That is why
`change-member-role`, `submit-pilot-applications` and `claim-account` are gone — each
coordinated exactly one feature plus the log, which AGENTS.md says is not a use case. Their
logic sits in the facade that owns the domain rule (`membership.changeMemberRole` carries the
"cannot change your own role" rule; `accounts.claimAccount` the claim), and the Action calls
that facade directly.

`decide-pilot-application` is gone for the same reason. Once the decision emitted
`pilotApplication.decided` instead of calling the activity log and the mailer itself, it
coordinated one facade and nothing else, so it collapsed into `membership.decideApplication`
— which now owns the transaction the `Event` row commits in — and `app/admin/members/actions`
calls that facade directly. Its old work is two listeners in the worker.


| Use case | Facades it coordinates | Why it exists |
| --- | --- | --- |
| `build-session-access` | `chapters`, `membership` | The session payload needs the user's country-admin scopes (chapters) *and* their chapter memberships (membership). Two facades → a use case. |
| `onboarding-progress` | `admins`, `chapters`, `legal`, `membership`, `profile` | An open admin invite (`admins.openInviteOf`) sends a brand-new invitee to the invite instead of the role choice. Whether the accepted terms are the edition in force comes from `legal.editionOf`, and it sends admins too to the terms interstitial (`owesCurrentTerms`, also asked by the admin invite action). How far someone got is spread across three tables: which chapter they joined, what they consented to, whether a rider profile exists. Read by the `/onboarding` resolver and by every step that draws the progress dots. |
| `settle-passenger-location` | `membership`, `profile` | "Where do you live" and "which chapter serves you" are one answer given on one screen, but two features own the two halves. `settleCaretakerLocation` joins a caretaker the same way and marks the account `managesOthers`, so the profile step asks who will ride. |
| `accept-onboarding-consent` | `legal`, `membership`, `person-profiles`, `profile` | Records the accepted terms version, the safety agreement and the privacy notice version the person read, grants the optional health consent, and, when a QR preset skipped the location step, performs the join it would have done. |
| `accept-current-terms` | `legal`, `profile` | The terms interstitial: stores the current terms edition (`legal`) on the account (`profile`), and the privacy notice edition for an account past the consent step. |
| `complete-onboarding-profile` | `membership`, `passengers`, `profile` | Writes the account's own details, creates the rider profile a ride will point at, and stamps `onboardedAt`. The welcome mail is no longer sent here: `profile.completeOnboarding` emits `user.onboarded` and the pipeline does the rest, exactly once. `completeCaretakerOnboarding` is the caretaker branch: it adds every rider they book for (each with its own pickup place), names the account and marks it `managesOthers`. |
| `add-managed-rider` | `membership`, `passengers`, `profile` | A passenger starts or keeps booking for someone else after onboarding: the rider lands in the chapter of the riders already managed (or the caretaker's passenger membership), which only `membership` can confirm, and the account is marked `managesOthers`. |
| `notifications/notify` | `notifications` (+ the kinds) | The generic listener. A kind names the recipients and the parameters; this writes one inbox row each and queues push and email per the kind's policy. Runs in the worker, from an event, with no session. |
| `notifications/deliver-email` | `notifications`, `profile`, `chapters` (+ `activity`, `mailer`) | One email for one `Notification`, in the recipient's own locale (hence `profile`), with the attempt recorded on the `Delivery` row. A delayed `ifNoPush` job re-checks here whether the push landed or the row was already read. `chapters.getSettings` supplies the chapter's reply-to, so an answer goes back to the chapter the mail was about. A kind that names `attachments` (the scheduled Ride Request's `.ics`) has them rendered with `lib/ics` and attached. A booking that asks for an answer gets its Accept and Decline links signed here for the one recipient (`lib/crypto/booking-answer-signature`), so no token is stored or queued. |
| `notifications/deliver-push` | `notifications`, `profile` (+ `lib/push`) | One push for one `Notification`: the recipient's opt-in and device tokens, the locale for the copy, `sendPush` through `firebase-admin`, and dead tokens pruned from the `device` table. A kind may also carry a `chapterAllowsPush` hook, which the notification kinds answer from `chapters`. Missing credentials are a `skipped` row, not a retry. |
| `notifications/inbox` | `notifications` (+ the kinds) | The bell's read model: stored payloads rendered back into `{ title, body, href }` in the reader's locale, plus the unseen count. Its kind lookup is non-throwing, so a retired kind leaves a gap in the list instead of blanking the bell. |
| `member-home` | `chapters`, `membership` | Where a member belongs: their memberships, their open applications and the chapter rows behind both. `cache()`d, because the sidebar subtitle and the home's chapter cards ask it in the same request from two different Suspense boundaries. |
| `update-own-details` | `passengers`, `profile` | `birthDate` and `gender` are deliberately duplicated onto the rider row an account books its own rides with, so one edit in the account surface has to reach both. A name-only edit stops at `profile` — splitting one string back into `firstName`/`lastName` would be lossy. |
| `invite-admin` | `accounts`, `admins`, `chapters`, `profile` | Inviting a superadmin or a country admin by email: `chapters` confirms the country (and that the person does not look after it already), `accounts` provisions an account for an unknown address so the invite never fails silently, `profile` seeds a new account's language from the inviter's, and `admins.createInvite` writes the 7-day invite and emits `adminInvite.created`, which the pipeline mails and puts in the bell. Nothing is granted here. |
| `accept-admin-invite` | `admins`, `chapters`, `profile` | The invitee takes the role: the invite must be theirs, open and unexpired (`admins`), and they must own a passkey (`profile.countPasskeys`). A superadmin invite is claimed and the role added in one transaction (`admins.acceptSuperadminInvite`); a country admin invite is claimed, then `chapters.appointCountryAdmin` writes the row for the invite's own country, and the claim is released again if that fails. Removing a superadmin or withdrawing an invite is single-feature, so those Actions call `admins` directly. |
| `provision-assisted-passenger` | `accounts`, `membership`, `passengers`, `profile`, `activity` | An admin adds a passenger at the door. With a helper whose contact already has an account, `passengers` stores a care request and nothing else happens until they answer; otherwise `accounts` creates the account (the helper's, as caretaker, or the rider's own), `membership` joins it, `passengers` adds the rider and, for a new caretaker, announces the invitation. |
| `respond-care-request` | `membership`, `passengers`, `profile` | Someone answers an admin's request to look after a rider: `passengers` turns the request into a rider, or, for a link request, makes them the manager of a rider who already rides with their own account (or closes it), and only on yes does `membership` join them to the chapter as a passenger and `profile` mark the account `managesOthers`. |
| `link-carer` | `membership`, `passengers` | An admin asks a member of a rider's chapter (`membership.getMemberRoles`) to look after a rider who books with their own account. `passengers.requestCareLink` records a pending care request naming the rider and emits `care.requested`; nothing changes until the carer answers through `respond-care-request`. |
| `invite-chapter-user` | `accounts`, `membership`, `profile`, `training`, `person-profiles` (+ `activity`) | Provisioning the account, seeding the invitee's language from the inviter's, and granting the chapter roles are three features. `skipTraining` with the pilot role adds a blanket `experienced` exemption (`training`) and confirms the in-person training by the inviter (`person-profiles`, plus the `inPersonTrainingConfirmed` history line), so the pilot is ready at once. It sends nothing: `membership.inviteMember` emits `member.invited` and the pipeline mails it. |
| `manage-chapter` | `chapters`, `fleet`, `training`, `activity` | Creating, editing or deleting a chapter is a `chapters` write plus the history line that makes it legible on the chapter's own page. A new chapter gets its default storage location from `fleet`. `chapters.diffChapter` turns one autosave into one `chapterUpdated` event per field that actually changed (a moved pin and its new address fold into one `location` change), and the delete event is recorded *global* because the row it would point at is gone. |
| `manage-country` | `chapters`, `training`, `activity` | Deleting a country takes every chapter under it (the relation restricts, so the service deletes both in one transaction) and writes the history: one `countryDeleted` line plus a `chapterDeleted` line per chapter, all recorded *global* because the rows they would point at are gone. |
| `chat/chat-inbox` | `chat`, `profile` (+ `lib/realtime` presence) | A conversation row is a chat row, a name and a face from `profile`, and a green dot from Redis. `getInbox` and `syncInbox` share one batched `profile.getProfiles` and one pipelined `isOnline`, so an inbox of fifty costs three queries. |
| `chat/conversation-view` | `chat`, `profile`, `membership`, `chapters`, `admins` (+ `ride-chat`, `chat-people`, `lib/realtime` presence) | The same join for one open thread: the summary, its members with names, avatars and presence, and the first page of messages. Members come managers first, then who may manage, then everyone else by name, 200 at a time (`listMoreMembers` serves the next pages to the info panel; `memberCount` carries the truth). Because the thread must name everyone in it, the view also carries the people in the loaded messages who are not on that first page (`chat-people`) and the read position of every member, so "seen by" counts the whole group. It reuses `chat-inbox`'s `displayOf`, so the list row and the thread header never name a conversation differently. For a group it also marks which members may manage it (`group-scope.mayRunGroups`: pilots and admins of its chapter from `membership.getMembersRoles`, the country's admins from `chapters`, superadmins in one batched `admins.superadminsAmong`); a manager gets every member id and every possible successor. |
| `chat/chat-people` | `chat`, `profile` (+ `chat-inbox` photos) | Names and faces for people a thread mentions who are not in its member page: senders, reply authors, the typing. Only a member of the conversation asks, and only for its current members or people who sent a message in it (`chat.knownPeopleAmong`), at most 100 per call; photos follow the viewer's rights through `chat-inbox`'s `visiblePhotoUrls`. |
| `chat/start-direct-chat` | `chat`, `profile`, `membership`, `chapters`, `admins` | Reach is the rule that needs four features: find the person by exact email or E.164 (`profile`), then allow it only when both share a chapter (`membership`), or the viewer is a superadmin, a chapter admin over one of the target's chapters, or the country admin above one (`chapters`). The first shared chapter is what the conversation stores as its `chapterId`, which is what oversight later reads. The search inside one chapter, the fallback of the group picker, only answers someone who may run groups there (`group-scope.mayRunGroups`, hence `admins`). |
| `chat/create-group-chat` | `chat`, `membership`, `chapters`, `admins` | Only someone who may run groups in the chapter creates one (`group-scope.mayRunGroups`: pilots and admins of the chapter, its country's admins, superadmins), and every initial member must belong to the chapter. `listGroupCandidates` hands the same people that roster with roles, so the "New group" drawer can add all pilots, admins or passengers at once; only admins of the chapter may tie the group to a role (`tiesRoles`), which then starts with every holder of it from the same roster read (`followsRole`, `roleMemberUserIds`). |
| `chat/manage-group-chat` | `chat`, `membership`, `chapters`, `profile`, `admins` | The owner reshaping a group from its info panel. Adding people needs the group's chapter roster (`membership`) and their names for the joined lines (`profile`); removing needs the name; tying to a role needs the admin check (`chapters` for the country) and the role's holders. Only someone who may run groups in the chapter (`group-scope.mayRunGroups`: its pilots and admins, the country's admins, superadmins) manages a group, never passengers; taking over a group nobody manages is for admins of the chapter who are in it. Making someone a manager and leaving with a successor need their names (`profile`) for the system lines; renaming and managing also check that the manager still belongs to the chapter or administers it. The announcement switch goes through the same owner check (`setGroupAnnouncement`), so a ride chat or a manager who has lost the right cannot flip it; muting touches only `chat`, so that Action calls the facade directly. |
| `chat/follow-role-groups` | `chat`, `membership`, `profile` | The worker's answer to a role change: `membership.getMemberRoles` reads the person's roles now, `profile` gives the name the joined/left line keeps, and `chat.followRoleChange` adds or removes them in every role group of the chapter. Roles are read again after a change, so a second change landing meanwhile is not lost. The worker runs `review-group-managers` for the same event first, so a manager who lost the right is an ordinary member by the time the sync looks at them. |
| `chat/review-group-managers` | `chat`, `profile`, `membership`, `chapters`, `admins` | After a change to what someone may do, they step down in every hand-made group they may no longer run (`group-scope.mayRunGroups` across `membership`, `chapters` and `admins`), with their name (`profile`) on the system line. Nobody is promoted. Chapter role changes run it right before `follow-role-groups`; losing the country admin or superadmin role runs it on its own. |
| `chat/leave-chapter-groups` | `chat`, `profile` | Someone removed from a chapter leaves every hand-made group of it (`chat.leaveGroupsOfChapter`), with their name (`profile`) on the "departed" line; a group they were the last one in is deleted. Runs on `member.roleChanged` with `change: "remove"`, first in the `followRoleGroups` job, before managers step down and role groups sync. |
| `chat/oversight` | `chat`, `profile` | Maps an `AdminScope` plus the active scope to chapter ids and names the participants of a direct conversation. It authorises nothing itself — the page runs `requireAdminScope` and re-guards on the conversation's own `chapterId`. |
| `chat-notifications/notify-chat-message` | `chat`, `profile`, `notifications` (+ `lib/realtime` presence, BullMQ) | The `chat.messageSent` listener. Drops the sender, then per recipient in chunks of 25: mute, `presence.isFocusedOn`, preference, device tokens — a `chat` push job for anyone reachable, a debounced `chat-digest` mail job for anyone not. Writes no `Notification` row: chat never appears in the bell. |
| `chat-notifications/deliver-chat-push` | `chat`, `profile`, `notifications` (+ `lib/push`) | One banner for one message, re-deciding at wake-up: still unread, still unmuted, still opted in. Titled "Anna Berg" or "Anna Berg · Saturday crew", body stripped of markdown to 140 characters, collapsed per conversation so ten messages are one banner. |
| `calendar-feed` | `calendar-feeds`, `membership`, `passengers`, `rides` (+ `lib/ics`) | One poll of a subscribed calendar: `calendar-feeds` turns the address into an owner (signature first, then the row, then the ban check), `membership` says where that owner may read rides as a pilot (`/pilot`'s rule: the pilot role in the ride's chapter), `passengers` gives the riders they manage plus their own rider row, and `rides` returns the union. No feed names a rider or shows a pickup address; only an announced event shows its place. The strings come from the owner's stored locale, because a poll carries no session. Called only from the feed route `/api/calendar/[file]`. |
| `schedule-ride` | `chapters`, `fleet`, `membership`, `passengers`, `rides` (+ `pilot-readiness`) | `chapters.getSettings` also says whether the chapter lets pilots sign up, which decides whether a ride still short of pilots emits `ride.opened`, and its staffing and demand windows, inside which a new ride counts as checked. Whether a chapter may use a trishaw (its location, a pool it was approved for, the status) is the fleet's rule; the reservation under a row lock is the calendar's. `scheduleRideAt` reads the chapter's time zone from `chapters` to turn the drawer's wall-clock slot into instants, and a functional round trip into two windows. Riders and pilots named at scheduling are checked in one batch each (`passengers.getPassengers`, `membership.getMembersRoles`). Riders an admin books are asked whether they can come (`askRiderIds`), except those whose account the admin is (`passengers.isAccountOf`) and those who were on the Ride Request (`requestRiderIds`). `allocateTrishaws` takes the ride scope the Action already read and checks only the trishaws being *added*, so one grounded after allocation stays on the ride with a warning instead of blocking every other edit. `trishawChoicesForRide` and `freeTrishawsInWindow` ask `rides.bookedTrishawIds` which of the chapter's trishaws any live ride holds in the window, whichever chapter booked it, because a pooled bike booked by the neighbour is still booked. `busyCrewInWindow` turns the same wall-clock slot into windows and asks `rides.busyCrewIds` which of the chapter's pilots and passengers are already on a ride then. |
| `sign-up-for-ride` | `chapters`, `membership`, `rides` (+ `pilot-readiness`) | A pilot signing up for an open ride needs the `pilot` role on the membership row of the ride's chapter (not the session's admin reach — a country admin is not a pilot there), the chapter's `pilotsMaySelfAssign`, and to be ready to ride there (`assertPilotsReady`, the same gate as admin staffing); the seat is taken under the ride's lock by `rides.selfAssign`. `withdrawFromRide` reads the chapter's `staffingCheckLeadHours` for `rides.withdraw`. |
| `open-rides` | `chapters`, `rides` | Which of a pilot's chapters let pilots sign up is a chapter setting; which rides there still need a pilot is the calendar's. Read by `/pilot/rides` and the pilot's ride page. |
| `staffing-check` | `chapters`, `rides` | Each chapter sets its own staffing window, so the chapters are grouped by it and each group reads only the unchecked rides already inside it. `rides.checkStaffing` stamps and emits in one transaction. Runs in the worker, from `ride-sweep`. |
| `ride-sweep` | (`staffing-check`, `ride-reminders`, `ride-chat`) | The worker's five-minute pass: over upcoming rides the staffing check, the rider and pilot reminders and the demand check, then the chats of rides that ended a day ago, which it locks (`freezePastRideChats`), one after another. One that fails is logged and the others still run; the run then fails, so the monitor sees it. |
| `ride-reminders` | `chapters`, `rides` | Lifecycle 4C and 5B. Each chapter sets its own leads (`riderReminderLeadMinutes`, `volunteerReminderLeadMinutes`, `demandCheckLeadHours`), so the chapters are grouped by lead and each group reads only the rides already inside it, at most 50 a run. `rides.sendReminder` and `rides.checkDemand` stamp the ride's marker and emit in one transaction under its lock. Runs in the worker, from `ride-sweep`. |
| `cancel-own-seat` | `passengers`, `rides` | Lifecycle 5B-b: an account gives up a seat only of a rider it books for, or its own (`passengers.listRidersOfAccount`); the seat is freed under the ride's lock (`rides.cancelSeat`). |
| `answer-booking` | `passengers`, `profile`, `rides` | The rider's side accepts or declines a seat an admin booked (`rides.answerBooking`), and what the page behind the mail link shows (`bookingAnswerView`). The account must be the rider's own or managing one at that moment (`passengers.isAccountOf`) and not banned (`profile.isLockedOut`), so a link outlives neither a hand-over nor a booking an admin took back. Called by `answerBookingAction` (signed in, the ride page) and `answerBookingLinkAction` (no session, the signed link). |
| `ride-chat` | `chat`, `membership`, `profile`, `rides` | A ride's chat holds its pilots and riders' accounts (`rides`) and the chapter's admins (`membership`). An event's chat opens when it is scheduled, takes in every account with a seat still taken, is owned by the chapter's admins, names whoever joins or leaves (`profile.getProfiles`) and is frozen when the event is cancelled (`freezeCancelledEventChat`, `rides.getRideFacts`), after which only its owners may reopen it (`continueChat`, called by `continueConversationAction`; `eventOfChat` tells the thread); a personal ride's opens once a pilot is on it and takes in the riders' accounts only when they are one household, so riders of different households never meet in it; `chat.syncRideConversation` keeps the members in step. `freezePastRideChats` locks a ride's chat a day after the ride ends, once per ride (`rides.listChatsToFreeze`, `rides.markChatFrozen`); anyone in it may reopen it. Called by the `syncRideChat` worker listener; after a hand-over, `syncRiderChats` syncs every ride still ahead of the rider (`rides.upcomingRideIdsOf`). |
| `leave-ride-crews` | `chat`, `rides` (+ `ride-chat`) | The `member.roleChanged` listener for a demotion or removal. Every ride chat of the chapter the person is in (`chat.listRideChatsOf`) is synced, which drops a former pilot or admin. Someone who stops piloting keeps their assignment rows, so each upcoming ride they were on notes it in its history and is checked for pilots again (`rides.vacatePilotSeats`, one transaction, last). |
| `book-event-seat` | `passengers`, `rides` | An account books seats on an announced event only for riders it manages, in the event's chapter (`passengers`); the seats are counted under the ride's lock (`rides.bookSeats`). |
| `staff-ride` | `membership`, `rides` (+ `pilot-readiness`) | An admin may put only someone holding the `pilot` role in the ride's own chapter on it, and only once `assertPilotsReady` passes; that role is membership's, the assignment the calendar's. Taking a pilot off is single-feature, so that Action calls `rides.unassignVolunteer` directly. |
| `book-rider` | `passengers`, `rides` | A rider joins a ride of their own chapter only; which chapter a rider belongs to is the passengers' rule, and so is whether the admin is the rider's own account: anyone else is asked whether they can come (`asks`). Removing a rider calls `rides.cancelBooking` directly. |
| `report-damage` | `fleet`, `rides` | A pilot may report only on a ride they were assigned to and a trishaw that was on it (`rides`); the damage, the grounding and the `trishaw.damageReported` event are `fleet`'s. The upcoming rides a grounding endangers come from `rides` and travel in the event. |
| `leave-pool` | `fleet`, `rides` | Leaving is blocked while the chapter still has future rides with the pool's trishaws — that count is the calendar's. |
| `activity-report` | `chapters`, `membership`, `passengers`, `accounts`, `rides` | The Reports dashboard and the Overview KPI strip. `chapters` gives the scope's zones, pins and countries; `rides` the ride facts, the pure aggregation and who rode in the last 12 months; `membership` the pilot members and `passengers` the riders of the scope for active/inactive; names come from `accounts` and `passengers` only when `includePeople` (chapter scope). `"use cache"` tagged through `lib/cache-tags` (`reports` plus one `reports:chapter:<id>` per chapter); the admin Server Actions call `invalidateReports` from `lib/cache-tags`, not the use case. |
| `admin-overview` | `rides`, `ride-requests`, `membership`, `fleet`, `profile` (+ `pilot-readiness`, `lib/activity`) | The admin Overview below the KPI strip. `needsAttention` is the inbox: unstaffed rides of the next seven days and the week's agenda (`rides.listRidesInRange`), pending requests (`rideRequests.listPending`), pending pilot applications (`membership.listApplications`), open damages on trishaws the scope reaches (`fleet.listOpenDamages`) and pilots not yet ready (`membership.listPilotMembers` → `readinessForChapters`, names from `profile`). `weekAhead` feeds *This week*, `recentActivity` the side feed (`activity.listForChapters`). Every list is asked for the page's `scopeChapters` only and filtered to them again on the way out, so nothing outside the active scope reaches the page. |
| `move-trishaw` | `fleet`, `rides` | A move is refused while a chapter that would lose the trishaw (it reaches the old location but not the new one) still has future rides with it. Who reaches a location is the fleet's rule; the count is the calendar's. |
| `trishaw-history` | `fleet`, `rides` | One timeline from rides (with pilots), damages and the trishaw log. |
| `finish-ride` | `chapters`, `fleet`, `membership`, `rides` | The pilot's page after the ride: the chapter's post-ride instructions, per trishaw its location's return instructions and access code, who rode, the pilot's own debrief and how to reach the chapter when the ride did not happen (`membership.listChapterAdminPhones`, the chapter's reply-to address) — only for the ride's own pilots. Nothing on it closes the ride. `pickupView` gives the assigned pilot's ride page the same locations from 24 hours before the ride, or from the close of the chapter's staffing window when that is later. |
| `ride-link` | `passengers`, `rides` | Where one reader sees one ride. A ride notification reaches the pilot, the riders' accounts and the admins with the same `/rides/{id}` link; the assigned pilot's page wins, then the page of an account managing a rider on it. Called only from the deep-link route `/rides/[rideId]`, which checks the session and the ride id, resolves member access through `rideLinkFor` and falls back to the admin page only for an admin of the ride's chapter (or a superadmin); the page it lands on guards the data it renders. |
| `chat-notifications/deliver-chat-digest` | `chat`, `profile`, `notifications` (+ `lib/mailer`) | One grouped mail for everything unread in one conversation, for a recipient push cannot reach. Re-checks membership, unread, mute, preference and *still no push* before decrypting a single row. |
| `person-access` | `chapters`, `membership`, `passengers`, `person-profiles`, `profile` | Who may see or edit a person: `self`, `manager`, `admin`, `peer` or nothing. A peer is an approved pilot of one of the person's chapters, or a rider or manager looking at a pilot of their chapter; riders never see each other. Health details only with recorded consent, and only for the chapter the person rides in. |
| `file-access` | `person-profiles`, `rides`, `fleet`, `chapters`, `embeds` (+ `person-access`, `training-access`) | The read rule behind `/api/files/[id]`: a profile photo is readable exactly when its person is (`person-access`), a ride photo by `rides.photoReadRule`, a lesson attachment by `training-access.readableTrainingAttachment` (admins of the lesson's owner, admins who see a base lesson's course, learners who have the lesson), everything else by `fleet.fileReadRule`. Signed out, a photo of an ended announced event is served only while `embeds.showsPastPhotos` says an embed covering its chapter opted in. |
| `public-embed` | `chapters`, `embeds`, `rides` | An embed on a chapter's website: `embeds` holds the scope and settings, `chapters` expands a country to its chapters, `rides` reads the announced events. Anonymous; strips photos from ended events unless the embed opted in, and returns `null` for a ride outside the embed's scope. |
| `delete-account` | `accounts`, `passengers`, `person-profiles`, `ride-requests`, `rides` | The schema cascades most rows, but profile photos live in the bucket: their keys are collected before `accounts.deleteUser` and the objects deleted after. A rider with their own account who was looked after by the deleted user becomes their own manager first. Riders without an account are deleted only when the caller passes `removeRiders` — `Passenger.managedBy` restricts, so nothing goes silently (`managesRiders` otherwise). Those riders and the account's own rider give up their seats on rides still ahead (`rides.cancelUpcomingBookings`), and the open ride requests of the account and of those riders are withdrawn (`rideRequests.withdrawOpenRequests`). Sign in with Apple is revoked at Apple before the user row goes (`accounts.revokeAppleSignIn`); when Apple cannot be reached the deletion still goes ahead and a warning is logged. |
| `manage-rider` | `passengers`, `person-profiles`, `ride-requests`, `rides` (+ `person-access`) | A caretaker, or an admin of the rider's chapter, edits or removes a rider without an account (`canManageRider`); a rider with their own account is never reachable this way. Removal first gives up the rider's seats on rides still ahead (`rides.cancelUpcomingBookings`, one `ride.riderRemoved` each), withdraws the open requests that had only this rider on them, then deletes the passenger (past roster entries cascade, rides stay) and purges their profile photo from the bucket. |
| `hand-over-rider` | `accounts`, `membership`, `passengers`, `profile`, `ride-requests` | An admin moves a rider without an account to another manager: a member of the rider's chapter (`membership.getMemberRoles`), or someone new whom `accounts` provisions and `membership` joins as a passenger before `passengers.announceCareInvite` invites them. An existing account outside the chapter is refused. `passengers.handOverRider` moves the rider under a compare-and-set and emits `rider.handedOver`; `profile.markManagesOthers` marks the new manager. The rider's open requests move along (`rideRequests.handOverOpenRequests`): one for this rider alone now belongs to the new manager, a shared one goes on without this rider, so the old manager is told nothing more about them. |
| `move-handed-over-requests` | `passengers`, `ride-requests` | The worker's `moveRequests` listener on `rider.handedOver`: a second go at moving the rider's open requests (`rideRequests.handOverOpenRequests`), only while the rider is still with the account they were handed to (`passengers.getPassenger`). Kept apart from `hand-over-rider` so the worker never loads `accounts`. |
| `submit-ride-request` | `chapters`, `fleet`, `membership`, `passengers`, `profile`, `ride-requests`, `rides` (+ `schedule-from-request`, `lib/booking-windows`) | The riders come from the account's own (`passengers`), and only while the account is still a member of their chapter (`membership`); the chapter is theirs, never the client's. The window must pass the chapter's booking policy and riding hours (`chapters`, `lib/booking-windows`), and the riders fit the largest trishaw type (`fleet`); the pickup the rider chose is stored as sent. `ridersToBook` reads the own rider's home from `profile`. A rider already asked for in an overlapping window, or an account with five requests waiting, is refused (`rideRequests.assertCanAsk`), and so is a rider still holding a seat then (`rides.ridersBookedBetween`; a seat given up does not count). In a chapter that schedules automatically it hands the request to `scheduleAutomatically` and announces it only when no ride came of it. |
| `reschedule-ride` | `passengers`, `rides`, `ride-requests` (via `submit-ride-request`) | "Change time" on a passenger's ride. The old ride is read only through the account's own riders (`passengers.listRidersOfAccount` → `rides.getRideForPassengers`), and only a scheduled pleasure or functional ride still ahead with a seat held can be changed. The new request goes through `submitRideRequest` first, with both legs of the old ride left out of the overlap check (`replacesRideIds`). A ride booked at once (automatic scheduling) takes the held seats over inside its own write (`releaseSeats` → `rides.scheduleRide`), so the old seats go if and only if the new ride is booked. A request that waits on the list has the held seats given up afterwards (`rides.cancelSeat`, both legs); one that cannot be given up is logged and reported as `oldSeatsKept`, with no new ride booked beside it. `cancelRideSeats` is the "Cancel my spot" button: every seat the account still holds on the ride, under the same ownership read. |
| `change-ride-request` | `ride-requests` (+ `submit-ride-request`) | "Change request" on a pending ride request. The old request must belong to the account (`rideRequests.getChangeable`: requester, or the account booking for every rider) and still be open. The new request goes through `submitRideRequest` first with the old one left out of the limits (`replacesRequestIds`); only then is the old one withdrawn (`rideRequests.withdraw`). A failed withdrawal is logged and reported as `oldRequestKept`, never rolled back. |
| `schedule-from-request` | `chapters`, `fleet`, `ride-requests`, `rides` (+ `schedule-ride`) | Claims the request (`rideRequests.claim`), writes the ride with the request's riders on both legs, who are not asked whether they can come because they asked for the ride — through `scheduleRideAt` for the admin's drawer, or `rides.scheduleRide` with `pickTrishaws` for automatic scheduling, which picks among the chapter's usable trishaws (`fleet`) under their locks — and links it (`rideRequests.markScheduled`). A failed write releases the claim. |
| `setup-checklist` | `person-profiles`, `profile`, `passengers`, `notifications`, `rides` (+ `pilot-readiness`) | The home card that replaced the pilot next-steps screen: the profile, the passkey count, push devices, managed riders, the first finished ride, and for pilots the derived `training` step (`ownReadiness().coursesDone`) and the admin-confirmed `inPersonTraining` step. |
| `passenger-audience` | `profile`, `passengers` | Who the passenger home speaks to: the rider themself, a caretaker of one named rider or several, or a caretaker who also rides. `managesOthers` is `profile`'s, the riders are `passengers`'. `cache()`d, because the greeting, the next-ride card and the setup checklist ask it in the same request. |
| `pilot-steps` | `chapters`, `person-profiles`, `training` (+ `training-access`) | `isPilotOrApplicant` gates the pilot checklist (`training-access.trainingChapterIdsOf`); pilots tick nothing themselves. An admin of a chapter the person trains for (`requireAdminOf`, optionally narrowed to one chapter) confirms or revokes the in-person training (`person-profiles`) and grants or revokes training exemptions (`training`). |
| `pilot-readiness` | `training`, `person-profiles`, `chapters` (+ `training-access`) | The riding gate: required families (`training.readinessFacts`) plus the in-person confirmation (`person-profiles`) for a chapter (`chapters` gives its country). `assertPilotsReady` is called by every pilot-assignment path; `readinessOfPilots`/`readinessForChapters` feed the pickers; `ownReadiness` the home card and the checklist. |
| `training-progress` | `membership`, `accounts`, `chapters`, `training` (+ `pilot-readiness`, `training-access`) | The admin progress table and `courseProgress` (a course page's progress section: pilots of the scope from `membership`, names from `accounts` only at chapter scope, counts otherwise) and the member page's training panel. |
| `training-requirements` | `training`, `chapters`, `membership` (+ `pilot-readiness`) | Setting a chapter requirement needs the chapter's country to check visibility; the impact warning counts the scope's pilots (`membership`) who would stop being ready. Removing is single-feature and stays in the Action. |
| `training-access` | `chapters`, `membership`, `training` | Who may learn where is membership's (pilot roles, pending applications) and chapters' (each chapter's country); which courses those chapters see, their elements' checkpoint locks and the learner's progress are training's. Serves the pilot training pages (`elementPage`), the quiz actions, the heartbeat route (`recordLessonProgress`) and `file-access` for lesson attachments. `pilot-steps` reuses its `trainingChapterIdsOf`. |

The chat use cases exist for the reason the manifesto gives: a facade may not call another
feature, and none of these is about chat alone. Naming a conversation needs `profile`. Deciding
who may start one needs `membership` and `chapters`. Drawing a row needs presence from
`lib/realtime` on top of both. Everything that *is* about chat alone — send, edit, delete,
react, mark read, mute, leave, freeze, continue — stays a single facade call behind
`features/chat/actions`, with no use case in between.

`lib/realtime` and `lib/crypto/chat-cipher` are cross-cutting infrastructure, the
same standing as `lib/push` and `lib/mailer`: the facade publishes through the hub, the SSE
route subscribes through it, the notification listener asks it who is focused, and the worker
would too. `lib/crypto/chat-cipher` has exactly one caller — the chat facade — because services stay dumb and hand
`Bytes` in and out, and no other layer ever sees plaintext it did not decrypt itself.

`GET /api/chat/stream` and `/chat/[id]` are Route Handlers in the Boundary layer on purpose. A Route Handler
is the boundary when the transport cannot be a Server Action: `GET /api/chat/stream` is an SSE
connection and `/chat/[id]` is a deep link from a push banner or a digest mail. Both guard
themselves and then call facades, exactly as an `actions.ts` does — `proxy.ts` excludes
`/api/`, so the stream is its own gate.

`/api/calendar/[file]` is the third Route Handler in the Boundary layer, for the same reason as the other
two: a calendar server can only issue a `GET` with the credential in the URL. It checks the file
name's shape, asks `calendarFeeds.feedKeyOf` for the signature's verdict *before* the
per-address rate limit so a forged address never allocates a limiter bucket, delegates to `calendar-feed`, and owns only HTTP — the ETag,
the 304, the private headers. Enabling, resetting and turning off the address touch
`calendar-feeds` alone, so they are Actions behind `requireAuth` with no use case, and the
account surface reads `calendarFeeds.getFeed` directly in `loadAccount`, the same way it
reads `profile`. `lib/crypto/feed-signature` has one caller, the `calendar-feeds` facade, which is
the same standing `lib/crypto/chat-cipher` has with chat; `lib/ics` is pure serialisation like
`lib/calendar`.

The calendar surfaces — `/admin/rides`, `/admin/bikes`, `/pilot` and `/passenger` — and the
ride detail page `/admin/rides/[rideId]` are Server Components that read the `rides` facade
directly. `/admin/rides` and `/admin/bikes` additionally read `chapters.getChapterTimeZones`,
because a calendar has to know which clock to draw in; a Server Component reading two facades
is the existing pattern (`/admin/passengers` already reads `passengers` and `chapters`), and the
Use Case rule in AGENTS.md governs Actions, not pages.

Writes go through `features/rides/actions` (ACT15). Each Action loads the ride, guards with
`requireChapterAdmin(ride.chapterId)`, and then calls the facade when only rides are involved
(reschedule, edit, cancel, delete, unassign a pilot, remove a rider, add a history note) or a
use case when another feature has a say (U31 scheduling and trishaws, U37 staffing, U38
booking). Every facade write emits through `lib/events` (EV), which is the edge `F9 --> EV`. The
slice's `commands.ts` (CM7) claims the `/admin/rides` row and adds "Schedule a ride"
(`/admin/rides?new=1`).

`lib/calendar` and `lib/time-zone` are cross-cutting infrastructure beside
`lib/format`: pure functions over instants and IANA zones, no React and no Prisma, so a
facade, a page or a test may use them.

No use case was added for the admin shell. `lib/auth-guards` calls the `chapters` facade for two guards:
`requireChapterAdmin` (`chapters.getChapterCountryId`) and `requireAdminScope`
(`chapters.listCountries` + `chapters.listChapters`). Resolving the admin scope needs the
`chapters` facade and nothing else, so per AGENTS.md it collapsed into `lib/auth-guards`
rather than becoming a use case — the same call the `requireChapterAdmin` precedent already
makes. If it ever needs a second facade (say, membership counts per chapter), that is when it
graduates to `src/use-cases/`.

Each slice's `commands.ts` is its ⌘K contribution, not a new layer: `app/admin/commands` imports
it and merges it into the palette. It belongs to the feature layer
because they are part of the slice's public surface — `eslint.config.mjs` lists
`src/features/*/{facade,index,commands}.ts` as the `feature-facade` element — and they import
nothing but types.

Single-facade work has no use case: `lib/auth-guards` calls `chapters.getChapterCountryId`
and `profile.getProfile` (the admin passkey gate) directly, `app/admin/chapters/actions` calls
the chapters facade directly, `features/membership/actions` calls the membership facade
directly, and the passkey and pilot-next-steps actions call the profile facade directly.
`features/notifications/actions` is the same shape: mark seen, mark read, register and
unregister a device are four writes into one facade, called from the bell and from the
push registrar. `app/admin/chapters/[chapterId]/actions` likewise: one write of the chapter's
`ChapterSettings` row behind `requireChapterAdmin`, so it calls `chapters.updateSettings`
directly.

The worker calls exactly one facade directly: the nightly
`prune-devices` scheduler calls `notifications.pruneStaleDevices()`. Token hygiene
coordinates one feature and carries no session, so per AGENTS.md it is not a use case —
`worker/index` dispatches it next to `sweep` through its `MAINTENANCE` map. See
[EVENTS.md](../EVENTS.md) → *Maintenance jobs*. Event listeners may call one facade directly
for the same reason: `linkRideRequest` (on `ride.scheduled`) calls
`rideRequests.markScheduled` to link a request whose scheduling stopped halfway.

The member shell (`src/app/(member)`) and the account surface
(`src/components/account`). Neither is a feature slice: the shell is routing plus chrome and
the surface is cross-route UI over `lib`, which is why they sit in Presentation and reach the
server only through `lib/auth-guards` (`perspectiveViewerSession`, `requirePerspective`), one use case
(`member-home`) and Server Actions. The admin sidebar's user menu mounts the same surface from the admin
sidebar's user menu — one implementation, three call sites.

The bell reads through a use case (`notifications/inbox`) because rendering a stored payload needs the kinds,
not because two features are involved.

`features/accounts` has no UI of its own either — its Server Actions are imported
straight into the admin passengers and members screens, because "provision a user" is not a
page. Deleting an account — the super admin's `deleteUserAction` and the member's own
`deleteOwnAccountAction` — goes through `delete-account`: riders without an account go only
when the caller names them, their seats and open requests are given up first, and profile
photos are objects in the bucket, so the use case collects their keys from
`person-profiles` before `accounts.deleteUser` and deletes the objects after (see its row
above). The `accounts` service is the only place outside `prisma/seed.ts` that calls BetterAuth's admin API
(`auth.api.createUser`); everything else in that slice is ordinary Prisma.
`accounts.claimAccount` is called from the onboarding consent action, not from the
admin shell: the account is claimed by the person who received it, at the one step nobody may
take on their behalf.

`lib/activity` is cross-cutting infrastructure, the same standing as `lib/auth-guards`
and `lib/mailer`: a facade, a use case or a Server Component may write a history line, and it
owns no domain of its own. Writes sit next to the mutation they record; the only reads are the
person-history feed on `/admin/members/[userId]` and the chapter history on
`/admin/chapters/[chapterId]`, both straight from the Server Component.

`lib/observability` is cross-cutting infrastructure of the same kind, one step wider:
every layer may log a line or move a counter. `pino` and `prom-client` are importable
nowhere else (lint-enforced), so the whole system has one logger and one registry; Sentry is
used straight from the SDK over the shared options in `observability/sentry-shared.ts`.

What *is* constrained is **capture**. Only the Boundary layer (every `actions.ts` via
`actionFailure`, the route handlers via `onRequestError`), use cases that own a
failure, and the Worker (its `failed` listener, on the last attempt) call `captureException`.
Facades and services throw and never report — a facade that imports capture turns
one failure into one issue per layer it crossed.

`lib/mapbox`, `lib/mailer` and `lib/push` are cross-cutting infrastructure, callable from any
layer — the same standing as `lib/prisma` and `lib/sms`. `lib/mapbox` is reached only from a
Server Action so the secret token never enters a client bundle — the location flow's actions
and the admin chapter actions (suggest, retrieve and reverse-geocode behind
`requireAdminScope` and a per-user rate limit) are its two callers.

`lib/mailer` now has exactly two callers: `deliver-email` and the sign-in OTP inside
better-auth. Every other mail in the product is a notification kind, so no use case imports it
any more. `lib/push` has one, `deliver-push`, and one import site for `firebase-admin`
(lint-enforced) so service-account credentials cannot reach a browser bundle. Its client
counterpart `lib/native/push` is the only place `@capacitor-firebase/messaging` is imported.

### Fleet (trishaws, models, locations, pools, damages)

`features/fleet` owns `TrishawType`, `StorageLocation`, `StorageLocationChapter` (pool
membership), `Trishaw`, `TrishawDamage`, `TrishawLogEntry` and `StoredFile`. `rides` keeps
`RideTrishaw` and the reservation lock; it no longer knows who may use a trishaw. Everything
that needs both goes through `schedule-ride`, `report-damage`, `leave-pool`, `move-trishaw`,
`trishaw-history` and `finish-ride`. `manage-chapter` now also creates the chapter's
default location, which is why it coordinates `fleet` as well.

Authority is data: the facade answers `locationAuthority`, `locationTrishawManagers`,
`trishawReaders`, `damageAuthority`, … as an `AdminAuthority` (chapters + countries), and the
Action passes it to `requireAdminOf` in `lib/auth-guards`, which evaluates it with
`allowsAdmin` from `lib/access`. The facade never sees a session.

`/api/files/[id]` is the only way a stored file is served: `getSession`, then
`file-access` asks `person-profiles` whether the file is a profile photo — if so the
person-access rule decides — and otherwise `lib/storage.fileKindOf` reads the file's kind once and hands it to the owning feature —
`rides.photoReadRule` for a `ridePhoto`, `fleet.fileReadRule` for every other kind — which describes who may read it as plain data (anyone, the uploader,
the location's members and admins, or a damage's reporter and admins), `canReadFile` in
`lib/auth-guards` decides for the session, then a 302 to a five-minute signed GET. `lib/storage`
is infrastructure like `lib/mailer`: `requestUpload` presigns a PUT to the private bucket,
`commitUpload` HEADs the staged object, re-encodes images to WebP with `sharp` (PDFs must start
with `%PDF-`), writes the final key and inserts the `StoredFile` row. One `UPLOAD_LIMIT`
(`withinUploadLimit`) is shared by every upload Action; who may upload which kind stays each
feature's Action rule. On the client, `hooks/use-presigned-upload` runs presign → PUT → commit
against a feature's two Actions, and `hooks/use-photo-list` holds the optimistic photo list
(pending uploads, remove with Undo, reorder) behind both the fleet `PhotoGallery` and the ride
photo strip. Nothing a browser uploaded is served unprocessed.
`lib/native/camera` is the only importer of `@capacitor/camera`.

The notification kinds now reach `fleet` for trishaw and pool names:
`trishaw.damageReported`, `pool.accessRequested` and `pool.accessDecided`, category `fleet`.
The pilots' ride reminder (`kinds/reminders.ts`) asks `fleet.listTrishawPlaces` where each
trishaw waits — the same answer the finish page and the pickup pack read — and carries each
trishaw's name and where it waits, never the access code.

The ride kinds (`kinds/rides.ts`, category `ride`) reach `rides` for the ride's time, place and
participants and `passengers` for a rider's name and the accounts behind them; whether a rider
who left was an admin's doing comes from `membership.getMemberRoles`, and `ride-requests`
names who asked for a ride booked from a request, so the booking notice skips them.
`/rides/[rideId]` is a Route Handler in the Boundary layer for the same reason as
`/chat/[id]`: it is a deep link.

The Ride Request kinds (`kinds/ride-requests.ts`, category `request`, and `rider.handedOver`,
category `membership`) reach `ride-requests` for the request, `chapters` for the chapter's
name and whether its admins want request alerts on the phone, `passengers` for the riders'
names, `rides` for the ride a scheduled request became — its legs feed the `.ics` attachment —
and, through `kinds/lookups.ts`, `membership` for the chapter's admins and `profile` for the
requester's name.

### Person profiles

`features/person-profiles` owns `PersonProfile` and `PilotStepTick`. A profile belongs to
the person who rides: a `User` speaking for themself, or a managed `Passenger` without an
account, filled in by the manager. Exactly one of the two owner columns is set; the facade is
the only writer, because MySQL refuses a CHECK on columns with referential actions.

Who may see or edit a person is cross-feature (memberships, passengers, chapters, the account's
provenance), so it lives in `person-access`, not in the facade. It answers a relation —
`self`, `manager`, `admin`, `peer` or nothing — and small predicates over it (`canEdit`,
`canUploadPhoto`, `seesHealthDetails`, …) that the Actions, the profile pages and
`file-access` share. A peer is an approved pilot of one of the person's chapters, or a
rider or manager looking at a pilot of their chapter; riders never see each other. Health
details (the accessibility tags) need recorded consent and are shown to the person, their
manager, admins and the chapter's pilots only.

`setup-checklist` assembles the home-screen card from the profile, the passkey count,
push devices, managed riders, the first past ride and the training gate. The in-person
step is admin-only: `pilot-steps` lets an admin of one of the pilot's chapters confirm or revoke
it through `requireAdminOf`; the pilot sees it waiting until then. The onboarding consent step (`accept-onboarding-consent`) records the
optional health consent next to the safety agreement.

`/profile` and `/profile/[ref]` only redirects to the viewer's member perspective, or to the
admin detail page for an admin-only account; in-app links point at the perspective path
directly so navigation stays instant.
