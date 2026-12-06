import { SITE } from './site-data.js';

export function normalizeUrl(value = '') {
  const url = String(value ?? '').trim();
  return url.startsWith('https://') ? url : '';
}

export function followLinks(links) {
  return [['discord', 'Discord'], ['x', 'X'], ['youtube', 'YouTube']]
    .map(([key, name]) => ({ name, href: normalizeUrl(links[key]) }))
    .filter(link => link.href);
}

export function heroAction(links) {
  const badges = ['appStore', 'googlePlay']
    .map(store => ({ store, href: normalizeUrl(links[store]) }))
    .filter(badge => badge.href);
  if (badges.length) return { kind: 'store', badges };
  const beta = normalizeUrl(links.beta);
  if (beta) return { kind: 'beta', href: beta, label: 'Join the beta' };
  return { kind: 'soon', href: followLinks(links)[0]?.href ?? null, label: 'Beta coming soon' };
}

export function trailerEmbedUrl(value) {
  const input = String(value ?? '').trim();
  const validId = /^[A-Za-z0-9_-]{11}$/;
  let id = input;
  if (!validId.test(id)) {
    try {
      const url = new URL(input);
      if (url.protocol !== 'https:') return null;
      if (url.hostname === 'youtu.be') id = url.pathname.slice(1);
      else if (['youtube.com', 'www.youtube.com'].includes(url.hostname)) {
        if (url.pathname === '/watch') id = url.searchParams.get('v');
        else if (url.pathname.startsWith('/embed/')) id = url.pathname.slice(7);
        else return null;
      } else return null;
    } catch {
      return null;
    }
  }
  return validId.test(id ?? '') ? `https://www.youtube-nocookie.com/embed/${id}` : null;
}

function escapeHtml(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(value ?? '').replace(/[&<>"']/g, character => entities[character]);
}

export function renderUpdates(updates) {
  const formatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return updates
    .filter(({ date, title }) => {
      if (typeof title !== 'string' || !title.trim()) return false;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
      const parsed = new Date(`${date}T00:00:00Z`);
      return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
    })
    .sort((a, b) => b.date.localeCompare(a.date))
    .map(({ date, title, body }) => `<article class="update"><time datetime="${date}">${formatter.format(new Date(`${date}T00:00:00Z`))}</time><h3>${escapeHtml(title)}</h3><p>${escapeHtml(body)}</p></article>`)
    .join('');
}

const MUSIC_KEY = 'sails-of-melaka-music';

// Background music: tries to autoplay; browsers that block sound until a gesture start it on the
// first click or key press. The toggle always works and the visitor's choice is remembered.
// The label follows the element's own play/pause events, so outside pauses (calls, media keys) show.
export async function initMusic(doc, storage) {
  const audio = doc.getElementById('music');
  const toggle = doc.getElementById('music-toggle');
  if (!audio || !toggle) return;
  const remember = value => { try { storage?.setItem(MUSIC_KEY, value); } catch {} };
  const show = on => { toggle.textContent = on ? 'Music: on' : 'Music: off'; };
  const tryPlay = () => { try { return Promise.resolve(audio.play()); } catch (error) { return Promise.reject(error); } };
  audio.addEventListener('play', () => show(true));
  audio.addEventListener('pause', () => show(false));
  // Only click and keydown grant user activation; touch pointerdown does not.
  const gestures = ['click', 'keydown'];
  const ignoredKeys = ['Tab', 'Escape', 'Shift', 'Control', 'Alt', 'Meta'];
  let chosen = false;
  const stopWaiting = () => gestures.forEach(type => doc.removeEventListener(type, unlock));
  function unlock(event) {
    if (chosen || event?.target === toggle) return; // the toggle's own click decides
    if (event?.target?.matches?.('video[data-loop]')) return; // pausing a clip should not start sound
    if (event?.type === 'keydown' && (ignoredKeys.includes(event.key) || event.ctrlKey || event.metaKey)) return;
    tryPlay().then(stopWaiting, () => {}); // keep waiting if this gesture was refused
  }
  toggle.addEventListener('click', () => {
    chosen = true;
    stopWaiting();
    if (audio.paused) {
      remember('on');
      tryPlay().catch(() => {});
    } else {
      audio.pause();
      remember('off');
    }
  });
  toggle.hidden = false;
  audio.volume = 0.4; // ignored on iOS, which plays media at device volume
  show(false);
  let stored = null;
  try { stored = storage?.getItem(MUSIC_KEY); } catch {}
  if (stored === 'off') return;
  try {
    await tryPlay();
  } catch {
    if (!chosen) gestures.forEach(type => doc.addEventListener(type, unlock));
  }
}

// Gameplay loops play only while on screen. Click, Enter or Space pauses or resumes one, and a
// clip the visitor paused stays paused when scrolled back into view. A refused play() gets controls.
function initClips(clips, Observer, reduced) {
  if (!clips.length) return;
  if (!Observer || reduced) {
    for (const clip of clips) { clip.controls = true; clip.removeAttribute?.('tabindex'); }
    return;
  }
  const userPaused = new Set();
  const play = clip => Promise.resolve(clip.play()).catch(() => { clip.controls = true; });
  const flip = clip => {
    if (clip.controls) return; // native controls took over after a refused play()
    if (clip.paused) { userPaused.delete(clip); play(clip); }
    else { userPaused.add(clip); clip.pause(); }
  };
  const observer = new Observer(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) target.pause();
      else if (!userPaused.has(target)) play(target);
    }
  }, { threshold: 0.25 });
  for (const clip of clips) {
    clip.addEventListener('click', () => flip(clip));
    clip.addEventListener('keydown', event => {
      if (clip.controls || (event.key !== 'Enter' && event.key !== ' ')) return;
      event.preventDefault();
      flip(clip);
    });
    observer.observe(clip);
  }
}

