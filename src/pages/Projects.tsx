import { Card, Grid, Heading, Image, Link, Stack, Tag, Text } from '@mozabes/ygg-ui';
import { ratioOf } from './mediaRatio';
import { Page } from './Page';

interface Project {
  name: string;
  /** One paragraph, or several for the bigger projects. */
  blurb: string | string[];
  tags: string[];
  links: { label: string; href: string }[];
  /** For an entry that groups several things (the games): one short line each, with its link. */
  items?: { name: string; text: string; href: string }[];
  note?: string;
  /** Shown under the name. An .mp4 plays muted on a loop, with the .webp of the same name as its poster. */
  media?: { src: string; alt: string }[];
  /** Lay the media out two by two instead of one under another. */
  mediaGrid?: boolean;
}

const shot = (name: string, alt: string) => ({ src: `/projects/${name}`, alt });

// Listed in this order on the page; sides alternate left, right, left…
const PROJECTS: Project[] = [
  {
    name: 'Woodworking',
    blurb: 'Off the screen, I build things out of wood: furniture, gifts and whatever the house needs next.',
    tags: [],
    links: [],
    note: 'Photos coming soon.',
  },
  {
    name: 'ygg-ui',
    media: [shot('ygg-ui-themes.mp4', 'The ygg-ui theming window switching between the Candy, Terminal, Editorial, Poster and default themes.')],
    blurb:
      'My React design system: about 100 components, a generated design-token system and swappable themes, with no dependencies beyond React. It leans on the platform (native popovers, CSS anchor positioning, <dialog>), so there are no portals or z-index wars, and every widget is fully keyboard-navigable. This site is built with it.',
    tags: ['React', 'CSS Modules', 'Design tokens', 'Storybook'],
    links: [
      { label: 'Website', href: 'https://ygg-ui.mikeobrien.io/' },
      { label: 'Storybook', href: 'https://ygg-ui.mikeobrien.io/storybook/' },
      { label: 'GitHub', href: 'https://github.com/mozabes/ygg-ui' },
    ],
  },
  {
    name: 'ygg-animation',
    media: [shot('ygg-animation.mp4', 'Editing a ygg-animation file while it plays: the flower changes its petal count and colours as the text is typed, then five example animations.')],
    blurb:
      'A compact binary format for vector animation, built on FlatBuffers, with a converter from Lottie JSON and a Canvas 2D player with React bindings. Converted files are typically 40 to 60 percent of the size of the Lottie JSON, and the player is checked frame by frame against lottie-web. A Rust runtime plays the same files on the CPU or the GPU (wgpu), golden-frame tested against the TypeScript player.',
    tags: ['TypeScript', 'Rust', 'FlatBuffers', 'wgpu', 'Canvas 2D'],
    links: [
      { label: 'Website', href: 'https://ygg-animation.mikeobrien.io/' },
      { label: 'Storybook', href: 'https://ygg-animation.mikeobrien.io/storybook/' },
      { label: 'GitHub', href: 'https://github.com/mozabes/ygg-animation' },
      { label: 'Rust runtime', href: 'https://github.com/mozabes/ygg-animation-rs' },
    ],
  },
  {
    name: 'ygg-rattle-wasm',
    blurb:
      'Rattle is Anthropic’s programming language for code that can be proved correct. On its own it only makes programs for Linux, so I wrote a compiler that lets them run in a web page or in Node, with threads, files and graphics on the GPU. I used it to build a second web player for ygg-animation.',
    tags: ['Rattle', 'WebAssembly', 'WebGPU', 'TypeScript'],
    links: [
      { label: 'GitHub', href: 'https://github.com/mozabes/ygg-rattle-wasm' },
      { label: 'Animation player', href: 'https://github.com/mozabes/ygg-animation-rattle' },
    ],
  },
  {
    name: 'ygg-charts',
    media: [shot('ygg-charts.mp4', 'Six ygg-charts restyling live across four themes, then animated WGSL mark and plot shaders.')],
    blurb:
      'A chart library drawn on the GPU: 35 chart types rendered with WebGPU, falling back to Canvas 2D, with no dependencies and wrappers for React, Vue, Solid and Svelte. Axis text, tooltips, keyboard focus and data tables stay in the DOM so they read and navigate properly. It is themed with CSS variables and, if you want, your own WGSL shaders for how a mark is filled. Its docs site is built entirely with ygg-ui.',
    tags: ['WebGPU', 'WGSL', 'Canvas 2D', 'TypeScript'],
    links: [
      { label: 'Website', href: 'https://ygg-charts.mikeobrien.io/' },
      { label: 'Storybook', href: 'https://ygg-charts.mikeobrien.io/storybook/' },
      { label: 'GitHub', href: 'https://github.com/mozabes/ygg-charts' },
    ],
  },
  {
    name: 'ygg-flow',
    media: [shot('ygg-flow.mp4', 'Five pieces made in ygg-flow: Loom, a cloth woven from a song; Veil, thin sheets of light folding in the dark; Opal, thick paint that folds over itself; Whorl, an endless fall through a carved space; and Tremor, dark sand on a plate that music shakes.')],
    blurb: [
      'An editor for making moving pictures by wiring small pieces together. Connect music, data, a camera or your mouse to anything on the screen, and every piece shows what it is doing while it does it. Everything in the video was made with it.',
      'I wanted to tie ygg-ui, ygg-animation and ygg-charts together into a single product, and this is it. It is my take on TouchDesigner, which doesn’t support Linux, where I do my work. I wanted a version that runs in the browser first and works with the rest of my software.',
    ],
    tags: ['WebGPU', 'Rattle', 'WebAssembly', 'React', 'ygg-ui'],
    links: [
      { label: 'Open', href: 'https://ygg-flow.mikeobrien.io/' },
      { label: 'GitHub', href: 'https://github.com/mozabes/ygg-flow' },
    ],
  },
  {
    name: 'ygg-me',
    media: [shot('ygg-me.webp', 'The ygg-me music library: a grid of album covers with search and shuffle.')],
    blurb: [
      'My personal life dashboard, and the project that does the most. My notes live in an Obsidian vault of plain Markdown files, and ygg-me is a fast, friendly app over the top of them: there is no database, the vault is the source of truth, and I can still hand-edit anything in Obsidian without the two ever clobbering each other.',
      'The dashboard pulls the day together: open todos, today’s health and nutrition logs, and the workout planned for that weekday, with exercises linked to a library of muscles and equipment. Todos carry descriptions and checklists; health, nutrition and workout logs are tracked over time.',
      'Beyond that it keeps my recipes, my contacts, and drag-and-drop rankings of the films and games I love. It browses my photo, movie and TV libraries straight off a home media drive, with a virtualised photo grid that stays smooth however large the library gets.',
      'It’s built to run on my own machine behind Google sign-in, with nginx and oauth2-proxy in front.',
    ],
    tags: ['React', 'TanStack Query', 'Node', 'Express', 'Markdown', 'oauth2-proxy'],
    links: [],
  },
  {
    name: 'Huddle',
    media: [shot('huddle.mp4', 'Huddle with a made-up team: answering a game RSVP, auto-filling a fair lineup, stepping through a past game quarter by quarter on the pitch, then team stats and the message board.')],
    blurb:
      'A youth soccer team app for coaches and parents, built for my kid’s under-7 team. Schedule with RSVPs and a calendar feed, a lineup planner on a pitch graphic that handles substitutions across the quarters, game-day mode, stats, a message board and notes.',
    tags: ['React', 'Hono', 'Postgres', 'Better Auth'],
    links: [],
  },
  {
    name: 'ygg-wood',
    media: [shot('ygg-wood.webp', 'A 3D model of a closet counter in ygg-wood, with its drawers and door partly open and sliders for each size.')],
    blurb:
      'Plans for the built-ins I make at home. I design a piece in 3D and adjust the sizes until it fits, and it works out what to buy, how to cut the plywood and how to put it together. The first two are a counter for my 3D printer and a closet for my kids.',
    tags: ['React', 'Three.js', 'TypeScript', 'ygg-ui'],
    links: [
      { label: 'Open', href: 'https://ygg-wood.mikeobrien.io/' },
      { label: 'GitHub', href: 'https://github.com/mozabes/ygg-wood' },
    ],
  },
  {
    name: 'ygg-drop',
    media: [shot('ygg-drop.mp4', 'Eight ygg-drop presets, two seconds each: demo plasma, lava, mandala, kaleido, tube, spectrum rain, polar bars and ink.')],
    blurb:
      'A MilkDrop-style music visualizer on WebGPU with a live code editor beside it. Every preset is a few lines of JS that turn audio into motion, plus WGSL shaders for the feedback warp and the final composite, and edits show up as you type. Drop in a song, use the microphone, or capture a browser tab.',
    tags: ['WebGPU', 'WGSL', 'React', 'CodeMirror'],
    links: [
      { label: 'Open', href: 'https://ygg-drop.mikeobrien.io/' },
      { label: 'Docs', href: 'https://ygg-drop.mikeobrien.io/docs/' },
      { label: 'GitHub', href: 'https://github.com/mozabes/ygg-drop' },
    ],
  },
  {
    name: 'ygg-bulb',
    media: [shot('ygg-bulb.webp', 'A close view of a Mandelbulb rendered by ygg-bulb, with soft shadows and ambient occlusion.')],
    blurb:
      'A real-time fractal explorer and video renderer, after Mandelbulber. Hold still and the image refines progressively with anti-aliasing, depth of field, soft shadows and ray-traced ambient occlusion; move and it drops to a fast preview. Mandelbulb and Mandelbox formulas, each with a Julia mode.',
    tags: ['WebGPU', 'WGSL', 'TypeScript', 'ygg-engine'],
    links: [
      { label: 'Open', href: 'https://ygg-bulb.mikeobrien.io/' },
      { label: 'Docs', href: 'https://ygg-bulb.mikeobrien.io/docs/' },
      { label: 'GitHub', href: 'https://github.com/mozabes/mandelbulb' },
    ],
  },
  {
    name: 'ygg-engine',
    blurb:
      'The shared runtime under my WebGPU projects: device setup, rAF and fixed-step loops, keyboard, mouse and gamepad input, HDR bloom, dynamic resolution, persisted settings and a small synth audio engine. Each subsystem is its own import and tree-shakes out when unused.',
    tags: ['WebGPU', 'TypeScript', 'Vitest'],
    links: [
      { label: 'GitHub', href: 'https://github.com/mozabes/ygg-engine' },
    ],
  },
  {
    name: 'Games',
    blurb:
      'Two party games for a room full of phones, and three WebGPU games built on my own engine, where everything on screen is a signed-distance field or raymarched.',
    items: [
      { name: 'Yggster', text: 'Music timeline party game. Place each song by its year; Claude builds printable card decks with QR codes.', href: 'https://ygg-ster.mikeobrien.io' },
      { name: 'YggBowl', text: 'Salad Bowl on one phone passed around the room: Taboo, charades and one-word rounds.', href: 'https://ygg-bowl.mikeobrien.io' },
      { name: 'Lattice', text: 'Neon twin-stick arena shooter on a spring-mass grid. Waveform mode turns any song into the level.', href: 'https://mozabes.github.io/lattice/' },
      { name: 'Galewing', text: 'Storybook vertical shmup: one full stage from sea to clouds, toon-raymarched, synthesised music.', href: 'https://mozabes.github.io/galewing/' },
      { name: 'Webhawk', text: 'Arcade air combat over a raymarched island range, jet and VTOL modes. A rough draft.', href: 'https://mozabes.github.io/webhawk/' },
    ],
    tags: ['WebGPU', 'WGSL', 'Socket.IO', 'Claude API', 'ygg-engine'],
    links: [{ label: 'GitHub', href: 'https://github.com/mozabes' }],
  },
  {
    name: 'ygg-sports',
    mediaGrid: true,
    media: [
      shot('ygg-sports-nba.webp', 'ygg-nba’s Tonight page: thirteen games with tip times and the broadcasters listed for each.'),
      shot('ygg-sports-nfl.webp', 'ygg-nfl’s Playoffs page: the AFC and NFC seeds if the season ended today.'),
      shot('ygg-sports-mlb.webp', 'ygg-mlb’s Postseason page: the World Series, game by game.'),
      shot('ygg-sports-nhl.webp', 'ygg-nhl’s standings in navy and white: the Atlantic division.'),
      shot('ygg-sports-ncaaf.webp', 'ygg-ncaaf’s Playoff page: the college football bracket, from the first round to the championship.'),
      shot('ygg-sports-mls.webp', 'ygg-mls’s standings in pitch green and lime: the Eastern Conference.'),
    ],
    blurb:
      'The shared foundation under my six sports sites. Each one shows its league’s games, where to watch them, standings, scores and highlights. ygg-sports holds everything they have in common, so each site only adds what makes its league different.',
    items: [
      { name: 'ygg-nba', text: 'Basketball: tonight’s games, standings, box scores and highlights.', href: 'https://ygg-nba.mikeobrien.io' },
      { name: 'ygg-nfl', text: 'Football, week by week, with the playoff picture.', href: 'https://ygg-nfl.mikeobrien.io' },
      { name: 'ygg-mlb', text: 'Baseball, day by day, through the World Series.', href: 'https://ygg-mlb.mikeobrien.io' },
      { name: 'ygg-nhl', text: 'Hockey: tonight’s games, standings, box scores and highlights.', href: 'https://ygg-nhl.mikeobrien.io' },
      { name: 'ygg-ncaaf', text: 'College football, week by week, with the rankings, bowls and playoff.', href: 'https://ygg-ncaaf.mikeobrien.io' },
      { name: 'ygg-mls', text: 'Soccer: matches, standings and the playoffs, through MLS Cup.', href: 'https://ygg-mls.mikeobrien.io' },
    ],
    tags: ['React', 'Hono', 'SQLite', 'YouTube Data API', 'ygg-ui'],
    links: [{ label: 'GitHub', href: 'https://github.com/mozabes/ygg-sports' }],
  },
];

