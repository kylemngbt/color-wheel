# Holidays Color Wheel

**Seven friends. Seven colors. One spin each.**

Use one private party link for the group. Keep all seven slices on screen from the first turn through the last. As friends join, the wheel becomes the guest list.

## The phone experience

| Screen | What friends see | What happens next |
| --- | --- | --- |
| Arrival | A small gold starburst, “Holidays”, then “Find your color” above the wheel. Below it, “2 of 7 claimed” and a wide **Spin the wheel** button. | Load the current board before enabling spin. Tap the center or the button for the same action. |
| Spin | A fixed brass pointer at noon. The wheel accelerates, turns three times and slows over 3.2 seconds. | Reserve on the server first. Land at the center of the chosen slice. Freeze the wheel geometry during motion and apply pending label changes afterward. |
| Reveal | The slice expands into a rounded swatch. “You got Violet!” appears above a visible **Your name** label, input and **Lock in Violet**. | Show “Held for you · 1:59”. Keep the keyboard closed until tapped. Preserve the typed name on errors. |
| Saved | A checkmark, “Violet is yours, Kai!” and a short burst of paper stars. Kai now appears on Violet. | Show **View wheel** and a secondary **Pass the phone** action. Disable repeat spins for the finished turn. |
| Complete | “All seven colors are in!” above seven compact rows with a swatch, color and name. | Replace the spin button with **Share results**. Keep the locked wheel below the list. Share plain text via the native share sheet with a copy fallback. Exclude the invite link. |

### Visual direction

