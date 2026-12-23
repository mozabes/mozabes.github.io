import type { CSSProperties } from 'react';
import { AspectRatio, Button, Card, Grid, Heading, Image, Link, List, Stack, Text, Toggle } from '@mozabes/ygg-ui';
import { pastel } from '../palette';
import { ratioOf } from './mediaRatio';
import { Page } from './Page';

/**
 * Work: a timeline of jobs (each clip as long as the job, coloured from the terrain's spectrum;
 * clicking one scrolls to it), then a section per job, newest first: company, media, what I did.
 * The full history is public/resume.pdf (built by `npm run resume`). Media lives in public/work/.
 */

type Media =
  | { kind: 'image'; src: string; alt: string; light?: boolean }
  | { kind: 'logo'; src: string; alt: string }
  | { kind: 'video'; src: string; alt: string; poster?: string }
  | { kind: 'youtube'; id: string; title: string }
  /** Two columns of images or looping videos; `small` keeps it a compact thumbnail grid. */
  | { kind: 'grid'; small?: boolean; items: { src: string; alt: string; video?: boolean; poster?: string }[] };

interface Role {
  id: string;
  company: string;
  title: string;
  years: string;
  /** Where the clip sits on the ruler, in fractional years; no `to` runs to the end. */
  from: number;
  to?: number;
  hue: number;
  line: string;
  highlights: string[];
  media: Media[];
  link?: { label: string; href: string };
}

const START = 2011;
const END = 2027;

