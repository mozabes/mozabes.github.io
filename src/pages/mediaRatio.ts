/**
 * Width / height of each file in public/projects and public/work, so its space is held before it
 * loads and the page doesn't jump. Add a line with each new screenshot or clip.
 */
const RATIOS: Record<string, number> = {
  '/projects/huddle.mp4': 1280 / 800,
  '/projects/ygg-animation.mp4': 1600 / 890,
  '/projects/ygg-bulb.webp': 1920 / 1080,
  '/projects/ygg-charts.mp4': 1280 / 900,
  '/projects/ygg-drop.mp4': 1280 / 720,
  '/projects/ygg-flow.mp4': 1280 / 720,
  '/projects/ygg-me.webp': 1600 / 1000,
  '/projects/ygg-sports-mlb.webp': 1600 / 1200,
  '/projects/ygg-sports-mls.webp': 1600 / 1200,
  '/projects/ygg-sports-nba.webp': 1600 / 1200,
  '/projects/ygg-sports-ncaaf.webp': 1600 / 1200,
  '/projects/ygg-sports-nfl.webp': 1600 / 1200,
  '/projects/ygg-sports-nhl.webp': 1600 / 1200,
  '/projects/ygg-ui-themes.mp4': 1200 / 1256,
  '/projects/ygg-wood.webp': 1600 / 1000,
  '/work/applied-intuition.webp': 1080 / 720,
  '/work/famous-periodic-table.png': 600 / 375,
  '/work/fb-close-friends.mp4': 360 / 360,
  '/work/fb-family.mp4': 360 / 360,
  '/work/fb-good-feeling.mp4': 360 / 360,
  '/work/fb-partners.mp4': 360 / 360,
  '/work/reactions.webp': 736 / 150,
  '/work/voxel51-annotate.webp': 1600 / 945,
  '/work/voxel51-layout.webp': 1600 / 953,
  '/work/voxel51-tiles.webp': 1600 / 945,
};

export const ratioOf = (src: string): number | undefined => RATIOS[src];
