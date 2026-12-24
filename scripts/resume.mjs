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
    years: 'Mar 2026 – present',
    about: 'FiftyOne is an open source platform for curating, annotating and exploring visual AI data, and for evaluating models. Teams use it in retail, manufacturing, defense, robotics, autonomous vehicles and more.',
    points: [
      'Built annotation and review tools across camera, 3D and temporal data.',
      'Designed and built the tiling layout, playback engine and timeline behind FiftyOne’s sample view, with extension points other engineers use to add their own features. It replaced the separate sample pages with one experience for every media type.',
      'Added streaming multi-track audio, kept in sync with video, 3D and sensor data.',
      'Lead maintainer of the company’s React design system: removed its MUI dependency, built a Figma-aligned token system (primitive and semantic tokens, light and dark modes), and moved the app’s hard-coded colors onto tokens.',
      'Led platform modernization of the FiftyOne app: moved the enterprise app from Next.js to Vite and React Router, and laid the groundwork for the Recoil → Jotai migration.',
      'Improved performance across the app: lazy-loaded heavy panels to cut the entry bundle, batched 3D rendering, virtualized timeline tracks, and sped up server-side video label reads.',
    ],
  },
  {
    title: 'Senior Software Engineer',
    company: 'Applied Intuition',
    years: 'Jun 2021 – Jun 2025',
    points: [
      'Led the company-wide product redesign: new primary navigation, every existing route carried over, and docs and videos to bring customers across.',
      'Built end-to-end features for playing back, navigating and editing simulation visualizations, from the React and TypeScript interface through gRPC to C++ and Python services.',
      'Led the design system and React component library used across every internal and external product, with Storybook docs and screenshot tests.',
      'Led the refactor of the core visualization product, making new features possible, such as viewing one scene from multiple cameras.',
      'Improved ThreeJS rendering and map loading for large scenes via JS performance tuning, GPU optimizations, and shader improvements.',
      'Mentored engineers in TypeScript, CSS and WebGL through office hours, pairing and proposal reviews.',
    ],
  },
  {
    title: 'Senior Frontend Engineer',
    company: 'Facebook',
    years: 'Jul 2018 – Feb 2021',
    points: [
      'Took over Keyframes, the animation format behind Facebook Reactions. Brought it to more apps and the facebook.com redesign, and improved the format and rendering speed.',
      'Lead engineer for Keyframes, Facebook’s internal 2D vector graphics library, with integrations in Instagram, WhatsApp, Messenger and Messenger Kids.',
      'Built the React and Redux After Effects plugins that animators used to preview, configure and export work for Keyframes and personalized videos.',
      'Authored the Keyframes v3 file format, making animation files up to 5x smaller than previously.',
      'Onboarded and mentored interns, new hires and junior engineers.',
    ],
  },
  {
    title: 'Frontend Engineer',
    company: 'Facebook',
    years: 'Feb 2016 – Jul 2018',
    points: [
      'Lead engineer on Facebook’s suite of “personalized videos”. Developed Node.js templating system to combine creative deliverables with user data/photos into unique & personalized videos. These templates are used to generate ~50 billion videos a year.',
      'Designed and implemented an art pipeline to take creative deliverables and turn them into production assets. This turned weeks of engineering work into hours of work and as a result we were able to increase the amount of video templates by >4x.',
      'Worked on creative design, concepting, production, technical implementation, and release, for the personalized Birthday, Year In Review, Anniversary, Friendversary, and Monthly Recaps videos.',
      'Added motion blur & text functionality to the C++ Skia video renderer.',
      'Created internal React app allowing linguists to perform i18n process in 1 day vs 2 weeks.',
      'Designed and created React Native / OpenGL slideshows that take users’ photos and turn them into animated slideshows for the iOS app.',
      'Created a geo-location based utility for alerting users of events happening close to their current location. Included internal management dashboard as well as client surfaces.',
    ],
  },
  {
    title: 'Head of Platform',
    company: 'Famous',
    years: 'Jul 2014 – Jan 2016',
    points: [
      'Led the development of the Famous rendering engine, a 3D renderer & scene graph API targeting both DOM & WebGL.',
      'Engineering Manager responsibilities included recruiting, code reviews, performance reviews, and mentoring junior engineers. Grew the team from 3 to 9 within a year, including 1 remote engineer.',
      'Tech Lead responsibilities included architecting and implementing the core rendering pipeline and complementary utilities with a focus on performance, API consistency, and modularity.',
      'Acted as the release manager, cutting and publishing releases to GitHub and npm.',
      'Acted as main POC for community members to help with issues, discuss roadmaps, and review/accept pull requests.',
    ],
  },
  {
    title: 'Software Engineer',
    company: 'Famous',
    years: 'Dec 2013 – Jul 2014',
    points: [
      'Developed layout primitives, utilities, and core rendering features for the initial version of the platform.',
      'Wrote online tutorials and curriculum to help foster adoption of the platform.',
      'Taught classes on how to use the platform at meetups and Famous sponsored events.',
    ],
  },
  {
    title: 'Software Engineer',
    company: 'ESPN',
    years: 'Sep 2012 – Aug 2013',
    points: [
      'Created a Grails web application for the production staff to send dynamic content to Samsung TVs via automatic content recognition (ACR).',
      'Created the UI for content appearing on the TVs.',
      'Developed RESTful services for the control room to communicate ad breaks and to provide content to applications running on internet connected TVs.',
      'Developed web application for creating and deploying live voting applications to ESPN.com and Facebook.',
      'Reworked login for ESPN TV apps running on Yahoo’s platform.',
    ],
  },
  {
    title: 'Systems Engineer',
    company: 'FactSet Research Systems',
    years: 'Jun 2011 – Sep 2012',
    points: [
      'Wrote Perl scripts for transforming raw data from clients and custodial banks into formats specific to certain pieces of the FactSet application.',
      'Maintained the framework responsible for custodial bank feeds (part of an on call rotation).',
      'Designed the user interface for the new, web-based custodial bank feed management system.',
    ],
  },
];

const SKILLS = ['React', 'TypeScript', 'Front-End Development', 'Full-Stack Development', 'Design Systems', 'Agentic AI Development', 'WebGPU', 'WebGL', 'JavaScript', 'Node.js', 'HTML', 'CSS', 'ThreeJS', 'GLSL', '3D Math', 'Web Performance', 'C++', 'Python', 'GraphQL', 'gRPC', 'SQL', 'Bash', 'Git'];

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
h2 { break-after: avoid; margin: 14pt 0 5pt; font-size: 10.5pt; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase; color: #c2457a; }
.job { margin-bottom: 8pt; }
.head { break-after: avoid; display: flex; justify-content: space-between; align-items: baseline; gap: 12pt; }
.head b { font-weight: 600; font-size: 10.5pt; }
.years { color: #55555f; white-space: nowrap; }
ul { margin: 2pt 0 0; padding-left: 12pt; }
li { margin: 1.5pt 0; break-inside: avoid; }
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
