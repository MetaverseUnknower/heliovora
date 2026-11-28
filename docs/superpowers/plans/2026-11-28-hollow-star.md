# Hollow Star Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Galaxy Gardeners open-arena boss fight for the GAME OVER jam. Up to four two-seat fighters launch from a
carrier and fight a possessed star that pulls ships in, grabs them and burns them.

**Architecture:**
- **Rules.** All game rules live in pure modules in `src/shared`, unit-tested with vitest and free of engine imports:
  - free flight, the arena and pull;
  - the boss;
  - seats and the run.
- **Server.** An authoritative server (`isServer()`) owns the run and the boss. It publishes them as synced
  components and sends one-off events as messages. This is The Wait's pattern: `createBasin` → `createRun`,
  `publish.ts`, `net.ts` with a `LOCAL_RUN` fallback.
- **Clients.** Each pilot's client flies its own fighter and sends its pose about 10 times a second. Clients render
  everything else from the synced state.

**Tech Stack:**
- Decentraland SDK 7, auth-server build;
- TypeScript and vitest;
- Blender 3.6, headless, for the star, fighter and hangar models;
- ffmpeg for synthesised sounds.

**Spec:** `docs/superpowers/specs/2026-11-28-hollow-star-design.md`

## Global Constraints

- **Deadline.** Nov 30, 23:59 UTC. Nothing deployed may change after it.
- **SDK versions.** `@dcl/sdk` and `@dcl/js-runtime` at `7.30.2-37807847179.commit-24c42ea`, `vitest` `3.2.7`, with
  `"authoritativeMultiplayer": true`. Node 22: `PATH=~/.nvm/versions/node/v22.23.3/bin:$PATH`.
- **The World.** Deploy to the assigned RGL World. Until it's assigned, `worldConfiguration.name` stays
  `TBD-assigned.dcl.eth`.
- **License.** A public GitHub repo under the MIT license. The copied Pod Squadron code and assets may be published
  (user).
- **No Discord release notes** for this game (user).
- **No copied IP.** No Star Fox or Project Hail Mary names, ships or art.
- **The copilot gun never fires on its own** (user).
- **Playable alone.** The game must not depend on a host or other players.
- **The preview.** The auth-server preview loses its server on hot reload. After edits, restart it with
  `npx sdk-commands start --port 8002 --no-client` and open
  `decentraland://realm=http%3A%2F%2F127.0.0.1%3A8002&position=0%2C0&dclenv=org&local-scene=true`.
- **Entities stay inside the scene.** Anything outside the scene's parcels or above its height limit is hidden. The
  height limit is `log2(parcels + 1) × 20` m.
- **Commits** end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Verify models.** After any model change, render a preview PNG and look at it, and check geometry with numbers
  (user memory).

## Review Focus

1. **Players leaving mid-run.**
   - A pilot leaves with a copilot aboard: the copilot is promoted.
   - The last crew member leaves: the run resets to waiting, and the boss resets.

   Tests in Task 5.
2. **Poses that jump.** A relaunch teleports a fighter back to the carrier, so the smoothing must snap, not glide
   across the arena. Late or out-of-order poses are ignored. Tests in Task 3.
3. **The boss's target disappears mid-wind-up** (downed, left or released): the attack cancels and opens the core
   anyway, never grabbing a dead fighter. Tests in Task 4.
4. **The run ends while someone is held or joining:**
   - won or lost clears every grab;
   - board requests during launching or won/lost wait for the next run, or join as copilot during fighting.

   Tests in Task 5.
5. **Leaving the scene.** The arena boundary never lets a fighter (or the camera behind it) leave the scene's bounds
   or height limit, even while boosting outward or rolling. Tests in Task 2.

---

### Task 1: Scaffold the scene

**Files:**
- Create:
  - `package.json`, `tsconfig.json`, `scene.json`, `.gitignore`, `LICENSE` (MIT), `README.md` (a stub);
  - `src/index.ts`, `src/config.ts`;
  - `src/shared/vec.ts`, `src/shared/arena.ts`;
  - `tests/arena.test.ts`.
- Copy:
  - from `~/Git/pod-squadron-dcl/assets/models`: `pod_explorer.glb`, `daisy_cruiser.glb`, `space_dome.glb`,
    `planet_terrestrial.glb`, `planet_barren.glb`;
  - from `assets/audio`: `laser.mp3`, `hit.mp3`, `boost.mp3`, `brake.mp3`, `roll.mp3`, `engine_loop.wav`,
    `pod_eject.mp3`, `fanfare_pod_destroyed.mp3`;
  - into the same folders.

**Interfaces:**
- **Produces:**
  - `type Vec3 = { x: number; y: number; z: number }`, plus `add`, `sub`, `scale`, `len`, `norm`, `dot`, `cross` and
    `lerp` in `src/shared/vec.ts`;
  - `PARCELS_SIDE` in `src/config.ts` (16), and `LOCAL_RUN` (false);
  - `arenaFor(side: number): Arena`, where
    `Arena = { center: Vec3; radius: number; floorY: number; ceilY: number; starR: number; coronaR: number; sceneMax: number }`;
  - `ARENA = arenaFor(PARCELS_SIDE)`.

