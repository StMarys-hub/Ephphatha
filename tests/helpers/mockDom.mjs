/**
 * Zero-dependency DOM & Browser Web API shim for Node.js v24 black-box tests.
 */

function parseSimpleSelectorPart(part) {
  const tokens = { tag: null, id: null, classes: [], attrs: [] };
  let rest = part.trim();
  if (!rest) return null;

  // Extract attribute selectors [...]
  rest = rest.replace(/\[([^\]]+)\]/g, (_, inner) => {
    const eqIdx = inner.indexOf('=');
    if (eqIdx === -1) {
      tokens.attrs.push({ name: inner.trim(), value: null });
    } else {
      const name = inner.slice(0, eqIdx).trim();
      let val = inner.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      tokens.attrs.push({ name, value: val });
    }
    return '';
  });

  // Extract #id
  rest = rest.replace(/#([A-Za-z0-9_-]+)/g, (_, id) => {
    tokens.id = id;
    return '';
  });

  // Extract .class
  rest = rest.replace(/\.([A-Za-z0-9_-]+)/g, (_, cls) => {
    tokens.classes.push(cls);
    return '';
  });

  const tag = rest.trim();
  if (tag && tag !== '*') {
    tokens.tag = tag.toUpperCase();
  }
  return tokens;
}

function matchesSimplePart(el, parsed) {
  if (!el || el.nodeType !== 1 || !parsed) return false;
  if (parsed.tag && el.tagName !== parsed.tag) return false;
  if (parsed.id && el.id !== parsed.id) return false;
  for (const cls of parsed.classes) {
    if (!el.classList.contains(cls)) return false;
  }
  for (const attr of parsed.attrs) {
    if (!el.hasAttribute(attr.name)) return false;
    if (attr.value !== null && el.getAttribute(attr.name) !== attr.value) return false;
  }
  return true;
}

function matchesChain(el, parts) {
  if (!parts.length) return false;
  const last = parts[parts.length - 1];
  if (!matchesSimplePart(el, last)) return false;
  if (parts.length === 1) return true;

  let cur = el.parentElement;
  let idx = parts.length - 2;
  while (cur && idx >= 0) {
    if (matchesSimplePart(cur, parts[idx])) {
      idx--;
    }
    cur = cur.parentElement;
  }
  return idx < 0;
}

function matchesSelector(el, selector) {
  const groups = String(selector || '').split(',').map(s => s.trim()).filter(Boolean);
  for (const group of groups) {
    const parts = group.split(/\s+/).map(parseSimpleSelectorPart).filter(Boolean);
    if (matchesChain(el, parts)) return true;
  }
  return false;
}

function toKebabCase(prop) {
  return prop.replace(/[A-Z]/g, m => '-' + m.toLowerCase());
}

function toCamelCase(attr) {
  return attr.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

export class MockTextNode {
  constructor(text, ownerDocument) {
    this.nodeType = 3;
    this.nodeName = '#text';
    this._text = String(text ?? '');
    this.ownerDocument = ownerDocument;
    this.parentNode = null;
  }
  get textContent() { return this._text; }
  set textContent(v) { this._text = String(v ?? ''); }
  get parentElement() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null; }
  remove() {
    if (this.parentNode) this.parentNode.removeChild(this);
  }
}

export class MockDocumentFragment {
  constructor(ownerDocument) {
    this.nodeType = 11;
    this.nodeName = '#document-fragment';
    this.ownerDocument = ownerDocument;
    this.childNodes = [];
    this.parentNode = null;
  }
  get children() {
    return this.childNodes.filter(n => n.nodeType === 1);
  }
  appendChild(node) {
    if (!node) return node;
    if (node.nodeType === 11) {
      for (const ch of [...node.childNodes]) {
        this.appendChild(ch);
      }
      return node;
    }
    if (node.parentNode) node.parentNode.removeChild(node);
    node.parentNode = this;
    this.childNodes.push(node);
    return node;
  }
  removeChild(node) {
    const idx = this.childNodes.indexOf(node);
    if (idx !== -1) {
      this.childNodes.splice(idx, 1);
      node.parentNode = null;
    }
    return node;
  }
}

