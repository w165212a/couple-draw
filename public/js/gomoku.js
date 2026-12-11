// 双人对弈五子棋核心逻辑（GOMOKU_UNIT.02 浅银科技机能版）

const socket = io();

// 元素引用
const homeNavBtn = document.getElementById('homeNavBtn');
const roomBtn = document.getElementById('roomBtn');
const roomDisplay = document.getElementById('roomDisplay');
const soundToggleBtn = document.getElementById('soundToggleBtn');
const skinToggleBtn = document.getElementById('skinToggleBtn');
const skinStatus = document.getElementById('skinStatus');

const indBlack = document.getElementById('indBlack');
const blackPlayerAvatar = document.getElementById('blackPlayerAvatar');
const blackPlayerName = document.getElementById('blackPlayerName');
const blackPlayerScore = document.getElementById('blackPlayerScore');
const blackReadyTag = document.getElementById('blackReadyTag');

const indWhite = document.getElementById('indWhite');
const whitePlayerAvatar = document.getElementById('whitePlayerAvatar');
const whitePlayerName = document.getElementById('whitePlayerName');
const whitePlayerScore = document.getElementById('whitePlayerScore');
const whiteReadyTag = document.getElementById('whiteReadyTag');

const turnIndicatorPill = document.getElementById('turnIndicatorPill');
const turnText = document.getElementById('turnText');
const vsScoreText = document.getElementById('vsScoreText');
const ledsBlack = document.getElementById('ledsBlack');
const ledsWhite = document.getElementById('ledsWhite');

const boardContainer = document.getElementById('boardContainer');
const gomokuCanvas = document.getElementById('gomokuCanvas');
const ctx = gomokuCanvas.getContext('2d');

const readyBtn = document.getElementById('readyBtn');
const undoBtn = document.getElementById('undoBtn');
const drawBtn = document.getElementById('drawBtn');
const surrenderBtn = document.getElementById('surrenderBtn');
const editWheelBtn = document.getElementById('editWheelBtn');
const editWheelInModalBtn = document.getElementById('editWheelInModalBtn');

// 弹窗引用
const nameModal = document.getElementById('nameModal');
const avatarGrid = document.getElementById('avatarGrid');
const nameInput = document.getElementById('nameInput');
const confirmNameBtn = document.getElementById('confirmNameBtn');

const skinModal = document.getElementById('skinModal');
const dismissSkinModalBtn = document.getElementById('dismissSkinModalBtn');
const closeSkinModalBtn = document.getElementById('closeSkinModalBtn');
const skinCards = document.querySelectorAll('.skin-card');

const undoPromptModal = document.getElementById('undoPromptModal');
const undoPromptDesc = document.getElementById('undoPromptDesc');
const acceptUndoBtn = document.getElementById('acceptUndoBtn');
const rejectUndoBtn = document.getElementById('rejectUndoBtn');

const drawPromptModal = document.getElementById('drawPromptModal');
const drawPromptDesc = document.getElementById('drawPromptDesc');
const acceptDrawBtn = document.getElementById('acceptDrawBtn');
const rejectDrawBtn = document.getElementById('rejectDrawBtn');

const wheelEditModal = document.getElementById('wheelEditModal');
const dismissWheelEditBtn = document.getElementById('dismissWheelEditBtn');
const wheelItemsList = document.getElementById('wheelItemsList');
const newWheelItemInput = document.getElementById('newWheelItemInput');
const addWheelItemBtn = document.getElementById('addWheelItemBtn');
const resetWheelDefaultBtn = document.getElementById('resetWheelDefaultBtn');
const cancelWheelEditBtn = document.getElementById('cancelWheelEditBtn');
const saveWheelEditBtn = document.getElementById('saveWheelEditBtn');

const gameOverModal = document.getElementById('gameOverModal');
const gameOverTitle = document.getElementById('gameOverTitle');
const gameOverDesc = document.getElementById('gameOverDesc');
const wheelCanvas = document.getElementById('wheelCanvas');
const spinWheelBtn = document.getElementById('spinWheelBtn');
const wheelPointer = document.getElementById('wheelPointer');
const punishmentResultBanner = document.getElementById('punishmentResultBanner');
const nextRoundBtn = document.getElementById('nextRoundBtn');

// 皮肤体系
const VALID_SKINS = ['quantum', 'mecha', 'crystal'];
const SKIN_NAMES = {
  quantum: '量子双核',
  mecha: '机甲脉冲',
  crystal: '全息晶体'
};

const savedRawSkin = localStorage.getItem('gomoku_skin') || 'quantum';
let currentSkin = VALID_SKINS.includes(savedRawSkin) ? savedRawSkin : 'quantum';
let pendingSkin = currentSkin;

// 状态变量
let roomName = 'sweet520';
let playerName = '';
let selectedAvatar = '🦌';
let myColor = null; // 'black' | 'white' | 'spectator'
let isMyReady = false;

