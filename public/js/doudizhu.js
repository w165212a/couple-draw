// 欢乐斗地主（横版奶油手绘茶桌 + 三套念牌语音 + 欢快BGM）前端核心逻辑

const socket = io();

// ==================== DOM 引用 ====================
const landscapeRoot = document.getElementById('landscapeRoot');
const roomCopyBtn = document.getElementById('roomCopyBtn');
const roomNameDisplay = document.getElementById('roomNameDisplay');
const modeBadge = document.getElementById('modeBadge');
const multBadge = document.getElementById('multBadge');

const soundMenuBtn = document.getElementById('soundMenuBtn');
const soundBtnIcon = document.getElementById('soundBtnIcon');
const soundPanel = document.getElementById('soundPanel');
const bgmToggleBtn = document.getElementById('bgmToggleBtn');
const sfxToggleBtn = document.getElementById('sfxToggleBtn');
const voiceFemaleBtn = document.getElementById('voiceFemaleBtn');
const voiceMaleBtn = document.getElementById('voiceMaleBtn');

const bottomCardsSlots = document.getElementById('bottomCardsSlots');
const letCardsBadge = document.getElementById('letCardsBadge');
const opponentsArea = document.getElementById('opponentsArea');
const reactionLayer = document.getElementById('reactionLayer');
const effectBanner = document.getElementById('effectBanner');

const lobbyOverlayCard = document.getElementById('lobbyOverlayCard');
const lobbyStatusTip = document.getElementById('lobbyStatusTip');
const modeDuoBtn = document.getElementById('modeDuoBtn');
const modeTrioBtn = document.getElementById('modeTrioBtn');
const readyPlayersList = document.getElementById('readyPlayersList');
const readyBtn = document.getElementById('readyBtn');

const myPlayedZone = document.getElementById('myPlayedZone');
const myAvatarDisplay = document.getElementById('myAvatarDisplay');
const myNameDisplay = document.getElementById('myNameDisplay');
const myRoleBadge = document.getElementById('myRoleBadge');
const myScoreDisplay = document.getElementById('myScoreDisplay');
const selectionStatus = document.getElementById('selectionStatus');

const bidControls = document.getElementById('bidControls');
const bidPassBtn = document.getElementById('bidPassBtn');
const bidAcceptBtn = document.getElementById('bidAcceptBtn');
const playControls = document.getElementById('playControls');
const playPassBtn = document.getElementById('playPassBtn');
const hintBtn = document.getElementById('hintBtn');
const clearSelBtn = document.getElementById('clearSelBtn');
const playBtn = document.getElementById('playBtn');
const reactionToggleBtn = document.getElementById('reactionToggleBtn');
const reactionPopover = document.getElementById('reactionPopover');

const myHandWrap = document.getElementById('myHandWrap');
const myHandContainer = document.getElementById('myHandContainer');

const endModal = document.getElementById('endModal');
const endEmoji = document.getElementById('endEmoji');
const endTitle = document.getElementById('endTitle');
const endSubtitle = document.getElementById('endSubtitle');
const coinRewardPill = document.getElementById('coinRewardPill');
const endScoresGrid = document.getElementById('endScoresGrid');
const endHandsList = document.getElementById('endHandsList');
const switchModeBtn = document.getElementById('switchModeBtn');
const restartBtn = document.getElementById('restartBtn');

const playerModal = document.getElementById('playerModal');
const avatarGrid = document.getElementById('avatarGrid');
const playerNameInput = document.getElementById('playerNameInput');
const confirmPlayerBtn = document.getElementById('confirmPlayerBtn');

// ==================== 状态变量 ====================
let roomName = 'sweet520';
let playerName = '';
let selectedAvatar = '🐱';
let ddzState = null;
let selectedIds = new Set();
let cachedHints = [];
let hintCycleIdx = 0;
let effectTimer = null;

// ==================== 轻量语音 & 欢快BGM音频管理器 ====================
const DdzAudio = (() => {
  const BGM_VOL = 0.22;
  const BGM_DUCK_VOL = 0.06;

  let bgmEnabled = localStorage.getItem('ddz_bgm_enabled') !== 'false';
  let sfxEnabled = localStorage.getItem('ddz_sfx_enabled') !== 'false';
  let myVoicePack = localStorage.getItem('ddz_voice_pack') === 'male' ? 'male' : 'female';
  let unlocked = false;
  let bgmEl = null;
  let duckTimer = null;
  const cache = new Map();

  function getCachedAudio(url) {
    if (!cache.has(url)) {
      const a = new Audio(url);
      a.preload = 'auto';
      cache.set(url, a);
    }
    return cache.get(url);
  }

  function preloadCore() {
    ['/audio/ddz/sfx/card_select.mp3', '/audio/ddz/sfx/card_play.mp3', '/audio/ddz/sfx/deal.mp3'].forEach(getCachedAudio);
  }

  function ensureBgm() {
    if (!bgmEl) {
      bgmEl = new Audio('/audio/ddz/bgm.mp3');
      bgmEl.loop = true;
      bgmEl.volume = BGM_VOL;
    }
  }

  function syncBgmPlayback() {
    if (!unlocked) return;
    ensureBgm();
    if (bgmEnabled) {
      bgmEl.volume = BGM_VOL;
      bgmEl.play().catch(() => {});
    } else {
      bgmEl.pause();
    }
  }

  function unlock() {
    if (unlocked) return;
    unlocked = true;
    preloadCore();
    syncBgmPlayback();
  }

  function duckBgm(ms = 900) {
    if (!bgmEl || !bgmEnabled || bgmEl.paused) return;
    bgmEl.volume = BGM_DUCK_VOL;
    if (duckTimer) clearTimeout(duckTimer);
    duckTimer = setTimeout(() => {
      if (bgmEl && bgmEnabled) bgmEl.volume = BGM_VOL;
    }, ms);
  }

  function playUrl(url, volume = 0.92, duck = false) {
    if (!sfxEnabled) return;
    try {
      const base = getCachedAudio(url);
      const node = base.cloneNode(true);
      node.volume = volume;
      if (duck) duckBgm(950);
      node.play().catch(() => {});
    } catch (e) {}
  }

  function playSfx(name) {
    if (!sfxEnabled || !name) return;
    const isHeavy = name === 'bomb_sfx' || name === 'win' || name === 'lose' || name === 'plane_sfx';
    playUrl(`/audio/ddz/sfx/${name}.mp3`, isHeavy ? 0.85 : 0.72, isHeavy);
  }

  function playVoice(voice, clip) {
    if (!sfxEnabled || !clip) return;
    const v = (voice === 'male' || voice === 'bichon') ? voice : 'female';
    playUrl(`/audio/ddz/${v}/${clip}.mp3`, 0.96, true);
  }

  return {
    isBgmOn: () => bgmEnabled,
    isSfxOn: () => sfxEnabled,
    getVoice: () => myVoicePack,
    setBgm(on) {
      bgmEnabled = !!on;
      localStorage.setItem('ddz_bgm_enabled', String(bgmEnabled));
      syncBgmPlayback();
    },
    setSfx(on) {
      sfxEnabled = !!on;
      localStorage.setItem('ddz_sfx_enabled', String(sfxEnabled));
    },
    setVoice(v) {
      myVoicePack = v === 'male' ? 'male' : 'female';
      localStorage.setItem('ddz_voice_pack', myVoicePack);
    },
    unlock,
    playSfx,
    playVoice
  };
})();