Steps:
- [ ] **Step 1: Copy the project files from The Wait.**
  - Copy `package.json`, `tsconfig.json` and `.gitignore`, renaming the project `hollow-star`.
  - `scene.json` gets a 16×16 grid (`0,0` … `15,15`), the title "Hollow Star", the description "Burn the hollow out
    of the star.", `authoritativeMultiplayer`, and the world name `TBD-assigned.dcl.eth` with the minimap hidden.
  - The spawn is at the carrier's hangar spot. Task 10 sets it, so use `x 128, y 0, z 20` for now.
  - Run `npm install`.
- [ ] **Step 2: Write the failing tests** in `tests/arena.test.ts`:
  - `arenaFor(16)`: the centre is at `x = z = 128`; `radius` is at most `128 − 12`; `ceilY` is at most
    `log2(257) × 20 − 10` (about 150); `floorY` is at least 10; the centre's y lies halfway between floor and ceiling;
    `starR` is at most `radius / 5`; `coronaR` is `starR × 1.35`.
  - `arenaFor(32)` scales its radius up, and its ceiling sits below `log2(1025) × 20 − 10`.
- [ ] **Step 3: Run it.** `npx vitest run tests/arena.test.ts` → FAIL (module missing).
- [ ] **Step 4: Implement `vec.ts`, `arena.ts`, `config.ts` and `src/index.ts`.**
  - `index.ts` is a `main()` that calls `startServer()` when `isServer() && !LOCAL_RUN`, and `startClient()`
    otherwise.
  - For now both are empty stubs in `src/server/index.ts` and `src/client/index.ts`.
- [ ] **Step 5: Run the tests and build.** `npx vitest run` → PASS. Then `npx sdk-commands build` → succeeds.
- [ ] **Step 6: Commit.** `git add -A && git commit -m "chore: scaffold Hollow Star (auth-server scene, arena sizing)"`

### Task 2: Free flight, pull and the arena edge (pure)

**Files:**
- Create: `src/shared/flight.ts`, `tests/flight.test.ts`.
- Copy and adapt from Pod Squadron:
  - `src/shared/boost.ts`, `fire.ts` and `doubleTap.ts`, with constants moved into `src/shared/tuning.ts`;
  - their tests.

**Interfaces:**
- **Consumes:** `Vec3` and `ARENA` from Task 1.
- **Produces** (in `src/shared/flight.ts`):
  - `type FlightInput = { turnX: number; turnY: number; boost: boolean; brake: boolean; roll: 'left'|'right'|null; uTurn: boolean }`.
    `turnX` and `turnY` run −1…1, already combining mouse and keys.
  - `type Flight = { pos: Vec3; yaw: number; pitch: number; bank: number; speed: number; tank: BoostTank; rollT: number; rollDir: number; rollCooldown: number; uTurnT: number }`.
    Angles are in degrees. Yaw 0 is +z and 90 is +x. Pitch is positive nose-up and clamped to ±70.
  - `type FlightEnv = { pull: Vec3; steer: number; drag: Vec3 }`. `steer` is 1 normally and 0.2 while held. `drag` is
    the tendril's tow in m/s.
  - `newFlight(pos: Vec3, yaw: number): Flight`
  - `stepFlight(f: Flight, i: FlightInput, env: FlightEnv, dt: number): Flight`
  - `forward(yaw: number, pitch: number): Vec3`
  - `rolling(f: Flight): boolean`
  - `pullAt(pos: Vec3, inhale: boolean): Vec3`. This is the acceleration toward the star: zero beyond
    `ARENA.radius`, growing inward, and ×4 while inhaling.
  - `boundary(pos: Vec3): { push: Vec3; warn: boolean }`
- **The values** (in `tuning.ts`):
  - speeds: `CRUISE 25`, `BOOST 42`, `BRAKE 12`;
  - turning: `TURN_RATE 85` deg/s;
  - the tank: `BOOST_TANK 4`, `BOOST_DELAY 0.75`, `BOOST_REFILL_S 8`, `BOOST_UNLOCK 0.25`;
  - the roll: `ROLL_TIME 0.6`, `ROLL_COOLDOWN 3`, `DASH_SPEED 45`;
  - the U-turn: `UTURN_TIME 1.2`;
  - firing: `FIRE_INTERVAL 0.15`.

Steps:
- [ ] **Step 1: Copy `boost`, `fire` and `doubleTap` with their tests,** fixing the imports to `tuning.ts`.
  `npx vitest run` → PASS (the tests carry over).
- [ ] **Step 2: Write the failing tests** in `tests/flight.test.ts`:
  - with no input, the fighter moves `CRUISE × dt` along `forward(yaw, pitch)`;
  - `turnX 1` for 1 s changes yaw by `TURN_RATE ± 1`, and `steer 0.2` gives a fifth of that;
  - pitch clamps at ±70;
  - bank leans into the turn and returns to 0 when you stop turning;
  - boost raises speed toward 42 while the tank lasts, then falls back toward cruise when it's empty;
  - a roll moves the fighter sideways at `DASH_SPEED` for `ROLL_TIME`, makes `rolling()` true during it, and starts
    the cooldown, during which another roll is ignored;
  - `uTurn` ends `UTURN_TIME` s later with yaw changed by 180 ± 2 and pitch back near its start;
  - `pullAt`: zero outside the radius, pointing at the star's centre, stronger nearer, ×4 while inhaling;
  - **Review Focus 5:** starting anywhere inside, 60 s of full boost aimed outward (and aimed up) never leaves the
    sphere of radius `ARENA.radius + 8`, never goes above `ceilY + 4` or below `floorY − 4`, and stays inside
    `0..sceneMax` on x and z. The same holds while rolling outward;
  - `boundary().warn` is true beyond `radius − 15`.