export class MockElement {
  constructor(tagName, ownerDocument) {
    this.nodeType = 1;
    this.tagName = String(tagName || 'DIV').toUpperCase();
    this.nodeName = this.tagName;
    this.ownerDocument = ownerDocument;
    this.childNodes = [];
    this.parentNode = null;
    this._attrs = new Map();
    this._listeners = new Map();
    this._value = '';
    this.checked = false;
    this.disabled = false;
    this.type = '';
    this.placeholder = '';
    this.maxLength = 524288;
    this.href = '';
    this.src = '';
    this.preload = '';
    this.crossOrigin = null;
    this.scrollTop = 0;
    this.scrollHeight = 1000;
    this.offsetWidth = 100;

    const styleObj = {
      _props: new Map(),
      setProperty(k, v) { this._props.set(k, String(v)); this[k] = String(v); },
      removeProperty(k) { this._props.delete(k); delete this[k]; },
      getPropertyValue(k) { return this._props.get(k) || this[k] || ''; }
    };
    this.style = styleObj;

    const self = this;
    this.classList = {
      _set() {
        const cls = self._attrs.get('class') || '';
        return new Set(cls.split(/\s+/).filter(Boolean));
      },
      _save(set) {
        self._attrs.set('class', Array.from(set).join(' '));
      },
      add(...names) {
        const s = this._set();
        names.filter(Boolean).forEach(n => s.add(n));
        this._save(s);
      },
      remove(...names) {
        const s = this._set();
        names.filter(Boolean).forEach(n => s.delete(n));
        this._save(s);
      },
      toggle(name, force) {
        const s = this._set();
        const shouldAdd = force === undefined ? !s.has(name) : Boolean(force);
        if (shouldAdd) s.add(name);
        else s.delete(name);
        this._save(s);
        return shouldAdd;
      },
      contains(name) {
        return this._set().has(name);
      },
      get length() {
        return this._set().size;
      }
    };

    this.dataset = new Proxy({}, {
      get(_, prop) {
        if (typeof prop !== 'string') return undefined;
        return self._attrs.get(`data-${toKebabCase(prop)}`);
      },
      set(_, prop, val) {
        if (typeof prop !== 'string') return true;
        self._attrs.set(`data-${toKebabCase(prop)}`, String(val));
        return true;
      },
      deleteProperty(_, prop) {
        if (typeof prop !== 'string') return true;
        self._attrs.delete(`data-${toKebabCase(prop)}`);
        return true;
      },
      has(_, prop) {
        if (typeof prop !== 'string') return false;
        return self._attrs.has(`data-${toKebabCase(prop)}`);
      }
    });
  }

  get id() { return this._attrs.get('id') || ''; }
  set id(v) { this._attrs.set('id', String(v ?? '')); }

  get className() { return this._attrs.get('class') || ''; }
  set className(v) { this._attrs.set('class', String(v ?? '')); }

  get title() { return this._attrs.get('title') || ''; }
  set title(v) { this._attrs.set('title', String(v ?? '')); }

  get lang() { return this._attrs.get('lang') || ''; }
  set lang(v) { this._attrs.set('lang', String(v ?? '')); }

  get value() { return this._value; }
  set value(v) { this._value = String(v ?? ''); }

  get parentElement() {
    return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
  }

  get children() {
    return this.childNodes.filter(n => n.nodeType === 1);
  }

  get firstElementChild() {
    return this.children[0] || null;
  }

  get textContent() {
    return this.childNodes.map(n => n.textContent).join('');
  }

  set textContent(v) {
    this.childNodes.forEach(c => { c.parentNode = null; });
    this.childNodes = [];
    const str = String(v ?? '');
    if (str !== '') {
      this.appendChild(new MockTextNode(str, this.ownerDocument));
    }
  }

  get innerHTML() {
    return this.textContent;
  }