// ==================== 客户端轻量牌型判定与提示引擎 ====================
const CLIENT_RANK_LABELS = {
  3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10',
  11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2', 16: '小王', 17: '大王'
};
const SUIT_SYMBOLS = { S: '♠', H: '♥', C: '♣', D: '♦', J: '★' };
const SUIT_WEIGHT = { J: 5, S: 4, H: 3, C: 2, D: 1 };

function sortCards(cards) {
  return [...cards].sort((a, b) => {
    if (b.rank !== a.rank) return b.rank - a.rank;
    return (SUIT_WEIGHT[b.suit] || 0) - (SUIT_WEIGHT[a.suit] || 0);
  });
}

function isConsecutive(sortedRanks) {
  if (sortedRanks.length === 0 || sortedRanks[sortedRanks.length - 1] > 14) return false;
  for (let i = 1; i < sortedRanks.length; i++) {
    if (sortedRanks[i] !== sortedRanks[i - 1] + 1) return false;
  }
  return true;
}

function analyzeCards(cards) {
  if (!Array.isArray(cards) || cards.length === 0) return null;
  const n = cards.length;
  const countMap = new Map();
  for (const c of cards) countMap.set(c.rank, (countMap.get(c.rank) || 0) + 1);
  const ranks = Array.from(countMap.keys()).sort((a, b) => a - b);
  const entries = Array.from(countMap.entries()).sort((a, b) => a[0] - b[0]);

  if (n === 1) return { type: 'single', mainRank: ranks[0], length: 1, label: CLIENT_RANK_LABELS[ranks[0]] };
  if (n === 2) {
    if (ranks.length === 2 && ranks[0] === 16 && ranks[1] === 17) return { type: 'rocket', mainRank: 17, length: 2, label: '王炸！' };
    if (ranks.length === 1) return { type: 'pair', mainRank: ranks[0], length: 2, label: `对${CLIENT_RANK_LABELS[ranks[0]]}` };
    return null;
  }
  if (n === 3) return ranks.length === 1 ? { type: 'triple', mainRank: ranks[0], length: 3, label: `三个${CLIENT_RANK_LABELS[ranks[0]]}` } : null;
  if (n === 4) {
    if (ranks.length === 1) return { type: 'bomb', mainRank: ranks[0], length: 4, label: `炸弹 ${CLIENT_RANK_LABELS[ranks[0]]}` };
    const t = entries.find(([, cnt]) => cnt === 3);
    return t ? { type: 'triple_one', mainRank: t[0], length: 4, label: '三带一' } : null;
  }
  if (n === 5) {
    const t = entries.find(([, cnt]) => cnt === 3);
    const p = entries.find(([, cnt]) => cnt === 2);
    if (t && p) return { type: 'triple_pair', mainRank: t[0], length: 5, label: '三带二' };
  }
  if (n >= 5 && entries.every(([, cnt]) => cnt === 1) && isConsecutive(ranks)) {
    return { type: 'straight', mainRank: ranks[0], length: n, label: `${n}张顺子` };
  }
  if (n >= 6 && n % 2 === 0 && entries.every(([, cnt]) => cnt === 2) && isConsecutive(ranks)) {
    return { type: 'double_straight', mainRank: ranks[0], length: n / 2, label: `${n / 2}连对` };
  }
  if (n >= 6 && n % 3 === 0 && entries.every(([, cnt]) => cnt === 3) && isConsecutive(ranks)) {
    return { type: 'airplane', mainRank: ranks[0], length: n / 3, label: '飞机' };
  }
  if (n === 6) {
    const q = entries.find(([, cnt]) => cnt === 4);
    if (q) return { type: 'four_two_single', mainRank: q[0], length: 6, label: '四带二' };
  }
  if (n === 8) {
    const qs = entries.filter(([, cnt]) => cnt === 4);
    for (let qi = qs.length - 1; qi >= 0; qi--) {
      const qRank = qs[qi][0];
      if (entries.every(([r, cnt]) => { const l = r === qRank ? cnt - 4 : cnt; return l === 0 || l === 2 || l === 4; })) {
        return { type: 'four_two_pair', mainRank: qRank, length: 8, label: '四带两对' };
      }
    }
  }
  if (n >= 8 && n % 4 === 0) {
    const k = n / 4;
    const tRanks = entries.filter(([r, cnt]) => cnt >= 3 && r <= 14).map(([r]) => r).sort((a, b) => a - b);
    let best = null;
    for (let i = 0; i <= tRanks.length - k; i++) {
      if (isConsecutive(tRanks.slice(i, i + k))) best = tRanks[i];
    }
    if (best !== null) return { type: 'airplane_single', mainRank: best, length: k, label: '飞机带翅膀' };
  }
  if (n >= 10 && n % 5 === 0) {
    const k = n / 5;
    const tRanks = entries.filter(([r, cnt]) => cnt >= 3 && r <= 14).map(([r]) => r).sort((a, b) => a - b);
    let best = null;
    for (let i = 0; i <= tRanks.length - k; i++) {
      const sl = tRanks.slice(i, i + k);
      if (!isConsecutive(sl)) continue;
      const bodySet = new Set(sl);
      if (entries.every(([r, cnt]) => { const l = bodySet.has(r) ? cnt - 3 : cnt; return l >= 0 && l % 2 === 0; })) {
        best = sl[0];
      }
    }
    if (best !== null) return { type: 'airplane_pair', mainRank: best, length: k, label: '飞机带对' };
  }
  return null;
}