export function init(doc, site) {
  const makeLink = (label, href) => {
    const element = doc.createElement(href ? 'a' : 'span');
    element.textContent = label;
    if (href) element.href = href;
    return element;
  };
  const hero = doc.getElementById('hero-action');
  if (hero) {
    const action = heroAction(site.links);
    hero.replaceChildren(...(action.kind === 'store'
      ? action.badges.map(({ store, href }) => makeLink(store === 'appStore' ? 'App Store' : 'Google Play', href))
      : [makeLink(action.label, action.href)]));
  }
  const follow = doc.getElementById('follow');
  if (follow) {
    const links = followLinks(site.links);
    follow.replaceChildren(...links.map(({ name, href }) => makeLink(name, href)));
    follow.hidden = links.length === 0;
  }
  const trailer = doc.getElementById('trailer');
  if (trailer) {
    const src = trailerEmbedUrl(site.trailer);
    trailer.hidden = !src;
    if (src) {
      const poster = trailer.querySelector('.trailer-frame');
      const play = trailer.querySelector('[data-trailer-play]');
      play?.addEventListener('click', () => {
        const frame = doc.createElement('iframe');
        frame.src = `${src}?autoplay=1`;
        frame.title = 'Sails of Melaka trailer';
        frame.allow = 'autoplay; encrypted-media; picture-in-picture';
        frame.allowFullscreen = true;
        poster.replaceChildren(frame);
        frame.focus();
      }, { once: true });
    }
  }

  const updates = doc.getElementById('updates-list');
  if (updates) updates.innerHTML = renderUpdates(site.updates);

  const view = doc.defaultView;
  const reduced = view?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const heroSection = doc.getElementById('hero');
  if (heroSection) {
    if (view?.requestAnimationFrame) view.requestAnimationFrame(() => heroSection.classList.add('is-loaded'));
    else heroSection.classList.add('is-loaded');
  }
  const reveals = doc.querySelectorAll('[data-reveal]');
  const Observer = doc.defaultView?.IntersectionObserver;
  doc.documentElement.classList.add('js-motion');
  if (Observer && !reduced) {
    const observer = new Observer(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      }
    }, { threshold: 0.15 });
    for (const element of reveals) observer.observe(element);
  } else {
    for (const element of reveals) element.classList.add('is-visible');
  }

  initClips(doc.querySelectorAll('video[data-loop]'), Observer, reduced);

  let storage;
  try { storage = view?.localStorage; } catch {}
  initMusic(doc, storage);

  const banner = doc.getElementById('banner');
  const bannerImg = doc.getElementById('bannerImg');
  if (banner && bannerImg && !reduced) {
    let ticking = false;
    view.addEventListener('scroll', () => {
      if (!ticking) {
        view.requestAnimationFrame(() => {
          const rect = banner.getBoundingClientRect();
          const vh = view.innerHeight || 800;
          if (rect.bottom > 0 && rect.top < vh) {
            const progress = (vh - rect.top) / (vh + rect.height);
            const offset = (progress - 0.5) * -60;
            bannerImg.style.transform = `translateY(${(-9 + offset * 0.15).toFixed(2)}%)`;
          }
          ticking = false;
        });
        ticking = true;
      }
    }, { passive: true });
  }
}

if (typeof document !== 'undefined') init(document, SITE);
