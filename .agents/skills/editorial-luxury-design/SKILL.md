---
name: editorial-luxury-design
description: Design and implement sophisticated editorial, luxury, magazine-inspired, and analogue-style websites. Use when creating or modifying brand websites, ecommerce experiences, landing pages, product pages, and visual interfaces emphasizing art direction, refined typography, photography, materiality, and editorial storytelling.
---

# Editorial Luxury & Analogue Web Design

## 1. Philosophy

Create interfaces that feel like carefully art-directed publications rather than conventional websites.

The aesthetic combines:
- **Editorial:** strong typography, deliberate hierarchy, curated content, magazine-inspired composition.
- **Luxury:** restraint, precision, materiality, attention to detail.
- **Analogue:** paper textures, film photography, natural imperfections, references to physical print.
- **Contemporary:** modern usability, responsive layouts, accessible interactions, efficient ecommerce.

**Core principle: the interface supports the content and photography rather than competing with them.** Prioritize art direction, composition, typography, and imagery over decorative effects.

Luxury comes from visual consistency and execution, not from stereotyped combinations (e.g., gold = luxury).

**Avoid by default:** generic SaaS aesthetics, conventional ecommerce templates, excessive rounded cards, prominent shadows, gradients, bright UI accents, and unnecessary decoration.

---

## 2. Visual Language

### 2.1 Colour

Draw the palette from physical materials: warm off-white/parchment, soft charcoal (not pure black), stone/taupe/muted beige, leather brown, muted olive, oxide red, or another restrained accent.

Structure the palette around one primary background, one primary text colour, one or two secondary surfaces, and one restrained accent. Avoid excessive colour and automatic gold.

### 2.2 Typography

Typography establishes the editorial identity. Use deliberate pairings, not a single typeface throughout:

| Role | Character |
|---|---|
| Display headings | Expressive or high-contrast serif |
| Editorial body | Readable literary serif, or refined sans-serif |
| Navigation | Neutral, understated sans-serif |
| Metadata and captions | Small restrained sans-serif |
| Emphasis | Serif italic or contrasting weight |

Typeface candidates: **Cormorant Garamond**, **Instrument Serif**, **Newsreader**, **Bodoni Moda**, **DM Sans**, **Jost**, **Futura** — or equivalents.

Establish hierarchy through contrast (serif/sans, roman/italic, case, weight, letter-spacing, scale, alignment), not only font size. Decorative typefaces for display only; body, navigation, and controls must remain readable.

### 2.3 Texture and materiality

Borrow from print and physical media: subtle paper grain, film grain, scanned paper, ink imperfections, faded photography, natural material textures, printed annotations.

Textures must be **subtle** and never interfere with readability or image clarity. Do not make the entire site look artificially aged or distressed.

### 2.4 Intentional asymmetry

Introduce visual irregularity to create editorial character: asymmetric layouts, offset imagery, varied image dimensions, overlapping type and photography, collage-like compositions, handwritten annotations.

**Maintain an underlying grid. Break it deliberately rather than introducing arbitrary misalignment.**

---

## 3. Photography and Art Direction

Photography is a primary component of the visual identity, not supporting content.

Prioritize natural lighting, controlled shadows and highlights, film-inspired grading, close-up material detail, still-life, environmental photography, editorial portraits, and detailed product shots. Do not rely exclusively on conventional isolated ecommerce photography.

### 3.1 Editorial vs. product photography

Two distinct purposes, both necessary for ecommerce:

- **Editorial imagery** — communicates mood, identity, and atmosphere; shows products in context; supports brand storytelling.
- **Product imagery** — communicates actual appearance, materials, shape, and details; reduces purchase uncertainty; supports evaluation.

### 3.2 Composition

Treat images as part of the layout: aspect ratios, cropping, object positioning, scale, negative space, image-to-text proportions, and consistency across collections.

Do not apply identical image dimensions to every section. Vary compositions deliberately while keeping a coherent visual language.

---

## 4. Editorial Layout

Think in **magazine spreads**, not website sections. Avoid repetitive section templates.

### 4.1 Composition patterns

- **Asymmetric split** — large image with a smaller, carefully aligned text block.
- **Full-bleed photography** — image occupies the viewport or a substantial page area; text overlays must remain readable and accessible.
- **Oversized typography** — display headings as compositional elements: overlapping imagery, spanning columns, anchoring sections.
- **Editorial grids** — mixed image dimensions, text blocks, captions, small annotations, collection labels, negative space.
- **Image-and-caption compositions** — captions, dates, collection numbers, and short descriptions treated as part of the visual composition.

### 4.2 Layout rhythm

Vary the visual structure of consecutive sections. For example:

> Large immersive photograph → quiet text-only section → product grid → full-width image → editorial story → featured product selection.

Avoid giving every section identical heights, proportions, and alignment. Maintain consistency through typography, spacing, colour, and the underlying grid — not through repetition.

---

## 5. Interface Design

### 5.1 Navigation

Restrained, unobtrusive, easy to understand: compact wordmarks, minimal links, generous spacing, subtle separators, small utility icons, understated active states.

