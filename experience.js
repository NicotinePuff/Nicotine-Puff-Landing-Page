'use strict';

const root = document.documentElement;
const film = document.querySelector('.film');
const filmDevice = document.querySelector('.film-spin');
const studio = document.querySelector('#studio');
const collection = document.querySelector('#collection');
const launch = document.querySelector('#launch');
const links = [...document.querySelectorAll('.navigation a'), document.querySelector('.launch-link')];
const toggle = document.querySelector('.motion-toggle');
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');

const numberOfFrames = 24;
const circle = frame => ((frame % numberOfFrames) + numberOfFrames) % numberOfFrames;
const clamp = value => Math.max(0, Math.min(1, value));
const mix = (from, to, progress) => from + (to - from) * progress;
function ease(from, to, value) {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}
function prop(el, name, value, unit = '') {
  el.style.setProperty('--' + name, value.toFixed(3) + unit);
}

const frames = { x: new Map(), y: new Map() };
function imagePath(axis, angle) {
  return 'assets/spin/' + axis + String(circle(angle)).padStart(2, '0') + '.webp';
}
function loadFrame(axis, angle) {
  const index = circle(angle);
  if (frames[axis].has(index)) return frames[axis].get(index);
  const image = new Image();
  image.src = imagePath(axis, index);
  const ready = image.decode().then(() => image, () => {
    frames[axis].delete(index);
    return null;
  });
  frames[axis].set(index, ready);
  return ready;
}
function preload(axis) {
  for (let i = 0; i < numberOfFrames; i++) loadFrame(axis, i);
}
function makeFramePainter(image) {
  let pending;
  return (axis, angle) => {
    const path = imagePath(axis, angle);
    if (path === pending) return;
    pending = path;
    loadFrame(axis, angle).then(asset => {
      if (pending === path && asset) image.src = path;
      else if (pending === path) pending = undefined;
    });
  };
}

const paintFilm = makeFramePainter(filmDevice);
const paintViewer = makeFramePainter(document.querySelector('#viewer-image'));
const viewer = document.querySelector('#viewer-stage');
const angle = document.querySelector('#angle');
const degree = document.querySelector('#angle-display');
const auto = document.querySelector('#spin-toggle');
const axisButtons = [...document.querySelectorAll('[data-axis]')];
const viewerState = { axis: 'x', frame: 0, timer: 0, drag: null, visible: false };

function showAngle(value) {
  viewerState.frame = circle(value);
  angle.value = viewerState.frame;
  const degrees = viewerState.frame * 15;
  angle.setAttribute('aria-valuetext', degrees + ' degrees');
  degree.value = degrees + '°';
  paintViewer(viewerState.axis, viewerState.frame);
}
function stopRotation() {
  clearInterval(viewerState.timer);
  viewerState.timer = 0;
  auto.setAttribute('aria-pressed', 'false');
}
for (const control of axisButtons) {
  control.addEventListener('click', () => {
    if (control.dataset.axis === viewerState.axis) return;
    stopRotation();
    viewerState.axis = control.dataset.axis;
    for (const button of axisButtons) button.setAttribute('aria-pressed', String(button === control));
    preload(viewerState.axis);
    showAngle(0);
  });
}
angle.addEventListener('input', () => {
  stopRotation();
  showAngle(Number(angle.value));
});
viewer.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  stopRotation();
  viewerState.drag = { id: event.pointerId, x: event.clientX, frame: viewerState.frame };
  viewer.setPointerCapture(event.pointerId);
  viewer.classList.add('is-grabbing');
});
viewer.addEventListener('pointermove', event => {
  const drag = viewerState.drag;
  if (!drag || event.pointerId !== drag.id) return;
  showAngle(drag.frame + Math.round((event.clientX - drag.x) / 13));
}, { passive: true });
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  viewer.addEventListener(name, () => {
    viewerState.drag = null;
    viewer.classList.remove('is-grabbing');
  });
}
auto.addEventListener('click', () => {
  if (viewerState.timer) {
    stopRotation();
    return;
  }
  if (reduced || !viewerState.visible) return;
  auto.setAttribute('aria-pressed', 'true');
  viewerState.timer = setInterval(() => showAngle(viewerState.frame + 1), 104);
});
document.querySelector('#viewer-tools').hidden = false;
viewer.classList.add('is-ready');
new IntersectionObserver(([entry]) => {
  viewerState.visible = entry.isIntersecting;
  if (entry.isIntersecting) preload(viewerState.axis);
  else stopRotation();
}, { rootMargin: '140px 0px' }).observe(viewer);

const shortViewport = matchMedia('(max-height: 550px), (max-width: 700px) and (max-height: 590px)');
const premiere = createPremiere(paintFilm, schedule);
let reduced;
let animated;
let override;
try { override = localStorage.getItem('nicotine-puff-motion'); } catch {}

const track = { page: window.scrollY, target: window.scrollY, extent: 1, studio: 1, collection: 1, launch: 1, frame: 0, last: 0 };
const header = document.querySelector('.site-header');

function measure() {
  track.extent = Math.max(1, root.scrollHeight - innerHeight);
  track.studio = studio.offsetTop;
  track.collection = collection.offsetTop;
  track.launch = launch.offsetTop;
  track.target = window.scrollY;
  premiere.measure();
}

