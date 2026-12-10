import assert from 'node:assert/strict';
import test from 'node:test';
import { createActivityLoader, normalizeActivity, readCursor } from '../server/blockscout.js';
import { CHAINS, ZERO } from '../src/chains.js';

const from = { hash: '0x' + 'a'.repeat(40), is_contract: false };
const to = { hash: '0x' + 'b'.repeat(40), is_contract: true, name: 'Contract' };
const hash = '0x' + 'c'.repeat(64);
const row = { from, to, hash, transaction_hash: hash, block_number: 14, value: '1700000000000000000' };
const read = (feed, data, address = from.hash) => normalizeActivity(feed, data, address, CHAINS[1]);

test('normalizes payable calls, contract creation and failed attempts', () => {
  const call = read('transactions', { ...row, method: 'deposit', status: 'ok' });
  assert.equal(call.kind, 'call');
  assert.equal(call.status, 'confirmed');
  assert.equal(call.method, 'deposit');
  assert.equal(call.amounts[0].raw, row.value);
  const deployment = read('transactions', { ...row, to: null, created_contract: to, result: 'Out of gas', status: 'error' });
  assert.equal(deployment.method, 'Deploy contract');
  assert.equal(deployment.status, 'failed');
  assert.equal(read('transactions', { ...row, block_number: null }).status, 'pending');
  assert.equal(read('transactions', row, ZERO), null);
});

test('keeps internal calls and excludes inherited delegatecall value', () => {
  const call = read('internal-transactions', { ...row, type: 'call', index: 17, success: true });
  assert.equal(call.amounts[0].raw, row.value);
  assert.equal(call.status, 'confirmed');
  const delegated = read('internal-transactions', { ...row, type: 'call', call_type: 'delegatecall', index: 18 });
  assert.deepEqual(delegated.amounts, []);
  assert.notEqual(call.id, delegated.id);
});

test('token and NFT transfers preserve asset, log index and token IDs', () => {
  const token = { address_hash: to.hash, symbol: 'Collectible', type: 'ERC-1155' };
  const entry = { ...row, from: { hash: ZERO }, token, log_index: 13 };
  const a = read('token-transfers', { ...entry, total: { value: '2', token_id: '98' } }, to.hash);
  assert.equal(a.from.label, 'Zero address');
  assert.equal(a.kind, 'nft');
  assert.equal(a.amounts[0].tokenId, '98');
  assert.equal(a.amounts[0].asset, to.hash);
  const batch = read('token-transfers', { ...entry, total: { values: ['3', '4'], token_ids: ['99', '100'] } }, to.hash);
  assert.equal(batch.amounts.length, 2);
  assert.notEqual(batch.id, a.id);
  const fungible = read('token-transfers', { ...row, token: { ...token, type: 'ERC-20', decimals: '6' }, total: { value: '3000000' } });
  assert.equal(fungible.kind, 'token');
  assert.equal(fungible.amounts[0].decimals, 6);
});

test('cursor parsing permits scalar pagination values and excludes credentials', () => {
  assert.deepEqual(readCursor('{"block_number":7,"include_zero_value":true}'), { block_number: 7, include_zero_value: true });
  assert.throws(() => readCursor('{"block_number":[]}'));
  assert.throws(() => readCursor('{"apikey":"secret"}'));
});

test('loader forwards cursors, normalizes pages and coalesces duplicate requests', async () => {
  const requests = [];
  const fetchImpl = async url => {
    requests.push(url);
    const cursor = url.searchParams.get('block_number');
    const page = cursor ? [{ ...row, hash: '0x' + 'd'.repeat(64), block_number: 4 }] : [row];
    return Response.json({ items: page, next_page_params: cursor ? null : { block_number: 4 } });
  };
  const load = createActivityLoader({ fetchImpl, env: {} });
  const [first, duplicate] = await Promise.all([load(1, 'transactions', from.hash, {}), load(1, 'transactions', from.hash, {})]);
  assert.equal(duplicate, first);
  const older = await load(1, 'transactions', from.hash, first.next);
  assert.equal(requests.length, 2);
  assert.equal(requests[1].searchParams.get('block_number'), '4');
  assert.equal(older.events[0].block, 4);
  assert.equal(older.next, null);
});

test('a provider rate limit stays distinguishable from empty history', async () => {
  const fetchImpl = async () => new Response(null, { status: 429 });
  const load = createActivityLoader({ fetchImpl, env: {} });
  await assert.rejects(load(1, 'transactions', from.hash, {}), { status: 429 });
});