function canBeat(nextPat, prevPat) {
  if (!nextPat) return false;
  if (!prevPat) return true;
  if (nextPat.type === 'rocket') return true;
  if (prevPat.type === 'rocket') return false;
  if (nextPat.type === 'bomb') return prevPat.type !== 'bomb' || nextPat.mainRank > prevPat.mainRank;
  if (prevPat.type === 'bomb') return false;
  return nextPat.type === prevPat.type && nextPat.length === prevPat.length && nextPat.mainRank > prevPat.mainRank;
}

function findClientHints(hand, prevPat) {
  if (!hand || hand.length === 0) return [];
  const map = new Map();
  [...hand].sort((a, b) => a.rank - b.rank).forEach(c => {
    if (!map.has(c.rank)) map.set(c.rank, []);
    map.get(c.rank).push(c);
  });
  const ranks = Array.from(map.keys()).sort((a, b) => a - b);
  const bombs = new Set(ranks.filter(r => map.get(r).length === 4));
  const hasRocket = map.has(16) && map.has(17);
  const results = [];
  const seen = new Set();
  const push = (cards) => {
    if (!cards || cards.length === 0) return;
    const s = sortCards(cards);
    const k = s.map(c => c.id).join(',');
    if (!seen.has(k)) { seen.add(k); results.push(s); }
  };

  const takeS = (ex, need) => {
    const p = [];
    for (const sz of [1, 2, 3]) {
      for (const r of ranks) {
        if (!ex.has(r) && r < 16 && map.get(r).length === sz) {
          for (const c of map.get(r)) { p.push(c); if (p.length === need) return p; }
        }
      }
    }
    for (const r of ranks) {
      if (!ex.has(r)) for (const c of map.get(r)) { if (!p.includes(c)) { p.push(c); if (p.length === need) return p; } }
    }
    return null;
  };
  const takeP = (ex, need) => {
    const ps = [];
    for (const sz of [2, 3]) {
      for (const r of ranks) {
        if (!ex.has(r) && r < 16 && map.get(r).length === sz) {
          ps.push(map.get(r).slice(0, 2));
          if (ps.length === need) return ps.flat();
        }
      }
    }
    return null;
  };

  const whole = analyzeCards(hand);
  if (whole && canBeat(whole, prevPat)) push(hand);

  if (!prevPat) {
    const singleCands = ranks.filter(r => r <= 14 && !bombs.has(r));
    for (let i = 0; i < singleCands.length; i++) {
      const seq = [map.get(singleCands[i])[0]];
      for (let j = i + 1; j < singleCands.length; j++) {
        if (singleCands[j] === singleCands[j - 1] + 1) {
          seq.push(map.get(singleCands[j])[0]);
          if (seq.length >= 5) push([...seq]);
        } else break;
      }
    }
    for (const r of ranks) {
      if (map.get(r).length === 3) {
        const s1 = takeS(new Set([r]), 1);
        if (s1) push([...map.get(r), ...s1]);
        const p1 = takeP(new Set([r]), 1);
        if (p1) push([...map.get(r), ...p1]);
        push(map.get(r));
      }
    }
    for (const r of ranks) if (map.get(r).length === 2) push(map.get(r));
    for (const r of ranks) if (map.get(r).length === 1 && !(hasRocket && r >= 16)) push([map.get(r)[0]]);
    if (results.length === 0) for (const r of ranks) push(map.get(r));
    return results;
  }

  const { type, mainRank, length } = prevPat;
  if (type === 'single') {
    for (const sz of [1, 2, 3]) {
      for (const r of ranks) {
        if (r > mainRank && !bombs.has(r) && map.get(r).length === sz && !(hasRocket && r >= 16)) {
          push([map.get(r)[0]]);
        }
      }
    }
    for (const r of [16, 17]) if (r > mainRank && map.has(r)) push([map.get(r)[0]]);
  } else if (type === 'pair') {
    for (const sz of [2, 3]) {
      for (const r of ranks) if (r > mainRank && !bombs.has(r) && map.get(r).length === sz) push(map.get(r).slice(0, 2));
    }
  } else if (type === 'triple') {
    for (const r of ranks) if (r > mainRank && !bombs.has(r) && map.get(r).length === 3) push(map.get(r));
  } else if (type === 'triple_one') {
    for (const r of ranks) if (r > mainRank && !bombs.has(r) && map.get(r).length === 3) {
      const k = takeS(new Set([r]), 1); if (k) push([...map.get(r), ...k]);
    }
  } else if (type === 'triple_pair') {
    for (const r of ranks) if (r > mainRank && !bombs.has(r) && map.get(r).length === 3) {
      const k = takeP(new Set([r]), 1); if (k) push([...map.get(r), ...k]);
    }
  } else if (type === 'straight') {
    const sRanks = ranks.filter(r => r > mainRank && r <= 14 && !bombs.has(r));
    for (let i = 0; i <= sRanks.length - length; i++) {
      const sl = sRanks.slice(i, i + length);
      if (isConsecutive(sl)) push(sl.map(r => map.get(r)[0]));
    }
  } else if (type === 'double_straight') {
    const pRanks = ranks.filter(r => r > mainRank && r <= 14 && !bombs.has(r) && map.get(r).length >= 2);
    for (let i = 0; i <= pRanks.length - length; i++) {
      const sl = pRanks.slice(i, i + length);
      if (isConsecutive(sl)) push(sl.flatMap(r => map.get(r).slice(0, 2)));
    }
  } else if (type === 'airplane' || type === 'airplane_single' || type === 'airplane_pair') {
    const tRanks = ranks.filter(r => r > mainRank && r <= 14 && map.get(r).length >= 3);
    for (let i = 0; i <= tRanks.length - length; i++) {
      const sl = tRanks.slice(i, i + length);
      if (!isConsecutive(sl)) continue;
      const body = sl.flatMap(r => map.get(r).slice(0, 3));
      const ex = new Set(sl);
      if (type === 'airplane') push(body);
      else if (type === 'airplane_single') { const k = takeS(ex, length); if (k) push([...body, ...k]); }
      else { const k = takeP(ex, length); if (k) push([...body, ...k]); }
    }
  } else if (type === 'four_two_single') {
    for (const r of ranks) if (r > mainRank && map.get(r).length === 4) {
      const k = takeS(new Set([r]), 2); if (k) push([...map.get(r), ...k]);
    }
  } else if (type === 'four_two_pair') {
    for (const r of ranks) if (r > mainRank && map.get(r).length === 4) {
      const k = takeP(new Set([r]), 2); if (k) push([...map.get(r), ...k]);
    }
  }

  if (type !== 'rocket') {
    for (const r of ranks) if (map.get(r).length === 4 && (type !== 'bomb' || r > mainRank)) push(map.get(r));
  }
  if (hasRocket) push([map.get(16)[0], map.get(17)[0]]);
  return results;
}

