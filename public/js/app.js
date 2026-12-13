// 全局 Socket 实例
const socket = io();

// 元素引用
const homeNavBtn = document.getElementById('homeNavBtn');
const roomBtn = document.getElementById('roomBtn');
const roomNameDisplay = document.getElementById('roomNameDisplay');
const statusIndicator = document.getElementById('statusIndicator');
const statusText = document.getElementById('statusText');
const addWordBtn = document.getElementById('addWordBtn');
const openGalleryBtn = document.getElementById('openGalleryBtn');

// 玩家列表与准备栏
const playersChipsContainer = document.getElementById('playersChipsContainer');
const readyActionBtn = document.getElementById('readyActionBtn');

// 题目、横幅与暂停
const roleBadge = document.getElementById('roleBadge');
const pauseBtn = document.getElementById('pauseBtn');
const topicWord = document.getElementById('topicWord');
const timerText = document.getElementById('timerText');
const hintContainer = document.getElementById('hintContainer');

// 画板与工具
const canvasContainer = document.getElementById('canvasContainer');
const canvas = document.getElementById('paintCanvas');
const ctx = canvas.getContext('2d');
const reactionLayer = document.getElementById('reactionLayer');

const toolsBar = document.getElementById('toolsBar');
const colorDots = document.querySelectorAll('.color-dot');
const sizeDotBtns = document.querySelectorAll('.size-dot-btn');
const undoStrokeBtn = document.getElementById('undoStrokeBtn');
const eraserBtn = document.getElementById('eraserBtn');
const clearBtn = document.getElementById('clearBtn');

// 底部互动与猜词
const quickReactions = document.querySelectorAll('.reaction-btn');
const chatStream = document.getElementById('chatStream');
const guessForm = document.getElementById('guessForm');
const guessInput = document.getElementById('guessInput');
const sendBtn = document.getElementById('sendBtn');

// 弹窗引用
const nameModal = document.getElementById('nameModal');
const avatarGrid = document.getElementById('avatarGrid');
const nameInput = document.getElementById('nameInput');
const confirmNameBtn = document.getElementById('confirmNameBtn');

const wordSelectModal = document.getElementById('wordSelectModal');
const selectTimerBadge = document.getElementById('selectTimerBadge');
const candidateWordsGrid = document.getElementById('candidateWordsGrid');
const refreshWordsBtn = document.getElementById('refreshWordsBtn');
const customWordTriggerBtn = document.getElementById('customWordTriggerBtn');
const customTopicBox = document.getElementById('customTopicBox');
const customTopicInput = document.getElementById('customTopicInput');
const customHintInput = document.getElementById('customHintInput');
const cancelCustomTopicBtn = document.getElementById('cancelCustomTopicBtn');
const confirmCustomTopicBtn = document.getElementById('confirmCustomTopicBtn');

const guesserWaitingModal = document.getElementById('guesserWaitingModal');
const waitingDrawerAvatar = document.getElementById('waitingDrawerAvatar');
const waitingDrawerTitle = document.getElementById('waitingDrawerTitle');
const guesserWaitTimer = document.getElementById('guesserWaitTimer');

const wordModal = document.getElementById('wordModal');
const newWordInput = document.getElementById('newWordInput');
const closeWordModalBtn = document.getElementById('closeWordModalBtn');
const submitWordBtn = document.getElementById('submitWordBtn');

const victoryModal = document.getElementById('victoryModal');
const victoryHeaderIcon = document.getElementById('victoryHeaderIcon');
const victoryHeaderTitle = document.getElementById('victoryHeaderTitle');
const roundResultWordBanner = document.getElementById('roundResultWordBanner');
const roundResultWordText = document.getElementById('roundResultWordText');
const polaroidImage = document.getElementById('polaroidImage');
const polaroidTip = document.getElementById('polaroidTip');
const nextRoundTimer = document.getElementById('nextRoundTimer');
const startNextRoundBtn = document.getElementById('startNextRoundBtn');
const chooseDrawerBtn = document.getElementById('chooseDrawerBtn');
const chooseGuesserBtn = document.getElementById('chooseGuesserBtn');
const myChoiceStatus = document.getElementById('myChoiceStatus');
const closeVictoryBtn = document.getElementById('closeVictoryBtn');

const galleryModal = document.getElementById('galleryModal');
const galleryGrid = document.getElementById('galleryGrid');
const closeGalleryBtn = document.getElementById('closeGalleryBtn');
const clearGalleryBtn = document.getElementById('clearGalleryBtn');

const imagePreviewModal = document.getElementById('imagePreviewModal');
const previewModalImage = document.getElementById('previewModalImage');
const previewTitle = document.getElementById('previewTitle');
const closePreviewBtn = document.getElementById('closePreviewBtn');
const deleteGalleryPhotoBtn = document.getElementById('deleteGalleryPhotoBtn');

// 状态变量
let isDrawer = false;
let isPaused = false;
let isDrawing = false;
let currentColor = '#111317';
let currentSize = 3;
let isEraser = false;

let roomName = 'sweet520';
let playerName = '';
let selectedAvatar = '🦌';
let isMyReady = false;
let isGameActive = false;

let currentWord = '';
let currentWordLength = 0;
let currentHint1 = '';
let currentHint2 = '';
let countdownInterval = null;
let drawHistory = [];

// 1. 初始化头像与昵称
function initPlayerAndRoom() {
  const urlParams = new URLSearchParams(window.location.search);
  roomName = urlParams.get('room') || 'sweet520';
  roomNameDisplay.innerText = `房间: ${roomName}`;

  const savedName = localStorage.getItem('couple_player_name');
  const savedAvatar = localStorage.getItem('couple_player_avatar') || '🦌';
  const queryName = urlParams.get('name');
  const queryAvatar = urlParams.get('avatar');

  selectedAvatar = queryAvatar || savedAvatar;
  setupAvatarGridUI();

  if (queryName) {
    playerName = queryName.trim();
    localStorage.setItem('couple_player_name', playerName);
    localStorage.setItem('couple_player_avatar', selectedAvatar);
    nameModal.style.display = 'none';
    joinGame();
  } else if (savedName) {
    playerName = savedName;
    nameModal.style.display = 'none';
    joinGame();
  } else {
    nameModal.style.display = 'flex';
  }
}

