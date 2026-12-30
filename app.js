(() => {
  'use strict';

  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  const SPEEDS = [0.75, 1, 1.25];
  const AUDIO_VERSION = '20261230';
  const REPO_NAME = 'phonics-audio';

  const SECTIONS = [
    {
      slot: '1',
      title: '看图学单词',
      en: 'Look and Learn',
      theme: 'theme-vocab',
      art: './assets/vocabulary.svg'
    },
    {
      slot: '2',
      title: '开口说英语',
      en: "Let's Speak",
      theme: 'theme-speak',
      art: './assets/speaking.svg'
    },
    {
      slot: '3',
      title: '字母小火车',
      en: 'Phonics Train',
      theme: 'theme-train',
      art: './assets/train.svg'
    }
  ];

  const ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11.14-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14Z"/></svg>';
  const ICON_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4.5" width="4.5" height="15" rx="1.5"/><rect x="13.5" y="4.5" width="4.5" height="15" rx="1.5"/></svg>';

  const letterGridEl = document.getElementById('letter-grid');
  const upperEl = document.getElementById('current-upper');
  const lowerEl = document.getElementById('current-lower');
  const cardsContainerEl = document.getElementById('cards-container');

  let manifest = { letters: {} };
  let currentLetter = 'A';
  let activeSlot = null;

  // Per-slot lightweight state (audio created lazily only on user interaction)
  const cardRefs = {};
  const audioPool = {};
  const slotSettings = {
    '1': { loop: false, rate: 1 },
    '2': { loop: false, rate: 1 },
    '3': { loop: false, rate: 1 }
  };

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const total = Math.floor(sec);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function getInitialLetter() {
    const params = new URLSearchParams(window.location.search);
    const raw = (params.get('letter') || '').trim().toUpperCase();
    return ALPHABET.includes(raw) ? raw : 'A';
  }

  function getAudioRelPath(letter, slot) {
    const entry = manifest.letters && manifest.letters[letter];
    const rel = entry && entry[slot];
    return rel ? rel.replace(/^\.\//, '') : null;
  }

  function buildCandidateUrls(relPath) {
    if (!relPath) return [];
    const clean = relPath.replace(/^\.\//, '');
    const q = `?v=${AUDIO_VERSION}`;
    const list = [`./${clean}${q}`];
    const host = window.location.hostname || '';
    if ((window.location.protocol === 'https:' || window.location.protocol === 'http:') && host.endsWith('github.io')) {
      list.push(`https://fastly.jsdelivr.net/gh/XESGuangzhou/${REPO_NAME}@main/${clean}${q}`);
      list.push(`https://cdn.jsdelivr.net/gh/XESGuangzhou/${REPO_NAME}@main/${clean}${q}`);
    }
    return list;
  }

  function getAudioPath(letter, slot) {
    const rel = getAudioRelPath(letter, slot);
    return rel ? `./${rel}?v=${AUDIO_VERSION}` : null;
  }

  function hasAnyAudio(letter) {
    return Boolean(getAudioRelPath(letter, '1') || getAudioRelPath(letter, '2') || getAudioRelPath(letter, '3'));
  }

  function stopSlot(slot, resetTime = false) {
    const audio = audioPool[slot];
    const ui = cardRefs[slot];
    if (audio) {
      audio.pause();
      if (resetTime) {
        try { audio.currentTime = 0; } catch {}
      }
    }
    if (ui) {
      ui.card.classList.remove('is-playing');
      ui.playBtn.innerHTML = ICON_PLAY;
      ui.playBtn.setAttribute('aria-label', `播放${ui.section.title}`);
      if (resetTime) {
        ui.slider.value = '0';
        ui.curTime.textContent = '0:00';
      }
    }
    if (activeSlot === slot) activeSlot = null;
  }

  function stopAllAudio(resetTime = true) {
    for (const sec of SECTIONS) {
      stopSlot(sec.slot, resetTime);
      if (audioPool[sec.slot]) {
        const old = audioPool[sec.slot];
        old._disposed = true;
        old.pause();
        old.removeAttribute('src');
        try { old.load(); } catch {}
        delete audioPool[sec.slot];
      }
    }
    activeSlot = null;
  }

  function formatErrorMessage(audio) {
    const code = audio && audio.error ? audio.error.code : 0;
    if (code === 2) return '音频加载失败（网络异常），请检查网络后点播放重试';
    if (code === 3 || code === 4) return '音频解码失败，请点播放重试或换浏览器打开';
    return '音频加载失败，请检查网络后点播放重试';
  }

  function ensureAudio(slot) {
    const rel = getAudioRelPath(currentLetter, slot);
    if (!rel) return null;

    if (!audioPool[slot]) {
      const audio = new Audio();
      audio.preload = 'none';
      audio.playsInline = true;
      audio.setAttribute('playsinline', '');
      audio.setAttribute('webkit-playsinline', '');
      audio._disposed = false;
      audio._sources = buildCandidateUrls(rel);
      audio._sourceIdx = 0;
      audio._failedAll = false;
      audio.src = audio._sources[0];
      audio.loop = slotSettings[slot].loop;
      audio.playbackRate = slotSettings[slot].rate;

      audio.addEventListener('loadedmetadata', () => {
        if (audio._disposed) return;
        audio.playbackRate = slotSettings[slot].rate;
        const ui = cardRefs[slot];
        if (ui && Number.isFinite(audio.duration)) {
          ui.durTime.textContent = formatTime(audio.duration);
          ui.slider.max = String(Math.max(1, Math.floor(audio.duration * 10)));
        }
      });

      audio.addEventListener('playing', () => {
        if (audio._disposed) return;
        audio.playbackRate = slotSettings[slot].rate;
        showStatus(slot, '');
      });

      audio.addEventListener('canplay', () => {
        if (audio._disposed) return;
        if (activeSlot === slot) {
          const ui = cardRefs[slot];
          if (ui && !ui.status.classList.contains('is-error')) {
            showStatus(slot, '');
          }
        }
      });

      audio.addEventListener('waiting', () => {
        if (audio._disposed || activeSlot !== slot) return;
        showStatus(slot, '正在加载音频…', false);
      });

      audio.addEventListener('timeupdate', () => {
        if (audio._disposed) return;
        const ui = cardRefs[slot];
        if (!ui || ui.isDragging) return;
        ui.curTime.textContent = formatTime(audio.currentTime);
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          ui.durTime.textContent = formatTime(audio.duration);
          ui.slider.max = String(Math.max(1, Math.floor(audio.duration * 10)));
          ui.slider.value = String(Math.floor(audio.currentTime * 10));
        }
      });

      audio.addEventListener('ended', () => {
        if (audio._disposed) return;
        if (!audio.loop) {
          stopSlot(slot, false);
        }
      });

      audio.addEventListener('error', () => {
        if (audio._disposed) return;
        if (audio._sourceIdx + 1 < audio._sources.length) {
          audio._sourceIdx += 1;
          showStatus(slot, '正在切换备用线路加载…', false);
          audio.src = audio._sources[audio._sourceIdx];
          audio.loop = slotSettings[slot].loop;
          audio.playbackRate = slotSettings[slot].rate;
          audio.load();
          if (activeSlot === slot) {
            const p = audio.play();
            if (p && typeof p.catch === 'function') {
              p.catch(err => {
                if (audio._disposed) return;
                if (err && err.name === 'NotAllowedError') {
                  stopSlot(slot, false);
                  showStatus(slot, '已切换备用线路，请再点一次播放', false);
                }
              });
            }
          }
          return;
        }
        audio._failedAll = true;
        stopSlot(slot, false);
        showStatus(slot, formatErrorMessage(audio), true);
      });

      audioPool[slot] = audio;
    }
    return audioPool[slot];
  }

  function showStatus(slot, message, isError = false) {
    const ui = cardRefs[slot];
    if (!ui) return;
    if (!message) {
      ui.status.hidden = true;
      ui.status.textContent = '';
      ui.status.classList.remove('is-error');
      return;
    }
    ui.status.hidden = false;
    ui.status.textContent = message;
    ui.status.classList.toggle('is-error', isError);
  }

  function playSlot(slot) {
    // Only one audio plays at a time
    for (const sec of SECTIONS) {
      if (sec.slot !== slot) {
        stopSlot(sec.slot, false);
        const otherUi = cardRefs[sec.slot];
        if (otherUi && !otherUi.status.classList.contains('is-error')) {
          showStatus(sec.slot, '');
        }
      }
    }

    const audio = ensureAudio(slot);
    if (!audio) return;

    if (audio._failedAll || audio.error) {
      audio._failedAll = false;
      audio._sourceIdx = 0;
      audio.src = `${audio._sources[0]}&r=${Date.now()}`;
      audio.load();
    }

    showStatus(slot, audio.readyState < 3 ? '正在加载音频…' : '', false);
    const ui = cardRefs[slot];
    audio.loop = slotSettings[slot].loop;
    audio.playbackRate = slotSettings[slot].rate;

    ui.card.classList.add('is-playing');
    ui.playBtn.innerHTML = ICON_PAUSE;
    ui.playBtn.setAttribute('aria-label', `暂停${ui.section.title}`);
    activeSlot = slot;

    const promise = audio.play();
    if (promise && typeof promise.catch === 'function') {
      promise.catch(err => {
        if (audio._disposed || activeSlot !== slot) return;
        if (err && err.name === 'NotAllowedError') {
          stopSlot(slot, false);
          showStatus(slot, '音频播放未能启动，请再点一次播放按钮', true);
          return;
        }
        if (audio._sourceIdx + 1 < audio._sources.length || audio._failedAll) {
          return;
        }
        stopSlot(slot, false);
        showStatus(slot, '音频播放未能启动，请再点一次播放按钮', true);
      });
    }
  }

  function togglePlay(slot) {
    const audio = audioPool[slot];
    if (activeSlot === slot && audio && !audio.paused) {
      stopSlot(slot, false);
      showStatus(slot, '');
    } else {
      playSlot(slot);
    }
  }

  function replaySlot(slot) {
    const audio = ensureAudio(slot);
    if (!audio) return;
    try { audio.currentTime = 0; } catch {}
    cardRefs[slot].slider.value = '0';
    cardRefs[slot].curTime.textContent = '0:00';
    playSlot(slot);
  }

  function buildLetterGrid() {
    letterGridEl.innerHTML = '';
    for (const ch of ALPHABET) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'letter-btn';
      btn.textContent = ch;
      btn.dataset.letter = ch;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', ch === currentLetter ? 'true' : 'false');
      if (ch === currentLetter) btn.classList.add('is-active');
      if (!hasAnyAudio(ch)) btn.classList.add('is-empty');

      btn.addEventListener('click', () => selectLetter(ch, true));
      letterGridEl.appendChild(btn);
    }
  }

  function buildCards() {
    cardsContainerEl.innerHTML = '';

    for (const section of SECTIONS) {
      const slot = section.slot;
      const card = document.createElement('article');
      card.className = `audio-card ${section.theme}`;
      card.dataset.slot = slot;

      card.innerHTML = `
        <div class="card-header">
          <div class="card-art">
            <img src="${section.art}" alt="${section.title}插画" width="76" height="76">
          </div>
          <div class="card-meta">
            <div class="card-title-row">
              <h2 class="card-title">${section.title}</h2>
              <span class="playing-notes" aria-hidden="true"><span></span><span></span><span></span></span>
            </div>
            <p class="card-en" lang="en">${section.en}</p>
          </div>
          <button type="button" class="play-btn" aria-label="播放${section.title}">${ICON_PLAY}</button>
        </div>

        <div class="player-body">
          <div class="progress-row">
            <span class="time-text cur-time">0:00</span>
            <input type="range" class="progress-slider" min="0" max="100" value="0" aria-label="${section.title}播放进度">
            <span class="time-text dur-time">0:00</span>
          </div>
          <div class="controls-row">
            <div class="control-group">
              <button type="button" class="pill-btn replay-btn">重播</button>
              <button type="button" class="pill-btn loop-btn" aria-pressed="false">单曲循环</button>
            </div>
            <div class="speed-group" role="group" aria-label="播放速度">
              ${SPEEDS.map(rate => `<button type="button" class="speed-btn ${rate === 1 ? 'is-on' : ''}" data-rate="${rate}">${rate}x</button>`).join('')}
            </div>
          </div>
          <div class="status-banner" hidden></div>
        </div>
      `;

      const playBtn = card.querySelector('.play-btn');
      const slider = card.querySelector('.progress-slider');
      const curTime = card.querySelector('.cur-time');
      const durTime = card.querySelector('.dur-time');
      const replayBtn = card.querySelector('.replay-btn');
      const loopBtn = card.querySelector('.loop-btn');
      const speedBtns = Array.from(card.querySelectorAll('.speed-btn'));
      const status = card.querySelector('.status-banner');

      const ui = {
        section,
        card,
        playBtn,
        slider,
        curTime,
        durTime,
        replayBtn,
        loopBtn,
        speedBtns,
        status,
        isDragging: false
      };
      cardRefs[slot] = ui;

      playBtn.addEventListener('click', () => togglePlay(slot));
      replayBtn.addEventListener('click', () => replaySlot(slot));

      loopBtn.addEventListener('click', () => {
        const next = !slotSettings[slot].loop;
        slotSettings[slot].loop = next;
        loopBtn.classList.toggle('is-on', next);
        loopBtn.setAttribute('aria-pressed', String(next));
        if (audioPool[slot]) audioPool[slot].loop = next;
      });

      speedBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          const rate = Number(btn.dataset.rate);
          slotSettings[slot].rate = rate;
          speedBtns.forEach(b => b.classList.toggle('is-on', b === btn));
          if (audioPool[slot]) audioPool[slot].playbackRate = rate;
        });
      });

      slider.addEventListener('input', () => {
        ui.isDragging = true;
        const targetSec = Number(slider.value) / 10;
        ui.curTime.textContent = formatTime(targetSec);
      });

      const commitSeek = () => {
        if (!ui.isDragging) return;
        ui.isDragging = false;
        const audio = ensureAudio(slot);
        if (!audio) return;
        const targetSec = Number(slider.value) / 10;
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          audio.currentTime = Math.min(audio.duration, Math.max(0, targetSec));
        }
      };
      slider.addEventListener('change', commitSeek);
      slider.addEventListener('pointerup', commitSeek);
      slider.addEventListener('touchend', commitSeek);

      cardsContainerEl.appendChild(card);
    }
  }

  function renderCurrentLetter() {
    upperEl.textContent = currentLetter;
    lowerEl.textContent = currentLetter.toLowerCase();

    letterGridEl.querySelectorAll('.letter-btn').forEach(btn => {
      const isActive = btn.dataset.letter === currentLetter;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });

    for (const section of SECTIONS) {
      const slot = section.slot;
      const ui = cardRefs[slot];
      const available = Boolean(getAudioPath(currentLetter, slot));

      ui.curTime.textContent = '0:00';
      ui.durTime.textContent = '0:00';
      ui.slider.value = '0';
      ui.slider.max = '100';

      ui.playBtn.disabled = !available;
      ui.slider.disabled = !available;
      ui.replayBtn.disabled = !available;
      ui.loopBtn.disabled = !available;
      ui.speedBtns.forEach(b => { b.disabled = !available; });

      if (!available) {
        showStatus(slot, '音频准备中', false);
      } else {
        showStatus(slot, '');
      }
    }
  }

  function selectLetter(letter, updateUrl = false) {
    const normalized = String(letter || 'A').toUpperCase();
    if (!ALPHABET.includes(normalized)) return;

    stopAllAudio(true);
    currentLetter = normalized;
    renderCurrentLetter();

    if (updateUrl && window.history && typeof window.history.replaceState === 'function') {
      const url = new URL(window.location.href);
      url.searchParams.set('letter', currentLetter);
      window.history.replaceState(null, '', url.toString());
    }
  }

  async function fetchManifest() {
    for (const url of buildCandidateUrls('audio-manifest.json')) {
      try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (res.ok) return await res.json();
      } catch {}
    }
    return { letters: {} };
  }

  async function init() {
    currentLetter = getInitialLetter();
    buildCards();

    manifest = await fetchManifest();

    buildLetterGrid();
    renderCurrentLetter();
  }

  init();
})();