// ==================== 初始化与连接 ====================
window.addEventListener('DOMContentLoaded', () => {
  initAudioUnlockAndPanel();
  initBindings();
  initPlayerAndRoom();
});

const scheduleRelayoutHand = () => {
  setTimeout(() => {
    if (ddzState && ddzState.myHand) renderMyHand(ddzState.myHand);
  }, 80);
};
window.addEventListener('resize', scheduleRelayoutHand);
window.addEventListener('orientationchange', scheduleRelayoutHand);

function refreshSoundPanelUI() {
  const bgmOn = DdzAudio.isBgmOn();
  const sfxOn = DdzAudio.isSfxOn();
  const voice = DdzAudio.getVoice();

  bgmToggleBtn.textContent = bgmOn ? '开启' : '关闭';
  bgmToggleBtn.classList.toggle('is-on', bgmOn);

  sfxToggleBtn.textContent = sfxOn ? '开启' : '关闭';
  sfxToggleBtn.classList.toggle('is-on', sfxOn);

  voiceFemaleBtn.classList.toggle('active', voice === 'female');
  voiceMaleBtn.classList.toggle('active', voice === 'male');

  soundBtnIcon.textContent = (bgmOn || sfxOn) ? '🔊' : '🔇';
}

function initAudioUnlockAndPanel() {
  refreshSoundPanelUI();

  const onFirstGesture = () => {
    DdzAudio.unlock();
  };
  document.addEventListener('pointerdown', onFirstGesture, { once: true });
  document.addEventListener('click', onFirstGesture, { once: true });

  soundMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    DdzAudio.unlock();
    const isOpen = soundPanel.style.display !== 'none';
    soundPanel.style.display = isOpen ? 'none' : 'flex';
  });

  soundPanel.addEventListener('click', (e) => e.stopPropagation());

  bgmToggleBtn.addEventListener('click', () => {
    DdzAudio.unlock();
    DdzAudio.setBgm(!DdzAudio.isBgmOn());
    refreshSoundPanelUI();
  });

  sfxToggleBtn.addEventListener('click', () => {
    DdzAudio.unlock();
    DdzAudio.setSfx(!DdzAudio.isSfxOn());
    refreshSoundPanelUI();
  });

  voiceFemaleBtn.addEventListener('click', () => {
    DdzAudio.unlock();
    DdzAudio.setVoice('female');
    refreshSoundPanelUI();
    DdzAudio.playVoice('female', 'call');
    socket.emit('ddz_set_voice', { voice: 'female' });
  });

  voiceMaleBtn.addEventListener('click', () => {
    DdzAudio.unlock();
    DdzAudio.setVoice('male');
    refreshSoundPanelUI();
    DdzAudio.playVoice('male', 'call');
    socket.emit('ddz_set_voice', { voice: 'male' });
  });

  document.addEventListener('click', () => {
    soundPanel.style.display = 'none';
    reactionPopover.style.display = 'none';
  });
}

function initPlayerAndRoom() {
  const urlParams = new URLSearchParams(window.location.search);
  const rp = urlParams.get('room');
  if (rp && rp.trim()) roomName = rp.trim();
  roomNameDisplay.textContent = roomName === 'sweet520' ? '分享牌桌' : roomName;

  const savedName = localStorage.getItem('couple_player_name');
  const savedAvatar = localStorage.getItem('couple_player_avatar');
  if (savedName) {
    playerName = savedName;
    selectedAvatar = savedAvatar || '🐱';
    joinDdzRoom();
  } else {
    setupPlayerModal();
    playerModal.style.display = 'flex';
  }
}

function setupPlayerModal() {
  const btns = avatarGrid.querySelectorAll('.avatar-btn');
  btns.forEach(btn => {
    btn.addEventListener('click', () => {
      btns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      selectedAvatar = btn.getAttribute('data-avatar');
    });
  });

  confirmPlayerBtn.addEventListener('click', () => {
    const val = playerNameInput.value.trim();
    if (!val) { alert('请输入你的昵称哦~'); return; }
    playerName = val;
    localStorage.setItem('couple_player_name', playerName);
    localStorage.setItem('couple_player_avatar', selectedAvatar);
    playerModal.style.display = 'none';
    joinDdzRoom();
  });

  playerNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') confirmPlayerBtn.click();
  });
}

