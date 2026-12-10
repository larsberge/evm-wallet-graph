import { FEEDS, ZERO } from './chains.js';

export const KINDS = {
  native: { label: 'Native', title: 'Native transaction', color: '#b8ee7b' },
  call: { label: 'Contract calls', title: 'Contract call', color: '#b6a2ff' },
  token: { label: 'Tokens', title: 'Token transfer', color: '#68dbd7' },
  nft: { label: 'NFTs', title: 'NFT transfer', color: '#fac98c' },
  internal: { label: 'Internal', title: 'Internal trace', color: '#8faeff' },
};
export const ALL_KINDS = Object.keys(KINDS);

export function short(address) {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export function formatUnits(raw, decimals) {
  if (raw == null) return '';
  if (!decimals) return raw;
  const padded = raw.padStart(decimals + 1, '0');
  const whole = padded.slice(0, -decimals);
  const fraction = padded.slice(-decimals).replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole;
}

export function amountText(amount) {
  const value = formatUnits(amount.raw, amount.decimals);
  const unit = [amount.symbol, amount.tokenId == null ? '' : '#' + amount.tokenId].filter(Boolean).join(' ');
  return [value, unit].filter(Boolean).join(' ');
}

export function latestFirst(a, b) {
  if (a.block && b.block && a.block !== b.block) return b.block - a.block;
  return (Date.parse(b.timestamp) || 0) - (Date.parse(a.timestamp) || 0) || (b.block ?? 0) - (a.block ?? 0);
}

export function newSession(root, chain, demo = false) {
  return { root, chain, demo, addressLoads: new Map(), events: new Map(), nodes: new Map([[root, { id: root, type: 'unknown', label: null }]]) };
}

export function addressLoad(session, address) {
  if (!session.addressLoads.has(address)) {
    session.addressLoads.set(address, {
      busy: false,
      feeds: Object.fromEntries(FEEDS.map(feed => [feed, {
        next: undefined, seen: new Set(), error: '', skipped: 0,
      }])),
    });
  }
  return session.addressLoads.get(address);
}

export function addEvents(session, events) {
  for (const event of events) {
    for (const address of [event.from, event.to]) {
      const current = session.nodes.get(address.id);
      if (!current) session.nodes.set(address.id, address);
      else {
        const type = current.type === 'unknown' || address.type === 'contract' ? address.type : current.type;
        session.nodes.set(address.id, { id: address.id, type, label: address.label || current.label });
      }
    }
    session.events.set(event.id, event);
  }
}

export function buildGraph(session, { depth, limit, kinds }) {
  const events = [...session.events.values()].filter(event => kinds.has(event.kind)).sort(latestFirst);
  const adjacency = new Map();
  for (const event of events) {
    if (event.from.id === event.to.id) continue;
    for (const [source, target] of [[event.from.id, event.to.id], [event.to.id, event.from.id]]) {
      if (!adjacency.has(source)) adjacency.set(source, new Map());
      const neighbors = adjacency.get(source);
      neighbors.set(target, (neighbors.get(target) ?? 0) + 1);
    }
  }

  const root = session.root;
  const reachable = new Map([[root, 0]]);
  const queue = [root];
  for (const id of queue) {
    const hop = reachable.get(id);
    if (hop >= depth) continue;
    const neighbors = [...(adjacency.get(id) ?? [])].sort((a, b) => b[1] - a[1]);
    for (const [neighbor] of neighbors) {
      if (reachable.has(neighbor)) continue;
      reachable.set(neighbor, hop + 1);
      queue.push(neighbor);
    }
  }

  // Reserve space for each discovered hop, even if the root has many neighbors.
  const quota = Math.max(1, Math.floor(limit / depth));
  const nearest = queue.slice(1);
  const visible = new Set([root]);
  for (let hop = 1; hop <= depth; hop += 1) {
    const layer = nearest.filter(id => reachable.get(id) === hop && !visible.has(id) &&
      (hop === 1 || [...(adjacency.get(id)?.keys() ?? [])].some(parent => reachable.get(parent) === hop - 1 && visible.has(parent))));
    for (const id of layer.slice(0, hop === depth ? limit + 1 - visible.size : quota)) visible.add(id);
  }
  for (const id of nearest) {
    if (visible.size > limit) break;
    if ([...(adjacency.get(id)?.keys() ?? [])].some(parent => reachable.get(parent) === reachable.get(id) - 1 && visible.has(parent))) {
      visible.add(id);
    }
  }

  const edges = new Map();
  for (const event of events) {
    const source = event.from.id;
    const target = event.to.id;
    if (!visible.has(source) || !visible.has(target)) continue;
    const id = `${source}:${target}:${event.kind}`;
    if (!edges.has(id)) edges.set(id, { id, source, target, kind: event.kind, events: [] });
    edges.get(id).events.push(event);
  }

  return {
    nodes: [...visible].map(id => ({
      ...session.nodes.get(id), hop: reachable.get(id), root: id === root, zero: id === ZERO,
      degree: adjacency.get(id)?.size ?? 0,
    })),
    edges: [...edges.values()],
    hidden: reachable.size - visible.size,
  };
}
