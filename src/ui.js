import { CHAIN_ORDER, CHAINS } from './chains.js';
import { icon } from './icons.js';
import { ALL_KINDS, KINDS, amountText, short } from './model.js';

export const escape = value => String(value ?? '').replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

export const GITHUB = 'https://github.com/larsberge/evm-wallet-graph';

export function shell() {
  const options = CHAIN_ORDER.map(id => `<option value="${id}">${CHAINS[id].name}${CHAINS[id].key ? ' · API settings' : ''}</option>`).join('');
  return `
    <header class="topbar">
      <div class="frame bar-inner">
        <a class="brand" href="/" aria-label="Wallet Graph home"><img src="/mark.svg" alt="" width="32" height="32"><span>Wallet<span class="brand-accent">Graph</span></span></a>
        <div class="bar-right">
          <span class="local-status"><i></i> Local app</span>
          <a class="github" href="${GITHUB}" target="_blank" rel="noopener noreferrer">${icon('github')} GitHub ${icon('arrow-up-right')}</a>
        </div>
      </div>
    </header>
    <main class="frame">
      <section class="intro">
        <h1>Trace wallet activity<span class="dot">.</span></h1>
        <p>Map the wallets, contracts and transfers connected to any EVM address.</p>
      </section>
      <form class="search-panel" id="search-form" novalidate>
        <label class="address-field">
          ${icon('search')}<span class="sr-only">EVM address</span>
          <input id="address" placeholder="Enter an EVM address (0x…)" maxlength="44" autocomplete="off" spellcheck="false">
        </label>
        <label class="chain-field">
          <span class="network-diamond" id="network-diamond" aria-hidden="true"></span>
          <span class="sr-only">Network</span>
          <select id="chain">${options}</select>
        </label>
        <button class="primary" type="submit">Explore address ${icon('arrow-right')}</button>
      </form>
      <div class="search-meta">
        <span id="search-hint">Read-only · No wallet connection required</span>
        <button class="text-button" id="demo" type="button">${icon('scan-line')} View demo</button>
      </div>
      <section class="workspace" aria-label="Wallet explorer">
        <div class="graph-panel">
          <header class="graph-header">
            <div class="graph-heading">
              <div class="panel-icon">${icon('waypoints')}</div>
              <div><h2>Connection map</h2><p id="graph-count"></p></div>
            </div>
            <div class="control-row">
              <label class="graph-control"><span>Depth</span><select id="depth" aria-label="Connection depth">
                <option value="1">1 hop</option><option value="2">2 hops</option><option value="3">3 hops</option>
              </select></label>
              <label class="graph-control"><span>Peers</span><select id="limit" aria-label="Maximum connected nodes">
                <option value="8">8</option><option value="12">12</option><option value="24">24</option><option value="50">50</option><option value="100">100</option>
              </select></label>
            </div>
          </header>
          <div class="filter-row" role="group" aria-label="Activity filters">
            <button type="button" class="filter" data-kind="all" aria-pressed="true">All activity</button>
            ${ALL_KINDS.map(kind => `<button type="button" class="filter" data-kind="${kind}" aria-pressed="false"><i class="kind-${kind}"></i>${KINDS[kind].label}</button>`).join('')}
          </div>
          <div class="canvas">
            <svg id="graph" role="group" aria-label="Interactive directed graph of wallets and contracts"></svg>
            <div class="map-mode" id="map-mode"></div>
            <div class="map-buttons" aria-label="Map controls">
              <button type="button" id="zoom-in" title="Zoom in" aria-label="Zoom in">${icon('plus')}</button>
              <button type="button" id="zoom-out" title="Zoom out" aria-label="Zoom out">${icon('minus')}</button>
              <button type="button" id="fit" title="Fit graph" aria-label="Fit graph">${icon('focus')}</button>
            </div>
            <div id="map-note" class="map-note" aria-live="polite"></div>
          </div>
          <footer class="graph-footer">
            <div class="legend"><span><i class="legend-root"></i> Root address</span><span><i class="legend-wallet"></i> Wallet</span><span><i class="legend-contract"></i> Contract</span></div>
            <span class="graph-tip">Drag a node · Scroll to zoom</span>
          </footer>
        </div>
        <aside class="details-panel" aria-label="Selection and activity">
          <div id="details"></div>
        </aside>
      </section>
      <footer class="page-footer"><span>Wallet Graph <span class="dot">/</span> EVM address explorer</span><span>Live data from <a href="https://www.blockscout.com/" target="_blank" rel="noopener noreferrer">Blockscout ${icon('arrow-up-right')}</a></span></footer>
    </main>`;
}

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });
export function eventRow(event, session, showId) {
  const { kind, status, from, to, amounts, method, timestamp, block, hash } = event;
  const direction = from.id === to.id ? 'Self' : showId === to.id ? 'Incoming' : showId === from.id ? 'Outgoing' : 'Directed';
  const other = showId === to.id ? from : to;
  const counterparty = showId ? other.label || short(other.id) : `${short(from.id)} → ${short(to.id)}`;
  const displayedAmounts = amounts.map(amountText).filter(Boolean);
  const spend = displayedAmounts[0] ?? (method ? method : '');
  const date = timestamp ? dateFormat.format(new Date(timestamp)) : block ? `Block ${block.toLocaleString('en')}` : 'Date unavailable';
  const destination = session.demo ? '' : `${CHAINS[session.chain].explorer}/tx/${hash}`;
  return `<details class="event">
    <summary class="event-summary">
      <span class="event-icon kind-${kind}">${icon(direction === 'Incoming' ? 'arrow-down-left' : 'arrow-up-right')}</span>
      <span class="event-main"><b>${KINDS[kind].title}</b><span title="${escape(counterparty)}">${escape(counterparty)}</span></span>
      <span class="event-amount"><b title="${escape(spend)}">${escape(spend)}${displayedAmounts.length > 1 ? ` +${displayedAmounts.length - 1}` : ''}</b><span>${status === 'failed' ? 'Failed' : status === 'pending' ? 'Pending' : direction}</span></span>
    </summary>
    <div class="event-expanded">
      <dl>
        <dt>From</dt><dd class="mono wrap">${escape(from.id)}</dd>
        <dt>To</dt><dd class="mono wrap">${escape(to.id)}</dd>
        <dt>Time</dt><dd>${escape(date)}</dd>
        <dt>Status</dt><dd>${escape(status)}${status === 'failed' && displayedAmounts.length ? ' · attempted value' : ''}</dd>
        ${method ? `<dt>Method</dt><dd class="wrap">${escape(method)}</dd>` : ''}
        ${displayedAmounts.length ? `<dt>Value</dt><dd class="wrap">${amounts.filter(amount => amountText(amount)).map(amount =>
          `<div>${escape(amountText(amount))}${!session.demo && amount.asset ? ` <a href="${CHAINS[session.chain].explorer}/token/${amount.asset}" target="_blank" rel="noopener noreferrer">Asset ${icon('arrow-up-right')}</a>` : ''}</div>`).join('')}</dd>` : ''}
      </dl>
      ${destination ? `<a href="${destination}" target="_blank" rel="noopener noreferrer">View transaction ${icon('arrow-up-right')}</a>` : ''}
    </div>
  </details>`;
}