- [ ] **Step 3: Run.** FAIL, because `flight.ts` is missing.
- [ ] **Step 4: Implement `flight.ts`.**
  - Velocity is `forward × speed + env.pull` integrated + `env.drag` + the roll dash along the fighter's right
    vector + `boundary().push`.
  - The push grows steeply past `radius − 15`. It also turns the yaw and pitch back toward the centre at
    `TURN_RATE × 1.5`, so the fighter turns home instead of sliding along the wall.
  - The U-turn is a scripted 1.2 s half loop: pitch rises to 60 and back while yaw swings 180. Steering input is
    ignored until it ends.
- [ ] **Step 5: Run.** `npx vitest run` → PASS.
- [ ] **Step 6: Commit.** `feat: free flight with pull, U-turn and the arena edge`

### Task 3: The chase camera and pose smoothing (pure)

**Files:**
- Create: `src/shared/camera.ts`, `src/shared/smooth.ts`, `tests/camera.test.ts`, `tests/smooth.test.ts`.

**Interfaces:**
- **Consumes:** `Flight` and `forward` (Task 2).
- **Produces:**
  - `type Pose = { x: number; y: number; z: number; yaw: number; pitch: number; bank: number; seq: number; t: number }`.
    `t` is the sender's clock in ms; `seq` rises and is bumped by 1000 on a relaunch.
  - `chaseCam(prev: { pos: Vec3; look: Vec3 } | null, f: Pose, speed: number, dt: number): { pos: Vec3; look: Vec3 }`.
    The camera sits 9 m behind and 2.5 m above, in the fighter's own frame, eased (position ×4/s, look ×8/s), and
    looks at a point 20 m ahead of the fighter.
  - `createSmoother(delayMs = 120): { push(p: Pose, now: number): void; at(now: number): Pose | null }`.
    It interpolates between buffered poses `delayMs` behind real time, and takes yaw the short way round.

Steps:
- [ ] **Step 1: Write the failing tests:**
  - `chaseCam` with null prev puts the camera exactly behind and above;
  - after a 90° yaw and 2 s of steps, the camera is behind the new heading within 0.5 m;
  - the camera stays inside the scene when the fighter is at the arena edge. Clamp it with `ARENA.sceneMax` and
    `ceilY + 10`.
  - The smoother:
    - halfway between two poses gives the midpoint;
    - yaw from 350 to 10 passes through 0, not 180;
    - an older `seq` is ignored;
    - **Review Focus 2:** a `seq` jump of 1000 or more, or a jump of more than 40 m, snaps straight to the new pose,
      with no in-between frame;
    - with no new pose for 500 ms, it extrapolates at most 300 ms, then holds.
- [ ] **Step 2: Run.** FAIL.
- [ ] **Step 3: Implement** both modules.
- [ ] **Step 4: Run.** PASS.
- [ ] **Step 5: Commit.** `feat: chase camera and pose smoothing`

### Task 4: The boss (pure)

**Files:**
- Create: `src/shared/boss.ts`; `tests/boss.test.ts`; boss values in `src/shared/tuning.ts`.

**Interfaces:**
- **Consumes:** `Vec3`, `ARENA`, and `rolling` semantics (Task 2). The run passes in rolling as a boolean.
- **Produces:**
  - `type Target = { id: number; pos: Vec3; vel: Vec3; rolling: boolean; alive: boolean }`. The id is the fighter
    index 0–3.
  - `type Attack = 'tendril' | 'inhale' | 'flare'`
  - `type Boss`:
    ```
    {
      hp, maxHp, phase: 1|2|3, open: boolean, openUntil, nextAt,
      windups: { attack, targetId, aim: Vec3, at, ms }[],
      grabs: { fighterId, tendrilHp, since }[],
      inhaleUntil, faceId, chained
    }
    ```
  - `type BossEvent`:
    ```
    | { kind: 'telegraph'; attack; targetId; aim; ms }
    | { kind: 'grab'; fighterId }
    | { kind: 'release'; fighterId; how: 'shot'|'struggled'|'timeout'|'gone' }
    | { kind: 'inhale'; ms }
    | { kind: 'flare'; origin: Vec3; dir: Vec3; speed; at; spread }
    | { kind: 'open'; ms } | { kind: 'close' }
    | { kind: 'roar'; phase } | { kind: 'hurt'; amount; core: boolean }
    | { kind: 'dead' }
    ```
  - `newBoss(crewed: number): Boss`. `maxHp` is `BOSS_HP_PER_FIGHTER × crewed`.
  - `stepBoss(b: Boss, now: number, targets: Target[], rnd: () => number): { boss: Boss; events: BossEvent[] }`
  - `hitBoss(b: Boss, part: 'core' | 'star', now: number): { boss: Boss; events: BossEvent[] }`. A core hit does full
    damage while open; any other hit does 5%.
  - `hitTendril(b: Boss, fighterId: number, by: 'gun' | 'struggle'): { boss: Boss; events: BossEvent[] }`.
    `TENDRIL_HP 12`; a gun hit does 2 and a struggle does 1, so help is faster.
  - `addCrew(b: Boss, crewed: number): Boss`. It rescales maxHp, keeping the hp fraction.
