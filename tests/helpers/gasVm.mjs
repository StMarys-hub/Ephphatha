/**
 * Node `vm` harness for evaluating `scripts/google-sheets-backend.gs`
 * with stateful mocks for SpreadsheetApp, LockService, PropertiesService, Utilities, ContentService.
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

export class MockRange {
  constructor(sheet, row, col, numRows, numCols) {
    this.sheet = sheet;
    this.row = row;       // 1-based
    this.col = col;       // 1-based
    this.numRows = numRows;
    this.numCols = numCols;
  }

  getValues() {
    const out = [];
    for (let r = 0; r < this.numRows; r++) {
      const srcRow = this.sheet._rows[this.row - 1 + r] || [];
      const rowOut = [];
      for (let c = 0; c < this.numCols; c++) {
        const val = srcRow[this.col - 1 + c];
        rowOut.push(val === undefined ? '' : val);
      }
      out.push(rowOut);
    }
    return out;
  }

  setValues(values) {
    for (let r = 0; r < values.length; r++) {
      const rIdx = this.row - 1 + r;
      if (!this.sheet._rows[rIdx]) this.sheet._rows[rIdx] = [];
      for (let c = 0; c < values[r].length; c++) {
        this.sheet._rows[rIdx][this.col - 1 + c] = values[r][c];
      }
      if (this.sheet._rows[rIdx].length > this.sheet._maxCols) {
        this.sheet._maxCols = this.sheet._rows[rIdx].length;
      }
    }
    return this;
  }

  setValue(val) {
    return this.setValues([[val]]);
  }

  clearContent() {
    for (let r = 0; r < this.numRows; r++) {
      const rIdx = this.row - 1 + r;
      if (!this.sheet._rows[rIdx]) continue;
      for (let c = 0; c < this.numCols; c++) {
        this.sheet._rows[rIdx][this.col - 1 + c] = '';
      }
    }
    return this;
  }

  setNumberFormat() { return this; }
  setFontWeight() { return this; }
  setBackground() { return this; }
  setFontColor() { return this; }
}

export class MockSheet {
  constructor(name, initialRows = []) {
    this.name = name;
    this._rows = initialRows.map(r => [...r]);
    this._maxCols = this._rows.reduce((max, r) => Math.max(max, r.length), 0);
    this.clearContentsCount = 0;
  }

  getName() { return this.name; }
  getLastRow() { return this._rows.length; }
  getLastColumn() {
    return this._rows.reduce((max, r) => Math.max(max, r.length), 0);
  }
  getMaxColumns() { return Math.max(this._maxCols, this.getLastColumn(), 1); }
  getMaxRows() { return Math.max(this._rows.length, 1); }

  insertColumnsAfter(_afterCol, count) {
    this._maxCols = this.getMaxColumns() + count;
    return this;
  }

  appendRow(row) {
    const copy = [...row];
    this._rows.push(copy);
    if (copy.length > this._maxCols) this._maxCols = copy.length;
    return this;
  }

  getRange(row, col, numRows = 1, numCols = 1) {
    return new MockRange(this, row, col, numRows, numCols);
  }

  getDataRange() {
    const lr = Math.max(1, this.getLastRow());
    const lc = Math.max(1, this.getLastColumn());
    return new MockRange(this, 1, 1, lr, lc);
  }

  clearContents() {
    this.clearContentsCount += 1;
    this._rows = [];
    return this;
  }

  setFrozenRows() {}
  autoResizeColumns() {}
}

export class MockSpreadsheet {
  constructor(name = 'Ephphatha_Master_DB', id = 'mock_ss_id', timeZone = 'America/New_York') {
    this.name = name;
    this.id = id;
    this.timeZone = timeZone;
    this.sheets = new Map();
  }

  getName() { return this.name; }
  getId() { return this.id; }
  getSpreadsheetTimeZone() { return this.timeZone; }

  getSheetByName(name) {
    return this.sheets.get(name) || null;
  }

  insertSheet(name) {
    const sheet = new MockSheet(name);
    this.sheets.set(name, sheet);
    return sheet;
  }

  seedSheet(name, rows) {
    const sheet = new MockSheet(name, rows);
    this.sheets.set(name, sheet);
    return sheet;
  }
}

export function createGasTestHarness({ scriptProperties = {}, spreadsheet = null } = {}) {
  const ss = spreadsheet || new MockSpreadsheet();
  const propsMap = new Map(Object.entries(scriptProperties));

  const lockState = {
    depth: 0,
    maxDepth: 0,
    nestedDetected: false,
    events: []
  };

  const scriptLock = {
    waitLock(timeoutMs) {
      if (lockState.depth > 0) {
        lockState.nestedDetected = true;
      }
      lockState.depth += 1;
      if (lockState.depth > lockState.maxDepth) lockState.maxDepth = lockState.depth;
      lockState.events.push({ op: 'waitLock', timeoutMs, depthAfter: lockState.depth });
    },
    releaseLock() {
      lockState.depth = Math.max(0, lockState.depth - 1);
      lockState.events.push({ op: 'releaseLock', depthAfter: lockState.depth });
    }
  };

  const sandbox = {
    console,
    Math,
    Date,
    JSON,
    String,
    Number,
    Boolean,
    Array,
    Object,
    RegExp,
    Error,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ss,
      openById: () => ss
    },
    LockService: {
      getScriptLock: () => scriptLock
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k) => (propsMap.has(String(k)) ? propsMap.get(String(k)) : null),
        setProperty: (k, v) => { propsMap.set(String(k), String(v)); },
        deleteProperty: (k) => { propsMap.delete(String(k)); }
      })
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (str) => ({
        _str: str,
        setMimeType() { return this; },
        getContent() { return this._str; }
      })
    },
    Session: {
      getScriptTimeZone: () => ss.getSpreadsheetTimeZone()
    },
    Utilities: {
      formatDate(date, tz, fmt) {
        if (fmt === 'yyyy-MM-dd') {
          const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone: tz || 'UTC',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
          }).formatToParts(date);
          const get = (t) => parts.find(p => p.type === t)?.value || '';
          return `${get('year')}-${get('month')}-${get('day')}`;
        }
        return date.toISOString();
      }
    }
  };

  const gsPath = path.resolve(process.cwd(), 'scripts/google-sheets-backend.gs');
  const gsCode = fs.readFileSync(gsPath, 'utf8');
  const ctx = vm.createContext(sandbox);
  vm.runInContext(gsCode, ctx, { filename: 'scripts/google-sheets-backend.gs' });

  const parseOut = (textOutput) => JSON.parse(textOutput.getContent());

  return {
    ctx,
    ss,
    lockState,
    propsMap,
    callGet(parameter = {}) {
      return parseOut(ctx.doGet({ parameter }));
    },
    callPost(body = {}, parameter = {}) {
      return parseOut(ctx.doPost({
        parameter,
        postData: { contents: JSON.stringify(body) }
      }));
    }
  };
}
