import { CHAIN_ORDER, CHAINS } from './chains.js';
import { icon } from './icons.js';
import { ALL_KINDS, KINDS, amountText, formatUnits, short } from './model.js';

export const escape = value => String(value ?? '').replace(/[&<>"']/g, character =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

const GITHUB = 'https://github.com/larsberge/evm-wallet-graph';

export function shell() {
  const options = CHAIN_ORDER.map(id => `<option value="${id}">${CHAINS[id].name}${CHAINS[id].key ? ' · API settings' : ''}</option>`).join('');
  return `
    <header class="masthead frame">
      <h1><a class="brand" href="/"><img src="/mark.svg" alt="" width="42" height="42">Wallet Graph</a></h1>
      <div class="masthead-meta">
        <p>EVM address explorer</p>
        <a class="github" href="${GITHUB}" target="_blank" rel="noopener noreferrer">GitHub ${icon('arrow-up-right')}</a>
      </div>
    </header>
    <main class="frame">
      <form class="search-panel" id="search-form" novalidate>
        <div class="address-field">
          <label class="field-label" for="address">EVM address</label>
          <input id="address" placeholder="0x… wallet or contract" aria-describedby="search-hint" maxlength="44" autocomplete="off" spellcheck="false">
        </div>
        <div class="search-actions">
          <div class="chain-field">
            <label class="field-label" for="chain">Network</label>
            <div class="network-picker">
              <span class="network-diamond" id="network-diamond" aria-hidden="true"></span>
              <select id="chain">${options}</select>
            </div>
          </div>
          <button class="primary" type="submit">Explore address ${icon('arrow-right')}</button>
        </div>
        <div class="search-meta">
          <span id="search-hint" role="status">Read-only · No wallet connection required</span>
          <button class="text-button" id="demo" type="button">View demo ${icon('arrow-right')}</button>
        </div>
      </form>
      <section class="workspace" aria-label="Wallet explorer">
        <div class="graph-panel">
          <header class="graph-header" id="connection-map" tabindex="-1">
            <h2>Connection map</h2>
            <p id="graph-count"><span id="address-count"></span> <span id="connection-count"></span></p>
          </header>
          <div class="graph-tools">
            <div class="filter-row" role="group" aria-label="Activity filters">
              <button type="button" class="filter" data-kind="all" aria-pressed="true">All activity</button>
              ${ALL_KINDS.map(kind => `<button type="button" class="filter" data-kind="${kind}" aria-pressed="false"><i class="kind-${kind}"></i>${KINDS[kind].label}</button>`).join('')}
            </div>
            <div class="control-row">
              <label class="graph-control"><span>Depth</span><select id="depth" aria-label="Connection depth">
                <option value="1">1 hop</option><option value="2">2 hops</option><option value="3">3 hops</option>
              </select></label>
              <label class="graph-control"><span>Peers</span><select id="limit" aria-label="Maximum connected nodes">
                <option value="8">8</option><option value="12">12</option><option value="24">24</option><option value="50">50</option><option value="100">100</option>
              </select></label>
              <a class="jump-link text-button" href="#selection">Activity ${icon('arrow-down')}</a>
            </div>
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
            <span class="graph-tip"><span class="mouse-tip">Drag a node · Scroll to zoom</span><span class="touch-tip">Drag a node · Pinch to zoom</span></span>
          </footer>
        </div>
        <aside class="details-panel" id="selection" aria-label="Selection and activity" tabindex="-1">
          <a class="jump-link text-button" href="#connection-map">Map ${icon('arrow-up')}</a>
          <div id="details"></div>
        </aside>
      </section>
      <footer class="page-footer"><span>Open source · MIT license</span><span>Live data from <a href="https://www.blockscout.com/" target="_blank" rel="noopener noreferrer">Blockscout ${icon('arrow-up-right')}</a></span></footer>
    </main>`;
}

function party(address) {
  return `${address.label ? `<span class="party-name">${escape(address.label)}</span>` : ''}<span class="mono">${escape(address.id)}</span>`;
}

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });
export function eventRow(event, session, showId) {
  const { kind, status, from, to, amounts, method, timestamp, block, hash } = event;
  const direction = from.id === to.id ? 'Self' : showId === to.id ? 'Incoming' : showId === from.id ? 'Outgoing' : 'Directed';
  const other = showId === to.id ? from : to;
  const counterparty = showId ? other.label || short(other.id) : `${short(from.id)} → ${short(to.id)}`;
  const displayedAmounts = amounts.filter(amount => amountText(amount));
  const leading = displayedAmounts[0];
  const unit = leading ? [leading.symbol, leading.tokenId != null ? '#' + leading.tokenId : ''].filter(Boolean).join(' ') : '';
  const spend = leading ? amountText(leading) : method || '';
  const remainder = displayedAmounts.length > 1 ? `<span class="amount-extra">+${displayedAmounts.length - 1}</span>` : '';
  const summaryValue = leading
    ? `<span class="amount-number">${escape(formatUnits(leading.raw, leading.decimals))}</span> <span class="amount-unit">${escape(unit)}</span>${remainder}`
    : `<span class="amount-number">${escape(spend)}</span>`;
  const date = timestamp ? dateFormat.format(new Date(timestamp)) : block ? `Block ${block.toLocaleString('en')}` : 'Date unavailable';
  const destination = session.demo ? '' : `${CHAINS[session.chain].explorer}/tx/${hash}`;
  return `<details class="event">
    <summary class="event-summary">
      <span class="event-icon kind-${kind}" aria-hidden="true">${icon(direction === 'Incoming' ? 'arrow-down-left' : 'arrow-up-right')}</span>
      <span class="event-main"><b>${KINDS[kind].title}</b><span title="${escape(counterparty)}">${escape(counterparty)}</span></span>
      <span class="event-amount"><b class="summary-value" title="${escape(spend)}">${summaryValue}</b><span class="event-status" data-status="${escape(status)}">${status === 'failed' ? 'Failed' : status === 'pending' ? 'Pending' : direction}</span></span>
      <span class="event-disclosure" aria-hidden="true">${icon('chevron-down')}</span>
    </summary>
    <div class="event-expanded">
      <dl>
        <dt>From</dt><dd class="wrap">${party(from)}</dd>
        <dt>To</dt><dd class="wrap">${party(to)}</dd>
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
