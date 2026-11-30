import { pastel } from './palette';
import { useEffect, useState } from 'react';

export type Route = 'home' | 'about' | 'art' | 'projects' | 'resume';

/**
 * Each page's colour, from the terrain's pastel spectrum so it matches the contour lines: the
 * nav underline takes it while the page is open, and so does the page heading.
 */
export const PAGES: { route: Exclude<Route, 'home'>; label: string; color: string }[] = [
  { route: 'about', label: 'About', color: pastel(0.6) }, // blue
  { route: 'projects', label: 'Projects', color: pastel(0.36) }, // green
  { route: 'art', label: 'Art', color: pastel(0.15) }, // yellow
  { route: 'resume', label: 'Resume', color: pastel(0.93) }, // pink
];

export const pathFor = (r: Route) => (r === 'home' ? '/' : `/${r}`);

export function routeFromPath(path = location.pathname): Route {
  const seg = path.replace(/^\/+|\/+$/g, '');
  return PAGES.some((p) => p.route === seg) ? (seg as Route) : 'home';
}

/** Client-side navigation without a router: pushState plus a popstate so useRoute() hears it. */
export function navigate(r: Route) {
  if (routeFromPath() === r) return;
  history.pushState(null, '', pathFor(r));
  dispatchEvent(new PopStateEvent('popstate'));
}

export function useRoute(): Route {
  const [route, setRoute] = useState(routeFromPath);
  useEffect(() => {
    const on = () => setRoute(routeFromPath());
    addEventListener('popstate', on);
    return () => removeEventListener('popstate', on);
  }, []);
  return route;
}

/** Props for an <a> that navigates in-app on a plain click and still works as a real link. */
export function linkTo(r: Route) {
  return {
    href: pathFor(r),
    onClick: (e: React.MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      navigate(r);
    },
  };
}