  set innerHTML(html) {
    this.childNodes.forEach(c => { c.parentNode = null; });
    this.childNodes = [];
    const str = String(html ?? '');
    // Lightweight tag parser for simple templates used in controllers/speech minibar
    const tagRegex = /<(\/?)([a-zA-Z0-9-]+)([^>]*)>|([^<]+)/g;
    const stack = [this];
    let match;
    while ((match = tagRegex.exec(str)) !== null) {
      if (match[4] !== undefined) {
        const txt = match[4];
        if (txt.trim() || stack[stack.length - 1] !== this) {
          stack[stack.length - 1].appendChild(new MockTextNode(txt, this.ownerDocument));
        }
      } else {
        const isClose = match[1] === '/';
        const tag = match[2].toLowerCase();
        const attrStr = match[3] || '';
        const isSelfClose = attrStr.trim().endsWith('/') || ['input', 'br', 'hr', 'img', 'link', 'meta'].includes(tag);
        if (isClose) {
          if (stack.length > 1) stack.pop();
        } else {
          const el = this.ownerDocument.createElement(tag);
          const attrRe = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
          let am;
          while ((am = attrRe.exec(attrStr)) !== null) {
            const aName = am[1];
            if (aName === '/') continue;
            const aVal = am[2] ?? am[3] ?? am[4] ?? '';
            el.setAttribute(aName, aVal);
          }
          stack[stack.length - 1].appendChild(el);
          if (!isSelfClose) stack.push(el);
        }
      }
    }
  }

  setAttribute(name, value) {
    const key = String(name);
    const val = String(value ?? '');
    this._attrs.set(key, val);
    if (key === 'type') this.type = val;
    if (key === 'value') this._value = val;
    if (key === 'disabled') this.disabled = val !== 'false';
    if (key.startsWith('data-') && !this.dataset[toCamelCase(key.slice(5))]) {
      this._attrs.set(key, val);
    }
  }

  getAttribute(name) {
    const val = this._attrs.get(String(name));
    return val === undefined ? null : val;
  }

  removeAttribute(name) {
    this._attrs.delete(String(name));
  }

  hasAttribute(name) {
    return this._attrs.has(String(name));
  }

  appendChild(node) {
    if (!node) return node;
    if (node.nodeType === 11) {
      for (const ch of [...node.childNodes]) {
        this.appendChild(ch);
      }
      return node;
    }
    if (node.parentNode) node.parentNode.removeChild(node);
    node.parentNode = this;
    this.childNodes.push(node);
    return node;
  }

  insertBefore(node, refNode) {
    if (!refNode) return this.appendChild(node);
    if (node.nodeType === 11) {
      for (const ch of [...node.childNodes]) {
        this.insertBefore(ch, refNode);
      }
      return node;
    }
    if (node.parentNode) node.parentNode.removeChild(node);
    const idx = this.childNodes.indexOf(refNode);
    if (idx === -1) return this.appendChild(node);
    node.parentNode = this;
    this.childNodes.splice(idx, 0, node);
    return node;
  }

  removeChild(node) {
    const idx = this.childNodes.indexOf(node);
    if (idx !== -1) {
      this.childNodes.splice(idx, 1);
      node.parentNode = null;
    }
    return node;
  }

  remove() {
    if (this.parentNode) this.parentNode.removeChild(this);
  }

