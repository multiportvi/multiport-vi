const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const ACTIVE_STATUSES = new Set(['development', 'testing']);
const STATUS_LABELS = {
  concept: 'Concept',
  research: 'Research',
  development: 'In development',
  testing: 'Testing',
  released: 'Released',
  paused: 'Paused',
};
const MILESTONES = [
  { key: 'planning', label: 'Project planning', short: 'Planning', percent: 0, detail: 'No technical milestone confirmed yet.' },
  { key: 'technical-plan', label: 'Technical plan published', short: 'Technical plan', percent: 5, detail: 'A public technical plan describes the multiplayer approach.' },
  { key: 'two-player-sync', label: 'Two players connect and sync', short: '2-player sync', percent: 20, detail: 'Two clients connect and see synchronized player state.' },
  { key: 'shared-world', label: 'Shared world state works', short: 'Shared world', percent: 35, detail: 'Players share world state, such as movement or an interaction.' },
  { key: 'ten-player', label: '10+ simultaneous players', short: '10+ players', percent: 50, detail: 'At least ten players share one session at the same time.' },
  { key: 'playable-loop', label: 'Core gameplay loop is playable', short: 'Playable loop', percent: 65, detail: 'A repeatable multiplayer activity works from start to finish.' },
  { key: 'public-playtest', label: 'Open public playtest', short: 'Public test', percent: 80, detail: 'Anyone can join a documented public test without a private invite.' },
  { key: 'stable-public', label: 'Stable public sessions', short: 'Stable sessions', percent: 90, detail: 'Public sessions remain usable through a sustained test.' },
  { key: 'release', label: 'Public release', short: 'Public release', percent: 100, detail: 'A documented public release is available to players.' },
];
const MILESTONE_BY_KEY = new Map(MILESTONES.map((milestone) => [milestone.key, milestone]));

const state = {
  projects: [],
  status: 'all',
  query: '',
  sort: 'updated',
};
let xWidgetsPromise;

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function projectIsValid(project) {
  return isRecord(project)
    && typeof project.id === 'string'
    && typeof project.name === 'string'
    && typeof project.description === 'string'
    && typeof project.category === 'string'
    && Object.hasOwn(STATUS_LABELS, project.status)
    && MILESTONE_BY_KEY.has(project.milestone)
    && (project.evidence === undefined || !project.evidence || safeUrl(project.evidence))
    && (MILESTONE_BY_KEY.get(project.milestone).percent === 0 || safeUrl(project.evidence))
    && Array.isArray(project.platforms)
    && project.platforms.every((platform) => typeof platform === 'string')
    && typeof project.updatedAt === 'string'
    && isRecord(project.links)
    && safeUrl(project.links.source)
    && (!project.links.community || safeUrl(project.links.community));
}

function safeUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function dateLabel(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Date not provided';
  return `Updated ${new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(date)}`;
}

function statusLabel(status) {
  return STATUS_LABELS[status] || 'Status unknown';
}

function createLink(label, href, className = '') {
  const url = safeUrl(href);
  if (!url) return null;
  const link = document.createElement('a');
  link.className = className;
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = label;
  return link;
}