// 自动重连高容错与断线提示
socket.on('connect', () => {
  console.log('Socket 已连接:', socket.id);
  if (playerName) {
    joinGame();
  }
});

socket.on('disconnect', () => {
  if (statusIndicator) statusIndicator.classList.remove('connected');
  if (statusText) statusText.innerText = 'SYNC: RECONNECTING...';
  showToast('⚠️ 网络波动，正在自动重连...');
});

socket.on('connect_error', () => {
  if (statusIndicator) statusIndicator.classList.remove('connected');
  if (statusText) statusText.innerText = 'SYNC: RECONNECTING...';
});

function closeRoundModals() {
  if (wordSelectModal) wordSelectModal.style.display = 'none';
  if (guesserWaitingModal) guesserWaitingModal.style.display = 'none';
  if (victoryModal) victoryModal.style.display = 'none';
  if (customTopicBox) customTopicBox.style.display = 'none';
  if (countdownInterval) {
    clearInterval(countdownInterval);
    countdownInterval = null;
  }
}

function setupAvatarGridUI() {
  const avatarButtons = avatarGrid.querySelectorAll('.avatar-btn');
  avatarButtons.forEach(btn => {
    if (btn.getAttribute('data-avatar') === selectedAvatar) {
      btn.classList.add('active');
    } else {
      btn.classList.remove('active');
    }

    btn.addEventListener('click', () => {
      avatarButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      selectedAvatar = btn.getAttribute('data-avatar');
    });
  });
}

confirmNameBtn.addEventListener('click', () => {
  const inputVal = nameInput.value.trim();
  if (!inputVal) {
    alert('请输入你的专属昵称哦~');
    return;
  }
  playerName = inputVal;
  localStorage.setItem('couple_player_name', playerName);
  localStorage.setItem('couple_player_avatar', selectedAvatar);
  nameModal.style.display = 'none';
  joinGame();
});

function joinGame() {
  socket.emit('join_room', { room: roomName, name: playerName, avatar: selectedAvatar });
}

if (homeNavBtn) {
  homeNavBtn.addEventListener('click', (e) => {
    if (isGameActive && !confirm('正在游戏中，确定要返回情侣小世界大厅吗？')) {
      e.preventDefault();
      return;
    }
    // 正常导航到首页大厅 /
  });
}