function joinDdzRoom() {
  if (!playerName) return;
  myAvatarDisplay.textContent = selectedAvatar;
  myNameDisplay.textContent = playerName;
  socket.emit('ddz_join', {
    room: roomName,
    name: playerName,
    avatar: selectedAvatar,
    voice: DdzAudio.getVoice()
  });
}

socket.on('connect', () => {
  if (playerName) joinDdzRoom();
});

// ==================== UI 交互绑定（含横版滑选） ====================
function initBindings() {
  roomCopyBtn.addEventListener('click', () => {
    const url = `${window.location.origin}/doudizhu.html?room=${encodeURIComponent(roomName)}`;
    navigator.clipboard.writeText(url).then(() => {
      showToast('🔗 斗地主牌桌链接已复制，发给对方开局吧~');
    }).catch(() => {
      prompt('复制此链接发给对方：', url);
    });
  });

  modeDuoBtn.addEventListener('click', () => socket.emit('ddz_set_mode', { mode: 'duo' }));
  modeTrioBtn.addEventListener('click', () => socket.emit('ddz_set_mode', { mode: 'trio_ai' }));
  readyBtn.addEventListener('click', () => {
    DdzAudio.unlock();
    socket.emit('ddz_ready');
  });

  bidPassBtn.addEventListener('click', () => socket.emit('ddz_bid', { accept: false }));
  bidAcceptBtn.addEventListener('click', () => socket.emit('ddz_bid', { accept: true }));

  playPassBtn.addEventListener('click', () => {
    selectedIds.clear();
    socket.emit('ddz_pass');
  });

  clearSelBtn.addEventListener('click', () => {
    selectedIds.clear();
    updateSelectionUI();
  });

  hintBtn.addEventListener('click', () => {
    if (!ddzState || !ddzState.myHand) return;
    const isFree = !ddzState.lastPlay || ddzState.lastPlayId === ddzState.myId;
    const prevPat = isFree ? null : ddzState.lastPlay;
    cachedHints = findClientHints(ddzState.myHand, prevPat);
    if (cachedHints.length === 0) {
      showToast('没有能大过上家的牌哦，点击【不出】过牌吧~');
      return;
    }
    const chosen = cachedHints[hintCycleIdx % cachedHints.length];
    hintCycleIdx++;
    selectedIds = new Set(chosen.map(c => c.id));
    DdzAudio.playSfx('card_select');
    updateSelectionUI();
  });

  playBtn.addEventListener('click', () => {
    if (!ddzState || selectedIds.size === 0) {
      showToast('请先选择要出的牌哦~');
      return;
    }
    const chosen = ddzState.myHand.filter(c => selectedIds.has(c.id));
    const pat = analyzeCards(chosen);
    if (!pat) {
      showToast('选中的牌组不是合法牌型哦~');
      return;
    }
    const isFree = !ddzState.lastPlay || ddzState.lastPlayId === ddzState.myId;
    if (!isFree && !canBeat(pat, ddzState.lastPlay)) {
      showToast('选中的牌没有大过上家哦~');
      return;
    }
    socket.emit('ddz_play', { cardIds: Array.from(selectedIds) });
    selectedIds.clear();
  });

  reactionToggleBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = reactionPopover.style.display !== 'none';
    reactionPopover.style.display = isOpen ? 'none' : 'flex';
  });

  reactionPopover.addEventListener('click', (e) => e.stopPropagation());

  reactionPopover.querySelectorAll('.react-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      reactionPopover.style.display = 'none';
      socket.emit('ddz_reaction', {
        emoji: btn.getAttribute('data-emoji'),
        text: btn.getAttribute('data-text')
      });
    });
  });

  restartBtn.addEventListener('click', () => {
    endModal.style.display = 'none';
    socket.emit('ddz_restart');
  });

  switchModeBtn.addEventListener('click', () => {
    endModal.style.display = 'none';
    if (!ddzState) return;
    const nextMode = ddzState.mode === 'duo' ? 'trio_ai' : 'duo';
    socket.emit('ddz_set_mode', { mode: nextMode });
  });

  // 手指/鼠标横向滑选扑克牌（兼容原生横屏与 CSS 90° 横置舞台）
  let dragActive = false;
  let dragTargetState = true;
  const touchedDuringDrag = new Set();

  const handleCardHit = (clientX, clientY, isStart) => {
    const el = document.elementFromPoint(clientX, clientY);
    const cardEl = el && el.closest ? el.closest('#myHandContainer .poker-card') : null;
    if (!cardEl) return;
    const cid = cardEl.getAttribute('data-id');
    if (!cid || touchedDuringDrag.has(cid)) return;
    touchedDuringDrag.add(cid);
    if (isStart) dragTargetState = !selectedIds.has(cid);
    if (dragTargetState) selectedIds.add(cid);
    else selectedIds.delete(cid);
    DdzAudio.playSfx('card_select');
    updateSelectionUI();
  };

  myHandContainer.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    dragActive = true;
    touchedDuringDrag.clear();
    if (myHandContainer.setPointerCapture) {
      try { myHandContainer.setPointerCapture(e.pointerId); } catch (_) {}
    }
    handleCardHit(e.clientX, e.clientY, true);
  });

  myHandContainer.addEventListener('pointermove', (e) => {
    if (!dragActive) return;
    handleCardHit(e.clientX, e.clientY, false);
  });

  const stopDrag = () => {
    dragActive = false;
    touchedDuringDrag.clear();
  };
  myHandContainer.addEventListener('pointerup', stopDrag);
  myHandContainer.addEventListener('pointercancel', stopDrag);
}

// ==================== Socket 事件接收与音频协同 ====================
socket.on('ddz_state', (state) => {
  ddzState = state;
  hintCycleIdx = 0;

  const handIdSet = new Set((state.myHand || []).map(c => c.id));
  for (const sid of Array.from(selectedIds)) {
    if (!handIdSet.has(sid)) selectedIds.delete(sid);
  }

  renderHeaderAndMeta(state);
  renderOpponents(state);
  renderCenterAndLobby(state);
  renderMyArea(state);
  renderMyHand(state.myHand || []);
  renderEndModalIfEnded(state);
});