- **The values:**
  - `BOSS_HP_PER_FIGHTER 200`, and `HIT_DMG 1` per core hit;
  - wind-ups by phase: `WINDUP_MS` [1400, 1100, 800];
  - `OPEN_MS 3000`;
  - the gap between attacks by phase: `EVERY_MS` [4500, 3600, 2800];
  - `CATCH_R 7`;
  - `HELD_MAX_MS 7000`;
  - `INHALE_MS 3500`;
  - phase boundaries at 66% and 33% hp.
  
  Tune these so the Task 5 solo simulation lands near 4 minutes.

Steps:
- [ ] **Step 1: Write the failing tests:**
  - **The cycle:**
    - a fresh boss telegraphs within `EVERY_MS[0]` of its first step;
    - a tendril wind-up aims at the target's position + vel × windup s;
    - it resolves after `ms` into a grab if the target is within `CATCH_R` of the aim and not rolling, and no grab if
      it rolled or turned away (moved more than `CATCH_R` from the aim);
    - every resolution (hit or miss) opens the core for `OPEN_MS`, then closes it;
    - `hitBoss('core')` while open lowers hp by `HIT_DMG`, while closed by 5% of that;
    - the core faces the attack's target (`faceId`).
  - **Phases:**
    - crossing 66% hp emits a roar, and phase becomes 2;
    - in phase 2 one attack chains into a second before opening;
    - in phase 3 a tendril attack may target two fighters at once (when there are two);
    - wind-ups shorten per `WINDUP_MS`.
  - **Grabs:**
    - 6 gun hits snap a tendril, which takes 12 struggles alone;
    - a grab times out at `HELD_MAX_MS` with `how: 'timeout'`.
  - **Inhale** sets `inhaleUntil = now + INHALE_MS`.
  - **Flares** emit 3–5 flare events with directions toward live targets ± spread.
  - **Review Focus 3:** a target that dies, leaves or isn't in `targets` mid-wind-up cancels that wind-up, and the
    core still opens. A held fighter that vanishes releases with `how: 'gone'`.
  - **Death:** hp reaching 0 emits `dead` once and clears every wind-up and grab, and every grab releases.
  - **No targets:** with no live targets the boss idles and never telegraphs.
- [ ] **Step 2: Run.** FAIL.
- [ ] **Step 3: Implement `boss.ts`.**
  - Choose an attack by weights per phase: phase 1 tendril .5, flare .3, inhale .2; later phases weight tendrils
    higher.
  - Targets rotate so every fighter gets attention.
  - Inhale and flare resolve as "missed" for the opening.
- [ ] **Step 4: Run.** PASS.
- [ ] **Step 5: Commit.** `feat: the possessed star's attack cycle, openings, temper and grabs`

### Task 5: Seats, the run and fighters (pure)

**Files:**
- Create: `src/shared/run.ts`, `tests/run.test.ts`, `tests/sim.test.ts`.

**Interfaces:**
- **Consumes:** Boss (Task 4), `Pose` (Task 3), `ARENA`, and `pullAt` (Task 2).
- **Produces:**
  - `type Seat = 'pilot' | 'copilot'`
  - `type RunPhase = 'waiting' | 'countdown' | 'launching' | 'fighting' | 'won' | 'lost'`
  - `type FighterView = { id; pilot: string; copilot: string; hull: number; state: 'hangar'|'launching'|'flying'|'down'|'out'; downAt: number; held: boolean; pose: Pose | null }`
  - `type RunView = { phase: RunPhase; phaseAt: number; countdownEnds: number; reserve: number; startedAt: number; endedAt: number; crewCount: number }`
  - `type BossView = { hp; maxHp; phase; open; faceId; inhale: boolean; windups: {attack; targetId; aim; ms; at}[]; grabs: number[] }`
  - `type RunEvent = BossEvent | { kind: 'launch'; fighters: number[] } | { kind: 'down'; fighterId } | { kind: 'relaunch'; fighterId } | { kind: 'won' } | { kind: 'lost' } | { kind: 'reset' }`
  - `createRun(deps: { now(): number; rnd(): number; send(to: string[] | 'all', ev: RunEvent): void; log(m: string): void })` returns:
    ```
    {
      board(addr, fighterId, seat): boolean; leave(addr): void;
      pose(addr, p: Pose): void; rolled(addr): void;
      hit(addr, target: 'core'|'star'|{ tendril: number }, from: Vec3): void;
      hurt(addr, amount: number, cause: 'flare'|'corona'): void;
      tick(): void;
      runView(): RunView; fighterViews(): FighterView[]; bossView(): BossView
    }
    ```
- **The values:**
  - `COUNTDOWN_S 30`, `LAUNCH_S 8`, `RELAUNCH_S 5`;
  - `HULL 100`, `HELD_DPS 6`, `CORONA_DPS 30`, `FLARE_DMG 18`;
  - `RESERVE_BASE 3` plus 1 per crewed fighter;
  - `END_S 12` (won or lost, then reset);
  - `HIT_RANGE 160`, `MAX_HITS_PER_S 8`.

