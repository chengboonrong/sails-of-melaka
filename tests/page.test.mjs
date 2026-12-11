import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { SITE } from '../site-data.js';
import { renderUpdates } from '../site.js';

const read = name => existsSync(name) ? readFileSync(name, 'utf8') : '';
const html = read('index.html');
const css = read('styles.css');

test('page title and legal copy use the agreed identity', () => {
  assert.match(html, /<title>Sails of Melaka<\/title>/);
  assert.doesNotMatch(html, /Spirit & Keris|hang_tuah/i);
  assert.match(html, /© 2026 Sails of Melaka/);
  assert.match(html, /fantasy adaptation inspired by the history of Malaysia/);
});

test('page uses only allowed external hosts and factual copy', () => {
  assert.ok(html.length && css.length);
  assert.doesNotMatch(html + css, /images\.tryjuice\.ai/);
  const content = html.replace(/<meta\b[^>]*>/g, tag => tag.replace(/\bcontent="[^"]*"/g, '')).replace(/<link\b(?=[^>]*\brel="canonical")[^>]*>/g, '');
  assert.doesNotMatch(content + css, /chengboonrong\.github\.io/i);
  for (const [url] of (html + css).matchAll(/https:\/\/[^\s"'<>;)]+/g)) {
    if (new URL(url).hostname === 'chengboonrong.github.io') continue;
    assert.ok(['fonts.googleapis.com', 'fonts.gstatic.com', 'www.youtube-nocookie.com', 'testflight.apple.com'].includes(new URL(url).hostname), url);
  }
  const text = html.replace(/<[^>]*>/g, '');
  assert.doesNotMatch(text, /300|pre-order|multiplayer|release date|Steam|web version/i);
  assert.doesNotMatch(text.replace(/no gacha/gi, ''), /gacha/i);
});

test('images have honest alternatives, dimensions and existing relative assets', () => {
  const images = [...html.matchAll(/<img\b[^>]*>/g)];
  assert.equal(images.length, 10);
  for (const [tag] of images) {
    assert.match(tag, /alt="[^"]+"/);
    assert.match(tag, /width="\d+"/);
    assert.match(tag, /height="\d+"/);
  }
  const assets = readdirSync('assets');
  for (const [, value] of html.matchAll(/\b(?:src|href|content)=["']([^"']*)["']/g)) {
    assert.doesNotMatch(value, /^\/(?!\/)/, value);
  }
  for (const [reference] of (html + css).matchAll(/assets\/[^\s"'<>);]+/g)) {
    assert.ok(assets.includes(reference.slice('assets/'.length)), reference);
  }
});

test('page exposes slots, metadata and safe static fallbacks', () => {
  for (const id of ['hero-action', 'follow', 'trailer', 'updates-list']) assert.match(html, new RegExp(`id="${id}"`));
  assert.equal(html.match(/property="og:image" content="([^"]+)"/)?.[1], 'https://chengboonrong.github.io/sails-of-melaka/assets/og.jpg');
  assert.ok(existsSync('assets/og.jpg'));
  assert.match(html, /property="og:image:width" content="1200"/);
  assert.match(html, /property="og:image:height" content="630"/);
  assert.match(html, /property="og:image:alt" content="Melaka harbour at night with a glowing shadow-puppet lantern"/);
  assert.match(html, /property="og:url" content="https:\/\/chengboonrong\.github\.io\/sails-of-melaka\/"/);
  assert.match(html, /name="twitter:image" content="https:\/\/chengboonrong\.github\.io\/sails-of-melaka\/assets\/og\.jpg"/);
  assert.match(html, /<link rel="canonical" href="https:\/\/chengboonrong\.github\.io\/sails-of-melaka\/"/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.match(html, /<section[^>]*id="trailer"[^>]*hidden/);
  assert.match(html, /data-trailer-play/);
  assert.match(html, /id="updates-list">[\s\S]*The iPhone beta is open[\s\S]*Gamepad support[\s\S]*The Chapter One preview is playable end to end[\s\S]*Direction set/);
  assert.ok(html.includes(`id="hero-action"><a href="${SITE.links.beta}">Join the beta</a>`), 'static hero link out of date: copy SITE.links.beta');
  assert.match(html, /<script type="module" src="site.js"><\/script>/);
});

test('reveal hidden selectors require JavaScript motion', () => {
  assert.ok(css.length);
  const withoutReducedMotion = css.replace(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{(?:[^{}]|\{[^{}]*\})*\}/g, '');
  for (const [, selectors, declarations] of withoutReducedMotion.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/opacity:\s*0(?:[;\s]|$)|clip-path:\s*inset\(100%|translateY\(105%\)|brightness\(0\.15\)/.test(declarations)) continue;
    for (const selector of selectors.replace(/\/\*[\s\S]*?\*\//g, '').split(',')) {
      assert.ok(selector.trim().startsWith('.js-motion'), selector);
    }
  }
});

test('illustrations only tell the story; how-it-plays panels show the real game', () => {
  const art = [...html.matchAll(/<img\b[^>]*src="assets\/(title|intro_\d|ending_\d)\.webp"/g)].map(m => m[1]);
  assert.deepEqual(art, ['title', 'intro_2', 'title', 'title'], 'hero, intro, (hidden) trailer poster, footer');
  for (const gone of ['class="banner"', 'class="closing-banner"', 'sp-strip', 'bannerImg']) assert.ok(!html.includes(gone), gone);
  const features = html.match(/<section class="features">[\s\S]*?<\/section>/)[0];
  const clips = [...features.matchAll(/<video data-loop tabindex="0" muted loop playsinline preload="none"[^>]*>\s*<source src="(assets\/gp-clip-\d\.mp4)"/g)].map(m => m[1]);
  assert.deepEqual(clips, ['assets/gp-clip-1.mp4', 'assets/gp-clip-3.mp4']);
  assert.equal(features.match(/work-in-progress build/g)?.length, 2, 'each panel says it is not final art');
  for (const n of [1, 2, 3, 4]) assert.equal(html.split(`gp-clip-${n}.mp4`).length - 1, 1, `clip ${n} appears once`);
});

test('updates are in the HTML, so they show even when the script cannot run, and match site-data.js', () => {
  const list = html.match(/id="updates-list">([\s\S]*?)\n    <\/div>/)[1];
  assert.ok(!list.includes('noscript'));
  assert.equal(list.replace(/\s*\n\s*/g, ''), renderUpdates(SITE.updates), 'index.html updates out of date: copy them from site-data.js');
});

test('privacy page exists, is linked from the footer and uses only local assets and fonts', () => {
  const footer = html.match(/<footer[\s\S]*?<\/footer>/)[0];
  assert.match(footer, /href="privacy\/"/);
  const privacy = read('privacy/index.html');
  assert.match(privacy, /<title>Privacy · Sails of Melaka<\/title>/);
  assert.match(privacy, /does not collect or send any personal data/);
  for (const [, value] of privacy.matchAll(/\b(?:src|href)="([^"]*)"/g)) {
    if (value.startsWith('https://')) assert.ok(['fonts.googleapis.com', 'fonts.gstatic.com', 'chengboonrong.github.io'].includes(new URL(value).hostname), value);
    else assert.ok(value === '../' || existsSync(new URL(value, 'file://' + process.cwd() + '/privacy/').pathname), value);
  }
});

test('footer has no development updates link', () => {
  const footer = html.match(/<footer[\s\S]*?<\/footer>/)[0];
  assert.ok(!footer.includes('href="#updates"'));
});

test('work-in-progress gameplay section: labelled loops and stills that exist and stay small', () => {
  const section = html.match(/<section[^>]*id="gameplay"[\s\S]*?<\/section>/)?.[0] ?? '';
  assert.ok(section, 'gameplay section');
  assert.match(section, /Work-in-progress gameplay/i);
  assert.match(section, /not final/i);
  const videos = [...section.matchAll(/<video\b[^>]*>[\s\S]*?<\/video>/g)].map(([v]) => v);
  assert.equal(videos.length, 2);
  for (const video of videos) {
    const tag = video.match(/<video\b[^>]*>/)[0];
    for (const attr of ['muted', 'loop', 'playsinline', 'data-loop', 'preload="none"', 'tabindex="0"']) assert.ok(tag.includes(attr), `${attr} in ${tag}`);
    assert.doesNotMatch(tag, /\bautoplay\b/);
    assert.match(tag, /poster="assets\/gp-[^"]+\.jpg"/);
    assert.match(tag, /aria-label="[^"]+"/);
    const src = video.match(/<source src="(assets\/gp-[^"]+\.mp4)" type="video\/mp4"/)?.[1];
    assert.ok(src && existsSync(src), video);
    assert.ok(statSync(src).size <= 3 * 1024 * 1024, `${src} over 3 MB`);
  }
  const stills = [...section.matchAll(/<img\b[^>]*>/g)].map(([i]) => i);
  assert.equal(stills.length, 6);
  for (const still of stills) assert.match(still, /loading="lazy"/);
});

test('music: looping Homeward track in two formats, toggle hidden until JavaScript runs', () => {
  const audio = html.match(/<audio\b[^>]*id="music"[^>]*>[\s\S]*?<\/audio>/)?.[0] ?? '';
  assert.ok(audio, 'audio#music');
  assert.match(audio, /\bloop\b/);
  assert.doesNotMatch(audio.match(/<audio\b[^>]*>/)[0], /\bautoplay\b/);
  for (const [file, type] of [['assets/homeward.ogg', 'audio/ogg'], ['assets/homeward.m4a', 'audio/mp4']]) {
    assert.match(audio, new RegExp(`<source src="${file}" type="${type}"`));
    assert.ok(existsSync(file) && statSync(file).size < 1024 * 1024, file);
  }
  assert.match(html, /<body>\s*<audio id="music" loop preload="none">/, 'player sits at the very start of the page');
  assert.match(html, /<button type="button" class="music-toggle" id="music-toggle" hidden>Music: off<\/button>/);
  assert.ok(!html.includes('aria-pressed'), 'the label alone carries the state');
});
