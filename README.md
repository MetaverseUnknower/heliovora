# Hollow Star

A Galaxy Gardeners boss fight for the **GAME OVER 2026** Decentraland game jam.

Gardeners grow their gardens by starlight. Something has been hollowing stars out from the inside, and it has taken
the star that lights a garden world. You start on a carrier's hangar deck, crew one of four two-seat fighters, and
launch into the dark to burn it out.

## How it plays

- **Board.** Walk onto a PILOT pad to fly, or a COPILOT pad to work a fighter's turret. The first person aboard starts a
  30-second countdown; a full carrier (ten seats) launches at once. It plays fine alone.
- **Launch.** The squadron drops out of the bay and forms up in a V. Then the arena is yours: fly anywhere.
- **Find it.** Space is dark: stars to steer by (a galaxy band, a nebula, three bright beacon stars), and the star
  eater a black hole in them. Fly by your headlight and the radar: the star, your wingmates, the carrier (gold) and
  the garden world out past the edge. The star eater sleeps until someone shoots it.
- **Fight it.** Awake, it reaches for you with plasma tendrils, flings flares and inhales, dragging every fighter in.
  After each attack its rift opens (RIFT OPEN — FIRE!): that's when it can be hurt. The crosshair turns gold over the
  open rift; your guns reach about 380 m. It gets angrier as it weakens. A solo run takes about three minutes.
  - A tendril's tip follows you through its wind-up (TENDRIL! DODGE): a steady turn won't shake it; dodge (1), or break
    hard with a boost. One that catches you slows your steering, drags you in and burns your hull. Mash A / D to
    struggle free, or have anyone (your copilot too) shoot the tendril. Help is always faster.
  - Don't hug it: its corona burns.
  - As it weakens, starlight breaks through widening cracks. Looking into it washes out your screen, and a shaft of
    light sweeping over you blinds you and gives it a free attack.
- **Win or lose.** Shot down, you relaunch from the carrier while it has spare fighters. Burn the hollow out and the
  star burns gold again, and the garden world blooms.

## Controls

| | Desktop | Phone |
|---|---|---|
| Point the ship | mouse (pitch inverted: pull back to climb) | joystick (inverted) |
| Thrust / reverse | W / S | always on |
| Strafe left / right | A / D | — |
| Up / down thrust | Space / Shift | — |
| Roll | 3 / 4 (Q isn't passed to scenes) | — |
| Boost | E | E |
| Fire | F or click | the big button (or tap the right side) |
| Dodge | 1, or double-tap A / D | jump |
| Flip (U-turn, keeps your momentum) | 2 | 2 |
| Struggle when caught | mash A / D | mash jump |

**Nine languages:** English, Spanish, Portuguese, French, German, Russian, Chinese, Japanese and Korean, picked on
the carrier's deck.

**Best on desktop.** Phones fly a simpler ship (no strafe, roll or up/down thrust; the engines run at cruise), with
the on-screen buttons switched to the fighter's while you fly and a gentle aim assist onto the open rift.

Flight is six degrees of freedom with momentum: pointing isn't moving, you coast, and the engines only push you up
to cruise (a boost nearly triples it). Thrusters on the ship fire whichever way you push. The star's gravity pulls harder the closer you get: dive past it and it flings you out
faster than your engines can (a slingshot); fall too deep and only a boost climbs out.

## Running it locally

Needs Node 22.

```bash
npm install
npm test                 # the game rules: flight, the boss, the run, the launch
npm start                # the preview on port 8002, with a multiplayer server that restarts itself
```

Then open the preview in the Decentraland desktop explorer
(`decentraland://realm=http%3A%2F%2F127.0.0.1%3A8002&position=0%2C0&local-scene=true`). `npm start` runs
`tools/preview.sh`: the SDK's own preview server exits for good on a scene reload, which leaves the hangar empty, so
the script runs it separately and brings it back whenever it stops.

- `npm run models` rebuilds the GLBs from `tools/blender/*.py` (Blender 3.6, headless).
- `npm run sounds` regenerates the synthesised sounds (`tools/make-sounds.sh`, ffmpeg).

## How it's built

- **Decentraland SDK 7, authoritative multiplayer.** The server owns the run (seats, launch, the reserve of spare
  fighters, the boss) and publishes it as synced components. Each pilot flies their own fighter locally and reports
  its position ten times a second; everyone else draws it smoothed.
- **The rules are pure TypeScript** in `src/shared` (no engine imports), unit-tested with vitest: `flight.ts`,
  `boss.ts`, `run.ts`, `formation.ts`, `smooth.ts` and friends.
- **Everything visible is made here:** the star, the fighter, the hangar and the dark are Blender scripts in
  `tools/blender`; the sound effects are synthesised with ffmpeg (the music is credited below). Some flight code and sounds come from Galaxy Gardeners'
  Pod Squadron.

## Credits

Made by Unknower, with Claude, for GAME OVER 2026. Part of the Galaxy Gardeners universe.

Music made with [Suno](https://suno.com): "The Unknown Awaits" (the carrier), "Launch Authorization", "Starfall
Protocol" (the fight), "Victory" and "Fallen Squadron" (defeat).

## License

MIT — see [LICENSE](LICENSE).