Keep search, account access, and shopping controls discoverable. On mobile, use a compact menu or drawer while keeping shopping actions accessible.

### 5.2 Buttons and links

Prefer underlined text links, small uppercase labels, thin borders, simple rectangular buttons, minimal arrow indicators, and subtle hover transitions.

Avoid pill buttons, large rounded controls, and brightly coloured actions. Primary actions (purchasing) must remain visually distinguishable.

### 5.3 Surfaces

Square or slightly rounded corners; thin low-contrast borders; minimal shadows; flat surfaces; subtle dividers; limited elevation. Avoid heavy card-based layouts, floating shadows, and heavily rounded containers.

### 5.4 Icons

Use sparingly. Simple, consistent line icons with restrained stroke weights. Shopping, search, account, and navigation icons must remain recognizable.

---

## 6. UX and Editorial Storytelling

The site should feel like discovering a publication or collection — not merely navigating a catalogue.

### 6.1 Storytelling arc

Introduce the brand and its philosophy before presenting extensive product selections. A possible progression:

1. **Introduction** — brand identity and immersive visual.
2. **Collection** — curated selection.
3. **Process** — materials, techniques, craftsmanship.
4. **Journal** — stories and editorial content.
5. **Discovery** — clear transition into product browsing.

Adapt to the actual brand and content. Do not add sections simply to imitate a template.

### 6.2 Visual pacing

Treat scrolling as a sequence of compositions: alternate immersive photography, typography-led sections, product selections, editorial content, and quiet whitespace.

### 6.3 Discovery must not suffer

Editorial presentation must not compromise discoverability. Users must be able to find collections, browse products, filter and sort, search, access product details, navigate between pages, and return to previous browsing contexts.

### 6.4 Product page structure

Present products editorially without compromising purchasing usability:

1. Large product photography and gallery.
2. Product name and collection.
3. Price and availability.
4. Concise description.
5. Materials and craftsmanship.
6. Variant or size selection.
7. Prominent purchase action.
8. Additional editorial photography.
9. Related products or collection recommendations.

**The product is the subject; the interface is supporting information.** Do not bury purchasing information inside long editorial content.

---

## 7. Motion

Use motion to make the experience feel tactile and refined: subtle page entrance transitions, gentle image reveals, slight image scaling on hover, underline/opacity transitions on navigation, restrained crossfades, smooth gallery transitions, and occasional subtle parallax.

Motion supports storytelling; it is not the subject. Avoid excessive parallax, long entrance animations, constantly moving elements, scroll hijacking, custom cursors, and animations that delay navigation or purchasing. Respect `prefers-reduced-motion`.

---

## 8. Responsive Editorial Design

Editorial compositions must adapt without losing their visual identity.

| Larger screens | Smaller screens |
|---|---|
| Two-column editorial spreads | Vertically stacked compositions |
| Overlapping typography | Independently positioned headings |
| Side captions | Captions below or beside images |
| Three/four-column product grids | Two-column or single-column grids |
| Horizontal navigation | Compact menu |
| Horizontal image sequences | Vertical sequences or touch carousels |
| Complex collages | Simplified compositions |

Do not automatically centre every element on mobile — editorial asymmetry can remain effective at smaller sizes.

Preserve readability, logical content order, image composition, accessible text overlays, and discoverable purchasing controls. Use fluid layouts and introduce structural breakpoints where the composition requires them.

---

## 9. UX Trade-offs and Verification

Luxury aesthetics must never make the site unnecessarily difficult to use.

| Design choice | Risk | Mitigation |
|---|---|---|
| Minimal navigation | Poor discoverability | Keep navigation complete |
| Small typography | Poor readability | Restrict small text to metadata |
| Large images | Excessive scrolling | Balance imagery with information |
| Unusual layouts | Difficult scanning | Preserve recognizable hierarchy |
| Hidden purchase actions | Poor conversion | Keep primary actions visible |
| Excessive motion | Slower interactions | Use motion selectively |
| Minimal product info | Purchase uncertainty | Provide complete details |
| Low-contrast colour | Accessibility problems | Maintain sufficient contrast |

**Before completing an implementation, verify:** keyboard navigation works; focus indicators are visible; contrast is sufficient; `prefers-reduced-motion` is respected; images are optimized; animations do not obstruct interaction; important content is not hidden on mobile; intermediate viewport widths have been tested.

---

## 10. Implementation Notes

- Inspect the existing project; respect its architecture and conventions.
- Establish the visual direction (typography, colour, spacing, layout tokens) **before** building components.
- Prioritize art direction and photography over UI scaffolding.
- Establish a consistent grid before introducing asymmetry.
- Build reusable components with restrained styling; prefer container queries for editorial components that appear in multiple contexts.
- Keep ecommerce interactions conventional and intuitive even when the visual language is editorial.

Do not introduce decorative effects that do not contribute to brand identity. Do not use generic templates or repetitive card grids as the default composition. Do not sacrifice performance, accessibility, or usability for visual effects.

**Definition of done:** the site feels like a distinctive, carefully art-directed brand publication with the functionality and reliability of a well-designed modern website — visually memorable without being excessive, luxurious without becoming inaccessible or inconvenient.