function projectCard(project) {
  const article = document.createElement('article');
  article.className = 'project-card';
  const meta = document.createElement('div');
  meta.className = 'card-meta';

  const category = document.createElement('span');
  category.className = 'category-tag';
  category.textContent = project.category;

  const status = document.createElement('span');
  status.className = `status-tag status-${project.status}`;
  status.textContent = statusLabel(project.status);
  meta.append(category, status);
  article.append(meta);

  const title = document.createElement('h3');
  title.className = 'project-title';
  title.textContent = project.name;

  const description = document.createElement('p');
  description.className = 'project-description';
  description.textContent = project.description;
  article.append(title, description);

  const milestone = MILESTONE_BY_KEY.get(project.milestone);
  const progress = document.createElement('div');
  progress.className = 'project-progress';
  const progressHead = document.createElement('div');
  progressHead.className = 'project-progress-head';
  const progressLabel = document.createElement('span');
  progressLabel.className = 'project-progress-label';
  progressLabel.textContent = milestone.label;
  const progressValue = document.createElement('span');
  progressValue.className = 'project-progress-value';
  progressValue.textContent = `${milestone.percent}%`;
  progressHead.append(progressLabel, progressValue);
  const progressTrack = document.createElement('div');
  progressTrack.className = 'progress-track project-track';
  progressTrack.setAttribute('role', 'progressbar');
  progressTrack.setAttribute('aria-label', `${project.name} multiplayer progress`);
  progressTrack.setAttribute('aria-valuemin', '0');
  progressTrack.setAttribute('aria-valuemax', '100');
  progressTrack.setAttribute('aria-valuenow', String(milestone.percent));
  progressTrack.setAttribute('aria-valuetext', `${milestone.label}: ${milestone.percent} percent. ${milestone.detail}`);
  const progressFill = document.createElement('span');
  progressFill.className = 'progress-fill project-fill';
  progressFill.style.width = `${milestone.percent}%`;
  const progressMarker = document.createElement('span');
  progressMarker.className = 'progress-marker project-marker';
  progressMarker.style.left = `${milestone.percent}%`;
  progressTrack.append(progressFill, progressMarker);
  const milestoneNote = document.createElement('p');
  milestoneNote.className = 'project-milestone-note';
  milestoneNote.textContent = milestone.detail;
  progress.append(progressHead, progressTrack, milestoneNote);
  article.append(progress);

  if (project.platforms.length) {
    const platforms = document.createElement('div');
    platforms.className = 'project-platforms';
    for (const platform of project.platforms) {
      const tag = document.createElement('span');
      tag.className = 'platform-tag';
      tag.textContent = platform;
      platforms.append(tag);
    }
    article.append(platforms);
  }

  const bottom = document.createElement('div');
  bottom.className = 'card-bottom';
  const updated = document.createElement('time');
  updated.className = 'updated-time';
  updated.dateTime = project.updatedAt;
  updated.textContent = dateLabel(project.updatedAt);
  bottom.append(updated);

  const links = document.createElement('div');
  links.className = 'card-links';
  const source = createLink('Source', project.links.source, 'source-link');
  const community = createLink('Community', project.links.community);
  const evidence = createLink('Milestone evidence', project.evidence, 'evidence-link');
  if (source) links.append(source);
  if (evidence) links.append(evidence);
  if (community) links.append(community);

  bottom.append(links);
  article.append(bottom);
  return article;
}

function visibleProjects() {
  const projects = state.projects;
  const query = state.query.trim().toLocaleLowerCase();
  const filtered = projects.filter((project) => {
    const statusMatches = state.status === 'all'
      || (state.status === 'active' && ACTIVE_STATUSES.has(project.status))
      || (state.status === 'research' && ['research', 'concept'].includes(project.status))
      || project.status === state.status;
    const searchMatches = !query
      || `${project.name} ${project.description} ${project.category} ${project.platforms.join(' ')}`.toLocaleLowerCase().includes(query);
    return statusMatches && searchMatches;
  });
  return filtered.sort((a, b) => {
    if (state.sort === 'name') return a.name.localeCompare(b.name);
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  });
}

function renderStats() {
  const projects = state.projects;
  $('#project-count').textContent = String(projects.length).padStart(2, '0');
  $('#active-count').textContent = String(projects.filter((project) => ACTIVE_STATUSES.has(project.status)).length).padStart(2, '0');
  $('#type-count').textContent = String(new Set(projects.map((project) => project.category)).size).padStart(2, '0');
  $('#all-filter-count').textContent = String(projects.length);
  const updatedAt = $('#updated-at');
  updatedAt.textContent = projects.length ? 'SOURCES ON FILE' : 'AWAITING VERIFIED LISTINGS';
  renderOverallProgress(projects);
}