Steps:
- [ ] **Step 1: Write the failing tests** in `tests/run.test.ts`. Use a fake clock and capture the sends.
  - **Seats:**
    - boarding a free pilot seat succeeds, and a taken one fails;
    - a copilot seat fails until that fighter has a pilot;
    - one address holds one seat, so boarding again moves you;
    - the first board starts the countdown (`countdownEnds = now + 30 s`);
    - all 8 seats filled launches at once;
    - leaving gives the seat up.
  - **Launch and fighting:**
    - the countdown ends in `launching`, emitting a `launch` event with the crewed fighters;
    - after `LAUNCH_S` the phase is `fighting`, those fighters are `flying`, and the boss is `newBoss(crewed)`;
    - the reserve is `3 + crewed`.
  - **Joining late:**
    - during `fighting`, a free copilot seat on a flying fighter can be boarded;
    - boarding a hangar fighter's pilot seat launches it alone (`launching`, then `flying` after `LAUNCH_S / 2`), and
      `addCrew` raises the boss's hp;
    - during `launching`, `won` or `lost`, boarding fails.
  - **Poses:** from the pilot only, ignored from the copilot or a stranger. They become the `Target` positions, with
    velocity from consecutive poses.
  - **Hull:**
    - while held, the fighter loses `HELD_DPS`;
    - `hurt` is applied only from that fighter's crew, capped at `FLARE_DMG` per call and `CORONA_DPS × dt` per tick
      for the corona;
    - at 0 the fighter goes `down` and emits `down`;
    - after `RELAUNCH_S` it emits `relaunch` with the reserve down by 1, full hull and a `seq` bump expected from the
      pilot. With the reserve at 0 it becomes `out`.
  - **Lost:** when no fighter is `flying` or `launching` and none can relaunch, the run goes `lost` and emits `lost`.
  - **Won:** boss `dead` → `won`. After `END_S`, won or lost resets to `waiting`, clears seats, and emits `reset`.
  - **Hits:** `hit` counts only from a crew member of a flying fighter, within `HIT_RANGE` of the star, and at most
    `MAX_HITS_PER_S`. A tendril hit calls `hitTendril(gun)`, and `rolled()` from a held pilot calls
    `hitTendril(struggle)`.
  - **Review Focus 1:**
    - a pilot leaving with a copilot aboard promotes the copilot to pilot;
    - the last crew member leaving during `fighting` goes back to `waiting` with a fresh boss and an empty grab list.
  - **Review Focus 4:**
    - `won` and `lost` release every grab (no `held` fighters remain);
    - boarding during `launching` fails but the countdown isn't restarted.
- [ ] **Step 2: Write the failing simulation** in `tests/sim.test.ts`:
  - one bot pilot that circles the star at 60–90 m and fires at the core whenever it's open;
  - it dodges 70% of tendril wind-ups by rolling, struggles when held, and takes the flare damage of 30% of flares;
  - with a seeded rnd over 5 seeds, every run ends `won` between 180 and 300 s after launch;
  - a bot that never dodges still wins in under 420 s, or loses only after using its whole reserve.
  
  Tune the Task 4 values until this passes, and ledger the tuning.
- [ ] **Step 3: Run.** FAIL.
- [ ] **Step 4: Implement `run.ts`.**
- [ ] **Step 5: Run** the whole suite. PASS.
- [ ] **Step 6: Commit.** `feat: seats, launch, reserve, downed/relaunch, won/lost`

### Task 6: Server, sync and net

**Files:**
- Create:
  - `src/components.ts`: `RunState`, `FighterState` (one per fighter id) and `BossState`, validated as server-only
    like The Wait's;
  - `src/messages.ts`;
  - `src/publish.ts`;
  - `src/server/index.ts`;
  - `src/client/net.ts`;
  - `src/client/me.ts`;
  - `tests/messages.test.ts`.

**Interfaces:**
- **Consumes:** `createRun` (Task 5).
- **Produces:**
  - Client → server messages:
    - `board {fighter, seat}`, `leave {}`;
    - `pose {x,y,z,yaw,pitch,bank,seq,t}`;
    - `rolled {}`;
    - `hit {target: 'core'|'star'|'tendril', tendril, fx, fy, fz}`;
    - `hurt {amount, cause}`.
  - Server → client: `ev {kind, json}`, where `json` is `JSON.stringify(RunEvent)`.
  - In `net.ts`:
    - `send(i: Intent)`, with Intent mirroring the client → server messages;
    - `onEvent(cb: (e: RunEvent) => void)`;
    - `LOCAL_RUN` runs `createRun` in the scene, as The Wait's `LOCAL_BASIN` does.
  - In `me.ts`:
    - `myAddress()`;
    - `runView()`, `fighterViews()`, `bossView()`, read from the synced components;
    - `mySeat(): { fighterId: number; seat: Seat } | null`.

Steps:
- [ ] **Step 1: Write a failing test** in `tests/messages.test.ts`: every `RunEvent` kind round-trips through
  `encodeEvent`/`decodeEvent` in `src/shared/wire.ts`, and an unknown kind decodes to null.
