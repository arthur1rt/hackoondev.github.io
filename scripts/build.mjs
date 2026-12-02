import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { refreshSteam } from './steam.mjs';

const root = new URL('../', import.meta.url);
const readJson = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const [developer, curated, portuguese, artwork, domain] = await Promise.all([
  readJson('data/developer.json'),
  readJson('data/projects.json'),
  readJson('data/pt-BR.json'),
  readJson('data/press-artwork.json'),
  readFile(new URL('CNAME', root), 'utf8'),
]);
const siteOrigin = `https://${domain.trim()}`;
const shouldRefresh = process.argv.includes('--refresh-steam');
const snapshot = shouldRefresh
  ? await refreshSteam(curated, new URL('data/steam.json', root))
  : await readJson('data/steam.json');

if (shouldRefresh) {
  const script = fileURLToPath(new URL('scripts/build-press-downloads.py', root));
  execFileSync(process.platform === 'win32' ? 'python' : 'python3', [script], { stdio: 'inherit' });
}

const projects = curated.map(project => {
  const facts = snapshot[project.appId];
  if (!facts) throw new Error(`Missing Steam data for app ${project.appId}.`);
  return { ...project, ...facts, pt: portuguese.projects[project.slug] ?? {} };
});

const special = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = value => String(value).replace(/[&<>"']/g, char => special[char]);
const inPortuguese = label => Object.hasOwn(portuguese.labels, label) ? portuguese.labels[label] : label;
const translationData = (english, translated) => english === translated ? '' : ` data-pt="${escape(translated)}"`;
const localizedText = (english, translated = inPortuguese(english)) =>
  english === translated ? escape(english) : `<span${translationData(english, translated)}>${escape(english)}</span>`;
const localizedAttr = (name, english, translated = inPortuguese(english)) =>
  ` ${name}="${escape(english)}"${english === translated ? '' : ` data-pt-${name}="${escape(translated)}"`}`;
const storeUrl = project => `https://store.steampowered.com/app/${project.appId}/`;
const projectPath = project => `projects/${project.slug}/`;
function projectIconPath(project, prefix) {
  const icon = artwork[project.appId]?.find(image => image.kind === 'desktop-icon');
  return icon?.localPath ? `${prefix}${icon.localPath}` : icon?.url;
}
const artPath = (project, variant, prefix = '') =>
  `${prefix}assets/art/${project.art}-${variant}.webp`;
const densitySources = artwork => artwork?.retina
  ? ` srcset="${escape(artwork.standard)} 1x, ${escape(artwork.retina)} 2x"`
  : '';
const formatReleaseDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' });
const formatPortugueseDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'UTC' });
const artworkTypes = {
  'desktop-icon': ['Desktop shortcut icon', 'Game icon for desktop shortcuts created by Steam.'],
  'app-icon': ['Steam app icon', 'Square icon for compact views in the Steam client and community.'],
  'library-logo': ['Library logo', 'Transparent game logo displayed over the Library Hero.'],
  'main-capsule': ['Main capsule', 'Wide cover art for featured placements on the Steam store.'],
  'header-capsule': ['Header capsule', 'Wide image shown near the top of the Steam store page.'],
  'shared-header': ['Header capsule and library header', 'The same cover art appears on the store page and in the Steam library.'],
  'small-capsule': ['Small capsule', 'Compact cover art for Steam search and store lists.'],
  'vertical-capsule': ['Vertical capsule', 'Portrait cover art for Steam store promotions.'],
  'library-capsule': ['Library capsule', 'Portrait cover art for the Steam library grid.'],
  'library-header': ['Library header', 'Wide cover art for Steam library views.'],
  'library-hero': ['Library hero', 'Wide background for the game’s Steam library page.'],
  'library-hero-blurred': ['Blurred library hero', 'Low-resolution blurred version used by Steam.'],
  'store-background': ['Store page background', 'Original background artwork for the Steam store page.'],
  'store-background-faded': ['Faded store page background', 'Steam’s faded version of the store page background.'],
  'community-header': ['Community header', 'Legacy header artwork for Steam community pages.'],
};