function renderOverallProgress(projects) {
  const leader = projects
    .map((project) => ({ project, milestone: MILESTONE_BY_KEY.get(project.milestone) }))
    .filter((entry) => entry.milestone)
    .sort((a, b) => b.milestone.percent - a.milestone.percent || a.project.name.localeCompare(b.project.name))[0];
  const milestone = leader?.milestone || MILESTONES[0];
  const percent = milestone.percent;
  $('#overall-score').textContent = String(percent).padStart(2, '0');
  $('#overall-stage').textContent = milestone.short;
  $('#overall-next').textContent = MILESTONES.find((candidate) => candidate.percent > percent)?.label || 'Public release reached';
  $('#overall-leader').textContent = leader
    ? `Closest tracked project: ${leader.project.name}.`
    : 'Waiting for the first source-backed project milestone.';
  $('#overall-fill').style.width = `${percent}%`;
  $('#overall-marker').style.left = `${percent}%`;
  $('#overall-track').setAttribute('aria-valuenow', String(percent));
  $('#overall-track').setAttribute('aria-valuetext', leader
    ? `${leader.project.name}: ${milestone.label}, ${percent} percent.`
    : 'No verified milestone yet: 0 percent.');
  renderProjectBubbles(projects);
}

function renderProjectBubbles(projects) {
  const layer = $('#project-bubbles');
  layer.replaceChildren();

  for (const project of projects) {
    const milestone = MILESTONE_BY_KEY.get(project.milestone);
    if (!milestone) continue;

    const bubble = document.createElement('a');
    bubble.className = `project-bubble${milestone.percent <= 25 ? ' is-edge-left' : milestone.percent >= 75 ? ' is-edge-right' : ''}`;
    bubble.href = safeUrl(project.evidence) || safeUrl(project.links.source);
    bubble.target = '_blank';
    bubble.rel = 'noopener noreferrer';
    bubble.style.left = `${milestone.percent}%`;
    bubble.setAttribute('aria-label', `${project.name}: ${milestone.label}, ${milestone.percent} percent. ${project.description} Open source evidence.`);

    const initials = project.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toLocaleUpperCase();
    const avatar = document.createElement('span');
    avatar.className = 'project-bubble-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = initials;

    const label = document.createElement('span');
    label.className = 'project-bubble-label';
    label.setAttribute('aria-hidden', 'true');
    label.textContent = `${project.name} · ${milestone.percent}%`;

    const tooltip = document.createElement('span');
    tooltip.className = 'project-bubble-tooltip';
    tooltip.setAttribute('role', 'tooltip');
    const title = document.createElement('strong');
    title.textContent = `${project.name} · ${milestone.percent}%`;
    const detail = document.createElement('span');
    detail.textContent = `${milestone.label} · ${statusLabel(project.status)}`;
    const description = document.createElement('span');
    description.textContent = project.description;
    const source = document.createElement('span');
    source.className = 'project-bubble-source';
    source.textContent = 'View source evidence ↗';
    tooltip.append(title, detail, description, source);
    bubble.append(avatar, label, tooltip);
    layer.append(bubble);
  }
}

function renderProjectNews(projects) {
  const list = $('#project-news-list');
  list.replaceChildren();
  const updates = [...projects].sort((a, b) => {
    const timeDifference = Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    return Number.isNaN(timeDifference) ? a.name.localeCompare(b.name) : timeDifference;
  });

  if (!updates.length) {
    const empty = document.createElement('p');
    empty.className = 'project-news-empty';
    empty.textContent = 'No verified project updates yet. Updates will appear here as source-backed projects are added.';
    list.append(empty);
    return;
  }

  for (const project of updates.slice(0, 12)) {
    const milestone = MILESTONE_BY_KEY.get(project.milestone);
    const item = document.createElement('a');
    item.className = 'project-news-item';
    item.href = safeUrl(project.links.source);
    item.target = '_blank';
    item.rel = 'noopener noreferrer';

    const date = document.createElement('time');
    date.dateTime = project.updatedAt;
    const updatedTime = Date.parse(project.updatedAt);
    date.textContent = Number.isFinite(updatedTime)
      ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(updatedTime)
      : 'Date unknown';

    const copy = document.createElement('span');
    copy.className = 'project-news-copy';
    const title = document.createElement('strong');
    title.textContent = `${project.name} · ${milestone.short}`;
    const summary = document.createElement('span');
    summary.textContent = project.description;
    copy.append(title, summary);

    item.append(date, copy);
    list.append(item);
  }
}

