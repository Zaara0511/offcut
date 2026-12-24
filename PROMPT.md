# Offcut, phase 1: the cutting table

Paste everything below the line into your AI coding tool.

---

## Your role
You are a senior front-end engineer with a strong eye for illustration and motion. Build phase 1 of **Offcut** to the quality of a finished product. Don't stop at a prototype.

## The product
Tailors and boutiques are left with odd-shaped pieces of fabric. Offcut shows them what they can cut from a scrap. Phase 1 is the interactive table: the user arranges paper pattern pieces on a scrap by hand, sees how much cloth is used, and watches the pieces being cut out.

**It's done when a visitor with no instructions can place, turn, fit and cut pieces.**

Out of scope: photo scanning (phase 2), automatic best-fit layout (phase 3), printing (phase 4), a scrap library (phase 5), accounts, a backend, any AI service, a marketing page.

## Technology
- React, TypeScript (strict), Vite, GSAP, and plain CSS with custom properties. No UI kit, no Tailwind and no drag-and-drop library.
- The table is a single inline SVG with `viewBox="0 0 100 82"`. **One SVG unit is one centimetre**, so every size and percentage is real.
- Vitest for the geometry and layout logic.

## Visual theme (keep exactly)
The page is a real tailor's cutting table seen from above. It must not look like a dashboard.

| Token | Hex | Used for |
|---|---|---|
| Mat green | `#0d5a48` | Page background |
| Mat line | `#2b7a66` | 1px grid every 44px |
| Deep green | `#062d25` | Shadow under cloth, holes left after cutting |
| Chalk pink | `#ffc9d6` | Header, chalk outline |
| Hot pink | `#e5386d` | Pins, scissor handles, selection |
| Button pink | `#c81f55` | Main button, with white text |
| Tape yellow | `#ffd02e` | Cutting ticket, tape measure, hover |
| Tissue | `#fff6f2` | Pattern drawer |
| Pattern paper | `#fff0e6` | Pattern pieces |
| Indigo | `#26327f` | Block-print cloth |
| Ink | `#17231f` | Text, dashed lines, toolbar |

- **Fonts:** Shrikhand for the logo and the large percentage only. Mukta (400, 500, 700) for everything else.
- **Materials:** paper pieces have dashed ink outlines. Cloth has a chalk outline and a flat offset shadow. The ticket has a zigzag torn bottom edge and dashed dividers.
- **Avoid:** gradients, glass effects, soft blurred shadows, rounded cards, icon libraries, emoji, dark mode.

## Layout
- **Header, chalk pink:** the "Offcut" logo on the left. On the right, three buttons, each showing a scrap's true outline and fabric; the active one gets a dashed ink border.
- **Left, 216px, tissue:** "Pattern drawer", listing each piece as a small drawing with its name and size in cm. On hover the card turns yellow and tilts about 1 degree.
- **Centre:** the mat and scrap, with a dark toolbar and a one-line status message below.
- **Right, 250px:** the yellow cutting ticket.
- **1000px wide and below:** stack them. The drawer becomes a sideways-scrolling strip, then the mat, then the ticket at full width. The page must never scroll sideways, even at 360px.

## Content
**Scraps**, each with irregular edges and one flaw:
1. Indigo block print, 80 × 65 cm, with a stain
2. Rose stripe, 83 × 66 cm, with a hole
3. Mustard check, 83 × 65 cm, with a stain

**Patterns:** kids' top 30 × 34, pouch side 19 × 17, collar 39 × 13 (curved), sleeve 27 × 20, strap 34 × 5, pocket 13 × 13 (pointed base). Draw real garment shapes, never plain rectangles with labels.

Open part-way through a job: on the indigo scrap, place one top, two pouch sides, a collar, a strap and a pocket, all fitting, with visible room for a sleeve and another pocket.

## Interactions
**Adding**
- Drag from the drawer onto the mat, or tap a card to drop the piece in the first free spot that follows the grain.
- If no spot is found, say so and suggest dragging and turning the piece.