function calendarDate(label) {
  if (!/^[A-Za-z]{3,9} \d{1,2}, \d{4}$/.test(label)) return null;
  const date = new Date(`${label} UTC`);
  return Number.isFinite(date.getTime()) ? date : null;
}

function factsMarkup(facts, linkAttributes = '') {
  return facts.map(([label, value, translation, href]) => {
    const text = localizedText(value, translation);
    const content = href ? `<a href="${escape(href)}"${newTab(href)}${linkAttributes}>${text}</a>` : text;
    return `<div><dt>${localizedText(label)}</dt><dd>${content}</dd></div>`;
  }).join('\n                ');
}

function steamDemoUrl(project) {
  if (project.demoAppId && !project.demo?.steamOnStorePage) {
    return `https://store.steampowered.com/app/${project.demoAppId}/`;
  }
  return null;
}

function demoLink(project) {
  if (project.demo?.embed) return { href: `${siteOrigin}/${projectPath(project)}#browser-demo`, label: 'Play online demo' };
  if (project.demo?.browser) return { href: project.demo.browser, label: 'Play online demo' };
  const steamDemo = steamDemoUrl(project);
  if (steamDemo) return { href: steamDemo, label: 'Play Steam demo' };
  if (project.demo?.itch) return { href: project.demo.itch, label: 'Play itch.io demo' };
  if (project.demoAppId) return { href: storeUrl(project), label: 'Play Steam demo' };
  return null;
}

const newTab = href => /^(?:https?:\/\/|mailto:)/i.test(href) ? ' target="_blank" rel="noopener noreferrer"' : '';

function action(href, label, variant = 'secondary', icon) {
  const iconClass = icon ? ` button-${icon}` : '';
  return `<a class="button ${variant}${iconClass}" href="${escape(href)}"${newTab(href) || ' data-site-link'}>${localizedText(label)}</a>`;
}

function socialLinks(prefix, className, label) {
  return `<nav class="${className}"${localizedAttr('aria-label', label)}>
        ${developer.links.map(({ label: name, icon, url }) => `<a href="${escape(url)}"${newTab(url)}${localizedAttr('aria-label', name)}${localizedAttr('title', name)}>
          <img src="${prefix}assets/icons/${escape(icon)}.svg" alt="" width="26" height="26">
        </a>`).join('\n        ')}
      </nav>`;
}

function header(prefix, currentProject) {
  const homePath = prefix || './';
  const avatar = {
    standard: `${prefix}${developer.headerAvatar?.standard ?? developer.image}`,
    retina: developer.headerAvatar?.retina && `${prefix}${developer.headerAvatar.retina}`,
  };
  const options = projects.map(project => {
    const current = project.appId === currentProject?.appId ? ' aria-current="page"' : '';
    const icon = projectIconPath(project, prefix);
    return `<li><a href="${prefix}${projectPath(project)}" data-site-link${current}>
              ${icon ? `<img src="${escape(icon)}" alt="" width="24" height="24">` : ''}
              <span>${escape(project.title)}</span>
            </a></li>`;
  });
  return `<header class="site-header">
    <div class="shell topbar">
      <div class="header-identity">
        <a class="brand" href="${homePath}" data-site-link>
          <img src="${escape(avatar.standard)}"${densitySources(avatar)} alt="" width="34" height="34">
          ${escape(developer.name)}
        </a>
        ${socialLinks(prefix, 'header-socials', 'Header social and contact links')}
      </div>
      <nav class="header-nav"${localizedAttr('aria-label', 'Main navigation')}>
        ${currentProject ? action(homePath, 'Home') : ''}
        <details class="header-menu project-switcher">
          <summary class="button secondary">${localizedText('Projects')}</summary>
          <ul class="menu-options project-options" role="list">
            ${options.join('\n            ')}
          </ul>
        </details>
        <details class="header-menu language-switcher">
          <summary class="button secondary"><span class="language-code">EN-US</span><span class="visually-hidden"> · ${localizedText('Site language')}</span></summary>
          <ul class="menu-options language-options" role="list">
            <li><button type="button" data-language="en-US" lang="en-US" aria-pressed="true">English</button></li>
            <li><button type="button" data-language="pt-BR" lang="pt-BR" aria-pressed="false">Português (Brasil)</button></li>
          </ul>
        </details>
      </nav>
    </div>
  </header>`;
}

