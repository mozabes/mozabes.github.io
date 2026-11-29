import { Text } from '@mozabes/ygg-ui';
import { LINKS } from '../links';
import { Page } from './Page';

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
          Other titles I hold are human, husband, dad (of 3 boys), soccer coach, tinkerer, disc golfer, movie lover, and
          more. I love being creative, bring a positive attitude, and never stop trying to push myself to learn more and
          perform better. In a world today where a lot of people are scared about the future, I am optimistic and excited
          to see what’s next.
        </Text>
        <Text size="large">
          Feel free to <a href={LINKS.email}>reach out</a>!
        </Text>
      </div>
    </Page>
  );
}
