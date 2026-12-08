/* Build 62 — real .xlsx out of the HTML tables the exports already build.
   window.__poHtmlToXlsx(html) → Blob (Excel 2007+ workbook). Colours, bold,
   borders, alignment, merged cells, frozen panes, column widths, numbers and
   dd-mm-yyyy dates carry over. No library, nothing leaves the machine. */
(function () {
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = u => { let c = 0xffffffff; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const enc = new TextEncoder();
  function zip(files) {
    const now = new Date();
    const dt = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)) & 0xffff;
    const dd = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xffff;
    const parts = [], cent = []; let off = 0;
    files.forEach(f => {
      const nm = enc.encode(f.name), data = enc.encode(f.text), crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, dt, true); h.setUint16(12, dd, true); h.setUint32(14, crc, true);
      h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), nm, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, dt, true); c.setUint16(14, dd, true); c.setUint32(16, crc, true);
      c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nm.length, true);
      c.setUint32(42, off, true);
      cent.push(new Uint8Array(c.buffer), nm);
      off += 30 + nm.length + data.length;
    });
    const csize = cent.reduce((a, x) => a + x.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(cent, [new Uint8Array(e.buffer)]), { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }
  const xe = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
  const colName = i => { let s = ""; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  function argb(v) {
    if (!v) return "";
    v = String(v).trim().toLowerCase();
    let m = v.match(/^#([0-9a-f]{3})$/); if (m) return "FF" + m[1].split("").map(x => x + x).join("").toUpperCase();
    m = v.match(/^#([0-9a-f]{6})$/); if (m) return "FF" + m[1].toUpperCase();
    m = v.match(/^rgba?\((\d+)\D+(\d+)\D+(\d+)/); if (m) return "FF" + [m[1], m[2], m[3]].map(x => (+x).toString(16).padStart(2, "0")).join("").toUpperCase();
    const named = { white: "FFFFFFFF", black: "FF000000", red: "FFFF0000", green: "FF008000", blue: "FF0000FF", gray: "FF808080", grey: "FF808080", yellow: "FFFFFF00" };
    return named[v] || "";
  }
  function css(s) {
    const o = {};
    String(s || "").split(";").forEach(p => { const i = p.indexOf(":"); if (i > 0) o[p.slice(0, i).trim().toLowerCase()] = p.slice(i + 1).trim(); });
    return o;
  }
  const pick = (str, re) => { const m = String(str || "").match(re); return m ? m[0] : ""; };
  window.__poHtmlToXlsx = function (html) {
    html = String(html || "").replace(/^\uFEFF/, "");
    const sheetName = ((html.match(/<x:Name>([^<]*)<\/x:Name>/) || [])[1] || "Sheet1").replace(/[\[\]:*?\/\\]/g, " ").slice(0, 31) || "Sheet1";
    const fr = +((html.match(/<x:SplitHorizontal>(\d+)/) || [])[1] || 0);
    const fc = +((html.match(/<x:SplitVertical>(\d+)/) || [])[1] || 0);
    const doc = new DOMParser().parseFromString(html, "text/html");
    const fonts = ['<font><sz val="10"/><name val="Calibri"/></font>'], fontIx = { base: 0 };
    const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'], fillIx = {};
    const borders = ["<border><left/><right/><top/><bottom/><diagonal/></border>"], bordIx = {};
    const fmts = [], fmtIx = {};
    const xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'], xfIx = {};
    const fmtId = code => { if (!code) return 0; if (code === "0") return 1; if (code === "#,##0") return 3; if (code === "0%") return 9; if (fmtIx[code] == null) { fmtIx[code] = 164 + fmts.length; fmts.push('<numFmt numFmtId="' + fmtIx[code] + '" formatCode="' + xe(code) + '"/>'); } return fmtIx[code]; };
    function styleId(st, fmt) {
      const bold = /bold|[6-9]00/.test(st["font-weight"] || ""), ital = /italic/.test(st["font-style"] || "");
      const col = argb(st.color);
      let sz = 10; const fs = st["font-size"] || ""; const n = parseFloat(fs);
      if (n) sz = /px/.test(fs) ? Math.round(n * 0.75 * 2) / 2 : n;
      const fk = [bold, ital, col, sz].join("|");
      if (fontIx[fk] == null) { fontIx[fk] = fonts.length; fonts.push("<font>" + (bold ? "<b/>" : "") + (ital ? "<i/>" : "") + '<sz val="' + sz + '"/>' + (col ? '<color rgb="' + col + '"/>' : "") + '<name val="Calibri"/></font>'); }
      const bg = argb(st["background-color"] || pick(st.background, /#[0-9a-f]{3,6}\b|rgba?\([^)]*\)|\b(white|black|red|green|blue|gray|grey|yellow)\b/i));
      let fi = 0;
      if (bg) { if (fillIx[bg] == null) { fillIx[bg] = fills.length; fills.push('<fill><patternFill patternType="solid"><fgColor rgb="' + bg + '"/><bgColor indexed="64"/></patternFill></fill>'); } fi = fillIx[bg]; }
      const side = v => { if (!v || /none|^0(px|pt)?(\s|$)/.test(v)) return ""; const c = argb(pick(v, /#[0-9a-f]{3,6}\b|rgba?\([^)]*\)/i)) || "FFBFBFBF"; return c; };
      const all = side(st.border);
      const sides = ["left", "right", "top", "bottom"].map(k => side(st["border-" + k]) || all);
      const bk = sides.join("|");
      let bi = 0;
      if (sides.some(Boolean)) { if (bordIx[bk] == null) { bordIx[bk] = borders.length; borders.push("<border>" + ["left", "right", "top", "bottom"].map((k, i) => sides[i] ? "<" + k + ' style="thin"><color rgb="' + sides[i] + '"/></' + k + ">" : "<" + k + "/>").join("") + "<diagonal/></border>"); } bi = bordIx[bk]; }
      const ha = (st["text-align"] || "").toLowerCase();
      const wrap = /normal|pre-wrap/.test(st["white-space"] || "");
      const va = /top/.test(st["vertical-align"] || "") ? "top" : "center";
      const nf = fmtId(fmt);
      const xk = [fontIx[fk], fi, bi, ha, wrap, va, nf].join("|");
      if (xfIx[xk] == null) {
        xfIx[xk] = xfs.length;
        xfs.push('<xf numFmtId="' + nf + '" fontId="' + fontIx[fk] + '" fillId="' + fi + '" borderId="' + bi + '" xfId="0"' + (nf ? ' applyNumberFormat="1"' : "") + ' applyFont="1"' + (fi ? ' applyFill="1"' : "") + (bi ? ' applyBorder="1"' : "") +
          ' applyAlignment="1"><alignment vertical="' + va + '"' + (/^(left|center|right)$/.test(ha) ? ' horizontal="' + ha + '"' : "") + (wrap ? ' wrapText="1"' : "") + "/></xf>");
      }
      return xfIx[xk];
    }
    const taken = {}, merges = [], widths = [], rowsXml = [];
    let maxC = 0;
    const trs = Array.from(doc.querySelectorAll("tr"));
    trs.forEach((tr, r) => {
      const trSt = css(tr.getAttribute("style"));
      let c = 0; const cells = [];
      Array.from(tr.children).filter(x => /^t[dh]$/i.test(x.tagName)).forEach(td => {
        while (taken[r + "," + c]) c++;
        const cs = Math.max(1, parseInt(td.getAttribute("colspan"), 10) || 1), rs = Math.max(1, parseInt(td.getAttribute("rowspan"), 10) || 1);
        const st = Object.assign({}, trSt, td.tagName.toLowerCase() === "th" ? { "font-weight": "bold" } : {}, css(td.getAttribute("style")));
        td.querySelectorAll("br").forEach(b => b.replaceWith("\n"));
        const raw = (td.textContent || "").replace(/\u00a0/g, " ");
        const txt = raw.replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").trim();
        const msoF = String(st["mso-number-format"] || "").replace(/^['"]|['"]$/g, "").replace(/\\/g, "");
        let v = null, fmt = "", isNum = false;
        const t2 = txt.replace(/,/g, "");
        let m;
        if (/^[+\-]?\d{1,15}(\.\d+)?$/.test(t2) && !/^[+\-]?0\d/.test(t2) && (txt.indexOf(",") < 0 || /^[+\-]?\d{1,3}(,\d{2,3})*(\.\d+)?$/.test(txt))) {
          isNum = true; v = Number(t2);
          fmt = txt[0] === "+" ? "+#,##0;-#,##0;0" : (/#,##0/.test(msoF) || txt.indexOf(",") >= 0 ? "#,##0" : "");
          if (/\.\d/.test(t2) && !fmt) fmt = "";
        } else if ((m = txt.match(/^(-?\d{1,13}(?:\.\d+)?)%$/))) {
          isNum = true; v = Number(m[1]) / 100; fmt = /\./.test(m[1]) ? "0.0%" : "0%";
        } else if ((m = txt.match(/^(\d{2})([-\/])(\d{2})\2(\d{4})$/)) && +m[3] >= 1 && +m[3] <= 12 && +m[1] >= 1 && +m[1] <= 31) {
          isNum = true; v = (Date.UTC(+m[4], +m[3] - 1, +m[1]) - Date.UTC(1899, 11, 30)) / 86400000; fmt = "dd" + m[2] + "mm" + m[2] + "yyyy";
        }
        const s = styleId(st, fmt);
        const ref = colName(c) + (r + 1);
        if (isNum) cells.push('<c r="' + ref + '" s="' + s + '"><v>' + v + "</v></c>");
        else if (txt) cells.push('<c r="' + ref + '" s="' + s + '" t="inlineStr"><is><t xml:space="preserve">' + xe(txt) + "</t></is></c>");
        else cells.push('<c r="' + ref + '" s="' + s + '"/>');
        for (let rr = 0; rr < rs; rr++) for (let cc = 0; cc < cs; cc++) {
          if (rr || cc) { taken[(r + rr) + "," + (c + cc)] = 1; if (!rr) cells.push('<c r="' + colName(c + cc) + (r + 1) + '" s="' + s + '"/>'); }
        }
        if (cs > 1 || rs > 1) merges.push(ref + ":" + colName(c + cs - 1) + (r + rs));
        if (cs === 1 && txt) { const w = Math.max.apply(null, txt.split("\n").map(x => x.length)) * (/bold/.test(st["font-weight"] || "") ? 1.1 : 1) + 2; widths[c] = Math.max(widths[c] || 0, w); }
        c += cs; maxC = Math.max(maxC, c);
      });
      // cells taken by an earlier rowspan sit between; Excel wants them in column order
      cells.sort((a, b) => { const ca = a.match(/r="([A-Z]+)/)[1], cb = b.match(/r="([A-Z]+)/)[1]; return ca.length - cb.length || (ca < cb ? -1 : ca > cb ? 1 : 0); });
      rowsXml.push('<row r="' + (r + 1) + '">' + cells.join("") + "</row>");
    });
    let cols = "";
    for (let i = 0; i < maxC; i++) cols += '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + Math.min(60, Math.max(7, Math.round(widths[i] || 7))) + '" customWidth="1"/>';
    let pane = "";
    if (fr || fc) {
      const ap = fr && fc ? "bottomRight" : fr ? "bottomLeft" : "topRight";
      pane = "<pane" + (fc ? ' xSplit="' + fc + '"' : "") + (fr ? ' ySplit="' + fr + '"' : "") + ' topLeftCell="' + colName(fc) + (fr + 1) + '" activePane="' + ap + '" state="frozen"/><selection pane="' + ap + '"/>';
    }
    const sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      '<sheetViews><sheetView workbookViewId="0">' + pane + "</sheetView></sheetViews>" +
      '<sheetFormatPr defaultRowHeight="15"/>' + (cols ? "<cols>" + cols + "</cols>" : "") +
      "<sheetData>" + rowsXml.join("") + "</sheetData>" +
      (merges.length ? '<mergeCells count="' + merges.length + '">' + merges.map(m => '<mergeCell ref="' + m + '"/>').join("") + "</mergeCells>" : "") +
      '<pageMargins left="0.5" right="0.5" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>';
    const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      (fmts.length ? '<numFmts count="' + fmts.length + '">' + fmts.join("") + "</numFmts>" : "") +
      '<fonts count="' + fonts.length + '">' + fonts.join("") + "</fonts>" +
      '<fills count="' + fills.length + '">' + fills.join("") + "</fills>" +
      '<borders count="' + borders.length + '">' + borders.join("") + "</borders>" +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="' + xfs.length + '">' + xfs.join("") + "</cellXfs>" +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    return zip([
      { name: "[Content_Types].xml", text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
      { name: "_rels/.rels", text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: "xl/workbook.xml", text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="' + xe(sheetName) + '" sheetId="1" r:id="rId1"/></sheets></workbook>' },
      { name: "xl/_rels/workbook.xml.rels", text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { name: "xl/worksheets/sheet1.xml", text: sheet },
      { name: "xl/styles.xml", text: styles }
    ]);
  };
})();