roomBtn.addEventListener('click', () => {
  const shareUrl = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(roomName)}`;
  navigator.clipboard.writeText(shareUrl).then(() => {
    showToast('🔗 专属游戏链接已复制！快发给宝贝吧~');
  }).catch(() => {
    prompt('复制此链接发给对方：', shareUrl);
  });
});

// 2. 准备 / 取消准备交互
readyActionBtn.addEventListener('click', () => {
  socket.emit('toggle_ready');
});

// 3. 暂停 / 恢复游戏功能（双人自由涂鸦）
pauseBtn.addEventListener('click', () => {
  socket.emit('toggle_pause');
});

socket.on('pause_status_changed', (data) => {
  isPaused = data.isPaused;
  if (isPaused) {
    pauseBtn.innerHTML = '▶️ 继续';
    pauseBtn.classList.add('paused');
    // 解锁双方画笔工具栏
    toolsBar.classList.remove('disabled');
    topicWord.innerText = '⏸️ 游戏已暂停：双人自由涂鸦开启 💕';
    showToast(`⏸️ ${data.operator} 暂停了游戏，开启双人涂鸦！`);
  } else {
    pauseBtn.innerHTML = '⏸️ 暂停';
    pauseBtn.classList.remove('paused');
    if (isDrawer) {
      topicWord.innerText = `请画: 【 ${currentWord} 】`;
      toolsBar.classList.remove('disabled');
    } else {
      const len = currentWordLength || currentWord.length || 2;
      const blanks = Array(len).fill(' _ ').join('');
      topicWord.innerText = `题目(${len}字): ${blanks}`;
      toolsBar.classList.add('disabled');
    }
    showToast(`▶️ ${data.operator} 恢复了游戏！`);
  }
});

// 4. 画手自主选词 (1000 词库海量随机 4选1 + 换一批 + 自己定词)
function renderCandidateWords(candidates) {
  candidateWordsGrid.innerHTML = '';
  candidates.forEach(c => {
    const card = document.createElement('div');
    card.className = 'candidate-card';
    card.innerHTML = `
      <span class="card-word">${escapeHtml(c.word)}</span>
      <span class="card-hint-preview">① ${escapeHtml(c.hint1 || '常见事物')}<br>② ${escapeHtml(c.hint2 || '仔细想想')}</span>
    `;
    card.addEventListener('click', () => {
      socket.emit('choose_word', { word: c.word, hint1: c.hint1, hint2: c.hint2 });
      wordSelectModal.style.display = 'none';
    });
    candidateWordsGrid.appendChild(card);
  });
}

refreshWordsBtn.addEventListener('click', () => {
  socket.emit('refresh_candidates');
});

// 自定义题目交互（展开时暂停选词倒计时，避免打字超时）
if (customWordTriggerBtn) {
  customWordTriggerBtn.addEventListener('click', () => {
    customTopicBox.style.display = 'flex';
    socket.emit('pause_word_pick');
    setTimeout(() => customTopicInput.focus(), 100);
  });
}

if (cancelCustomTopicBtn) {
  cancelCustomTopicBtn.addEventListener('click', () => {
    customTopicBox.style.display = 'none';
    socket.emit('resume_word_pick');
  });
}

if (confirmCustomTopicBtn) {
  confirmCustomTopicBtn.addEventListener('click', () => {
    const customWord = customTopicInput.value.trim();
    if (!customWord) {
      alert('请输入你想画的自定义题目哦~');
      return;
    }
    if (customWord.length > 20) {
      alert('题目不能超过20个字哦~');
      return;
    }
    const customHint = customHintInput.value.trim() || '专属甜蜜回忆';
    socket.emit('choose_word', {
      word: customWord,
      hint1: customHint,
      hint2: '心有灵犀一点通'
    });
    wordSelectModal.style.display = 'none';
    customTopicBox.style.display = 'none';
  });

  customTopicInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') confirmCustomTopicBtn.click();
  });
}

// 5. 画板高分屏适配与归一化绘图同步（支持三端任意缩放无变形）
let resizeRafId = null;

function setupCanvas() {
  if (!canvasContainer || !canvas) return;
  const rect = canvasContainer.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const targetW = Math.round(rect.width * dpr);
  const targetH = Math.round(rect.height * dpr);

  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  redrawHistory();
}

function scheduleCanvasSetup() {
  if (resizeRafId) cancelAnimationFrame(resizeRafId);
  resizeRafId = requestAnimationFrame(() => {
    resizeRafId = null;
    setupCanvas();
  });
}

if (typeof ResizeObserver !== 'undefined' && canvasContainer) {
  const canvasResizeObserver = new ResizeObserver(() => scheduleCanvasSetup());
  canvasResizeObserver.observe(canvasContainer);
}
window.addEventListener('resize', scheduleCanvasSetup);
window.addEventListener('orientationchange', () => setTimeout(scheduleCanvasSetup, 200));

function redrawHistory() {
  const rect = canvasContainer.getBoundingClientRect();
  ctx.clearRect(0, 0, rect.width, rect.height);
  drawHistory.forEach(action => executeDrawAction(action, false));
}

function executeDrawAction(action, saveToHistory = true) {
  if (saveToHistory) {
    if (action.type === 'clear') {
      drawHistory = [];
    } else {
      drawHistory.push(action);
    }
  }

  const rect = canvasContainer.getBoundingClientRect();
  const actualX = action.x * rect.width;
  const actualY = action.y * rect.height;

  if (action.type === 'start') {
    ctx.beginPath();
    ctx.strokeStyle = action.color;
    const widthUnit = Math.max(1, rect.width);
    ctx.lineWidth = action.relativeSize
      ? Math.max(1.5, action.relativeSize * widthUnit)
      : action.size;
    ctx.moveTo(actualX, actualY);
  } else if (action.type === 'move') {
    ctx.lineTo(actualX, actualY);
    ctx.stroke();
  } else if (action.type === 'end') {
    ctx.closePath();
  } else if (action.type === 'clear') {
    ctx.clearRect(0, 0, rect.width, rect.height);
  }
}

function getRelativeCoord(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
    y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))
  };
}

// 触摸/鼠标/手写笔绘制：如果当前是画手，或者正处于暂停双人涂鸦模式，均可绘制！
canvas.addEventListener('pointerdown', (e) => {
  if (!isDrawer && !isPaused) return;
  e.preventDefault();
  isDrawing = true;

  try {
    canvas.setPointerCapture(e.pointerId);
  } catch (err) {}

  const coord = getRelativeCoord(e);
  if (isNaN(coord.x) || isNaN(coord.y)) return;

  const rect = canvas.getBoundingClientRect();
  const strokeColor = isEraser ? '#FFFFFF' : currentColor;
  const strokeSize = isEraser ? Math.max(16, currentSize * 2.5) : currentSize;
  const relativeSize = strokeSize / Math.max(1, rect.width);

  const action = {
    type: 'start',
    x: coord.x,
    y: coord.y,
    color: strokeColor,
    size: strokeSize,
    relativeSize
  };

  executeDrawAction(action);
  socket.emit('draw_action', action);
});

canvas.addEventListener('pointermove', (e) => {
  if ((!isDrawer && !isPaused) || !isDrawing) return;
  e.preventDefault();

  const coord = getRelativeCoord(e);
  if (isNaN(coord.x) || isNaN(coord.y)) return;

  const rect = canvas.getBoundingClientRect();
  const strokeColor = isEraser ? '#FFFFFF' : currentColor;
  const strokeSize = isEraser ? Math.max(16, currentSize * 2.5) : currentSize;
  const relativeSize = strokeSize / Math.max(1, rect.width);

  const action = {
    type: 'move',
    x: coord.x,
    y: coord.y,
    color: strokeColor,
    size: strokeSize,
    relativeSize
  };

  executeDrawAction(action);
  socket.emit('draw_action', action);
});

function stopDrawing(e) {
  if (!isDrawing) return;
  isDrawing = false;
  try {
    if (e && e.pointerId) canvas.releasePointerCapture(e.pointerId);
  } catch (err) {}

  const action = { type: 'end' };
  executeDrawAction(action);
  socket.emit('draw_action', action);
}

canvas.addEventListener('pointerup', stopDrawing);
canvas.addEventListener('pointercancel', stopDrawing);

// 工具栏切换
colorDots.forEach(dot => {
  dot.addEventListener('click', () => {
    colorDots.forEach(d => d.classList.remove('active'));
    dot.classList.add('active');
    currentColor = dot.getAttribute('data-color');
    isEraser = false;
    eraserBtn.classList.remove('active');
  });
});

// 画笔粗细切换
sizeDotBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    sizeDotBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentSize = parseInt(btn.getAttribute('data-size'), 10) || 3;
    if (isEraser) {
      isEraser = false;
      eraserBtn.classList.remove('active');
      colorDots.forEach(d => {
        if (d.getAttribute('data-color') === currentColor) d.classList.add('active');
      });
    }
  });
});

eraserBtn.addEventListener('click', () => {
  isEraser = !isEraser;
  if (isEraser) {
    eraserBtn.classList.add('active');
    colorDots.forEach(d => d.classList.remove('active'));
  } else {
    eraserBtn.classList.remove('active');
    colorDots[0].classList.add('active');
    currentColor = colorDots[0].getAttribute('data-color');
  }
});

if (undoStrokeBtn) {
  undoStrokeBtn.addEventListener('click', () => {
    if (!isDrawer && !isPaused) return;
    socket.emit('undo_stroke');
  });
}

clearBtn.addEventListener('click', () => {
  if (!isDrawer && !isPaused) return;
  if (confirm('确认清空当前画布吗？')) {
    const action = { type: 'clear' };
    executeDrawAction(action);
    socket.emit('draw_action', action);
  }
});

// 6. 下一局角色意向选择
chooseDrawerBtn.addEventListener('click', () => {
  chooseDrawerBtn.classList.add('active');
  chooseGuesserBtn.classList.remove('active');
  myChoiceStatus.innerText = '已选择：🎨 想画画（等待下局开始...）';
  socket.emit('set_role_preference', { role: 'drawer' });
});

chooseGuesserBtn.addEventListener('click', () => {
  chooseGuesserBtn.classList.add('active');
  chooseDrawerBtn.classList.remove('active');
  myChoiceStatus.innerText = '已选择：🤔 想猜题（等待下局开始...）';
  socket.emit('set_role_preference', { role: 'guesser' });
});

function resetRoleChoiceUI() {
  chooseDrawerBtn.classList.remove('active');
  chooseGuesserBtn.classList.remove('active');
  myChoiceStatus.innerText = '（双方未选或冲突时自动轮流互换）';
  if (startNextRoundBtn) {
    startNextRoundBtn.disabled = false;
    startNextRoundBtn.textContent = '▶️ 开始下一局 // NEXT ROUND →';
  }
}

if (startNextRoundBtn) {
  startNextRoundBtn.addEventListener('click', () => {
    startNextRoundBtn.disabled = true;
    startNextRoundBtn.textContent = '⏳ 正在开启下一局...';
    socket.emit('start_next_round');
  });
}

closeVictoryBtn.addEventListener('click', () => {
  victoryModal.style.display = 'none';
  if (countdownInterval) clearInterval(countdownInterval);
});

// 7. 猜词与消息互动
guessForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = guessInput.value.trim();
  if (!text) return;

  socket.emit('send_guess', { text });
  guessInput.value = '';
});

// 快捷调侃表情气泡
quickReactions.forEach(btn => {
  btn.addEventListener('click', () => {
    const emoji = btn.getAttribute('data-emoji');
    const text = btn.getAttribute('data-text');
    socket.emit('send_reaction', { emoji, text });
  });
});

function triggerReactionBubble(sender, avatar, emoji, text) {
  const bubble = document.createElement('div');
  bubble.className = 'reaction-bubble';
  bubble.innerHTML = `<span>${escapeHtml(avatar || '🐱')} ${escapeHtml(emoji)}</span> <span>${escapeHtml(sender)}: ${escapeHtml(text)}</span>`;

  const randomOffset = 35 + Math.random() * 30;
  bubble.style.left = `${randomOffset}%`;

  reactionLayer.appendChild(bubble);
  setTimeout(() => bubble.remove(), 3000);
}

// 投喂新词
addWordBtn.addEventListener('click', () => {
  wordModal.style.display = 'flex';
  newWordInput.value = '';
  newWordInput.focus();
});

closeWordModalBtn.addEventListener('click', () => {
  wordModal.style.display = 'none';
});
wordModal.addEventListener('click', (e) => {
  if (e.target === wordModal) wordModal.style.display = 'none';
});

submitWordBtn.addEventListener('click', () => {
  const word = newWordInput.value.trim();
  if (!word) {
    alert('请输入词汇内容哦~');
    return;
  }
  socket.emit('add_custom_word', { word });
  wordModal.style.display = 'none';
});

// 8. 云端共享画册与大图预览（带返回画册 & 删除单张功能）
let activePreviewGalleryItem = null;

function saveCardToGallery(cardDataUrl, word, dateStr, drawer, guesser) {
  // 本地兜底保留
  try {
    let gallery = JSON.parse(localStorage.getItem('couple_draw_gallery') || '[]');
    gallery.unshift({
      img: cardDataUrl,
      word: word,
      date: dateStr
    });
    if (gallery.length > 30) gallery = gallery.slice(0, 30);
    localStorage.setItem('couple_draw_gallery', JSON.stringify(gallery));
  } catch (e) {
    console.warn('本地相册存储失败:', e);
  }

  // 为防止双人重复上传同一幅画，仅由当前画手端负责同步到云端共享画册
  if (isDrawer) {
    fetch('/api/gallery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        room: roomName,
        img: cardDataUrl,
        word,
        date: dateStr,
        drawer,
        guesser
      })
    }).catch((err) => {
      console.warn('云端画册同步失败:', err);
    });
  }
}

openGalleryBtn.addEventListener('click', renderGallery);
closeGalleryBtn.addEventListener('click', () => galleryModal.style.display = 'none');
galleryModal.addEventListener('click', (e) => {
  if (e.target === galleryModal) galleryModal.style.display = 'none';
});

async function renderGallery() {
  galleryGrid.innerHTML = '<div class="gallery-empty">正在读取共享画册...</div>';
  galleryModal.style.display = 'flex';

  let cloudItems = [];
  try {
    const resp = await fetch(`/api/gallery?room=${encodeURIComponent(roomName)}`);
    const data = await resp.json();
    if (data && data.ok && Array.isArray(data.items)) {
      cloudItems = data.items.map(it => ({ ...it, source: 'cloud' }));
    }
  } catch (e) {}

  let localItems = [];
  try {
    const rawLocal = JSON.parse(localStorage.getItem('couple_draw_gallery') || '[]');
    localItems = rawLocal.map((it, idx) => ({ ...it, source: 'local', localIndex: idx }));
  } catch (e) {}

  const seen = new Set(cloudItems.map(it => `${it.word}::${(it.img || '').slice(0, 80)}`));
  const merged = [...cloudItems];
  for (const loc of localItems) {
    const k = `${loc.word}::${(loc.img || '').slice(0, 80)}`;
    if (loc.img && !seen.has(k)) {
      seen.add(k);
      merged.push(loc);
    }
  }

  galleryGrid.innerHTML = '';
  if (merged.length === 0) {
    galleryGrid.innerHTML = `<div class="gallery-empty">还没有画作记录哦，快和宝贝猜对一局来解锁第一幅画吧！💕</div>`;
    clearGalleryBtn.style.display = 'none';
  } else {
    clearGalleryBtn.style.display = localItems.length > 0 ? 'block' : 'none';
    merged.forEach((item) => {
      const cardEl = document.createElement('div');
      cardEl.className = 'gallery-item';
      cardEl.innerHTML = `
        <img src="${item.img}" alt="${escapeHtml(item.word)}">
        <span class="gallery-item-title">“${escapeHtml(item.word)}”</span>
        <span class="gallery-item-date">${escapeHtml(item.date || '')}</span>
      `;
      cardEl.addEventListener('click', () => {
        activePreviewGalleryItem = item;
        previewModalImage.src = item.img;
        previewTitle.innerText = `“${item.word}”`;
        imagePreviewModal.style.display = 'flex';
      });
      galleryGrid.appendChild(cardEl);
    });
  }
}

closePreviewBtn.addEventListener('click', () => {
  imagePreviewModal.style.display = 'none';
});
imagePreviewModal.addEventListener('click', (e) => {
  if (e.target === imagePreviewModal) imagePreviewModal.style.display = 'none';
});

if (deleteGalleryPhotoBtn) {
  deleteGalleryPhotoBtn.addEventListener('click', async () => {
    if (!activePreviewGalleryItem) return;
    if (!confirm('确认从画册中删除这幅画作吗？')) return;

    if (activePreviewGalleryItem.source === 'cloud' && activePreviewGalleryItem.id) {
      try {
        await fetch(`/api/gallery/${encodeURIComponent(activePreviewGalleryItem.id)}?room=${encodeURIComponent(roomName)}`, {
          method: 'DELETE'
        });
      } catch (e) {}
    } else if (typeof activePreviewGalleryItem.localIndex === 'number') {
      try {
        const localList = JSON.parse(localStorage.getItem('couple_draw_gallery') || '[]');
        localList.splice(activePreviewGalleryItem.localIndex, 1);
        localStorage.setItem('couple_draw_gallery', JSON.stringify(localList));
      } catch (e) {}
    }

    imagePreviewModal.style.display = 'none';
    showToast('🗑️ 已删除该幅画作');
    renderGallery();
  });
}

clearGalleryBtn.addEventListener('click', () => {
  if (confirm('确认清空本机旧缓存画册记录吗？（云端共享画册不受影响）')) {
    localStorage.removeItem('couple_draw_gallery');
    renderGallery();
  }
});

// 9. 生成本局结算科幻工业风档案卡（同时支持猜中胜利与超时未猜中，绝不复用上一局旧图）
function renderRoundResultCard({
  isWin,
  word,
  hint1,
  hint2,
  drawer,
  drawerAvatar,
  guesser,
  guesserAvatar,
  seconds,
  autoNextSeconds = 10,
  skipSaveGallery = false
}) {
  const card = document.createElement('canvas');
  card.width = 640;
  card.height = 840;
  const c = card.getContext('2d');

  // 1. 浅银拉丝科技底板 + 细密工程网格
  const bgGrad = c.createLinearGradient(0, 0, 0, card.height);
  bgGrad.addColorStop(0, '#F8FAFC');
  bgGrad.addColorStop(1, '#E6EDF6');
  c.fillStyle = bgGrad;
  c.fillRect(0, 0, card.width, card.height);

  c.strokeStyle = 'rgba(17, 24, 39, 0.055)';
  c.lineWidth = 1;
  for (let gx = 24; gx < card.width; gx += 24) {
    c.beginPath();
    c.moveTo(gx, 0);
    c.lineTo(gx, card.height);
    c.stroke();
  }
  for (let gy = 24; gy < card.height; gy += 24) {
    c.beginPath();
    c.moveTo(0, gy);
    c.lineTo(card.width, gy);
    c.stroke();
  }

  // 2. 顶部 6px 镭射流光饰条 + 精密外框
  const holoGrad = c.createLinearGradient(0, 0, card.width, 0);
  holoGrad.addColorStop(0, '#00E5FF');
  holoGrad.addColorStop(0.25, '#6366F1');
  holoGrad.addColorStop(0.5, '#EC4899');
  holoGrad.addColorStop(0.75, '#FFD60A');
  holoGrad.addColorStop(1, '#20DF9E');
  c.fillStyle = holoGrad;
  c.fillRect(0, 0, card.width, 7);

  c.strokeStyle = 'rgba(17, 19, 23, 0.22)';
  c.lineWidth = 3;
  c.strokeRect(2, 2, card.width - 4, card.height - 4);

  // 3. 顶部工业参数条
  const margin = 36;
  c.fillStyle = '#475569';
  c.font = 'bold 14px "SF Mono", Menlo, Consolas, monospace';
  c.fillText('TE-ARCHIVE // DRAW_UNIT.01', margin, 36);

  c.fillStyle = isWin ? '#10B981' : '#FF5E00';
  c.font = 'bold 14px "SF Mono", Menlo, Consolas, monospace';
  const statusTag = isWin ? '● MATCHED // SYNC OK' : '● TIMEOUT // REVEALED';
  const tagWidth = c.measureText(statusTag).width;
  c.fillText(statusTag, card.width - margin - tagWidth, 36);

  // 4. 中央纯白高清画布取景窗
  const photoTop = 52;
  const photoSize = 568;
  c.fillStyle = '#FFFFFF';
  c.fillRect(margin, photoTop, photoSize, photoSize);
  c.strokeStyle = 'rgba(17, 19, 23, 0.24)';
  c.lineWidth = 2;
  c.strokeRect(margin, photoTop, photoSize, photoSize);

  // 按画板真实宽高比等比居中绘制本局实时画作，防止异形屏保存变形
  if (canvas.width > 0 && canvas.height > 0) {
    const scale = Math.min(photoSize / canvas.width, photoSize / canvas.height);
    const drawW = canvas.width * scale;
    const drawH = canvas.height * scale;
    const drawX = margin + (photoSize - drawW) / 2;
    const drawY = photoTop + (photoSize - drawH) / 2;
    c.drawImage(canvas, drawX, drawY, drawW, drawH);
  }

  // 5. 底部科技铭牌信息区
  const infoTop = photoTop + photoSize;
  c.fillStyle = '#111317';
  c.font = '900 36px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  c.fillText(`“${word || ''}”`, margin, infoTop + 52);

  c.fillStyle = isWin ? '#1565FF' : '#EA580C';
  c.font = 'bold 18px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  const hintSummary = hint1 ? `💡 线索：${hint1}${hint2 ? ' · ' + hint2 : ''}` : (isWin ? '💡 默契信号同步完成' : '⏰ 差一点点就猜到啦');
  c.fillText(hintSummary, margin, infoTop + 90);

  c.fillStyle = '#334155';
  c.font = 'bold 20px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  const subInfo = isWin
    ? `🎨 画手: ${drawerAvatar || '🎨'} ${drawer || '画手'}  |  💡 猜中: ${guesserAvatar || '💡'} ${guesser || '猜题人'}`
    : `🎨 画手: ${drawerAvatar || '🎨'} ${drawer || '画手'}  |  ⏰ 本局时间到未猜中`;
  c.fillText(subInfo, margin, infoTop + 130);

  const now = new Date();
  const dateStr = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`;
  c.font = 'bold 16px "SF Mono", Menlo, Consolas, monospace';
  c.fillStyle = '#64748B';
  c.fillText(
    isWin ? `TIME: ${seconds || 1}s // ${dateStr}` : `REVEAL // ${dateStr}`,
    margin,
    infoTop + 168
  );

  // 6. 科幻机能印章
  c.save();
  c.translate(card.width - margin - 166, card.height - 76);
  c.rotate(-0.05);
  c.fillStyle = isWin ? 'rgba(21, 101, 255, 0.08)' : 'rgba(255, 94, 0, 0.09)';
  c.fillRect(0, 0, 166, 42);
  c.strokeStyle = isWin ? '#1565FF' : '#FF5E00';
  c.lineWidth = 2.5;
  c.strokeRect(0, 0, 166, 42);
  c.fillStyle = isWin ? '#1565FF' : '#D94800';
  c.font = '900 16px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  c.fillText(isWin ? '★ 默契猜画印章' : '⏱ 答案揭晓留念', 20, 27);
  c.restore();

  // 7. 四角金属微螺丝点
  const screws = [
    [16, 20],
    [card.width - 16, 20],
    [16, card.height - 16],
    [card.width - 16, card.height - 16]
  ];
  screws.forEach(([sx, sy]) => {
    c.beginPath();
    c.arc(sx, sy, 4.5, 0, Math.PI * 2);
    c.fillStyle = '#94A3B8';
    c.fill();
    c.strokeStyle = '#334155';
    c.lineWidth = 1.2;
    c.stroke();
  });

  const dataUrl = card.toDataURL('image/jpeg', 0.85);
  polaroidImage.src = dataUrl;

  const victoryCodeChip = document.getElementById('victoryCodeChip');
  if (victoryCodeChip) {
    victoryCodeChip.innerText = isWin ? '[ TE-SETTLEMENT // MATCHED ]' : '[ TE-SETTLEMENT // TIMEOUT ]';
  }
  if (victoryHeaderIcon) victoryHeaderIcon.innerText = isWin ? '✨' : '⏰';
  if (victoryHeaderTitle) victoryHeaderTitle.innerText = isWin ? '心有灵犀！猜中啦！' : '时间到！遗憾未猜中~';
  if (roundResultWordText) roundResultWordText.innerText = `【${word || '--'}】`;
  if (roundResultWordBanner) roundResultWordBanner.classList.toggle('is-timeout', !isWin);
  if (polaroidTip) {
    polaroidTip.innerText = isWin
      ? '📱 手机端长按上方档案卡即可保存到相册'
      : '🎨 本局画作与答案已揭晓，选好下局角色即可点按钮开下一局~';
  }

  if (isWin && !skipSaveGallery) {
    saveCardToGallery(dataUrl, word, dateStr, drawer, guesser);
  }

  resetRoleChoiceUI();
  victoryModal.style.display = 'flex';

  let remaining = Math.max(3, Number(autoNextSeconds) || 10);
  nextRoundTimer.innerHTML = `下一局将在 <span>${remaining}</span>s 后自动开始（也可立即点击上方按钮）`;
  if (countdownInterval) clearInterval(countdownInterval);
  countdownInterval = setInterval(() => {
    remaining--;
    if (remaining > 0) {
      nextRoundTimer.innerHTML = `下一局将在 <span>${remaining}</span>s 后自动开始（也可立即点击上方按钮）`;
    } else {
      clearInterval(countdownInterval);
      countdownInterval = null;
      nextRoundTimer.innerHTML = `正在开启下一局...（如未跳转请点击上方按钮）`;
    }
  }, 1000);
}

