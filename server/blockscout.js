import { ADDRESS, CHAINS, ZERO } from '../src/chains.js';

const TX_HASH = /^0x[0-9a-f]{64}$/i;
const MAX_CACHE_SIZE = 200;
const CACHE_TTL = 90_000;
const REQUEST_TIMEOUT = 16_000;

function addressOf(item) {
  if (!ADDRESS.test(item?.hash)) return null;
  const id = item.hash.toLowerCase();
  const type = item.is_contract === true ? 'contract' : item.is_contract === false ? 'account' : 'unknown';
  const label = item.ens_domain_name || item.name;
  return { id, type, label: id === ZERO ? 'Zero address' : typeof label === 'string' ? label.slice(0, 100) : null };
}

function integer(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value);
  return /^\d{1,100}$/.test(text) ? text : null;
}

function assetAmount(raw, decimals, symbol, asset, tokenId = null) {
  const scale = Number(decimals);
  return {
    raw: integer(raw),
    decimals: Number.isInteger(scale) && scale >= 0 && scale <= 255 ? scale : 0,
    symbol: typeof symbol === 'string' ? symbol.slice(0, 35) : '',
    asset: ADDRESS.test(asset) ? asset.toLowerCase() : null,
    tokenId: integer(tokenId),
  };
}

function tokenAmounts(row) {
  const token = row.token ?? {};
  const total = row.total ?? {};
  const decimals = total.decimals ?? token.decimals ?? 0;
  if (Array.isArray(total.token_ids)) {
    return total.token_ids.map((id, index) =>
      assetAmount(total.values?.[index] ?? total.amounts?.[index], decimals, token.symbol, token.address_hash, id));
  }
  return [assetAmount(total.value, decimals, token.symbol, token.address_hash, total.token_id)];
}

export function normalizeActivity(feed, row, queriedAddress, chain) {
  const from = addressOf(row.from);
  const to = addressOf(row.to ?? row.created_contract);
  const rawHash = row.transaction_hash ?? row.tx_hash ?? row.hash;
  if (!from || !to || !TX_HASH.test(rawHash)) return null;
  if (from.id !== queriedAddress && to.id !== queriedAddress) return null;

  const hash = rawHash.toLowerCase();
  const block = Number(row.block_number ?? row.block ?? 0) || null;
  const timestamp = typeof row.timestamp === 'string' && Number.isFinite(Date.parse(row.timestamp)) ? row.timestamp : null;
  const base = { hash, from, to, timestamp, block };

  if (feed === 'token-transfers') {
    const amounts = tokenAmounts(row);
    const kind = /^(ERC-721|ERC-1155|ERC-404)$/i.test(row.token?.type) ? 'nft' : 'token';
    const tokenId = kind === 'nft' ? amounts[0]?.tokenId ?? '' : '';
    return { ...base, id: `${feed}:${hash}:${row.log_index ?? row.index ?? ''}:${tokenId}`, kind, status: 'confirmed', method: null, amounts };
  }

  const method = typeof row.method === 'string' ? row.method.slice(0, 100) : null;
  const value = assetAmount(row.value, 18, chain.symbol);
  if (feed === 'internal-transactions') {
    const status = row.success === false || row.error ? 'failed' : row.success === true ? 'confirmed' : 'unknown';
    const traceType = typeof row.type === 'string' ? row.type.toLowerCase().slice(0, 32) : 'call';
    const callType = typeof row.call_type === 'string' ? row.call_type.toLowerCase().slice(0, 32) : traceType;
    const transfersValue = ['call', 'create', 'create2', 'selfdestruct', 'suicide', 'reward'].includes(callType);
    return {
      ...base, id: `${feed}:${hash}:${row.index ?? row.trace_index ?? ''}`,
      kind: 'internal', status, method: callType, amounts: transfersValue && value.raw !== '0' ? [value] : [],
    };
  }

  const failed = ['error', 'failed', 'reverted'].includes(row.status) ||
    /revert|error|fail/i.test(typeof row.result === 'string' ? row.result : '');
  const status = failed ? 'failed' : !block ? 'pending' :
    (row.status === 'ok' || row.result === 'success') ? 'confirmed' : 'unknown';
  const hasInput = typeof row.raw_input === 'string' && row.raw_input.length > 2;
  const isCall = Boolean(row.created_contract || to.type === 'contract' || row.transaction_types?.includes('contract_call') ||
    (to.type === 'unknown' && (method || hasInput)));
  return {
    ...base, id: `${feed}:${hash}`, kind: isCall ? 'call' : 'native', status,
    method: row.created_contract ? 'Deploy contract' : isCall ? method || (hasInput ? row.raw_input.slice(0, 10) : null) : null,
    amounts: value.raw === '0' && isCall ? [] : [value],
  };
}