function schedule() {
  if (!track.frame && !document.hidden) track.frame = requestAnimationFrame(draw);
}

function setMotion() {
  const previous = animated;
  reduced = override === 'reduce' || (override !== 'full' && motionQuery.matches);
  animated = !reduced && !shortViewport.matches;
  root.dataset.motion = reduced ? 'reduce' : 'full';
  root.classList.toggle('motion-active', !reduced);
  toggle.setAttribute('aria-pressed', String(reduced));
  toggle.title = reduced ? 'Restore motion' : 'Reduce motion';
  auto.disabled = reduced;
  if (reduced) stopRotation();

  const marker = [launch, collection, studio].find(section => section.getBoundingClientRect().top <= header.offsetHeight + 15);
  const before = marker?.getBoundingClientRect().top;
  const chapter = !marker && previous !== undefined && previous !== animated ? premiere.chapterInView() : null;
  premiere.setEnabled(animated);
  if (previous !== undefined && previous !== animated && marker) {
    const shift = marker.getBoundingClientRect().top - before;
    window.scrollBy({ top: shift, behavior: 'auto' });
  } else if (chapter && !premiere.jumpToHash('#' + chapter.id, true, false)) {
    chapter.scrollIntoView({ behavior: 'auto' });
  }
  if (animated) {
    if ('requestIdleCallback' in window) requestIdleCallback(() => preload('x'), { timeout: 1100 });
    else setTimeout(() => preload('x'), 180);
  }
  measure();
  track.page = track.target;
  schedule();
}

toggle.hidden = false;
toggle.addEventListener('click', () => {
  override = reduced ? 'full' : 'reduce';
  try { localStorage.setItem('nicotine-puff-motion', override); } catch {}
  setMotion();
});
motionQuery.addEventListener('change', setMotion);
shortViewport.addEventListener('change', setMotion);

const galleryObserver = new IntersectionObserver(([entry], observer) => {
  if (!entry.isIntersecting) return;
  for (const card of entry.target.children) card.classList.add('is-entering');
  observer.disconnect();
}, { threshold: .2 });
galleryObserver.observe(document.querySelector('.catalog-grid'));

function navigate(hash, smooth) {
  const section = document.getElementById(hash.slice(1));
  if (!section) return;
  if (location.hash !== hash) {
    try { history.pushState(null, '', hash); } catch {}
  }
  if (premiere.jumpToHash(hash)) return;
  const heading = section.querySelector('h1, h2');
  if (heading) {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
  section.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });
}

const playLink = document.querySelector('#film-play');
for (const link of document.querySelectorAll('a[href^="#"]:not(.skip-link)')) {
  link.addEventListener('click', event => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (link === playLink && animated) premiere.play(true);
    else {
      premiere.stop();
      navigate(link.getAttribute('href'), !reduced);
    }
  });
}

function interrupt(event) {
  if (event.type !== 'keydown' || ['Escape', 'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'].includes(event.key)) premiere.stop();
}
for (const name of ['wheel', 'touchmove', 'keydown']) window.addEventListener(name, interrupt, { passive: true });

window.addEventListener('scroll', () => {
  track.target = window.scrollY;
  schedule();
}, { passive: true });
window.addEventListener('resize', () => {
  measure();
  schedule();
}, { passive: true });
window.addEventListener('pageshow', () => {
  measure();
  if (location.hash.startsWith('#premiere-')) premiere.jumpToHash(location.hash, true, false);
  schedule();
});
window.addEventListener('hashchange', () => {
  if (location.hash.startsWith('#premiere-')) premiere.jumpToHash(location.hash, true, false);
});
document.fonts?.ready.then(() => {
  measure();
  schedule();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancelAnimationFrame(track.frame);
    track.frame = 0;
    premiere.stop();
    stopRotation();
  } else {
    track.last = performance.now();
    measure();
    schedule();
  }
});

let active = -1;
function draw(now) {
  track.frame = 0;
  if (document.hidden) return;
  const playing = premiere.tick(now);
  track.target = window.scrollY;
  const elapsed = Math.min(48, Math.max(0, now - track.last));
  track.last = now;
  const response = 1 - Math.exp(-elapsed / 67);
  track.page = reduced ? track.target : mix(track.page, track.target, response);
  if (Math.abs(track.page - track.target) < .3) track.page = track.target;

  const page = track.page;
  prop(root, 'page-progress', clamp(page / track.extent));
  const lead = innerHeight * .36;
  const current = page + lead >= track.launch ? 3 : page + lead >= track.collection ? 2 : page + lead >= track.studio ? 1 : 0;
  if (current !== active) {
    active = current;
    links.forEach((link, index) => index === current ? link.setAttribute('aria-current', 'location') : link.removeAttribute('aria-current'));
  }
  if (reduced) return;
  const visible = premiere.draw(page, elapsed, response);
  if (page + innerHeight > track.launch) {
    prop(launch, 'rays', mix(-31, 10, ease(track.launch - innerHeight, track.launch + launch.offsetHeight, page)), 'deg');
  }
  if (visible || playing || Math.abs(track.target - page) > .35) schedule();
}

setMotion();