// 10. Socket 监听服务

socket.on('room_info', ({ players, playerCount, state, gameStarted }) => {
  isGameActive = !!gameStarted;

  playersChipsContainer.innerHTML = '';
  players.forEach(p => {
    const chip = document.createElement('div');
    chip.className = 'player-chip';
    chip.innerHTML = `
      <span class="chip-avatar">${p.avatar}</span>
      <span class="chip-name" title="${escapeHtml(p.name)}">${escapeHtml(p.name)}</span>
      ${state !== 'lobby' ? `<span class="chip-role ${p.isDrawer ? 'drawer' : ''}">${p.isDrawer ? '🎨画手' : '🤔猜题'}</span>` : ''}
      ${!isGameActive ? `<span class="chip-ready ${p.isReady ? '' : 'unready'}">${p.isReady ? '✅已准备' : '⏳未准备'}</span>` : '<span class="chip-ready">🎮对战中</span>'}
      <span class="chip-score">🏆${p.score}</span>
    `;
    playersChipsContainer.appendChild(chip);

    if (p.name === playerName) {
      isMyReady = p.isReady;
    }
  });

  if (isGameActive) {
    readyActionBtn.style.display = 'none';
  } else {
    readyActionBtn.style.display = 'inline-flex';
    if (isMyReady) {
      readyActionBtn.innerHTML = '<span class="led-live"></span><span>✅ 取消准备</span>';
      readyActionBtn.classList.add('is-ready');
    } else {
      readyActionBtn.innerHTML = '<span class="led-live"></span><span>我准备好了 // READY</span>';
      readyActionBtn.classList.remove('is-ready');
    }
  }

  if (playerCount < 2) {
    closeRoundModals();
    isPaused = false;
    if (statusIndicator) statusIndicator.classList.remove('connected');
    if (statusText) statusText.innerText = 'SYNC: WAITING (等待连线)';
    roleBadge.innerText = '等待中';
    roleBadge.style.background = '#ff5e00';
    topicWord.innerText = '等待对方点击专属链接进房';
    timerText.innerText = '--';
    pauseBtn.style.display = 'none';
    hintContainer.style.display = 'none';
    readyActionBtn.disabled = true;
  } else {
    if (statusIndicator) statusIndicator.classList.add('connected');
    if (statusText) statusText.innerText = 'SYNC: ONLINE (双人已连线)';
    readyActionBtn.disabled = false;

    if (state === 'lobby' && !isGameActive) {
      closeRoundModals();
      isPaused = false;
      topicWord.innerText = '点击右侧【我准备好了】即可开启全自动轮换！';
    }
  }
});

