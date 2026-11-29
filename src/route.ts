import { useEffect, useState } from 'react';

export type Route = 'home' | 'about' | 'art' | 'projects' | 'resume';

export const PAGES: { route: Exclude<Route, 'home'>; label: string }[] = [
  { route: 'about', label: 'About' },
  { route: 'projects', label: 'Projects' },
  { route: 'art', label: 'Art' },
  { route: 'resume', label: 'Resume' },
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
