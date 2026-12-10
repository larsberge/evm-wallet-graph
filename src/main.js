import './style.css';
import { ADDRESS, CHAINS, FEEDS, ZERO } from './chains.js';
import { makeDemo } from './demo.js';
import { GraphView } from './graph.js';
import { icon } from './icons.js';
import { ALL_KINDS, KINDS, addEvents, addressLoad, buildGraph, latestFirst, newSession, short } from './model.js';
import { escape, eventRow, shell } from './ui.js';

document.querySelector('#app').innerHTML = shell();

const $ = selector => document.querySelector(selector);
const form = $('#search-form');
const input = $('#address');
const chainInput = $('#chain');
const depthInput = $('#depth');
const limitInput = $('#limit');
const details = $('#details');
const graph = new GraphView($('#graph'), selectNode, selectEdge);
const FEED_LABEL = { transactions: 'Transactions', 'internal-transactions': 'Internal traces', 'token-transfers': 'Token transfers' };
const AUTOMATIC_PER_HOP = 3;
let session;
let selection;
let activeKind = 'all';
let map;
let pageSize = 14;
let abortSession;
let followingHistory;
let fetchingDepth;
let copyTimer;

function chosenKinds() {
  return new Set(activeKind === 'all' ? ALL_KINDS : [activeKind]);
}

function selectNode(id) {
  selection = { node: id };
  pageSize = 14;
  renderDetails();
  graph.highlight(id, null);
}

function selectEdge(id) {
  selection = { edge: id };
  pageSize = 14;
  renderDetails();
  graph.highlight(null, id);
}

function refresh(reset = false) {
  const depth = Number(depthInput.value);
  const limit = Number(limitInput.value);
  map = buildGraph(session, { depth, limit, kinds: chosenKinds() });
  if (selection.edge && !map.edges.some(edge => edge.id === selection.edge)) selection = { node: session.root };
  if (selection.node && !map.nodes.some(node => node.id === selection.node)) selection = { node: session.root };
  graph.update(map, reset);
  graph.highlight(selection.node, selection.edge);
  $('#address-count').textContent = `${map.nodes.length} ${map.nodes.length === 1 ? 'address' : 'addresses'}`;
  $('#connection-count').textContent = `${map.edges.length} ${map.edges.length === 1 ? 'connection' : 'connections'}`;
  $('#map-mode').innerHTML = `<i></i>${session.demo ? 'Demo data' : escape(CHAINS[session.chain].name)}`;
  const rootLoad = session.addressLoads.get(session.root);
  const errors = [...Object.values(rootLoad?.feeds ?? {})].filter(feed => feed.error).length;
  $('#map-note').textContent = rootLoad?.busy && !session.events.size ? 'Looking up address history…'
    : fetchingDepth?.session === session ? 'Looking up connected wallets…'
    : map.hidden ? `${map.hidden} connected ${map.hidden === 1 ? 'address' : 'addresses'} outside the node limit`
    : errors === FEEDS.length && !session.events.size ? 'History unavailable. Retry from Address details.'
    : !session.events.size ? 'No indexed activity returned.'
    : !map.edges.length ? 'No connections match these filters.' : '';
  renderDetails();
}

function describeAddress(address) {
  if (address.id === ZERO) return 'Zero address';
  const type = address.type === 'contract' ? 'Smart contract' : address.type === 'account' ? 'Wallet' : 'Address';
  return address.id === session.root ? `Root address · ${type}` : type;
}

