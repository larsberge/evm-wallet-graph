import { addEvents, newSession } from './model.js';

const root = { id: '0x6a6f2c4cee7b1794f3643e65214ea8c0f56f7a28', label: 'Example wallet', type: 'account' };
const names = [
  'Swap router', 'Stablecoin vault', 'Bridge contract', 'NFT marketplace', 'Exchange wallet',
  'Liquidity pool', null, null, null, 'Multisig', null, null, 'Staking contract', null, null,
  null, null, null, null, null, null, null, null, null, null, null,
];
const contracts = new Set([0, 1, 2, 3, 5, 9, 12, 17, 20, 23]);
const peers = names.map((label, index) => ({
  id: '0x' + Array.from({ length: 5 }, (_, part) =>
    Math.imul(index + 11, 0x9e3779b1 + part * 0x101011).toString(16).replace('-', '').padStart(8, '0')).join(''),
  type: contracts.has(index) ? 'contract' : 'account',
  label,
}));

export function makeDemo() {
  const session = newSession(root.id, 1, true);
  let index = 0;
  function event(from, to, kind, symbol, raw, decimals, method, tokenId = null) {
    index += 1;
    const hash = '0x' + index.toString(16).padStart(64, '0');
    return {
      id: hash, hash, from, to, kind, status: 'confirmed', method,
      timestamp: new Date(Date.UTC(2026, 3, 18, 19, 42) - index * 2_720_000).toISOString(),
      block: 24_900_000 - index * 17,
      amounts: symbol ? [{ symbol, raw, decimals, tokenId, asset: null }] : [],
    };
  }
  const events = [
    event(root, peers[0], 'call', null, null, 0, 'swapExactTokensForTokens'),
    event(peers[4], root, 'native', 'ETH', '1400000000000000000', 18),
    event(root, peers[6], 'token', 'USDC', '125000000', 6),
    event(peers[3], root, 'nft', 'DEMO', '1', 0, null, '128'),
    event(root, peers[1], 'call', null, null, 0, 'deposit'),
    event(peers[5], root, 'internal', 'ETH', '34000000000000000', 18, 'call'),
    event(root, peers[7], 'native', 'ETH', '50000000000000000', 18),
    event(root, peers[2], 'call', 'ETH', '30000000000000000', 18, 'bridgeETH'),
    event(peers[8], root, 'token', 'DAI', '73000000000000000000', 18),
    event(root, peers[9], 'call', null, null, 0, 'execTransaction'),
    event(root, peers[10], 'native', 'ETH', '80000000000000000', 18),
    event(peers[11], root, 'token', 'USDC', '60000000', 6),
    event(root, peers[12], 'call', null, null, 0, 'stake'),
    event(peers[13], root, 'native', 'ETH', '450000000000000000', 18),
    event(peers[14], root, 'token', 'USDC', '82000000', 6),
    event(root, peers[15], 'native', 'ETH', '81500000000000000', 18),
  ];
  for (const [from, to, kind] of [
    [6, 16, 'token'], [0, 17, 'internal'], [11, 18, 'native'], [7, 19, 'native'],
    [8, 20, 'call'], [10, 21, 'token'], [13, 22, 'native'], [14, 23, 'call'],
    [16, 24, 'native'], [18, 25, 'token'], [16, 18, 'token'], [4, 8, 'token'],
    [0, 1, 'internal'], [0, 5, 'internal'], [2, 10, 'token'], [11, 6, 'native'],
    [12, 2, 'internal'], [16, 21, 'token'],
  ]) {
    const amount = kind === 'token' ? ['USDC', '24000000', 6] : kind === 'call' ? [null, null, 0] : ['ETH', '60000000000000000', 18];
    events.push(event(peers[from], peers[to], kind, ...amount, kind === 'call' ? 'deposit' : kind === 'internal' ? 'call' : null));
  }
  addEvents(session, events);
  return session;
}
