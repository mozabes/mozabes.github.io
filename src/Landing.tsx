import { Button, Text, Tooltip } from '@mozabes/ygg-ui';
import { GitHubIcon, LinkedInIcon, MailIcon } from './icons';
import { LINKS } from './links';
import { PAGES, linkTo, type Route } from './route';

const SOCIAL = [
  { label: 'GitHub', href: LINKS.github, icon: <GitHubIcon />, external: true },
  { label: 'LinkedIn', href: LINKS.linkedin, icon: <LinkedInIcon />, external: true },
  { label: 'Email', href: LINKS.email, icon: <MailIcon />, external: false },
];

export function Landing({ visible, route }: { visible: boolean; route: Route }) {
  return (
    <div className="landing" data-visible={visible} data-page={route !== 'home'}>
      <header className="landing-top">
        <a className="landing-name" {...linkTo('home')}>
          <Text as="h1" size="large" weight="medium" tone="strong">
            Mike O’Brien
          </Text>
        </a>
        <nav className="landing-nav" aria-label="Pages">
          {PAGES.map((p) => (
            <a key={p.route} {...linkTo(p.route)} aria-current={route === p.route ? 'page' : undefined}>
              {p.label}
            </a>
          ))}
        </nav>
      </header>
      <nav className="landing-links" aria-label="Contact">
        {SOCIAL.map((s) => (
          <Tooltip key={s.label} content={s.label} placement="top">
            <Button
              circle
              size="large"
              variant="neutral"
              className="landing-button"
              href={s.href}
              target={s.external ? '_blank' : undefined}
              aria-label={s.label}
            >
              {s.icon}
            </Button>
          </Tooltip>
        ))}
      </nav>
    </div>
  );
}