function footer() {
  return `<footer class="site-footer">
    <div class="shell">
      <p>© ${escape(developer.copyrightYear)} ${escape(developer.name)}. ${localizedText('All rights reserved.')}</p>
    </div>
  </footer>`;
}

function page({
  title, titlePt = title, description, descriptionPt = description, prefix = '',
  favicon = { href: `${prefix}${developer.image}`, type: 'image/png' },
  theme, styles, streamTrailer, steamWidget, browserDemo, body,
}) {
  return `<!doctype html>
<!-- Generated by scripts/build.mjs. Edit the source templates or data. -->
<html lang="en-US">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark">
  <meta name="description"${localizedAttr('content', description, descriptionPt)}>
  <title${translationData(title, titlePt)}>${escape(title)}</title>
  <link rel="icon" href="${escape(favicon.href)}" type="${escape(favicon.type)}">
  <link rel="stylesheet" href="${prefix}assets/base.css">
  <link rel="stylesheet" href="${prefix}assets/${styles}.css">
  <script src="${prefix}assets/navigation.js" defer></script>
  <script src="${prefix}assets/language.js" defer></script>
  ${streamTrailer ? `<script src="${prefix}assets/trailer-stream.js" defer></script>` : ''}
  ${steamWidget ? `<script src="${prefix}assets/steam-widget.js" defer></script>` : ''}${browserDemo ? `\n  <script src="${prefix}assets/browser-demo.js" defer></script>` : ''}
</head>
<body class="${theme}">
  <a class="skip" href="#main">${localizedText('Skip to content')}</a>
  ${body}
  ${footer()}
</body>
</html>
`;
}

function releaseLine(project) {
  const label = project.releaseDate?.trim();
  const date = calendarDate(label);
  if (date) {
    const status = project.released ? 'Released on' : 'Planned for';
    const iso = date.toISOString().slice(0, 10);
    const english = formatReleaseDate.format(date);
    return `${localizedText(status)} <time datetime="${iso}"${translationData(english, formatPortugueseDate.format(date))}>${escape(english)}</time>`;
  }
  const status = project.released ? 'Released' : 'Planned release';
  return `${localizedText(status)}${label ? ` · ${localizedText(label)}` : ''}`;
}

