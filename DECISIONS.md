# Decisions

Each of these had more than one reasonable answer. The simple, safe one was chosen.

| Decision | Why |
|---|---|
| No server, accounts or AI service | Nothing to pay for, nothing to leak, and it works for anyone with the link. The cost is that data stays in one browser, so there is a backup file. |
| Own computer vision instead of a downloaded model | A model would add tens of megabytes. Cloth on a table is a simple enough scene to separate by colour. |
| A4 paper for scale, card as a fallback | Errors grow with distance from the reference, and A4 is about 3.5 times longer than a card. |
| Usable cloth starts 5 mm inside the traced edge | Allows for fraying and small scanning errors. |
| Layout search stops at 6 seconds | Longer searches save a few more centimetres, but people stop waiting. |
| Grain is never broken automatically | A shorter layout is worthless if the garment hangs badly. |
| Baby top and frock open at the back | A closed neckline small enough to look right is too small for a child's head. |
| Sleeves are solved from the armhole | Independent formulas drifted apart by up to 33% between sizes. |
| Patterns are labelled as drafts everywhere | No tailor has sewn them yet, and cloth costs money. |
| Sound is off until asked for | Unexpected noise is rude. |
| Fonts come from Google Fonts | Smaller page. Without a connection, the page falls back to plain fonts and still works. |
| No offline app mode yet | A cached old version could hide fixes. The page already runs without a connection once open. |
| Nothing was published to GitHub or a host | Those are the owner's accounts. Everything needed is ready in this folder. |

## Bugs found by the final review, now fixed
- Changing cloth while the engine was arranging crashed the app.
- Filtering the stash to nothing while matching an order crashed it too.
- Sleeves did not match armholes, the T-shirt neckband was longer than the neck, and two children's garments would not go over the head.
- The A4 sheet was not found under yellow or dim light.
- Cloth running off the edge of the photo gave a wrong size without warning.
- Pieces that did not fit could not be placed from the keyboard.
