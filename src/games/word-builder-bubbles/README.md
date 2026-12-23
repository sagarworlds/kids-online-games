# Word Builder Bubbles (`word-builder-bubbles`)

Letters float in bubbles in an underwater scene. The child looks at a picture and a clue and pops the bubbles in the
right order to spell the word. A Hindi pack builds Hindi words from akshars.

**Learning goal:** spelling, letter order, phonics, and linking a picture to its word, in English and in Hindi.

## How to play

1. Pick a word pack (Animals, Food, Home, School, Nature, Sports, Transport or Hindi) and a level. A round is 10 words
   and 3 hints.
2. Read the clue, look at the picture, and watch the row of empty slots: the next one is outlined with a dashed border
   and pulses.
3. Pop the bubble with the next letter: tap it, type the letter, or choose it with the arrow keys and press Enter. It
   flies up into its slot. A wrong letter (a decoy,
   or a letter that comes later in the word) wobbles and floats away, and a new bubble with that letter drifts back
   after a moment, so the word can always be finished.
4. 🔊 reads the word aloud (where the browser can speak; silent otherwise). 💡 **Hint** makes the next correct bubble
   glow with a dashed gold ring for 2 seconds (3 per round, shared across the words).
5. When the word is complete the picture bounces, the word is read aloud (if read-aloud is on), and **Next word**
   appears.

| Level | Words | Decoys | Bubble speed | Help |
| --- | --- | --- | --- | --- |
| Easy | 3–4 letters (cat, frog) | 2 | 40 px/s | Picture and clue, first letter filled in |
| Medium | 5–6 letters (plant, rabbit) | 3 | 70 px/s | Picture only; **Show clue** reveals the clue |
| Hard | 7–9 letters (elephant) | 4, look-alike letters (b/d, m/n) | 100 px/s | Clue words only (the picture appears when the word is done); bubbles bounce off each other |

## The Hindi pack

- **Akshars, not letters.** A bubble holds one akshar: a consonant with its vowel sign and any dot (क, मा, बैं), or a
  joined consonant (त्ता). Splitting टमाटर gives ट, मा, ट, र.
- **Shorter words.** Easy is 2 akshars (the first one given), Medium 3, Hard 4 to 6.
- **The clue names the English word** ("In Hindi: Tomato"), and 🔊 reads the Hindi word with a Hindi voice if the device
  has one. The results show each Hindi word with its English meaning.
- **Decoys look or sound alike:** the same consonant with another vowel sign (का beside की), or a twin consonant
  (ब/व, घ/ध, भ/म, थ/य).
- **No typing.** Most keyboards cannot type an akshar, so use the arrow keys and Enter (or tap).
- Text is marked `lang="hi"` wherever it is Hindi, so screen readers read it as Hindi.

## Rules worth knowing

- **Only the next letter counts.** Any other bubble is a mistake, including a letter that is in the word but not next.
  Repeated letters (apple) each get their own bubble and any matching one counts.
- **Decoys are never letters of the word**, so a decoy is always really wrong. On Hard they are chosen first from
  letters that look like letters in the word.
- **Bubbles never spawn overlapping** and always start fully inside the sea; if the area is too tight for random
  placement a grid is used, and if even that cannot fit the game says so with an error instead of overlapping them.
- **Keyboard:** typing a letter pops the nearest bubble with that letter (nearest to the slot being filled). A letter
  with no bubble does nothing and costs nothing. The arrow keys move a ring from bubble to bubble (and announce it), and
  Enter or Space pops the ringed one; if a button such as Hint has the focus, Enter presses that button instead. Escape
  pauses.
- **Resize / rotate:** bubbles are scaled and clamped into the new sea, so none is ever outside it.
- **Stars:** the average mistakes per word: 1 or fewer = 3 stars, 2 or fewer = 2, otherwise 1.
- **Tricky words** are those with 2 or more mistakes. The results list them, and **Practise tricky words** starts a round
  of just those.

## Word data (`data/words.json`)

Eight packs and 349 words: Animals, Food, Home, School and Nature have 34 each (12 easy, 12 medium and 10 hard), Sports
has 38, Transport 36 and Hindi 105 (65, 30 and 10). The file is checked when the game loads: English words are
lowercase letters only and 3–9 long; Hindi words are Devanagari and 2–6 akshars long; no word twice anywhere, a clue and
a picture for each, at least 25 words per pack and at least 10 per level in each pack (so every pack and level can fill a
round). A level comes from the word's length, so it is stored nowhere else. The Hindi words are the ones in the
Hindi–English Match pairs, leaving out single-akshar words (and Strawberry, whose Hindi name is the English one); the
unit test keeps the two games' words the same.

The pictures are emoji, so there are no image files to download or license. Only older, widely supported emoji are
used (the one exception is the auto-rickshaw 🛺 of 2019, for "rickshaw", which has no older picture). **Needs a human check before release:** that each emoji is a good picture for its word on the devices the
children use (for example the picture for "torch" is a flashlight, and "garden" is a house with a garden), and that the
clues read well for 8 to 10 year olds. The **Hindi words** also need a Hindi reader: the spellings, and that each is the
word a child would use for the picture.

## Design notes

- The sea and bubbles are drawn on the canvas. Because a canvas is invisible to screen readers, there is a hidden list
  of buttons, one per bubble, that pops it, plus live announcements; typing letters is the keyboard route.
- Meaning never depends on colour alone: the next slot is dashed, the hint is a dashed ring, a wrong bubble also shakes
  the slots and shows a message. With *reduce motion* the bobbing, sparkles and flying letters are turned off and the
  bubbles move at half speed.

## File map

```
index.html, main.js, style.css    Page, composition root (routes + data loading), styles
scenes/                           MenuScene, PlayScene, ResultScene (+ BubblesScene base with routes and data)
ui/SeaRenderer.js                 Canvas drawing of the sea, bubbles, hint and keyboard rings, sparkles
logic/                            Pure rules, no DOM (all unit-tested):
  bubbleFactory.js, physics.js    Non-overlapping spawn, respawn, movement, collisions, hit test
  spellingState.js, keyboard.js   Next-unit rule and mistakes, nearest-bubble choice for typing, arrow-key order
  scripts.js                      What differs between English and Hindi: units, level lengths, look-alikes, voice
  decoys.js, words.js             Decoy units, word list validation and picking
  levels.js, scoring.js
```

## Not yet verified

Tested in headless Chromium (desktop and a phone-sized viewport with touch): rounds on all three levels with keyboard
and mouse taps (found by reading the canvas), hints, wrong letters and respawn, the tricky-word round, pause, resize,
and several random seeds; a Hindi round with the arrow keys and Enter, through to the results. Not tried on a real touch
device or Safari, and read-aloud has not been heard with a real voice (English or Hindi).