// Newest first, as the sections read. The timeline draws them oldest first.
const ROLES: Role[] = [
  {
    id: 'voxel51',
    company: 'Voxel51',
    title: 'Senior Software Engineer',
    years: '2026 – now',
    from: 2026,
    hue: 0.93,
    line: 'FiftyOne is where teams curate, annotate and explore their visual AI data, and evaluate the models they train on it. It’s used in retail, manufacturing, defense, robotics, autonomous vehicles and more. I work on multimodal playback, annotation and the design system behind the app.',
    highlights: [
      'Multimodal annotation and review across camera, 3D and temporal data',
      'Designed and built the tiling layout, playback engine and timeline that became the foundation of the sample view, replacing the separate sample pages with one experience for every media type',
      'Streaming, container-agnostic multi-track audio, synced with the video, 3D and sensor streams',
      'Moved the enterprise app from Next.js to Vite and React Router',
      'Lead maintainer of the React design system: removed MUI, added Figma-aligned primitive and semantic tokens with light and dark modes',
    ],
    media: [
      {
        kind: 'image',
        src: '/work/voxel51-tiles.webp',
        alt: 'FiftyOne playing back a robot episode: point cloud, depth, camera and plot tiles over a shared timeline, with a temporal tag being added',
        light: true,
      },
      {
        kind: 'grid',
        items: [
          { src: '/work/voxel51-layout.webp', alt: 'Adding a tile to the FiftyOne multimodal layout: image, 3D, map, logs, plot or message' },
          { src: '/work/voxel51-annotate.webp', alt: 'Annotating a carpet hazard on stairs in FiftyOne, with labels, attributes and a frame strip' },
        ],
      },
    ],
  },
  {
    id: 'applied-intuition',
    company: 'Applied Intuition',
    title: 'Senior Software Engineer',
    years: '2021 – 2025',
    from: 2021,
    to: 2025.9,
    hue: 0.76,
    line: 'Led the React design system used across the company’s products, and the rendering performance of the ThreeJS visualization at the heart of its simulation tools.',
    highlights: [
      'Shader optimizations, standardized level of detail, and batched, reused geometry in ThreeJS',
      'Refactored the core visualization so one scene can render from several camera angles',
      'End-to-end features across C++ and Python services, gRPC and a TypeScript, React and ThreeJS client',
      'Storybook documentation and screenshot tests for the component library',
    ],
    media: [
      {
        kind: 'image',
        src: '/work/applied-intuition.webp',
        alt: 'Applied Intuition sensor simulation: a car driving through a lidar point cloud of a city street',
      },
    ],
  },
  {
    id: 'facebook',
    company: 'Facebook',
    title: 'Front End Engineer, then Senior',
    years: '2016 – 2021',
    from: 2016,
    to: 2021,
    hue: 0.58,
    line: 'Lead engineer on Keyframes, the 2D vector animation format and renderer used in Facebook, Instagram, WhatsApp, Messenger and Messenger Kids, including the reactions, the animated wordmark and Messenger stickers. Before that, personalized video.',
    highlights: [
      'Co-authored the Keyframes v3 file format, rebuilt on FlatBuffers',
      'A React and Redux After Effects plugin for animators to export, preview and configure animations',
      'A Node.js templating system compositing creative assets with people’s photos and data into personalized videos',
      'Motion blur and text rendering in the C++ Skia video renderer',
    ],
    media: [
      {
        kind: 'image',
        src: '/work/reactions.webp',
        alt: 'The Facebook reactions, animated: like, love, wow, haha, sad and angry',
        light: true,
      },
      {
        kind: 'grid',
        small: true,
        items: [
          { video: true, src: '/work/fb-family.mp4', poster: '/work/fb-family.jpg', alt: 'A personalized family video' },
          { video: true, src: '/work/fb-close-friends.mp4', poster: '/work/fb-close-friends.jpg', alt: 'A personalized Friendversary video' },
          { video: true, src: '/work/fb-partners.mp4', poster: '/work/fb-partners.jpg', alt: 'A personalized partners video' },
          { video: true, src: '/work/fb-good-feeling.mp4', poster: '/work/fb-good-feeling.jpg', alt: 'A personalized recap video' },
        ],
      },
    ],
  },
  {
    id: 'famous',
    company: 'Famo.us',
    title: 'Head of Platform',
    years: '2014 – 2016',
    from: 2014,
    to: 2016,
    hue: 0.33,
    line: 'Led the Famo.us engine: a 3D scene graph and renderer that drew to the DOM through CSS 3D transforms and to WebGL, in one coordinate system.',
    highlights: [
      'Designed the engine’s architecture and core rendering pipeline',
      'Grew and managed the engine team',
      'Release manager for GitHub and npm, and the community’s point of contact',
    ],
    media: [
      {
        kind: 'image',
        src: '/work/famous-periodic-table.png',
        alt: 'The Famo.us periodic table demo: element tiles floating in 3D space',
      },
    ],
    link: { label: 'Watch my JSConf talk on mixed-mode compositing', href: 'https://www.youtube.com/watch?v=5g3NUT8QGGg' },
  },
  {
    id: 'espn',
    company: 'ESPN',
    title: 'Software Engineer',
    years: '2012 – 2013',
    from: 2012,
    to: 2013.5,
    hue: 0.16,
    line: 'Connected-TV apps that tied live broadcasts to the screen in the living room.',
    highlights: [
      'A Grails app letting show producers push custom overlays to Samsung smart TVs, and the on-TV interface',
      'REST services linking the control room to connected-TV apps for ad breaks and content',
      'A platform for building and deploying live voting apps to ESPN.com and Facebook',
    ],
    media: [{ kind: 'logo', src: '/work/espn.svg', alt: 'ESPN' }],
  },
  {
    id: 'factset',
    company: 'FactSet',
    title: 'Systems Engineer',
    years: '2011 – 2012',
    from: 2011,
    to: 2012,
    hue: 0.06,
    line: 'Data pipelines feeding portfolio analytics.',
    highlights: [
      'Transformed raw client and custodial bank portfolio data for the FactSet application',
      'Designed the interface for a bank feed management dashboard',
    ],
    media: [{ kind: 'logo', src: '/work/factset.svg', alt: 'FactSet' }],
  },
];

const pct = (year: number) => `${((year - START) / (END - START)) * 100}%`;
const TICKS = Array.from({ length: (END - START) / 2 + 1 }, (_, i) => START + i * 2);