**Moving**
- Use Pointer Events so mouse, pen and touch all work. Movement under 6px counts as a tap.
- If a piece lands in the wrong place but a legal spot exists within 4 cm, slide it there.
- Dragging a piece off the mat puts it away.
- With a mouse or pen, dragging bare cloth slides the scrap and its pieces together, up to 9 cm.

**Toolbar:** Turn left, Turn right (15 degrees each), Half turn, Flip, Put away, Undo, Redo, Clear. Disable whatever can't be used.

**Keyboard**
- Arrows move 0.5 cm, or 2 cm with Shift
- R turns 15 degrees, Shift+R turns back
- F flips, Delete puts away, Escape deselects
- Ctrl/Cmd+Z undoes; Shift+Ctrl/Cmd+Z or Ctrl/Cmd+Y redoes

**Validity, rechecked live during a drag**
- A piece must be fully on the cloth, clear of the flaw, and not overlapping another piece. Pieces may touch.
- Fitting pieces are cream and pinned. Others turn pink with no pin, and the status line names the exact problem.

**Saving:** keep a separate layout for each scrap in localStorage. Validate it when loading, and carry on normally if storage is blocked.

## Cutting ticket
Show the scrap's name and size, the percentage used in large type, a count of each piece, and one line of advice: pieces that don't fit, then pieces off the grain, then "Everything follows the grain".

Calculate the percentage from real polygon areas, counting only pieces that fit. **Never hard-code it.** Disable "Cut the cloth" while any piece doesn't fit.

## Motion
Each animation must explain something.

| Moment | Animation |
|---|---|
| A scrap is laid down | A dashed chalk line draws itself around the edge, 1.5s |
| A piece fits | A pin drops in from above, 0.32s, staggered on first load |
| Near miss | The piece slides into place with a slight overshoot, 0.35s |
| Turn or flip | A quick, springy rotation, 0.28s |
| Cutting | Scissors follow each outline, blades snipping. The piece lifts and leaves a dark hole. About 5s of cutting at most, however many pieces |
| Finished | A yellow tape measure pulls out, stopping at the percentage saved |

After cutting, the main button becomes "Put pieces back". With `prefers-reduced-motion`, jump straight to each end state.

## Geometry
Write this as pure functions with no React:
- Polygon area, and point in polygon
- Placing a polygon with rotation and mirroring
- Overlap: test edge crossings, then points just inside each outline, so exact copies and pieces shifted along a shared edge are caught
- Containment inside a non-convex scrap
- Distance from a polygon to the flaw circle
- Position and direction at any point along an outline, for the scissors

Curves become short straight segments. For curved shapes such as the collar, find a point that is truly inside: the centre of its bounding box may be outside.

## Code structure
```
src/
  geometry.ts     pure maths
  layout.ts       validity, nudging, finding a free spot
  layout.test.ts  tests
  data.ts         scraps, patterns, opening layout
  store.ts        reducer, undo and redo, saving
  art.tsx         ALL illustrations: fabrics, pin, scissors, logo
  PieceView.tsx   one pattern piece
  App.tsx         table, drawer, ticket, cutting sequence
  styles.css
```
Keep every illustration in `art.tsx`, with comments giving each one's origin point. I will replace them with my own drawings, and that must need no other changes.

## Accessibility
- Every action works by keyboard, with visible focus.
- Each piece announces its name and state, such as "Sleeve, overlaps another piece".
- The status line is a live region. Never show a state by colour alone.
- Buttons are at least 44px tall. Body text is at least 14px.

## Test before you finish
1. The opening layout is valid.
2. A piece off the cloth, on the flaw, or on another piece is rejected with the right reason.
3. Touching pieces pass. Exact copies fail.
4. A near miss is nudged into place.
5. A sleeve and a second pocket both fit in the opening layout.
6. Drag, undo, cut, put back, switch scrap and reload all work in a real browser at 1280, 700 and 390px wide, with no console errors.

## How to work
Build in this order, checking each step: geometry and tests, static table, dragging, validity and ticket, keyboard and undo, motion, small screens. At the end, tell me what you tested and anything that doesn't work yet.
