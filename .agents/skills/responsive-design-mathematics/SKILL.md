---
name: responsive-design-mathematics
description: Mathematical mental model for responsive design — treat layout as a system of functions, constraints, and ratios evaluated against available space. Use alongside the responsive-web-design skill when reasoning about fluid sizing, grid fit, breakpoints, and component parameterization.
---

# Responsive Design Mathematics

## Objective

Treat responsive layout as a **system of relationships** rather than a collection of fixed dimensions. Every dimension that should adapt is a *function of the available space* — not an independently chosen value.

The core shift:

- **Fixed design:** `w = 400px`
- **Responsive design:** `w = f(V)`, where `V` is the container or viewport width.

You declare the relationship; **the browser evaluates it** against actual available space. This is why CSS primitives like `clamp()`, `minmax()`, `auto-fit`, `aspect-ratio`, and container queries matter more than hand-computed per-breakpoint values — they let you express relationships directly, and the browser solves them.

The four mathematical relationships that cover most of responsive design are **constraints, ratios, inequalities, and thresholds**.

---

## 1. Constraint functions — `min`, `max`, `clamp`

A dimension with a floor and a ceiling is a **piecewise-constrained function**:

> `w(V) = min(1200, max(320, 0.9V))`

The CSS equivalent is direct:

```css
.container {
  width: 90%;
  min-width: 320px;
  max-width: 1200px;
  margin-inline: auto;
}
```

`clamp(min, preferred, max)` is the same idea in one declaration:

```css
.title { font-size: clamp(24px, 4vw, 48px); }
```

**Use this when** a value should scale with available space but must stay within bounded limits. Body text, gutters, section spacing, padding, and image dimensions are typical candidates. Buttons, borders, and icons often should **not** be fluid — their legibility and hit area benefit from stable sizing.

---

## 2. Ratios — `aspect-ratio`

A fixed proportion is a geometric constraint:

> `w/h = 3/2` ⟹ `h = (2/3)w`

Regardless of absolute width, the image keeps its proportions:

```css
.product-image {
  width: 100%;
  aspect-ratio: 3 / 2;
  object-fit: cover;
}
```

**Use this when** a component's visual identity depends on proportions — product photography, editorial imagery, media containers, card thumbnails. `object-fit` and `object-position` control cropping within the box; `aspect-ratio` controls the box itself.

---

## 3. Fit inequalities — why `auto-fit` gives N columns

A grid of `n` columns of width `c`, separated by gaps `g`, fits a container of width `W` when:

> `n·c + (n−1)·g ≤ W`

With a minimum card width `c_min`, the maximum column count is:

> `n_max = floor( (W + g) / (c_min + g) )`

**Example:** `W = 1100`, `c_min = 240`, `g = 24` → `n_max = floor(1124 / 264) = 4`. Four columns fit.

In CSS, you don't compute this — you declare it:

```css
.product-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 24px;
}
```

**Use this relationship when** reasoning about *why* a grid collapses at a particular width, or when choosing the `minmax()` minimum. The formula is intuition for the CSS primitive, not a substitute for it.

---

## 4. Thresholds — breakpoints as piecewise functions

Some behaviors are not fluid. They change discretely:

> `L(V) = 1 column if V < 600; 2 columns if 600 ≤ V < 1000; 4 columns if V ≥ 1000`

In CSS, this is a media query per threshold. The important mathematical point is that **thresholds emerge from constraints**, not from device categories:

> If the navigation needs ≥ 720px to display comfortably, the breakpoint is 720px — not "tablet."

**Use this when** a layout genuinely needs to reorganize. Prefer fluid behavior (Grid, Flexbox, `clamp()`) and container queries first; introduce viewport breakpoints only where fluid behavior fails.

---

## 5. Linear interpolation — the two-anchor formula

When a value must hit specific sizes at specific viewports — for example, `24px @ 375px` and `48px @ 1440px` — the fluid `clamp()` middle term is a linear function `S(V) = A·(V/100) + B`:

Given anchors `(V₁, S₁)` and `(V₂, S₂)`:

> `A = 100 · (S₂ − S₁) / (V₂ − V₁)`  *(coefficient of `1vw`)*
> `B = S₁ − A · V₁ / 100`  *(intercept in px)*

For `(375, 24)` and `(1440, 48)`: `A ≈ 2.254`, `B ≈ 15.55`, so:

```css
h1 { font-size: clamp(24px, calc(2.254vw + 15.55px), 48px); }
```

**Use this when** design specifies exact sizes at exact viewports. When the anchors are approximate, a simpler `clamp(24px, 4vw, 48px)` is preferable — the derived precision is unnecessary.

---

## 6. Component parameterization

A reusable component is a function over parameters:

> `C = f(w, r, p, g, s)` — width, radius, padding, gap, shadow

One configurable component replaces a family of per-size variants. Parameters should reference design tokens (see `good-ui-design` for token guidance) rather than arbitrary values.

**Container-relative derivation** is especially useful: a component's internal padding can scale with its own width rather than the viewport's:

> `padding(w) = clamp(12, 0.04w, 32)`

```css
.card-container { container-type: inline-size; }

.card { padding: clamp(12px, 4cqw, 32px); }
```

`cqw` is 1% of the query container's inline size — the card's local coordinate system. This is the mechanism that makes the *same* component usable in a sidebar, a grid, and a drawer without per-context overrides.

---

## 7. Design scales

A scale generates a predictable family of values from two parameters:

- **Geometric:** `sₙ = s₀ · rⁿ` — e.g. `s₀ = 4, r = 2` → `4, 8, 16, 32, 64…`
- **Arithmetic:** `sₙ = s₀ + n·d` — e.g. `s₀ = 4, d = 4` → `4, 8, 12, 16, 20…`

Geometric scales spread widely (good for typographic scale, icon sizes); arithmetic scales stay linear (good for spacing systems). Apply the same rule to spacing, type, radii, and component dimensions so the system is **predictable rather than arbitrary**.

---

## 8. Putting it together — a reusable product card

| Property | Rule |
|---|---|
| Width | Determined by the grid (`auto-fit` + `minmax`) |
| Image height | `aspect-ratio: 3/2` |
| Padding | `clamp(12px, 4cqw, 24px)` |
| Column count | Derived from `minmax()` minimum via the fit inequality |
| Typography | Fluid within `clamp()` limits |
| Button width | 100% of card content width |

Each property is a **relationship**, not a fixed value. The card adapts to its available space while keeping consistent proportions and hierarchy.

---

**Guiding principle:** responsive design is a system of functions and constraints. Reusable components define relationships between their properties; the browser evaluates those relationships against the available space. This produces interfaces that adapt systematically rather than relying on manually tuned dimensions for each screen size.

**For CSS primitives and prescriptive guidance** — which units to use, when to introduce breakpoints, `svh`/`dvh` handling, container query setup — follow the `responsive-web-design` skill. This skill supplies the mental model; that skill supplies the technique.
