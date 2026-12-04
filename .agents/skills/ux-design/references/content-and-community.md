# Long-Form Content, Community Engagement & Reviews

## 1. Long-Form Reading Canvas

```
Article Anatomy:
Header (Meta & Read Time) ──> Reading Column (60–75 CPL) ──> Utility Rail / End Dock ──> Discussion
```

- **Optimal Measure & Contrast (Cognitive Load, Gestalt Figure–Ground):** Keep prose between `60–75` characters per line (`line-height: 1.5–1.7`) to prevent return-sweep reading errors. Place headings (`h2`, `h3`) closer to the following paragraph than the preceding one (**Proximity**). Maintain `>= 4.5:1` contrast (soft off-white canvas + deep charcoal text avoids harsh `#000`/`#FFF` glare).
- **Quiet Progress & Real-World Units (Nielsen #1 & #2, Rams):** Use a subtle `1–2px` reading progress hairline at the top viewport edge (no distracting percentage counters). Show reading time (*"5 min read"*) instead of raw word counts.

---

## 2. Reactions, Bookmarks & Sharing

- **Utility Placement (Fitts's Law, Peak-End Rule, Fogg `B = MAP`):**
  - On wide viewports (`>= 1024px`), a quiet lateral rail keeps actions within short pointer distance; below `1024px`, anchor actions at the top/bottom or in a bottom bar so they never obscure prose.
  - Always include a **post-article dock**—motivation to endorse or share peaks at the end of a piece.
- **Optimistic Toggles (Doherty Threshold, Jakob's Law, Shneiderman #6):** Toggle outline → filled glyph and increment count in `<50ms` with `aria-pressed="true"`; clicking again immediately reverses the state. On network failure, revert gracefully and show an error toast (**Nielsen #9**).
- **Curated Share Controls (Hick's Law, Shneiderman #4):** Avoid 8–10 social icons. Offer `1–2` relevant channels + **"Copy Link"** (with a `"Link copied"` toast), and invoke native `navigator.share()` on mobile.

---

## 3. Threaded Comments & Discussions

```
Thread Indentation:
Parent Comment (Full Width)
└── Reply Level 1 (Indented + 1px Left Connector)
    └── Reply Level 2 (Max Visual Depth; Flatten Deeper Replies with @mention)
```

- **Visual Threading & Depth Cap (Gestalt Connectedness, Miller's Law):** Connect replies with a `1px` left border. Cap visual nesting at `2–3` levels so mobile text isn't crushed; flatten deeper replies with explicit `@mention` tags.
- **Progressive Disclosure (Cognitive Load, Doherty Threshold):** Load the top `5–10` root comments by default with clear toggles (*"Show 42 more comments"*, *"Show 6 replies ↓"*).
- **Composition Ergonomics (Postel's Law, Norman Constraints, Nielsen #1 & #5):**
  - Auto-save drafts to `localStorage` on keystroke to survive accidental refreshes.
  - Use an auto-expanding textarea (`field-sizing: content` or JS resize) and disable submit when empty/whitespace-only.
  - If moderation is required, immediately show the submitted comment inline in a muted/ghosted state (*"Awaiting moderation"*) so users don't assume failure and double-submit.

---

## 4. Ratings, Reviews & Moderation

```
Aggregate Summary:
9.4 / 10  (128 verified reviews)
Dimension A  ██████████████████░░  9.6
Dimension B  ███████████████████░  9.8
Dimension C  █████████████████░░░  9.1
```

- **Scannable Breakdown (Miller's Law, Gestalt Continuity, Rams Honest):** Limit sub-ratings to `3–4` decision-critical dimensions rendered as thin monochromatic `4px` bars with right-aligned `tabular-nums` scores. Quietly distinguish verified provenance (*"Verified purchase/stay · Oct 2026"*) from unverified commentary without loud promotional badges.
- **Review Anatomy & Official Replies (Gestalt Proximity & Figure–Ground):** Group rating, date, and author at the top, followed by review prose capped at `~62ch`. Nest official/moderator replies in a recessed tinted container with a `2px` accent left connector border and an explicit role tag (e.g., `Official Reply` / `Moderator`).
- **Helpfulness & Low-Friction Reporting (Doherty Threshold, Nielsen #3, Shneiderman #6):**
  - **Helpful vote:** Optimistic `<50ms` toggle (`aria-pressed`), click-to-reverse.
  - **Report action:** Don't force a heavy multi-step interrogation for simple flags; acknowledge inline immediately (*"Reported for review"*) with a `5s` non-blocking **Undo** toast.

---

## Content & Community Matrix

| Pattern | Implementation Pattern | Framework Justification |
| --- | --- | --- |
| **Reading Column** | `60–75 CPL` (`62ch` for reviews), `1–2px` progress bar, `"X min read"` | Cognitive Load, Nielsen *#1 & #2* |
| **Reactions / Helpful** | `<50ms` optimistic toggle (`aria-pressed`), click-to-reverse, revert on error | Doherty Threshold, Shneiderman *#6* |
| **Comments** | `1px` left connector, max `2–3` indent levels, `localStorage` draft auto-save | Gestalt *Connectedness*, Postel's Law |
| **Rating Breakdown** | `3–4` monochromatic `4px` bars + `tabular-nums` + quiet verified label | Miller's Law, Rams *Honest* |
| **Official Reply & Report** | Recessed block + `2px` accent left border + role tag; inline report + `5s` Undo | Gestalt *Figure–Ground*, Nielsen *#3* |
