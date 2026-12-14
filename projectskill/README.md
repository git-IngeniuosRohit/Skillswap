# SkillSwap — Peer Skill Exchange & Time-Credit Platform

A responsive, no-backend skill exchange where peers trade sessions using time credits. Every member starts with 10 credits; bookings spend them, cancellations refund them, and mentors earn them only when a session is completed.

Built with plain **HTML + CSS + vanilla JavaScript**. No build step, no sign-in, no server. Everything persists in `localStorage`.

> **Roll number:** the header displays **`Roll No: 2601040055`**.

---

## Run locally

Because the app uses only static files, any static server works:

```bash
# from this folder
python3 -m http.server 4173
# open http://127.0.0.1:4173/
```

or:

```bash
npx serve .
```

You can also open `index.html` directly, though a local server is recommended.

### Run the tests

```bash
node tests.js
```

The tests run `store.js` in Node with a mocked `localStorage`; no dependencies are required. Current result: **23/23 passing**.

---

## Deploy

It is a static folder. Deploy the repository as-is:

- **Netlify:** drag and drop the folder, or set build command to none and publish directory to `.`.
- **Vercel:** import the project as "Other", framework preset "Other", no build command, output directory `.`.
- **GitHub Pages:** push to a repo and publish from the repository root / main branch.

No environment variables or backend services are required. The Google Fonts link is optional; the app falls back to local system fonts if it is unavailable.

---

## Demo access & test scenarios

There is no sign-in. Use the **Viewing as** dropdown in the header to switch between five fictional members:

| Member | Role | Seed balance |
| --- | --- | --- |
| Aarav Mehta (M1, default) | Product designer | 7 |
| Sofia Ramirez | Full-stack developer | 4 |
| Kenji Tanaka | Music producer | 4 |
| Amara Okafor | Data analyst | 5 |
| Luca Bianchi | Language coach | 3 |

Balances differ from 10 because seed history includes bookings and completed sessions. The wallet always proves its balance as `10 + ledger sum`.

The seed is generated relative to the current time and includes these grading shortcuts (times are regenerated when you use **Reset Demo** or load the demo without stored state):

- **Mentor completion now:** `BK-SEED01` on Aarav's “Portfolio Review for Designers” started about 30 minutes ago. Open **Mentor Desk** and click **Mark Completed**.
- **Early completion blocked:** `BK-SEED11` on Aarav's “Public Speaking Confidence” starts in about 12 hours; its **Mark Completed** button is disabled with a note that completion is available after the session starts.
- **50% refund with rounding:** `BK-SEED02` (“Beat Making Fundamentals”) starts in about 1 hour and costs 3 credits. Cancel it in **My Sessions** to receive `floor(3 × 0.5) = 1` credit.
- **Full refund:** `BK-SEED03` (“Italian for Travel”) starts in about 5 hours. Cancel it for the full 2 credits.
- **Completed, unrated session:** `BK-SEED04` (“SQL for Analysts”). Open **My Sessions** and rate it once; the offer average changes.
- **Cancelled cannot complete:** `BK-SEED12` is a cancelled booking on Aarav's offer, visible in Mentor Desk with no completion button.
- **Fully booked offers:** “Mixing Vocals Like a Pro” and “Dashboards that Tell Stories” have zero open future slots and show a **Fully Booked** badge.
- **Own-offer block:** Aarav owns “Design Systems in Figma”, “Portfolio Review for Designers”, and “Public Speaking Confidence”; their cards show a clear own-offer notice and disabled booking.
- **Clash shortcut:** “Intro to React Hooks” has an open slot around 1.5 hours from seed time that overlaps Aarav's 1-hour Beat Making session.
- **Active limit:** Aarav starts with 2 active bookings, so one more can be booked; the next attempt hits the 3-active limit.

**Reset Demo** in the header asks for confirmation, then regenerates all seed data relative to the current time.

---

## Files

