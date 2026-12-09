/**
 * RobotLang Export Module
 * Pure client-side exporters for Tokens (CSV), Symbol Table (CSV),
 * DFA Graphs (PNG / SVG), and Lexical Error Report (PDF).
 */
(function (global) {
  'use strict';

  function triggerDownload(blobOrUrl, filename) {
    const link = document.createElement('a');
    let objectUrl = null;

    if (typeof blobOrUrl === 'string') {
      link.href = blobOrUrl;
    } else {
      objectUrl = URL.createObjectURL(blobOrUrl);
      link.href = objectUrl;
    }

    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    if (objectUrl) {
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    }
  }

  function escapeCSV(value) {
    const str = String(value == null ? '' : value);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function exportTokensCSV(tokens) {
    const rows = [['No.', 'Lexeme', 'Token Type', 'Line', 'Column']];
    (tokens || []).forEach((tok) => {
      rows.push([tok.index, tok.lexeme, tok.type, tok.line, tok.column]);
    });
    const csv = rows.map((r) => r.map(escapeCSV).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, 'robotlang_tokens.csv');
  }

  function exportSymbolTableCSV(symbols) {
    const rows = [
      ['Identifier', 'Category', 'Data Type', 'Current Value', 'Scope', 'Memory Address (Virtual)']
    ];
    (symbols || []).forEach((entry) => {
      rows.push([
        entry.identifier,
        entry.category,
        entry.dataType,
        entry.currentValue,
        entry.scope,
        entry.memoryAddress
      ]);
    });
    const csv = rows.map((r) => r.map(escapeCSV).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, 'robotlang_symbol_table.csv');
  }

  function exportDFA(graphView, format, filenameBase) {
    if (!graphView) return false;
    const base = filenameBase || 'robotlang_dfa';

    if (format === 'svg') {
      const svgText = graphView.toSVGString();
      if (!svgText) return false;
      const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8;' });
      triggerDownload(blob, `${base}.svg`);
      return true;
    }

    // PNG format
    const cyPng = graphView.toPNGDataUrl();
    if (cyPng) {
      triggerDownload(cyPng, `${base}.png`);
      return true;
    }

    // Rasterize SVG fallback to PNG via offscreen canvas
    const svgText = graphView.toSVGString();
    if (!svgText) return false;
    const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width || 1200;
      canvas.height = img.height || 640;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#04050a';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      canvas.toBlob((pngBlob) => {
        if (pngBlob) triggerDownload(pngBlob, `${base}.png`);
      }, 'image/png');
    };
    img.src = url;
    return true;
  }

  /**
   * Minimal pure-JS PDF 1.4 generator (ASCII-safe, multi-page).
   * Produces a valid downloadable PDF document for the Lexical Error Report.
   */
  function escapePdfText(str) {
    return String(str)
      .replace(/[^\x20-\x7E]/g, '?')
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)');
  }

  function wrapLine(text, maxChars) {
    const words = String(text || '').split(/\s+/);
    const out = [];
    let current = '';
    words.forEach((w) => {
      if (!current) {
        current = w;
      } else if (current.length + 1 + w.length <= maxChars) {
        current += ` ${w}`;
      } else {
        out.push(current);
        current = w;
      }
    });
    if (current) out.push(current);
    return out.length ? out : [''];
  }

  function buildErrorReportPdfBytes(errors, stats) {
    const lines = [];
    lines.push({ text: 'RobotLang Compiler - Lexical Error Report', bold: true, size: 15 });
    lines.push({ text: `Generated: ${new Date().toISOString().replace('T', ' ').slice(0, 19)} UTC`, bold: false, size: 9 });
    lines.push({ text: '--------------------------------------------------------------------------', bold: false, size: 9 });

    if (stats) {
      lines.push({
        text: `Lines: ${stats.totalLines} | Tokens: ${stats.totalTokens} | Errors: ${stats.errors} | Time: ${stats.executionTimeMs} ms`,
        bold: true,
        size: 10
      });
      lines.push({ text: '', bold: false, size: 9 });
    }

    if (!errors || errors.length === 0) {
      lines.push({ text: 'Status: No Lexical Errors Found.', bold: true, size: 12 });
      lines.push({ text: 'All scanned RobotLang tokens passed lexical validation cleanly.', bold: false, size: 10 });
    } else {
      lines.push({ text: `Detected Lexical Errors (${errors.length}):`, bold: true, size: 12 });
      lines.push({ text: '', bold: false, size: 8 });

      errors.forEach((err, idx) => {
        lines.push({
          text: `${idx + 1}. [${err.errorType}] Line ${err.line}, Column ${err.column} | Lexeme: "${err.lexeme}"`,
          bold: true,
          size: 10
        });
        wrapLine(`   Description: ${err.description}`, 88).forEach((l) => {
          lines.push({ text: l, bold: false, size: 9 });
        });
        wrapLine(`   Suggested Fix: ${err.suggestedFix}`, 88).forEach((l) => {
          lines.push({ text: l, bold: false, size: 9 });
        });
        lines.push({ text: '', bold: false, size: 7 });
      });
    }

    // Paginate lines (~46 lines per Letter page)
    const pagesLines = [];
    const linesPerPage = 44;
    for (let i = 0; i < lines.length; i += linesPerPage) {
      pagesLines.push(lines.slice(i, i + linesPerPage));
    }
    if (pagesLines.length === 0) pagesLines.push([]);

    // Assemble PDF objects
    const objects = [];
    const pageObjIds = [];
    const fontRegularId = 3;
    const fontBoldId = 4;
    let nextId = 5;

    const contentStreams = pagesLines.map((pageLines) => {
      const cmds = ['BT'];
      let y = 752;
      pageLines.forEach((item) => {
        const fontRef = item.bold ? '/F2' : '/F1';
        const size = item.size || 10;
        cmds.push(`${fontRef} ${size} Tf`);
        cmds.push(`1 0 0 1 48 ${y} Tm`);
        cmds.push(`(${escapePdfText(item.text)}) Tj`);
        y -= size + 5;
      });
      cmds.push('ET');
      return cmds.join('\n');
    });

    // Reserve page and content object IDs
    contentStreams.forEach((stream) => {
      const pageId = nextId++;
      const contentId = nextId++;
      pageObjIds.push({ pageId, contentId, stream });
    });

    objects.push({ id: 1, body: '<< /Type /Catalog /Pages 2 0 R >>' });
    objects.push({
      id: 2,
      body: `<< /Type /Pages /Kids [${pageObjIds.map((p) => `${p.pageId} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>`
    });
    objects.push({ id: fontRegularId, body: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>' });
    objects.push({ id: fontBoldId, body: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>' });

    pageObjIds.forEach(({ pageId, contentId, stream }) => {
      objects.push({
        id: pageId,
        body: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
      });
      objects.push({
        id: contentId,
        body: `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
      });
    });

    objects.sort((a, b) => a.id - b.id);

    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    objects.forEach((obj) => {
      offsets.push(pdf.length);
      pdf += `${obj.id} 0 obj\n${obj.body}\nendobj\n`;
    });

    const xrefOffset = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n`;
    pdf += '0000000000 65535 f \n';
    for (let i = 1; i < offsets.length; i += 1) {
      pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

    return pdf;
  }

  function exportErrorReportPDF(errors, stats) {
    const pdfText = buildErrorReportPdfBytes(errors, stats);
    const blob = new Blob([pdfText], { type: 'application/pdf' });
    triggerDownload(blob, 'robotlang_error_report.pdf');
  }

  global.RobotLangExporter = {
    exportTokensCSV,
    exportSymbolTableCSV,
    exportDFA,
    exportErrorReportPDF,
    buildErrorReportPdfBytes
  };
})(window);