socket.on('ddz_audio', (data) => {
  if (!data) return;

  if (data.sfx === 'deal') {
    DdzAudio.playSfx('deal');
    return;
  }

  if (data.sfx === 'round_end') {
    const iWon = ddzState && Array.isArray(data.winnerIds) && data.winnerIds.includes(ddzState.myId);
    DdzAudio.playSfx(iWon ? 'win' : 'lose');
    if (data.springType) {
      setTimeout(() => DdzAudio.playVoice(data.voice || 'female', 'spring'), 320);
    }
    return;
  }

  if (data.sfx) {
    DdzAudio.playSfx(data.sfx);
  }

  if (data.clip) {
    const isCuteBarkMoment = data.isAI && (
      data.clip === 'call' || data.clip === 'rob' || data.clip === 'bomb' || data.clip === 'rocket'
    );
    if (isCuteBarkMoment) {
      DdzAudio.playSfx('bark');
      setTimeout(() => DdzAudio.playVoice('bichon', data.clip), 240);
    } else {
      DdzAudio.playVoice(data.voice || 'female', data.clip);
    }
  }

  if (data.warnClip) {
    setTimeout(() => {
      DdzAudio.playSfx('alert');
      DdzAudio.playVoice(data.voice || 'female', data.warnClip);
    }, 680);
  }
});

socket.on('ddz_effect', ({ label }) => {
  if (!label) return;
  effectBanner.textContent = label;
  effectBanner.style.display = 'block';
  if (effectTimer) clearTimeout(effectTimer);
  effectTimer = setTimeout(() => { effectBanner.style.display = 'none'; }, 2600);
});

socket.on('ddz_reaction', ({ sender, avatar, isAI, emoji, text }) => {
  const bubble = document.createElement('div');
  bubble.className = 'reaction-bubble';
  const avatarHtml = isAI
    ? '<img src="/images/pet/pet_idle.png" style="width:16px;height:16px;vertical-align:-3px;border-radius:50%;object-fit:cover;">'
    : escapeHtml(avatar || '🐱');
  bubble.innerHTML = `${avatarHtml} <strong>${escapeHtml(sender)}:</strong> ${escapeHtml(emoji || '')} ${escapeHtml(text || '')}`;
  bubble.style.left = `${28 + Math.random() * 44}%`;
  reactionLayer.appendChild(bubble);
  setTimeout(() => bubble.remove(), 2700);
});

socket.on('ddz_partner_status', ({ name, online }) => {
  showToast(online ? `💕 ${name} 已重新连线回到牌桌！` : `⚠️ ${name} 暂时断线，正在等待重连...`);
});

socket.on('ddz_error', ({ msg }) => {
  showToast(msg || '操作无效哦~');
});

function createCardElement(card, isTableSize = false, isSelected = false) {
  const div = document.createElement('div');
  let colorCls = 'is-black';
  if (card.rank === 17) colorCls = 'is-joker-big';
  else if (card.rank === 16) colorCls = 'is-joker-small';
  else if (card.suit === 'H' || card.suit === 'D') colorCls = 'is-red';

  div.className = `poker-card ${colorCls} ${isTableSize ? 'size-table' : ''} ${isSelected ? 'is-selected' : ''}`;
  div.setAttribute('data-id', card.id);

  const suitSym = card.rank >= 16
    ? (card.rank === 17 ? '👑' : '🌟')
    : (SUIT_SYMBOLS[card.suit] || '♠');

  div.innerHTML = `
    <div class="card-corner">
      <span class="card-rank">${escapeHtml(card.label)}</span>
      <span class="card-suit">${card.rank >= 16 ? '' : suitSym}</span>
    </div>
    <div class="card-center-art">${suitSym}</div>
  `;
  return div;
}

function renderHeaderAndMeta(state) {
  modeBadge.textContent = state.mode === 'duo' ? '1v1 二人局' : '带小比熊三人局';
  multBadge.textContent = `🔥 ×${state.multiplier || 1}`;

  if (state.mode === 'duo' && state.letCards > 0) {
    letCardsBadge.style.display = 'inline-block';
    letCardsBadge.textContent = `🎁 农民让 ${state.letCards} 张`;
  } else {
    letCardsBadge.style.display = 'none';
  }

  bottomCardsSlots.innerHTML = '';
  if (state.bottomCards && state.bottomCards.length === 3) {
    state.bottomCards.forEach(c => {
      const mini = document.createElement('div');
      mini.className = 'mini-card-face';
      const isRed = c.suit === 'H' || c.suit === 'D' || c.rank === 17;
      mini.style.color = isRed ? '#E85D68' : (c.rank === 16 ? '#47689E' : '#463529');
      const sym = c.rank >= 16 ? (c.rank === 17 ? '👑' : '🌟') : (SUIT_SYMBOLS[c.suit] || '');
      mini.innerHTML = `<span>${escapeHtml(c.label)}</span><span>${sym}</span>`;
      bottomCardsSlots.appendChild(mini);
    });
  } else {
    for (let i = 0; i < 3; i++) {
      const bk = document.createElement('div');
      bk.className = 'mini-card-back';
      bk.textContent = '🐾';
      bottomCardsSlots.appendChild(bk);
    }
  }
}