export function readCursor(text) {
  if (!text) return {};
  if (text.length > 1800) throw new Error('Invalid history cursor.');
  const cursor = JSON.parse(text);
  if (!cursor || typeof cursor !== 'object' || Array.isArray(cursor)) throw new Error('Invalid history cursor.');
  if (Object.entries(cursor).some(([key, value]) =>
    !/^[a-z_][a-z0-9_]{0,62}$/i.test(key) ||
    ['key', 'apikey'].includes(key.toLowerCase()) || !['string', 'number', 'boolean'].includes(typeof value) || String(value).length > 160)) {
    throw new Error('Invalid history cursor.');
  }
  return cursor;
}

export class ProviderError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function providerSettings(chainId, env) {
  const chain = CHAINS[chainId];
  const custom = env[`BLOCKSCOUT_URL_${chainId}`];
  if (custom) return { base: custom, key: env[`BLOCKSCOUT_KEY_${chainId}`] };
  if (env.BLOCKSCOUT_API_KEY) return { base: `https://api.blockscout.com/${chainId}`, key: env.BLOCKSCOUT_API_KEY };
  return { base: chain.explorer, key: env[`BLOCKSCOUT_KEY_${chainId}`] };
}

export function createActivityLoader({ fetchImpl = fetch, env = process.env } = {}) {
  const cache = new Map();
  const inFlight = new Map();

  async function fetchPage(chainId, feed, address, cursor) {
    const { base, key } = providerSettings(chainId, env);
    const url = new URL(`${base.replace(/\/+$/, '')}/api/v2/addresses/${address}/${feed}`);
    for (const [name, value] of Object.entries(cursor)) url.searchParams.set(name, String(value));
    if (key) url.searchParams.set('apikey', key);
    const options = { headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(REQUEST_TIMEOUT) };
    let response;
    try {
      response = await fetchImpl(url, options);
    } catch (error) {
      if (error.name === 'TimeoutError') throw new ProviderError(504, 'Blockscout timed out. Retry this history feed.');
      throw new ProviderError(502, 'The Blockscout endpoint could not be reached.');
    }

    if (response.status === 429) throw new ProviderError(429, 'Blockscout rate limit reached. Wait a moment and retry.');
    if ([401, 402, 403].includes(response.status)) {
      throw new ProviderError(502, 'Blockscout denied access for this network. Check the API settings in the README.');
    }
    const payload = await response.json().catch(() => null);
    if (response.status === 404 && /not found/i.test(payload?.message ?? '')) {
      return { events: [], next: null, skipped: 0 };
    }
    if (!response.ok || !Array.isArray(payload?.items)) {
      throw new ProviderError(502, 'Blockscout returned an unexpected response. Retry this history feed.');
    }

    const events = payload.items.map(row => normalizeActivity(feed, row, address, CHAINS[chainId])).filter(Boolean);
    let next = payload.next_page_params;
    if (next != null) {
      try {
        next = readCursor(JSON.stringify(next));
      } catch {
        throw new ProviderError(502, 'Blockscout returned an invalid pagination cursor.');
      }
      if (!Object.keys(next).length || JSON.stringify(next) === JSON.stringify(cursor)) {
        throw new ProviderError(502, 'Blockscout repeated a pagination cursor. Retry this history feed.');
      }
    }
    return { events, next: next ?? null, skipped: payload.items.length - events.length };
  }

  return async function loadActivity(chainId, feed, address, cursor) {
    const cacheKey = JSON.stringify([chainId, feed, address, cursor]);
    const known = cache.get(cacheKey);
    if (known && known.expires > Date.now()) return known.page;
    if (inFlight.has(cacheKey)) return inFlight.get(cacheKey);

    const job = fetchPage(chainId, feed, address, cursor);
    inFlight.set(cacheKey, job);
    try {
      const page = await job;
      if (cache.size >= MAX_CACHE_SIZE) cache.delete(cache.keys().next().value);
      cache.set(cacheKey, { page, expires: Date.now() + CACHE_TTL });
      return page;
    } finally {
      inFlight.delete(cacheKey);
    }
  };
}