function MediaView({ media }: { media: Media }) {
  switch (media.kind) {
    case 'youtube':
      return (
        <AspectRatio className="media">
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${media.id}`}
            title={media.title}
            loading="lazy"
            allow="encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
          />
        </AspectRatio>
      );
    case 'video':
      return (
        <AspectRatio className="media">
          <video src={media.src} poster={media.poster} aria-label={media.alt} autoPlay muted loop playsInline />
        </AspectRatio>
      );
    case 'grid':
      return (
        <Grid columns={2} gap="medium" className="work-grid" data-small={media.small || undefined}>
          {media.items.map((it) =>
            it.video ? (
              <video key={it.src} src={it.src} poster={it.poster} aria-label={it.alt} autoPlay muted loop playsInline />
            ) : (
              <MediaView key={it.src} media={{ kind: 'image', src: it.src, alt: it.alt, light: true }} />
            ),
          )}
        </Grid>
      );
    case 'logo':
      return (
        <Card padded={false} className="media work-logo">
          <Image src={media.src} alt={media.alt} fit="contain" loading="eager" />
        </Card>
      );
    default:
      return (
        <Card padded={false} className="media" data-light={media.light || undefined}>
          <Image src={media.src} alt={media.alt} width="100%" fit="contain" ratio={ratioOf(media.src)} loading="eager" />
        </Card>
      );
  }
}

function JobTimeline() {
  const jump = (id: string) => document.getElementById(`work-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return (
    <div className="work-timeline">
      <div className="work-ruler" aria-hidden="true">
        {TICKS.map((y) => (
          <span key={y} style={{ left: pct(y) }}>
            {y}
          </span>
        ))}
      </div>
      <div className="work-track" role="group" aria-label="Jobs on a timeline, oldest first">
        {[...ROLES].reverse().map((r) => (
          <Toggle
            key={r.id}
            className="work-clip"
            pressed={false}
            onPressedChange={() => jump(r.id)}
            aria-label={`${r.company}, ${r.years}`}
            style={
              {
                left: pct(r.from),
                width: `calc(${pct(r.to ?? END)} - ${pct(r.from)} - 3px)`,
                '--hue': pastel(r.hue),
              } as CSSProperties
            }
          >
            <span className="work-clip-name">{r.company}</span>
          </Toggle>
        ))}
      </div>
    </div>
  );
}

export function Work() {
  return (
    <Page title="Work" wide>
      <Stack gap="xLarge" align="start" className="work-intro">
        <Text size="xLarge" tone="strong">
          Whether it’s beautiful 2D and 3D animation or high-performance streaming of physical AI data, I like getting
          the most out of the browser. I build products people enjoy using, and the dependable, extensible libraries and
          design systems behind them.
        </Text>
        <Text size="large">
          Lately my focus has been Physical AI: better visualization, annotation workflows, and faster querying and storage
          for multimodal data, plus whatever else the job needs. I’ve fully embraced today’s high-velocity agentic
          workflows, and I’ve never been more productive.
        </Text>
        <Button href="/resume.pdf" download="Mike-OBrien-Resume.pdf" variant="default" size="large" pill>
          Download resume
        </Button>
      </Stack>

      <JobTimeline />

      <Stack className="work-list">
        {ROLES.map((r) => (
          <Stack as="article" gap="2xLarge" key={r.id} id={`work-${r.id}`} className="work-role" style={{ '--clip': pastel(r.hue) } as CSSProperties}>
            <Stack as="header" gap="small">
              <Heading level={2} size="4xLarge" className="work-company">
                {r.company}
              </Heading>
              <Text size="large" tone="muted">
                {r.title}, {r.years}
              </Text>
            </Stack>
            {r.media.map((m) => (
              <MediaView key={m.kind === 'youtube' ? m.id : m.kind === 'grid' ? m.items[0].src : m.src} media={m} />
            ))}
            <Stack gap="xLarge" align="start" className="work-body">
              <Text size="xLarge" className="work-line">
                {r.line}
              </Text>
              <List className="work-highlights" items={r.highlights} />
              {r.link && (
                <Link href={r.link.href} target="_blank">
                  {r.link.label}
                </Link>
              )}
            </Stack>
          </Stack>
        ))}
      </Stack>
    </Page>
  );
}