function renderOpponents(state) {
  opponentsArea.innerHTML = '';
  const opps = (state.seats || []).filter(s => s.id !== state.myId);
  const isTrio = state.mode === 'trio_ai' && opps.length >= 2;
  opponentsArea.classList.toggle('is-trio', isTrio);
  opponentsArea.classList.toggle('is-duo', !isTrio);

  opps.forEach((op, idx) => {
    const isTurn = (state.status === 'bidding' || state.status === 'playing') && state.currentTurnId === op.id;
    const card = document.createElement('div');
    const rightSide = isTrio && idx === 1;
    card.className = `opponent-card ${isTurn ? 'is-turn' : ''} ${rightSide ? 'is-right-seat' : ''}`;

    const avatarContent = op.isAI
      ? `<img class="opp-avatar-img" src="${escapeHtml(op.avatar)}" alt="AI小比熊">`
      : escapeHtml(op.avatar || '🐱');

    let roleHtml = '';
    if (op.role === 'landlord') roleHtml = '<span class="role-pill landlord">👑地主</span>';
    else if (op.role === 'farmer') roleHtml = '<span class="role-pill farmer">🌾农民</span>';

    const statusBadge = op.online === false ? '⏳断线' : `🏆${op.score || 0}`;

    card.innerHTML = `
      <div class="opp-info-box">
        <div class="opp-avatar-wrap">${avatarContent}</div>
        <div class="opp-meta">
          <div class="opp-name-line">${escapeHtml(op.name)} ${roleHtml}</div>
          <div class="opp-sub-line">
            <span>${statusBadge}</span>
            <span class="opp-count-badge">🃏 ${op.cardCount || 0}张</span>
            ${isTurn ? '<span style="color:#E85D68;font-weight:800;">● 出牌中</span>' : ''}
          </div>
        </div>
      </div>
      <div class="opp-played-strip"></div>
    `;

    const strip = card.querySelector('.opp-played-strip');
    if (op.lastPlayed && op.lastPlayed.length > 0) {
      op.lastPlayed.forEach(c => strip.appendChild(createCardElement(c, true, false)));
    } else if (op.lastActionText) {
      const span = document.createElement('span');
      span.className = 'action-word-pill';
      span.textContent = op.lastActionText;
      strip.appendChild(span);
    }

    opponentsArea.appendChild(card);
  });
}

function renderCenterAndLobby(state) {
  if (state.status === 'waiting') {
    lobbyOverlayCard.style.display = 'grid';
    myPlayedZone.style.display = 'none';
    endModal.style.display = 'none';

    modeDuoBtn.classList.toggle('active', state.mode === 'duo');
    modeTrioBtn.classList.toggle('active', state.mode === 'trio_ai');

    const mySeat = (state.seats || []).find(s => s.id === state.myId);
    const isMyReady = !!(mySeat && mySeat.isReady);

    if ((state.humanCount || 0) < 2) {
      lobbyStatusTip.textContent = '分享右上角链接给另一半，双人入座后即可发牌～';
      readyBtn.disabled = true;
    } else {
      lobbyStatusTip.textContent = state.mode === 'duo'
        ? '1v1 二人让牌局：去3/4共46张，抢地主翻倍且让牌！'
        : '三人经典局：你们 + AI小比熊打54张牌，小比熊童声助阵！';
      readyBtn.disabled = false;
    }

    readyBtn.textContent = isMyReady ? '✅ 取消准备' : '❤️ 我准备好了';
    readyBtn.classList.toggle('is-ready', isMyReady);

    readyPlayersList.innerHTML = '';
    (state.seats || []).filter(s => !s.isAI).forEach(p => {
      const chip = document.createElement('div');
      chip.className = `ready-chip ${p.isReady ? 'ok' : ''}`;
      chip.textContent = `${p.avatar || '🐱'} ${p.name} · ${p.isReady ? '已准备' : '等待中'}`;
      readyPlayersList.appendChild(chip);
    });
    if (state.mode === 'trio_ai') {
      const aiChip = document.createElement('div');
      aiChip.className = 'ready-chip ok';
      aiChip.textContent = '🐶 AI小比熊 · 就绪';
      readyPlayersList.appendChild(aiChip);
    }
    return;
  }

  lobbyOverlayCard.style.display = 'none';
  const mySeat = (state.seats || []).find(s => s.id === state.myId);
  myPlayedZone.innerHTML = '';
  if (mySeat && mySeat.lastPlayed && mySeat.lastPlayed.length > 0) {
    myPlayedZone.style.display = 'flex';
    mySeat.lastPlayed.forEach(c => myPlayedZone.appendChild(createCardElement(c, true, false)));
  } else if (mySeat && mySeat.lastActionText) {
    myPlayedZone.style.display = 'flex';
    const sp = document.createElement('span');
    sp.className = 'action-word-pill';
    sp.textContent = mySeat.lastActionText;
    myPlayedZone.appendChild(sp);
  } else {
    myPlayedZone.style.display = 'none';
  }
}

function renderMyArea(state) {
  const mySeat = (state.seats || []).find(s => s.id === state.myId);
  myAvatarDisplay.textContent = (mySeat && mySeat.avatar) || selectedAvatar;
  myNameDisplay.textContent = (mySeat && mySeat.name) || playerName;
  myScoreDisplay.textContent = `🏆 ${(mySeat && mySeat.score) || 0}`;

  if (mySeat && mySeat.role === 'landlord') {
    myRoleBadge.style.display = 'inline-block';
    myRoleBadge.className = 'role-pill landlord';
    myRoleBadge.textContent = '👑 地主';
  } else if (mySeat && mySeat.role === 'farmer') {
    myRoleBadge.style.display = 'inline-block';
    myRoleBadge.className = 'role-pill farmer';
    myRoleBadge.textContent = '🌾 农民';
  } else {
    myRoleBadge.style.display = 'none';
  }

  const isMyTurn = state.currentTurnId === state.myId;
  if (state.status === 'bidding' && isMyTurn) {
    bidControls.style.display = 'flex';
    playControls.style.display = 'none';
    const isRob = state.biddingSubPhase === 'rob';
    bidPassBtn.textContent = isRob ? '不抢' : '不叫';
    bidAcceptBtn.textContent = isRob ? '🔥 抢地主' : '👑 叫地主';
  } else if (state.status === 'playing' && isMyTurn) {
    bidControls.style.display = 'none';
    playControls.style.display = 'flex';
    const isFree = !state.lastPlay || state.lastPlayId === state.myId;
    playPassBtn.disabled = isFree;
  } else {
    bidControls.style.display = 'none';
    playControls.style.display = 'none';
  }

  updateSelectionUI();
}

