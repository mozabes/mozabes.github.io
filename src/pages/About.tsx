import { Text } from '@mozabes/ygg-ui';
import { LINKS } from '../links';
import { Page } from './Page';

interface Item {
  title: string;
  href?: string;
}

/** The "What I'm…" list. Add or swap items freely; an empty list shows a dash. */
const NOW: { label: string; items: Item[] }[] = [
  { label: 'Watching', items: [{ title: 'The Rings of Power' }] },
  {
    label: 'Listening to',
    items: [
      { title: 'Bonobo – Kerala', href: 'https://www.youtube.com/watch?v=S0Q4gqBUs7c' },
      { title: 'Bonobo – Talk to Me', href: 'https://www.youtube.com/watch?v=ghuOUv_NmfE' },
      { title: 'Grandbrothers – Fable (Max Cooper Remix)', href: 'https://www.youtube.com/watch?v=7d1CIc40z4g' },
    ],
  },
  { label: 'Reading', items: [{ title: 'A Fire Upon the Deep' }] },
];

export function About() {
  return (
    <Page title="About">
      <div className="page-prose">
        <Text size="xLarge" tone="strong" weight="semibold">
          Hey! I’m Mike.
        </Text>
        <Text size="large">
          I am a software engineer with 15+ years of experience all over the stack. I enjoy solving problems that have a
          graphical aspect and ones where I can directly impact users.
        </Text>
        <Text size="large">
          Other titles I hold are human, husband, dad (of 3 boys), soccer coach, tinkerer, wannabe mathematician, disc golfer, movie lover, and
          more. I love being creative, bring a positive attitude, and never stop trying to push myself to learn more and
          perform better. In a world today where a lot of people are scared about the future, I am optimistic and excited
          to see what’s next.
        </Text>
        <Text size="large">
          Feel free to <a href={LINKS.email}>reach out</a>!
        </Text>
      </div>

      <section className="now">
        <Text as="h2" size="xLarge" weight="semibold" tone="strong" className="now-heading">
          What I’m…
        </Text>
        <dl className="now-list">
          {NOW.map((g) => (
            <div key={g.label} className="now-group">
              <dt>
                <Text as="span" tone="muted" weight="medium">
                  {g.label}
                </Text>
              </dt>
              {g.items.length === 0 ? (
                <dd>
                  <Text as="span" tone="faint">
                    —
                  </Text>
                </dd>
              ) : (
                g.items.map((it) => (
                  <dd key={it.title}>
                    <Text as="span" size="large">
                      {it.href ? (
                        <a href={it.href} target="_blank" rel="noreferrer">
                          {it.title} ↗
                        </a>
                      ) : (
                        it.title
                      )}
                    </Text>
                  </dd>
                ))
              )}
            </div>
          ))}
        </dl>
      </section>
    </Page>
  );
}