function projectRow(project) {
  const titleId = `title-${project.slug}`;
  const tagsId = `tags-${project.slug}`;
  const capsule = project.libraryCapsule ?? project.mainCapsule;
  const capsuleUrl = capsule?.standard ?? artPath(project, 'cover');
  const capsuleDimensions = project.libraryCapsule ? ' width="300" height="450"' : '';
  const platforms = ['Steam'];
  if (project.demo?.embed || project.demo?.browser) platforms.push('Browser demo');
  const facts = [
    ['Engine', project.build?.engine],
    ['Language', project.build?.language],
    ['Platforms', platforms.join(', '), platforms.map(inPortuguese).join(', ')],
    ['Genre', project.genre],
  ].filter(([, value]) => value);
  const tags = project.tags ?? [];
  return `<li>
          <a class="project-row row-${project.art}" href="${projectPath(project)}" data-site-link aria-labelledby="${titleId}">
            <img class="row-background" src="${artPath(project, project.cardScreenshot ?? '01')}" alt="" loading="lazy" decoding="async">
            <div class="row-art">
              <img src="${escape(capsuleUrl)}"${densitySources(capsule)}${capsuleDimensions} alt="" decoding="async">
            </div>
            <div class="row-copy">
              <div class="row-heading">
                <h2 id="${titleId}">${escape(project.title)}</h2>
                <p class="row-release">${releaseLine(project)}</p>
              </div>
              <p class="row-description">${localizedText(project.shortDescription || project.pitch,
                project.shortDescription ? project.shortDescriptionPt ?? project.pt.shortDescription : project.pt.pitch)}</p>
              <dl class="row-facts">
                ${factsMarkup(facts)}
              </dl>
              ${tags.length ? `<div class="row-tag-section">
                <span class="row-tags-label" id="${tagsId}">${localizedText('Tags')}</span>
                <ul class="row-tags" role="list" aria-labelledby="${tagsId}">
                  ${tags.map(tag => `<li>${localizedText(tag)}</li>`).join('\n                  ')}
                </ul>
              </div>` : ''}
            </div>
          </a>
        </li>`;
}

function hubPage() {
  const intro = 'Press kits for my Steam games.';
  const portraitLabel = 'Open full-size profile picture';
  return page({
    title: `${developer.name} · Projects & Press Kits`,
    titlePt: `${developer.name} · Projetos e kits de imprensa`,
    description: `${developer.bio} ${intro}`,
    descriptionPt: `${portuguese.bio} ${inPortuguese(intro)}`,
    theme: 'hub',
    styles: 'hub',
    body: `${header('')}
  <main class="shell hub-layout" id="main">
    <aside class="developer-card" id="developer" aria-labelledby="developer-name">
      <a class="developer-portrait" href="${escape(developer.image)}" target="_blank" rel="noopener noreferrer"${localizedAttr('aria-label', portraitLabel)}${localizedAttr('title', portraitLabel)}>
        <img src="${escape(developer.image)}"${localizedAttr('alt', 'Pixel-art raccoon in an orange hoodie')} width="600" height="600" fetchpriority="high">
      </a>
      <div class="developer-copy">
        <h2 id="developer-name">${escape(developer.name)}</h2>
        <p class="developer-bio">${localizedText(developer.bio, portuguese.bio)}</p>
      </div>
      ${socialLinks('', 'social-links', 'Social and contact links')}
    </aside>

    <section class="project-directory" id="projects" aria-labelledby="projects-title">
      <h1 class="directory-title" id="projects-title">${localizedText('Projects')}</h1>
      <p class="directory-description">${localizedText(intro)}</p>
      <ul class="project-list" role="list">
        ${projects.map(projectRow).join('\n        ')}
      </ul>
    </section>
  </main>`,
  });
}

function screenshot(project, shot, index) {
  const label = `View ${project.title} screenshot ${index + 1}`;
  const labelPt = `Ver captura de tela ${index + 1} de ${project.title}`;
  return `<a class="screenshot" href="${escape(shot.full)}"${newTab(shot.full)}${localizedAttr('aria-label', label, labelPt)}>
        <picture>
          <source media="(min-width: 128rem), (min-resolution: 1.5dppx)" srcset="${escape(shot.full)}">
          <img src="${escape(shot.thumbnail)}" alt="" width="600" height="338" loading="lazy" decoding="async">
        </picture>
      </a>`;
}

function mediaDownload(project, archive, label) {
  const href = `../../assets/downloads/${project.slug}-${archive}.zip`;
  return `<a class="button secondary media-download" href="${escape(href)}" download>${localizedText(label)}</a>`;
}

