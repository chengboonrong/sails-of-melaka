import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeUrl, heroAction, followLinks, trailerEmbedUrl, renderUpdates, init, initMusic } from '../site.js';
import { SITE } from '../site-data.js';

const seeds = [
  { date: '2026-12-04', title: 'Direction set', body: 'Sails of Melaka will be released chapter by chapter, with no gacha. Each run is aiming for six to eight minutes.' },
  { date: '2026-12-05', title: 'The Chapter One preview is playable end to end', body: "Three waves at the docks, the market, the outer gate and the duel with Sang Kelembai, closing on the fleet's return to harbour." },
  { date: '2026-12-06', title: 'Gamepad support', body: 'Chapter One now plays with a gamepad as well as touch.' },
];

test('URLs are trimmed and require HTTPS', () => {
  assert.equal(normalizeUrl('  https://a.b/c '), 'https://a.b/c');
  for (const value of ['http://a.b', 'javascript:alert(1)', '']) assert.equal(normalizeUrl(value), '');
});

test('hero action prioritizes stores, beta, then ordered follow links', () => {
  assert.deepEqual(heroAction({}), { kind: 'soon', href: null, label: 'Beta coming soon' });
  assert.deepEqual(heroAction({ discord: ' https://discord.com/a ', x: 'https://x.com/a' }), { kind: 'soon', href: 'https://discord.com/a', label: 'Beta coming soon' });
  assert.deepEqual(heroAction({ beta: 'https://a.b/beta' }), { kind: 'beta', href: 'https://a.b/beta', label: 'Join the beta' });
  assert.deepEqual(heroAction({ appStore: 'https://a.b/app', beta: 'https://a.b/beta' }), { kind: 'store', badges: [{ store: 'appStore', href: 'https://a.b/app' }] });
  assert.deepEqual(heroAction({ appStore: 'http://a.b', googlePlay: 'https://a.b/play' }), { kind: 'store', badges: [{ store: 'googlePlay', href: 'https://a.b/play' }] });
});

test('follow links omit empty values and preserve Discord, X, YouTube order', () => {
  assert.deepEqual(followLinks({ x: 'https://x.com/a', discord: ' ' }), [{ name: 'X', href: 'https://x.com/a' }]);
  assert.deepEqual(followLinks({ youtube: 'https://youtube.com/a', discord: 'https://discord.com/a', x: 'https://x.com/a' }).map(link => link.name), ['Discord', 'X', 'YouTube']);
});