/** A project's screenshots and clips. Not lazy: inside the page's own scroller that waits until they're nearly in view. An .mp4 plays muted on a loop, with the .webp of the same name as its poster. */
function Media({ items = [] }: { items?: { src: string; alt: string }[] }) {
  return items.map((m) => (
    <Card key={m.src} padded={false} className="media">
      {m.src.endsWith('.mp4') ? (
        <video src={m.src} poster={m.src.replace(/\.mp4$/, '.webp')} aria-label={m.alt} autoPlay muted loop playsInline style={{ aspectRatio: ratioOf(m.src) }} />
      ) : (
        <Image src={m.src} alt={m.alt} width="100%" ratio={ratioOf(m.src)} loading="eager" />
      )}
    </Card>
  ));
}

export function Projects() {
  return (
    <Page title="Projects">
      <Stack gap="4xLarge" className="project-list">
        {PROJECTS.map((p, i) => (
          <Stack as="section" gap="large" key={p.name} className="project" data-side={i % 2 ? 'right' : 'left'}>
            <Heading level={2} size="2xLarge">
              {p.name}
            </Heading>
            {p.mediaGrid ? (
              <Grid minColumnWidth="18rem" gap="small">
                <Media items={p.media} />
              </Grid>
            ) : (
              <Media items={p.media} />
            )}
            {(Array.isArray(p.blurb) ? p.blurb : [p.blurb]).map((para) => (
              <Text key={para} size="large">
                {para}
              </Text>
            ))}
            {p.items && (
              <Stack as="ul" gap="medium" className="plain-list">
                {p.items.map((it) => (
                  <Stack as="li" key={it.name} gap="3xSmall">
                    <Link href={it.href} target="_blank">
                      <strong>{it.name}</strong>
                    </Link>
                    <Text tone="muted">{it.text}</Text>
                  </Stack>
                ))}
              </Stack>
            )}
            {p.tags.length > 0 && (
              <Stack direction="row" wrap gap="small" className="project-tags">
                {p.tags.map((t) => (
                  <Tag key={t} variant="neutral" pill>
                    {t}
                  </Tag>
                ))}
              </Stack>
            )}
            {p.links.length > 0 && (
              <Stack direction="row" wrap gap="large" className="project-links">
                {p.links.map((l) => (
                  <Link key={l.label} href={l.href} target="_blank">
                    {l.label}
                  </Link>
                ))}
              </Stack>
            )}
            {p.note && <Text tone="muted">{p.note}</Text>}
          </Stack>
        ))}
      </Stack>
    </Page>
  );
}