- [ ] **Step 2: Run.** FAIL.
- [ ] **Step 3: Implement** `wire.ts`, the components, messages, publisher (on change only), server and net.
  - The server ticks at 0.1 s.
  - `onLeaveScene` → `run.leave`.
  - It logs `started` once running.
- [ ] **Step 4: Run** the suite and the build. PASS. Then start the preview: `.superpowers/preview.log` shows
  `[hollow star] started`.
- [ ] **Step 5: Commit.** `feat: authoritative server, synced run/fighter/boss state, event wire`

### Task 7: The arena and the star, seen (client and models)

**Files:**
- Create:
  - `tools/blender/` (copy `waitlib.py` helpers and `build_all.sh` from The Wait);
  - `tools/blender/star.py` → `assets/models/star.glb`, `star_core.glb`, `tendril.glb`, `flare.glb`;
  - `src/client/arena.ts`, `src/client/starView.ts`;
  - `tests/assets.test.ts`.

**Interfaces:**
- **Consumes:** `ARENA`, `bossView()`, `onEvent`.
- **Produces:**
  - `buildArena()`: the space dome scaled to fit inside the scene, the garden planet (barren-tinted until won, then
    terrestrial), distant debris, and the carrier exterior (`daisy_cruiser.glb`) parked at the arena's south edge;
  - `setupStarView()`;
  - `starParts = { star: Entity; core: Entity; tendrils: Entity[] }`, whose colliders the gun raycasts hit (Task 8).

Steps:
- [ ] **Step 1: Write a failing test** in `tests/assets.test.ts`:
  - each new GLB exists, is under 1.5 MB, and `star.glb` has the clips `idle`, `roar`, `open`, `close`, `die`;
  - all assets total under 60 MB.
- [ ] **Step 2: Run.** FAIL.
- [ ] **Step 3: Build the models with `star.py`.**
  - **The star:** a radius-1 sphere scaled at runtime to `starR`. Gold under violet: an emissive vein texture drawn
    procedurally. It's a separate violet shell mesh whose clips swell and pulse, so `die` can shrink the shell away
    and reveal gold.
  - **The core:** a great eye-like rift, our own design, with `open` and `close` clips.
  - **The tendril:** a 1 m tapered tube rigged along its length, stretched at runtime.
  - **The flare:** a teardrop of plasma.
  - Render `docs/previews/star_*.png` and look at them.
- [ ] **Step 4: Implement `arena.ts` and `starView.ts`:**
  - the star at `ARENA.center`;
  - the core turns to face the `faceId` fighter and plays open/close;
  - a tendril grows toward each wind-up's `aim` over `ms`, glows, and latches to its held fighter while a grab lasts;
  - inhale shows inward-streaming particles plus a dimmer, larger corona shell;
  - flare events spawn flares that move `origin + dir × speed × (t − at)` and despawn after 6 s;
  - a roar pulses the shell and shakes the camera;
  - `dead` plays the shell's `die`, then everything turns gold, with a warm `LightSource`.
- [ ] **Step 5: Check.** Run the tests (PASS), restart the preview, screenshot the star from the carrier, and look at
  it.
- [ ] **Step 6: Commit.** `feat: the possessed star, its core, tendrils, flares and the arena`

### Task 8: The pilot's flight in the explorer

**Files:**
- Create:
  - `src/client/rig.ts`, adapted from Pod Squadron's: parked avatar, `InputModifier`, `VirtualCamera`;
  - `src/client/input.ts`, adapted from Pod Squadron's;
  - `src/client/pilot.ts`, `src/client/guns.ts`, `src/client/hud.tsx`, `src/client/hudState.ts`;
  - `src/shared/aim.ts`, `tests/aim.test.ts`.

**Interfaces:**
- **Consumes:** `stepFlight`, `pullAt`, `chaseCam`, `send`, `bossView`, `mySeat`, `starParts`.
- **Produces:**
  - `rayHit(origin: Vec3, dir: Vec3, spheres: { id: string; c: Vec3; r: number }[], range: number): string | null`
    in `aim.ts`. Guns use it against the star, the core and the tendril segments, so there's no physics dependency;
  - `startPilot(fighterId)` and `stopPilot()`;
  - `hudState`: hull, boost, roll ready, reserve, boss hp and phase, a warning, a held flag, and a card.

Steps:
- [ ] **Step 1: Write the failing tests** in `tests/aim.test.ts`:
  - a ray through a sphere's centre hits it;
  - a ray missing by `r + 0.1` doesn't;
  - the nearest of two hits wins;
  - out of range is null.
- [ ] **Step 2: Run.** FAIL. Then implement `aim.ts`. PASS.
- [ ] **Step 3: Implement the pilot.** Each frame:
  - read input, with the mouse mapped to `turnX`/`turnY` through sensitivity, A/D/W/S as well, double-tap A/D to roll,
    and double-tap F (brake) to U-turn;
  - `stepFlight` with `env` from `pullAt(pos, bossView().inhale)`, plus steer 0.2 and a drag toward the star at 8 m/s
    while held;
  - move the fighter entity (`pod_explorer.glb` with a turret child box);
  - update the chase camera;
  - send `pose` every 100 ms;
  - send `rolled` on every roll while held;
  - corona contact sends `hurt corona` each 0.25 s;
  - a flare within 3 m that isn't rolling sends `hurt flare`, once per flare;
  - firing uses `stepFire`; `rayHit` along the reticle → `hit`; a laser bolt visual; and a spark plus "bounce" on a
    closed star.
  
  The HUD is a hull bar, boost and roll gauges, reserve pips, the boss bar with phase ticks, "RETURN TO THE FIGHT"
  from `boundary().warn`, and a "HELD — MASH ROLL" prompt.
