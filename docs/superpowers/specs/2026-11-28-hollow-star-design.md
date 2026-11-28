# Hollow Star — design

A Galaxy Gardeners boss fight for the GAME OVER 2026 jam. It replaces The Wait as the jam entry. "Hollow Star" is a
working title (my call).

## Intent

The user wants an open-arena space flyer, with ship controls in the spirit of Star Fox's all-range mode. The squadron
fights a demon that has possessed a star and turned it into a weapon that attacks ships. The boss keeps what worked in
The Wait's Muck:
- it pulls you in;
- it restricts your motion;
- it harms you while it holds you.

It must fit Galaxy Gardeners lore. The jam's judging criteria, all equally weighted, are:
- Boss Design;
- Boss Mechanics;
- Gameplay & Controls;
- Challenge & Victory;
- Creativity & Originality;
- World Design & Presentation;
- Technical Quality.

Ties go to Boss Mechanics, then Gameplay & Controls.

## Goals

- **The carrier start (user's design).** You start aboard a carrier that holds four fighters. Each fighter has a pilot
  seat and a copilot seat. The pilot flies and fires the main guns. The copilot is a second gunner with a turret of
  their own.
- **The launch (user's design).** Once everyone is aboard, a cutscene shows the squadron flying out. The fight starts
  with everyone in formation, and anyone can break off and fly anywhere in a giant space arena.
- **The boss (agreed).** A possessed star:
  - its gravity pulls you in, and boosting breaks free;
  - plasma tendrils grab a fighter, which slows its steering, drags it inward and burns its hull;
  - any gunner can shoot the tendril to free a fighter, including the held fighter's own copilot;
  - it winds up flares that you can see coming and dodge;
  - its core opens after attacks, and that is when you can hurt it;
  - it gets angrier as its health drops.
- **Playable alone (agreed).** The jam rules say the game "must not depend on a host or other players being present".
  The carrier launches 30 s after the first person boards, or straight away when all eight seats are full.
- **Win, lose and respawn (agreed).**
  - A destroyed fighter drifts back and relaunches a few seconds later.
  - The carrier holds a reserve of spare fighters (user). The run is lost when the reserve is used up and no fighter
    is left flying.
  - Winning reignites the star, and the garden world it lights blooms.
- **The jam loop.** One run takes about 5 minutes. Spawn to first shot takes under 45 s, counting the 30 s launch wait.
  There's a clear objective, onboarding and a satisfying victory moment.

## Non-goals

- **No live Galaxy Gardeners systems.** No sign-in, no accounts server, no real ships, pods or rewards. Nothing in
  Pod Squadron, the ship, Stellar Station or the Departure Terminal changes.
- **No minion waves, upgrades or persistent progression.** If there's time, minions are a stretch goal.

## Anti-goals

- **Copilot gun (user).** The copilot gun must never fire on its own. A fighter without a copilot just has one gun.
- **No copied IP.** No Star Fox names, ships or art, and no Project Hail Mary names or look. The Astrophage idea is
  only a vibe; this demon is our own.
- **No permadeath, and no run that ends the moment one player dies.**
- **Nothing that needs other players, a host, or a live tuning change after the deadline.**

## Constraints

- **Deadline.** Nov 30, 23:59 UTC. It's Nov 28 now, so the job is two days. After the deadline, nothing in the deployed
  scene or its data may change.
- **Jam rules** (from The Wait's spec, read 2026-11-17):
  - The game must be deployed to the assigned RGL-managed World. It isn't assigned yet.
  - The experience must be newly created during Nov 24–30. Reusing existing code and assets you have rights to is
    allowed.
  - The source must be in a public GitHub repo under an open-source license, with the submitted commit kept
    identifiable.
  - **Open-sourcing (user).** The Pod Squadron code and assets copied in may be published under that license.
- **No Discord release notes (user).** The Galaxy Gardeners release-notes rule doesn't apply to this game.
- **Platform.** SDK 7, auth-server build, the same version as The Wait (`@dcl/sdk` / `@dcl/js-runtime`
  `7.30.2-37807847179.commit-24c42ea`), with `"authoritativeMultiplayer": true`.
- **Preview quirk.** The preview loses its Multiplayer Server on hot reload. Restart it with `--no-client` on port
  8002.
- **Open: world size.** The RGL World's size is unknown. The arena's radius and the scene's parcel count are config
  values. The design assumes at least 16×16 parcels (256 m), and the arena shrinks to fit.
- **Open: authoritative server.** Whether the assigned World can run an authoritative server is unknown. The fallback
  is a single-player run, with the boss simulated in the scene.
- **Devices.** Desktop first. On phones, Pod Squadron's touch layout carries over.

## Approaches

1. **A new jam scene that reuses Pod Squadron's flight code (chosen by the user).**
   - Copy from `~/Git/pod-squadron-dcl`:
     - the parked avatar, input lock and chase camera (`flight/rig.ts`, `chase.ts`);
     - `boost.ts`, `fire.ts`, `input.ts`, `doubleTap.ts`;
     - the audio modules;
     - the pod and `daisy_cruiser` models and the sound effects.
   - Steering changes from on-rails to free flight.
   - An authoritative server, The Wait's setup, owns the boss and the shared run.
   - The cost is duplicated code instead of shared code.
2. **A mode inside Pod Squadron.** Rejected. It's tied to sign-in, sortie checks and the live accounts server, which
   is too much to untangle in two days and a risk to a live scene.
3. **From scratch.** Rejected. It throws away flight feel already tuned through playtests.

## 1. Lore

- Gardeners grow their gardens by starlight.
- Something has been hollowing stars out from the inside, and it has taken the star that lights a garden world.
- The carrier's squadron is sent to burn it out.
- Winning reignites the star: its colour turns from the demon's sick violet back to gold, and the garden planet in the
  sky turns green.
- Names (the demon, the star, the carrier, the fighters) are the builder's call. They must sound like Galaxy Gardeners,
  which is botanical and cheerful, while the demon is the one wrong thing in that world.

## 2. The carrier

- **Arrival.** You arrive on the carrier's hangar deck: four fighters in a row, each with two glowing seat markers
  (PILOT, COPILOT).
- **The card.** On arrival, a card gives:
  - the objective, "Burn the hollow out of the star";
  - the controls, which are shown again when you sit down.
- **Boarding.** Click a seat marker to board.
  - The first person aboard starts a 30 s launch countdown, shown in the hangar and the HUD.
  - All eight seats filled launches at once.
  - Leaving a seat gives it up.
  - **Copilot with no pilot (my call).** A copilot seat opens only once that fighter has a pilot. If a pilot leaves
    mid-flight, their copilot moves into the pilot seat and keeps flying.
  - **Testing (my call).** Server testing happens in the local auth-server preview, as with The Wait. The rules live in
    pure shared code, so the in-scene single-player fallback only gets built if RGL says the World can't run a server.
- **Joining during a run.** There's one run at a time.
  - A newcomer can take a free copilot seat on a flying fighter. Their camera joins it at once.
  - A newcomer can also take a fighter still in the hangar. That fighter launches alone through a short version of the
    launch.
  - Between runs, the hangar resets.
- **The cutscene.** About 8 s of camera shots:
  - the hangar doors open;
  - the fighters drop out one by one;
  - the squadron forms up in a V;
  - the possessed star fills the frame.
  
  Then control hands over, with the squadron in formation facing the star. The cutscene is not skippable, to keep
  everyone in sync, and it's short enough not to need a skip.

## 3. Flying

- **An open-arena boss battle (user).** This is not Pod Squadron's fly-through, where the pod slides around a corridor
  that scrolls past. The fighter has a real heading and goes wherever it points, anywhere in the arena: circling the
  star, diving at the core, turning to rescue a wingmate. It should feel like Pod Squadron (same speeds, boost, roll,
  chase camera, rapid fire), but steering turns the fighter instead of sliding it, and the camera follows the turn.
  The fighter also needs a fast way to turn around, such as a U-turn loop on double-tapping brake (my call).
- **Free flight.** The pilot always moves forward at cruise speed. Mouse or WASD turns and pitches the fighter (yaw and
  pitch). Banking is visual only.
- **Controls from Pod Squadron.** Boost on an energy tank, brake, a barrel roll dodge on a cooldown, and hold-to-fire.
- **The roll.** It gives brief invulnerability to flares and slips a tendril that's winding up.
- **The camera.** A chase camera behind and above the fighter, eased as in Pod Squadron.
- **The arena.** A large sphere around the star.
  - Crossing its edge turns the fighter back gently, with a "RETURN TO THE FIGHT" warning.
  - Flying into the star's corona burns the hull fast.
- **The copilot.**
  - Their camera rides the pilot's fighter, placed at the turret and looking where they aim.
  - The mouse aims a turret over a wide arc around the fighter, roughly the whole upper half.
  - Clicking fires. The copilot can't steer.
  - The pilot's fighter pose reaches the copilot about 10 times a second. The copilot's view smooths it so the ride
    isn't jerky. This is the riskiest piece, and the first thing to test in the explorer.
- **Other players.** Every fighter is visible to everyone, smoothed the same way, with each pilot's name above it.

## 4. The boss

The star sits at the arena's centre. A demon lives inside it, shown by:
- violet veins across the surface;
- a slow pulse;
- one great eye or core that forms on the surface facing its current target.

**Attacks.** Each attack is telegraphed. Wind-ups are visible and shorten as it gets angrier.
- **Pull.** A constant gravity well pulls every fighter in, stronger near the star. The **Inhale** attack strengthens
  it hugely for a few seconds, with a visible sucking effect and sound. You boost outward to escape it.
- **Tendril grab.**
  - The wind-up: a plasma tendril rises and glows toward one fighter for about 1.2 s. A roll or a hard turn dodges it.
  - A grab: the held fighter steers at about 20%, is dragged toward the star, and loses hull every second.
  - Breaking free: shooting the tendril with enough hits, from any gunner, snaps it.
  - Alone: mashing roll struggles free, but more slowly than being shot free. Being helped is always faster, as with
    reaching out in The Wait.
- **Flares.** Arcs or bursts of plasma flung outward along a visible path, dodged by flying out of the path or rolling.

**Openings.** After each attack, the core opens for a few seconds. Shots on the core do full damage. Shots anywhere else
on the star do almost nothing, and the hit effect shows they bounce off.

**Phases and temper.** Three phases, split by health:
- phase 1 uses pull and single attacks;
- phase 2 starts with a roar, then chains two attacks and grabs more often;
- phase 3 is the star turned into a full weapon: shorter wind-ups, two tendrils at once, and constant flares.

**Scaling.** Boss health scales with the number of crewed fighters, so a solo pilot wins in about 4 minutes and a full
squadron in about the same.

## 5. Hull, downed, win, lose

- **Hull.** Each fighter has hull points, shown on the HUD for both crew.
- **Downed.**
  - At 0 hull the fighter breaks apart and both crew watch from a carrier camera.
  - About 5 s later the fighter relaunches from the carrier, at full hull, using one spare from the reserve.
  - The boss keeps its health.
- **The reserve (user).** At launch, the carrier holds 3 spare fighters plus 1 per crewed fighter, shown on the HUD
  (alone, that's 4). Every relaunch uses one.
- **Lost.**
  - When a fighter goes down with the reserve empty, it can't relaunch. When no crewed fighter is left flying, the run
    is lost: "THE STAR IS LOST".
  - Everyone returns to the hangar.
  - The boss resets for the next run.
- **Won.**
  - At 0 health, the core bursts and the violet drains out of the star.
  - It reignites gold.
  - The arena's light turns warm, and the garden world in the sky blooms green.
  - The squadron returns to the carrier, and a victory card shows the time and the crew.

## 6. Networking

- **The server owns:**
  - seats and the countdown;
  - the run state (waiting, launching, fighting, won, lost);
  - boss health, phase, attacks and targets;
  - grabs, and every fighter's hull and downed state.
- **Each pilot's client:**
  - flies its own fighter;
  - sends its pose to the server about 10 times a second;
  - reports its hits.
- **Copilots** report their hits.
- **Server checks.** The server checks each hit is plausible (the shooter is in range of the target and within the
  rate of fire) before applying it.
- **The fallback.** If the World can't run the server, the same rules run in the scene for a single player. The rules
  should therefore live in pure shared code, as in The Wait (`src/shared`).

## 7. Testing

- **Unit tests on the pure rules:**
  - seats and the countdown;
  - boss phases, attack scheduling and openings;
  - grab and release (including mashing free alone, and that help is faster);
  - the gravity pull;
  - hull, downed, relaunch, lost and won;
  - hit plausibility;
  - free-flight steering;
  - the arena boundary;
  - pose smoothing;
  - a simulated solo run that ends in about 4 minutes.
- **In the explorer:**
  - copilot smoothness (on day 1);
  - the cutscene;
  - reading the boss's tells;
  - frame rate with all effects on;
  - a full run alone, and a two-client run.

## Order of work

1. **Day 1.** One pilot against the full boss in the arena, playable alone, on the server. Prove the copilot ride early.
2. **Day 2.**
   - The other fighters in multiplayer.
   - The copilot seats.
   - The carrier hangar and the launch cutscene.
   - The win and lose moments.
   - Polish and deploy.
3. **Cut order if time runs short:**
   1. the second tendril in phase 3;
   2. latecomers joining a flying fighter;
   3. copilot seats;
   4. the cutscene, which becomes a single camera move.

## Left to the builder

- Names.
- Every number not pinned above.
- The look of the star, demon, fighters (reused pods or a new two-seat model) and the hangar.
- Sound.
- The exact formation.
- The turret arc.

## Amendment (user, Nov 28): darkness, radar, waking it, and the blinding light

- **Darkness (user).** Space is pitch black at first: a black dome around the arena hides the sky. Each fighter has a
  headlight that lights what is in front of it; wingmates show as small running lights.
- **Radar (user).** A round HUD radar shows the star eater (a big faint blip), wingmates, and, once it is awake,
  incoming tendrils and flares. On the first flight out it is the only way to find the star eater.
- **Waking it (user).** The star eater sits dormant: a black crust, nothing glowing, seen only in your headlight. It
  does not attack until someone shoots it. The first hit wakes it: the violet veins light up, it roars, the fight
  begins.
- **Cracks of starlight (user).** As its health falls, the gold cracks in its crust widen and more starlight pours out,
  so the arena brightens as you win. That light blinds:
  - **Glare:** facing the cracks washes your screen out, more the weaker it is. Glare only hides things (my call:
    the monster gets no bonus from it; looking into the light is your risk).
  - **Shafts:** from phase 2 (one shaft) and phase 3 (two), beams of light sweep slowly out of the cracks. A shaft
    passing over a fighter blinds it, whiting out the screen for a moment, **and gives the monster an opening on it
    (user)**: if it is between attacks, it lashes a tendril at the blinded fighter on a short wind-up.
  - Winning burns the crust away entirely.
