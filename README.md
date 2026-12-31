# Herd.io

Play: https://zach-shirley.github.io/herd-io/

<img src="docs/screenshot.png" width="300" alt="Herd.io on a phone">

You are a sheepdog on a big pasture. Push flocks into your pen to score them, and raid rival pens by running through the gate, going to the back wall and barking so their sheep spill out. Bots only: no server, no accounts.

- **The twist: panic is catching.** A frightened sheep spooks its neighbours and passes on the direction it is running, so one bark can start a stampede that is hard to steer. Calm sheep herd tightly; stampeding ones overshoot. Hills tilt the ground, so loose sheep slowly drift downhill.
- **Tricks:** the first time your pen holds 4, 18, 32, 48 and 70 points of sheep (a ram counts three), pick one of three without stopping: a helper pup that leads sheep home, three at a time, faster paws, a bigger bark, clover that draws nearby sheep in, or a stronger gate. On Normal and Hard the rivals learn tricks too, one step later (never pups).
- **20, 30 or 40 bot dogs** on Easy, Normal and Hard, with 250 to 490 sheep. Bots differ in speed, aim, how often they bark and how willing they are to raid. A first visit starts on Easy.
- **Rival pens hold 60 sheep**, then their gate shuts until somebody lets some out, so one lucky stampede cannot settle the round. Yours has no limit.
- **Three maps:** the open Meadow, Hedgerows (hedges to steer round) and the Stone ring (walls with narrow gaps).
- **Rams** are stubborn and worth three. **Night** brings wolves that eat loose sheep until you chase them off.
- **Timed rounds** (3:00) or **Endless**.
- Live leaderboard, minimap, 12 trophies that unlock dog coats and collars.
- Works offline, saves your profile, plays on phones and computers.

Controls: drag anywhere to steer and tap Bark on a phone. On a computer WASD or arrows (or hold the mouse), Space to bark, P to pause, M to mute.

## Development

```
npm install
npm run dev
npm run build
node scripts/smoke.mjs <folder-with-playwright>   # against `npm run preview`
npx vite-node scripts/sim.ts 2 normal              # headless bot-only rounds
```

All rights reserved; source is public to read.
