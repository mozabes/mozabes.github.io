import { Tag, Text } from '@mozabes/ygg-ui';
import { Page } from './Page';
import { accent } from '../palette';

interface Project {
  name: string;
  /** One paragraph, or several for the bigger projects. */
  blurb: string | string[];
  tags: string[];
  links: { label: string; href: string }[];
  note?: string;
}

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
    name: 'YggUI',
    blurb:
      'My React design system: about 100 components, a generated design-token system and swappable themes, with no dependencies beyond React. It leans on the platform (native popovers, CSS anchor positioning, <dialog>), so there are no portals or z-index wars, and every widget is fully keyboard-navigable. This site is built with it.',
    tags: ['React', 'CSS Modules', 'Design tokens', 'Storybook'],
    links: [],
  },
  {
    name: 'YggMe',
    blurb: [
      'My personal life dashboard, and the project that does the most. My notes live in an Obsidian vault of plain Markdown files, and YggMe is a fast, friendly app over the top of them: there is no database, the vault is the source of truth, and I can still hand-edit anything in Obsidian without the two ever clobbering each other.',
      'The dashboard pulls the day together: open todos, today’s health and nutrition logs, and the workout planned for that weekday, with exercises linked to a library of muscles and equipment. Todos carry descriptions and checklists; health, nutrition and workout logs are tracked over time.',
      'Beyond that it keeps my recipes, my contacts, and drag-and-drop rankings of the films and games I love. It browses my photo, movie and TV libraries straight off a home media drive, with a virtualised photo grid that stays smooth however large the library gets.',
      'It’s built to run on my own machine behind Google sign-in, with nginx and oauth2-proxy in front and the app bound to localhost.',
    ],
    tags: ['React', 'TanStack Query', 'Node', 'Express', 'Markdown', 'oauth2-proxy'],
    links: [],
  },
  {
    name: 'Yggster',
    blurb:
      'A music timeline party game. Hear a song, then place it on your timeline by the year it came out; the first to ten cards wins. It also generates printable, double-sided card decks: Claude picks the songs, each card gets a QR code that plays the track.',
    tags: ['React', 'WebSockets', 'Node', 'Claude API'],
    links: [
      { label: 'Play', href: 'https://yggster.mikeobrien.io' },
      { label: 'GitHub', href: 'https://github.com/mozabes/yggster' },
    ],
  },
  {
    name: 'YggBowl',
    blurb:
      'A phone-passing party game, also known as Salad Bowl or Fishbowl. Everyone writes words into the bowl, then teams race through rounds of Taboo, charades and one-word clues. Real-time lobbies over Socket.IO, built for one phone passed around the room.',
    tags: ['React', 'Socket.IO', 'Node', 'TypeScript'],
    links: [
      { label: 'Play', href: 'https://yggbowl.mikeobrien.io' },
      { label: 'GitHub', href: 'https://github.com/mozabes/yggbowl' },
    ],
  },
];

export function Projects() {
  return (
    <Page title="Projects">
      <div className="project-list">
        {PROJECTS.map((p, i) => (
          <section key={p.name} className="project" data-side={i % 2 ? 'right' : 'left'}>
            <Text as="h2" size="2xLarge" weight="semibold" style={{ color: accent(i, PROJECTS.length) }}>
              {p.name}
            </Text>
            {(Array.isArray(p.blurb) ? p.blurb : [p.blurb]).map((para) => (
              <Text key={para} size="large">
                {para}
              </Text>
            ))}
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
                  <a key={l.label} href={l.href} target="_blank" rel="noreferrer">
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
