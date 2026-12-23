// Builds public/resume.pdf, the file behind the Work page's download button. Edit the data
// here, then run `npm run resume` (needs chromium on PATH). Street address and phone are left
// off on purpose: the PDF is public.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const JOBS = [
  {
    title: 'Senior Software Engineer',
    company: 'Voxel51',
    years: '2026 – present',
    about: 'FiftyOne is an open source platform for curating, annotating and exploring visual AI data, and for evaluating models. It’s used in retail, manufacturing, defense, robotics, autonomous vehicles and more.',
    points: [
      'Built multimodal annotation and review across camera, 3D and temporal data.',
      'Designed and built the tiling layout, playback engine and timeline that became the foundation of FiftyOne’s sample view, replacing the separate sample pages with one experience for every media type.',
      'Added audio to FiftyOne: streaming, container-agnostic multi-track playback kept in sync with video, 3D and sensor streams on one timeline.',
      'Lead maintainer of the company’s React design system: removed its MUI dependency, built a Figma-aligned token system (primitive and semantic tokens, light and dark modes), and moved the app’s hard-coded colors onto tokens.',
      'Led platform modernization of the FiftyOne app: moved the enterprise app from Next.js to Vite and React Router, and laid the groundwork for the Recoil → Jotai migration.',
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
      'Lead engineer for Keyframes, the 2D vector animation format and renderer used in Facebook, Instagram, WhatsApp, Messenger and Messenger Kids, including the Facebook reactions, the animated wordmark and Messenger stickers.',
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

const EDUCATION = { school: 'Lehigh University', degree: 'B.S. Computer Science and Business', years: '2007 – 2011' };

const TALKS = [
  {
    title: 'Mixed Mode: Client-side compositing for the web',
    where: 'JSConf 2015',
    href: 'https://www.youtube.com/watch?v=5g3NUT8QGGg',
    text: 'Unifying the coordinate systems and layout paradigms of every web rendering strategy.',
  },
];

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const font = pathToFileURL(join(root, 'node_modules/@fontsource-variable/jost/files/jost-latin-wght-normal.woff2')).href;

const html = `<!doctype html><html><head><meta charset="utf-8"><title>Mike O’Brien – Resume</title><style>
@font-face { font-family: Jost; src: url('${font}') format('woff2'); font-weight: 100 900; }
@page { size: Letter; margin: 0.55in 0.6in; }
* { box-sizing: border-box; }
body { margin: 0; font: 9.6pt/1.42 Jost, sans-serif; color: #1d1d22; }
a { color: inherit; text-decoration: none; }
header { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1.5pt solid #1d1d22; padding-bottom: 6pt; }
h1 { margin: 0; font-size: 24pt; font-weight: 600; letter-spacing: -0.02em; }
.contact { color: #55555f; text-align: right; }
h2 { margin: 14pt 0 5pt; font-size: 10.5pt; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase; color: #c2457a; }
.job { break-inside: avoid; margin-bottom: 8pt; }
.head { display: flex; justify-content: space-between; align-items: baseline; gap: 12pt; }
.head b { font-weight: 600; font-size: 10.5pt; }
.years { color: #55555f; white-space: nowrap; }
ul { margin: 2pt 0 0; padding-left: 12pt; }
li { margin: 1.5pt 0; }
p { margin: 2pt 0 0; }
</style></head><body>
<header>
  <h1>Mike O’Brien</h1>
  <div class="contact">Prosper, Texas · <a href="mailto:michaelobriena@gmail.com">michaelobriena@gmail.com</a><br>
  <a href="https://mikeobrien.io">mikeobrien.io</a> · <a href="https://www.linkedin.com/in/michaelobriena/">linkedin.com/in/michaelobriena</a> · <a href="https://github.com/mozabes">github.com/mozabes</a></div>
</header>
<h2>Experience</h2>
${JOBS.map((j) => `<section class="job"><div class="head"><span><b>${esc(j.title)}</b>, ${esc(j.company)}</span><span class="years">${j.years}</span></div>
${j.about ? `<p>${esc(j.about)}</p>` : ''}<ul>${j.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul></section>`).join('\n')}
<h2>Education</h2>
<div class="head"><span><b>${EDUCATION.school}</b>, ${EDUCATION.degree}</span><span class="years">${EDUCATION.years}</span></div>
<h2>Skills</h2>
<p>${SKILLS.join(' · ')}</p>
<h2>Talks</h2>
${TALKS.map((t) => `<div class="job"><div class="head"><a href="${t.href}"><b>${esc(t.title)}</b></a><span class="years">${t.where}</span></div><p>${esc(t.text)}</p></div>`).join('')}
</body></html>`;

const dir = mkdtempSync(join(tmpdir(), 'resume-'));
const page = join(dir, 'resume.html');
writeFileSync(page, html);
const out = join(root, 'public/resume.pdf');
execFileSync(process.env.CHROMIUM ?? 'chromium', [
  '--headless=new', '--disable-gpu', '--no-pdf-header-footer', `--user-data-dir=${join(dir, 'profile')}`,
  `--print-to-pdf=${out}`, pathToFileURL(page).href,
], { stdio: 'ignore' });
console.log(`wrote ${out}`);
