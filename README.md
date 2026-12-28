# Offcut

**Point your phone at a scrap of cloth. Offcut measures it, works out what it can become, and shows a tailor where to cut.**

![The landing page](docs/landing.png)

Tailors and boutiques are left with odd-shaped cloth after every job. Working out what fits on it takes longer than reaching for a new roll, so it piles up. Offcut does the working out, in the browser, with no account, no server and no AI service.

| | |
|---|---|
| ![Scanning](docs/scan.png) | ![The cutting table](docs/table.png) |
| ![The stash](docs/stash.png) | ![Printing](docs/print.png) |

## What it does
It starts by asking what you have: leftover cloth, an order, or new cloth to buy. Each leads through the same steps: Cloth, Garment, Size, Layout, Cut. It works in English and Hindi, in inches or centimetres, and can read each step aloud.

1. **Scan.** One photo beside a sheet of A4 gives the scrap's true shape and size.
2. **Suggest.** Every garment and bag, in every size, is tried on the scrap. Whole fits are listed.
3. **Lay out.** Drag pieces by hand, or let the layout search place them.
4. **Print.** Full-size patterns on A4, or a cutting plan with measurements.
5. **Keep.** What is left after cutting goes back into My cloth pieces, ready for the next order.

## The interesting parts
- **Computer vision from scratch** (`src/vision.ts`). Finds the paper to a fraction of a pixel, solves the perspective, then separates cloth from table by learning both sets of colours. On eight computer-made scenes of known size, the traced edge is typically 1 to 2 mm out and within about 6 mm for 95% of its length, on a scrap 70 cm wide. It also passes ten kinds of difficult photo, including yellow bulbs, dim light, hard shadows, creases and busy floors. **Not yet measured on real photos.**
- **Irregular nesting** (`src/nest.ts`). A 1 cm grid makes each placement test a few lookups, so a layout takes a few milliseconds. Simulated annealing then searches piece order and direction in a Web Worker, and an exact-geometry pass squeezes the winners together. It respects fabric grain, one-way prints, stains and holes.
- **PDF writer** (`src/pdf.ts`). No library: it draws in real centimetres, because a sewing pattern that is 2% out is useless.
- **Garments as formulas** (`src/garments.ts`). Measurements in, pattern pieces out. Seams are solved against each other: a sleeve is widened until its curved top is as long as the armhole it is sewn into, and collars are cut to the neckline. `src/sewing.test.ts` checks this for every garment and size.

## Layout benchmark
Twelve garments and three combinations, medium sizes, on 44 inch cloth:

| Method | Cloth needed | Saving on rows |
|---|---|---|
| Straight rows | 30.43 m | |
| Quick layout | 27.87 m | 8% |
| Search, 150 tries each | 26.33 m | 13% |
| Search, 1,500 tries each | 25.56 m | 16% |

"Straight rows" puts each piece in its own box, longest first. It is a simple yardstick, not a measurement of real tailors, who tuck pieces together by eye.

## Run it
    npm install
    npm run dev      # open the address it prints
    npm test         # takes two to three minutes
    npm run build    # one self-contained file: dist/index.html

Built with React, TypeScript, SVG, GSAP and Vite. To replace the illustrations, see `ART.md`. `PROMPT.md` is the original brief for the first phase.

## Put it online
**GitHub Pages:** push this folder to a repository, then choose Settings > Pages > Source: GitHub Actions. Every push to `main` is tested, built and published by `.github/workflows/deploy.yml`.

**Vercel or Netlify:** import the repository. The build command is `npm run build` and the output folder is `dist`.

Then put your name and the repository address in `src/about.ts`, and a footer appears on the landing page. For link previews, change `./share.png` in `index.html` to its full web address.

## How the code is laid out
| | |
|---|---|
| `geometry`, `vision`, `nest`, `layout`, `recommend`, `leftovers`, `sheets`, `pdf` | Pure logic, no React, tested on its own |
| `garments`, `data` | Patterns, sizes and sample cloth |
| `App`, `route`, `flow`, `Steps` | The guided steps and moving between them |
| `Home`, `ClothStep`, `Drawer`, `Ticket`, `CutSummary` | What each step shows |
| `TopBar`, `Menu`, `Sheet`, `PieceTools`, `PieceView`, `toast`, `Ask` | Shared parts of the screen |
| `fits`, `useFits`, `jobs` | Which garments fit, worked out in the background |
| `tips`, `Tour` | The first-visit tips: what they point at, and what they say |
| `cut` | Remembers a cut until its leftover is saved, even after a reload |
| `ruler`, `label` | The marks on the tape, and where a piece's name is written |
| `i18n/en`, `i18n/hi`, `words`, `units`, `settings`, `Listen` | Language, units and reading aloud |
| `Scan`, `Stash`, `Print`, `Landing` | The other screens |
| `library`, `store` | What is saved, and undo |
| `art` | Every illustration |

Choices made along the way, and why, are in `DECISIONS.md`.

## Known limits
- The garment patterns are simplified drafts. Have a tailor test-stitch each one before cutting a customer's cloth.
- Creases, hard shadows, or cloth the same colour as the table make scans less accurate. Cloth close to the table's colour needs its outline corrected by hand.
- Everything is saved in one browser. Use Save backup in My cloth pieces.
- The Hindi has not been checked by a native-speaking tailor yet. The words to check are in `docs/HINDI.md`.