test('trailer accepts IDs and supported YouTube URLs only', () => {
  for (const value of ['dQw4w9WgXcQ', 'https://youtu.be/dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3', 'https://youtube.com/embed/dQw4w9WgXcQ']) {
    assert.equal(trailerEmbedUrl(value), 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  }
  for (const value of ['', 'not a video', 'https://evil.com/watch?v=dQw4w9WgXcQ', 'javascript:alert(1)', 'https://youtu.be/short']) assert.equal(trailerEmbedUrl(value), null);
});

test('updates sort newest first without mutating input and escape title and body', () => {
  const updates = [seeds[0], seeds[2], seeds[1]];
  const html = renderUpdates(updates);
  assert.ok(html.indexOf('2026-12-06') < html.indexOf('2026-12-05'));
  assert.ok(html.indexOf('2026-12-05') < html.indexOf('2026-12-04'));
  assert.equal(updates[0], seeds[0]);
  assert.equal(renderUpdates([{ date: '2026-12-04', title: '<b>&', body: '<script>"\'&' }]), '<article class="update"><time datetime="2026-12-04">4 Dec 2026</time><h3>&lt;b&gt;&amp;</h3><p>&lt;script&gt;&quot;&#39;&amp;</p></article>');
});

test('updates skip malformed and impossible dates, accepting real leap days', () => {
  const bad = ['soon', '2026-02-29', '2026-04-31', '2026-00-01', '2026-13-01', '2026-12-00', '2026-1-01'];
  assert.equal(renderUpdates([...bad.map(date => ({ date, title: 'bad', body: '' })), seeds[0]]), renderUpdates([seeds[0]]));
  assert.match(renderUpdates([{ date: '2024-02-29', title: 'Leap day', body: '' }]), /29 Feb 2024/);
  const previous = process.env.TZ;
  try {
    for (const zone of ['America/Los_Angeles', 'Asia/Kuala_Lumpur']) {
      process.env.TZ = zone;
      assert.match(renderUpdates([seeds[0]]), />4 Dec 2026<\/time>/);
    }
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});

test('SITE has exactly the agreed seed data and empty links and trailer', () => {
  assert.deepEqual(SITE, { links: { beta: '', appStore: '', googlePlay: '', discord: '', x: '', youtube: '' }, trailer: '', updates: seeds });
});

function documentStub(ids = []) {
  const element = tag => ({ tag, children: [], focus() { this.focused = true; }, classList: { add(value) { this[value] = true; } }, append(...children) { this.children.push(...children); }, replaceChildren(...children) { this.children = children; }, addEventListener(event, callback) { this[event] = callback; }, querySelector(selector) { return this.parts?.[selector] ?? null; } });
  const slots = Object.fromEntries(ids.map(id => [id, element('div')]));
  if (slots.trailer) {
    const frame = element('div');
    const play = element('button');
    frame.append(element('img'), play);
    slots.trailer.append(frame);
    slots.trailer.parts = { '.trailer-frame': frame, '[data-trailer-play]': play };
  }
  const reveal = element('section');
  return { slots, reveal, documentElement: element('html'), createElement: element, getElementById: id => slots[id] ?? null, querySelectorAll: selector => (selector === '[data-reveal]' ? [reveal] : []) };
}

test('init skips missing slots and reveals content without an observer', () => {
  const doc = documentStub();
  assert.doesNotThrow(() => init(doc, SITE));
  assert.equal(doc.reveal.classList['is-visible'], true);
});

test('init fills slots safely and hides empty follow and trailer', () => {
  const doc = documentStub(['hero-action', 'follow', 'trailer', 'updates-list']);
  init(doc, SITE);
  assert.equal(doc.slots['hero-action'].children[0].tag, 'span');
  assert.equal(doc.slots['hero-action'].children[0].textContent, 'Beta coming soon');
  assert.equal(doc.slots.follow.hidden, true);
  assert.equal(doc.slots.trailer.hidden, true);
  assert.equal(doc.slots['updates-list'].innerHTML, renderUpdates(SITE.updates));
  init(doc, { ...SITE, links: { beta: 'https://a.b', discord: 'https://discord.com/a' }, trailer: 'dQw4w9WgXcQ' });
  assert.equal(doc.slots['hero-action'].children[0].href, 'https://a.b');
  assert.equal(doc.slots.follow.hidden, false);
  assert.equal(doc.slots.follow.children[0].textContent, 'Discord');
  const frame = doc.slots.trailer.querySelector('.trailer-frame');
  assert.equal(frame.children[0].tag, 'img');
  doc.slots.trailer.querySelector('[data-trailer-play]').click();
  assert.equal(frame.children[0].tag, 'iframe');
  assert.equal(frame.children[0].focused, true);
  assert.equal(frame.children[0].src, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1');
  assert.equal(frame.children[0].allow, 'autoplay; encrypted-media; picture-in-picture');
  assert.equal(frame.children[0].title, 'Sails of Melaka trailer');
  assert.equal(frame.children[0].allowFullscreen, true);
  assert.equal(doc.slots.trailer.hidden, false);
});

test('init observes reveals at threshold 0.15 and unobserves visible entries', () => {
  const doc = documentStub();
  let callback;
  let observed;
  let unobserved;
  doc.defaultView = { IntersectionObserver: class {
    constructor(fn, options) { callback = fn; assert.equal(options.threshold, 0.15); }
    observe(target) { observed = target; }
    unobserve(target) { unobserved = target; }
  } };
  init(doc, SITE);
  assert.equal(doc.documentElement.classList['js-motion'], true);
  assert.equal(observed, doc.reveal);
  callback([{ target: doc.reveal, isIntersecting: false }]);
  assert.equal(unobserved, undefined);
  callback([{ target: doc.reveal, isIntersecting: true }]);
  assert.equal(doc.reveal.classList['is-visible'], true);
  assert.equal(unobserved, doc.reveal);
});

test('init loads the hero on animation frame and skips reveal observation for reduced motion', () => {
  const doc = documentStub(['hero', 'banner', 'bannerImg']);
  const listeners = [];
  let animate;
  doc.defaultView = {
    requestAnimationFrame(callback) { animate = callback; },
    matchMedia: () => ({ matches: true }),
    addEventListener(event) { listeners.push(event); },
    IntersectionObserver: class { constructor() { assert.fail('reduced motion must skip observation'); } },
  };
  init(doc, SITE);
  assert.deepEqual(listeners, []);
  assert.equal(doc.slots.hero.classList['is-loaded'], undefined);
  animate();
  assert.equal(doc.slots.hero.classList['is-loaded'], true);
  assert.equal(doc.reveal.classList['is-visible'], true);
});

test('init preserves the reference banner parallax and throttles scroll frames', () => {
  const doc = documentStub(['banner', 'bannerImg']);
  doc.slots.banner.getBoundingClientRect = () => ({ top: 0, bottom: 775, height: 775 });
  doc.slots.bannerImg.style = {};
  let scroll;
  const frames = [];
  doc.defaultView = {
    innerHeight: 800,
    requestAnimationFrame(callback) { frames.push(callback); },
    addEventListener(event, callback, options) { assert.equal(event, 'scroll'); assert.equal(options.passive, true); scroll = callback; },
  };
  init(doc, SITE);
  scroll(); scroll();
  assert.equal(frames.length, 1);
  frames.shift()();
  assert.equal(doc.slots.bannerImg.style.transform, 'translateY(-9.07%)');
});

test('init tolerates missing update body, undefined trailer and null link', () => {
  const doc = documentStub(['hero-action', 'follow', 'trailer', 'updates-list']);
  assert.doesNotThrow(() => init(doc, { ...SITE, updates: [{ date: '2026-12-07', title: 'x' }], trailer: undefined, links: { discord: null } }));
  assert.equal(doc.slots['updates-list'].innerHTML, '<article class="update"><time datetime="2026-12-07">7 Dec 2026</time><h3>x</h3><p></p></article>');
});

test('updates skip missing, empty and non-string titles', () => {
  assert.equal(renderUpdates([undefined, null, '', ' ', 12].map(title => ({ date: '2026-12-07', title }))), '');
});

test('URL helpers accept non-string values and update bodies are stringified', () => {
  for (const value of [undefined, null, 42, false, {}]) {
    assert.equal(normalizeUrl(value), '');
    assert.equal(trailerEmbedUrl(value), null);
  }
  assert.match(renderUpdates([{ date: '2026-12-07', title: 'x', body: 42 }]), /<p>42<\/p>/);
});

function clipStub({ reduced, observer }) {
  const plays = [];
  const video = { controls: false, paused: true, addEventListener() {}, play() { plays.push('play'); return Promise.resolve(); }, pause() { plays.push('pause'); } };
  let callback;
  const doc = {
    documentElement: { classList: { add() {} } },
    getElementById: () => null,
    querySelectorAll: selector => (selector === 'video[data-loop]' ? [video] : []),
    defaultView: {
      matchMedia: () => ({ matches: reduced }),
      IntersectionObserver: observer ? class { constructor(fn) { callback = fn; } observe() {} unobserve() {} } : undefined,
    },
  };
  return { doc, video, plays, fire: isIntersecting => callback([{ target: video, isIntersecting }]) };
}

test('gameplay loops play only while visible', () => {
  const { doc, video, plays, fire } = clipStub({ reduced: false, observer: true });
  init(doc, SITE);
  assert.deepEqual(plays, []);
  fire(true);
  fire(false);
  assert.deepEqual(plays, ['play', 'pause']);
  assert.equal(video.controls, false);
});

test('gameplay loops never autoplay for reduced motion or without an observer; controls are shown', () => {
  for (const options of [{ reduced: true, observer: true }, { reduced: false, observer: false }]) {
    const { doc, video, plays } = clipStub(options);
    init(doc, SITE);
    assert.deepEqual(plays, []);
    assert.equal(video.controls, true);
  }
});

function musicStub({ stored = null, allowed = true, pending = false } = {}) {
  const listeners = {};
  const store = { value: stored, getItem() { return this.value; }, setItem(_, v) { this.value = v; } };
  const audio = {
    paused: true, handlers: {}, calls: 0, settle: null,
    addEventListener(e, fn) { this.handlers[e] = fn; },
    emit(e) { this.handlers[e]?.(); },
    play() {
      this.calls += 1;
      if (pending) {
        this.paused = false; // a pending play() already reports paused === false
        return new Promise((resolve, reject) => { this.settle = ok => (ok ? (this.emit('play'), resolve()) : (this.paused = true, reject(new Error('AbortError')))); });
      }
      if (!allowed) return Promise.reject(new Error('NotAllowedError'));
      this.paused = false; this.emit('play'); return Promise.resolve();
    },
    pause() { this.paused = true; this.emit('pause'); },
  };
  const toggle = { textContent: '', hidden: true, addEventListener(e, fn) { this.click = fn; } };
  const doc = {
    getElementById: id => ({ music: audio, 'music-toggle': toggle })[id] ?? null,
    addEventListener(e, fn) { listeners[e] = fn; },
    removeEventListener(e, fn) { if (listeners[e] === fn) delete listeners[e]; },
  };
  const tick = () => new Promise(r => setTimeout(r, 0));
  return { doc, audio, toggle, store, listeners, tick, allow() { allowed = true; } };
}

test('music autoplays when allowed: label follows playback and no gesture listeners remain', async () => {
  const { doc, audio, toggle, store, listeners } = musicStub();
  await initMusic(doc, store);
  assert.equal(audio.paused, false);
  assert.equal(toggle.textContent, 'Music: on');
  assert.equal(toggle.hidden, false);
  assert.deepEqual(Object.keys(listeners), []);
});

test('blocked autoplay waits for a real gesture (click or key), ignores Tab/Escape, survives failed tries', async () => {
  const m = musicStub({ allowed: false });
  await initMusic(m.doc, m.store);
  assert.equal(m.toggle.textContent, 'Music: off');
  assert.ok(m.listeners.click && m.listeners.keydown);
  assert.equal(m.listeners.pointerdown, undefined);
  const before = m.audio.calls;
  m.listeners.keydown({ type: 'keydown', key: 'Tab' });
  m.listeners.keydown({ type: 'keydown', key: 'Escape' });
  m.listeners.keydown({ type: 'keydown', key: 'c', metaKey: true });
  m.listeners.click({ type: 'click', target: { matches: s => s === 'video[data-loop]' } });
  assert.equal(m.audio.calls, before, 'Tab, Escape, shortcuts and clip clicks do not start music');
  m.listeners.click({ type: 'click' }); // still blocked
  await m.tick();
  assert.ok(m.listeners.click && m.listeners.keydown, 'listeners kept after a refused play');
  m.allow();
  m.listeners.click({ type: 'click' });
  await m.tick();
  assert.equal(m.audio.paused, false);
  assert.equal(m.toggle.textContent, 'Music: on');
  assert.deepEqual(Object.keys(m.listeners), []);
});

test('a click on the toggle itself is left to the toggle', async () => {
  const m = musicStub({ allowed: false });
  await initMusic(m.doc, m.store);
  const before = m.audio.calls;
  m.listeners.click({ type: 'click', target: m.toggle });
  assert.equal(m.audio.calls, before);
});

test('the toggle stops music and remembers it; a stored "off" prevents autoplay; toggling on is remembered', async () => {
  const first = musicStub();
  await initMusic(first.doc, first.store);
  first.toggle.click();
  assert.equal(first.audio.paused, true);
  assert.equal(first.store.value, 'off');
  assert.equal(first.toggle.textContent, 'Music: off');
  const second = musicStub({ stored: 'off' });
  await initMusic(second.doc, second.store);
  assert.equal(second.audio.calls, 0);
  assert.deepEqual(Object.keys(second.listeners), []);
  second.toggle.click();
  await second.tick();
  assert.equal(second.audio.paused, false);
  assert.equal(second.store.value, 'on');
});

test('pressing the toggle while autoplay is pending turns music off for good', async () => {
  const m = musicStub({ pending: true });
  const done = initMusic(m.doc, m.store);
  await m.tick();
  m.toggle.click(); // paused === false while pending, so this is "turn off"
  m.audio.settle(false);
  await done;
  assert.equal(m.audio.paused, true);
  assert.equal(m.store.value, 'off');
  assert.deepEqual(Object.keys(m.listeners), []);
  assert.equal(m.toggle.textContent, 'Music: off');
});

test('a pause from outside the page (call, media keys) updates the label', async () => {
  const m = musicStub();
  await initMusic(m.doc, m.store);
  m.audio.pause();
  assert.equal(m.toggle.textContent, 'Music: off');
});

test('music survives storage that throws and a page without the player', async () => {
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const m = musicStub();
  await initMusic(m.doc, broken);
  assert.equal(m.audio.paused, false);
  m.toggle.click();
  assert.equal(m.audio.paused, true);
  await assert.doesNotReject(initMusic({ getElementById: () => null, addEventListener() {} }, broken));
});

function videoStub({ playRejects = false } = {}) {
  let callback;
  const video = {
    paused: true, controls: false, handlers: {},
    addEventListener(e, fn) { this.handlers[e] = fn; },
    play() { if (playRejects) return Promise.reject(new Error('NotAllowedError')); this.paused = false; return Promise.resolve(); },
    pause() { this.paused = true; },
  };
  const doc = {
    documentElement: { classList: { add() {} } },
    getElementById: () => null,
    querySelectorAll: selector => (selector === 'video[data-loop]' ? [video] : []),
    defaultView: { matchMedia: () => ({ matches: false }), IntersectionObserver: class { constructor(fn) { callback = fn; } observe() {} unobserve() {} } },
  };
  return { doc, video, fire: isIntersecting => callback([{ target: video, isIntersecting }]) };
}

test('a clip can be paused by click or Enter and stays paused when scrolled back into view', async () => {
  const { doc, video, fire } = videoStub();
  init(doc, SITE);
  fire(true);
  assert.equal(video.paused, false);
  video.handlers.click();
  assert.equal(video.paused, true);
  fire(false);
  fire(true);
  assert.equal(video.paused, true);
  let prevented = false;
  video.handlers.keydown({ key: ' ', preventDefault() { prevented = true; } });
  assert.equal(video.paused, false);
  assert.ok(prevented, 'Space must not scroll the page');
  video.handlers.keydown({ key: 'Enter', preventDefault() {} });
  assert.equal(video.paused, true);
});

test('a clip whose play() is refused gets controls instead of freezing', async () => {
  const { doc, video, fire } = videoStub({ playRejects: true });
  init(doc, SITE);
  fire(true);
  await new Promise(r => setTimeout(r, 0));
  assert.equal(video.controls, true);
  video.paused = false; // the browser's own control started it
  video.handlers.click();
  assert.equal(video.paused, false, 'native controls are not fought by the click handler');
});
