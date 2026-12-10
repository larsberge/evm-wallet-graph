export const CHAINS = {
  1: { name: 'Ethereum', symbol: 'ETH', explorer: 'https://eth.blockscout.com', color: '#b2bdff' },
  10: { name: 'OP Mainnet', symbol: 'ETH', explorer: 'https://optimism.blockscout.com', color: '#ff8087' },
  534352: { name: 'Scroll', symbol: 'ETH', explorer: 'https://scroll.blockscout.com', color: '#ffd29e' },
  42220: { name: 'Celo', symbol: 'CELO', explorer: 'https://celo.blockscout.com', color: '#f5e878' },
  324: { name: 'ZKsync Era', symbol: 'ETH', explorer: 'https://zksync.blockscout.com', color: '#acc6ff' },
  8453: { name: 'Base', symbol: 'ETH', explorer: 'https://base.blockscout.com', color: '#729aff', key: true },
  42161: { name: 'Arbitrum One', symbol: 'ETH', explorer: 'https://arbitrum.blockscout.com', color: '#8fdbff', key: true },
  137: { name: 'Polygon PoS', symbol: 'POL', explorer: 'https://polygon.blockscout.com', color: '#cda3ff', key: true },
};

export const CHAIN_ORDER = [1, 10, 8453, 42161, 137, 534352, 42220, 324];
export const ADDRESS = /^0x[0-9a-f]{40}$/i;
export const ZERO = '0x' + '0'.repeat(40);
export const FEEDS = ['transactions', 'internal-transactions', 'token-transfers'];