function renderDetails() {
  const edge = selection.edge ? map.edges.find(item => item.id === selection.edge) : null;
  const id = selection.node;
  const address = session.nodes.get(id);
  const back = (edge || id !== session.root)
    ? '<button class="text-button root-link" data-action="root" type="button">Back to root</button>' : '';
  const explorer = session.demo || !id ? '' : `<a class="icon-button" href="${CHAINS[session.chain].explorer}/address/${id}" title="Open in explorer" aria-label="Open in explorer" target="_blank" rel="noopener noreferrer">${icon('arrow-up-right')}</a>`;
  const titles = edge
    ? `<div class="detail-caption">Connection</div><h3>${escape(session.nodes.get(edge.source)?.label || short(edge.source))} <span>→</span> ${escape(session.nodes.get(edge.target)?.label || short(edge.target))}</h3><div class="connection-kind"><i class="kind-${edge.kind}"></i>${KINDS[edge.kind].title}</div>`
    : `<div class="detail-caption">${escape(describeAddress(address))}</div>
      <div class="selection-title">
        <h3>${escape(address.label || short(id))}</h3>
        <div class="address-actions"><button class="icon-button" title="Copy address" aria-label="Copy address" type="button" data-action="copy">${icon('copy')}</button>${explorer}</div>
      </div>
      <code class="address-value">${id}</code>`;
  const feeds = id ? session.addressLoads.get(id)?.feeds : null;
  const load = id ? session.addressLoads.get(id) : null;
  const available = !!feeds && FEEDS.some(feed => feeds[feed].next && !feeds[feed].error);
  const needsRetry = !!feeds && FEEDS.some(feed => feeds[feed].error);
  const notStarted = !feeds || FEEDS.every(feed => feeds[feed].next === undefined);
  const following = followingHistory?.session === session;
  const running = following && followingHistory.address === id;
  const historyControls = !edge && !session.demo && id !== ZERO ? `
    <div class="history-controls">
      ${running ? `<button data-action="stop" type="button">${icon('circle-stop')} Stop loading</button>` :
        load?.busy ? '<button type="button" disabled>Loading history…</button>' :
        `${notStarted && !needsRetry ? `<button data-action="lookup" type="button">${icon('waypoints')} Explore links</button>` : ''}
        ${available ? `<button data-action="older" type="button">${icon('arrow-down-to-line')} Load older</button>${following ? '' : '<button data-action="all" type="button">Load all</button>'}` : ''}
        ${needsRetry ? '<button data-action="retry" type="button">Retry failed feeds</button>' : ''}`}
      ${feeds && !available && !needsRetry && !notStarted && !load.busy ? '<span>Indexed history loaded</span>' : ''}
      ${id !== session.root ? '<button data-action="recenter" type="button">Set as root</button>' : ''}
    </div>` : '';
  const issues = feeds ? FEEDS.map(feed => {
    const { error, skipped } = feeds[feed];
    if (!error && !skipped) return '';
    return `<li><b>${FEED_LABEL[feed]}</b> · ${escape(error || `${skipped} record(s) without usable transaction or address data`)}</li>`;
  }).filter(Boolean) : [];
  const kinds = chosenKinds();
  const events = edge?.events ?? [...session.events.values()].filter(event =>
    kinds.has(event.kind) && (event.from.id === id || event.to.id === id)).sort(latestFirst);
  const previousList = details.querySelector('.activity-list');
  const listKey = [session.chain, session.root, edge?.id ?? id, activeKind].join('/');
  const scrollTop = previousList?.dataset.selection === listKey ? previousList.scrollTop : 0;
  const openEvents = new Set([...details.querySelectorAll('.event-row:has(details[open])')].map(row => row.dataset.eventId));
  const activityList = events.slice(0, pageSize).map(event =>
    `<div class="event-row" data-event-id="${escape(event.id)}">${eventRow(event, session, id)}</div>`).join('');

  details.innerHTML = `
    <header class="details-heading"><h2>${edge ? 'Connection details' : 'Address details'}</h2>${back}</header>
    <div class="selection-details">${titles}${historyControls}
      ${issues.length ? `<ul class="feed-issues">${issues.join('')}</ul>` : ''}
      <span class="sr-only" id="copy-status" role="status"></span>
    </div>
    <section class="activity" aria-labelledby="activity-title">
      <header class="activity-heading"><h3 id="activity-title">${edge ? 'Connection activity' : 'Address activity'}</h3><span>${events.length} loaded</span></header>
      <div class="activity-list" data-selection="${listKey}">
        ${activityList || `<p class="empty-activity">${load?.busy ? 'Waiting for indexed activity…' : 'No activity in this selection.'}</p>`}
        ${events.length > pageSize ? '<button class="more" data-action="show" type="button">Show more loaded activity</button>' : ''}
      </div>
    </section>`;
  for (const row of details.querySelectorAll('.event-row')) {
    if (openEvents.has(row.dataset.eventId)) row.firstElementChild.open = true;
  }
  details.querySelector('.activity-list').scrollTop = scrollTop;
}

