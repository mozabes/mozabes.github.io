import { useLayoutEffect, useRef } from 'react';
import { Button, Dropdown, Menu, MenuIcon, MenuItem, Tooltip } from '@mozabes/ygg-ui';
import { GitHubIcon, LinkedInIcon, MailIcon } from './icons';
import { LINKS } from './links';
import { Name } from './Name';
import { PAGES, linkTo, navigate, type Route } from './route';

const SOCIAL = [
  { label: 'GitHub', href: LINKS.github, icon: <GitHubIcon />, external: true },
  { label: 'LinkedIn', href: LINKS.linkedin, icon: <LinkedInIcon />, external: true },
  { label: 'Email', href: LINKS.email, icon: <MailIcon />, external: false },
];

export function Landing({ route }: { route: Route }) {
  const navRef = useRef<HTMLElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);

  // One underline that slides to the current page's link (and fades out on the home page).
  useLayoutEffect(() => {
    const nav = navRef.current;
    const bar = barRef.current;
    if (!nav || !bar) return;
    const place = () => {
      const a = nav.querySelector<HTMLElement>('a[aria-current="page"]');
      if (!a) {
        bar.style.opacity = '0';
        return;
      }
      // Coming from home, appear in place rather than sliding in from the old spot.
      const appearing = bar.style.opacity !== '1';
      if (appearing) bar.style.transition = 'none';
      bar.style.transform = `translateX(${a.offsetLeft}px)`;
      bar.style.background = a.dataset.color ?? '';
      bar.style.width = `${a.offsetWidth}px`;
      bar.style.top = `${a.offsetTop + a.offsetHeight}px`;
      if (appearing) {
        void bar.offsetWidth;
        bar.style.transition = '';
      }
      bar.style.opacity = '1';
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(nav);
    return () => ro.disconnect();
  }, [route]);

  return (
    <div className="landing" data-page={route !== 'home'}>
      <header className="landing-top">
        <Name page={route !== 'home'} color={PAGES.find((p) => p.route === route)?.color ?? null} />
        <nav ref={navRef} className="landing-nav" aria-label="Pages">
          <span ref={barRef} className="landing-nav-bar" aria-hidden="true" />
          {PAGES.map((p) => (
            <a
              key={p.route}
              {...linkTo(p.route)}
              aria-current={route === p.route ? 'page' : undefined}
              data-color={p.color}
            >
              {p.label}
            </a>
          ))}
        </nav>
        {/* Phones: the same pages behind a menu button (styles.css shows one or the other). */}
        <div className="landing-menu">
          <Dropdown
            placement="bottom-end"
            distance={12}
            className="landing-menu-panel"
            trigger={
              <Button circle size="large" variant="neutral" className="landing-button" aria-label="Menu">
                <MenuIcon />
              </Button>
            }
          >
            <Menu aria-label="Pages">
              {PAGES.map((p) => (
                <MenuItem
                  key={p.route}
                  label={<span style={route === p.route ? { color: p.color } : undefined}>{p.label}</span>}
                  className="landing-menu-item"
                  aria-current={route === p.route ? 'page' : undefined}
                  onSelect={() => navigate(p.route)}
                />
              ))}
            </Menu>
          </Dropdown>
        </div>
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