let board = Array(15).fill(null).map(() => Array(15).fill(0));
let currentTurn = 'black';
let gameStatus = 'waiting'; // 'waiting' | 'playing' | 'ended'
let lastMove = null;
let winningLine = null;
let soundEnabled = (localStorage.getItem('gomoku_sound') !== 'false');

// 16项默认情侣语音通话即时小惩罚（支持房间内自定义修改同步，最多20项）
const DEFAULT_PUNISHMENTS = [
  "🎤 清唱两句歌（对方指定）",
  "🐾 学小猫撒娇连叫三声",
  "💌 土味情话连说三句",
  "🌹 认真夸赞对方三个优点",
  "😘 隔空对着麦么么哒三下",
  "📣 换个专属爱称连叫五声",
  "🗣️ 夹子音撒娇说一句情话",
  "🎭 用霸总语气深情表白",
  "👅 一口气挑战念段绕口令",
  "🤫 真心话回答对方一个问题",
  "🎧 贴麦轻声说一句晚安情话",
  "😂 模仿对方平时说话口头禅",
  "🎵 哼唱一首歌让对方猜歌名",
  "🌟 立刻答应一个语音小要求",
  "📖 用播音腔深情朗诵一句诗",
  "🐱 接下来1分钟句尾都带喵"
];

let punishments = [...DEFAULT_PUNISHMENTS];
let isSpinning = false;
let currentWheelAngle = 0;
let spinResetTimer = null;

// 1. 初始化音效合成器 (Web Audio API)
let audioCtx = null;
function initAudio() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) {
      audioCtx = new AudioContext();
    }
  }
}

function playStoneSound() {
  if (!soundEnabled) return;
  try {
    initAudio();
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(80, audioCtx.currentTime + 0.08);

    gain.gain.setValueAtTime(0.8, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.08);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start();
    osc.stop(audioCtx.currentTime + 0.09);
  } catch (e) {
    console.error('Audio play error:', e);
  }
}

function playVictorySound() {
  if (!soundEnabled) return;
  try {
    initAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const notes = [261.6, 329.6, 392.0, 523.3];
    notes.forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.1);
      gain.gain.setValueAtTime(0.4, now + idx * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.1 + 0.25);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + idx * 0.1);
      osc.stop(now + idx * 0.1 + 0.28);
    });
  } catch (e) {}
}

// 2. 页面启动与玩家初始化
window.addEventListener('DOMContentLoaded', () => {
  syncSkinIndicators();
  renderSkinModalPreviews();
  setupCanvasSize();

  let resizeRaf = null;
  const scheduleBoardRedraw = () => {
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = null;
      setupCanvasSize();
      drawBoard();
    });
  };

  if (typeof ResizeObserver !== 'undefined' && boardContainer) {
    const ro = new ResizeObserver(scheduleBoardRedraw);
    ro.observe(boardContainer);
  }
  window.addEventListener('resize', scheduleBoardRedraw);
  window.addEventListener('orientationchange', () => setTimeout(scheduleBoardRedraw, 180));

  initPlayerAndRoom();
  setupSkinModal();
  setupSoundToggle();
  setupWheel();
  initBoardInteraction();
});

function initPlayerAndRoom() {
  const urlParams = new URLSearchParams(window.location.search);
  const roomParam = urlParams.get('room');
  if (roomParam) {
    roomName = roomParam.trim();
  }
  roomDisplay.textContent = roomName;

  const savedName = localStorage.getItem('couple_player_name');
  const savedAvatar = localStorage.getItem('couple_player_avatar');

  if (savedName) {
    playerName = savedName;
    selectedAvatar = savedAvatar || '🦌';
    joinGomoku();
  } else {
    setupAvatarPicker();
    nameModal.style.display = 'flex';
  }
}

function setupAvatarPicker() {
  const avatarButtons = avatarGrid.querySelectorAll('.avatar-btn');
  avatarButtons.forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-avatar') === selectedAvatar);
    btn.addEventListener('click', () => {
      avatarButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      selectedAvatar = btn.getAttribute('data-avatar');
    });
  });

  confirmNameBtn.addEventListener('click', () => {
    const val = nameInput.value.trim();
    if (!val) {
      alert('请输入你的专属昵称哦~');
      return;
    }
    playerName = val;
    localStorage.setItem('couple_player_name', playerName);
    localStorage.setItem('couple_player_avatar', selectedAvatar);
    nameModal.style.display = 'none';
    joinGomoku();
  });

  nameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') confirmNameBtn.click();
  });
}

function joinGomoku() {
  socket.emit('gomoku_join', { room: roomName, name: playerName, avatar: selectedAvatar });
}

socket.on('connect', () => {
  if (playerName) {
    joinGomoku();
  }
});

if (homeNavBtn) {
  homeNavBtn.addEventListener('click', (e) => {
    if (gameStatus === 'playing' && !confirm('正在对弈中，确定要返回专属小世界首页吗？')) {
      e.preventDefault();
    }
  });
}

roomBtn.addEventListener('click', () => {
  const shareUrl = `${window.location.origin}/gomoku.html?room=${encodeURIComponent(roomName)}`;
  navigator.clipboard.writeText(shareUrl).then(() => {
    showToast('🔗 五子棋对弈链接已复制！快发给宝贝吧~');
  }).catch(() => {
    prompt('复制链接发给对方：', shareUrl);
  });
});