async function loadFeed(current, address, name, signal) {
  const feed = addressLoad(current, address).feeds[name];
  const cursor = feed.next;
  const params = new URLSearchParams({ address, chain: current.chain, feed: name });
  if (cursor) params.set('cursor', JSON.stringify(cursor));
  feed.error = '';
  try {
    const response = await fetch('/api/activity?' + params, { signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Request returned HTTP ${response.status}.`);
    const key = data.next && JSON.stringify(Object.entries(data.next).sort(([a], [b]) => a.localeCompare(b)));
    if (key && feed.seen.has(key)) throw new Error('The history feed entered a pagination loop.');
    if (key) feed.seen.add(key);
    feed.next = data.next;
    feed.skipped += data.skipped;
    addEvents(current, data.events);
  } catch (error) {
    if (error.name !== 'AbortError') feed.error = error.message || 'History request failed.';
  }
}

async function loadAddress(current, address, mode = 'older') {
  if (current.demo || current !== session || address === ZERO) return;
  const load = addressLoad(current, address);
  if (load.busy) return;
  const tasks = FEEDS.filter(name => {
    const feed = load.feeds[name];
    return mode === 'retry' ? feed.error : feed.next !== null && !feed.error;
  });
  if (!tasks.length) return;
  const signal = abortSession.signal;
  load.busy = true;
  refresh();
  let first = !current.events.size;
  try {
    await Promise.all(tasks.map(async name => {
      await loadFeed(current, address, name, signal);
      if (current !== session) return;
      const fit = first && current.events.size > 0;
      if (fit) first = false;
      refresh(fit);
    }));
  } finally {
    load.busy = false;
    if (current === session) refresh();
  }
}

async function expandDepth(current) {
  if (current.demo || fetchingDepth?.session === current || Number(depthInput.value) < 2) return;
  const job = { session: current };
  fetchingDepth = job;
  refresh();
  try {
    const candidates = hop => buildGraph(current, { depth: hop, limit: 100, kinds: new Set(ALL_KINDS) }).nodes
      .filter(node => node.hop === hop && node.type !== 'contract' && !node.zero)
      .sort((a, b) => b.degree - a.degree)
      .slice(0, AUTOMATIC_PER_HOP);
    for (let hop = 1; current === session && hop < Number(depthInput.value); hop += 1) {
      for (const node of candidates(hop)) {
        if (current !== session || hop >= Number(depthInput.value)) break;
        if (!current.addressLoads.has(node.id)) await loadAddress(current, node.id);
      }
    }
  } finally {
    if (fetchingDepth === job) fetchingDepth = null;
    if (current === session) refresh();
  }
}

async function loadAll(address) {
  if (followingHistory?.session === session || addressLoad(session, address).busy) return;
  const current = session;
  const job = { session: current, address, stop: false };
  followingHistory = job;
  const load = addressLoad(current, address);
  try {
    while (!job.stop && current === session && FEEDS.some(name => load.feeds[name].next && !load.feeds[name].error)) {
      await loadAddress(current, address);
    }
  } finally {
    if (followingHistory === job) followingHistory = null;
    if (current === session) refresh();
  }
}

function openSession(next, depth) {
  abortSession?.abort();
  abortSession = new AbortController();
  session = next;
  selection = { node: session.root };
  pageSize = 14;
  activeKind = 'all';
  depthInput.value = String(depth);
  limitInput.value = '24';
  updateFilters();
  refresh(true);
}

function updateFilters() {
  for (const button of document.querySelectorAll('[data-kind]')) {
    button.setAttribute('aria-pressed', String(button.dataset.kind === activeKind));
  }
}

function setHint() {
  $('#network-diamond').style.backgroundColor = CHAINS[chainInput.value].color;
  const hint = $('#search-hint');
  hint.textContent = CHAINS[chainInput.value].key
    ? 'This network may require a Blockscout API key or a custom endpoint.'
    : 'Read-only · No wallet connection required';
  hint.classList.remove('invalid');
  input.removeAttribute('aria-invalid');
}

async function search(address, chain) {
  const current = newSession(address, chain);
  openSession(current, 1);
  const params = new URLSearchParams({ address, chain });
  history.replaceState(null, '', '?' + params);
  await loadAddress(current, address);
  if (current === session) void expandDepth(current);
}

form.addEventListener('submit', event => {
  event.preventDefault();
  const address = input.value.trim().toLowerCase();
  if (!ADDRESS.test(address)) {
    const hint = $('#search-hint');
    hint.textContent = 'Enter a 42-character EVM address starting with 0x.';
    hint.classList.add('invalid');
    input.setAttribute('aria-invalid', 'true');
    input.focus();
    return;
  }
  if (address === ZERO) {
    const hint = $('#search-hint');
    hint.textContent = 'The zero address represents minting and burning. Enter a wallet or contract address.';
    hint.classList.add('invalid');
    input.setAttribute('aria-invalid', 'true');
    input.focus();
    return;
  }
  input.value = address;
  setHint();
  void search(address, chainInput.value);
});
input.addEventListener('input', setHint);
chainInput.addEventListener('change', setHint);
$('#demo').addEventListener('click', () => {
  history.replaceState(null, '', location.pathname);
  input.value = '';
  chainInput.value = '1';
  setHint();
  openSession(makeDemo(), 2);
});
depthInput.addEventListener('change', () => { refresh(); void expandDepth(session); });
limitInput.addEventListener('change', () => refresh());
$('.filter-row').addEventListener('click', event => {
  const button = event.target.closest('[data-kind]');
  if (!button) return;
  activeKind = button.dataset.kind === activeKind ? 'all' : button.dataset.kind;
  pageSize = 14;
  updateFilters();
  refresh();
});
$('#zoom-in').addEventListener('click', () => graph.scale(1.25));
$('#zoom-out').addEventListener('click', () => graph.scale(0.8));
$('#fit').addEventListener('click', () => graph.fit());
details.addEventListener('click', async event => {
  const button = event.target.closest('[data-action]');
  const id = selection.node;
  if (!button) return;
  switch (button.dataset.action) {
    case 'root': selectNode(session.root); break;
    case 'recenter':
      input.value = id;
      chainInput.value = String(session.chain);
      setHint();
      await search(id, chainInput.value);
      break;
    case 'lookup': {
      const hop = map.nodes.find(node => node.id === id)?.hop ?? 0;
      if (hop && hop >= Number(depthInput.value) && hop < 3) depthInput.value = String(hop + 1);
      await loadAddress(session, id);
      graph.fit();
      break;
    }
    case 'older':
      await loadAddress(session, id);
      break;
    case 'retry': await loadAddress(session, id, 'retry'); break;
    case 'all': await loadAll(id); break;
    case 'stop':
      if (followingHistory) {
        followingHistory.stop = true;
        button.textContent = 'Stopping after this page…';
        button.disabled = true;
      }
      break;
    case 'show':
      pageSize += 30;
      renderDetails();
      break;
    case 'copy': {
      const status = $('#copy-status');
      clearTimeout(copyTimer);
      try {
        await navigator.clipboard.writeText(id);
        button.textContent = 'Copied';
        status.textContent = 'Address copied.';
      } catch {
        button.textContent = 'Copy failed';
        status.textContent = 'Select the full address above and copy it manually.';
      }
      copyTimer = setTimeout(() => { button.innerHTML = icon('copy'); }, 2200);
      break;
    }
  }
});

const params = new URLSearchParams(location.search);
const initial = params.get('address')?.trim().toLowerCase();
const initialChain = params.get('chain');
if (ADDRESS.test(initial) && initial !== ZERO && Object.hasOwn(CHAINS, initialChain)) {
  input.value = initial;
  chainInput.value = initialChain;
  setHint();
  void search(initial, initialChain);
} else {
  setHint();
  openSession(makeDemo(), 2);
}
