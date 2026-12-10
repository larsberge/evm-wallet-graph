import assert from 'node:assert/strict';
import test from 'node:test';
import { ADDRESS } from '../src/chains.js';
import { makeDemo } from '../src/demo.js';
import { ALL_KINDS, addEvents, buildGraph, formatUnits, newSession } from '../src/model.js';

const root = { id: '0x' + '1'.repeat(40), type: 'account' };
const peer = { id: '0x' + '2'.repeat(40), type: 'contract' };
const remote = { id: '0x' + '3'.repeat(40), type: 'account' };
const extra = { id: '0x' + '4'.repeat(40), type: 'account' };
const all = new Set(ALL_KINDS);
const event = (id, from, to, kind, block = 1) => ({ id, from, to, kind, block });

test('graph groups events by directional pair and kind, with deduplication', () => {
  const session = newSession(root.id, 1);
  const a = event('1', root, peer, 'call');
  addEvents(session, [a, a, event('2', root, peer, 'call'), event('3', peer, root, 'call'), event('4', root, peer, 'token')]);
  const graph = buildGraph(session, { depth: 1, limit: 10, kinds: all });
  assert.equal(graph.nodes.length, 2);
  assert.equal(graph.edges.length, 3);
  assert.equal(graph.edges.find(edge => edge.source === root.id && edge.kind === 'call').events.length, 2);
  assert.equal(graph.nodes.find(node => node.id === peer.id).type, 'contract');
});

test('depth, activity filters and peer cap preserve a connected path to the root', () => {
  const session = newSession(root.id, 1);
  addEvents(session, [event('1', root, peer, 'call', 100), event('2', remote, peer, 'token'), event('3', root, extra, 'call')]);
  const graph = buildGraph(session, { depth: 2, limit: 2, kinds: all });
  assert.deepEqual(graph.nodes.map(node => [node.id, node.hop]), [[root.id, 0], [peer.id, 1], [remote.id, 2]]);
  assert.equal(graph.hidden, 1);
  assert.equal(buildGraph(session, { depth: 1, limit: 2, kinds: all }).edges.length, 2);
  assert.equal(buildGraph(session, { depth: 2, limit: 5, kinds: new Set(['token']) }).nodes.length, 1);
});

test('self-transfers stay on the root without creating an extra neighbor', () => {
  const session = newSession(root.id, 1);
  addEvents(session, [event('1', root, root, 'native')]);
  const graph = buildGraph(session, { depth: 1, limit: 10, kinds: all });
  assert.equal(graph.nodes.length, 1);
  assert.equal(graph.edges[0].source, graph.edges[0].target);
});

test('amounts retain integer precision and decimals', () => {
  assert.equal(formatUnits('100000000000000000001', 18), '100.000000000000000001');
  assert.equal(formatUnits('3000000', 6), '3');
  assert.equal(formatUnits('0', 18), '0');
});

test('the offline demo has valid addresses and extends to three hops', () => {
  const session = makeDemo();
  assert.ok([...session.nodes.keys()].every(id => ADDRESS.test(id)));
  const graph = buildGraph(session, { depth: 3, limit: 100, kinds: all });
  assert.ok(graph.nodes.some(node => node.hop === 3));
});
