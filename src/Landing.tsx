import { Button, Text, Tooltip } from '@mozabes/ygg-ui';
import { GitHubIcon, LinkedInIcon, MailIcon } from './icons';
import { LINKS } from './links';

const SOCIAL = [
  { label: 'GitHub', href: LINKS.github, icon: <GitHubIcon />, external: true },
  { label: 'LinkedIn', href: LINKS.linkedin, icon: <LinkedInIcon />, external: true },
  { label: 'Email', href: LINKS.email, icon: <MailIcon />, external: false },
];

export function Landing({ visible }: { visible: boolean }) {
  return (
    <div className="landing" data-visible={visible}>
      <header className="landing-name">
        <Text as="h1" size="large" weight="medium" tone="strong">
          Mike O’Brien
        </Text>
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
