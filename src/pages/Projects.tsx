import { Tag, Text } from "@mozabes/ygg-ui";
import { Page } from "./Page";

interface Project {
  name: string;
  /** One paragraph, or several for the bigger projects. */
  blurb: string | string[];
  tags: string[];
  links: { label: string; href: string }[];
  /** For an entry that groups several things (the games): one short line each, with its link. */
  items?: { name: string; text: string; href?: string }[];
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
    name: "Woodworking",
    blurb:
      "Off the screen, I build things out of wood: furniture, gifts and whatever the house needs next.",
    tags: [],
    links: [],
    note: "Photos coming soon.",
  },
  {
    name: "ygg-ui",
    media: [
      shot(
        "ygg-ui-themes.mp4",
        "The ygg-ui theming window switching between the Candy, Terminal, Editorial, Poster and default themes.",
      ),
    ],
    blurb:
      "My React design system: about 100 components, a generated design-token system and swappable themes, with no dependencies beyond React. It leans on the platform (native popovers, CSS anchor positioning, <dialog>), so there are no portals or z-index wars, and every widget is fully keyboard-navigable. This site is built with it.",
    tags: ["React", "CSS Modules", "Design tokens", "Storybook"],
    links: [
      { label: "Website", href: "https://mozabes.github.io/ygg-ui/" },
      {
        label: "Storybook",
        href: "https://mozabes.github.io/ygg-ui/storybook/",
      },
      { label: "GitHub", href: "https://github.com/mozabes/ygg-ui" },
    ],
  },
  {
    name: "ygg-animation",
    media: [
      shot(
        "ygg-animation.mp4",
        "Editing a ygg-animation file while it plays: the flower changes its petal count and colours as the text is typed, then five example animations.",
      ),
    ],
    blurb:
      "A compact binary format for vector animation, built on FlatBuffers, with a converter from Lottie JSON and a Canvas 2D player with React bindings. Converted files are typically 40 to 60 percent of the size of the Lottie JSON, and the player is checked frame by frame against lottie-web. A Rust runtime plays the same files on the CPU or the GPU (wgpu), golden-frame tested against the TypeScript player.",
    tags: ["TypeScript", "Rust", "FlatBuffers", "wgpu", "Canvas 2D"],
    links: [
      { label: "Website", href: "https://mozabes.github.io/ygg-animation/" },
      {
        label: "Storybook",
        href: "https://mozabes.github.io/ygg-animation/storybook/",
      },
      { label: "GitHub", href: "https://github.com/mozabes/ygg-animation" },
      {
        label: "Rust runtime",
        href: "https://github.com/mozabes/ygg-animation-rs",
      },
    ],
  },
  {
    name: "ygg-charts",
    media: [
      shot(
        "ygg-charts.mp4",
        "Six ygg-charts restyling live across four themes, then animated WGSL mark and plot shaders.",
      ),
    ],
    blurb:
      "A chart library drawn on the GPU: 35 chart types rendered with WebGPU, falling back to Canvas 2D, with no dependencies and wrappers for React, Vue, Solid and Svelte. Axis text, tooltips, keyboard focus and data tables stay in the DOM so they read and navigate properly. It is themed with CSS variables and, if you want, your own WGSL shaders for how a mark is filled. Its docs site is built entirely with ygg-ui.",
    tags: ["WebGPU", "WGSL", "Canvas 2D", "TypeScript"],
    links: [
      { label: "Website", href: "https://mozabes.github.io/ygg-charts/" },
      {
        label: "Storybook",
        href: "https://mozabes.github.io/ygg-charts/storybook/",
      },
      { label: "GitHub", href: "https://github.com/mozabes/ygg-charts" },
    ],
  },
  {
    name: "ygg-me",
    media: [
      shot(
        "ygg-me.webp",
        "The ygg-me music library: a grid of album covers with search and shuffle.",
      ),
    ],
    blurb: [
      "My personal life dashboard, and the project that does the most. My notes live in an Obsidian vault of plain Markdown files, and ygg-me is a fast, friendly app over the top of them: there is no database, the vault is the source of truth, and I can still hand-edit anything in Obsidian without the two ever clobbering each other.",
      "The dashboard pulls the day together: open todos, today’s health and nutrition logs, and the workout planned for that weekday, with exercises linked to a library of muscles and equipment. Todos carry descriptions and checklists; health, nutrition and workout logs are tracked over time.",
      "Beyond that it keeps my recipes, my contacts, and drag-and-drop rankings of the films and games I love. It browses my photo, movie and TV libraries straight off a home media drive, with a virtualised photo grid that stays smooth however large the library gets.",
      "It’s built to run on my own machine behind Google sign-in, with nginx and oauth2-proxy in front and the app bound to localhost.",
    ],
    tags: [
      "React",
      "TanStack Query",
      "Node",
      "Express",
      "Markdown",
      "oauth2-proxy",
    ],
    links: [],
  },
  {
    name: "Huddle",
    blurb:
      "A youth soccer team app for coaches and parents, built for my kid’s under-7 team. Schedule with RSVPs and a calendar feed, a lineup planner on a pitch graphic that handles substitutions across the quarters, game-day mode, stats, a message board and notes. Phone first.",
    tags: ["React", "Hono", "Postgres", "Better Auth"],
    links: [],
  },
  {
    name: "ygg-drop",
    media: [
      shot(
        "ygg-drop.mp4",
        "Eight ygg-drop presets, two seconds each: demo plasma, lava, mandala, kaleido, tube, spectrum rain, polar bars and ink.",
      ),
    ],
    blurb:
      "A MilkDrop-style music visualizer on WebGPU with a live code editor beside it. Every preset is a few lines of JS that turn audio into motion, plus WGSL shaders for the feedback warp and the final composite, and edits show up as you type. Drop in a song, use the microphone, or capture a browser tab.",
    tags: ["WebGPU", "WGSL", "React", "CodeMirror"],
    links: [
      { label: "Open", href: "https://mozabes.github.io/ygg-drop/" },
      { label: "Docs", href: "https://mozabes.github.io/ygg-drop/docs/" },
      { label: "GitHub", href: "https://github.com/mozabes/ygg-drop" },
    ],
  },
  {
    name: "ygg-bulb",
    media: [
      shot(
        "ygg-bulb.webp",
        "A close view of a Mandelbulb rendered by ygg-bulb, with soft shadows and ambient occlusion.",
      ),
    ],
    blurb:
      "A real-time fractal explorer and video renderer, after Mandelbulber. Hold still and the image refines progressively with anti-aliasing, depth of field, soft shadows and ray-traced ambient occlusion; move and it drops to a fast preview. Mandelbulb and Mandelbox formulas, each with a Julia mode.",
    tags: ["WebGPU", "WGSL", "TypeScript", "ygg-engine"],
    links: [
      { label: "Open", href: "https://mozabes.github.io/mandelbulb/" },
      { label: "Docs", href: "https://mozabes.github.io/mandelbulb/docs/" },
      { label: "GitHub", href: "https://github.com/mozabes/mandelbulb" },
    ],
  },
  {
    name: "ygg-engine",
    blurb:
      "The shared runtime under my WebGPU projects: device setup, rAF and fixed-step loops, keyboard, mouse and gamepad input, HDR bloom, dynamic resolution, persisted settings and a small synth audio engine. Each subsystem is its own import and tree-shakes out when unused.",
    tags: ["WebGPU", "TypeScript", "Vitest"],
    links: [{ label: "GitHub", href: "https://github.com/mozabes/ygg-engine" }],
  },
  {
    name: "Games",
    blurb:
      "Two party games for a room full of phones, and three WebGPU games built on my own engine, where everything on screen is a signed-distance field or raymarched.",
    items: [
      {
        name: "Yggster",
        text: "Music timeline party game. Place each song by its year; Claude builds printable card decks with QR codes.",
        href: "https://yggster.mikeobrien.io",
      },
      {
        name: "YggBowl",
        text: "Salad Bowl on one phone passed around the room: Taboo, charades and one-word rounds.",
        href: "https://yggbowl.mikeobrien.io",
      },
      {
        name: "Lattice",
        text: "Neon twin-stick arena shooter on a spring-mass grid. Waveform mode turns any song into the level.",
        href: "https://mozabes.github.io/geometry-wars/",
      },
      {
        name: "Galewing",
        text: "Storybook vertical shmup: one full stage from sea to clouds, toon-raymarched, synthesised music.",
        href: "https://mozabes.github.io/galewing/",
      },
      {
        name: "Webhawk",
        text: "Arcade air combat over a raymarched island range, jet and VTOL modes. A rough draft.",
        href: "https://mozabes.github.io/warhawk/",
      },
    ],
    tags: ["WebGPU", "WGSL", "Socket.IO", "Claude API", "ygg-engine"],
    links: [{ label: "GitHub", href: "https://github.com/mozabes" }],
  },
  {
    name: "ygg-sports",
    mediaGrid: true,
    media: [
      shot(
        "ygg-sports-nba.webp",
        "ygg-nba’s Tonight page: thirteen games with tip times and the broadcasters listed for each, in a dark newspaper sports-section style.",
      ),
      shot(
        "ygg-sports-nfl.webp",
        "ygg-nfl’s Playoffs page: the AFC and NFC seeds one through seven if the season ended today.",
      ),
      shot(
        "ygg-sports-mlb.webp",
        "ygg-mlb’s Postseason page: the World Series, game by game, with box score links.",
      ),
      shot(
        "ygg-sports-nhl.webp",
        "ygg-nhl’s standings in navy and white: the Atlantic division with points, regulation wins, goals and streaks.",
      ),
    ],
    blurb:
      "The common bedrock under four sports sites. Each league works differently, but much of what a fan needs does not: Eastern game days, resolving where a game is on from your TV market and the services you pay for, YouTube highlight sync within a daily API quota, and followed teams and settings kept in the browser with no accounts. ygg-sports holds all of that once, and each site adds only its league: teams, broadcast rules, ESPN parsing, standings and its own look. Each runs a small server that keeps itself in sync and polls every 30 seconds only while games are live.",
    items: [
      {
        name: "ygg-nba",
        text: "Tonight’s games and where to watch them, standings, the NBA Cup, player box scores and full-game highlights. A dark newspaper sports section.",
      },
      {
        name: "ygg-nfl",
        text: "Week by week with byes, Sunday Ticket versus regional CBS and FOX games, and a Playoffs page that projects the bracket until the real one is set.",
      },
      {
        name: "ygg-mlb",
        text: "Day by day: MLB.TV, team streams and national exclusives, R H E line scores, division and wild-card standings, and the postseason.",
      },
      {
        name: "ygg-nhl",
        text: "ESPN+, TNT and local feeds, division and wild-card standings, and period-by-period box scores, in navy and white.",
      },
    ],
    tags: ["React", "Hono", "SQLite", "YouTube Data API", "ygg-ui"],
    links: [],
  },
];

