# Retake the Kingdom — Game Concept Overview

> **Genre:** Real-Time Strategy (RTS) · Base-Building · Subterranean Exploration  
> **Setting:** Underground Dwarven Expedition & Reclamation

**Retake the Kingdom** is a real-time strategy and base-building game about a desperate dwarven campaign to reclaim a fallen subterranean empire. Centuries after the underground highways and great dwarven cities fell to monsters from below, only a single stronghold remains standing: **Vardun**.

Starting from a modest forward camp built just outside Vardun's sealed gates, you must push back into the labyrinthine **Underways**, fortify tunnels with barricades, harvest resources to sustain your expedition and supply the city, and fight back the **Terrors of the Deep** to reclaim lost caverns and ruined holds.

---

## World & Naming

| Concept | Proposed Name | Description |
| :--- | :--- | :--- |
| Last Dwarven City | Vardun (the Last Hearth) | The final surviving dwarven stronghold, sealed off from the tunnels outside. Serves as your off-map/edge-of-map lifeline and sole source of new characters. |
| Underground Road Network | The Underways | A vast, complex, maze-like system of ancient carved stone highways, intersections, and side passages connecting caverns across the depths. |
| Lost Dwarven Sites | Fallen Holds & Waycamps | Ruined cities, outposts, and settlements scattered through the caverns—waiting to be cleared, salvaged, or reclaimed. |
| Enemy Forces | Terrors of the Deep | The hostile creatures inhabiting the dark, ranging from goblins and orcs to demons and fantastical subterranean beasts. |

---

## Core Gameplay Loop

Unlike traditional RTS games where players build barracks and train units on demand, your expedition relies on **Vardun** for manpower. Your job in the tunnels is to survive, fortify, explore, and ship mined wealth back through the gates so the city can equip and send more dwarves to the front.

```mermaid
flowchart TD
    A["Explore The Underways (Maze & Caverns)"] --> B["Clear Terrors of the Deep"]
    B --> C["Expand Safe Zone with Barricades"]
    C --> D["Build Camp Infrastructure (Food, Gear, Materials)"]
    C --> E["Mine Ores, Gems & Artifacts"]
    E --> F["Ship Tribute Back to Vardun"]
    F --> G["Vardun Dispatches New Units Faster"]
    G --> A
```

---

## Key Mechanics

### 1. Forward Base-Building & Camp Sustenance

Your campaign begins at a basic **Base Camp** right outside the gates of **Vardun**. Within your secured territory, you construct and maintain camp infrastructure to keep your expedition alive and operational:

- **Food:** Fungal farms, subterranean cisterns, and mess halls to feed stationed and campaigning dwarves.
- **Equipment:** Forges, armories, and repair workshops to craft and maintain weapons, armor, and expedition gear.
- **Building Materials:** Stone quarries, timber/iron strut mills, and masonry yards to construct buildings and defensive barricades.

### 2. City-Supplied Reinforcements (No Direct Unit Training)

Units and characters **cannot be directly created or trained** at your camp. Instead, **Vardun** dispatches reinforcements out through the city gates at regular intervals:

- **Tribute-Driven Cadence:** The frequency of incoming reinforcements depends on the resources you extract from the depths and send back to Vardun.
- **City Tribute Resources:**
  - **Ores:** Essential metals (e.g., iron, deep-bronze, rare vein metals) that fuel Vardun's foundries.
  - **Gems:** Precious cavern crystals and jewels that fund larger expeditions.
  - **Artifacts:** Ancient dwarven relics recovered from lost holds and vaults, boosting morale and encouraging stronger or more specialized support from the city.
- **Strategic Tension:** Keeping your expedition well-supplied locally while consistently shipping mined tribute back to Vardun is the heart of the economic loop.

### 3. Barricades & Territory Expansion

The tunnels of **The Underways** are narrow, branching, and dangerous from multiple angles. You expand your base organically into the maze by constructing **barricades**:

- Place fortified walls, gatehouses, and choke-point bulwarks across tunnel mouths and intersections.
- Sealing off side passages transforms hostile tunnels and newly cleared caverns into **safe, buildable territory** connected back to your main camp.
- Poorly placed or overextended barricades stretch your defenders thin, while smart chokepoints let a small garrison hold back much larger assaults.

### 4. Subterranean Maze Exploration

**The Underways** are structured as a dense, interconnected **maze** of ancient roads linking together varied caverns. Pushing into the fog of war reveals points of interest that shape your expansion path:

- **Lost Settlements, Camps & Ruined Cities:** Fallen dwarven sites that can be cleared for artifacts, salvage, or reclaimed as major forward bases.
- **Mines:** Rich deposits of ores and gems needed to increase Vardun's reinforcement cadence.
- **Enemy Hubs & Lairs:** Entrenched strongholds of the Terrors of the Deep that send out patrols and raids until cleared or walled off.
- **Empty Caverns:** Open underground spaces valuable for expanding food production, workshops, or staging areas.
- **Other Points of Interest:** Sealed ancient vaults, collapsed shortcuts waiting to be cleared, subterranean springs, shrines, and hidden hazards.

### 5. Enemies — Terrors of the Deep

The darkness beyond your barricades is home to the **Terrors of the Deep**, spanning a wide progression of threats as you push deeper into the Underways:

- **Skirmishers & Raiders:** Goblins, scavengers, and tunnel-stalkers that probe early defenses.
- **Warriors & Heavy Forces:** Orcs, armored raiders, and brute beasts guarding key intersections and ruins.
- **Abyssal & Fantastical Threats:** Demons and monstrous subterranean creatures lurking in deeper caverns and ancient hubs.

**Enemy Behavior:**

- **Periodic Assaults:** Enemies launch attacks at intervals against your barricades and base perimeter, escalating as you claim more territory or delve deeper.
- **Entrenched Defense:** Hostile warbands actively defend choke points along the Underways, resource-rich mines, fallen settlements, and their own cavern hubs.

### 6. Real-Time Command & Unit Roles

Because every dwarf sent from Vardun is valuable and cannot be replaced instantly on demand, tactical control matters:

- **Base & Barricade Defense:** Hold choke points, repair damaged fortifications, and repel interval raids.
- **Clearing & Reclamation:** Form expedition squads to push down uncharted roads, defeat entrenched defenders, destroy enemy hubs, and secure new caverns.
- **Expansion Support:** Guard forward builders setting up new barricades and protect mining sites feeding tribute back to Vardun.

---

## Core Pillars & Design Goals

1. **Claustrophobic Frontline Strategy:** Chokepoints, maze navigation, and barricades make terrain geometry central to every tactical decision.
2. **Meaningful Reinforcements:** Receiving units from Vardun based on mined tribute makes every character feel precious and ties exploration directly to army growth.
3. **Incremental Reclamation:** Each new barricade pushed forward visually and mechanically transforms a dark, hostile labyrinth into lit, reclaimed dwarven territory.
4. **Escalating Risk vs. Reward:** Deeper caverns offer richer gems, rarer ores, and lost holds—but awaken deadlier Terrors of the Deep and lengthen your supply lines.

---

## Documentation

- [Architecture](Architecture) — Platform selection, high-level system architecture, and 2D top-down / isometric-ready view strategy.
- [Developer Guide](Developer-Guide) — Prerequisites, local setup, project structure, architecture guardrails, testing, CI, contributing, and troubleshooting.
- [Windows Development](Windows-Development) — Windows 10/11 setup instructions (native PowerShell and WSL2 Ubuntu), verification commands, and troubleshooting.
