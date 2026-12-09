'use strict';

function createPremiere(paintFrame, requestRender) {
  const film = document.querySelector('.film');
  const stage = film.querySelector('.film-stage');
  const controls = stage.querySelector('.film-controls');
  const toggle = stage.querySelector('.player-toggle');
  const playLink = stage.querySelector('#film-play');
  const label = toggle.querySelector('.player-label');
  const timeline = stage.querySelector('#premiere-seek');
  const timeDisplay = stage.querySelector('#premiere-time');
  const scenes = [...stage.querySelectorAll('.film-scene')];
  const copies = scenes.map(scene => scene.querySelector('.scene-copy'));
  const buttons = [...stage.querySelectorAll('[data-chapter]')];
  const canvas = stage.querySelector('#vapor-field');
  const mist = stage.querySelector('#mist-field');
  const compact = matchMedia('(max-width: 700px)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const motion = { x: 0, y: 0, nextX: 0, nextY: 0 };
  const starts = [0, .138, .284, .43, .573, .715, .856, 1];
  const stops = [0, .21, .359, .505, .646, .79, .936];
  const filmTime = 24000;
  const timelineSteps = filmTime / 100;
  const filmSeconds = filmTime / 1000;

  // Lens moves are shared by the film player, chapter jumps and native scrolling.
  const poses = [
    { at: 0,     x: 73, y: 50, mx: 73, my: 52, zoom: 1.07, mz: 1.04, turn: 22, frame: 0 },
    { at: .086,  x: 76, y: 56, mx: 74, my: 55, zoom: 1.19, mz: 1.12, turn: 19, frame: 0 },
    { at: .21,   x: 76, y: 91, mx: 73, my: 84, zoom: 1.85, mz: 1.67, turn: 17, frame: 0 },
    { at: .25,   x: 75, y: 88, mx: 76, my: 80, zoom: 1.88, mz: 1.74, turn: 12, frame: 0 },
    { at: .359,  x: 74, y: 49, mx: 78, my: 60, zoom: 1.76, mz: 1.65, turn: -13, frame: 0 },
    { at: .402,  x: 73, y: 53, mx: 78, my: 62, zoom: 1.65, mz: 1.59, turn: -15, frame: 0 },
    { at: .505,  x: 75, y: 51, mx: 77, my: 63, zoom: 1.29, mz: 1.24, turn: -20, frame: 12 },
    { at: .553,  x: 73, y: 51, mx: 77, my: 64, zoom: 1.27, mz: 1.22, turn: -13, frame: 22 },
    { at: .646,  x: 75, y: 54, mx: 57, my: 70, zoom: 1.19, mz: 1.03, turn: 52, frame: 36 },
    { at: .685,  x: 74, y: 53, mx: 62, my: 68, zoom: 1.14, mz: 1.04, turn: 39, frame: 39 },
    { at: .79,   x: 73, y: 50, mx: 77, my: 63, zoom: 1.07, mz: 1.12, turn: 12, frame: 54 },
    { at: .86,   x: 76, y: 52, mx: 76, my: 64, zoom: 1.04, mz: 1.09, turn: 22, frame: 70 },
    { at: 1,     x: 88, y: 55, mx: 89, my: 64, zoom: .9, mz: .9, turn: 29, frame: 76 },
  ];

  let enabled = false;
  let playback = null;
  let chapterJump = null;
  let active = -1;
  let lastProgress = -1;
  let clock = 0;
  let lastEffect = 0;
  let renderer;
  let output;
  let pendingFocus;
  let scrubVfx = 0;
  let scrollSpan = 1;
  let filmTop = 0;

  function chooseRenderer() {
    try { renderer = makeVaporField(canvas); } catch { renderer = null; }
    output = canvas;
    if (!renderer) {
      renderer = makeCanvasMist(mist);
      output = mist;
    }
  }

  function measure() {
    filmTop = film.getBoundingClientRect().top + scrollY;
    scrollSpan = Math.max(1, film.offsetHeight - stage.offsetHeight);
    if (enabled) renderer?.resize(compact.matches);
  }

  function progressAt(page) {
    return clamp((page - filmTop) / scrollSpan);
  }

  function showPlayer() {
    const progress = progressAt(window.scrollY);
    const state = playback ? 'playing' : progress >= .998 ? 'replay' : progress > .01 ? 'resume' : 'play';
    if (toggle.dataset.state === state) return;
    const action = { playing: 'Pause', replay: 'Replay', resume: 'Resume', play: 'Play' }[state];
    toggle.dataset.state = state;
    label.textContent = action;
    toggle.setAttribute('aria-label', action + ' the premiere');
  }

  function updateTimeline(progress) {
    const step = Math.round(progress * timelineSteps);
    if (Number(timeline.value) !== step) timeline.value = String(step);
    prop(timeline, 'seek-fill', step / timelineSteps * 100, '%');
    const seconds = Math.floor(step / 10);
    const time = '0:' + String(seconds).padStart(2, '0') + ' / 0:' + filmSeconds;
    if (timeDisplay.value !== time) {
      timeDisplay.value = time;
      timeline.setAttribute('aria-valuetext', seconds + ' seconds of ' + filmSeconds);
    }
  }

  function stop() {
    if (!playback && !chapterJump) return;
    playback = null;
    chapterJump = null;
    showPlayer();
  }

  function seek(progress) {
    window.scrollTo({ top: Math.round(filmTop + scrollSpan * progress), behavior: 'auto' });
  }

  function play(focusControl) {
    if (!enabled) return;
    if (playback) {
      stop();
      return;
    }
    chapterJump = null;
    let from = progressAt(window.scrollY);
    if (from >= .998) {
      from = 0;
      seek(0);
    }
    playback = { from, started: performance.now(), duration: Math.max(400, filmTime * (1 - from)) };
    if (focusControl) toggle.focus({ preventScroll: true });
    showPlayer();
    requestRender();
  }

  function goTo(index, settings = {}) {
    const { immediate = false, focus = false } = settings;
    if (!enabled || !scenes[index]) return false;
    stop();
    pendingFocus = focus ? copies[index].querySelector('h1, h2') : null;
    if (immediate || Math.abs(stops[index] - progressAt(scrollY)) > .44) seek(stops[index]);
    else chapterJump = { from: progressAt(scrollY), to: stops[index], started: performance.now() };
    requestRender();
    return true;
  }

  function jumpToHash(hash, immediate = false, focus = true) {
    if (hash === '#opening') return goTo(0, { immediate, focus });
    const index = scenes.findIndex(scene => '#' + scene.id === hash);
    return goTo(index, { immediate, focus });
  }

  function chapterInView() {
    if (enabled) return scenes[Math.max(0, active)];
    const line = document.querySelector('.site-header').offsetHeight + 18;
    return scenes.findLast(scene => scene.getBoundingClientRect().top <= line) ?? scenes[0];
  }

  toggle.addEventListener('click', () => play(false));
  buttons.forEach((button, index) => button.addEventListener('click', () => goTo(index)));
  timeline.addEventListener('input', () => {
    stop();
    pendingFocus = null;
    const progress = Number(timeline.value) / timelineSteps;
    seek(progress);
    updateTimeline(progress);
    showPlayer();
    requestRender();
  });

  stage.addEventListener('pointermove', event => {
    if (!enabled || !finePointer.matches || event.pointerType === 'touch') return;
    motion.nextX = event.clientX / innerWidth * 2 - 1;
    motion.nextY = event.clientY / innerHeight * 2 - 1;
    requestRender();
  }, { passive: true });
  stage.addEventListener('pointerleave', () => {
    motion.nextX = 0;
    motion.nextY = 0;
  });

  canvas.addEventListener('webglcontextlost', () => {
    if (output !== canvas) return;
    canvas.hidden = true;
    renderer = makeCanvasMist(mist);
    output = mist;
    mist.hidden = !enabled || !renderer;
    measure();
  });

  function setEnabled(value) {
    if (enabled === value) return;
    enabled = value;
    document.documentElement.classList.toggle('premiere-active', enabled);
    controls.hidden = !enabled;
    playLink.textContent = enabled ? 'Play the premiere' : 'Explore the premiere';
    stop();
    lastProgress = -1;
    active = -1;
    if (enabled) {
      if (renderer === undefined) chooseRenderer();
    } else {
      pendingFocus = null;
      copies.forEach(copy => {
        copy.inert = false;
        copy.removeAttribute('aria-hidden');
      });
    }
    if (output) output.hidden = !enabled || !renderer;
    measure();
  }

  function tick(now) {
    if (chapterJump) {
      const { from, to, started } = chapterJump;
      const t = clamp((now - started) / 640);
      seek(mix(from, to, ease(0, 1, t)));
      if (t === 1) chapterJump = null;
    }
    if (playback) {
      const { from, started, duration } = playback;
      const t = clamp((now - started) / duration);
      seek(mix(from, 1, t));
      if (t === 1) {
        playback = null;
        showPlayer();
      }
    }
    return !!(playback || chapterJump);
  }

  function drawChapters(progress) {
    let chapter = starts.findIndex((start, i) => i < scenes.length && progress < starts[i + 1]);
    if (chapter < 0) chapter = scenes.length - 1;
    if (chapter !== active) {
      buttons.forEach((button, index) => {
        if (index === chapter) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      });
      active = chapter;
    }

    let sweep = 0;
    let sweepDirection = 1;
    for (const [index, scene] of scenes.entries()) {
      const start = starts[index];
      const end = starts[index + 1];
      const enter = index === 0 ? 1 : ease(start - .044, start + .032, progress);
      const after = index === scenes.length - 1 ? 0 : ease(end - .044, end + .032, progress);
      const sign = index % 2 ? 1 : -1;
      const copyIn = index === 0 ? 1 : ease(start - .003, start + .051, progress);
      const copyOut = index === scenes.length - 1 ? 0 : ease(end - .067, end - .008, progress);
      const alpha = copyIn * (1 - copyOut);
      const visible = alpha > .1;
      const copy = copies[index];

      scene.style.setProperty('--set-visibility', enter > 0 && after < 1 ? 'visible' : 'hidden');
      prop(scene, 'wipe-top', mix(113 + 19 * sign, -25 + 9 * sign, enter), '%');
      prop(scene, 'wipe-bottom', mix(113 - 19 * sign, -25 - 9 * sign, enter), '%');
      prop(scene, 'copy-opacity', alpha);
      prop(scene, 'copy-x', sign * (1 - copyIn) * 28 - copyOut * 22, 'px');
      prop(scene, 'copy-y', (1 - copyIn) * 25 - copyOut * 13, 'px');
      scene.style.setProperty('--copy-visibility', visible ? 'visible' : 'hidden');
      if (!visible && copy.contains(document.activeElement)) toggle.focus({ preventScroll: true });
      copy.inert = !visible;
      if (visible) copy.removeAttribute('aria-hidden');
      else copy.setAttribute('aria-hidden', 'true');
      prop(buttons[index], 'chapter-fill', clamp((progress - start) / (end - start)));

      if (enter > 0 && enter < 1) {
        sweep = enter;
        sweepDirection = sign;
      }
    }
    prop(stage, 'sweep-x', mix(72, -72, sweep), '%');
    prop(stage, 'sweep-angle', -19 * sweepDirection, 'deg');
    prop(stage, 'sweep-opacity', Math.sin(Math.PI * sweep) * .88);
    const lineup = ease(.849, .925, progress);
    stage.style.setProperty('--lineup-visibility', lineup > 0 ? 'visible' : 'hidden');
    prop(stage, 'lineup-opacity', lineup);
    prop(stage, 'lineup-offset', (1 - lineup) * 35, 'px');
    prop(stage, 'lineup-scale', mix(.91, 1, lineup));
    scrubVfx = sweep;
    showPlayer();
  }

  function drawProduct(progress, elapsed) {
    const nextIndex = poses.findIndex(pose => pose.at > progress);
    const end = nextIndex < 0 ? poses.length - 1 : nextIndex;
    const to = poses[end];
    const from = poses[end - 1];
    const t = ease(from.at, to.at, progress);
    const mobile = compact.matches;
    const poster = 1 - ease(.059, .143, progress);
    const spin = ease(.389, .474, progress);
    const zoom = mix(from[mobile ? 'mz' : 'zoom'], to[mobile ? 'mz' : 'zoom'], t);

    prop(stage, 'device-left', mix(from[mobile ? 'mx' : 'x'], to[mobile ? 'mx' : 'x'], t), '%');
    prop(stage, 'device-top', mix(from[mobile ? 'my' : 'y'], to[mobile ? 'my' : 'y'], t), '%');
    prop(stage, 'device-turn', mix(from.turn, to.turn, t) + motion.x * 4, 'deg');
    prop(stage, 'device-scale', zoom);
    prop(stage, 'device-x', -motion.x * 15, 'px');
    prop(stage, 'device-y', -motion.y * 10 + Math.sin(clock * 1.46) * 6, 'px');
    prop(stage, 'poster-opacity', poster);
    prop(stage, 'macro-opacity', 1 - poster - spin);
    prop(stage, 'spin-opacity', spin);
    prop(stage, 'device-opacity', 1 - ease(.845, .911, progress));
    prop(stage, 'shadow-opacity', Math.max(.12, .77 - (zoom - 1) * .78));
    prop(stage, 'set-x', motion.x * 11 - Math.sin(progress * 8.2) * 24, 'px');
    prop(stage, 'set-y', motion.y * 7 + progress * 9, 'px');
    prop(stage, 'set-scale', 1.047 + .055 * Math.sin(progress * Math.PI) + .034 * progress);
    prop(stage, 'scan-opacity', .23 * (ease(.26, .322, progress) - ease(.393, .455, progress)));
    prop(stage, 'scan-offset', motion.x * 24 + progress * 85, 'px');
    if (spin > 0) paintFrame('x', Math.round(mix(from.frame, to.frame, t)));

    if (clock - lastEffect >= (mobile ? .065 : .045) && elapsed > 0) {
      renderer?.draw(clock, progress + scrubVfx * .025, motion.x, -motion.y);
      lastEffect = clock;
    }
  }

  function draw(page, elapsed, responsiveness) {
    if (!enabled || page > filmTop + film.offsetHeight + 10) return false;
    const progress = progressAt(page);
    updateTimeline(progressAt(window.scrollY));
    clock += elapsed * .001;
    motion.x = mix(motion.x, motion.nextX, responsiveness);
    motion.y = mix(motion.y, motion.nextY, responsiveness);
    if (Math.abs(lastProgress - progress) > .00003) {
      lastProgress = progress;
      drawChapters(progress);
    }
    if (pendingFocus && !pendingFocus.closest('.scene-copy').inert) {
      pendingFocus.tabIndex = -1;
      pendingFocus.focus({ preventScroll: true });
      pendingFocus = null;
    }
    drawProduct(progress, elapsed);
    return true;
  }

  return { setEnabled, play, stop, tick, draw, measure, jumpToHash, chapterInView };
}
