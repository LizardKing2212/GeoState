# Digital Tabletop Gaming Suite 🎮

A local multiplayer game hub for phones, computers, and TVs. Players can join a room with an invite link or QR code over the same Wi-Fi.

---

## 🌟 Game 1: GeoState (Geometric Wars) ⚡
> *Recreating and elevating the State.io territorial strategy experience for living room multiplayer!*

### Core Gameplay Mechanics:
1. **Geometric Land Points (Sectors & Citadels)**:
   * A large constellation map with **30+ sectors** (outposts, bastions, and command citadels).
   * Starting Citadels begin with garrisons of 35–45 troops; neutral outposts hold garrisons waiting to be claimed.
   * Visual geometric design: Rotating reticles, glowing neon polygonal bases, and high-visibility digital garrison counters.

2. **Full-Force Attack Streaming**:
   * When you launch an attack, it **sends everyone from your current land point to the target**.
   * Troops stream out in rapid sequence as glowing geometric chevrons marching along tactical vector corridors.

3. **1-for-1 Opposing Stream Cancellation (The Signature State.io Mechanic)**:
   * When two opposing troop streams cross paths or meet head-on, **they cancel each other out, 1 for 1**!
   * Opposing units annihilate in brilliant geometric particle spark bursts and audio zaps.
   * If Red sends 25 troops and Blue sends 15 troops along the same corridor, 15 pairs cancel out and the remaining 10 Red troops continue marching!

4. **Tech Upgrades System**:
   * Holding sectors generates **Command Energy (⚡)** every second.
   * Spend energy directly from your phone to level up:
     * ⚡ **Spawn Rate (Production)**: Upgrades troop replication rate (+35%, +80%, +135%, +210%).
     * 🚀 **March Velocity**: Increases troop travel speed across the map (170 px/s &rarr; 355 px/s).
     * 🛡️ **Fortification**: Expands garrison caps (65 &rarr; 180) and defensive shields.
     * 🔥 **Tactical Overdrive**: Active 6-second blitz boost that **triples troop production** across your entire empire!

5. **Big Screen Host Experience & Tactical RTS AI**:
   * Fullscreen 60fps canvas with animated vector grids, dynamic dominance bar (% of galaxy held), live conquest ticker, and procedural synth sound effects via Web Audio API.
   * **High-Performance Smart AI Bots**:
     * **Relentless Expansion**: Automatically sweeps neutral outposts, prioritizes core bastions, and never stays idle.
     * **Multi-Sector Coordinated Assaults**: Coordinates simultaneous pincer strikes from 2 to 3 neighboring sectors against fortified citadels.
     * **Deep Tech Economy**: Upgrades Production (T1-T5), March Velocity (T1-T4), and Fortification (T1-T4), and triggers **Tactical Overdrive Blitzes** during major offensives.
     * **Active Post-Elimination Gameplay**: When human players are eliminated, bots do not freeze—they aggressively battle each other and expand across the galaxy while eliminated players sabotage them from orbital space!

6. **Ultra-Simple Mobile Controller**:
   * **Full-Map Adaptive View**: Auto-fits 100% of the battlefield with zero clipping, touch pan/zoom controls, and a **`[🔄 ROTATE]`** toggle for portrait 90° orientation.
   * **Dynamic Voronoi Territories**: Capturing a sector instantly floods its surrounding polygonal region with your faction's neon glow.
   * **Drag-and-Drop Troop Dispatch**: Touch down on your sector, drag a neon laser vector to your target, and release. Moving troops appear live on both TV and phone!
   * **⚔️ ALL Multi-Beam Convergence**: Hit `[⚔️ ALL]` and drag toward a target to watch dynamic laser guide beams converge simultaneously from every territory you own!
   * **Haptic Rumble**: Tactile vibration pulses on node selection, troop dispatch, clashing streams, and conquests.

7. **👻 Rogue Phantom Saboteur Mode (Eliminated Players Stay in the Fight!)**:
   * When eliminated, players become **Rogue Phantom Saboteurs** with access to living-room anti-snowball retaliation weapons:
     * ⚡ **EMP Lockdown (40 Spite)**: Paralyzes an enemy sector for 6.5s, cutting off troop production and disabling stream departures.
     * 🌀 **Quantum Vortex (65 Spite)**: Deploys a swirling black hole anywhere on the map that swallows any opposing troops passing through it into the void.
     * 🛰️ **Orbital Kinetic Strike (110 Spite)**: Calls down a devastating space cannon beam after a 1.3s targeting siren, blasting 25 garrison troops from the target sector and vaporizing all marching units in a 130px radius.
     * ⚡ **Overclock (Tap Mashing)**: Eliminated players generate Spite passively (+3.5/s) and can rapidly mash the **`[⚡ OVERCLOCK]`** button on their phone to accelerate their Spite pool.

---

## Game 2 · Emberwild

Emberwild is a 2D free-for-all in the Forest Shrine. Pick a Warrior, Wizard, Druid, or Ranger. You can choose a Human, Elf, or Fae and customize your fighter name, outfit color, and skin tone before the round starts. Rooms support up to ten fighters, including optional bots. A round lasts up to 90 seconds and ends early when someone reaches five knockouts.

- **Join** with a room code or scan the host's QR code.
- **Host** to play and manage a room from one device. **Open spectator view** gives you the same match on a separate screen.
- **Host Big Screen** to create and manage a room from a TV or projector without taking a fighter slot.
- **Phone** · Drag the left stick to move. Tap or hold the large attack button, use your class ability above it, and dodge with the smaller button.
- **Keyboard** · WASD or the arrow keys to move, J to attack, K for your class ability, and Space to dodge.

Tap **Attack** once near the **Emberball** to bat it. Hold a direction as you tap to aim a bank shot, or stand still to aim toward the nearest rival. The ember bounces off walls and braziers and gets faster and hotter when another fighter returns it. At four volleys, the next hit bursts and damages nearby rivals. Dodge to let it pass, or time a tap to send it back. Holding Attack keeps your class attack firing.

Class attacks aim toward nearby rivals. The four braziers block movement and projectiles. Fighters respawn after a short delay.

## Quick start

On macOS, double-click **Start Digital Tabletop.command** to open the hub at [localhost:3131](http://localhost:3131/). Leave its Terminal window open during play.

From a terminal in this folder, use `npm start` for [localhost:3000](http://localhost:3000/), or `PORT=3131 npm start` for the launcher's port. Run `npm ci` first if dependencies have not been installed.

Open **Emberwild** at `/arena/` or choose a mode from the hub. The host and phones must be on the same Wi-Fi. If a camera cannot scan the code, copy the invite link from the lobby.

GeoState is available at `/geo/host` and `/geo/play`.
