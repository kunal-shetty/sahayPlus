# Design

Many people who use Sahay+ are old, tired or worried. Every screen should be
calm and clear.

## Rules

1. **One main action.** Each screen has one filled button.
2. **Big targets.** Nothing important is small or close to something else to tap.
3. **Plain words.** "Medicine not taken yet", not "Adherence event missed".
4. **Colour never speaks alone.** Pair it with a word or an icon.
5. **Undo or ask.** A mistaken tap must be easy to take back. An SOS can be
   cancelled for 10 seconds.
6. **Say what really happened.** Don't show "sent" before it is.
7. **Icons, not emoji.** Emoji look different on every phone.
8. **Respect text size.** Android screens must work at 150%.

## Ideas we follow

| Law of UX | In Sahay+ |
| --- | --- |
| Hick's law: fewer choices are quicker | The receiver has one main screen and sees one medicine at a time |
| Fitts's law: big and near is easy | Tall, full-width buttons on the phone |
| Miller's law: group things | The web menu is split into three short groups |
| Jakob's law: be familiar | Messages look like any chat app |
| Von Restorff effect: the odd one stands out | Red is kept for SOS and removing things |

## Colours

| Name | Value | Used for |
| --- | --- | --- |
| Background | `#FFFBF5` | Behind everything |
| Green | `#1B6B5F` | Main buttons, links, the current page |
| Text | `#17403F` | Text |
| Mint | `#DDF3D8` | Current menu item, tiles |
| Lilac, sky, sun | `#E9E1FD`, `#DCEBFB`, `#FFEFC0` | Tiles and drawings only |

Success, warning and danger colours are used only when they mean that. The web
values are in `web/app/globals.css`, the Android ones in
`app/app/src/main/res/values/`. Text needs a contrast of at least 4.5 to 1.

## Type and pictures

The typeface is Nunito: extra bold for titles, semibold for labels. Icons are
from Lucide. Drawings are simple shapes of homes, plants and phones. They don't
show old people, so nobody feels labelled.
