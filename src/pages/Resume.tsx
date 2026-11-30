import { Text } from '@mozabes/ygg-ui';
import { LINKS } from '../links';
import { Page } from './Page';

interface Job {
  title: string;
  company: string;
  years: string;
  points: string[];
}

// Drafted from the 2025 resume PDF. Street address and phone are left off on purpose (public site).
const JOBS: Job[] = [
  {
    title: 'Senior Software Engineer',
    company: 'Voxel51',
    years: '2026 – present',
    points: [
      'Created FiftyOne’s multimodal experience end to end: designed and built the tiling layout, the multimodal playback engine and the timeline that power episode playback for robotics and autonomous-vehicle data.',
      'Added audio to FiftyOne: streaming, container-agnostic multi-track playback kept in sync with video, 3D and sensor streams on one timeline.',
      'Built multimodal annotation and review across camera, 3D and temporal data.',
      'Lead maintainer of the company’s React design system: removed its MUI dependency, built a Figma-aligned token system (primitive and semantic tokens, light and dark modes), and moved the app’s hard-coded colors onto tokens.',
      'Led platform modernization of the FiftyOne app: moved the enterprise app from Next.js to Vite and React Router, laid the groundwork for the Recoil → Jotai migration, and unified the sample page into one shell for every media type.',
      'Improved performance across the app: lazy-loaded heavy panels to cut the entry bundle, batched 3D rendering, virtualized timeline tracks, and sped up server-side video label reads.',
    ],
  },
  {
    title: 'Senior Software Engineer',
    company: 'Applied Intuition',
    years: '2021 – 2025',
    points: [
      'Led the company’s design system and React component library, used across every internal and external product, with full Storybook documentation and screenshot tests.',
      'Improved ThreeJS visualization performance through shader optimizations, standardized level of detail, geometry batching and reuse, and faster map loading.',
      'Led the refactor of the core visualization product, removing technical debt and enabling previously impossible features such as multiple camera angles of one scene.',
      'Rolled out a company-wide redesign: new primary navigation, full route parity, and docs and videos to onboard customers.',
      'Built end-to-end, performance-focused visualization features (C++/Python, gRPC, TypeScript/React/ThreeJS).',
      'Mentored engineers in WebGL, TypeScript and CSS through office hours, pairing and project proposal reviews.',
    ],
  },
  {
    title: 'Senior Front End Engineer',
    company: 'Facebook',
    years: '2018 – 2021',
    points: [
      'Lead engineer for Keyframes, the internal 2D vector animation format and renderer behind the Facebook reactions, the animated wordmark, Messenger stickers and text animations.',
      'Co-authored the Keyframes v3 file format, shrinking animation files to 40% of their previous size with FlatBuffers.',
      'Built a React/Redux Adobe After Effects plugin for animators to export, preview and configure Keyframes animations.',
      'Onboarded and mentored interns, new hires and junior engineers.',
    ],
  },
  {
    title: 'Front End Engineer',
    company: 'Facebook',
    years: '2016 – 2018',
    points: [
      'Lead engineer on personalized videos: a Node.js templating system combining creative assets with user photos and data, generating 50 billion videos a year.',
      'Designed an art pipeline that turned weeks of engineering into hours, growing the number of video templates more than 4×.',
      'Took Birthday, Year in Review, Anniversary, Friendversary and Monthly Recap videos from concept through release.',
      'Added motion blur and text support to the C++ Skia video renderer.',
      'Built an internal React app that cut the i18n process from two weeks to one day.',
      'Created React Native / OpenGL slideshows that turn people’s photos into animated stories in the iOS app.',
    ],
  },
  {
    title: 'Head of Platform',
    company: 'Famous',
    years: '2014 – 2016',
    points: [
      'Led development of the Famous rendering engine, a 3D renderer and scene graph targeting both DOM and WebGL.',
      'Managed and grew the team from 3 to 9 engineers in a year: recruiting, code and performance reviews, mentoring.',
      'As tech lead, designed the architecture and core rendering pipeline with a focus on performance, API consistency and modularity.',
      'Release manager for GitHub and npm, community point of contact, and teacher at meetups and Famous events.',
    ],
  },
  {
    title: 'Software Engineer',
    company: 'ESPN',
    years: '2012 – 2013',
    points: [
      'Built a Grails app letting show producers push custom overlays to Samsung smart TVs, and designed the on-TV UI.',
      'Created REST services connecting the control room to connected-TV apps for ad breaks and content.',
      'Developed a platform for building and deploying live voting apps to ESPN.com and Facebook.',
    ],
  },
  {
    title: 'Systems Engineer',
    company: 'FactSet Research Systems',
    years: '2011 – 2012',
    points: [
      'Transformed raw client and custodial bank portfolio data for the FactSet application, and designed the UI for a bank feed management dashboard.',
    ],
  },
];

const SKILLS = ['TypeScript', 'React', 'WebGL', 'WebGPU', 'ThreeJS', 'GLSL', '3D Math', 'Web Performance', 'HTML', 'CSS', 'C++', 'Python', 'GraphQL', 'gRPC', 'SQL', 'Bash', 'Git', 'Agentic Coding'];

export function Resume() {
  return (
    <Page title="Resume">
      <Text size="large" tone="muted" className="resume-contact">
        Prosper, Texas · <a href={LINKS.email}>michaelobriena@gmail.com</a> ·{' '}
        <a href={LINKS.linkedin} target="_blank" rel="noreferrer">
          LinkedIn
        </a>
      </Text>

      <section className="resume-section">
        <Text as="h2" size="xLarge" weight="semibold" tone="strong" className="resume-heading">
          Experience
        </Text>
        {JOBS.map((j) => (
          <article key={j.title + j.company} className="resume-job">
            <div className="resume-job-head">
              <Text as="h3" size="large" tone="strong">
                <strong>{j.title}</strong>, {j.company}
              </Text>
              <Text tone="muted">{j.years}</Text>
            </div>
            <ul>
              {j.points.map((pt) => (
                <li key={pt}>
                  <Text as="span">{pt}</Text>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </section>

      <section className="resume-section">
        <Text as="h2" size="xLarge" weight="semibold" tone="strong" className="resume-heading">
          Education
        </Text>
        <div className="resume-job-head">
          <Text size="large" tone="strong">
            <strong>Lehigh University</strong>, B.S. Computer Science and Business
          </Text>
          <Text tone="muted">2007 – 2011</Text>
        </div>
      </section>

      <section className="resume-section">
        <Text as="h2" size="xLarge" weight="semibold" tone="strong" className="resume-heading">
          Skills
        </Text>
        <Text>{SKILLS.join(' · ')}</Text>
      </section>

      <section className="resume-section">
        <Text as="h2" size="xLarge" weight="semibold" tone="strong" className="resume-heading">
          Talks
        </Text>
        <div className="resume-job-head">
          <Text size="large" tone="strong">
            <a href="https://www.youtube.com/watch?v=5g3NUT8QGGg" target="_blank" rel="noreferrer">
              <strong>Mixed Mode: Client-side compositing for the web</strong>
            </a>
          </Text>
          <Text tone="muted">JSConf 2015</Text>
        </div>
        <Text>Unifying the coordinate systems and layout paradigms of every web rendering strategy.</Text>
      </section>
    </Page>
  );
}
