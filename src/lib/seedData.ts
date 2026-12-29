import type { Note } from '../types';

const now = new Date().toISOString();

function createSeedNote(id: string, title: string, tags: string[], content: string): Note {
  return {
    id,
    title,
    tags,
    content,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
}

export const SEED_NOTES: Note[] = [
  createSeedNote(
    'galaxian-core',
    'Knowledge Graph',
    ['core', 'systems'],
    `# Knowledge Graph

A personal universe of interconnected ideas. Notes become celestial bodies; \`[[wikilinks]]\` form the gravity that binds them into solar systems.

Key pillars:
- [[Orbital Mechanics]] — how hierarchy emerges from link density
- [[Second Brain]] — capturing thought without rigid folders
- [[Deep Work]] — protecting focus while thinking long-term
- [[Minimalism]] — stripping away visual noise
- [[Spiral Galaxy]] — the macro topology of your vault`,
  ),
  createSeedNote(
    'orbital-mechanics',
    'Orbital Mechanics',
    ['physics', 'systems'],
    `# Orbital Mechanics

Highly connected notes act as stars. Related concepts orbit them on calm, predictable tracks rather than jittering in a chaotic hairball.

Related:
- [[Kepler Laws]]
- [[Lagrange Points]]
- [[Gravity Wells]]
- [[Spiral Galaxy]]
- [[Emergence]]`,
  ),
  createSeedNote(
    'kepler-laws',
    'Kepler Laws',
    ['physics'],
    `# Kepler Laws

Orbits sweep out equal areas in equal times — closer planets move faster, distant ones drift serenely across the void.

See also [[Orbital Mechanics]] and [[Angular Momentum]].`,
  ),
  createSeedNote(
    'lagrange-points',
    'Lagrange Points',
    ['physics', 'astronomy'],
    `# Lagrange Points

Positions in space where gravitational forces balance cleanly. Useful metaphor for synthesis notes bridging two disciplines.

Links: [[Orbital Mechanics]], [[Bridge Notes]], [[Gravity Wells]].`,
  ),
  createSeedNote(
    'gravity-wells',
    'Gravity Wells',
    ['physics', 'astronomy'],
    `# Gravity Wells

Every dense idea curves attention around it. The more links a note collects, the stronger its pull inside [[Knowledge Graph]].

Connected to [[Event Horizon]] and [[Entropy]].`,
  ),
  createSeedNote(
    'angular-momentum',
    'Angular Momentum',
    ['physics'],
    `# Angular Momentum

Momentum keeps knowledge systems evolving without constant manual sorting. Links back to [[Kepler Laws]].`,
  ),
  createSeedNote(
    'spiral-galaxy',
    'Spiral Galaxy',
    ['astronomy', 'systems'],
    `# Spiral Galaxy

Macro view of a note vault: clusters distribute gracefully along logarithmic arms, keeping thousands of bodies readable.

Connected to:
- [[Dark Matter]]
- [[Starlight]]
- [[Constellations]]
- [[Event Horizon]]
- [[Knowledge Graph]]`,
  ),
  createSeedNote(
    'dark-matter',
    'Dark Matter',
    ['astronomy'],
    `# Dark Matter

The unseen context between notes — implicit memories, conversations, and intuition that hold a constellation together.

See [[Spiral Galaxy]] and [[Tacit Knowledge]].`,
  ),
  createSeedNote(
    'starlight',
    'Starlight',
    ['astronomy', 'design'],
    `# Starlight

High-contrast illumination in deep darkness. In Galaxian, luminance reflects connectivity and tag identity without rainbow clutter.

Links: [[Minimalism]], [[Spiral Galaxy]].`,
  ),
  createSeedNote(
    'constellations',
    'Constellations',
    ['astronomy', 'writing'],
    `# Constellations

Arbitrary patterns humans draw across stars to remember stories. Tags behave like constellations overlaid on [[Knowledge Graph]].

See [[Storytelling]] and [[Second Brain]].`,
  ),
  createSeedNote(
    'second-brain',
    'Second Brain',
    ['pkm', 'writing'],
    `# Second Brain

Externalizing memory lets the mind focus on synthesis instead of storage.

Core principles:
- [[Atomic Notes]]
- [[Evergreen Ideas]]
- [[Bridge Notes]]
- [[Zettelkasten]]
- [[Knowledge Graph]]`,
  ),
  createSeedNote(
    'atomic-notes',
    'Atomic Notes',
    ['pkm'],
    `# Atomic Notes

One clear idea per note makes links precise and reusable across projects. Connects to [[Second Brain]] and [[Zettelkasten]].`,
  ),
  createSeedNote(
    'evergreen-ideas',
    'Evergreen Ideas',
    ['pkm', 'writing'],
    `# Evergreen Ideas

Notes that age well: densely linked, phrased in your own words, revisited over years. Related to [[Second Brain]] and [[Writing Craft]].`,
  ),
  createSeedNote(
    'bridge-notes',
    'Bridge Notes',
    ['pkm', 'systems'],
    `# Bridge Notes

Notes that intentionally connect two otherwise isolated clusters — the [[Lagrange Points]] of a personal vault.`,
  ),
  createSeedNote(
    'zettelkasten',
    'Zettelkasten',
    ['pkm'],
    `# Zettelkasten

A slip-box network built on bottom-up links rather than rigid hierarchies. Powers [[Atomic Notes]] and [[Second Brain]].`,
  ),
  createSeedNote(
    'deep-work',
    'Deep Work',
    ['focus', 'philosophy'],
    `# Deep Work

Sustained distraction-free attention is the fuel behind meaningful creative output.

Connected to:
- [[Minimalism]]
- [[Attention Economy]]
- [[Calm Technology]]
- [[Knowledge Graph]]`,
  ),
  createSeedNote(
    'minimalism',
    'Minimalism',
    ['design', 'philosophy'],
    `# Minimalism

Remove every ornament that does not serve clarity. Pure black, crisp white, delicate hairlines.

Related: [[Calm Technology]], [[Starlight]], [[Deep Work]], [[Negative Space]].`,
  ),
  createSeedNote(
    'calm-technology',
    'Calm Technology',
    ['design'],
    `# Calm Technology

Tools should inform gently and retreat to the periphery when not needed. See [[Minimalism]] and [[Deep Work]].`,
  ),
  createSeedNote(
    'negative-space',
    'Negative Space',
    ['design'],
    `# Negative Space

Silence gives music its shape; dark void gives stars their contrast. Links to [[Minimalism]] and [[Typography]].`,
  ),
  createSeedNote(
    'writing-craft',
    'Writing Craft',
    ['writing'],
    `# Writing Craft

Clear writing reveals clear thinking. Linked to [[Evergreen Ideas]] and [[Storytelling]].`,
  ),
];