function emptyState() {
  const box = document.createElement('div');
  box.className = 'empty-state';
  const icon = document.createElement('span');
  icon.className = 'empty-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = 'VI';
  const title = document.createElement('h3');
  const copy = document.createElement('p');
  box.append(icon, title, copy);

  if (state.query || state.status !== 'all') {
    title.textContent = 'No projects match those filters.';
    copy.textContent = 'Try a different search or show all project statuses.';
    return box;
  }

  title.textContent = 'The directory is being built.';
  copy.textContent = 'No verified public multiplayer projects are listed yet. Entries will appear here when there’s a public source to check.';
  return box;
}

function renderProjects() {
  const grid = $('#project-grid');
  grid.replaceChildren();
  const projects = visibleProjects();

  if (projects.length) {
    for (const project of projects) grid.append(projectCard(project));
  } else {
    grid.append(emptyState());
  }
  $('#results-line').textContent = `${projects.length} ${projects.length === 1 ? 'project' : 'projects'} shown`;
}

function render() {
  renderStats();
  renderProjects();
  renderProjectNews(state.projects);
}

async function loadPinnedMessage() {
  const response = await fetch('data/pinned-message.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error(`Could not load the pinned message (HTTP ${response.status}).`);
  const message = await response.json();
  if (!isRecord(message) || typeof message.label !== 'string') {
    throw new Error('The pinned message has an invalid format.');
  }

  $('#pinned-label').textContent = typeof message.label === 'string' ? message.label : 'PINNED MESSAGE';
  if (message.format === 'tweet') {
    const tweetUrl = safeUrl(message.tweetUrl);
    const parsedUrl = tweetUrl ? new URL(tweetUrl) : null;
    const tweetMatch = parsedUrl
      && ['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com'].includes(parsedUrl.hostname)
      && parsedUrl.pathname.match(/^\/[^/]+\/status\/(\d+)\/?$/);
    if (!tweetMatch) throw new Error('The pinned tweet URL is invalid.');

    $('#pinned-content').hidden = true;
    const tweetContainer = $('#pinned-tweet');
    tweetContainer.hidden = false;
    const fallback = document.createElement('a');
    fallback.className = 'pinned-tweet-fallback';
    fallback.href = tweetUrl;
    fallback.target = '_blank';
    fallback.rel = 'noopener noreferrer';
    fallback.textContent = 'View this pinned post on X ↗';
    tweetContainer.replaceChildren(fallback);

    try {
      await loadXWidgets();
      const embed = await window.twttr.widgets.createTweet(tweetMatch[1], tweetContainer, {
        theme: 'dark',
        dnt: true,
        align: 'center',
      });
      if (!embed) throw new Error('X did not return an embed for this post.');
      tweetContainer.classList.add('has-embed');
      fallback.hidden = true;
    } catch (error) {
      console.error('Could not embed the pinned X post.', error);
      const notice = document.createElement('p');
      notice.className = 'pinned-tweet-error';
      notice.textContent = 'The embedded post could not be loaded.';
      tweetContainer.prepend(notice);
    }
    return;
  }

  if (message.format !== undefined && message.format !== 'message') {
    throw new Error('The pinned message format is not supported.');
  }
  if (typeof message.author !== 'string'
    || typeof message.title !== 'string'
    || !Array.isArray(message.paragraphs)
    || !message.paragraphs.every((paragraph) => typeof paragraph === 'string')) {
    throw new Error('The pinned message has an invalid format.');
  }
  $('#pinned-content').hidden = false;
  $('#pinned-tweet').hidden = true;
  $('#pinned-avatar').textContent = typeof message.avatar === 'string' ? message.avatar.slice(0, 3) : 'MP';
  $('#pinned-author').textContent = message.author;
  $('#pinned-badge').textContent = typeof message.badge === 'string' ? message.badge : 'TRACKER NOTE';
  $('#pinned-title').textContent = message.title;
  const body = $('#pinned-body');
  body.replaceChildren();
  for (const paragraph of message.paragraphs) {
    const element = document.createElement('p');
    element.textContent = paragraph;
    body.append(element);
  }

  const link = $('#pinned-link');
  const href = typeof message.link?.href === 'string'
    ? (message.link.href.startsWith('#') ? message.link.href : safeUrl(message.link.href))
    : null;
  if (href && typeof message.link.label === 'string') {
    link.href = href;
    link.textContent = message.link.label;
    link.hidden = false;
  } else {
    link.hidden = true;
  }

  if (typeof message.updatedAt === 'string' && Number.isFinite(Date.parse(message.updatedAt))) {
    const date = new Date(message.updatedAt);
    $('#pinned-time').dateTime = date.toISOString();
    $('#pinned-time').textContent = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date);
    $('#pinned-time').hidden = false;
  } else {
    $('#pinned-time').hidden = true;
  }
}