socket.on('partner_disconnected_temp', ({ name, graceSeconds }) => {
  showToast(`⚠️ ${name || '对方'} 网络波动，等待 ${graceSeconds || 20}s 自动重连...`);
});

socket.on('partner_reconnected', ({ name }) => {
  showToast(`💕 ${name || '对方'} 已重新连线回来啦！`);
});

socket.on('room_reset_lobby', ({ reason }) => {
  closeRoundModals();
  isPaused = false;
  pauseBtn.style.display = 'none';
  if (reason) showToast(reason);
});

socket.on('rejoin_round', (data) => {
  closeRoundModals();

  isDrawer = !!data.isDrawer;
  isPaused = !!data.isPaused;
  currentWordLength = data.isDrawer ? (data.word || '').length : (data.wordLength || 0);
  currentHint1 = data.hint1 || '';
  currentHint2 = data.hint2 || '';

  pauseBtn.style.display = 'inline-flex';
  if (isPaused) {
    pauseBtn.innerHTML = '▶️ 继续';
    pauseBtn.classList.add('paused');
  } else {
    pauseBtn.innerHTML = '⏸️ 暂停';
    pauseBtn.classList.remove('paused');
  }

  timerText.innerText = data.remainingSeconds != null ? data.remainingSeconds : '--';
  hintContainer.style.display = 'flex';

  if (isDrawer) {
    roleBadge.innerText = '我是画手';
    roleBadge.style.background = '#ff5e00';
    currentWord = data.word || '';
    topicWord.innerText = isPaused ? '⏸️ 游戏已暂停：双人自由涂鸦开启 💕' : `请画: 【 ${currentWord} 】`;
    toolsBar.classList.remove('disabled');
    guessInput.disabled = true;
    guessInput.placeholder = '你正在作画，等待对方猜词...';
    sendBtn.disabled = true;

    hintContainer.innerHTML = `
      <span class="hint-badge level-1">线索①：${escapeHtml(data.hint1 || '进行中')}</span>
      <span class="hint-badge level-2">线索②：${escapeHtml(data.hint2 || '进行中')}</span>
    `;
  } else {
    roleBadge.innerText = '我是猜题人';
    roleBadge.style.background = '#1565ff';
    const blanks = Array(currentWordLength).fill(' _ ').join('');
    topicWord.innerText = isPaused ? '⏸️ 游戏已暂停：双人自由涂鸦开启 💕' : `题目(${currentWordLength}字): ${blanks}`;
    toolsBar.classList.toggle('disabled', !isPaused);
    guessInput.disabled = false;
    guessInput.placeholder = '输入你猜的词汇，回车发送...';
    sendBtn.disabled = false;

    if (data.hint2Revealed && data.hint2) {
      hintContainer.innerHTML = `
        <span class="hint-badge level-1">💡 提示①：${escapeHtml(data.hint1 || '')}</span>
        <span class="hint-badge level-2">💡 提示②：${escapeHtml(data.hint2)}</span>
      `;
    } else if (data.hint1Revealed && data.hint1) {
      hintContainer.innerHTML = `
        <span class="hint-badge level-1">💡 提示①：${escapeHtml(data.hint1)}</span>
        <span class="hint-next-tip">(30s后解锁线索②)</span>
      `;
    } else {
      hintContainer.innerHTML = `<span class="hint-placeholder" id="hintPlaceholder">💡 进阶提示：开局30秒后解锁线索①...</span>`;
    }
  }

  showToast('🔄 已自动恢复当前画局！');
});

