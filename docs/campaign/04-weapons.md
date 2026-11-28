# 04 · Weapon progression

Status: proposal for review (Phase 0).

**Reading of the brief.** The sword stays as the starting weapon and each of the six chapters unlocks one new weapon, so the finished game has seven: the sword plus six.

## The line-up

| #   | Weapon                          | Unlocked  | Style                            | Best against                  | Poor against                   |
| --- | ------------------------------- | --------- | -------------------------------- | ----------------------------- | ------------------------------ |
| 0   | **Shift Edge** (sword)          | Start     | Balanced blade, five slash kinds | Anything, adequately          | Nothing, but excels at nothing |
| 1   | **Twin Fangs** (dual blades)    | Chapter 1 | Fast, close, mobile              | Groups of light enemies       | Armour, shields, stone         |
| 2   | **Arc Caster** (energy sidearm) | Chapter 2 | Ranged, recharged by speed       | Flyers, far targets, switches | Heavies, close quarters        |
| 3   | **Breaker** (two-handed maul)   | Chapter 3 | Slow, heavy, launches            | Armour, shields, structures   | Fast enemies, flyers           |
| 4   | **Tether Lash** (chain blade)   | Chapter 4 | Long reach, pull and swing       | Crowds, shields, traversal    | Single tough targets           |
| 5   | **Rift Gauntlets**              | Chapter 5 | Parry and blink-strike           | Elites, projectiles           | Crowds, structures             |
| 6   | **The First Line**              | Chapter 6 | Your path is the blade           | Everything, at speed          | Anything, standing still       |

Each weapon has its own model, first-person and third-person animation set, attack pattern, sounds, effects, special ability, strengths and weaknesses. None is a reskin of the sword.

## Each weapon

### 0 · Shift Edge

- **Unchanged.** The existing sword, its five slash kinds, its forms (Inferno, Void, Lightning, Frost, Celestial) and its power-ups all stay.
- **Role.** The weapon every encounter can be finished with. Later weapons are better answers, never the only answer.

### 1 · Twin Fangs

- **Primary.** Alternating cuts, one per hand, about twice the sword's rate at 60% of its reach. Hold for a flurry.
- **Special: Crossfall.** A dash through a target with an X-cut. A kill refunds it, so a good line chains through a whole group.
- **Movement.** Attacks never slow you; air cuts keep height.
- **Weakness.** Glances off shields and armour; cannot break stone or metal structures.
- **Feel.** Quick paired swishes, two trails, the lightest camera kick in the game.

### 2 · Arc Caster

- **Primary.** Fast energy bolts from an eight-charge cell.
- **Recharge.** The cell refills from movement: quickly at a sprint, barely at all standing still. A ranged weapon that still makes you run.
- **Special: Arc.** Hold to charge a shot that chains to three nearby targets or pierces a line.
- **Uses.** Flyers, Lancers at range, switches and blast barrels from a distance.
- **Weakness.** Low damage up close; no stagger on heavies; objects shot rather than cut score less.
- **Feel.** A sharp crack, a thin bright line, a dry click when empty.

### 3 · Breaker

- **Primary.** Wide, slow swings that stagger and knock back.
- **Special: Slam.** From the air, drop into a shockwave; the higher the fall, the bigger the ring. On the ground, an uppercut that launches you (an extra jump, with commitment).
- **Uses.** Cracks armour and shields in one hit; breaks stone and metal structures; clears a ring of light enemies.
- **Weakness.** Long wind-up; a miss leaves you open; dash recovers more slowly while it is drawn.
- **Feel.** The heaviest hit-stop and shake, a low boom, dust rings.

### 4 · Tether Lash

- **Primary.** Sweeping lashes with about six metres of reach.
- **Special: Tether.** Latch onto a tether bloom, ledge ring or enemy. Hold to swing or zip to it; on a light enemy, pull it to you; on a Bulwark, tear the shield away.
- **Movement.** Opens swing routes through earlier levels on replay.
- **Weakness.** Weak inside arm's length; low damage to one tough target; armour deflects it.
- **Feel.** A whip-crack, a rattling chain, a trail that draws the whole arc.

### 5 · Rift Gauntlets

- **Primary.** Short palm strikes. Striking at the moment of an enemy's tell reverses the attack: a parry, and for projectiles a reflection.
- **Special: Rift.** Mark up to three targets by looking at them, then blink through each in turn. You end where the last one stood.
- **Uses.** Elites, Archivists, anything that telegraphs.
- **Weakness.** The shortest reach; costs energy; rewards timing and punishes guessing.
- **Feel.** A held breath then a snap; afterimages; a brief colour drain on a parry.

### 6 · The First Line

- **Primary.** The last second and a half of your own path is a live cutting ribbon. Whatever it crosses is cut. A swing throws the ribbon forward as a wave.
- **Scaling.** Length and damage grow with speed. Below about 12 m/s it does almost nothing.
- **Special: Weave.** Briefly borrow the special of any other weapon you own.
- **Role.** The reward for the whole game: a weapon that is simply your movement.
- **Feel.** A woven ribbon of all six chapter colours; the motif's full chord on a kill.

## Switching

- Number keys 1–7, or hold a key for a radial selector (time slows gently while it is open; no flashing).
- A swap takes a quarter of a second and cannot interrupt a swing.
- The game remembers the last weapon per level. Any level can be finished with any weapon.
- Each weapon has its own first-person carry pose and its own third-person set on the runner, so the ghost and menu figure match what you hold.

## How the existing systems carry over

- **Sword forms** stay on the sword.
- **Sword power-ups** (Blade Burst, Forward Wave, Energy Blade) become weapon power-ups: their effect applies to whichever weapon is held, with that power-up's colour and aura. Only the sword physically transforms at first; form geometry for other weapons is a later, optional pass.
- **Slashable world.** Every weapon can break things. What each can break follows its strengths (Fangs: wood, glass; Breaker: everything; Caster: at range, for less score).
- **Ratings and the comic call-outs** read all weapons, with new words per weapon.

## Unlock sequence (per chapter)

1. The chapter's final level is completed.
2. If all ten of the chapter's shards are held, the **assembly** plays: the shards rise from the Keystone socket, orbit, lock together and become the weapon, shown as comic panels over an in-engine turntable shot, with the weapon's name, a one-line description and its sound motif. The weapon is then placed in the player's hands for a short, safe trial room.
3. If shards are missing, the socket shows which levels they are in, and the assembly waits. The next chapter still opens.

## Mastery (optional track, no power)

Using a weapon earns mastery for it. Mastery unlocks titles, a draw flourish and a victory pose per weapon. It never increases damage.