| File | Responsibility |
| --- | --- |
| `index.html` | App shell, header/nav, forms, view containers |
| `styles.css` | Mobile-first design system, responsive layout, components |
| `store.js` | **All business rules** and localStorage persistence |
| `seed.js` | Demo members, offers, slots, bookings, ledger entries, ratings |
| `ui.js` | Rendering, event wiring, toasts, CSV export, hash navigation |
| `tests.js` | Node test suite for store rules |
| `README.md` | This document |

---

## Architecture / business rules

- `store.js` is the only place that mutates bookings, slots, offers, members, and ledger entries.
- Every mutation is transactional: it runs on a cloned state, validates everything first, then persists state and ledger together. A failed validation changes nothing.
- The wallet balance is **never stored on a member**. It is always computed as:
  `balance = 10 + sum(ledger entries for that member)`.
- Ledger entries have the shape:
  `{ id, memberId, type: booking|refund|earning, amount, date, bookingId, skillTitle }`.
  Booking amounts are negative; refund and earning amounts are positive.
- Booking validation order is exactly:
  1. `You cannot book your own offer.`
  2. `Slot unavailable.`
  3. `This slot is in the past.`
  4. `Booking limit reached (3 active).`
  5. `Time clash with another session.`
  6. `Not enough credits.`
- `Date.now()` is used for all past/future checks and the two-hour cancellation window. There are no fake timers.
- Cancellation is available while the booking status is `Booked`, including after the session start time, because the brief defines cancellation eligibility by status and refunds by the two-hour window. It refunds the full cost when `start - now >= 2 hours`; otherwise it refunds `floor(cost × 0.5)`. The slot is reopened.
- Mentor credits are recorded only when **Mark Completed** succeeds after the session starts.
- A completed session can be rated once with an integer from 1 to 5; the rating is appended to the offer's `ratings` array and the average updates.
- Seeded ratings are generated only for completed bookings and always carry the completing booking's ID; no mentor can rate their own offer.
- Offer creation requires a title, category from the allowed list, level, duration (30/60), whole-number cost (1–5), and at least one future slot. Errors are returned per field and shown inline.

---

## Features completed

### Marketplace
- [x] 15 seed offers across 8 categories (Design, Development, Music, Languages, Business, Data, Wellness, Photography)
- [x] All levels, both 30/60 durations, costs 1–5
- [x] Future slots generated relative to now, plus seeded past/current scenario slots
- [x] Search by title or mentor
- [x] Category and level filters
- [x] Cost and rating ascending/descending sorting
- [x] Search + filters + sort work together
- [x] Average rating and rating count displayed per card
- [x] Open future slot count
- [x] Fully Booked badge and disabled booking when no future slots are open
- [x] Own-offer cards have a visible restriction and blocked booking
- [x] Toast confirmation with the generated `BK-XXXXXX` booking ID
- [x] Zero-results state with a clear-filters action

### Wallet
- [x] Live balance calculated from base + ledger
- [x] Full ledger table: date, type, activity, booking ID, signed credits
- [x] Reconciliation line: `10 start + ledger sum (...) = balance`
- [x] Earned / spent / refunded summaries
- [x] Empty ledger state
- [x] CSV ledger export (extra)

### Bookings
- [x] All six validation blocks in the required order with the required messages
- [x] Immediate booking ledger deduction on success
- [x] Slot state updated atomically with the booking
- [x] Unique booking IDs
- [x] Booking limit of 3 active (Booked) sessions
- [x] Half-open overlap detection (`start < otherEnd && end > otherStart`)

### My Sessions
- [x] Learner booking list with ID, skill, mentor, time, credits, status
- [x] Cancel only active bookings
- [x] Full vs. half refund logic with refund amount in the toast
- [x] Slot reopens on cancellation
- [x] Completed sessions can be rated once; second attempt blocked
- [x] Cancelled/completed bookings cannot be cancelled
- [x] Helpful empty state