socket.on('pick_word_turn', ({ candidates, duration }) => {
  closeRoundModals();
  wordSelectModal.style.display = 'flex';
  if (customTopicBox) customTopicBox.style.display = 'none';
  if (customTopicInput) customTopicInput.value = '';
  if (customHintInput) customHintInput.value = '';
  pauseBtn.style.display = 'none';
  selectTimerBadge.innerText = `⏱️ ${duration}s`;
  renderCandidateWords(candidates);
});

socket.on('guesser_waiting_pick', ({ drawerName, drawerAvatar, duration }) => {
  closeRoundModals();
  guesserWaitingModal.style.display = 'flex';
  pauseBtn.style.display = 'none';
  waitingDrawerAvatar.innerText = drawerAvatar || '🎨';
  waitingDrawerTitle.innerText = `画手 ${drawerName} 正在挑选题目...`;
  guesserWaitTimer.innerText = `⏱️ ${duration}s`;
});

socket.on('word_pick_tick', ({ seconds }) => {
  selectTimerBadge.innerText = `⏱️ ${seconds}s`;
  guesserWaitTimer.innerText = `⏱️ ${seconds}s`;
});

socket.on('word_pick_paused', ({ paused, seconds }) => {
  if (paused) {
    selectTimerBadge.innerText = '⏸️ 自己出题中';
    guesserWaitTimer.innerText = '✍️ 对方正在自己出题...';
  } else {
    selectTimerBadge.innerText = `⏱️ ${seconds}s`;
    guesserWaitTimer.innerText = `⏱️ ${seconds}s`;
  }
});

