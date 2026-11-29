import { Tag, Text } from '@mozabes/ygg-ui';
import { Page } from './Page';
import { accent } from '../palette';

interface Project {
  name: string;
  blurb: string;
  tags: string[];
  links: { label: string; href: string }[];
}

const PROJECTS: Project[] = [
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
            <Text as="h2" size="2xLarge" weight="semibold" style={{ color: accent(i) }}>
              {p.name}
            </Text>
            <Text size="large">{p.blurb}</Text>
            <div className="project-tags">
              {p.tags.map((t) => (
                <Tag key={t} variant="neutral" pill>
                  {t}
                </Tag>
              ))}
            </div>
            <div className="project-links">
              {p.links.map((l) => (
                <a key={l.label} href={l.href} target="_blank" rel="noreferrer">
                  {l.label} ↗
                </a>
              ))}
            </div>
          </section>
        ))}

        <section className="project" data-side={PROJECTS.length % 2 ? 'right' : 'left'}>
          <Text as="h2" size="2xLarge" weight="semibold" style={{ color: accent(PROJECTS.length) }}>
            Woodworking
          </Text>
          <Text size="large">
            Off the screen, I build things out of wood: furniture, gifts and whatever the house needs next.
          </Text>
          <Text tone="muted">Photos coming soon.</Text>
        </section>
      </div>
    </Page>
  );
}
