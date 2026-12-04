# Forms & Input Controls

## 1. Form-Level Architecture

### Spatial Structure & Eye Paths
- **Label-to-Field Ownership (Gestalt Proximity):** Place labels strictly closer to their own input than to the preceding field (e.g., `6px` below label, `24px` between field groups). This establishes grouping without noisy boxes.
- **Single-Column Continuity (Gestalt Continuity):** Default to a single vertical column to preserve linear scanning. Use multi-column rows only for tightly coupled pairs (e.g., *First / Last Name*, *City / State*).
- **Submission Alignment (Fitts's Law & Norman Mapping):** Align the primary submit button with the left edge of the input stack to keep one straight vertical eye-and-pointer axis.

### Cognitive Scaffolding & Chunking
- **Step Splitting (Miller's Law & Cognitive Load):** Split forms exceeding `5–7` fields into thematic steps (e.g., *Identity*, *Details*, *Billing*) to protect working memory.
- **Order of Friction (Serial Position Effect & Fogg `B = MAP`):** Place high-priority or friction-heavy inputs early (primacy) and final confirmations at the end (recency). Cut optional fields to preserve user ability.

### Validation, Pacing & Error Recovery
- **Liberal Input Normalization (Postel's Law):** Accept varied user formats (spaces in card numbers, `+1` / `()` / `-` in phone numbers, extra whitespace) and normalize automatically rather than rejecting valid intent.
- **Validation Timing (Doherty Threshold):** Never validate on every `keystroke`—premature red errors spike anxiety. Validate on `blur` or submit, returning inline feedback within `400ms`.
- **Error Prevention & Recovery (Nielsen #5 & #9):**
  - Use semantic native HTML input types (`type="email"`, `inputmode="numeric"`) to trigger appropriate mobile keyboards.
  - On submit error, focus the first invalid field, apply an accessible high-contrast border, and show plain-language recovery copy directly below the field (e.g., *"Enter a valid postal code (e.g., 90210)"*, never *"Invalid format"*).

---

## 2. Control Selection & Mechanics

```
Choice Count:   2–4 Options             5+ Options          Mutually Exclusive?
Control:        Segmented / Radio       Dropdown (<select>) Radio (Yes) / Checkbox (No)
Friction:       Lowest (all visible)    Higher (hidden)     Clear Physical Mapping
```

### Text Inputs & Textareas
- **Avoid the "Bottom-Line Only" Trap (Norman Signifiers, Gestalt Common Region):** Enclosed borders clearly declare clickable bounds. If using an underline-only style, keep height `>= 44px` and add a subtle surface tint (`~2%` off-canvas) to signify an interactive area.
- **Permanent Labels (Nielsen #6):** Never use placeholder text as a label—it disappears while typing and forces recall. Keep labels permanently visible above inputs.
- **Honest Limits (Dieter Rams):** Show dynamic character counters on textareas only when a hard limit exists, and reveal limits upfront rather than after submission.

### Radio Buttons vs. Checkboxes
- **Conventional Mapping (Norman Constraints, Jakob's Law):**
  - **Radios** are **round** and enforce mutually exclusive single selection.
  - **Checkboxes** are **square** and represent independent binary toggles or multi-select.
- **Expanded Hit Area (Fitts's Law):** Always wrap the `<label>` text in the clickable target so clicking the label toggles the control.

### Dropdowns (`<select>`) vs. Segmented Controls
- **Expose Small Sets (Hick's Law):** Use **Segmented Controls** or visible **Radio Lists** for `2–4` mutually exclusive options so users decide without exploratory clicks.
- **Reserve Dropdowns for Predictable Lists:** Use `<select>` for `7+` familiar, ordered items (e.g., countries, states, timezones).
- **Keyboard Operability (WCAG Operable):** Prefer native `<select>` or strictly implement WAI-ARIA Listbox arrow-key and focus management.

### Inline Switches / Toggles
- **Immediate Effect Only (Norman Conceptual Model):** A toggle switch behaves like a physical switch—it must take effect **immediately** without a `"Save"` button. If the setting waits for form submission, use a checkbox instead.

---

## Field Reference Matrix

| Control Type | Best Used For | Anti-Patterns to Avoid |
| --- | --- | --- |
| **Text Input** | Short freeform strings (names, emails, codes) | Placeholder-as-label; underline inputs `<44px` without surface tint (*Nielsen #6, Fitts*) |
| **Segmented Control** | `2–4` mutually exclusive short-label choices | Hiding small option sets inside a dropdown (*Hick's Law*) |
| **Radio Group** | `3–6` mutually exclusive choices with descriptive copy | Round controls used for multi-select (*Jakob's Law, Norman Mapping*) |
| **Checkbox** | Independent binary toggles or multi-select lists | Unlinked labels forcing clicks on a `16px` square (*Fitts's Law*) |
| **Dropdown (`<select>`)** | Large predictable lists (`>7` items) | Using dropdowns for Yes/No or simple date-of-birth (*Hick's Law*) |
| **Toggle Switch** | Instantaneous live preferences (e.g., Dark Mode) | Putting toggles inside forms that require clicking Submit (*Conceptual Model*) |