function projectLogo(project) {
  const logo = project.libraryLogo;
  if (!logo) return escape(project.title);

  const [left, top, right, bottom] = logo.bounds ?? [0, 0, logo.width, logo.height];
  const width = right - left;
  const height = bottom - top;
  const frame = [
    `--logo-native-width: ${width}px`,
    `--logo-ratio: ${(width / height).toFixed(6)}`,
    `--logo-image-width: ${(100 * logo.width / width).toFixed(4)}%`,
    `--logo-image-left: ${(-100 * left / width).toFixed(4)}%`,
    `--logo-image-top: ${(-100 * top / height).toFixed(4)}%`,
  ].join('; ');
  return `<span class="hero-logo-frame" style="${frame}">
            <img class="hero-logo" src="${escape(logo.standard)}"${densitySources(logo)}
              width="${logo.width}" height="${logo.height}" alt="${escape(project.title)}">
          </span>`;
}

function projectTrailer(project) {
  const { mp4, hls, poster, demoAppId } = project.trailer;
  const label = demoAppId ? 'Demo trailer' : 'Trailer';
  const title = `${project.title} ${label.toLowerCase()}`;
  const titlePt = `${inPortuguese(label)} de ${project.title}`;
  const type = mp4 ? 'video/mp4' : 'application/vnd.apple.mpegurl';
  const steam = storeUrl({ appId: demoAppId ?? project.appId });
  const youtube = project.youtubeTrailerId && `https://www.youtube.com/watch?v=${encodeURIComponent(project.youtubeTrailerId)}`;
  return `<div class="project-trailer">
        <div class="media-section-heading trailer-heading">
          <h3 class="media-subheading">${localizedText(label)}</h3>
          <div class="trailer-links">
            ${action(steam, 'Watch on Steam')}
            ${youtube ? action(youtube, 'Watch on YouTube') : ''}
          </div>
        </div>
        <video class="trailer-player"${localizedAttr('aria-label', title, titlePt)} width="800" height="450"${poster ? ` poster="${escape(poster)}"` : ''}
          controls playsinline preload="none">
          <source src="${escape(mp4 ?? hls)}" type="${type}">
        </video>
      </div>`;
}

function pressArtwork(project, images) {
  if (!images.length) return '';
  const cards = images.map(({ kind, url, preview, width, height }) => {
    const [name, description] = artworkTypes[kind];
    return `<li>
            <a class="artwork-card" href="${escape(url)}"${newTab(url)}>
              <div class="artwork-preview">
                <img src="${escape(preview ?? url)}" width="${width}" height="${height}" alt="" loading="lazy" decoding="async">
              </div>
              <div class="artwork-copy">
                <h4>${localizedText(name)}</h4>
                <p>${localizedText(description)}</p>
                <p class="artwork-size">${width} × ${height} px</p>
              </div>
            </a>
          </li>`;
  });
  return `<section class="press-artwork" id="press-kit" aria-labelledby="press-kit-title">
        <div class="media-section-heading">
          <h3 id="press-kit-title">${localizedText('Press kit artwork')}</h3>
          ${mediaDownload(project, 'press-kit-artwork', 'Download artwork (ZIP)')}
        </div>
        <p class="artwork-intro">${localizedText('Select an image to open the full-size Steam file.')}</p>
        <ul class="artwork-grid" role="list">
          ${cards.join('\n          ')}
        </ul>
      </section>`;
}

function projectContact() {
  const email = developer.links.find(link => link.icon === 'email')?.url;
  const instagram = developer.links.find(link => link.icon === 'instagram')?.url;
  const contacts = [
    email && ['Inquiries', email.slice('mailto:'.length), undefined, email],
    instagram && ['Instagram', instagram, undefined, instagram],
  ].filter(Boolean);
  if (!contacts.length) return '';
  return `<section class="shell press-contact" id="contact" aria-labelledby="contact-title">
      <h2 id="contact-title">${localizedText('Contact')}</h2>
      <dl class="contact-links">
                ${factsMarkup(contacts, ' draggable="false"')}
      </dl>
    </section>`;
}