socket.on('round_start', (data) => {
  wordSelectModal.style.display = 'none';
  guesserWaitingModal.style.display = 'none';
  victoryModal.style.display = 'none';
  if (countdownInterval) clearInterval(countdownInterval);

  isDrawer = data.isDrawer;
  isPaused = false;
  currentWordLength = data.isDrawer ? (data.word || '').length : (data.wordLength || 0);
  drawHistory = [];
  setupCanvas();

  currentHint1 = data.hint1 || '';
  currentHint2 = data.hint2 || '';

  // 显示暂停按钮与提示栏
  pauseBtn.style.display = 'inline-flex';
  pauseBtn.innerHTML = '⏸️ 暂停';
  pauseBtn.classList.remove('paused');
  hintContainer.style.display = 'flex';

  if (isDrawer) {
    roleBadge.innerText = '我是画手';
    roleBadge.style.background = '#ff5e00';
    currentWord = data.word;
    topicWord.innerText = `请画: 【 ${data.word} 】`;
    toolsBar.classList.remove('disabled');
    guessInput.disabled = true;
    guessInput.placeholder = '你正在作画，等待对方猜词...';
    sendBtn.disabled = true;

    hintContainer.innerHTML = `
      <span class="hint-badge level-1">线索①：${escapeHtml(data.hint1 || '等待揭晓')}</span>
      <span class="hint-badge level-2">线索②：${escapeHtml(data.hint2 || '等待揭晓')}</span>
    `;
  } else {
    roleBadge.innerText = '我是猜题人';
    roleBadge.style.background = '#1565ff';
    const blanks = Array(data.wordLength).fill(' _ ').join('');
    topicWord.innerText = `题目(${data.wordLength}字): ${blanks}`;
    toolsBar.classList.add('disabled');
    guessInput.disabled = false;
    guessInput.placeholder = '输入你猜的词汇，回车发送...';
    sendBtn.disabled = false;
    guessInput.focus();

    hintContainer.innerHTML = `<span class="hint-placeholder" id="hintPlaceholder">💡 进阶提示：开局30秒后解锁线索①...</span>`;
  }
});

