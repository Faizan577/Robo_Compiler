/**
 * RobotLang DFA Builder & Graph Visualization Module
 * Generates Line-by-Line DFAs and Complete Program Lexical Flow DFAs
 * directly from RobotLangLexer output.
 * Uses Cytoscape.js when available, with a full interactive SVG fallback.
 */
(function (global) {
  'use strict';

  const TOKEN_COLORS = {
    KEYWORD: '#c084fc',
    IDENTIFIER: '#e2e8f0',
    ASSIGNMENT: '#00f0ff',
    NUMBER: '#fbbf24',
    OPERATOR: '#00ff9d',
    DELIMITER: '#94a3b8',
    STRING: '#34d399',
    LEXICAL_ERROR: '#fb7185'
  };

  function getEdgeColor(type) {
    return TOKEN_COLORS[type] || '#38bdf8';
  }

  /**
   * Build DFA graph model for a single source line.
   * @param {{ lineNumber: number, text: string, tokens: Array, errors: Array }} lineEntry
   */
  function buildLineDFA(lineEntry) {
    const nodes = [];
    const edges = [];

    const tokens = lineEntry && lineEntry.tokens ? lineEntry.tokens : [];
    const errors = lineEntry && lineEntry.errors ? lineEntry.errors : [];
    const isCommentOrEmpty = tokens.length === 0 && errors.length === 0;

    // Hidden anchor for incoming initial arrow
    nodes.push({
      id: '__start',
      label: '',
      kind: 'anchor',
      position: { x: 40, y: 150 }
    });

    const stepX = 165;
    const startX = 140;
    const y = 150;

    nodes.push({
      id: 'q0',
      label: 'q0',
      kind: isCommentOrEmpty ? 'initial-accept' : 'initial',
      subtitle: 'Initial',
      position: { x: startX, y }
    });

    edges.push({
      id: 'e_init',
      source: '__start',
      target: 'q0',
      label: 'start',
      tokenType: 'START',
      color: '#00f0ff'
    });

    if (isCommentOrEmpty) {
      // Self-loop showing empty/comment line accepted directly at q0
      const trimmed = (lineEntry && lineEntry.text ? lineEntry.text : '').trim();
      const loopLabel = trimmed.startsWith('#') || trimmed.startsWith('//') || trimmed.startsWith('/*')
        ? 'comment'
        : 'ε (empty)';
      edges.push({
        id: 'e_empty',
        source: 'q0',
        target: 'q0',
        label: loopLabel,
        tokenType: 'DELIMITER',
        color: '#94a3b8'
      });
      return { nodes, edges, lineNumber: lineEntry ? lineEntry.lineNumber : 1 };
    }

    let prevId = 'q0';
    tokens.forEach((tok, idx) => {
      const isLast = idx === tokens.length - 1;
      const isErr = tok.type === 'LEXICAL_ERROR';
      const stateId = `q${idx + 1}`;
      let kind = 'state';
      if (isErr) kind = 'error';
      else if (isLast && errors.length === 0) kind = 'accept';
      else if (isLast && errors.length > 0) kind = 'error';

      nodes.push({
        id: stateId,
        label: stateId,
        kind,
        subtitle: tok.type,
        position: { x: startX + (idx + 1) * stepX, y }
      });

      edges.push({
        id: `e_${idx}`,
        source: prevId,
        target: stateId,
        label: `${tok.lexeme} (${tok.type})`,
        tokenType: tok.type,
        color: getEdgeColor(tok.type)
      });

      prevId = stateId;
    });

    // Surface line-level structural errors (e.g., unmatched delimiter) if no token was marked error
    const hasErrorNode = nodes.some((n) => n.kind === 'error');
    if (errors.length > 0 && !hasErrorNode) {
      const errId = 'q_err';
      nodes.push({
        id: errId,
        label: 'ERR',
        kind: 'error',
        subtitle: errors[0].errorType,
        position: { x: startX + (tokens.length + 1) * stepX, y }
      });
      edges.push({
        id: 'e_line_err',
        source: prevId,
        target: errId,
        label: `${errors[0].errorType}`,
        tokenType: 'LEXICAL_ERROR',
        color: TOKEN_COLORS.LEXICAL_ERROR
      });
    }

    return {
      nodes,
      edges,
      lineNumber: lineEntry ? lineEntry.lineNumber : 1
    };
  }

  /**
   * Build Complete Program Lexical Flow DFA across all tokenized lines.
   * Uses a structured row-per-line layout so complex programs stay readable.
   */
  function buildCompleteProgramDFA(source, result) {
    const nodes = [];
    const edges = [];

    const tokens = result && result.tokens ? result.tokens : [];
    const errors = result && result.errors ? result.errors : [];

    nodes.push({
      id: '__start',
      label: '',
      kind: 'anchor',
      position: { x: 40, y: 100 }
    });

    nodes.push({
      id: 'q0',
      label: 'q0',
      kind: tokens.length === 0 ? 'initial-accept' : 'initial',
      subtitle: 'Initial',
      position: { x: 140, y: 100 }
    });

    edges.push({
      id: 'e_prog_init',
      source: '__start',
      target: 'q0',
      label: 'start',
      tokenType: 'START',
      color: '#00f0ff'
    });

    if (tokens.length === 0) {
      return { nodes, edges };
    }

    // Group tokens by line to lay out each source line cleanly on its own row
    const lineGroups = [];
    const lineMap = new Map();
    tokens.forEach((tok) => {
      if (!lineMap.has(tok.line)) {
        const group = { line: tok.line, tokens: [] };
        lineMap.set(tok.line, group);
        lineGroups.push(group);
      }
      lineMap.get(tok.line).tokens.push(tok);
    });

    let stateCounter = 1;
    let prevId = 'q0';
    const rowHeight = 135;
    const colWidth = 175;
    const baseX = 140;
    const baseY = 100;

    lineGroups.forEach((group, rowIdx) => {
      const y = baseY + rowIdx * rowHeight;

      group.tokens.forEach((tok, colIdx) => {
        const stateId = `q${stateCounter}`;
        const isLastGlobal = stateCounter === tokens.length;
        const isLineEnd = colIdx === group.tokens.length - 1;
        const isErr = tok.type === 'LEXICAL_ERROR';

        let kind = 'state';
        if (isErr) {
          kind = 'error';
        } else if (isLastGlobal && errors.length === 0) {
          kind = 'accept';
        } else if (isLineEnd) {
          kind = 'accept-intermediate';
        }

        // First token of row 0 sits to the right of q0; subsequent rows start cleanly at baseX + colIdx * colWidth
        const xOffset = rowIdx === 0 ? (colIdx + 1) * colWidth : (colIdx + 1) * colWidth;

        nodes.push({
          id: stateId,
          label: stateId,
          kind,
          subtitle: `L${tok.line}`,
          position: { x: baseX + xOffset, y }
        });

        edges.push({
          id: `e_prog_${stateCounter}`,
          source: prevId,
          target: stateId,
          label: `${tok.lexeme} (${tok.type})`,
          tokenType: tok.type,
          color: getEdgeColor(tok.type)
        });

        prevId = stateId;
        stateCounter += 1;
      });
    });

    if (errors.length > 0 && !nodes.some((n) => n.kind === 'error')) {
      const lastNode = nodes[nodes.length - 1];
      nodes.push({
        id: 'q_err',
        label: 'ERR',
        kind: 'error',
        subtitle: errors[0].errorType,
        position: { x: lastNode.position.x + colWidth, y: lastNode.position.y }
      });
      edges.push({
        id: 'e_prog_err',
        source: prevId,
        target: 'q_err',
        label: errors[0].errorType,
        tokenType: 'LEXICAL_ERROR',
        color: TOKEN_COLORS.LEXICAL_ERROR
      });
    }

    return { nodes, edges };
  }

  /**
   * Interactive DFA Graph Renderer
   * Prefers Cytoscape.js; falls back gracefully to a native interactive SVG graph.
   */
  class DFAGraphView {
    constructor(containerEl) {
      this.container = containerEl;
      this.cy = null;
      this.model = { nodes: [], edges: [] };
      this.svgState = { scale: 1, tx: 0, ty: 0, dragging: false, lastX: 0, lastY: 0 };
      this.mode = 'none';
    }

    render(model) {
      this.model = model || { nodes: [], edges: [] };
      this.destroy();

      if (!this.container) return;

      if (typeof global.cytoscape === 'function') {
        this._renderCytoscape();
      } else {
        this._renderSVGFallback();
      }
    }

    _buildCytoscapeElements() {
      const elements = [];
      this.model.nodes.forEach((n) => {
        elements.push({
          data: {
            id: n.id,
            label: n.label,
            kind: n.kind,
            subtitle: n.subtitle || ''
          },
          position: n.position
        });
      });

      this.model.edges.forEach((e) => {
        elements.push({
          data: {
            id: e.id,
            source: e.source,
            target: e.target,
            label: e.label,
            color: e.color || '#38bdf8',
            tokenType: e.tokenType || ''
          }
        });
      });

      return elements;
    }

    _renderCytoscape() {
      this.mode = 'cytoscape';
      this.container.innerHTML = '';

      this.cy = global.cytoscape({
        container: this.container,
        elements: this._buildCytoscapeElements(),
        layout: { name: 'preset' },
        minZoom: 0.25,
        maxZoom: 2.8,
        wheelSensitivity: 0.22,
        boxSelectionEnabled: false,
        style: [
          {
            selector: 'node',
            style: {
              shape: 'ellipse',
              width: 52,
              height: 52,
              label: 'data(label)',
              'text-valign': 'center',
              'text-halign': 'center',
              'font-family': 'JetBrains Mono, monospace',
              'font-size': 12,
              'font-weight': 'bold',
              color: '#f3f4f8',
              'background-color': '#11162d',
              'border-width': 2.2,
              'border-color': '#8b5cf6',
              'transition-property': 'border-color, background-color, width, height',
              'transition-duration': '0.25s'
            }
          },
          {
            selector: 'node[kind="anchor"]',
            style: {
              width: 2,
              height: 2,
              label: '',
              'background-opacity': 0,
              'border-width': 0,
              events: 'no'
            }
          },
          {
            selector: 'node[kind="initial"]',
            style: {
              'background-color': '#0b192e',
              'border-color': '#00f0ff',
              'border-width': 2.8,
              color: '#00f0ff'
            }
          },
          {
            selector: 'node[kind="accept"], node[kind="initial-accept"]',
            style: {
              'background-color': '#08221e',
              'border-color': '#00ff9d',
              'border-style': 'double',
              'border-width': 7,
              width: 58,
              height: 58,
              color: '#00ff9d'
            }
          },
          {
            selector: 'node[kind="accept-intermediate"]',
            style: {
              'background-color': '#101d2e',
              'border-color': '#22d3ee',
              'border-style': 'double',
              'border-width': 6,
              width: 54,
              height: 54,
              color: '#a5f3fc'
            }
          },
          {
            selector: 'node[kind="error"]',
            style: {
              'background-color': '#2c0f1b',
              'border-color': '#fb7185',
              'border-style': 'double',
              'border-width': 6,
              color: '#fda4af'
            }
          },
          {
            selector: 'node:selected, node:active',
            style: {
              'border-color': '#00f0ff',
              'background-color': '#1b2244'
            }
          },
          {
            selector: 'edge',
            style: {
              width: 2.2,
              'curve-style': 'bezier',
              'control-point-step-size': 36,
              'line-color': 'data(color)',
              'target-arrow-color': 'data(color)',
              'target-arrow-shape': 'triangle',
              'arrow-scale': 1.15,
              label: 'data(label)',
              'font-family': 'JetBrains Mono, monospace',
              'font-size': 10,
              color: '#e2e8f0',
              'text-background-color': '#070a15',
              'text-background-opacity': 0.9,
              'text-background-padding': '3px',
              'text-background-shape': 'roundrectangle',
              'text-border-width': 1,
              'text-border-color': 'rgba(139, 92, 246, 0.3)',
              'text-border-opacity': 0.7,
              'text-margin-y': -10
            }
          }
        ]
      });

      // Smooth animated fit
      this.cy.fit(undefined, 36);
      this.cy.nodes('[kind != "anchor"]').style('opacity', 0).animate(
        { style: { opacity: 1 } },
        { duration: 380, easing: 'ease-out-cubic' }
      );
    }

    _renderSVGFallback() {
      this.mode = 'svg';
      this.container.innerHTML = '';

      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('class', 'dfa-fallback-svg');
      svg.setAttribute('width', '100%');
      svg.setAttribute('height', '100%');

      const defs = document.createElementNS(svgNS, 'defs');
      const marker = document.createElementNS(svgNS, 'marker');
      marker.setAttribute('id', 'dfa-arrow');
      marker.setAttribute('viewBox', '0 0 10 10');
      marker.setAttribute('refX', '9');
      marker.setAttribute('refY', '5');
      marker.setAttribute('markerWidth', '7');
      marker.setAttribute('markerHeight', '7');
      marker.setAttribute('orient', 'auto-start-reverse');
      const path = document.createElementNS(svgNS, 'path');
      path.setAttribute('d', 'M 0 1 L 10 5 L 0 9 z');
      path.setAttribute('fill', '#00f0ff');
      marker.appendChild(path);
      defs.appendChild(marker);
      svg.appendChild(defs);

      const viewport = document.createElementNS(svgNS, 'g');
      svg.appendChild(viewport);

      const nodeMap = new Map();
      this.model.nodes.forEach((n) => nodeMap.set(n.id, n));

      // Edges
      this.model.edges.forEach((e) => {
        const s = nodeMap.get(e.source);
        const t = nodeMap.get(e.target);
        if (!s || !t) return;

        if (s.id === t.id) {
          const loop = document.createElementNS(svgNS, 'path');
          loop.setAttribute(
            'd',
            `M ${s.position.x - 14} ${s.position.y - 24} C ${s.position.x - 32} ${s.position.y - 75}, ${s.position.x + 32} ${s.position.y - 75}, ${s.position.x + 14} ${s.position.y - 24}`
          );
          loop.setAttribute('fill', 'none');
          loop.setAttribute('stroke', e.color || '#00f0ff');
          loop.setAttribute('stroke-width', '2');
          loop.setAttribute('marker-end', 'url(#dfa-arrow)');
          viewport.appendChild(loop);

          const lbl = document.createElementNS(svgNS, 'text');
          lbl.setAttribute('x', s.position.x);
          lbl.setAttribute('y', s.position.y - 68);
          lbl.setAttribute('text-anchor', 'middle');
          lbl.setAttribute('fill', '#e2e8f0');
          lbl.setAttribute('font-size', '11');
          lbl.setAttribute('font-family', 'JetBrains Mono, monospace');
          lbl.textContent = e.label;
          viewport.appendChild(lbl);
          return;
        }

        const dx = t.position.x - s.position.x;
        const dy = t.position.y - s.position.y;
        const dist = Math.hypot(dx, dy) || 1;
        const rStart = s.kind === 'anchor' ? 0 : 27;
        const rEnd = 29;
        const x1 = s.position.x + (dx / dist) * rStart;
        const y1 = s.position.y + (dy / dist) * rStart;
        const x2 = t.position.x - (dx / dist) * rEnd;
        const y2 = t.position.y - (dy / dist) * rEnd;

        const line = document.createElementNS(svgNS, 'line');
        line.setAttribute('x1', x1);
        line.setAttribute('y1', y1);
        line.setAttribute('x2', x2);
        line.setAttribute('y2', y2);
        line.setAttribute('stroke', e.color || '#00f0ff');
        line.setAttribute('stroke-width', '2');
        line.setAttribute('marker-end', 'url(#dfa-arrow)');
        viewport.appendChild(line);

        const lbl = document.createElementNS(svgNS, 'text');
        lbl.setAttribute('x', (x1 + x2) / 2);
        lbl.setAttribute('y', (y1 + y2) / 2 - 10);
        lbl.setAttribute('text-anchor', 'middle');
        lbl.setAttribute('fill', '#e2e8f0');
        lbl.setAttribute('font-size', '10.5');
        lbl.setAttribute('font-family', 'JetBrains Mono, monospace');
        lbl.textContent = e.label;
        viewport.appendChild(lbl);
      });

      // Nodes
      this.model.nodes.forEach((n) => {
        if (n.kind === 'anchor') return;
        const g = document.createElementNS(svgNS, 'g');
        const isAccept = n.kind === 'accept' || n.kind === 'initial-accept' || n.kind === 'accept-intermediate';
        const isErr = n.kind === 'error';
        const stroke = isErr ? '#fb7185' : isAccept ? '#00ff9d' : n.kind === 'initial' ? '#00f0ff' : '#8b5cf6';

        const outer = document.createElementNS(svgNS, 'circle');
        outer.setAttribute('cx', n.position.x);
        outer.setAttribute('cy', n.position.y);
        outer.setAttribute('r', isAccept ? '27' : '25');
        outer.setAttribute('fill', isErr ? '#2c0f1b' : '#11162d');
        outer.setAttribute('stroke', stroke);
        outer.setAttribute('stroke-width', '2.5');
        g.appendChild(outer);

        if (isAccept || isErr) {
          const inner = document.createElementNS(svgNS, 'circle');
          inner.setAttribute('cx', n.position.x);
          inner.setAttribute('cy', n.position.y);
          inner.setAttribute('r', '21');
          inner.setAttribute('fill', 'none');
          inner.setAttribute('stroke', stroke);
          inner.setAttribute('stroke-width', '1.6');
          g.appendChild(inner);
        }

        const text = document.createElementNS(svgNS, 'text');
        text.setAttribute('x', n.position.x);
        text.setAttribute('y', n.position.y + 4);
        text.setAttribute('text-anchor', 'middle');
        text.setAttribute('fill', '#f3f4f8');
        text.setAttribute('font-size', '12');
        text.setAttribute('font-weight', '600');
        text.setAttribute('font-family', 'JetBrains Mono, monospace');
        text.textContent = n.label;
        g.appendChild(text);

        viewport.appendChild(g);
      });

      this._svg = svg;
      this._viewport = viewport;
      this.container.appendChild(svg);
      this._bindSVGInteractions(svg);
      this.fit();
    }

    _bindSVGInteractions(svg) {
      svg.addEventListener('wheel', (event) => {
        event.preventDefault();
        const factor = event.deltaY < 0 ? 1.12 : 0.89;
        this.svgState.scale = Math.min(2.8, Math.max(0.25, this.svgState.scale * factor));
        this._applySVGTransform();
      });

      svg.addEventListener('mousedown', (event) => {
        this.svgState.dragging = true;
        this.svgState.lastX = event.clientX;
        this.svgState.lastY = event.clientY;
      });

      window.addEventListener('mousemove', (event) => {
        if (!this.svgState.dragging) return;
        this.svgState.tx += event.clientX - this.svgState.lastX;
        this.svgState.ty += event.clientY - this.svgState.lastY;
        this.svgState.lastX = event.clientX;
        this.svgState.lastY = event.clientY;
        this._applySVGTransform();
      });

      window.addEventListener('mouseup', () => {
        this.svgState.dragging = false;
      });
    }

    _applySVGTransform() {
      if (!this._viewport) return;
      this._viewport.setAttribute(
        'transform',
        `translate(${this.svgState.tx}, ${this.svgState.ty}) scale(${this.svgState.scale})`
      );
    }

    zoomIn() {
      if (this.mode === 'cytoscape' && this.cy) {
        this.cy.animate({
          zoom: Math.min(2.8, this.cy.zoom() * 1.2),
          center: { eles: this.cy.elements() }
        }, { duration: 180 });
      } else if (this.mode === 'svg') {
        this.svgState.scale = Math.min(2.8, this.svgState.scale * 1.2);
        this._applySVGTransform();
      }
    }

    zoomOut() {
      if (this.mode === 'cytoscape' && this.cy) {
        this.cy.animate({
          zoom: Math.max(0.25, this.cy.zoom() * 0.82),
          center: { eles: this.cy.elements() }
        }, { duration: 180 });
      } else if (this.mode === 'svg') {
        this.svgState.scale = Math.max(0.25, this.svgState.scale * 0.82);
        this._applySVGTransform();
      }
    }

    fit() {
      if (this.mode === 'cytoscape' && this.cy) {
        this.cy.animate({ fit: { padding: 36 } }, { duration: 240 });
      } else if (this.mode === 'svg' && this.container && this.model.nodes.length > 0) {
        const xs = this.model.nodes.map((n) => n.position.x);
        const ys = this.model.nodes.map((n) => n.position.y);
        const minX = Math.min(...xs) - 80;
        const maxX = Math.max(...xs) + 80;
        const minY = Math.min(...ys) - 80;
        const maxY = Math.max(...ys) + 80;
        const w = this.container.clientWidth || 720;
        const h = this.container.clientHeight || 360;
        const scale = Math.min(1.2, Math.max(0.3, Math.min(w / (maxX - minX), h / (maxY - minY))));
        this.svgState.scale = scale;
        this.svgState.tx = (w - (maxX - minX) * scale) / 2 - minX * scale;
        this.svgState.ty = (h - (maxY - minY) * scale) / 2 - minY * scale;
        this._applySVGTransform();
      }
    }

    /**
     * Generate a clean standalone SVG string of the current DFA model.
     */
    toSVGString() {
      if (!this.model || this.model.nodes.length === 0) return '';
      const xs = this.model.nodes.map((n) => n.position.x);
      const ys = this.model.nodes.map((n) => n.position.y);
      const minX = Math.min(...xs) - 90;
      const maxX = Math.max(...xs) + 110;
      const minY = Math.min(...ys) - 90;
      const maxY = Math.max(...ys) + 90;
      const width = Math.max(400, maxX - minX);
      const height = Math.max(240, maxY - minY);

      const nodeMap = new Map();
      this.model.nodes.forEach((n) => nodeMap.set(n.id, n));

      const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const parts = [
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${minX} ${minY} ${width} ${height}">`,
        `<rect x="${minX}" y="${minY}" width="${width}" height="${height}" fill="#04050a" />`,
        `<defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#00f0ff" /></marker></defs>`
      ];

      this.model.edges.forEach((e) => {
        const s = nodeMap.get(e.source);
        const t = nodeMap.get(e.target);
        if (!s || !t) return;
        const color = e.color || '#00f0ff';

        if (s.id === t.id) {
          parts.push(
            `<path d="M ${s.position.x - 14} ${s.position.y - 24} C ${s.position.x - 32} ${s.position.y - 75}, ${s.position.x + 32} ${s.position.y - 75}, ${s.position.x + 14} ${s.position.y - 24}" fill="none" stroke="${color}" stroke-width="2" marker-end="url(#arr)" />`,
            `<text x="${s.position.x}" y="${s.position.y - 68}" text-anchor="middle" fill="#e2e8f0" font-size="11" font-family="monospace">${esc(e.label)}</text>`
          );
          return;
        }

        const dx = t.position.x - s.position.x;
        const dy = t.position.y - s.position.y;
        const dist = Math.hypot(dx, dy) || 1;
        const rStart = s.kind === 'anchor' ? 0 : 27;
        const rEnd = 29;
        const x1 = s.position.x + (dx / dist) * rStart;
        const y1 = s.position.y + (dy / dist) * rStart;
        const x2 = t.position.x - (dx / dist) * rEnd;
        const y2 = t.position.y - (dy / dist) * rEnd;

        parts.push(
          `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="2" marker-end="url(#arr)" />`,
          `<text x="${((x1 + x2) / 2).toFixed(1)}" y="${((y1 + y2) / 2 - 10).toFixed(1)}" text-anchor="middle" fill="#e2e8f0" font-size="10.5" font-family="monospace">${esc(e.label)}</text>`
        );
      });

      this.model.nodes.forEach((n) => {
        if (n.kind === 'anchor') return;
        const isAccept = n.kind === 'accept' || n.kind === 'initial-accept' || n.kind === 'accept-intermediate';
        const isErr = n.kind === 'error';
        const stroke = isErr ? '#fb7185' : isAccept ? '#00ff9d' : n.kind === 'initial' ? '#00f0ff' : '#8b5cf6';
        parts.push(
          `<circle cx="${n.position.x}" cy="${n.position.y}" r="${isAccept ? 27 : 25}" fill="${isErr ? '#2c0f1b' : '#11162d'}" stroke="${stroke}" stroke-width="2.5" />`
        );
        if (isAccept || isErr) {
          parts.push(
            `<circle cx="${n.position.x}" cy="${n.position.y}" r="21" fill="none" stroke="${stroke}" stroke-width="1.6" />`
          );
        }
        parts.push(
          `<text x="${n.position.x}" y="${n.position.y + 4}" text-anchor="middle" fill="#f3f4f8" font-size="12" font-weight="600" font-family="monospace">${esc(n.label)}</text>`
        );
      });

      parts.push('</svg>');
      return parts.join('\n');
    }

    toPNGDataUrl() {
      if (this.mode === 'cytoscape' && this.cy) {
        return this.cy.png({ full: true, bg: '#04050a', scale: 2 });
      }
      return null;
    }

    destroy() {
      if (this.cy) {
        this.cy.destroy();
        this.cy = null;
      }
      this._svg = null;
      this._viewport = null;
      this.mode = 'none';
    }
  }

  global.RobotLangDFA = {
    buildLineDFA,
    buildCompleteProgramDFA,
    DFAGraphView
  };
})(window);
