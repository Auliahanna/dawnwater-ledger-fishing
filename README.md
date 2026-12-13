# Dawnwater Ledger

![make.fun](https://make.fun/badge/best-fishing-game-20261213-1200.svg)
![rank](https://make.fun/badge/best-fishing-game-20261213-1200/Auliahanna/dawnwater-ledger-fishing/rank.svg)
![reward](https://make.fun/badge/best-fishing-game-20261213-1200/Auliahanna/dawnwater-ledger-fishing/reward.svg)

One fishing day at a painted cove, from first light to dusk. Cast from the
old pier into three spots — the calm shallows, the kelp beds, the deep
channel — read the nibbles on your bobber, strike on the bite, then fight
the fish on line tension: hold to reel, ease off when it runs, or the line
snaps. Every catch is weighed, priced, and written into the day's ledger;
coins buy a better rod, silk line, and a glow lure before the light goes.

Entered in the make.fun bounty
[Make the best fishing game](https://make.fun/bounty/best-fishing-game-20261213-1200).

## How to play

- A day runs 06:00–18:00. Dawn and dusk are feeding frenzies: rarer fish.
- Twelve species from Silver Sardine to the legendary Old Dawnwater, each
  with its own colours, pattern, size range, and fight.
- Spots matter: perch and bream haunt the pier, bass hide in the kelp,
  tuna, marlin, and legends run the deep channel.
- The catch log doubles as the tackle shop: rod reels faster, line forgives
  more tension, lure draws rarer fish. Species checklist included.

## Controls

| Input | Action |
| --- | --- |
| Hold Space / mouse, release | Charge and throw the cast |
| Tap Space / click on the **!** | Strike to hook the fish |
| Hold / release Space or mouse | Reel in / ease off during the fight |
| 1 / 2 / 3 | Old Pier / Kelp Beds / Deep Channel |
| L or Tab | Catch log & tackle shop |
| M | Mute / unmute |
| Enter | New dawn after dusk |

## Running it

Fully offline: plain HTML, CSS, and ES modules; all art is drawn on canvas
and all sound synthesized with WebAudio — no external assets, no network.

```sh
node serve.ts   # serves game/ on port 8080
```

Add `?seed=7` to replay a day, or `?shot=cast|reel|catch|log&seed=7` for
the deterministic screenshot scenes listed in `shots.json`.