function steamPanel(project) {
  const title = `Steam store widget for ${project.title}`;
  const titlePt = `Widget da loja Steam de ${project.title}`;
  return `<details class="steam-panel">
            <summary class="button secondary widget-toggle">
              <span class="widget-show">${localizedText('Show Steam widget')}</span>
              <span class="widget-hide">${localizedText('Hide Steam widget')}</span>
            </summary>
            <template>
              <iframe class="steam-widget" data-src="https://store.steampowered.com/widget/${project.appId}/"
                width="646" height="190"${localizedAttr('title', title, titlePt)}></iframe>
            </template>
          </details>`;
}

function browserDemoSection(project) {
  const title = `${project.title} Demo`;
  const titlePt = `Demo de ${project.title}`;
  return `<section class="shell browser-demo" id="browser-demo" aria-labelledby="browser-demo-title" hidden>
      <div class="demo-player">
        <header class="demo-player-header">
          <h2 id="browser-demo-title" tabindex="-1">${localizedText(title, titlePt)}</h2>
          <button class="button secondary demo-fullscreen" type="button">
            <span class="enter-fullscreen">${localizedText('Fullscreen')}</span>
            <span class="exit-fullscreen">${localizedText('Exit fullscreen')}</span>
          </button>
        </header>
        <iframe class="demo-frame" data-src="${escape(project.demo.embed)}"
          width="1280" height="720"${localizedAttr('title', title, titlePt)} allow="autoplay" allowfullscreen></iframe>
      </div>
    </section>`;
}

