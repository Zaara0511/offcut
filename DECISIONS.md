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
| The home screen opens first, for everyone | New users see three plain choices. The page that explains Offcut is one tap away, at `#about`. |
| Tips point, but never block | People learn by doing. Using the thing pointed at moves to the next tip, and Skip tips turns them all off. |
| One way out in sight, the rest behind a fold | Four equal buttons made people stop and read. Nothing was removed. |
| Tapping a garment never adds it | People tap to look. Only "Place on cloth" changes the cloth. |
| Garments that don't fit are left out of a cut | Cutting half a garment by accident wastes cloth. A tick box allows it on purpose. |
| Fit checks run in a background worker | Trying every garment in every size takes a few seconds, and the page must stay quick. |
| New cloth is always in metres | Shops sell it by the metre. Every other length follows the inch or cm setting. |
| Names are translated on screen, never in saved data | Old data keeps working, and the language can change at any time. |
| Sound is off until asked for | Unexpected noise is rude. |
| Fonts come from Google Fonts | Smaller page. Without a connection, the page falls back to plain fonts and still works. |
| No offline app mode yet | A cached old version could hide fixes. The page already runs without a connection once open. |
| The tape under a cut cloth measures its width | It used to show percent used, which read as centimetres. The percentage is in the summary. |
| Nothing was published to GitHub or a host | Those are the owner's accounts. Everything needed is ready in this folder. |

## Bugs found by the final review, now fixed
- Changing cloth while the engine was arranging crashed the app.
- Filtering the stash to nothing while matching an order crashed it too.
- Sleeves did not match armholes, the T-shirt neckband was longer than the neck, and two children's garments would not go over the head.
- The A4 sheet was not found under yellow or dim light.
- Cloth running off the edge of the photo gave a wrong size without warning.
- Pieces that did not fit could not be placed from the keyboard.