export function Projects() {
  return (
    <Page title="Projects">
      <div className="project-list">
        {PROJECTS.map((p, i) => (
          <section
            key={p.name}
            className="project"
            data-side={i % 2 ? "right" : "left"}
          >
            <Text as="h2" size="2xLarge" weight="semibold" tone="strong">
              {p.name}
            </Text>
            {p.media &&
              (p.mediaGrid ? (
                <div className="project-media-grid">
                  {p.media.map((m) => (
                    <div key={m.src} className="project-media">
                      {m.src.endsWith(".mp4") ? (
                        <video
                          src={m.src}
                          poster={m.src.replace(/\.mp4$/, ".webp")}
                          aria-label={m.alt}
                          autoPlay
                          muted
                          loop
                          playsInline
                        />
                      ) : (
                        <img src={m.src} alt={m.alt} loading="lazy" />
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  {p.media.map((m) => (
                    <div key={m.src} className="project-media">
                      {m.src.endsWith(".mp4") ? (
                        <video
                          src={m.src}
                          poster={m.src.replace(/\.mp4$/, ".webp")}
                          aria-label={m.alt}
                          autoPlay
                          muted
                          loop
                          playsInline
                        />
                      ) : (
                        <img src={m.src} alt={m.alt} loading="lazy" />
                      )}
                    </div>
                  ))}
                </>
              ))}
            {(Array.isArray(p.blurb) ? p.blurb : [p.blurb]).map((para) => (
              <Text key={para} size="large">
                {para}
              </Text>
            ))}
            {p.items && (
              <ul className="project-items">
                {p.items.map((it) => (
                  <li key={it.name}>
                    {it.href ? (
                      <a href={it.href} target="_blank" rel="noreferrer">
                        <strong>{it.name}</strong> ↗
                      </a>
                    ) : (
                      <strong>{it.name}</strong>
                    )}
                    <Text as="span" tone="muted">
                      {it.text}
                    </Text>
                  </li>
                ))}
              </ul>
            )}
            {p.tags.length > 0 && (
              <div className="project-tags">
                {p.tags.map((t) => (
                  <Tag key={t} variant="neutral" pill>
                    {t}
                  </Tag>
                ))}
              </div>
            )}
            {p.links.length > 0 && (
              <div className="project-links">
                {p.links.map((l) => (
                  <a
                    key={l.label}
                    href={l.href}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {l.label} ↗
                  </a>
                ))}
              </div>
            )}
            {p.note && <Text tone="muted">{p.note}</Text>}
          </section>
        ))}
      </div>
    </Page>
  );
}