### Mentor Desk
- [x] Create-offer form with labelled fields and per-field errors
- [x] Multiple future datetime-local slots, add/remove rows
- [x] Reject empty/blank/past slots and invalid field values
- [x] Bookings on selected member's offers sorted by start time
- [x] Learner name, status, time, booking ID, credits
- [x] Mark Completed disabled until the session starts; store-enforced with toast feedback
- [x] Cancelled sessions cannot be completed
- [x] Earning ledger entry added only on completion
- [x] Completed and cancelled status summaries

### App / UX
- [x] Header with Roll No display
- [x] Member switcher persisted in state/localStorage
- [x] Balance chip and Reset Demo (with confirm)
- [x] Marketplace | Wallet | My Sessions | Mentor Desk navigation with hash routing
- [x] Every view re-renders on member switch
- [x] Toasts for success and errors
- [x] Mobile-first responsive layout, horizontally fitting nav at 390 px
- [x] Accessible labels, field errors, focus states, aria-live toast region, skip link
- [x] Empty states on all lists
- [x] Relative-time-aware demo reset

### Optional extras
- [x] CSV ledger export
- [ ] Dark mode
- [ ] Top-mentors leaderboard

---

## Testing coverage

`tests.js` verifies:

- The demo seed has 15 offers, 5+ categories, every level, both durations, costs 1–5, and 1–2 fully booked offers.
- The four time-based test scenarios exist and seed slots/ledger entries are consistent.
- Seeded ratings are linked one-to-one to completed bookings, are never self-ratings, and carry valid booking IDs.
- Every one of the six booking blocks and its exact message, including precedence when multiple rules fail.
- Successful booking emits a `BK-XXXXXX` ID, deducts credits, and marks the slot.
- Full refunds at ≥ 2 hours, including the exact two-hour boundary.
- 50% refunds round down (cost 3 → 1), and a cost-1 late cancellation refunds zero.
- Cancelled slots reopen and can be rebooked.
- Invalid cancellations are rejected for completed, already-cancelled, missing, and other-member bookings.
- Mentors are not credited on booking, cannot complete before start, and earn only once on completion.
- Cancelled bookings cannot be completed.
- Ratings are allowed once; incomplete, other-member, non-integer, and out-of-range ratings are rejected.
- Offer creation without slots is rejected with a field-level error, as are categories outside the allowed list.
- The wallet reconciles after booking, refund, rating, completion, and offer creation for all five members; no member has a stored balance property.

---

## AI tools used

- **DeepSeek V4.1 Flash Free** running in the **OpenCode** coding-agent harness — used for architecture planning, code generation, CSS design, test authoring, and iterative review.
- The implementation was additionally checked with **headless Google Chrome** (desktop and 390 px mobile emulation) for layout, navigation, booking, rating, completion, cancellation, offer publishing, validation, and reset flows.

No third-party runtime libraries, UI frameworks, or build tools are used in the shipped app.

---

## Known issues / limitations

1. **Post-start cancellation:** cancellation remains available while a booking's status is `Booked`, even after its start time. The brief defines eligibility by status and refunds by the two-hour window, so a started session receives the under-two-hour half refund if cancelled.
2. **Local-only data:** state is stored in the current browser's `localStorage`. Clearing site data or using another browser/device starts a separate copy. There is no backend sync.
3. **No authentication:** member switching is intentionally open for demo purposes.
4. **Browser clock matters:** the two-hour refund window and start/past rules depend on the device clock. A significantly wrong system time will make the seeded scenarios behave differently.
5. **Seed data is not re-generated every page load:** it is generated on first load, then reloads preserve the stored state (including the selected member). Use **Reset Demo** to regenerate relative to the current time.
6. **Seed ratings are sparse:** only completed seeded bookings carry ratings, so most offers show **No ratings yet** until sessions are rated through the app.
7. **CSV export** relies on the browser Blob/download APIs; behavior is reliable in modern Chrome, Firefox, and Safari but may vary in older browsers.
8. **Optional features skipped:** dark mode and the top-mentors leaderboard were left out because they were explicitly optional.
9. **Fonts:** Google Fonts adds a network request; the design falls back to system fonts offline.
