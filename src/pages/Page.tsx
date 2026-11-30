import type { ReactNode } from 'react';
import { Heading } from '@mozabes/ygg-ui';
import { PAGES } from '../route';
import './pages.css';

/**
 * A content page: a scrolling column in the empty sky above the lowered terrain. The scroller
 * stops short of the bottom ~12% of the screen (where the land is) and fades out at both ends.
 */
export function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="page">
      <div className="page-column">
        <Heading
          level={1}
          display
          className="page-title"
          style={{ color: PAGES.find((p) => p.label === title)?.color }}
        >
          {title}
        </Heading>
        {children}
      </div>
    </main>
  );
}
