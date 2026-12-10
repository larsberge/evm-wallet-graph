# Wallet Graph

Wallet Graph maps public EVM activity as an interactive network. Paste a wallet or smart contract address, pick a network, and explore who sent what to whom.

- Drag nodes, pan and zoom. Click an address or directed connection to inspect its activity.
- Adjust the graph from **1 to 3 hops** and display up to **100 connected addresses** around the root.
- Filter native transactions, contract calls, internal traces, ERC-20 transfers and NFT transfers. Expand an activity row to see sender, recipient, amount or token ID, status, and the explorer link.
- Follow connections from individual addresses and page through their indexed history. The demo uses fictional activity and works offline once dependencies are installed.

## Run locally

Requires Node.js 22.12+ on the 22.x line, or Node.js 24+.

```sh
git clone https://github.com/larsberge/evm-wallet-graph.git
cd evm-wallet-graph
npm ci
npm start
```

Open [the local app](http://127.0.0.1:4173). For a real lookup, paste a 42-character `0x` address, select a network and click **Explore address**. Live lookups require internet access. You only enter a public address.

## Explore the history

The first lookup asks [Blockscout](https://docs.blockscout.com/devs/blockscout-api) for one page each of normal transactions, internal traces and token transfers. **Load older** fetches the next available page of each feed. **Load all** follows the selected address's cursors until the indexer reports the end or an error. On busy addresses this can take a long time. **Stop loading** pauses after the current batch, and **Retry failed feeds** resumes failed requests from their last cursor.

**Depth** is the number of connections between an address and the root. When you increase depth in a live lookup, the app requests one batch for up to three connected wallets per additional level. Select any visible address and click **Explore links** to load its history, including for a contract. The peer setting limits display, and the activity panel includes loaded records even when their other endpoint is outside the graph. Connections aggregate by sender, recipient and activity type. A transaction can appear in more than one feed, since a contract call can emit transfers and produce internal traces.

The selected network, indexer coverage and provider rate limits determine which historical records are available. The app shows provider errors on the affected feed and exposes transaction statuses so failed attempts are distinguishable from confirmed transfers. Wallet Graph follows the selected address's on-chain activity on one network at a time. Bridge calls appear on the selected network.

## Networks and optional configuration

| Default Blockscout instance | Configuration |
| --- | --- |
| Ethereum, OP Mainnet, Scroll, Celo, ZKsync Era | Public instance queried by default |
| Base, Arbitrum One, Polygon PoS | May require a key or a compatible Blockscout instance |

If a network is restricted or rate limited, copy `.env.example` to `.env` and set a Blockscout API key or a custom instance. The [Blockscout Dev Portal](https://dev.blockscout.com/) lists supported networks and plans. Restart the app after editing `.env`.

- `BLOCKSCOUT_API_KEY` uses Blockscout's unified API for all networks.
- `BLOCKSCOUT_URL_<chain ID>` overrides that network's base URL. Give the instance root without `/api/v2`.
- `BLOCKSCOUT_KEY_<chain ID>` sets a key for the custom or public instance on that network.
- `PORT` changes the default local port of `4173`.

The app binds to `127.0.0.1`. Its local server sends queried public addresses to the configured Blockscout instance and keeps API keys server-side. Results live in browser memory and a short-lived server cache. The address and network are also included in the local URL.

## Development

```sh
npm test
npm run build
```

The interface draws on the editorial grid of [Basic Maths, designed by Khoi Vinh and Allan Cole in 2009](https://www.subtraction.com/2009/12/01/really-basic-maths/).

The Vite frontend uses D3 for the directed force graph. The Node server serves the built app and maps Blockscout pages to a common activity format. See `src/model.js` for graph traversal and `server/blockscout.js` for the indexer adapter. Unit tests use local fixtures.

MIT licensed. See [LICENSE](LICENSE).