- [ ] **Step 4: Check.** Restart the preview, then fly solo with the debug board (`DEBUG` flag: auto-board pilot 0 and
  launch at once). Check by screenshots:
  - turning, the U-turn and the boundary turn-back;
  - the pull;
  - a tendril grab and struggling free;
  - core hits bringing the boss bar down.
- [ ] **Step 5: Commit.** `feat: fly a fighter against the star`

### Task 9: Wingmates and the copilot

**Files:**
- Create: `src/client/fleet.ts` (the other fighters), `src/client/copilot.ts`, `src/shared/turret.ts`,
  `tests/turret.test.ts`.

**Interfaces:**
- **Consumes:** `createSmoother`, `fighterViews()`, `rayHit`, `mySeat`.
- **Produces:**
  - `fleet.fighterEntity(id): Entity` is the smoothed render of each non-local fighter, with the pilot's name text
    above it;
  - `clampTurret(yawRel: number, pitch: number): { yawRel: number; pitch: number }`. The turret's arc is the whole
    upper half: any `yawRel`, and pitch −10…85;
  - `startCopilot(fighterId)` and `stopCopilot()`.

Steps:
- [ ] **Step 1: Write the failing tests** in `tests/turret.test.ts`: the turret clamps pitch to −10…85 and wraps yaw.
  Run → FAIL. Implement it → PASS.
- [ ] **Step 2: Implement `fleet.ts`.**
  - Each `FighterState` pose goes into a smoother.
  - Render at `at(now)`.
  - The local pilot's own fighter is skipped.
- [ ] **Step 3: Implement `copilot.ts`.**
  - Park the avatar the same way.
  - The camera is a `VirtualCamera` parented to the smoothed fighter entity, at the turret, rotated by turret aim plus
    the fighter's yaw and pitch.
  - Mouse moves the aim.
  - Firing uses `stepFire`: `rayHit` from the turret along the aim → `hit`.
  - There's a turret bolt visual, seen by the copilot.
  - The HUD shows the fighter's hull.
  - With no copilot, nothing fires (an anti-goal).
- [ ] **Step 4: Check with two clients.** Open a second explorer window or a web client against the preview. One
  boards pilot 0, the other copilot 0.
  - Fly hard turns and read the copilot's ride by eye in screenshots.
  - If it's jerky, raise the smoother delay to 180 ms and ledger it.
  - Shooting a held fighter's tendril frees it.
- [ ] **Step 5: Commit.** `feat: wingmates and the copilot turret`

### Task 10: The carrier, boarding and the launch

**Files:**
- Create:
  - `tools/blender/hangar.py` → `assets/models/hangar.glb`;
  - `src/client/hangar.ts`;
  - `src/client/launch.ts`;
  - `src/shared/formation.ts`, `tests/formation.test.ts`.

**Interfaces:**
- **Consumes:** `runView`, `fighterViews`, `send`, `startPilot` and `startCopilot`, `onEvent`.
- **Produces:**
  - `formationSlot(id: number, lead: Vec3, yaw: number): Vec3`, a V formation with 8 m spacing;
  - `launchPath(id: number, t: number): Pose`. This is the scripted 0–`LAUNCH_S` path from the hangar mouth to the
    formation slot facing the star.

Steps:
- [ ] **Step 1: Write the failing tests** in `tests/formation.test.ts`:
  - slot 0 is the lead;
  - slots 1–3 sit behind and to the sides, at least 8 m apart;
  - `launchPath(id, 0)` is in the hangar;
  - `launchPath(id, LAUNCH_S)` equals the formation slot;
  - the path is continuous (no step over 3 m per 0.1 s);
  - every point lies inside the scene.

  Run → FAIL. Implement it → PASS.
- [ ] **Step 2: Build the hangar** with `hangar.py`.
  - It's a deck about 40×14 m with a back wall, a big door opening onto space, and four bays with a fighter each.
  - Each bay has two seat pads (PILOT, COPILOT). The text is rendered in-scene.
  - Render a preview and look at it.
  - It sits inside the cruiser's footprint at the arena's south edge, and the spawn is set there.
- [ ] **Step 3: Implement `hangar.ts`.**
  - Seat pads are clickable (`pointerEventsSystem`, hover "Board as pilot" / "Board as copilot") → `board`.
  - A pad shows the taken name, and is dim when it can't be boarded.
  - There's a countdown display and the arrival card (objective, controls).
  - "E: leave seat" → `leave`.
- [ ] **Step 4: Implement `launch.ts`.** On the `launch` event, run a client-side camera sequence over `LAUNCH_S`:
  1. door opening, wide;
  2. fighters dropping out along `launchPath`;
  3. the V forming;
  4. the star filling the frame.

  Then hand over to `startPilot` or `startCopilot`.
  - On `down`: a carrier camera, and after `relaunch`, a short launch path, then flying again.
  - On `won`: the reignite camera and the victory card (time, crew).
  - On `lost`: "THE STAR IS LOST".
  - On `reset`: back to the hangar.
