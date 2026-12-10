import { drag } from 'd3-drag';
import { forceCollide, forceLink, forceManyBody, forceRadial, forceSimulation, forceX, forceY } from 'd3-force';
import { select } from 'd3-selection';
import { zoom, zoomIdentity } from 'd3-zoom';
import { KINDS, short } from './model.js';

const radius = node => node.root ? 18 : node.type === 'contract' ? 8 : node.hop === 1 ? 7 : 5;
const color = node => node.root ? '#dcf889' : node.type === 'contract' ? '#b6a2ff' : node.zero ? '#a4a8ba' : '#71e2ce';
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function edgePath(link) {
  const { source, target } = link;
  if (source.id === target.id) {
    const { x, y } = source;
    const r = radius(source);
    const bend = r + 29 + Math.abs(link.lane) * 12;
    return `M${x - r / 2},${y - r} C${x - bend},${y - bend * 1.7} ${x + bend},${y - bend * 1.7} ${x + r / 2},${y - r - 4}`;
  }
  const dx = target.x - source.x;
  const dy = target.y - source.y;
  const length = Math.hypot(dx, dy) || 1;
  const nx = dx / length;
  const ny = dy / length;
  const start = radius(source) + 2;
  const end = radius(target) + 5;
  const bow = link.lane * Math.min(20, length / 4);
  return `M${source.x + nx * start},${source.y + ny * start} Q${(source.x + target.x) / 2 - ny * bow},${(source.y + target.y) / 2 + nx * bow} ${target.x - nx * end},${target.y - ny * end}`;
}

export class GraphView {
  constructor(svg, onNode, onEdge) {
    this.svg = select(svg);
    this.onNode = onNode;
    this.onEdge = onEdge;
    this.points = new Map();
    const defs = this.svg.append('defs');
    for (const [kind, { color: fill }] of Object.entries(KINDS)) {
      defs.append('marker').attr('id', 'arrow-' + kind).attr('markerUnits', 'userSpaceOnUse')
        .attr('viewBox', '0 0 8 8').attr('refX', 7).attr('refY', 4).attr('markerWidth', 7).attr('markerHeight', 7)
        .attr('orient', 'auto').append('path').attr('d', 'M0 0 8 4 0 8 1.7 4Z').attr('fill', fill);
    }
    this.viewport = this.svg.append('g');
    this.edgeLayer = this.viewport.append('g');
    this.nodeLayer = this.viewport.append('g');
    this.zoom = zoom().scaleExtent([0.24, 4]).on('zoom', event => this.viewport.attr('transform', event.transform));
    this.svg.call(this.zoom).on('dblclick.zoom', null);
    this.simulation = forceSimulation().stop()
      .force('link', forceLink().id(node => node.id).distance(edge => edge.source.root || edge.target.root ? 135 : 101).strength(0.23))
      .force('charge', forceManyBody().strength(node => node.root ? -420 : -175))
      .force('collide', forceCollide(node => radius(node) + (node.label ? 26 : 15)))
      .force('x', forceX().strength(node => node.root ? 0.21 : 0.009))
      .force('y', forceY().strength(node => node.root ? 0.21 : 0.042))
      .force('radius', forceRadial(node => node.hop * 139).strength(node => node.root ? 0 : 0.035))
      .on('tick', () => this.paint());

    this.drag = drag().clickDistance(4)
      .on('start', (event, node) => {
        if (!reducedMotion() && !event.active) this.simulation.alphaTarget(0.24).restart();
        node.fx = node.x;
        node.fy = node.y;
      })
      .on('drag', (event, node) => {
        node.fx = event.x;
        node.fy = event.y;
        if (reducedMotion()) {
          this.simulation.tick(2);
          this.paint();
        }
      })
      .on('end', (event, node) => {
        if (!event.active) this.simulation.alphaTarget(0);
        node.fx = null;
        node.fy = null;
      });

    let previousSize;
    new ResizeObserver(() => {
      const current = [svg.clientWidth, svg.clientHeight];
      if (previousSize && current.every(Boolean)) {
        const [width, height] = previousSize;
        const transform = this.svg.property('__zoom');
        this.svg.call(this.zoom.transform, zoomIdentity
          .translate(transform.x + (current[0] - width) / 2, transform.y + (current[1] - height) / 2).scale(transform.k));
      }
      if (current.every(Boolean)) previousSize = current;
    }).observe(svg);
  }

