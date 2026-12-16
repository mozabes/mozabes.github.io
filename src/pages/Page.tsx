import type { ReactNode } from 'react';
import { Container, Heading } from '@mozabes/ygg-ui';
import { PAGES } from '../route';
import './pages.css';

/**
 * A content page: a scrolling column in the empty sky above the lowered terrain. The scroller
 * stops short of the bottom ~12% of the screen (where the land is) and fades out at both ends.
 */
/** `wide` widens the column to the Work page's timeline width. */
export function Page({ title, wide, children }: { title: string; wide?: boolean; children: ReactNode }) {
  return (
    <main className="page">
      <Container size="custom" gutter={false} className="page-column" data-wide={wide || undefined}>
        <Heading
          level={1}
          display
          className="page-title"
          style={{ color: PAGES.find((p) => p.label === title)?.color }}
        >
          {title}
        </Heading>
        {children}
      </Container>
    </main>
  );
}