function projectPage(project) {
  const prefix = '../../';
  const store = storeUrl(project);
  const demo = demoLink(project);
  const browserDemo = Boolean(project.demo?.embed);
  const capsule = project.mainCapsule;
  const capsuleUrl = capsule?.standard ?? artPath(project, 'cover', prefix);
  const capsuleDimensions = capsule ? ' width="616" height="353"' : '';
  const backdrop = project.libraryHero;
  const backdropSources = backdrop?.retina
    ? ` srcset="${escape(backdrop.standard)} 1920w, ${escape(backdrop.retina)} 3840w" sizes="100vw"`
    : '';
  const screenshots = project.screenshots ?? ['01', '02', '03'].map(variant => {
    const full = artPath(project, variant, prefix);
    return { full, thumbnail: full };
  });
  const screenshotZip = screenshots.length ? mediaDownload(project, 'screenshots', 'Download screenshots (ZIP)') : '';
  const release = project.releaseDate || 'Coming soon';
  const date = calendarDate(release);
  const releaseDate = date ? formatReleaseDate.format(date) : release;
  const releaseDatePt = date ? formatPortugueseDate.format(date) : inPortuguese(release);
  const isPlannedDate = !project.released && date;
  const genres = project.pressGenres ?? project.genres;
  const overview = [].concat(project.overview);
  const overviewPt = [].concat(project.pt.overview);
  const images = artwork[project.appId] ?? [];
  const icon = projectIconPath(project, prefix);
  const favicon = icon && { href: icon, type: 'image/x-icon' };
  const isMedia = project.trailer || images.length;
  const factGroups = [
    [
      ['Developer', project.developer],
      ['Release status', project.released ? 'Released' : 'Announced'],
    ],
    [
      ['Release date', isPlannedDate ? `Planned for ${releaseDate}` : releaseDate,
        isPlannedDate ? `${inPortuguese('Planned for')} ${releaseDatePt}` : releaseDatePt],
      ['Platforms', 'Steam', undefined, store],
    ],
    [
      ['Genres', genres.join(', '), genres.map(inPortuguese).join(', ')],
    ],
  ];

  return page({
    title: `${project.title} · Press Kit`,
    titlePt: `${project.title} · ${inPortuguese('Press kit')}`,
    description: `Press kit for ${project.title}. ${project.pitch}`,
    descriptionPt: `Kit de imprensa de ${project.title}. ${project.pt.pitch ?? project.pitch}`,
    prefix,
    favicon,
    theme: `project theme-${project.art}`,
    styles: 'project',
    streamTrailer: Boolean(project.trailer?.hls),
    steamWidget: true,
    browserDemo,
    body: `${header(prefix, project)}
  <main id="main">
    <section class="project-banner" aria-labelledby="game-title">
      ${backdrop ? `<img class="hero-backdrop" src="${escape(backdrop.standard)}"${backdropSources}
        width="1920" height="620" alt="" decoding="async">` : ''}
      <div class="shell hero">
        <div class="hero-copy">
          <p class="eyebrow press-kit-label">${localizedText('Press kit')}</p>
          <h1 id="game-title">${projectLogo(project)}</h1>
          <p class="pitch">${localizedText(project.pitch, project.pt.pitch)}</p>
          <div class="actions">
            ${action(store, 'View on Steam', 'primary', 'steam')}
            ${demo ? action(demo.href, demo.label, 'secondary', 'demo') : ''}
          </div>
        </div>
        <div class="hero-display">
          <div class="hero-art">
            <img src="${escape(capsuleUrl)}"${densitySources(capsule)}${capsuleDimensions} alt="" fetchpriority="high">
          </div>
          ${steamPanel(project)}
        </div>
      </div>
    </section>

    ${browserDemo ? `${browserDemoSection(project)}\n\n    ` : ''}<div class="shell overview">
      <section class="fact-sheet" aria-labelledby="facts-title">
        <h2 class="facts-heading" id="facts-title">${localizedText('Fact sheet')}</h2>
        <div class="fact-groups">
          ${factGroups.map(group => `<dl>
                ${factsMarkup(group)}
          </dl>`).join('\n          ')}
        </div>
      </section>
      <section class="about" aria-labelledby="about-title">
        <h2 id="about-title">${localizedText('About the game')}</h2>
        <div class="game-description">
          ${overview.map((paragraph, index) => `<p>${localizedText(paragraph, overviewPt[index])}</p>`).join('\n          ')}
        </div>
        <h3 class="features-heading">${localizedText('Features')}</h3>
        <ul class="feature-list" role="list">
          ${project.features.map(([label, copy]) => {
            const [titlePt, copyPt] = project.pt.features?.[label] ?? [];
            return `<li><h4>${localizedText(label, titlePt)}</h4><p>${localizedText(copy, copyPt)}</p></li>`;
          }).join('\n          ')}
        </ul>
      </section>
    </div>

    <section class="shell media" id="media" aria-labelledby="media-title">
      ${isMedia ? `<h2 class="media-heading" id="media-title">${localizedText('Media')}</h2>` : `<div class="media-section-heading media-heading">
        <h2 id="media-title">${localizedText('Screenshots')}</h2>
        ${screenshotZip}
      </div>`}
      <div class="media-layout${project.trailer ? ' media-layout--paired' : ''}">
        ${project.trailer ? projectTrailer(project) : ''}
        <div class="screenshot-gallery">
          ${isMedia ? `<div class="media-section-heading screenshot-heading">
            <h3 class="media-subheading">${localizedText('Screenshots')}</h3>
            ${screenshotZip}
          </div>` : ''}
          <div class="media-grid${screenshots.length >= 8 ? ' media-grid--dense' : ''}">
            ${screenshots.map((shot, index) => screenshot(project, shot, index)).join('\n            ')}
          </div>
        </div>
      </div>
      ${pressArtwork(project, images)}
    </section>
    ${projectContact()}
  </main>`,
  });
}

async function save(path, html) {
  const file = new URL(path, root);
  await mkdir(new URL('.', file), { recursive: true });
  await writeFile(file, html.replace(/[ \t]+$/gm, ''));
}

await Promise.all([
  save('index.html', hubPage()),
  ...projects.map(project => save(`${projectPath(project)}index.html`, projectPage(project))),
]);
console.log(`Built the homepage and ${projects.length} project pages.`);