  update(graph, reset = false) {
    const signature = JSON.stringify([graph.nodes, graph.edges.map(edge => [edge.id, edge.events.length])]);
    if (signature === this.signature && !reset) return;
    this.signature = signature;
    const nodes = graph.nodes.map((node, i) => {
      const old = reset ? null : this.points.get(node.id);
      if (old) return { ...old, ...node };
      const angle = i * Math.PI * (3 - Math.sqrt(5));
      const distance = node.root ? 0 : 92 + node.hop * 51 + (i % 5) * 13;
      return { ...node, x: Math.cos(angle) * distance, y: Math.sin(angle) * distance * 0.7 };
    });
    this.points = new Map(nodes.map(node => [node.id, node]));
    const links = graph.edges.map(edge => ({ ...edge }));
    const pairs = new Map();
    for (const edge of links) {
      const pair = [edge.source, edge.target].sort().join(':');
      if (!pairs.has(pair)) pairs.set(pair, []);
      pairs.get(pair).push(edge);
    }
    for (const edges of pairs.values()) {
      edges.forEach((edge, index) => {
        edge.lane = (index - (edges.length - 1) / 2) * (edge.source > edge.target ? -1 : 1);
      });
    }

    this.edges = this.edgeLayer.selectAll('g').data(links, edge => edge.id).join(enter => {
      const group = enter.append('g').attr('class', 'graph-edge');
      group.append('path').attr('class', 'edge-line');
      group.append('path').attr('class', 'edge-hit');
      group.append('title');
      return group;
    });
    this.edges.attr('aria-hidden', 'true').on('click', (event, edge) => {
      event.stopPropagation();
      this.onEdge(edge.id);
    });
    this.edges.select('.edge-line').attr('stroke', edge => KINDS[edge.kind].color)
      .attr('stroke-width', edge => Math.min(3.2, 1 + Math.log2(edge.events.length + 1) * 0.32))
      .attr('marker-end', edge => `url(#arrow-${edge.kind})`);
    this.edges.select('title').text(edge => `${short(edge.source)} → ${short(edge.target)} · ${edge.events.length} ${KINDS[edge.kind].label.toLowerCase()}`);

    this.nodes = this.nodeLayer.selectAll('g').data(nodes, node => node.id).join(enter => {
      const group = enter.append('g').attr('class', 'graph-node').attr('tabindex', 0).attr('role', 'button');
      group.append('circle').attr('class', 'node-halo');
      group.append('circle').attr('class', 'node-hit');
      group.append('circle').attr('class', 'node-circle');
      group.append('rect').attr('class', 'node-square');
      group.append('circle').attr('class', 'node-center');
      group.append('text');
      group.append('title');
      return group;
    });
    this.nodes.attr('aria-label', node => node.label || node.id)
      .attr('data-root', node => node.root ? 'true' : null)
      .attr('data-address', node => node.id)
      .on('click', (event, node) => { event.stopPropagation(); this.onNode(node.id); })
      .on('keydown', (event, node) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          this.onNode(node.id);
        }
      }).call(this.drag);
    this.nodes.select('.node-hit').attr('r', node => Math.max(radius(node) + 8, 15));
    this.nodes.select('.node-halo').attr('r', node => radius(node) + (node.root ? 9 : 5)).attr('stroke', color);
    this.nodes.select('.node-circle').attr('r', radius).attr('fill', color)
      .attr('display', node => !node.root && node.type === 'contract' ? 'none' : null);
    this.nodes.select('.node-square')
      .attr('x', node => -radius(node) * 0.76).attr('y', node => -radius(node) * 0.76)
      .attr('width', node => radius(node) * 1.52).attr('height', node => radius(node) * 1.52)
      .attr('rx', 2.4).attr('fill', color).attr('transform', 'rotate(45)')
      .attr('display', node => !node.root && node.type === 'contract' ? null : 'none');
    this.nodes.select('.node-center').attr('r', node => node.root ? 5 : 0);
    this.nodes.select('text').attr('y', node => radius(node) + (node.root ? 27 : 14))
      .text(node => node.root ? node.label?.slice(0, 29) || short(node.id) : node.label?.slice(0, 22) || '');
    this.nodes.select('title').text(node => node.label ? `${node.label}\n${node.id}` : node.id);

    this.simulation.stop().nodes(nodes);
    // Parallel edges share one spring so a busy pair does not pull the graph off balance.
    this.simulation.force('link').links([...pairs.values()].filter(edges => edges[0].source !== edges[0].target).map(edges => edges[0]));
    for (const edge of links) {
      edge.source = this.points.get(edge.source.id ?? edge.source);
      edge.target = this.points.get(edge.target.id ?? edge.target);
    }
    this.simulation.alpha(reset ? 1 : 0.48).tick(reset || reducedMotion() ? 130 : 12);
    this.paint();
    if (reset) this.fit();
    if (!reducedMotion()) this.simulation.restart();
  }

  paint() {
    this.edges?.selectAll('path').attr('d', function () { return edgePath(this.parentNode.__data__); });
    this.nodes?.attr('transform', node => `translate(${node.x},${node.y})`);
  }

  highlight(nodeId, edgeId) {
    if (!this.nodes || !this.edges) return;
    this.nodes.classed('selected', node => node.id === nodeId).attr('aria-pressed', node => String(node.id === nodeId));
    this.nodes.select('text').text(node => node.label?.slice(0, 25) || (node.root || node.id === nodeId ? short(node.id) : ''));
    this.edges.classed('selected', edge => edge.id === edgeId)
      .classed('incident', edge => edge.source.id === nodeId || edge.target.id === nodeId);
  }

  scale(factor) {
    this.svg.call(this.zoom.scaleBy, factor);
  }

  fit() {
    const box = this.viewport.node().getBBox();
    const { clientWidth: width, clientHeight: height } = this.svg.node();
    if (!width || !height) return;
    const scale = Math.max(0.24, Math.min(1.35, (width - 72) / Math.max(box.width, 1), (height - 76) / Math.max(box.height, 1)));
    this.svg.call(this.zoom.transform, zoomIdentity
      .translate(width / 2 - (box.x + box.width / 2) * scale, height / 2 - (box.y + box.height / 2) * scale)
      .scale(scale));
  }
}
