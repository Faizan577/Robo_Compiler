/**
 * RobotLang Compiler IDE — UI Controller
 * Preserves existing Dashboard, Splash, Sidebar, and Editor features while
 * extending the Lexical Analyzer with Error Diagnostics, Symbol Table,
 * Line-by-Line & Complete Program DFAs, Statistics, and Exports.
 */
document.addEventListener('DOMContentLoaded', () => {
  const lexer = window.RobotLangLexer;
  const dfaLib = window.RobotLangDFA;
  const exporter = window.RobotLangExporter;

  // Splash Screen Elements
  const splashScreen = document.getElementById('splash-screen');
  const ideShell = document.getElementById('ide-shell');
  const loaderPercent = document.getElementById('loader-percent');

  // Navigation & Views
  const navButtons = document.querySelectorAll('.nav-item[data-view]');
  const lexicalTabTriggers = document.querySelectorAll('[data-lexical-tab]');
  const placeholderButtons = document.querySelectorAll('[data-placeholder]');
  const viewDashboard = document.getElementById('view-dashboard');
  const viewLexical = document.getElementById('view-lexical');
  const cardLexical = document.getElementById('card-lexical');
  const placeholderNotice = document.getElementById('placeholder-notice');

  // Lexical Tabs
  const lexTabButtons = document.querySelectorAll('.lex-tab[data-tab]');
  const lexTabPanels = {
    source: document.getElementById('tab-source'),
    tokens: document.getElementById('tab-tokens'),
    errors: document.getElementById('tab-errors'),
    symbols: document.getElementById('tab-symbols'),
    'line-dfa': document.getElementById('tab-line-dfa'),
    'complete-dfa': document.getElementById('tab-complete-dfa')
  };

  // Source Editor & Token Panel Elements
  const sampleSelect = document.getElementById('sample-select');
  const sourceEditor = document.getElementById('source-editor');
  const highlightCode = document.getElementById('highlight-code');
  const syntaxHighlight = document.getElementById('syntax-highlight');
  const lineNumbers = document.getElementById('line-numbers');
  const lineCountLabel = document.getElementById('line-count-label');
  const btnGenerate = document.getElementById('btn-generate-tokens');
  const btnGenerateDFA = document.getElementById('btn-generate-dfa');
  const lexicalSplit = document.getElementById('lexical-split');
  const tokenTableBody = document.getElementById('token-table-body');
  const fullTokenTableBody = document.getElementById('full-token-table-body');
  const statTotalTokens = document.getElementById('stat-total-tokens');
  const statLexicalErrors = document.getElementById('stat-lexical-errors');
  const statusBanner = document.getElementById('lexer-status-banner');
  const statusText = document.getElementById('lexer-status-text');

  // Tab Counts & Bottom Tags
  const tabCountTokens = document.getElementById('tab-count-tokens');
  const tabCountErrors = document.getElementById('tab-count-errors');
  const tabCountSymbols = document.getElementById('tab-count-symbols');
  const bottomErrorTag = document.getElementById('bottom-error-tag');
  const bottomSymbolTag = document.getElementById('bottom-symbol-tag');

  // Statistics Card Elements
  const statEls = {
    lines: document.getElementById('stat-lines'),
    tokens: document.getElementById('stat-tokens'),
    keywords: document.getElementById('stat-keywords'),
    identifiers: document.getElementById('stat-identifiers'),
    numbers: document.getElementById('stat-numbers'),
    operators: document.getElementById('stat-operators'),
    delimiters: document.getElementById('stat-delimiters'),
    errors: document.getElementById('stat-errors'),
    time: document.getElementById('stat-time')
  };

  // Errors & Symbol Table Elements
  const inlineErrorsBody = document.getElementById('inline-errors-body');
  const tokensTabErrorsBody = document.getElementById('tokens-tab-errors-body');
  const errorsTabContent = document.getElementById('errors-tab-content');
  const btnViewAllErrors = document.getElementById('btn-view-all-errors');
  const symbolTableBody = document.getElementById('symbol-table-body');
  const symbolEmptyState = document.getElementById('symbol-empty-state');

  // Line DFA & Complete DFA Controls
  const lineDfaSelect = document.getElementById('line-dfa-select');
  const btnPrevLine = document.getElementById('btn-prev-line');
  const btnNextLine = document.getElementById('btn-next-line');
  const btnLineDfaFit = document.getElementById('btn-line-dfa-fit');
  const lineDfaBadge = document.getElementById('line-dfa-badge');
  const lineDfaSourcePreview = document.getElementById('line-dfa-source-preview');
  const lineDfaCanvas = document.getElementById('line-dfa-canvas');

  const btnDfaZoomIn = document.getElementById('btn-dfa-zoom-in');
  const btnDfaZoomOut = document.getElementById('btn-dfa-zoom-out');
  const btnDfaFit = document.getElementById('btn-dfa-fit');
  const completeDfaCanvas = document.getElementById('complete-dfa-canvas');

  // Export Buttons
  const btnExportTokens = document.getElementById('btn-export-tokens');
  const btnExportTokensTab = document.getElementById('btn-export-tokens-tab');
  const btnExportSymbols = document.getElementById('btn-export-symbols');
  const btnExportSymbolsTab = document.getElementById('btn-export-symbols-tab');
  const btnExportDfaPng = document.getElementById('btn-export-dfa-png');
  const btnExportDfaSvg = document.getElementById('btn-export-dfa-svg');
  const btnExportLineDfaPng = document.getElementById('btn-export-line-dfa-png');
  const btnExportLineDfaSvg = document.getElementById('btn-export-line-dfa-svg');
  const btnExportCompleteDfaPng = document.getElementById('btn-export-complete-dfa-png');
  const btnExportCompleteDfaSvg = document.getElementById('btn-export-complete-dfa-svg');
  const btnExportErrorPdf = document.getElementById('btn-export-error-pdf');
  const btnExportErrorsTab = document.getElementById('btn-export-errors-tab');

  // Application State
  let lastAnalysis = null;
  let lastSourceAnalyzed = null;
  let lineEntries = [];
  let activeLineIndex = 0;
  let activeTab = 'source';

  const lineGraphView = dfaLib ? new dfaLib.DFAGraphView(lineDfaCanvas) : null;
  const completeGraphView = dfaLib ? new dfaLib.DFAGraphView(completeDfaCanvas) : null;

  function showNotice(message) {
    if (!placeholderNotice) return;
    placeholderNotice.textContent = message;
    window.clearTimeout(showNotice._timer);
    showNotice._timer = window.setTimeout(() => {
      placeholderNotice.textContent = '';
    }, 4000);
  }

  // -------------------------------------------------------
  // 1. Splash Screen Circular Progress & Smooth Transition
  // -------------------------------------------------------
  const SPLASH_DURATION_MS = 2700;
  const startTime = performance.now();

  function tickLoader(now) {
    const progress = Math.min(1, (now - startTime) / 2450);
    if (loaderPercent) {
      loaderPercent.textContent = `${Math.round(progress * 100)}%`;
    }
    if (progress < 1) {
      requestAnimationFrame(tickLoader);
    }
  }
  requestAnimationFrame(tickLoader);

  window.setTimeout(() => {
    if (splashScreen) splashScreen.classList.add('is-hidden');
    if (ideShell) ideShell.classList.add('is-visible');
  }, SPLASH_DURATION_MS);

  // -------------------------------------------------------
  // 2. View & Tab Switching (No Page Reload)
  // -------------------------------------------------------
  function switchView(viewName) {
    navButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.view === viewName);
    });
    lexicalTabTriggers.forEach((btn) => {
      if (btn.classList.contains('nav-item')) btn.classList.remove('is-active');
    });

    if (viewDashboard) viewDashboard.classList.toggle('is-active', viewName === 'dashboard');
    if (viewLexical) viewLexical.classList.toggle('is-active', viewName === 'lexical');
  }

  function switchLexicalTab(tabName) {
    activeTab = tabName;

    lexTabButtons.forEach((btn) => {
      const isSelected = btn.dataset.tab === tabName;
      btn.classList.toggle('is-active', isSelected);
      btn.setAttribute('aria-selected', String(isSelected));
    });

    Object.entries(lexTabPanels).forEach(([key, panel]) => {
      if (panel) panel.classList.toggle('is-active', key === tabName);
    });

    // Ensure fresh analysis when navigating directly to analysis/DFA tabs
    const currentSource = sourceEditor ? sourceEditor.value : '';
    if (tabName !== 'source' && (!lastAnalysis || lastSourceAnalyzed !== currentSource)) {
      runLexicalAnalysis(false);
    }

    // Render DFA graphs only after their panel is visible so canvas dimensions are accurate
    if (tabName === 'line-dfa') {
      requestAnimationFrame(() => renderActiveLineDFA());
    } else if (tabName === 'complete-dfa') {
      requestAnimationFrame(() => renderCompleteProgramDFA());
    }
  }

  navButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      switchView(btn.dataset.view);
    });
  });

  lexicalTabTriggers.forEach((btn) => {
    btn.addEventListener('click', () => {
      switchView('lexical');
      switchLexicalTab(btn.dataset.lexicalTab);
      if (btn.classList.contains('nav-item')) {
        navButtons.forEach((n) => n.classList.remove('is-active'));
        btn.classList.add('is-active');
      }
    });
  });

  lexTabButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      switchLexicalTab(btn.dataset.tab);
    });
  });

  if (btnViewAllErrors) {
    btnViewAllErrors.addEventListener('click', () => switchLexicalTab('errors'));
  }

  if (cardLexical) {
    cardLexical.addEventListener('click', () => switchView('lexical'));
    cardLexical.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        switchView('lexical');
      }
    });
  }

  placeholderButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const moduleName = btn.dataset.placeholder || 'This module';
      showNotice(`${moduleName} UI structure is prepared — module logic is scheduled for an upcoming phase.`);
    });
  });

  // -------------------------------------------------------
  // 3. Populate Provided RobotLang Sample Programs
  // -------------------------------------------------------
  if (lexer && sampleSelect) {
    lexer.SAMPLE_PROGRAMS.forEach((sample) => {
      const option = document.createElement('option');
      option.value = sample.id;
      option.textContent = sample.name;
      sampleSelect.appendChild(option);
    });

    if (lexer.SAMPLE_PROGRAMS.length > 0) {
      sampleSelect.value = lexer.SAMPLE_PROGRAMS[0].id;
      sourceEditor.value = lexer.SAMPLE_PROGRAMS[0].code;
    }

    sampleSelect.addEventListener('change', () => {
      const selected = lexer.SAMPLE_PROGRAMS.find((s) => s.id === sampleSelect.value);
      if (selected) {
        sourceEditor.value = selected.code;
        updateEditorOverlay();
        lexicalSplit.classList.remove('has-tokens');
        lastAnalysis = null;
        lastSourceAnalyzed = null;
      }
    });
  }

  // -------------------------------------------------------
  // 4. Live Line Numbers & RobotLang Syntax Highlighting
  // -------------------------------------------------------
  function escapeHtml(text) {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function highlightRobotLang(source) {
    if (!lexer) return escapeHtml(source);

    const pattern = /(\/\*[\s\S]*?\*\/|#.*|\/\/.*|"(?:[^"\\]|\\.)*"?|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b|[+\-*/=<>(),;:])/g;
    let result = '';
    let lastIndex = 0;
    let match;

    while ((match = pattern.exec(source)) !== null) {
      if (match.index > lastIndex) {
        result += escapeHtml(source.slice(lastIndex, match.index));
      }

      const token = match[0];
      let cls = '';

      if (token.startsWith('#') || token.startsWith('//') || token.startsWith('/*')) {
        cls = 'tok-comment';
      } else if (token.startsWith('"')) {
        cls = 'tok-string';
      } else if (/^\d/.test(token)) {
        cls = 'tok-number';
      } else if (/^[A-Za-z_]/.test(token)) {
        const type = lexer.classifyWord(token);
        if (type === 'KEYWORD') cls = 'tok-keyword';
        else if (type === 'ASSIGNMENT') cls = 'tok-assignment';
        else if (type === 'OPERATOR') cls = 'tok-operator';
        else cls = 'tok-identifier';
      } else if (token === '=') {
        cls = 'tok-assignment';
      } else if ('+-*/<>'.includes(token)) {
        cls = 'tok-operator';
      } else {
        cls = 'tok-delimiter';
      }

      result += `<span class="${cls}">${escapeHtml(token)}</span>`;
      lastIndex = pattern.lastIndex;
    }

    if (lastIndex < source.length) {
      result += escapeHtml(source.slice(lastIndex));
    }

    if (source.endsWith('\n')) {
      result += ' ';
    }

    return result;
  }

  function updateEditorOverlay() {
    if (!sourceEditor || !highlightCode || !lineNumbers) return;

    const code = sourceEditor.value;
    highlightCode.innerHTML = highlightRobotLang(code);

    const lines = code.split('\n').length;
    lineNumbers.innerHTML = Array.from({ length: lines }, (_, idx) => `<div>${idx + 1}</div>`).join('');
    if (lineCountLabel) {
      lineCountLabel.textContent = `${lines} ${lines === 1 ? 'line' : 'lines'}`;
    }
    if (statEls.lines) {
      statEls.lines.textContent = String(code.length === 0 ? 0 : lines);
    }
  }

  if (sourceEditor) {
    sourceEditor.addEventListener('input', updateEditorOverlay);
    sourceEditor.addEventListener('scroll', () => {
      if (syntaxHighlight) {
        syntaxHighlight.scrollTop = sourceEditor.scrollTop;
        syntaxHighlight.scrollLeft = sourceEditor.scrollLeft;
      }
      if (lineNumbers) {
        lineNumbers.scrollTop = sourceEditor.scrollTop;
      }
    });

    sourceEditor.addEventListener('keydown', (event) => {
      if (event.key === 'Tab') {
        event.preventDefault();
        const start = sourceEditor.selectionStart;
        const end = sourceEditor.selectionEnd;
        const val = sourceEditor.value;
        sourceEditor.value = `${val.slice(0, start)}  ${val.slice(end)}`;
        sourceEditor.selectionStart = sourceEditor.selectionEnd = start + 2;
        updateEditorOverlay();
      }
    });

    updateEditorOverlay();
  }

  // -------------------------------------------------------
  // 5. Render Tokens, Errors, Symbol Table & Statistics
  // -------------------------------------------------------
  function buildErrorCardElement(err) {
    const card = document.createElement('div');
    card.className = 'error-card';

    const top = document.createElement('div');
    top.className = 'error-card-top';

    const typeBadge = document.createElement('span');
    typeBadge.className = 'error-type-badge';
    typeBadge.textContent = err.errorType;

    const loc = document.createElement('span');
    loc.className = 'error-loc';
    loc.textContent = `Line ${err.line}, Column ${err.column}`;

    const lex = document.createElement('span');
    lex.className = 'error-lexeme';
    lex.textContent = `Lexeme: "${err.lexeme}"`;

    top.append(typeBadge, lex, loc);

    const desc = document.createElement('div');
    desc.className = 'error-desc';
    desc.textContent = err.description;

    const fix = document.createElement('div');
    fix.className = 'error-fix';
    fix.textContent = `Suggested Fix: ${err.suggestedFix}`;

    card.append(top, desc, fix);
    return card;
  }

  function renderErrorsContainers(errors) {
    const targets = [inlineErrorsBody, tokensTabErrorsBody, errorsTabContent].filter(Boolean);

    targets.forEach((container) => {
      container.innerHTML = '';
      if (!errors || errors.length === 0) {
        const clean = document.createElement('div');
        clean.className = 'error-clean-badge';
        clean.textContent = '✔ No Lexical Errors Found';
        container.appendChild(clean);
        return;
      }

      const frag = document.createDocumentFragment();
      errors.forEach((err) => frag.appendChild(buildErrorCardElement(err)));
      container.appendChild(frag);
    });
  }

  function renderSymbolTable(symbols) {
    if (!symbolTableBody) return;
    symbolTableBody.innerHTML = '';

    if (symbolEmptyState) {
      symbolEmptyState.classList.toggle('is-hidden', symbols.length > 0);
    }

    const frag = document.createDocumentFragment();
    symbols.forEach((entry) => {
      const tr = document.createElement('tr');

      const tdId = document.createElement('td');
      tdId.className = 'col-lexeme';
      tdId.textContent = entry.identifier;

      const tdCat = document.createElement('td');
      tdCat.textContent = entry.category;

      const tdType = document.createElement('td');
      const typePill = document.createElement('span');
      typePill.className = 'type-pill pill-IDENTIFIER';
      typePill.textContent = entry.dataType;
      tdType.appendChild(typePill);

      const tdVal = document.createElement('td');
      tdVal.className = 'col-lexeme';
      tdVal.textContent = entry.currentValue;

      const tdScope = document.createElement('td');
      tdScope.textContent = entry.scope;

      const tdAddr = document.createElement('td');
      const addrSpan = document.createElement('span');
      addrSpan.className = 'addr-pill';
      addrSpan.textContent = entry.memoryAddress;
      tdAddr.appendChild(addrSpan);

      tr.append(tdId, tdCat, tdType, tdVal, tdScope, tdAddr);
      frag.appendChild(tr);
    });

    symbolTableBody.appendChild(frag);
  }

  function renderStatistics(stats) {
    if (!stats) return;
    if (statEls.lines) statEls.lines.textContent = String(stats.totalLines);
    if (statEls.tokens) statEls.tokens.textContent = String(stats.totalTokens);
    if (statEls.keywords) statEls.keywords.textContent = String(stats.keywords);
    if (statEls.identifiers) statEls.identifiers.textContent = String(stats.identifiers);
    if (statEls.numbers) statEls.numbers.textContent = String(stats.numbers);
    if (statEls.operators) statEls.operators.textContent = String(stats.operators);
    if (statEls.delimiters) statEls.delimiters.textContent = String(stats.delimiters);
    if (statEls.errors) {
      statEls.errors.textContent = String(stats.errors);
      const metricBox = statEls.errors.closest('.metric-err');
      if (metricBox) metricBox.classList.toggle('has-errors', stats.errors > 0);
    }
    if (statEls.time) statEls.time.textContent = `${stats.executionTimeMs.toFixed(2)} ms`;
  }

  function populateTokenTable(tbody, tokens, includeCoords) {
    if (!tbody) return;
    tbody.innerHTML = '';

    const fragment = document.createDocumentFragment();
    tokens.forEach((tok) => {
      const tr = document.createElement('tr');

      const tdNo = document.createElement('td');
      tdNo.className = 'col-no';
      tdNo.textContent = String(tok.index);

      const tdLexeme = document.createElement('td');
      tdLexeme.className = 'col-lexeme';
      tdLexeme.textContent = tok.lexeme;

      const tdType = document.createElement('td');
      const pill = document.createElement('span');
      pill.className = `type-pill pill-${tok.type}`;
      pill.textContent = tok.type;
      tdType.appendChild(pill);

      tr.append(tdNo, tdLexeme, tdType);

      if (includeCoords) {
        const tdLine = document.createElement('td');
        tdLine.className = 'col-no';
        tdLine.textContent = String(tok.line);

        const tdCol = document.createElement('td');
        tdCol.className = 'col-no';
        tdCol.textContent = String(tok.column);

        tr.append(tdLine, tdCol);
      }

      fragment.appendChild(tr);
    });

    tbody.appendChild(fragment);
  }

  function populateLineDropdown(entries) {
    if (!lineDfaSelect) return;
    lineDfaSelect.innerHTML = '';
    entries.forEach((entry, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      const snippet = entry.text.trim() ? entry.text.trim().slice(0, 26) : '(empty line)';
      opt.textContent = `Line ${entry.lineNumber}: ${snippet}`;
      lineDfaSelect.appendChild(opt);
    });

    if (activeLineIndex >= entries.length) activeLineIndex = 0;
    lineDfaSelect.value = String(activeLineIndex);
  }

  function runLexicalAnalysis(revealSplitPanel = true) {
    if (!lexer) return null;

    const source = sourceEditor ? sourceEditor.value : '';
    const isEmpty = source.trim().length === 0;
    const result = lexer.tokenize(source);

    lastAnalysis = result;
    lastSourceAnalyzed = source;
    lineEntries = lexer.groupByLine(source, result);

    statTotalTokens.textContent = String(result.totalTokens);
    statLexicalErrors.textContent = String(result.errorCount);

    const errChip = statLexicalErrors.closest('.stat-errors');
    if (errChip) errChip.classList.toggle('has-errors', result.errorCount > 0);

    if (tabCountTokens) tabCountTokens.textContent = String(result.totalTokens);
    if (tabCountErrors) {
      tabCountErrors.textContent = String(result.errorCount);
      tabCountErrors.classList.toggle('has-errors', result.errorCount > 0);
    }
    if (tabCountSymbols) tabCountSymbols.textContent = String(result.symbolTable.length);
    if (bottomErrorTag) bottomErrorTag.textContent = `${result.errorCount} ${result.errorCount === 1 ? 'Error' : 'Errors'}`;
    if (bottomSymbolTag) bottomSymbolTag.textContent = `${result.symbolTable.length} ${result.symbolTable.length === 1 ? 'Entry' : 'Entries'}`;

    if (isEmpty) {
      statusBanner.className = 'status-banner is-error';
      statusText.textContent = 'Source code is empty. Enter RobotLang code or select a sample program.';
    } else if (result.errorCount > 0) {
      statusBanner.className = 'status-banner is-error';
      statusText.textContent = `${result.errorCount} lexical error(s) detected — ${result.errors[0].message}`;
    } else {
      statusBanner.className = 'status-banner is-success';
      statusText.textContent = 'Lexical analysis completed successfully with 0 errors.';
    }

    populateTokenTable(tokenTableBody, result.tokens, false);
    populateTokenTable(fullTokenTableBody, result.tokens, true);
    renderErrorsContainers(result.errors);
    renderSymbolTable(result.symbolTable);
    renderStatistics(result.statistics);
    populateLineDropdown(lineEntries);

    if (revealSplitPanel && lexicalSplit) {
      lexicalSplit.classList.add('has-tokens');
    }

    return result;
  }

  // -------------------------------------------------------
  // 6. DFA Rendering (Line-by-Line & Complete Program)
  // -------------------------------------------------------
  function renderActiveLineDFA() {
    if (!dfaLib || !lineGraphView || lineEntries.length === 0) return;
    const entry = lineEntries[activeLineIndex] || lineEntries[0];

    if (lineDfaBadge) lineDfaBadge.textContent = `Line ${entry.lineNumber}`;
    if (lineDfaSourcePreview) {
      lineDfaSourcePreview.textContent = entry.text.trim() ? entry.text : '(empty line)';
    }
    if (lineDfaSelect) lineDfaSelect.value = String(activeLineIndex);
    if (btnPrevLine) btnPrevLine.disabled = activeLineIndex <= 0;
    if (btnNextLine) btnNextLine.disabled = activeLineIndex >= lineEntries.length - 1;

    const model = dfaLib.buildLineDFA(entry);
    lineGraphView.render(model);
  }

  function renderCompleteProgramDFA() {
    if (!dfaLib || !completeGraphView || !lastAnalysis) return;
    const model = dfaLib.buildCompleteProgramDFA(lastSourceAnalyzed || '', lastAnalysis);
    completeGraphView.render(model);
  }

  if (btnGenerate) {
    btnGenerate.addEventListener('click', () => {
      runLexicalAnalysis(true);
    });
  }

  if (btnGenerateDFA) {
    btnGenerateDFA.addEventListener('click', () => {
      runLexicalAnalysis(true);
      switchLexicalTab('complete-dfa');
    });
  }

  if (lineDfaSelect) {
    lineDfaSelect.addEventListener('change', () => {
      activeLineIndex = Number(lineDfaSelect.value) || 0;
      renderActiveLineDFA();
    });
  }

  if (btnPrevLine) {
    btnPrevLine.addEventListener('click', () => {
      if (activeLineIndex > 0) {
        activeLineIndex -= 1;
        renderActiveLineDFA();
      }
    });
  }

  if (btnNextLine) {
    btnNextLine.addEventListener('click', () => {
      if (activeLineIndex < lineEntries.length - 1) {
        activeLineIndex += 1;
        renderActiveLineDFA();
      }
    });
  }

  if (btnLineDfaFit && lineGraphView) {
    btnLineDfaFit.addEventListener('click', () => lineGraphView.fit());
  }

  if (btnDfaZoomIn && completeGraphView) {
    btnDfaZoomIn.addEventListener('click', () => completeGraphView.zoomIn());
  }

  if (btnDfaZoomOut && completeGraphView) {
    btnDfaZoomOut.addEventListener('click', () => completeGraphView.zoomOut());
  }

  if (btnDfaFit && completeGraphView) {
    btnDfaFit.addEventListener('click', () => completeGraphView.fit());
  }

  // -------------------------------------------------------
  // 7. Export Actions (CSV, PNG, SVG, PDF)
  // -------------------------------------------------------
  function ensureAnalyzed() {
    const currentSource = sourceEditor ? sourceEditor.value : '';
    if (!lastAnalysis || lastSourceAnalyzed !== currentSource) {
      runLexicalAnalysis(false);
    }
    return lastAnalysis;
  }

  function handleExportTokens() {
    const res = ensureAnalyzed();
    if (exporter && res) {
      exporter.exportTokensCSV(res.tokens);
      showNotice('Exported generated tokens to robotlang_tokens.csv.');
    }
  }

  function handleExportSymbols() {
    const res = ensureAnalyzed();
    if (exporter && res) {
      exporter.exportSymbolTableCSV(res.symbolTable);
      showNotice('Exported symbol table to robotlang_symbol_table.csv.');
    }
  }

  function handleExportDFA(format, forceTarget) {
    const res = ensureAnalyzed();
    if (!exporter || !res || !dfaLib) return;

    const target = forceTarget || (activeTab === 'line-dfa' ? 'line' : 'complete');

    if (target === 'line') {
      const entry = lineEntries[activeLineIndex] || lineEntries[0];
      if (activeTab !== 'line-dfa') {
        lineGraphView.model = dfaLib.buildLineDFA(entry);
      }
      exporter.exportDFA(lineGraphView, format, `robotlang_line_${entry.lineNumber}_dfa`);
      showNotice(`Exported Line ${entry.lineNumber} DFA as ${format.toUpperCase()}.`);
    } else {
      if (activeTab !== 'complete-dfa') {
        completeGraphView.model = dfaLib.buildCompleteProgramDFA(lastSourceAnalyzed || '', res);
      }
      exporter.exportDFA(completeGraphView, format, 'robotlang_complete_dfa');
      showNotice(`Exported Complete Program DFA as ${format.toUpperCase()}.`);
    }
  }

  function handleExportErrorPdf() {
    const res = ensureAnalyzed();
    if (exporter && res) {
      exporter.exportErrorReportPDF(res.errors, res.statistics);
      showNotice('Exported lexical error report to robotlang_error_report.pdf.');
    }
  }

  if (btnExportTokens) btnExportTokens.addEventListener('click', handleExportTokens);
  if (btnExportTokensTab) btnExportTokensTab.addEventListener('click', handleExportTokens);
  if (btnExportSymbols) btnExportSymbols.addEventListener('click', handleExportSymbols);
  if (btnExportSymbolsTab) btnExportSymbolsTab.addEventListener('click', handleExportSymbols);
  if (btnExportDfaPng) btnExportDfaPng.addEventListener('click', () => handleExportDFA('png'));
  if (btnExportDfaSvg) btnExportDfaSvg.addEventListener('click', () => handleExportDFA('svg'));
  if (btnExportLineDfaPng) btnExportLineDfaPng.addEventListener('click', () => handleExportDFA('png', 'line'));
  if (btnExportLineDfaSvg) btnExportLineDfaSvg.addEventListener('click', () => handleExportDFA('svg', 'line'));
  if (btnExportCompleteDfaPng) btnExportCompleteDfaPng.addEventListener('click', () => handleExportDFA('png', 'complete'));
  if (btnExportCompleteDfaSvg) btnExportCompleteDfaSvg.addEventListener('click', () => handleExportDFA('svg', 'complete'));
  if (btnExportErrorPdf) btnExportErrorPdf.addEventListener('click', handleExportErrorPdf);
  if (btnExportErrorsTab) btnExportErrorsTab.addEventListener('click', handleExportErrorPdf);
});
