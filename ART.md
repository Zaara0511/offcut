# Putting your own drawings in

Every illustration is in `src/art.tsx`. Each one is a small component. Replace what is inside it and keep its name.

| Component | Where it shows | Drawing area |
|---|---|---|
| `Logo` | Everywhere | Lettering, about 3 times wider than tall |
| `BigScissors` | Landing page, twice | 420 x 200, blades pointing left |
| `TapeRoll` | Landing page, bottom left | 520 x 210, roll on the left |
| `PinCushion` | Landing page, top right | 190 x 180 |
| `Spool` | Landing page, twice in different colours | 120 x 150 |
| `Buttons`, `Chalk` | Landing page | 220 x 120, 130 x 110 |
| `Scissors` | The cutting animation | Two halves, pivot at 0,0, pointing right |
| `Pin` | Every pinned piece | Head at 0,0 |
| `ICONS` | Garment cards | 60 x 60 |
| `Fabrics` | Sample cloth prints | Repeating tiles |

**From a scan:** draw in dark ink on plain white paper, scan or photograph it, then trace it to SVG in Inkscape (Path > Trace Bitmap) or Illustrator (Image Trace). Paste the paths in.

**From a tablet:** export SVG if you can. A transparent PNG also works: use `<image href={...} width="420" height="200" />` inside the component's `<svg>`.
