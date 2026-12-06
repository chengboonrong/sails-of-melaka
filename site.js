import { SITE } from './site-data.js';

export function normalizeUrl(value = '') {
  const url = value.trim();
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
  const input = value.trim();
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
  return value.replace(/[&<>"']/g, character => entities[character]);
}

export function renderUpdates(updates) {
  const formatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return updates
    .filter(({ date }) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
      const parsed = new Date(`${date}T00:00:00Z`);
      return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
    })
    .sort((a, b) => b.date.localeCompare(a.date))
    .map(({ date, title, body }) => `<article class="update"><time datetime="${date}">${formatter.format(new Date(`${date}T00:00:00Z`))}</time><h3>${escapeHtml(title)}</h3><p>${escapeHtml(body)}</p></article>`)
    .join('');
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
    trailer.replaceChildren();
    trailer.hidden = !src;
    if (src) {
      const frame = doc.createElement('iframe');
      frame.src = src;
      frame.title = 'Sails of Melaka trailer';
      frame.loading = 'lazy';
      frame.allowFullscreen = true;
      trailer.append(frame);
    }
  }
  const updates = doc.getElementById('updates-list');
  if (updates) updates.innerHTML = renderUpdates(site.updates);

  const reveals = doc.querySelectorAll('[data-reveal]');
  const Observer = doc.defaultView?.IntersectionObserver;
  doc.documentElement.classList.add('js-motion');
  if (Observer) {
    const observer = new Observer(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      }
    }, { threshold: 0.14 });
    for (const element of reveals) observer.observe(element);
  } else {
    for (const element of reveals) element.classList.add('is-visible');
  }
}

if (typeof document !== 'undefined') init(document, SITE);