function loadXWidgets() {
  if (window.twttr?.widgets?.createTweet) return Promise.resolve(window.twttr);
  if (xWidgetsPromise) return xWidgetsPromise;

  xWidgetsPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://platform.x.com/widgets.js';
    script.async = true;
    script.onload = () => {
      if (window.twttr?.widgets?.createTweet) resolve(window.twttr);
      else reject(new Error('X widgets loaded without the tweet embed API.'));
    };
    script.onerror = () => reject(new Error('Could not load X widgets.'));
    document.head.append(script);
  });
  return xWidgetsPromise;
}

function bindEvents() {
  $$('.filter-button').forEach((button) => {
    button.addEventListener('click', () => {
      state.status = button.dataset.statusFilter;
      $$('.filter-button').forEach((filter) => {
        const selected = filter === button;
        filter.classList.toggle('is-selected', selected);
        filter.setAttribute('aria-pressed', String(selected));
      });
      renderProjects();
    });
  });

  $('#search').addEventListener('input', (event) => {
    state.query = event.target.value;
    renderProjects();
  });
  $('#sort').addEventListener('change', (event) => {
    state.sort = event.target.value;
    renderProjects();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey
      && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
      event.preventDefault();
      $('#search').focus();
    }
  });
}

async function main() {
  bindEvents();
  loadPinnedMessage().catch((error) => console.error('Could not load the pinned message.', error));
  const response = await fetch('data/projects.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error(`Could not load the project directory (HTTP ${response.status}).`);
  const data = await response.json();
  if (!isRecord(data) || !Array.isArray(data.projects) || !data.projects.every(projectIsValid)) {
    throw new Error('The project directory data has an invalid format.');
  }
  state.projects = data.projects;
  render();
}

main().catch((error) => {
  console.error(error);
  $('#updated-at').textContent = 'DIRECTORY ERROR';
  $('#results-line').textContent = error.message;
  $('#project-grid').replaceChildren();
  const message = document.createElement('div');
  message.className = 'empty-state';
  const title = document.createElement('h3');
  title.textContent = 'Project data could not be loaded.';
  const detail = document.createElement('p');
  detail.textContent = 'Please refresh the page, or contact the site maintainer if this continues.';
  message.append(title, detail);
  $('#project-grid').append(message);
});
