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
    years: 'Mar 2026 – now',
    from: 2026.17,
    hue: 0.93,
    line: 'FiftyOne is an open source platform for curating, annotating and exploring visual AI data, and for evaluating models. Teams use it in retail, manufacturing, defense, robotics, autonomous vehicles and more.',
    highlights: [
      'Built annotation and review tools across camera, 3D and temporal data',
      'Designed and built the tiling layout, playback engine and timeline behind FiftyOne’s sample view, with extension points other engineers use to add their own features. It replaced the separate sample pages with one experience for every media type',
      'Added streaming multi-track audio, kept in sync with video, 3D and sensor data',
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
    years: 'Jun 2021 – Jun 2025',
    from: 2021.42,
    to: 2025.5,
    hue: 0.76,
    line: 'Led the company-wide product redesign: new primary navigation, every existing route carried over, and docs and videos to bring customers across.',
    highlights: [
      'Built end-to-end features for playing back, navigating and editing simulation visualizations, from the React and TypeScript interface through gRPC to C++ and Python services',
      'Led the design system and React component library used across every internal and external product, with Storybook docs and screenshot tests',
      'Led the refactor of the core visualization product, making new features possible, such as viewing one scene from multiple cameras',
      'Improved ThreeJS rendering and map loading for large scenes via JS performance tuning, GPU optimizations, and shader improvements',
      'Mentored engineers in TypeScript, CSS and WebGL through office hours, pairing and proposal reviews',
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
    title: 'Frontend Engineer, then Senior',
    years: 'Feb 2016 – Feb 2021',
    from: 2016.08,
    to: 2021.17,
    hue: 0.58,
    line: 'Led Facebook’s personalized videos, like Year In Review, Friendversary and birthday videos. Then took over Keyframes, the animation format behind Facebook Reactions, bringing it to more apps and the facebook.com redesign.',
    highlights: [
      'Lead engineer on Facebook’s suite of “personalized videos”. Developed Node.js templating system to combine creative deliverables with user data/photos into unique & personalized videos. These templates are used to generate ~50 billion videos a year',
      'Designed and implemented an art pipeline to take creative deliverables and turn them into production assets. This turned weeks of engineering work into hours of work and as a result we were able to increase the amount of video templates by >4x',
      'Worked on creative design, concepting, production, technical implementation, and release, for the personalized Birthday, Year In Review, Anniversary, Friendversary, and Monthly Recaps videos',
      'Added motion blur & text functionality to the C++ Skia video renderer',
      'Created internal React app allowing linguists to perform i18n process in 1 day vs 2 weeks',
      'Lead engineer for Keyframes, Facebook’s internal 2D vector graphics library, with integrations in Instagram, WhatsApp, Messenger and Messenger Kids',
      'Built the React and Redux After Effects plugins that animators used to preview, configure and export work for Keyframes and personalized videos',
      'Authored the Keyframes v3 file format, making animation files up to 5x smaller than previously, and improved rendering speed',
      'Designed and created React Native / OpenGL slideshows that take users’ photos and turn them into animated slideshows for the iOS app',
      'Created a geo-location based utility for alerting users of events happening close to their current location. Included internal management dashboard as well as client surfaces',
      'Onboarded and mentored interns, new hires and junior engineers',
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
    title: 'Software Engineer, then Head of Platform',
    years: 'Dec 2013 – Jan 2016',
    from: 2013.92,
    to: 2016.08,
    hue: 0.33,
    line: 'Led the development of the Famous rendering engine, a 3D renderer & scene graph API targeting both DOM & WebGL.',
    highlights: [
      'Engineering Manager responsibilities included recruiting, code reviews, performance reviews, and mentoring junior engineers. Grew the team from 3 to 9 within a year, including 1 remote engineer',
      'Tech Lead responsibilities included architecting and implementing the core rendering pipeline and complementary utilities with a focus on performance, API consistency, and modularity',
      'Acted as the release manager, cutting and publishing releases to GitHub and npm',
      'Acted as main POC for community members to help with issues, discuss roadmaps, and review/accept pull requests',
      'Developed layout primitives, utilities, and core rendering features for the initial version of the platform',
      'Wrote online tutorials and curriculum to help foster adoption of the platform',
      'Taught classes on how to use the platform at meetups and Famous sponsored events',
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
    years: 'Sep 2012 – Aug 2013',
    from: 2012.67,
    to: 2013.67,
    hue: 0.16,
    line: 'Created a Grails web application for the production staff to send dynamic content to Samsung TVs via automatic content recognition (ACR).',
    highlights: [
      'Created the UI for content appearing on the TVs',
      'Developed RESTful services for the control room to communicate ad breaks and to provide content to applications running on internet connected TVs',
      'Developed web application for creating and deploying live voting applications to ESPN.com and Facebook',
      'Reworked login for ESPN TV apps running on Yahoo’s platform',
    ],
    media: [{ kind: 'logo', src: '/work/espn.svg', alt: 'ESPN' }],
  },
  {
    id: 'factset',
    company: 'FactSet',
    title: 'Systems Engineer',
    years: 'Jun 2011 – Sep 2012',
    from: 2011.42,
    to: 2012.67,
    hue: 0.06,
    line: 'Wrote Perl scripts for transforming raw data from clients and custodial banks into formats specific to certain pieces of the FactSet application.',
    highlights: [
      'Maintained the framework responsible for custodial bank feeds (part of an on call rotation)',
      'Designed the user interface for the new, web-based custodial bank feed management system',
      'Developed new workflow tools for the team (Bash / Perl)',
      'Became the team expert on FactSet specific database technologies',
      'Was responsible for troubleshooting client and vendor networking issues',
      'Included daily communication between sales teams, clients, and 3rd party data vendors',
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