- [ ] **Step 5: Check.** Restart the preview. A full solo run from spawn: board, the 30 s countdown, the launch, the
  fight, and won. Take screenshots of each beat.
- [ ] **Step 6: Commit.** `feat: carrier hangar, seats, launch cutscene, down/relaunch and endings`

### Task 11: Sound

**Files:**
- Create: `tools/make-sounds.sh` (The Wait's pattern), `src/client/audio.ts`.

Steps:
- [ ] **Step 1: Synthesise the new sounds:**
  - `star_bed` (a low violet drone loop) and `star_gold` (a warm chord, for the win);
  - `telegraph`, `inhale`, `roar`, `grab`, `snap`, `flare`, `core_open`, `core_hit`, `bounce`, `warn`, `launch`.
  
  Run `bash tools/make-sounds.sh`.
- [ ] **Step 2: Implement `audio.ts`.** It maps events to sounds, and plays the engine loop while flying, the boost
  and brake sounds, and the copied laser/hit/roll sounds. The bed swaps on `won`.
- [ ] **Step 3: Check.** Restart the preview and listen through one run (the user, or check Player.log has no audio
  errors).
- [ ] **Step 4: Commit.** `feat: sound`

### Task 12: Playtest, tuning and the spike checklist

Steps:
- [ ] **Step 1: Write `docs/spike-notes.md`** recording what the explorer showed:
  - copilot smoothness;
  - frame rate with every effect on;
  - light count;
  - how far the dome and planet render;
  - entity visibility at the arena edge.
- [ ] **Step 2: Ask the user to playtest.** Tune from what they say, with every change ledgered. The suite and the
  sim test stay green.
- [ ] **Step 3: Commit.** `chore: playtest tuning`

### Task 13: Ship

Steps:
- [ ] **Step 1: Update the README.** What it is, controls, how to run it locally, the jam, credits, MIT.
- [ ] **Step 2:** Set `DEBUG = false`, and set `scene.json`'s world name and parcel count to the RGL World (ask the
  user for it). Rebuild and run the tests.
- [ ] **Step 3: Publish the repo.** Ask before creating it: a public GitHub repo, then push.
- [ ] **Step 4: Deploy.** Ask before running `npm run deploy` to the assigned World. Then visit it and play one run
  live.
- [ ] **Step 5: Tag the submitted commit,** `jam-submission`.

---

## Amendment (user, Nov 28): darkness, radar, waking, blinding light

### Task 4b: Dormant star, light shafts and blindsides (pure, in `src/shared/boss.ts`)

**Interfaces (added):**
- `Boss.dormant: boolean`, true from `newBoss`.
- `Boss.shafts: { yaw0: number; pitch: number; rate: number; t0: number }[]`. The direction at time t is
  `forward(yaw0 + rate × (t − t0) / 1000, pitch)`.
- `Boss.blindUntil: Record<number, number>`.
- New `BossEvent`s: `{ kind: 'wake' }` and `{ kind: 'blind'; fighterId; ms }`.
- `shaftDir(s, t): Vec3`.
- **Values:** `WAKE_MS 1500`, `SHAFT_HALF_DEG 6`, `SHAFT_RATE 9` deg/s, `BLIND_MS 1600`,
  `BLIND_WINDUP_MS 600`, `BLIND_COOLDOWN_MS 6000`.

**Tests, written first:**
- A dormant star never telegraphs.
- Any `hitBoss` wakes it: `wake` plus a roar, then its first attack comes `WAKE_MS` later.
- Reaching phase 2 adds one shaft, and phase 3 two.
- A fighter inside a shaft's cone gets `blind` (at most once per `BLIND_COOLDOWN_MS`). If the boss is between attacks,
  it starts a tendril on that fighter with `BLIND_WINDUP_MS`.
- No shafts in phase 1.
- BossView exposes `dormant` and the `shafts`.
- The sim bot shoots the star to wake it.

### Task 7b: Darkness, headlights, radar, glare and shafts (client)

- **The dome:** a black, unlit, inward-facing dome inside the scene bounds that hides the skybox.
- **Headlights:** a spot `LightSource` on each drawn fighter, plus small running lights.
- **The star's look:**
  - while dormant, the crust is black and unlit, the core hidden and the point light off;
  - awake, the veins glow;
  - the gold fissures widen by phase. The crust is swapped for `star_shell_p2`/`p3` GLBs with bigger fissures, and the
    gold glow grows with 1 − hp.
- **The radar** (`src/shared/radar.ts` is pure: `radarBlip(me: Pose, p: Vec3, range): { x, y, above }`; tests first):
  - top-down, relative to your heading, in a HUD circle;
  - shows the star, wingmates, tendril wind-ups and flares.
- **Glare:** a full-screen UI overlay. Its alpha is `max(0, dot(viewDir, toStar))^8 × crackLight`, where `crackLight`
  is 0 while dormant and rises to 0.85 at 0 hp. `blind` events add a white flash for `ms`.
- **Shafts:** long thin emissive cylinders drawn from the synced shafts.