  contains(other) {
    let cur = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentNode;
    }
    return false;
  }

  closest(selector) {
    let cur = this;
    while (cur && cur.nodeType === 1) {
      if (matchesSelector(cur, selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  querySelectorAll(selector) {
    const results = [];
    const walk = (node) => {
      for (const child of node.childNodes) {
        if (child.nodeType === 1) {
          if (matchesSelector(child, selector)) results.push(child);
          walk(child);
        }
      }
    };
    walk(this);
    return results;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }

  addEventListener(type, fn, opts) {
    if (!fn) return;
    if (!this._listeners.has(type)) this._listeners.set(type, []);
    this._listeners.get(type).push({ fn, once: Boolean(opts && opts.once) });
  }

  removeEventListener(type, fn) {
    const list = this._listeners.get(type);
    if (!list) return;
    this._listeners.set(type, list.filter(entry => entry.fn !== fn));
  }

  dispatchEvent(evt) {
    const event = evt && typeof evt === 'object' ? evt : { type: String(evt) };
    if (!event.target) event.target = this;
    event.defaultPrevented = false;
    event.propagationStopped = false;
    event.preventDefault = () => { event.defaultPrevented = true; };
    event.stopPropagation = () => { event.propagationStopped = true; };

    let cur = this;
    while (cur) {
      event.currentTarget = cur;
      const list = cur._listeners?.get(event.type);
      if (list && list.length) {
        for (const entry of [...list]) {
          if (entry.once) cur.removeEventListener(event.type, entry.fn);
          entry.fn.call(cur, event);
        }
      }
      if (event.propagationStopped || !event.bubbles) break;
      cur = cur.parentNode;
    }
    return !event.defaultPrevented;
  }

  click() {
    this.dispatchEvent({ type: 'click', bubbles: true });
  }

  focus() {
    if (this.ownerDocument) this.ownerDocument.activeElement = this;
  }

  blur() {
    if (this.ownerDocument && this.ownerDocument.activeElement === this) {
      this.ownerDocument.activeElement = this.ownerDocument.body;
    }
  }

  scrollIntoView() {}
}

export class MockDocument {
  constructor() {
    this.nodeType = 9;
    this.documentElement = new MockElement('html', this);
    this.head = new MockElement('head', this);
    this.body = new MockElement('body', this);
    this.documentElement.appendChild(this.head);
    this.documentElement.appendChild(this.body);
    this.readyState = 'complete';
    this.visibilityState = 'visible';
    this.activeElement = this.body;
    this._listeners = new Map();
    this.execCommand = () => false;
  }

  createElement(tag) {
    return new MockElement(tag, this);
  }

  createTextNode(text) {
    return new MockTextNode(text, this);
  }

  createDocumentFragment() {
    return new MockDocumentFragment(this);
  }

  getElementById(id) {
    const targetId = String(id);
    let found = null;
    const walk = (node) => {
      if (found) return;
      for (const child of node.childNodes) {
        if (child.nodeType === 1) {
          if (child.id === targetId) {
            found = child;
            return;
          }
          walk(child);
        }
      }
    };
    walk(this.documentElement);
    return found;
  }

  querySelectorAll(selector) {
    return this.documentElement.querySelectorAll(selector);
  }

  querySelector(selector) {
    return this.documentElement.querySelector(selector);
  }

  addEventListener(type, fn, opts) {
    if (!fn) return;
    if (!this._listeners.has(type)) this._listeners.set(type, []);
    this._listeners.get(type).push({ fn, once: Boolean(opts && opts.once) });
  }

  removeEventListener(type, fn) {
    const list = this._listeners.get(type);
    if (!list) return;
    this._listeners.set(type, list.filter(entry => entry.fn !== fn));
  }

  dispatchEvent(evt) {
    const event = evt && typeof evt === 'object' ? evt : { type: String(evt) };
    event.target = event.target || this;
    event.currentTarget = this;
    event.preventDefault = event.preventDefault || (() => {});
    event.stopPropagation = event.stopPropagation || (() => {});
    const list = this._listeners.get(event.type) || [];
    for (const entry of [...list]) {
      if (entry.once) this.removeEventListener(event.type, entry.fn);
      entry.fn.call(this, event);
    }
    return true;
  }
}

export class MockStorage {
  constructor() {
    this._map = new Map();
  }
  get length() { return this._map.size; }
  key(i) { return Array.from(this._map.keys())[i] ?? null; }
  getItem(k) { return this._map.has(String(k)) ? this._map.get(String(k)) : null; }
  setItem(k, v) { this._map.set(String(k), String(v)); }
  removeItem(k) { this._map.delete(String(k)); }
  clear() { this._map.clear(); }
}

export function installMockBrowserEnv({
  onLine = true,
  fetchImpl = null,
  credentials = null,
  mediaSession = null
} = {}) {
  const doc = new MockDocument();
  const localStorage = new MockStorage();
  const sessionStorage = new MockStorage();
  const windowListeners = new Map();
  const timers = [];

  const origSetTimeout = globalThis.setTimeout;
  const origSetInterval = globalThis.setInterval;
  const origClearTimeout = globalThis.clearTimeout;
  const origClearInterval = globalThis.clearInterval;

  globalThis.setTimeout = (fn, ms, ...args) => {
    const id = origSetTimeout(fn, ms, ...args);
    if (id && typeof id.unref === 'function' && Number(ms) >= 10000) {
      id.unref();
    }
    return id;
  };
  globalThis.setInterval = (fn, ms, ...args) => {
    const id = origSetInterval(fn, ms, ...args);
    if (id && typeof id.unref === 'function') {
      id.unref();
    }
    return id;
  };

  class MockAudio {
    constructor() {
      this._listeners = new Map();
      this.src = '';
      this.preload = 'metadata';
      this.playbackRate = 1;
      this.currentTime = 0;
      this.duration = NaN;
      this.paused = true;
      this.muted = false;
      this.crossOrigin = null;
      this.buffered = { length: 0, end: () => 0 };
      this._attrs = new Map();
    }
    setAttribute(k, v) { this._attrs.set(k, String(v)); }
    addEventListener(type, fn) {
      if (!this._listeners.has(type)) this._listeners.set(type, []);
      this._listeners.get(type).push(fn);
    }
    removeEventListener(type, fn) {
      const list = this._listeners.get(type);
      if (list) this._listeners.set(type, list.filter(f => f !== fn));
    }
    emit(type, payload = {}) {
      const list = this._listeners.get(type) || [];
      for (const fn of [...list]) fn(payload);
    }
    async play() {
      this.paused = false;
      this.emit('play');
    }
    pause() {
      this.paused = true;
      this.emit('pause');
    }
  }

  class MockMediaMetadata {
    constructor(init) {
      Object.assign(this, init);
    }
  }

  const defaultMediaSession = mediaSession || {
    metadata: null,
    playbackState: 'none',
    positionCalls: [],
    actionHandlers: new Map(),
    setActionHandler(name, fn) { this.actionHandlers.set(name, fn); },
    setPositionState(state) { this.positionCalls.push({ ...state }); }
  };

  const navObj = {
    onLine,
    userAgent: 'NodeTestAgent/24.11',
    credentials: credentials || {
      get: async () => null,
      create: async () => null
    },
    mediaSession: defaultMediaSession,
    connection: { saveData: false },
    clipboard: { writeText: async () => {} }
  };

  const winObj = {
    document: doc,
    localStorage,
    sessionStorage,
    navigator: navObj,
    location: {
      hostname: 'localhost',
      protocol: 'https:',
      href: 'https://localhost:3080/',
      search: '',
      reload: () => {}
    },
    crypto: globalThis.crypto,
    indexedDB: null,
    PublicKeyCredential: function PublicKeyCredential() {},
    MediaMetadata: MockMediaMetadata,
    Audio: MockAudio,
    scrollY: 0,
    scrollTo: () => {},
    getSelection: () => '',
    alert: () => {},
    confirm: () => true,
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, []);
      windowListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = windowListeners.get(type);
      if (list) windowListeners.set(type, list.filter(f => f !== fn));
    },
    dispatchEvent(evt) {
      const event = evt && typeof evt === 'object' ? evt : { type: String(evt) };
      const list = windowListeners.get(event.type) || [];
      for (const fn of [...list]) fn(event);
    }
  };

  globalThis.window = winObj;
  globalThis.document = doc;
  globalThis.localStorage = localStorage;
  globalThis.sessionStorage = sessionStorage;
  Object.defineProperty(globalThis, 'navigator', {
    value: navObj,
    configurable: true,
    writable: true
  });
  globalThis.Audio = MockAudio;
  globalThis.MediaMetadata = MockMediaMetadata;
  globalThis.alert = winObj.alert;
  globalThis.confirm = winObj.confirm;
  if (fetchImpl) globalThis.fetch = fetchImpl;

  const origBroadcastChannel = globalThis.BroadcastChannel;
  globalThis.BroadcastChannel = class MockBroadcastChannel {
    constructor(name) {
      this.name = name;
      this._listeners = [];
    }
    addEventListener(type, fn) {
      if (type === 'message' && fn) this._listeners.push(fn);
    }
    removeEventListener(type, fn) {
      this._listeners = this._listeners.filter(f => f !== fn);
    }
    postMessage() {}
    close() {}
    unref() {}
  };

  return {
    document: doc,
    window: winObj,
    location: winObj.location,
    localStorage,
    sessionStorage,
    navigator: navObj,
    mediaSession: defaultMediaSession,
    teardown() {
      globalThis.setTimeout = origSetTimeout;
      globalThis.setInterval = origSetInterval;
      globalThis.BroadcastChannel = origBroadcastChannel;
    }
  };
}

/**
 * Ensures key DOM nodes referenced by appController.js & canonicalBibleController.js exist.
 */
export function ensureAppControllerDom(doc) {
  const addEl = (tag, id, attrs = {}, parent = doc.body) => {
    let el = doc.getElementById(id);
    if (!el) {
      el = doc.createElement(tag);
      el.id = id;
      for (const [k, v] of Object.entries(attrs)) {
        if (k === 'className') el.className = v;
        else if (k === 'type') el.type = v;
        else if (k === 'value') el.value = v;
        else if (k === 'checked') el.checked = Boolean(v);
        else if (k === 'textContent') el.textContent = v;
        else el.setAttribute(k, v);
      }
      parent.appendChild(el);
    }
    return el;
  };

  addEl('main', 'workspace-shell');
  const nav = addEl('nav', 'bottom-nav');
  for (const tab of ['home', 'sanctuary', 'curriculum', 'bible', 'fellowship', 'vault']) {
    const sec = addEl('section', `view-${tab}`, { className: tab === 'sanctuary' ? '' : 'hidden' });
    if (tab === 'vault') {
      addEl('div', 'vault-bookmarks-list', {}, sec);
      addEl('div', 'vault-journals-list', {}, sec);
    }
    const btn = doc.createElement('button');
    btn.setAttribute('data-nav-tab', tab);
    nav.appendChild(btn);
  }

  // Top bar & toast
  addEl('button', 'btn-header-auth');
  addEl('span', 'header-cloud-sync-pill', { className: 'cloud-sync-pill hidden' });
  addEl('div', 'header-streak-count');
  addEl('div', 'telemetry-inspector', { className: 'hidden' });

  // Reading view elements
  addEl('div', 'periods-strip');
  addEl('select', 'day-select-dropdown');
  addEl('div', 'verse-jump-pills');
  addEl('div', 'verses-list');
  addEl('div', 'reading-slots-tabs');
  addEl('div', 'day-hero-card');
  addEl('p', 'journal-prompt-text');
  addEl('textarea', 'journal-textarea');
  addEl('span', 'journal-cipher-preview');
  addEl('button', 'btn-save-journal', { type: 'button' });
  addEl('div', 'user-profile-status-note');

  // Auth modal elements
  addEl('div', 'auth-modal-backdrop', { className: 'hidden' });
  addEl('div', 'auth-modal-alert', { className: 'hidden' });
  addEl('button', 'btn-tab-signin');
  addEl('button', 'btn-tab-create');
  const formSignIn = addEl('form', 'form-auth-signin');
  addEl('input', 'input-auth-login-name', { type: 'text' }, formSignIn);
  addEl('input', 'input-auth-login-pin', { type: 'password' }, formSignIn);
  const formCreate = addEl('form', 'form-auth-create');
  addEl('input', 'input-auth-reg-name', { type: 'text' }, formCreate);
  addEl('input', 'input-auth-reg-contact', { type: 'text' }, formCreate);
  addEl('input', 'input-auth-reg-pin', { type: 'password' }, formCreate);
  addEl('input', 'chk-auth-enable-biometrics', { type: 'checkbox', checked: false }, formCreate);
  addEl('button', 'btn-auth-biometric-signin', { type: 'button' });

  // Canonical Bible elements
  addEl('div', 'bible-catalog-view');
  addEl('div', 'bible-reader-view', { className: 'hidden' });
  addEl('div', 'bible-books-grid');
  addEl('div', 'bible-verse-jump-pills');
  addEl('div', 'bible-verses-stream');
  addEl('div', 'bible-verse-search-results', { className: 'hidden' });
  addEl('div', 'bible-search-results', { className: 'hidden' });
  addEl('input', 'bible-search-input', { type: 'text' });
  addEl('button', 'btn-clear-bible-search', { type: 'button' });
  addEl('button', 'btn-search-mode-books', { type: 'button' });
  addEl('button', 'btn-search-mode-verses', { type: 'button' });
  addEl('span', 'bible-reader-title-en');
  addEl('span', 'bible-reader-title-ml');
  addEl('span', 'bible-reader-meta');
  addEl('select', 'bible-chapter-select');
  addEl('div', 'bible-reader-footer-nav');

  // Audio bar elements
  addEl('div', 'audio-player-bar');
  addEl('span', 'audio-track-title');
  addEl('input', 'audio-scrubber', { type: 'range' });
  addEl('span', 'audio-time-current');
  addEl('span', 'audio-time-duration');
}