Aim for a cream paper invitation under warm string lights. Use an evergreen background (#103F36), warm ivory card (#FFF8E9), dark ink (#162824) and brushed gold (#E8BC68) for the rim and pointer. Use tiny four-point stars in the margins. Keep the center quiet.

At 390 px wide, allow 20 px gutters, a 320 px wheel and a 56 px high evergreen button. Cap the card at 440 px. On short screens shrink the wheel before hiding the action. Respect bottom safe areas and allow scrolling when the keyboard opens. Use Fraunces semibold at 34 px for headings and DM Sans at 16 px for controls, with local serif and sans-serif fallbacks.

| Clockwise from noon | Fill | Label |
| --- | --- | --- |
| Red | #BA3548 | White |
| Orange | #FF9955 | Ink |
| Yellow | #FFDC70 | Ink |
| Green | #197653 | White |
| Blue | #2965B0 | White |
| Violet | #7544AC | White |
| Pink | #FF9AC5 | Ink |

Use thin ivory dividers and upright labels at about 68% radius. Each free slice shows its color. A held slice shows a small clock and “Held”. A claimed slice shows a check and the name, shortened to fit. Show full names and colors in an accessible list below. Use text and icons so color alone never carries meaning. Announce the result once in a live region. With reduced motion, skip rotation and confetti and fade straight to the result.

## Architecture

Use Vite, React, TypeScript and supabase-js. Draw the wheel as one responsive SVG with seven equal paths and a separate fixed pointer. Use the browser Web Animations API for rotation and CSS for button presses and fades. Lucide React is optional for icons and canvas-confetti for the one-time celebration. No separate app server needed.

### Data model for one party

| Storage | Fields and constraints |
| --- | --- |
| parties | id, unique random invite token digest, revision counter. One row doubles as the transaction lock. |
| members | party_id and anonymous auth user_id as a composite primary key. Created by redeeming a long random invite token. |
| slots | party_id and color as the primary key. Restrict color to the seven listed values and seed one row each. Include turn_id, held_until, display_name and claimed_at. Unique non-null turn_id. |
| turns | Random id, party_id, owner user_id, started_at and ended_at. One active turn per member via a partial unique index. Keep a claimed turn active until explicit handoff. |

Enforce valid slot combinations with a database check. Free has no turn or timestamps. Held has a turn and deadline only. Claimed has a turn, name and claim time with no deadline. Bind turns to their party with a composite foreign key. Treat an expired hold as free on reads and clear it inside the next write.

### Spin and save protocol

1. Sign in anonymously once per browser. Redeem the invite from the URL fragment, then remove it from the address bar. Restore membership and the current turn on reload. Start a turn only on an explicit spin.
2. In one database function, verify membership and lock the party row with FOR UPDATE. Recheck the server clock after acquiring the lock. Clear expired holds. Return any current hold or claim for this turn before drawing again.
3. Choose uniformly from free slots on the server and reserve one for 120 seconds. Return the color, turn ID, deadline and server time. Commit before starting the animation. Never accept a client-selected winner.
4. On submit, take the same lock. Verify caller, active turn and live reservation. Trim the name, reject blank or control characters and cap at 24 characters. Render as plain text. Save once. A retry for the same successful turn returns its saved result. An old request cannot claim a later turn.
5. Increment revision within each board-changing transaction. Count only confirmed claims toward completion. Seven claims permanently close the draw. If every remaining color is held, show “Waiting for a friend to finish” and retry at the nearest expiry.

The short lock serializes database decisions only. Friends can watch their animations at the same time. A missed deadline releases the color, so someone could deliberately wait to redraw. For this trusted group, favor recovery over permanent abandoned holds.

### Access and live updates

Enable row-level security on all tables. Keep membership, turns, token digests and raw slots private. Expose narrow database functions for join, snapshot, spin, claim and handoff. For privileged functions set a fixed empty search path, qualify object names, restrict execution to authenticated users and verify membership and ownership inside each call. Return only public board fields plus the caller’s own turn. Ship only the project URL and publishable key.

Use a private Supabase Realtime Broadcast topic per party with member-only receive access. A database trigger sends only the revision via realtime.send, never the party row, on party updates. Subscribe first, then fetch a snapshot. Refetch on events, reconnect, browser focus and hold expiry. Ignore stale revisions and discard out-of-order responses. Expiry itself produces no database event. While disconnected show “Reconnecting…” and pause spins until a fresh snapshot arrives.

## Decisions and tests

| Scenario | Expected behavior |
| --- | --- |
| Two spins race for the final color | One gets a hold. The other waits. A save ends the game and a timeout reopens the slot. |
| Double tap, two tabs or a lost response | Disable controls while pending. Reuse the active turn and reconcile with a snapshot before retrying. |
| Submit races the deadline | Server time under the lock decides. If expired, keep the name and offer a fresh spin. Never silently substitute another color. |
| Refresh mid-spin or after save | Restore the held result with remaining time or show the saved pairing. Clearing storage or switching browsers loses anonymous identity. |
| Shared phone | After save, confirm “Ready for the next friend?” End only the current turn, clear local form state and return to the live wheel. Keep all saved assignments. |
| Two people share a name | Allow duplicates and suggest adding an initial. A name is a display label. |
| Last friend joins | Allow a celebratory spin to the only free color. All connected screens switch to the board after confirmation. |

**Fairness boundary.** This guarantees one claim per color. Shared-phone handoff relies on friends taking one turn each. If strict one-person enforcement matters, issue seven single-use friend links or codes and require the next code at handoff.

## Build checklist

- [ ] **Database first.** Create a Supabase project, enable anonymous sign-in, add versioned migrations, seed a test party and verify exactly seven slots. Test unauthorized reads and writes.
- [ ] **Prove the draw.** Implement the functions and run eight concurrent spins. Expect seven distinct holds and one waiting response. Repeat with duplicate submissions, expired holds and handoff.
- [ ] **Build the phone screens.** Prototype all five states with fixture data. Check 320 px and 390 px widths, large text, long names, reduced motion and keyboard focus.
- [ ] **Connect and rehearse.** Add auth, snapshots, animation targets and Realtime. Test with two phones and two tabs. Disconnect one during submit and verify recovery. Finish a full pass-around game.
- [ ] **Deploy free.** Connect the GitHub repo to Cloudflare Pages on the Free plan. Set production branch to main, build command to npm run build and output directory to dist. Configure the Supabase URL and publishable key as Vite environment variables. Keep previews on test data.
- [ ] **Party day.** Verify the production URL on cellular data, create a fresh party, confirm seven free colors and share its private link in the group. Keep real names and invite links out of Git.

### Implementation references

[Supabase anonymous sign-ins](https://supabase.com/docs/guides/auth/auth-anonymous) · [Database functions](https://supabase.com/docs/guides/database/functions) · [Postgres row locks](https://www.postgresql.org/docs/current/explicit-locking.html) · [Database Broadcast](https://supabase.com/docs/guides/realtime/subscribing-to-database-changes) · [Realtime authorization](https://supabase.com/docs/guides/realtime/authorization) · [Cloudflare Pages builds](https://developers.cloudflare.com/pages/configuration/build-configuration/) · [Free plan limits](https://developers.cloudflare.com/pages/platform/limits/)