function updateSelectionUI() {
  myHandContainer.querySelectorAll('.poker-card').forEach(el => {
    el.classList.toggle('is-selected', selectedIds.has(el.getAttribute('data-id')));
  });

  if (!ddzState || (ddzState.status !== 'playing' && ddzState.status !== 'bidding')) {
    selectionStatus.className = 'selection-hint';
    selectionStatus.textContent = '准备好了就开始摸牌吧~';
    return;
  }

  if (ddzState.status === 'bidding') {
    selectionStatus.className = 'selection-hint';
    selectionStatus.textContent = ddzState.currentTurnId === ddzState.myId
      ? '轮到你决定是否叫/抢地主啦！'
      : '等待其他人考虑叫地主...';
    return;
  }

  if (selectedIds.size > 0 && ddzState.myHand) {
    const chosen = ddzState.myHand.filter(c => selectedIds.has(c.id));
    const pat = analyzeCards(chosen);
    const isFree = !ddzState.lastPlay || ddzState.lastPlayId === ddzState.myId;
    if (pat && canBeat(pat, isFree ? null : ddzState.lastPlay)) {
      selectionStatus.className = 'selection-hint is-valid';
      selectionStatus.textContent = `✨ 可出：${pat.label}（${chosen.length}张）`;
    } else if (pat) {
      selectionStatus.className = 'selection-hint';
      selectionStatus.textContent = `已选：${pat.label}（暂未大过上家）`;
    } else {
      selectionStatus.className = 'selection-hint';
      selectionStatus.textContent = `已选 ${chosen.length} 张牌，可继续点选或横滑`;
    }
  } else if (ddzState.currentTurnId === ddzState.myId) {
    selectionStatus.className = 'selection-hint is-valid';
    selectionStatus.textContent = (!ddzState.lastPlay || ddzState.lastPlayId === ddzState.myId)
      ? '🌟 轮到你首发，请任意出牌~'
      : `请管住上家：${ddzState.lastPlay.label}`;
  } else {
    const curSeat = (ddzState.seats || []).find(s => s.id === ddzState.currentTurnId);
    selectionStatus.className = 'selection-hint';
    selectionStatus.textContent = `⏳ 等待 ${curSeat ? curSeat.name : '对方'} 出牌...`;
  }
}

function renderMyHand(hand) {
  myHandContainer.innerHTML = '';
  if (!hand || hand.length === 0) return;

  // 以横版舞台容器实测宽度计算步距，确保每张大牌数字/花色清晰完整露出
  const stageW = myHandWrap.clientWidth || (landscapeRoot ? landscapeRoot.clientWidth : window.innerWidth) || 720;
  const isWide = stageW >= 920 && (landscapeRoot ? landscapeRoot.clientHeight : window.innerHeight) >= 520;
  const cardW = isWide ? 86 : 72;
  const availW = Math.max(460, stageW - 24);
  const count = hand.length;

  let overlap = isWide ? -34 : -28;
  if (count > 1) {
    const step = Math.min(cardW * 0.72, (availW - cardW) / (count - 1));
    overlap = Math.floor(step - cardW);
  }

  hand.forEach((card, idx) => {
    const el = createCardElement(card, false, selectedIds.has(card.id));
    if (idx > 0) el.style.marginLeft = `${overlap}px`;
    myHandContainer.appendChild(el);
  });
}

function renderEndModalIfEnded(state) {
  if (state.status !== 'ended') {
    endModal.style.display = 'none';
    return;
  }

  const iWon = Array.isArray(state.winnerIds) && state.winnerIds.includes(state.myId);
  endEmoji.textContent = iWon ? '🎉' : '🥺';
  endTitle.textContent = iWon ? '这把太厉害啦！大获全胜～' : '差一点点！下把赢回来～';

  const roleText = state.winnerRole === 'landlord' ? '地主获胜' : '农民获胜';
  const springLabel = state.springType === 'spring'
    ? ' · 🌸 春天×2'
    : (state.springType === 'anti_spring' ? ' · 🌪️ 反春×2' : '');
  endSubtitle.textContent = `${roleText}${springLabel} · 最终倍率 ×${state.multiplier || 1}`;
  coinRewardPill.textContent = `🦴 已为小比熊赚取 +${state.lastWinCoins || 30} 骨头币！`;

  endScoresGrid.innerHTML = '';
  (state.seats || []).forEach(s => {
    const row = document.createElement('div');
    row.className = 'end-score-row';
    const isWinSeat = (state.winnerIds || []).includes(s.id);
    row.innerHTML = `
      <span>${s.isAI ? '🐶' : escapeHtml(s.avatar || '🐱')} ${escapeHtml(s.name)}（${s.role === 'landlord' ? '地主' : '农民'}）</span>
      <span style="color:${isWinSeat ? '#047857' : '#B45309'}">${isWinSeat ? '🏆 胜' : '惜败'} · 总分 ${s.score || 0}</span>
    `;
    endScoresGrid.appendChild(row);
  });

  endHandsList.innerHTML = '';
  (state.endHands || []).forEach(eh => {
    const line = document.createElement('div');
    line.className = 'end-hand-line';
    const cardsText = eh.hand && eh.hand.length > 0
      ? eh.hand.map(c => c.label).join(' ')
      : '已全部出完 🎉';
    line.innerHTML = `<strong>${escapeHtml(eh.name)}:</strong> ${escapeHtml(cardsText)}`;
    endHandsList.appendChild(line);
  });

  switchModeBtn.textContent = state.mode === 'duo' ? '🔀 换小比熊三人局' : '🔀 换1v1二人局';
  endModal.style.display = 'flex';
}

function showToast(msg) {
  const toast = document.createElement('div');
  toast.className = 'ddz-toast';
  toast.textContent = msg;
  (landscapeRoot || document.body).appendChild(toast);
  setTimeout(() => toast.remove(), 2500);
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"'`=/]/g, (s) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
    "'": '&#39;', '/': '&#x2F;', '`': '&#x60;', '=': '&#x3D;'
  }[s]));
}