function setupSoundToggle() {
  soundToggleBtn.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    localStorage.setItem('gomoku_sound', soundEnabled);
    soundToggleBtn.innerHTML = soundEnabled ? '<span>🔊 音效</span>' : '<span>🔇 静音</span>';
    showToast(soundEnabled ? '🔊 落子音效已开启' : '🔇 音效已静音');
  });
  soundToggleBtn.innerHTML = soundEnabled ? '<span>🔊 音效</span>' : '<span>🔇 静音</span>';
}

// 皮肤同步与独立弹窗控制（仅点击皮肤按钮弹出）
function renderPieceCanvas(canvas, side, skin) {
  if (!canvas || !canvas.getContext) return;
  const cssSize = 34;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const px = Math.round(cssSize * dpr);
  if (canvas.width !== px || canvas.height !== px) {
    canvas.width = px;
    canvas.height = px;
  }
  const c = canvas.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, cssSize, cssSize);
  drawTechPiece(c, cssSize / 2, cssSize / 2, 13.5, side, skin);
}

function renderSkinModalPreviews() {
  const previewCanvases = document.querySelectorAll('.skin-preview-canvas[data-skin-preview]');
  const w = 86;
  const h = 50;
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  previewCanvases.forEach(canvas => {
    const skinKey = canvas.getAttribute('data-skin-preview') || 'quantum';
    const pw = Math.round(w * dpr);
    const ph = Math.round(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const c = canvas.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    drawTechPiece(c, 28, 22, 15.5, 'black', skinKey);
    drawTechPiece(c, 56, 28, 15.5, 'white', skinKey);
  });
}

function syncSkinIndicators() {
  if (skinStatus) {
    skinStatus.textContent = `SKIN: ${SKIN_NAMES[currentSkin] || '量子双核'}`;
  }
  renderPieceCanvas(indBlack, 'black', currentSkin);
  renderPieceCanvas(indWhite, 'white', currentSkin);
}

function setupSkinModal() {
  const syncCardSelection = (skinKey) => {
    skinCards.forEach(c => {
      c.classList.toggle('active', c.getAttribute('data-skin') === skinKey);
    });
  };

  skinToggleBtn.addEventListener('click', () => {
    pendingSkin = currentSkin;
    syncCardSelection(pendingSkin);
    renderSkinModalPreviews();
    skinModal.style.display = 'flex';
  });

  if (dismissSkinModalBtn) {
    dismissSkinModalBtn.addEventListener('click', () => {
      skinModal.style.display = 'none';
    });
  }

  skinModal.addEventListener('click', (e) => {
    if (e.target === skinModal) skinModal.style.display = 'none';
  });

  skinCards.forEach(card => {
    card.addEventListener('click', () => {
      pendingSkin = card.getAttribute('data-skin') || 'quantum';
      syncCardSelection(pendingSkin);
    });
  });

  closeSkinModalBtn.addEventListener('click', () => {
    currentSkin = VALID_SKINS.includes(pendingSkin) ? pendingSkin : 'quantum';
    localStorage.setItem('gomoku_skin', currentSkin);
    syncSkinIndicators();
    drawBoard();
    skinModal.style.display = 'none';
    showToast(`🎨 已切换为【${SKIN_NAMES[currentSkin]}】棋子皮肤`);
  });
}

// 3. 画布高DPI适配、统一坐标映射与科技风棋盘绘制
function getBoardMetrics(size) {
  const pad = size * 0.072;
  const step = (size - pad * 2) / 14;
  return { pad, step };
}

function setupCanvasSize() {
  if (!boardContainer || !gomokuCanvas) return;
  const rect = gomokuCanvas.getBoundingClientRect();
  if (rect.width < 20 || rect.height < 20) return;

  const size = Math.min(rect.width, rect.height);
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const targetPx = Math.round(size * dpr);

  if (gomokuCanvas.width !== targetPx || gomokuCanvas.height !== targetPx) {
    gomokuCanvas.width = targetPx;
    gomokuCanvas.height = targetPx;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

// 1. 发光四角星芒星位（替换原来的圆点星位）
function drawStarPoint(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#06b6d4';
  ctx.shadowColor = '#22d3ee';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const nextA = a + Math.PI / 4;
    ctx.lineTo(Math.cos(a) * r * 1.9, Math.sin(a) * r * 1.9);
    ctx.lineTo(Math.cos(nextA) * r * 0.55, Math.sin(nextA) * r * 0.55);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// 2. 高精立体科技棋子（3层金属倒角 + 机械卡槽 + 能量核 + 多面水晶）
function drawTechPiece(ctx, x, y, radius, side, skin) {
  ctx.save();
  const isBlack = side === 'black';

  // 底部立体投影
  ctx.shadowColor = 'rgba(15, 23, 42, 0.42)';
  ctx.shadowBlur = radius * 0.5;
  ctx.shadowOffsetY = radius * 0.22;

  if (skin === 'quantum') {
    // === 01 量子双核：黑曜石+冰蓝核 vs 陶瓷白+信号橙核 ===
    const outerG = ctx.createRadialGradient(x - radius * 0.35, y - radius * 0.35, radius * 0.1, x, y, radius);
    if (isBlack) {
      outerG.addColorStop(0, '#4b5563');
      outerG.addColorStop(0.55, '#1e2430');
      outerG.addColorStop(1, '#090b10');
    } else {
      outerG.addColorStop(0, '#ffffff');
      outerG.addColorStop(0.65, '#e2e8f0');
      outerG.addColorStop(1, '#94a3b8');
    }
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = outerG;
    ctx.fill();

    // 取消投影，画内部机械凹槽与4道装甲切缝
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = isBlack ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.18)';
    ctx.lineWidth = Math.max(1.2, radius * 0.08);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * radius * 0.55, y + Math.sin(a) * radius * 0.55);
      ctx.lineTo(x + Math.cos(a) * radius * 0.96, y + Math.sin(a) * radius * 0.96);
      ctx.stroke();
    }

    // 发光能量环 + 内核
    const coreColor = isBlack ? '#00e5ff' : '#ff6200';
    const coreLight = isBlack ? '#b8f7ff' : '#ffe2b8';
    ctx.save();
    ctx.shadowColor = coreColor;
    ctx.shadowBlur = radius * 0.45;
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = Math.max(2, radius * 0.17);
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.48, 0, Math.PI * 2);
    ctx.stroke();

    const coreG = ctx.createRadialGradient(x, y, 0, x, y, radius * 0.36);
    coreG.addColorStop(0, coreLight);
    coreG.addColorStop(0.6, coreColor);
    coreG.addColorStop(1, isBlack ? '#0b192c' : '#9a3412');
    ctx.fillStyle = coreG;
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (skin === 'mecha') {
    // === 02 机甲脉冲：钴蓝六角机甲 vs 赤焰橙六角机甲 ===
    const g = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, radius * 0.1, x, y, radius);
    if (isBlack) {
      g.addColorStop(0, '#60a5fa');
      g.addColorStop(0.5, '#1d4ed8');
      g.addColorStop(1, '#0b2266');
    } else {
      g.addColorStop(0, '#fdba74');
      g.addColorStop(0.5, '#f97316');
      g.addColorStop(1, '#9a3412');
    }
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();

    ctx.shadowColor = 'transparent';
    // 外圈金属斜边高光
    ctx.strokeStyle = isBlack ? 'rgba(147,197,253,0.6)' : 'rgba(255,237,213,0.75)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 内部六边形脉冲环
    ctx.save();
    ctx.strokeStyle = isBlack ? '#38f9ff' : '#fff7cc';
    ctx.shadowColor = isBlack ? '#38f9ff' : '#ffea75';
    ctx.shadowBlur = 6;
    ctx.lineWidth = Math.max(1.8, radius * 0.14);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 6;
      const px = x + Math.cos(a) * radius * 0.56;
      const py = y + Math.sin(a) * radius * 0.56;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();

    // 中心发光核
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, radius * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    // === 03 全息晶体：多面切角深紫黑晶 vs 极光翡翠切面晶 ===
    const sides = 8;
    const pts = [];
    for (let i = 0; i < sides; i++) {
      const a = (i * Math.PI * 2) / sides - Math.PI / 8;
      pts.push([x + Math.cos(a) * radius, y + Math.sin(a) * radius]);
    }
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.closePath();

    const g = ctx.createLinearGradient(x - radius, y - radius, x + radius, y + radius);
    if (isBlack) {
      g.addColorStop(0, '#7e22ce');
      g.addColorStop(0.45, '#1e1b4b');
      g.addColorStop(1, '#3b0764');
    } else {
      g.addColorStop(0, '#ecfdf5');
      g.addColorStop(0.5, '#34d399');
      g.addColorStop(1, '#67e8f9');
    }
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowColor = 'transparent';

    // 切面折射棱线（让晶体真正有宝石切面感）
    const innerR = radius * 0.52;
    const innerPts = [];
    for (let i = 0; i < sides; i++) {
      const a = (i * Math.PI * 2) / sides - Math.PI / 8;
      innerPts.push([x + Math.cos(a) * innerR, y + Math.sin(a) * innerR]);
    }
    ctx.strokeStyle = isBlack ? 'rgba(216,180,254,0.55)' : 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < sides; i++) {
      ctx.beginPath();
      ctx.moveTo(pts[i][0], pts[i][1]);
      ctx.lineTo(innerPts[i][0], innerPts[i][1]);
      ctx.stroke();
    }
    // 中心切面高光
    ctx.beginPath();
    innerPts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.closePath();
    ctx.fillStyle = isBlack ? 'rgba(192,132,252,0.28)' : 'rgba(255,255,255,0.55)';
    ctx.fill();
    ctx.stroke();
  }

  // 顶部玻璃反光高光（通用提亮）
  ctx.shadowColor = 'transparent';
  const gloss = ctx.createLinearGradient(x, y - radius, x, y);
  gloss.addColorStop(0, 'rgba(255,255,255,0.45)');
  gloss.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gloss;
  ctx.beginPath();
  ctx.ellipse(x, y - radius * 0.42, radius * 0.52, radius * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawBoard() {
  const rect = gomokuCanvas.getBoundingClientRect();
  const size = Math.min(rect.width, rect.height);
  if (size < 20) return;

  const { pad, step } = getBoardMetrics(size);

  // 1. 浅银钛金属棋盘底色
  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#f8fafc');
  bg.addColorStop(1, '#e8eef5');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // 2. 1~15 工业坐标刻度
  const fontSize = Math.max(8, Math.round(step * 0.34));
  ctx.save();
  ctx.fillStyle = '#64748b';
  ctx.font = `700 ${fontSize}px "SF Mono", Menlo, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 15; i++) {
    const pos = pad + i * step;
    ctx.fillText(String(i + 1), pos, pad * 0.44);
    ctx.fillText(String(i + 1), pad * 0.44, pos);
  }
  ctx.restore();

  // 3. 网格线（外框微加粗）
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.42)';
  for (let i = 0; i < 15; i++) {
    const p = pad + i * step;
    ctx.lineWidth = (i === 0 || i === 14) ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(pad, p);
    ctx.lineTo(size - pad, p);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(p, pad);
    ctx.lineTo(p, size - pad);
    ctx.stroke();
  }

  // 4. 发光青色四角星芒星位点
  const stars = [[3, 3], [3, 11], [7, 7], [11, 3], [11, 11]];
  stars.forEach(([r, c]) => {
    const sx = pad + c * step;
    const sy = pad + r * step;
    drawStarPoint(ctx, sx, sy, Math.max(3, step * 0.14));
  });

  // 5. 绘制已落棋子
  const radius = step * 0.43;
  for (let r = 0; r < 15; r++) {
    for (let c = 0; c < 15; c++) {
      const stone = board[r][c];
      if (stone !== 0) {
        const side = stone === 1 ? 'black' : 'white';
        drawTechPiece(ctx, pad + c * step, pad + r * step, radius, side, currentSkin);
      }
    }
  }

  // 6. 最新落子高亮指示点
  if (lastMove && Number.isFinite(lastMove.row) && Number.isFinite(lastMove.col)) {
    const lx = pad + lastMove.col * step;
    const ly = pad + lastMove.row * step;
    ctx.save();
    ctx.beginPath();
    ctx.arc(lx, ly, Math.max(2.5, radius * 0.22), 0, Math.PI * 2);
    ctx.fillStyle = lastMove.color === 'black' ? '#c4ff0e' : '#ff2a85';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();
  }

  // 7. 获胜五连珠高光金线
  if (winningLine && winningLine.length >= 5) {
    ctx.save();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 4.5;
    ctx.shadowColor = '#fbbf24';
    ctx.shadowBlur = 12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pad + winningLine[0].col * step, pad + winningLine[0].row * step);
    for (let i = 1; i < winningLine.length; i++) {
      ctx.lineTo(pad + winningLine[i].col * step, pad + winningLine[i].row * step);
    }
    ctx.stroke();
    ctx.restore();
  }
}

// 4. 点击棋盘落子交互（共用 getBoardMetrics 保证全端精确对齐）
function initBoardInteraction() {
  function handlePointerAction(e) {
    if (gameStatus !== 'playing') {
      if (gameStatus === 'waiting') showToast('请双方先点击“准备对局”开启棋局哦~');
      return;
    }

    if (myColor !== currentTurn) {
      showToast('现在是对方的回合，请耐心等待对方落子~');
      return;
    }

    const rect = gomokuCanvas.getBoundingClientRect();
    const size = Math.min(rect.width, rect.height);
    if (size < 20) return;

    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    const { pad, step } = getBoardMetrics(size);

    const col = Math.round((clickX - pad) / step);
    const row = Math.round((clickY - pad) / step);

    if (row < 0 || row >= 15 || col < 0 || col >= 15) return;
    if (board[row][col] !== 0) {
      showToast('这里已经有棋子啦~');
      return;
    }

    socket.emit('gomoku_move', { row, col });
  }

  gomokuCanvas.addEventListener('click', handlePointerAction);
}

// 5. 准备与对局操作按钮
readyBtn.addEventListener('click', () => {
  if (gameStatus === 'playing') return;
  socket.emit('gomoku_ready');
});

undoBtn.addEventListener('click', () => {
  if (gameStatus !== 'playing') {
    showToast('对局未开始，无需悔棋');
    return;
  }
  socket.emit('gomoku_undo_request');
  showToast('🕊️ 悔棋申请已发送给对方，等待对方同意...');
});

if (drawBtn) {
  drawBtn.addEventListener('click', () => {
    if (gameStatus !== 'playing') return;
    socket.emit('gomoku_draw_request');
    showToast('🤝 已向对方发送和棋申请...');
  });
}

surrenderBtn.addEventListener('click', () => {
  if (gameStatus !== 'playing') return;
  if (confirm('确定要认输吗？输了要接受惩罚转盘彩蛋哦~ 😜')) {
    socket.emit('gomoku_surrender');
  }
});

// 6. Socket 事件接收与界面响应
socket.on('gomoku_state', (data) => {
  board = data.board;
  currentTurn = data.currentTurn;
  gameStatus = data.status;
  lastMove = data.lastMove;
  winningLine = data.winningLine;

  if (Array.isArray(data.punishments) && data.punishments.length >= 2) {
    punishments = [...data.punishments];
    drawWheelCanvas();
  }

  const me = data.players.find(p => p.socketId === socket.id)
    || data.players.find(p => p.name === playerName);
  if (me) {
    myColor = me.color;
    isMyReady = !!me.isReady;
  }

  const blackP = data.players.find(p => p.color === 'black');
  const whiteP = data.players.find(p => p.color === 'white');

  if (blackP) {
    blackPlayerAvatar.textContent = blackP.avatar || '🐶';
    blackPlayerName.textContent = blackP.name;
    blackPlayerScore.textContent = `胜局: ${blackP.score || 0}`;
    blackReadyTag.textContent = blackP.isReady ? '已准备' : '未准备';
    blackReadyTag.className = `ready-tag ${blackP.isReady ? 'is-ready' : 'not-ready'}`;
  } else {
    blackPlayerName.textContent = '等待加入...';
    blackPlayerScore.textContent = '胜局: 0';
    blackReadyTag.textContent = '空缺';
    blackReadyTag.className = 'ready-tag not-ready';
  }

  if (whiteP) {
    whitePlayerAvatar.textContent = whiteP.avatar || '🐱';
    whitePlayerName.textContent = whiteP.name;
    whitePlayerScore.textContent = `胜局: ${whiteP.score || 0}`;
    whiteReadyTag.textContent = whiteP.isReady ? '已准备' : '未准备';
    whiteReadyTag.className = `ready-tag ${whiteP.isReady ? 'is-ready' : 'not-ready'}`;
  } else {
    whitePlayerName.textContent = '等待加入...';
    whitePlayerScore.textContent = '胜局: 0';
    whiteReadyTag.textContent = '空缺';
    whiteReadyTag.className = 'ready-tag not-ready';
  }

  vsScoreText.textContent = `${data.scores.black} : ${data.scores.white}`;

  if (gameStatus === 'playing') {
    readyBtn.disabled = true;
    readyBtn.classList.remove('is-ready');
    readyBtn.innerHTML = '<span class="btn-main">🎮 对局中</span><span class="btn-sub">// LIVE</span>';
    undoBtn.disabled = false;
    if (drawBtn) drawBtn.disabled = false;
    surrenderBtn.disabled = false;

    if (currentTurn === 'black') {
      turnIndicatorPill.className = 'turn-pill black-turn';
      turnText.textContent = (myColor === 'black' ? '⚫ 轮到你执黑落子' : '⚫ 对方执黑落子中');
      if (ledsBlack) ledsBlack.classList.add('turn-on');
      if (ledsWhite) ledsWhite.classList.remove('turn-on');
    } else {
      turnIndicatorPill.className = 'turn-pill white-turn';
      turnText.textContent = (myColor === 'white' ? '⚪ 轮到你执白落子' : '⚪ 对方执白落子中');
      if (ledsBlack) ledsBlack.classList.remove('turn-on');
      if (ledsWhite) ledsWhite.classList.add('turn-on');
    }
  } else {
    if (ledsBlack) ledsBlack.classList.remove('turn-on');
    if (ledsWhite) ledsWhite.classList.remove('turn-on');
    readyBtn.disabled = false;
    readyBtn.classList.toggle('is-ready', isMyReady);
    readyBtn.innerHTML = isMyReady
      ? '<span class="btn-main">✓ 已准备</span><span class="btn-sub">// WAITING</span>'
      : '<span class="btn-main">⚡ 准备对局</span><span class="btn-sub">// READY</span>';
    undoBtn.disabled = true;
    if (drawBtn) drawBtn.disabled = true;
    surrenderBtn.disabled = true;
    turnIndicatorPill.className = 'turn-pill';
    turnText.textContent = '等待双方准备开局';
  }

  drawBoard();
});

socket.on('gomoku_game_start', (data) => {
  gameOverModal.style.display = 'none';
  if (drawPromptModal) drawPromptModal.style.display = 'none';
  if (undoPromptModal) undoPromptModal.style.display = 'none';
  if (spinResetTimer) clearTimeout(spinResetTimer);
  isSpinning = false;
  playVictorySound();
  showToast((data && data.msg) || '♟️ 对局开始！执黑先手，祝你好运~');
});

socket.on('gomoku_move_made', () => {
  playStoneSound();
});

socket.on('gomoku_undo_prompt', ({ requester }) => {
  undoPromptDesc.textContent = `【${requester}】手滑下错了，向你申请悔棋一步，是否同意？💕`;
  undoPromptModal.style.display = 'flex';
});

acceptUndoBtn.addEventListener('click', () => {
  socket.emit('gomoku_undo_response', { accepted: true });
  undoPromptModal.style.display = 'none';
});

rejectUndoBtn.addEventListener('click', () => {
  socket.emit('gomoku_undo_response', { accepted: false });
  undoPromptModal.style.display = 'none';
});

socket.on('gomoku_undo_success', (data) => {
  showToast(data.msg || '悔棋成功！');
  playStoneSound();
});

socket.on('gomoku_undo_rejected', (data) => {
  showToast(data.msg || '悔棋请求被拒绝啦~');
});

socket.on('gomoku_draw_prompt', ({ requester }) => {
  if (!drawPromptModal) return;
  drawPromptDesc.textContent = `【${requester}】觉得这盘棋难分胜负，向你申请握手言和，是否同意？🤝`;
  drawPromptModal.style.display = 'flex';
});

if (acceptDrawBtn) {
  acceptDrawBtn.addEventListener('click', () => {
    socket.emit('gomoku_draw_response', { accepted: true });
    drawPromptModal.style.display = 'none';
  });
}

if (rejectDrawBtn) {
  rejectDrawBtn.addEventListener('click', () => {
    socket.emit('gomoku_draw_response', { accepted: false });
    drawPromptModal.style.display = 'none';
  });
}

socket.on('gomoku_draw_rejected', (data) => {
  showToast(data.msg || '对方想继续切磋哦~');
});

// 结算与惩罚大转盘弹窗
socket.on('gomoku_game_over', (data) => {
  playVictorySound();
  if (spinResetTimer) clearTimeout(spinResetTimer);
  isSpinning = false;

  let title = '';
  let desc = '';

  if (data.winner === 'draw') {
    title = '🤝 势均力敌 · 和棋！';
    desc = data.isAgreedDraw
      ? '双方友好握手言和！也可以转一盘娱乐彩蛋助兴哦~'
      : '棋盘已满，你们俩的棋艺棋逢对手，不分伯仲！';
  } else {
    const isMeWinner = (data.winner === myColor);
    title = isMeWinner ? '🎉 恭喜你赢下本局！' : '😢 惜败！下次一定能赢回来！';
    desc = data.surrenderedBy
      ? `【${data.surrenderedBy}】潇洒认输！赢家快来转动惩罚转盘吧~`
      : `五连珠！【${data.winnerName}】达成绝杀！`;
  }

  gameOverTitle.textContent = title;
  gameOverDesc.textContent = desc;
  punishmentResultBanner.textContent = '点击转盘中央指针，抽取专属惩罚彩蛋 🎯';
  gameOverModal.style.display = 'flex';
  if (data.petRewardCoins) {
    showToast(`🦴 已为小比熊赚取 +${data.petRewardCoins} 骨头币！`);
  }
});

nextRoundBtn.addEventListener('click', () => {
  gameOverModal.style.display = 'none';
  socket.emit('gomoku_restart');
});

// 7. 惩罚大转盘绘制、旋转与独立自定义编辑弹窗
function drawWheelCanvas() {
  if (!wheelCanvas) return;
  const wctx = wheelCanvas.getContext('2d');
  const numSlices = punishments.length;
  if (numSlices === 0) return;
  const sliceAngle = (Math.PI * 2) / numSlices;

  const sliceColors = [
    '#FFE4E6', '#FFF0F3', '#FEF3C7', '#F0FDF4',
    '#E0E7FF', '#F3E8FF', '#FCE7F3', '#FFEDD5',
    '#CCFBF1', '#FEF9C3'
  ];

  const dpr = window.devicePixelRatio || 1;
  const size = 268;
  wheelCanvas.width = size * dpr;
  wheelCanvas.height = size * dpr;
  wctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 2;
  const fontSize = numSlices > 14 ? 9.5 : numSlices > 10 ? 10.5 : 11;
  const maxChars = numSlices > 12 ? 5 : 6;

  for (let i = 0; i < numSlices; i++) {
    const angle = i * sliceAngle - Math.PI / 2;
    wctx.beginPath();
    wctx.moveTo(cx, cy);
    wctx.arc(cx, cy, r, angle, angle + sliceAngle);
    let colorIdx = i % sliceColors.length;
    if (i === numSlices - 1 && numSlices > 1 && colorIdx === 0) {
      colorIdx = 1;
    }
    wctx.fillStyle = sliceColors[colorIdx];
    wctx.fill();
    wctx.strokeStyle = '#FFF';
    wctx.lineWidth = 2;
    wctx.stroke();

    wctx.save();
    wctx.translate(cx, cy);
    wctx.rotate(angle + sliceAngle / 2);
    wctx.textAlign = 'right';
    wctx.fillStyle = '#111317';
    wctx.font = `bold ${fontSize}px sans-serif`;
    const parts = punishments[i].trim().split(/\s+/);
    const labelText = parts.length > 1 ? parts.slice(1).join('') : punishments[i];
    wctx.fillText(labelText.substring(0, maxChars), r - 10, Math.round(fontSize * 0.36));
    wctx.restore();
  }
}

function setupWheel() {
  drawWheelCanvas();

  function triggerSpin() {
    if (isSpinning || punishments.length === 0) return;
    isSpinning = true;

    const targetIndex = Math.floor(Math.random() * punishments.length);
    const selectedItem = punishments[targetIndex];

    socket.emit('gomoku_spin_punishment', {
      targetIndex,
      punishment: selectedItem
    });
  }

  wheelPointer.addEventListener('click', triggerSpin);
  if (spinWheelBtn) spinWheelBtn.addEventListener('click', triggerSpin);
  setupWheelEditor();
}

function setupWheelEditor() {
  if (!wheelEditModal) return;
  let draftList = [];

  function renderDraftList() {
    wheelItemsList.innerHTML = '';
    draftList.forEach((item, idx) => {
      const numStr = String(idx + 1).padStart(2, '0');
      const row = document.createElement('div');
      row.className = 'wheel-item';
      row.innerHTML = `
        <div class="wheel-item-left">
          <span class="wheel-idx">${numStr}</span>
          <span class="wheel-item-text">${escapeHtml(item)}</span>
        </div>
        <button type="button" class="wheel-del" title="删除">×</button>
      `;
      row.querySelector('.wheel-del').addEventListener('click', () => {
        if (draftList.length <= 2) {
          showToast('转盘至少需要保留 2 项哦~');
          return;
        }
        draftList.splice(idx, 1);
        renderDraftList();
      });
      wheelItemsList.appendChild(row);
    });
  }

  function openEditor() {
    draftList = [...punishments];
    renderDraftList();
    newWheelItemInput.value = '';
    wheelEditModal.style.display = 'flex';
  }

  if (editWheelBtn) editWheelBtn.addEventListener('click', openEditor);
  if (editWheelInModalBtn) editWheelInModalBtn.addEventListener('click', openEditor);

  addWheelItemBtn.addEventListener('click', () => {
    const text = newWheelItemInput.value.trim();
    if (!text) return;
    if (draftList.length >= 20) {
      showToast('最多支持 20 项惩罚哦，可先删除多余的~');
      return;
    }
    draftList.push(text);
    newWheelItemInput.value = '';
    renderDraftList();
  });

  newWheelItemInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addWheelItemBtn.click();
    }
  });

  resetWheelDefaultBtn.addEventListener('click', () => {
    draftList = [...DEFAULT_PUNISHMENTS];
    renderDraftList();
  });

  const closeEditor = () => {
    wheelEditModal.style.display = 'none';
  };
  cancelWheelEditBtn.addEventListener('click', closeEditor);
  if (dismissWheelEditBtn) dismissWheelEditBtn.addEventListener('click', closeEditor);

  wheelEditModal.addEventListener('click', (e) => {
    if (e.target === wheelEditModal) closeEditor();
  });

  saveWheelEditBtn.addEventListener('click', () => {
    if (draftList.length < 2) {
      showToast('至少需要 2 项内容~');
      return;
    }
    socket.emit('gomoku_update_punishments', { punishments: draftList });
    closeEditor();
  });
}

socket.on('gomoku_punishments_updated', ({ punishments: nextList, operator }) => {
  if (Array.isArray(nextList) && nextList.length >= 2) {
    punishments = [...nextList];
    drawWheelCanvas();
    showToast(`✏️ ${operator || '对方'} 更新了惩罚转盘内容！`);
  }
});

socket.on('gomoku_error', ({ msg }) => {
  showToast(msg || '操作失败~');
});

socket.on('gomoku_punishment_result', ({ targetIndex, punishment, spinner }) => {
  isSpinning = true;
  if (spinResetTimer) clearTimeout(spinResetTimer);

  const numSlices = Math.max(1, punishments.length);
  const safeIndex = targetIndex % numSlices;
  const sliceDeg = 360 / numSlices;
  const desiredMod = (360 - (safeIndex * sliceDeg + sliceDeg / 2)) % 360;
  const currentMod = currentWheelAngle % 360;
  let delta = (desiredMod - currentMod + 360) % 360;
  if (delta < 45) delta += 360;

  currentWheelAngle += 360 * 5 + delta;

  wheelCanvas.style.transition = 'transform 3.8s cubic-bezier(0.15, 0.95, 0.2, 1)';
  wheelCanvas.style.transform = `rotate(${currentWheelAngle}deg)`;

  spinResetTimer = setTimeout(() => {
    isSpinning = false;
    punishmentResultBanner.innerHTML = `🎁 抽取结果：<b>${escapeHtml(punishment)}</b>`;
    showToast(`🎯 【${spinner || '对方'}】抽取了专属惩罚！`);
  }, 3900);
});

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"'`=/]/g, (s) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
    '/': '&#x2F;',
    '`': '&#x60;',
    '=': '&#x3D;'
  }[s]));
}

function showToast(msg) {
  const toast = document.createElement('div');
  toast.className = 'toast-notice';
  toast.textContent = msg;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2500);
}