socket.on('progressive_hint', ({ level, hint, msg }) => {
  if (level === 1) {
    currentHint1 = hint;
    if (!isDrawer) {
      hintContainer.innerHTML = `
        <span class="hint-badge level-1">💡 提示①：${escapeHtml(hint)}</span>
        <span class="hint-next-tip">(30s后解锁线索②)</span>
      `;
    }
    showToast(`💡 进阶提示①揭晓：【${hint}】`);
    addChatMessage('系统', `💡 进阶提示①：【${hint}】`, true);
  } else if (level === 2) {
    currentHint2 = hint;
    if (!isDrawer) {
      hintContainer.innerHTML = `
        <span class="hint-badge level-1">💡 提示①：${escapeHtml(currentHint1)}</span>
        <span class="hint-badge level-2">💡 提示②：${escapeHtml(hint)}</span>
      `;
    }
    showToast(`💡 进阶提示②揭晓：【${hint}】`);
    addChatMessage('系统', `💡 终极提示②：【${hint}】`, true);
  }
});

socket.on('timer_tick', ({ seconds }) => {
  timerText.innerText = seconds;
  const timerBox = document.getElementById('timerBox');
  if (timerBox) {
    timerBox.style.textShadow = 'none';
    if (seconds <= 15) {
      timerBox.style.color = '#dc2626';
      timerBox.style.borderColor = 'rgba(220, 38, 38, 0.55)';
    } else {
      timerBox.style.color = '#1565ff';
      timerBox.style.borderColor = 'rgba(21, 101, 255, 0.35)';
    }
  }
});

socket.on('draw_action', (action) => {
  executeDrawAction(action);
});

socket.on('sync_canvas', (history) => {
  drawHistory = history || [];
  redrawHistory();
});

socket.on('round_win', (data) => {
  pauseBtn.style.display = 'none';
  addChatMessage('系统', `🎉 猜中啦！答案是【${data.word}】，耗时 ${data.elapsedSeconds} 秒！`, true);
  if (data.petRewardCoins) {
    showToast(`🦴 已为小比熊赚取 +${data.petRewardCoins} 骨头币！`);
  }
  renderRoundResultCard({
    isWin: true,
    word: data.word,
    hint1: data.hint1,
    hint2: data.hint2,
    drawer: data.drawerName,
    drawerAvatar: data.drawerAvatar || '🎨',
    guesser: data.guesserName,
    guesserAvatar: data.guesserAvatar || '💡',
    seconds: data.elapsedSeconds,
    autoNextSeconds: data.autoNextSeconds || 10,
    skipSaveGallery: !!data.skipSaveGallery
  });
});

socket.on('round_timeout', (data) => {
  pauseBtn.style.display = 'none';
  addChatMessage('系统', `⏰ 时间到啦！正确答案是【${data.word}】`, false);
  showToast(`⏰ 时间到！本局答案是【${data.word}】`);
  renderRoundResultCard({
    isWin: false,
    word: data.word,
    hint1: data.hint1,
    hint2: data.hint2,
    drawer: data.drawerName || '画手',
    drawerAvatar: data.drawerAvatar || '🎨',
    guesser: data.guesserName || '猜题人',
    guesserAvatar: data.guesserAvatar || '🤔',
    seconds: 90,
    autoNextSeconds: data.autoNextSeconds || 10,
    skipSaveGallery: true
  });
});

socket.on('chat_message', ({ sender, avatar, text, isGuesser }) => {
  addChatMessage(`${avatar || '🐱'} ${sender}`, text, isGuesser);
});

function addChatMessage(sender, text, isHighlight) {
  const placeholder = chatStream.querySelector('.guess-placeholder');
  if (placeholder) placeholder.remove();
  const item = document.createElement('div');
  item.className = 'chat-item';
  const msgClass = isHighlight ? 'message is-highlight' : 'message';
  item.innerHTML = `<span class="sender">${escapeHtml(sender)}:</span> <span class="${msgClass}">${escapeHtml(text)}</span>`;
  chatStream.appendChild(item);
  chatStream.scrollTop = chatStream.scrollHeight;
}

socket.on('reaction_popup', ({ sender, avatar, emoji, text }) => {
  triggerReactionBubble(sender, avatar, emoji, text);
});

socket.on('custom_word_added', ({ adder, word }) => {
  showToast(`💌 ${adder} 偷偷添加了新回忆词汇！`);
});

function showToast(msg) {
  const toast = document.createElement('div');
  toast.innerText = msg;
  toast.style.cssText = `
    position: fixed;
    top: 22px;
    left: 50%;
    transform: translateX(-50%);
    background: #111317;
    color: #c4ff0e;
    border: 1px solid rgba(196, 255, 14, 0.38);
    padding: 8px 18px;
    border-radius: 999px;
    font-size: 12.5px;
    font-weight: 700;
    z-index: 999;
    box-shadow: 0 8px 24px rgba(0,0,0,0.28);
    white-space: nowrap;
  `;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2500);
}

function escapeHtml(string) {
  return String(string).replace(/[&<>"'`=\/]/g, function (s) {
    return {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
      '/': '&#x2F;',
      '`': '&#x60;',
      '=': '&#x3D;'
    }[s];
  });
}

// 页面启动
window.addEventListener('DOMContentLoaded', () => {
  setupCanvas();
  initPlayerAndRoom();
});
