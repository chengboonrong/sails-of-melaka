import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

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
    assert.ok(['fonts.googleapis.com', 'fonts.gstatic.com', 'www.youtube-nocookie.com'].includes(new URL(url).hostname), url);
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
  assert.match(html, /<noscript>[\s\S]*Gamepad support[\s\S]*The Chapter One preview is playable end to end[\s\S]*Direction set/);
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
