const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const { Server } = require('socket.io');
const petStore = require('./petStore');
const ddzEngine = require('./ddzEngine');
const poolEngine = require('./public/js/poolEngine');
const Matter = require('matter-js');
const stackCatalog = require('./public/js/stackCatalog');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const PORT = process.env.PORT || 3000;
const WORDS_FILE = path.join(__dirname, 'words.json');

// 加载词库（去除潜在的 UTF-8 BOM）
let wordBank = { words: [], customWords: [] };
function loadWords() {
  try {
    let raw = fs.readFileSync(WORDS_FILE, 'utf8');
    if (raw.charCodeAt(0) === 0xFEFF) {
      raw = raw.slice(1);
    }
    wordBank = JSON.parse(raw);
    const count = (wordBank.words ? wordBank.words.length : 0);
    console.log(`成功载入 1000 精选词库，实际有效词汇条数: ${count}`);
  } catch (err) {
    console.error('加载词库失败，使用备用词库:', err);
    wordBank = {
      words: [
        { word: "望远镜", hint1: "把景物拉近", hint2: "观星常用" },
        { word: "仙人掌", hint1: "沙漠耐旱", hint2: "带刺会开花" },
        { word: "摩天轮", hint1: "游乐园慢慢转", hint2: "高处看城市" },
        { word: "灭火器", hint1: "红瓶身", hint2: "拔销压把喷白粉" }
      ],
      customWords: []
    };
  }
}
loadWords();

// 保存自定义词
function addCustomWord(word) {
  if (!word || typeof word !== 'string') return false;
  const cleanWord = word.trim();
  if (!cleanWord || cleanWord.length > 20) return false;
  
  if (!wordBank.customWords) wordBank.customWords = [];
  const exists = wordBank.customWords.some(w => w.word === cleanWord);
  if (!exists) {
    wordBank.customWords.push({
      word: cleanWord,
      hint1: "两人的专属回忆",
      hint2: "仔细回忆一下发生过的事"
    });
    try {
      fs.writeFileSync(WORDS_FILE, JSON.stringify(wordBank, null, 2), 'utf8');
      return true;
    } catch (e) {
      console.error('保存新词失败:', e);
    }
  }
  return false;
}

// 获取全部候选词汇池
function getAllWordsPool() {
  const allPool = [];
  if (wordBank.words && Array.isArray(wordBank.words)) {
    allPool.push(...wordBank.words);
  }
  if (wordBank.customWords && Array.isArray(wordBank.customWords)) {
    allPool.push(...wordBank.customWords);
  }
  if (allPool.length === 0) {
    allPool.push({ word: "心有灵犀", hint1: "默契大考验", hint2: "彼此懂得" });
  }
  return allPool;
}

// 从 1000 个精选词库 + 云端投喂词库中真正随机挑出 4 个（支持换一批刷新）
function getCandidateWords(count = 4, excludeWords = [], extraWords = []) {
  const basePool = getAllWordsPool();
  const seen = new Set(basePool.map(item => item.word));
  const pool = [...basePool];
  if (Array.isArray(extraWords)) {
    for (const item of extraWords) {
      if (item && item.word && !seen.has(item.word)) {
        seen.add(item.word);
        pool.push(item);
      }
    }
  }

  const filtered = pool.filter(item => !excludeWords.includes(item.word));
  const candidatePool = filtered.length >= count ? filtered : pool;

  const shuffled = [...candidatePool].sort(() => 0.5 - Math.random());
  const selected = [];
  const pickedWords = new Set();

  for (const item of shuffled) {
    if (!pickedWords.has(item.word)) {
      pickedWords.add(item.word);
      selected.push(item);
    }
    if (selected.length >= count) break;
  }

  return selected;
}

// 解析 JSON 请求体（支持云端画册 Base64 图片上传）
app.use(express.json({ limit: '4mb' }));

// 静态文件服务
app.use(express.static(path.join(__dirname, 'public')));

// 路由兼容：支持 /game、/gomoku 与 /pet 直接访问
app.get('/game', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'game.html'));
});

app.get('/gomoku', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'gomoku.html'));
});

app.get('/pet', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pet.html'));
});

app.get('/doudizhu', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'doudizhu.html'));
});

app.get('/stack', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'stack.html'));
});

// 电子宠物云端数据库连通性检查（兼作保活探测接口）
app.get('/api/pet/health', async (req, res) => {
  const status = await petStore.checkHealth();
  res.status(status.ok ? 200 : 503).json(status);
});

// ==================== 双人云端共享画册 REST 接口 ====================
app.get('/api/gallery', async (req, res) => {
  try {
    const room = (req.query.room || 'sweet520').trim() || 'sweet520';
    const items = await petStore.getGalleryItems(room, 60);
    res.json({ ok: true, items });
  } catch (err) {
    console.error('获取云端画册失败:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/gallery', async (req, res) => {
  try {
    const { room, img, word, date, drawer, guesser } = req.body || {};
    const saved = await petStore.saveGalleryItem(room || 'sweet520', {
      img,
      word,
      date,
      drawer,
      guesser
    });
    res.json({ ok: true, item: saved });
  } catch (err) {
    console.error('保存云端画册失败:', err.message);
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.delete('/api/gallery/:id', async (req, res) => {
  try {
    const room = (req.query.room || 'sweet520').trim() || 'sweet520';
    const deleted = await petStore.deleteGalleryItem(room, req.params.id);
    res.json({ ok: deleted });
  } catch (err) {
    console.error('删除云端画册作品失败:', err.message);
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 各游戏 Socket 频道隔离前缀，避免相同房间号跨游戏串台
const drawChannel = (roomId) => `draw:${roomId}`;
const gomokuChannel = (roomId) => `gomoku:${roomId}`;
const ddzChannel = (roomId) => `ddz:${roomId}`;
const poolChannel = (roomId) => `pool:${roomId}`;
const stackChannel = (roomId) => `stack:${roomId}`;

// ==================== 电子宠物在线追踪与奖励联动 ====================
const petOnlineUsers = new Map();

function getPetOnlineList(roomId) {
  const roomMap = petOnlineUsers.get(roomId);
  if (!roomMap) return [];
  return Array.from(roomMap.values());
}

function broadcastPetState(roomId, pet, logs) {
  io.to(`pet:${roomId}`).emit('pet_state', {
    pet,
    logs,
    onlineUsers: getPetOnlineList(roomId),
    catalog: petStore.CATALOG
  });
}

function syncPetRewardIfOnline(roomId, amount, actorName, actorAvatar, reason) {
  petStore.rewardCoins(roomId, amount, actorName, actorAvatar, reason).then(res => {
    if (res && getPetOnlineList(roomId).length > 0) {
      broadcastPetState(roomId, res.pet, res.logs);
      io.to(`pet:${roomId}`).emit('pet_event', {
        ok: true,
        animation: 'reward',
        actorName,
        message: `🏆 ${reason}！小窝进账 +${amount} 🦴`
      });
    }
  }).catch(() => {});
}

// ==================== 五子棋游戏房间与判定逻辑 ====================
const gomokuRooms = {};

function checkGomokuWin(board, row, col, color) {
  const directions = [
    [0, 1],   // 水平
    [1, 0],   // 垂直
    [1, 1],   // 正斜 \
    [1, -1]   // 反斜 /
  ];

  for (const [dr, dc] of directions) {
    let line = [{ row, col }];

    // 正向延伸
    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r < 15 && c >= 0 && c < 15 && board[r][c] === color) {
      line.push({ row: r, col: c });
      r += dr;
      c += dc;
    }

    // 反向延伸
    r = row - dr;
    c = col - dc;
    while (r >= 0 && r < 15 && c >= 0 && c < 15 && board[r][c] === color) {
      line.push({ row: r, col: c });
      r -= dr;
      c -= dc;
    }

    if (line.length >= 5) {
      return { win: true, line };
    }
  }
  return { win: false, line: null };
}

function broadcastGomokuState(roomId) {
  const room = gomokuRooms[roomId];
  if (!room) return;

  const blackP = room.players.find(p => p.color === 'black');
  const whiteP = room.players.find(p => p.color === 'white');
  const syncedScores = {
    black: blackP ? (blackP.score || 0) : (room.scores?.black || 0),
    white: whiteP ? (whiteP.score || 0) : (room.scores?.white || 0)
  };
  room.scores = syncedScores;

  io.to(gomokuChannel(roomId)).emit('gomoku_state', {
    roomId: room.id,
    players: room.players.map(p => ({
      socketId: p.socketId,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      isReady: !!p.isReady,
      score: p.score || 0
    })),
    board: room.board,
    currentTurn: room.currentTurn,
    status: room.status,
    scores: syncedScores,
    lastMove: room.lastMove,
    winner: room.winner,
    winnerName: room.winnerName,
    winningLine: room.winningLine,
    punishments: room.punishments || null
  });
}

function findGomokuPlayer(gRoom, socketId, playerName) {
  let player = gRoom.players.find(p => p.socketId === socketId);
  if (!player && playerName) {
    player = gRoom.players.find(p => p.name === playerName);
    if (player) player.socketId = socketId;
  }
  return player;
}

// ==================== 欢乐斗地主房间与游戏引擎 ====================
const ddzRooms = {};

function createDdzRoom(roomId) {
  return {
    id: roomId,
    mode: 'duo', // 'duo' (1v1 二人让牌局) | 'trio_ai' (2人 + AI小比熊三人局)
    status: 'waiting', // 'waiting' | 'bidding' | 'playing' | 'ended'
    humans: [], // 最多 2 名人类玩家：{ id, socketId, name, avatar, isReady, score, online }
    aiScore: 0,
    seats: [], // 当前对局座位顺序：[p0, p1] 或 [p0, p1, ai]
    bottomCards: [],
    discardedCount: 0,
    biddingSubPhase: 'call', // 'call' | 'rob'
    currentTurnIndex: 0,
    callerIndex: null,
    candidateLandlordIndex: null,
    landlordIndex: null,
    bidCallsChecked: 0,
    robCount: 0,
    robQueue: [],
    finalCounterAdded: false,
    multiplier: 1,
    letCards: 0,
    lastPlay: null,
    lastPlayIndex: null,
    passCount: 0,
    winnerRole: null,
    winnerIds: [],
    springType: null,
    lastWinCoins: 0,
    aiTimer: null,
    cleanupTimer: null
  };
}

function clearDdzAiTimer(room) {
  if (room && room.aiTimer) {
    clearTimeout(room.aiTimer);
    room.aiTimer = null;
  }
}

function clearDdzFinishTimer(room) {
  if (room && room.finishTimer) {
    clearTimeout(room.finishTimer);
    room.finishTimer = null;
  }
}

function broadcastDdzState(roomId) {
  const room = ddzRooms[roomId];
  if (!room) return;

  const activeSeats = room.seats.length > 0 ? room.seats : room.humans;
  const publicSeats = activeSeats.map((s, idx) => ({
    idx,
    id: s.id,
    name: s.name,
    avatar: s.avatar,
    isAI: !!s.isAI,
    isReady: !!s.isReady,
    online: s.online !== false,
    score: s.isAI ? (room.aiScore || 0) : (s.score || 0),
    role: s.role || null,
    voice: s.isAI ? 'bichon' : (s.voice || 'female'),
    cardCount: Array.isArray(s.hand) ? s.hand.length : 0,
    lastPlayed: s.lastPlayed || null,
    lastActionText: s.lastActionText || ''
  }));

  const commonPayload = {
    roomId: room.id,
    mode: room.mode,
    status: room.status,
    seats: publicSeats,
    humanCount: room.humans.length,
    bottomCards: (room.status === 'playing' || room.status === 'finishing' || room.status === 'ended') ? room.bottomCards : [],
    bottomHiddenCount: room.bottomCards.length,
    discardedCount: room.discardedCount,
    biddingSubPhase: room.biddingSubPhase,
    currentTurnIndex: room.currentTurnIndex,
    currentTurnId: activeSeats[room.currentTurnIndex]?.id || null,
    landlordIndex: room.landlordIndex,
    candidateLandlordIndex: room.candidateLandlordIndex,
    multiplier: room.multiplier,
    letCards: room.letCards,
    lastPlay: room.lastPlay,
    lastPlayIndex: room.lastPlayIndex,
    lastPlayId: room.lastPlayIndex !== null ? (activeSeats[room.lastPlayIndex]?.id || null) : null,
    finalPlay: room.finalPlay || null,
    winnerRole: room.winnerRole,
    winnerIds: room.winnerIds,
    springType: room.springType,
    lastWinCoins: room.lastWinCoins,
    endHands: room.status === 'ended'
      ? activeSeats.map(s => ({ id: s.id, name: s.name, role: s.role, hand: s.hand || [] }))
      : []
  };

  room.humans.forEach(h => {
    if (!h.socketId) return;
    const seatMatch = room.seats.find(s => s.id === h.id);
    io.to(h.socketId).emit('ddz_state', {
      ...commonPayload,
      myId: h.id,
      myHand: seatMatch && Array.isArray(seatMatch.hand) ? seatMatch.hand : []
    });
  });
}

function startDdzRound(roomId) {
  const room = ddzRooms[roomId];
  if (!room || room.humans.length < 2) return;

  clearDdzAiTimer(room);
  clearDdzFinishTimer(room);

  const deal = ddzEngine.dealGame(room.mode);
  const seats = room.humans.slice(0, 2).map((h, i) => ({
    id: h.id,
    socketId: h.socketId,
    name: h.name,
    avatar: h.avatar,
    isAI: false,
    isReady: true,
    online: h.online !== false,
    score: h.score || 0,
    voice: h.voice || 'female',
    hand: deal.hands[i],
    role: null,
    playCount: 0,
    lastPlayed: null,
    lastActionText: ''
  }));

  if (room.mode === 'trio_ai') {
    seats.push({
      id: 'ai_bichon',
      socketId: null,
      name: 'AI小比熊',
      avatar: '/images/pet/pet_idle.png',
      isAI: true,
      isReady: true,
      online: true,
      score: room.aiScore || 0,
      voice: 'bichon',
      hand: deal.hands[2],
      role: null,
      playCount: 0,
      lastPlayed: null,
      lastActionText: ''
    });
  }

  room.seats = seats;
  room.bottomCards = deal.bottomCards;
  room.discardedCount = deal.discardedCount;
  room.status = 'bidding';
  room.biddingSubPhase = 'call';
  room.currentTurnIndex = Math.floor(Math.random() * seats.length);
  room.callerIndex = null;
  room.candidateLandlordIndex = null;
  room.landlordIndex = null;
  room.bidCallsChecked = 0;
  room.robCount = 0;
  room.robQueue = [];
  room.finalCounterAdded = false;
  room.multiplier = 1;
  room.letCards = 0;
  room.lastPlay = null;
  room.lastPlayIndex = null;
  room.finalPlay = null;
  room.passCount = 0;
  room.winnerRole = null;
  room.winnerIds = [];
  room.springType = null;
  room.lastWinCoins = 0;

  io.to(ddzChannel(roomId)).emit('ddz_audio', { sfx: 'deal' });
  broadcastDdzState(roomId);
  scheduleDdzAITurn(roomId);
}

function finishDdzBidding(roomId) {
  const room = ddzRooms[roomId];
  if (!room || room.candidateLandlordIndex === null) return;

  room.landlordIndex = room.candidateLandlordIndex;
  room.seats.forEach((s, idx) => {
    s.role = idx === room.landlordIndex ? 'landlord' : 'farmer';
    s.lastPlayed = null;
    s.lastActionText = s.role === 'landlord' ? '👑 成为地主！' : '';
    if (idx === room.landlordIndex) {
      s.hand = ddzEngine.sortCards([...s.hand, ...room.bottomCards]);
    }
  });

  room.status = 'playing';
  room.currentTurnIndex = room.landlordIndex;
  room.lastPlay = null;
  room.lastPlayIndex = null;
  room.finalPlay = null;
  room.passCount = 0;

  io.to(ddzChannel(roomId)).emit('ddz_effect', {
    type: 'landlord',
    label: `${room.seats[room.landlordIndex].name} 拿下底牌成为地主！${room.letCards > 0 ? `（让 ${room.letCards} 张）` : ''}`
  });

  broadcastDdzState(roomId);
  scheduleDdzAITurn(roomId);
}

function handleDdzBid(roomId, seatIndex, accepted) {
  const room = ddzRooms[roomId];
  if (!room || room.status !== 'bidding') return;
  if (seatIndex !== room.currentTurnIndex) return;

  const actor = room.seats[seatIndex];
  const n = room.seats.length;

  if (room.biddingSubPhase === 'call') {
    actor.lastActionText = accepted ? '📢 叫地主!' : '不叫';
    io.to(ddzChannel(roomId)).emit('ddz_audio', {
      voice: actor.isAI ? 'bichon' : (actor.voice || 'female'),
      clip: accepted ? 'call' : 'no_call',
      isAI: !!actor.isAI
    });
    if (accepted) {
      room.callerIndex = seatIndex;
      room.candidateLandlordIndex = seatIndex;
      room.biddingSubPhase = 'rob';

      if (room.mode === 'duo') {
        room.robCount = 0;
        room.currentTurnIndex = 1 - seatIndex;
      } else {
        room.robQueue = [(seatIndex + 1) % n, (seatIndex + 2) % n];
        room.finalCounterAdded = false;
        room.currentTurnIndex = room.robQueue.shift();
      }
      broadcastDdzState(roomId);
      scheduleDdzAITurn(roomId);
      return;
    }

    room.bidCallsChecked++;
    if (room.bidCallsChecked >= n) {
      io.to(ddzChannel(roomId)).emit('ddz_effect', {
        type: 'redeal',
        label: '💨 大家都不叫地主，重新发牌！'
      });
      clearDdzAiTimer(room);
      room.aiTimer = setTimeout(() => startDdzRound(roomId), 900);
      broadcastDdzState(roomId);
      return;
    }

    room.currentTurnIndex = (seatIndex + 1) % n;
    broadcastDdzState(roomId);
    scheduleDdzAITurn(roomId);
    return;
  }

  // rob 阶段
  actor.lastActionText = accepted ? '🔥 抢地主!' : '不抢';
  io.to(ddzChannel(roomId)).emit('ddz_audio', {
    voice: actor.isAI ? 'bichon' : (actor.voice || 'female'),
    clip: accepted ? 'rob' : 'no_rob',
    isAI: !!actor.isAI
  });
  if (room.mode === 'duo') {
    if (accepted) {
      room.candidateLandlordIndex = seatIndex;
      room.robCount++;
      room.multiplier *= 2;
      room.letCards += 1;
      if (room.robCount >= 3) {
        finishDdzBidding(roomId);
        return;
      }
      room.currentTurnIndex = 1 - seatIndex;
      broadcastDdzState(roomId);
      scheduleDdzAITurn(roomId);
      return;
    } else {
      finishDdzBidding(roomId);
      return;
    }
  } else {
    // trio_ai
    if (accepted) {
      room.candidateLandlordIndex = seatIndex;
      room.multiplier *= 2;
      if (!room.finalCounterAdded && room.callerIndex !== null && seatIndex !== room.callerIndex) {
        room.robQueue.push(room.callerIndex);
        room.finalCounterAdded = true;
      }
    }
    if (room.robQueue.length > 0) {
      room.currentTurnIndex = room.robQueue.shift();
      broadcastDdzState(roomId);
      scheduleDdzAITurn(roomId);
    } else {
      finishDdzBidding(roomId);
    }
  }
}

function endDdzRound(roomId, winnerIndex) {
  const room = ddzRooms[roomId];
  if (!room) return;
  clearDdzAiTimer(room);
  clearDdzFinishTimer(room);

  const winner = room.seats[winnerIndex];
  const winRole = winner.role;
  const landlordSeat = room.seats[room.landlordIndex];
  const farmerSeats = room.seats.filter((_, i) => i !== room.landlordIndex);

  if (winRole === 'landlord' && farmerSeats.every(f => f.playCount === 0)) {
    room.multiplier *= 2;
    room.springType = 'spring';
  } else if (winRole === 'farmer' && landlordSeat && landlordSeat.playCount <= 1) {
    room.multiplier *= 2;
    room.springType = 'anti_spring';
  }

  const stake = room.multiplier;
  room.seats.forEach(s => {
    let delta = 0;
    if (room.mode === 'duo') {
      delta = (s.role === winRole) ? stake : -stake;
    } else {
      if (s.role === 'landlord') {
        delta = (winRole === 'landlord') ? stake * 2 : -stake * 2;
      } else {
        delta = (winRole === 'farmer') ? stake : -stake;
      }
    }
    s.score = (s.score || 0) + delta;
    if (s.isAI) {
      room.aiScore = s.score;
    } else {
      const h = room.humans.find(hm => hm.id === s.id);
      if (h) h.score = s.score;
    }
  });

  room.status = 'ended';
  room.winnerRole = winRole;
  room.winnerIds = room.seats.filter(s => s.role === winRole).map(s => s.id);
  room.humans.forEach(h => { h.isReady = false; });
  room.lastWinCoins = 30;

  const rewardHuman = room.humans.find(h => room.winnerIds.includes(h.id)) || room.humans[0];
  if (rewardHuman) {
    syncPetRewardIfOnline(
      roomId,
      30,
      rewardHuman.name,
      rewardHuman.avatar,
      '完成一局欢乐斗地主'
    );
  }

  if (room.springType) {
    io.to(ddzChannel(roomId)).emit('ddz_effect', {
      type: room.springType,
      label: room.springType === 'spring' ? '🌸 春天！倍率 ×2！' : '🌪️ 反春！倍率 ×2！'
    });
  }

  io.to(ddzChannel(roomId)).emit('ddz_audio', {
    sfx: 'round_end',
    winnerIds: room.winnerIds,
    springType: room.springType,
    voice: winner.isAI ? 'bichon' : (winner.voice || 'female')
  });

  broadcastDdzState(roomId);
}

function getDdzPatternClip(pattern) {
  if (!pattern) return null;
  if (pattern.type === 'single') return `s_${pattern.mainRank}`;
  if (pattern.type === 'pair') return `p_${pattern.mainRank}`;
  if (pattern.type.startsWith('airplane')) return 'airplane';
  if (pattern.type.startsWith('four_two')) return 'four_two';
  return pattern.type;
}

function handleDdzPlay(roomId, seatIndex, cardIds) {
  const room = ddzRooms[roomId];
  if (!room || room.status !== 'playing') return { ok: false, error: '当前不在出牌阶段' };
  if (seatIndex !== room.currentTurnIndex) return { ok: false, error: '还没轮到你出牌哦~' };
  if (!Array.isArray(cardIds) || cardIds.length === 0) return { ok: false, error: '请先选牌哦~' };

  const player = room.seats[seatIndex];
  const idSet = new Set(cardIds);
  if (idSet.size !== cardIds.length) return { ok: false, error: '选牌数据异常' };

  const playedCards = player.hand.filter(c => idSet.has(c.id));
  if (playedCards.length !== cardIds.length) return { ok: false, error: '部分牌不在手中' };

  const activePrevPlay = (room.lastPlayIndex === seatIndex) ? null : room.lastPlay;
  const pattern = ddzEngine.analyzeCards(playedCards);
  if (!pattern) return { ok: false, error: '选择的牌不是合法牌型哦~' };
  if (!ddzEngine.canBeat(pattern, activePrevPlay)) return { ok: false, error: '出的牌没有管住上家哦~' };

  player.hand = player.hand.filter(c => !idSet.has(c.id));
  player.playCount++;
  player.lastPlayed = ddzEngine.sortCards(playedCards);
  player.lastActionText = pattern.label;

  // 判定胜利（包含二人模式农民让牌提前胜利）
  const isFarmerLetWin = room.mode === 'duo' && player.role === 'farmer' && room.letCards > 0 && player.hand.length <= room.letCards;
  const willWin = player.hand.length === 0 || isFarmerLetWin;

  if (pattern.type === 'bomb' || pattern.type === 'rocket') {
    room.multiplier *= 2;
    io.to(ddzChannel(roomId)).emit('ddz_effect', {
      type: pattern.type,
      label: willWin
        ? `🏆 ${player.name} 打出 ${pattern.label} 倍率×2 绝杀获胜！`
        : `${player.name} 打出 ${pattern.label} 倍率×2！`
    });
  } else if (pattern.type === 'straight' || pattern.type === 'double_straight' || pattern.type.startsWith('airplane')) {
    io.to(ddzChannel(roomId)).emit('ddz_effect', {
      type: 'combo',
      label: willWin
        ? `🏆 ${player.name} 打出 ${pattern.label} ${isFarmerLetWin ? '让牌获胜' : '清手获胜'} ✨`
        : `${player.name} 打出 ${pattern.label} ✨`
    });
  } else if (willWin) {
    io.to(ddzChannel(roomId)).emit('ddz_effect', {
      type: 'win_play',
      label: `🏆 ${player.name} 打出【${pattern.label}】${isFarmerLetWin ? '（让牌获胜）' : '清手获胜'}！`
    });
  }

  const playSfx = (pattern.type === 'bomb' || pattern.type === 'rocket')
    ? 'bomb_sfx'
    : (pattern.type.startsWith('airplane') ? 'plane_sfx' : 'card_play');
  const warnClip = (!willWin && (player.hand.length === 1 || player.hand.length === 2))
    ? `last${player.hand.length}`
    : null;

  io.to(ddzChannel(roomId)).emit('ddz_audio', {
    voice: player.isAI ? 'bichon' : (player.voice || 'female'),
    clip: getDdzPatternClip(pattern),
    sfx: playSfx,
    warnClip,
    isAI: !!player.isAI
  });

  if (willWin) {
    // 先在桌面定格展示最后一手牌并播放完出牌特效/语音，留出 2.2 秒让对方看清牌面后再弹出结算弹窗
    clearDdzAiTimer(room);
    clearDdzFinishTimer(room);
    room.lastPlay = pattern;
    room.lastPlayIndex = seatIndex;
    room.passCount = 0;
    room.currentTurnIndex = -1;
    room.status = 'finishing';
    // 清空其他座位的旧“不出/旧出牌”占位，让桌面聚焦清晰展示获胜者的最后一手牌
    room.seats.forEach((s, idx) => {
      if (idx !== seatIndex) {
        s.lastPlayed = null;
        s.lastActionText = '';
      }
    });
    room.finalPlay = {
      playerId: player.id,
      playerName: player.name,
      playerAvatar: player.avatar,
      isAI: !!player.isAI,
      role: player.role,
      label: pattern.label,
      cards: ddzEngine.sortCards(playedCards)
    };
    broadcastDdzState(roomId);

    const finishDelayMs = Math.max(400, Number(process.env.DDZ_END_DELAY_MS) || 2200);
    room.finishTimer = setTimeout(() => {
      const curRoom = ddzRooms[roomId];
      if (!curRoom || curRoom.status !== 'finishing') return;
      curRoom.finishTimer = null;
      endDdzRound(roomId, seatIndex);
    }, finishDelayMs);
    return { ok: true };
  }

  const n = room.seats.length;
  room.lastPlay = pattern;
  room.lastPlayIndex = seatIndex;
  room.passCount = 0;
  room.currentTurnIndex = (seatIndex + 1) % n;

  // 清空下一位当前轮到玩家桌面的旧出牌占位
  const nextSeat = room.seats[room.currentTurnIndex];
  if (nextSeat) {
    nextSeat.lastPlayed = null;
    nextSeat.lastActionText = '';
  }

  broadcastDdzState(roomId);
  scheduleDdzAITurn(roomId);
  return { ok: true };
}

function handleDdzPass(roomId, seatIndex) {
  const room = ddzRooms[roomId];
  if (!room || room.status !== 'playing') return { ok: false, error: '当前不在出牌阶段' };
  if (seatIndex !== room.currentTurnIndex) return { ok: false, error: '还没轮到你哦~' };
  if (!room.lastPlay || room.lastPlayIndex === seatIndex) {
    return { ok: false, error: '现在你是首发，必须出一手牌哦~' };
  }

  const player = room.seats[seatIndex];
  const n = room.seats.length;
  player.lastPlayed = null;
  player.lastActionText = '不出';
  room.passCount++;

  io.to(ddzChannel(roomId)).emit('ddz_audio', {
    voice: player.isAI ? 'bichon' : (player.voice || 'female'),
    clip: Math.random() < 0.5 ? 'pass' : 'pass2',
    isAI: !!player.isAI
  });

  room.currentTurnIndex = (seatIndex + 1) % n;
  if (room.currentTurnIndex === room.lastPlayIndex || room.passCount >= n - 1) {
    room.lastPlay = null;
    room.lastPlayIndex = null;
    room.passCount = 0;
  }

  const nextSeat = room.seats[room.currentTurnIndex];
  if (nextSeat) {
    nextSeat.lastPlayed = null;
    nextSeat.lastActionText = '';
  }

  broadcastDdzState(roomId);
  scheduleDdzAITurn(roomId);
  return { ok: true };
}

function scheduleDdzAITurn(roomId) {
  const room = ddzRooms[roomId];
  if (!room) return;
  if (room.status !== 'bidding' && room.status !== 'playing') return;

  const curSeat = room.seats[room.currentTurnIndex];
  if (!curSeat || !curSeat.isAI) return;

  clearDdzAiTimer(room);
  room.aiTimer = setTimeout(() => {
    const curRoom = ddzRooms[roomId];
    if (!curRoom) return;
    const seatIdx = curRoom.currentTurnIndex;
    const aiSeat = curRoom.seats[seatIdx];
    if (!aiSeat || !aiSeat.isAI) return;

    if (curRoom.status === 'bidding') {
      const want = ddzEngine.decideAIBid(aiSeat.hand, curRoom.biddingSubPhase === 'rob');
      io.to(ddzChannel(roomId)).emit('ddz_reaction', {
        sender: aiSeat.name,
        avatar: aiSeat.avatar,
        isAI: true,
        emoji: want ? '👑' : '🐾',
        text: want
          ? (curRoom.biddingSubPhase === 'rob' ? '汪！小比熊要抢地主！' : '汪汪！这把小比熊叫地主！')
          : '这把牌一般般，小比熊先让给你们~'
      });
      handleDdzBid(roomId, seatIdx, want);
    } else if (curRoom.status === 'playing') {
      const prevPlay = curRoom.lastPlayIndex === seatIdx ? null : curRoom.lastPlay;
      const lastPlayer = curRoom.lastPlayIndex !== null ? curRoom.seats[curRoom.lastPlayIndex] : null;
      const getEffectiveLen = (s) => {
        const len = s && Array.isArray(s.hand) ? s.hand.length : 17;
        if (curRoom.mode === 'duo' && s && s.role === 'farmer' && curRoom.letCards > 0) {
          return Math.max(1, len - curRoom.letCards);
        }
        return len;
      };
      const enemyCounts = curRoom.seats
        .filter(s => s.role !== aiSeat.role)
        .map(getEffectiveLen);
      const decision = ddzEngine.decideAIPlay(aiSeat.hand, prevPlay, {
        mode: curRoom.mode,
        playerRole: aiSeat.role,
        lastPlayerRole: lastPlayer ? lastPlayer.role : null,
        lastPlayerHandCount: lastPlayer ? lastPlayer.hand.length : 17,
        lastPlayerEffectiveCards: lastPlayer ? getEffectiveLen(lastPlayer) : 17,
        enemyMinHandCount: enemyCounts.length > 0 ? Math.min(...enemyCounts) : 17,
        enemyMinEffectiveCards: enemyCounts.length > 0 ? Math.min(...enemyCounts) : 17,
        letCards: curRoom.letCards || 0
      });

      if (decision.quip) {
        io.to(ddzChannel(roomId)).emit('ddz_reaction', {
          sender: aiSeat.name,
          avatar: aiSeat.avatar,
          isAI: true,
          emoji: decision.cards ? '🐶' : '🥺',
          text: decision.quip
        });
      }

      if (decision.cards && decision.cards.length > 0) {
        handleDdzPlay(roomId, seatIdx, decision.cards.map(c => c.id));
      } else {
        handleDdzPass(roomId, seatIdx);
      }
    }
  }, 980);
}

// ==================== 星际霓虹台球（美式8球）房间与权威裁判 ====================
const poolRooms = {};

function createPoolRoom(roomId) {
  return {
    id: roomId,
    mode: 'pvp', // 'pvp' | 'ai'
    aiDifficulty: 'casual', // 'casual' | 'pro'
    status: 'waiting', // 'waiting' | 'playing' | 'animating' | 'ended'
    humans: [], // 人类玩家：{ id, socketId, name, avatar, isReady, score, online }
    aiScore: 0,
    seats: [], // [{ id, socketId, name, avatar, isAI, isReady, online, score, group }]
    balls: [],
    currentTurnIndex: 0,
    isBreakShot: true,
    ballInHand: true,
    lastFoulMsg: '',
    lastShotNotice: '',
    winnerId: null,
    winnerName: null,
    winnerReason: '',
    lastWinCoins: 0,
    animTimer: null,
    aiTimer: null,
    cleanupTimer: null
  };
}

function getOrCreatePoolRoom(roomId) {
  if (!poolRooms[roomId]) {
    poolRooms[roomId] = createPoolRoom(roomId);
  }
  return poolRooms[roomId];
}

function clearPoolTimers(room) {
  if (!room) return;
  if (room.animTimer) { clearTimeout(room.animTimer); room.animTimer = null; }
  if (room.aiTimer) { clearTimeout(room.aiTimer); room.aiTimer = null; }
  if (room.cleanupTimer) { clearTimeout(room.cleanupTimer); room.cleanupTimer = null; }
}

function broadcastPoolState(roomId) {
  const room = poolRooms[roomId];
  if (!room) return;

  const activeSeats = room.seats.length > 0 ? room.seats : room.humans;
  const publicSeats = activeSeats.map((s, idx) => ({
    idx,
    id: s.id,
    name: s.name,
    avatar: s.avatar,
    isAI: !!s.isAI,
    isReady: !!s.isReady,
    online: s.online !== false,
    score: s.isAI ? (room.aiScore || 0) : (s.score || 0),
    group: s.group || null
  }));

  const payload = {
    roomId: room.id,
    mode: room.mode,
    aiDifficulty: room.aiDifficulty,
    status: room.status,
    seats: publicSeats,
    humanCount: room.humans.length,
    balls: room.balls || [],
    currentTurnIndex: room.currentTurnIndex,
    currentTurnId: activeSeats[room.currentTurnIndex]?.id || null,
    isBreakShot: !!room.isBreakShot,
    ballInHand: !!room.ballInHand,
    lastFoulMsg: room.lastFoulMsg || '',
    lastShotNotice: room.lastShotNotice || '',
    winnerId: room.winnerId,
    winnerName: room.winnerName,
    winnerReason: room.winnerReason || '',
    lastWinCoins: room.lastWinCoins || 0
  };

  room.humans.forEach(h => {
    if (!h.socketId) return;
    io.to(h.socketId).emit('pool_state', {
      ...payload,
      myId: h.id
    });
  });
}

function startPoolRound(roomId) {
  const room = poolRooms[roomId];
  if (!room) return;
  if (room.mode === 'ai' && room.humans.length < 1) return;
  if (room.mode === 'pvp' && room.humans.length < 2) return;

  clearPoolTimers(room);

  const seats = [];
  const p0 = room.humans[0];
  seats.push({
    id: p0.id,
    socketId: p0.socketId,
    name: p0.name,
    avatar: p0.avatar,
    isAI: false,
    isReady: true,
    online: p0.online !== false,
    score: p0.score || 0,
    group: null
  });

  if (room.mode === 'ai') {
    seats.push({
      id: 'ai_bichon_pool',
      socketId: null,
      name: room.aiDifficulty === 'pro' ? 'AI小比熊(进阶)' : 'AI小比熊',
      avatar: '/images/space-pet/pet-idle.png',
      isAI: true,
      isReady: true,
      online: true,
      score: room.aiScore || 0,
      group: null
    });
  } else {
    const p1 = room.humans[1];
    seats.push({
      id: p1.id,
      socketId: p1.socketId,
      name: p1.name,
      avatar: p1.avatar,
      isAI: false,
      isReady: true,
      online: p1.online !== false,
      score: p1.score || 0,
      group: null
    });
  }

  room.seats = seats;
  room.balls = poolEngine.createInitialBalls();
  room.status = 'playing';
  room.currentTurnIndex = Math.random() < 0.5 ? 0 : 1;
  // 若 AI 模式优先让玩家开球更有参与感
  if (room.mode === 'ai') room.currentTurnIndex = 0;
  room.isBreakShot = true;
  room.ballInHand = true;
  room.lastFoulMsg = '';
  room.lastShotNotice = '🎱 新一局开球！开球手可拖动发球区母球并瞄准开球';
  room.winnerId = null;
  room.winnerName = null;
  room.winnerReason = '';
  room.lastWinCoins = 0;

  broadcastPoolState(roomId);
  schedulePoolAITurn(roomId);
}

function executePoolShot(roomId, seatIndex, rawShot) {
  const room = poolRooms[roomId];
  if (!room || room.status !== 'playing') return { ok: false, error: '当前不在击球阶段' };
  if (seatIndex !== room.currentTurnIndex) return { ok: false, error: '还没轮到你出杆哦~' };

  const shooter = room.seats[seatIndex];
  const angle = Number(rawShot && rawShot.angle);
  const power = Number(rawShot && rawShot.power);
  if (!Number.isFinite(angle) || !Number.isFinite(power)) {
    return { ok: false, error: '出杆参数异常' };
  }

  const shot = {
    angle,
    power: Math.max(0.06, Math.min(1, power)),
    spinY: Math.max(-1, Math.min(1, Number(rawShot && rawShot.spinY) || 0)),
    spinX: Math.max(-1, Math.min(1, Number(rawShot && rawShot.spinX) || 0))
  };

  const startBalls = poolEngine.cloneBalls(room.balls);
  const sim = poolEngine.simulateShot(startBalls, shot);
  const outcome = poolEngine.evaluateShotOutcome({
    balls: startBalls,
    currentTurnIndex: room.currentTurnIndex,
    seats: room.seats,
    isBreakShot: room.isBreakShot
  }, sim);

  const animScale = Math.max(0.08, Number(process.env.POOL_ANIM_SCALE) || 1);
  const stepMs = 1000 * poolEngine.FIXED_DT;
  const rawAnimMs = Math.max(240, Math.min(12000, Math.round(sim.steps * stepMs + 90)));
  const animMs = Math.round(rawAnimMs * animScale);

  room.status = 'animating';
  room.balls = outcome.finalBalls;

  io.to(poolChannel(roomId)).emit('pool_shot_played', {
    shooterId: shooter.id,
    shooterName: shooter.name,
    shot,
    startBalls,
    finalBalls: outcome.finalBalls,
    outcome,
    steps: sim.steps,
    estimatedDurationMs: animMs
  });

  if (room.animTimer) clearTimeout(room.animTimer);
  room.animTimer = setTimeout(() => {
    const cur = poolRooms[roomId];
    if (!cur || cur.status !== 'animating') return;
    cur.animTimer = null;

    if (outcome.assignedGroups && cur.seats.length >= 2) {
      cur.seats[0].group = outcome.assignedGroups[0];
      cur.seats[1].group = outcome.assignedGroups[1];
    }

    cur.isBreakShot = false;

    if (outcome.gameOver) {
      const winnerSeat = cur.seats[outcome.winnerIndex] || cur.seats[0];
      winnerSeat.score = (winnerSeat.score || 0) + 1;
      if (winnerSeat.isAI) {
        cur.aiScore = winnerSeat.score;
      } else {
        const hm = cur.humans.find(h => h.id === winnerSeat.id);
        if (hm) hm.score = winnerSeat.score;
      }

      cur.status = 'ended';
      cur.winnerId = winnerSeat.id;
      cur.winnerName = winnerSeat.name;
      cur.winnerReason = outcome.winReason || '完美清台获胜！';
      cur.lastFoulMsg = outcome.isFoul ? outcome.foulReason : '';
      cur.ballInHand = false;
      cur.humans.forEach(h => { h.isReady = false; });

      const rewardActor = winnerSeat.isAI ? cur.humans[0] : winnerSeat;
      cur.lastWinCoins = 25;
      if (rewardActor) {
        syncPetRewardIfOnline(
          roomId,
          25,
          rewardActor.name,
          rewardActor.avatar,
          `完成一局星际霓虹台球(${winnerSeat.name}获胜)`
        );
      }

      broadcastPoolState(roomId);
      return;
    }

    cur.status = 'playing';
    cur.currentTurnIndex = outcome.nextTurnIndex;
    cur.ballInHand = !!outcome.ballInHand;
    cur.lastFoulMsg = outcome.isFoul ? outcome.foulReason : '';

    const nextSeat = cur.seats[cur.currentTurnIndex];
    if (outcome.isFoul) {
      cur.lastShotNotice = `⚠️ ${shooter.name} ${outcome.foulReason}！轮到 ${nextSeat.name} 摆放自由球`;
    } else if (outcome.newlyAssigned) {
      const grpLabel = shooter.group === 'solids' ? '全色球(1-7)' : '花色球(9-15)';
      cur.lastShotNotice = `🎯 花色锁定：${shooter.name} 击打【${grpLabel}】，继续出杆！`;
    } else if (outcome.keepTurn) {
      cur.lastShotNotice = `🔥 好球进袋！${shooter.name} 继续连杆`;
    } else {
      cur.lastShotNotice = `🎱 轮到 ${nextSeat.name} 击球`;
    }

    broadcastPoolState(roomId);
    schedulePoolAITurn(roomId);
  }, animMs);

  return { ok: true };
}

function schedulePoolAITurn(roomId) {
  const room = poolRooms[roomId];
  if (!room || room.status !== 'playing') return;
  const seat = room.seats[room.currentTurnIndex];
  if (!seat || !seat.isAI) return;

  if (room.aiTimer) clearTimeout(room.aiTimer);
  const thinkDelay = Math.max(200, Math.round(650 * (Number(process.env.POOL_ANIM_SCALE) || 1)));
  room.aiTimer = setTimeout(() => {
    const cur = poolRooms[roomId];
    if (!cur || cur.status !== 'playing') return;
    const seatIdx = cur.currentTurnIndex;
    const aiSeat = cur.seats[seatIdx];
    if (!aiSeat || !aiSeat.isAI) return;

    // 若 AI 获得自由球，先选一处开阔点摆放母球
    if (cur.ballInHand) {
      const cue = cur.balls.find(b => b.id === 0);
      const pos = poolEngine.findSafeCuePosition(cur.balls, 260, 240, cur.isBreakShot);
      if (cue) {
        cue.pocketed = false;
        cue.x = pos.x;
        cue.y = pos.y;
      }
      cur.ballInHand = false;
      broadcastPoolState(roomId);
    }

    const aiShot = poolEngine.computeAIShot(cur.balls, aiSeat.group, cur.aiDifficulty, cur.isBreakShot);
    const quips = ['看本汪这杆走位！🐾', '稳稳瞄准袋口~ 🎱', '小比熊要发力啦！✨', '这个角度刚刚好！'];
    io.to(poolChannel(roomId)).emit('pool_reaction', {
      sender: aiSeat.name,
      avatar: aiSeat.avatar,
      isAI: true,
      emoji: '🎱',
      text: quips[Math.floor(Math.random() * quips.length)]
    });

    executePoolShot(roomId, seatIdx, aiShot);
  }, thinkDelay);
}

// ==================== 星际物件叠叠乐 // STACK_UNIT.06 房间与权威物理 ====================
const stackRooms = {};
const STACK_PUNISHMENTS = [
  '🎤 对着镜头清唱两句甜甜的情歌~',
  '🐱 学小比熊撒娇“汪呜~”连叫三声！',
  '💕 认真夸奖对方今天最可爱的三个地方！',
  '🫶 比心拍照发给对方保存一张专属表情包~',
  '🍫 下次见面必须投喂对方一颗小零食！',
  '💌 说一句只属于你们俩的土味情话~'
];

function createStackRoom(roomId) {
  return {
    id: roomId,
    mode: 'shared',         // 'shared' (轮流叠同一座塔) | 'race' (60秒双塔竞速)
    sharedRule: 'battle',   // 'battle' (谁塌谁输) | 'coop' (合作冲最高纪录)
    opponentType: 'pvp',    // 'pvp' (双人联机) | 'ai' (单人/对战AI小比熊)
    status: 'waiting',      // 'waiting' | 'playing' | 'ended'
    humans: [],             // { id, socketId, name, avatar, isReady, score, online }
    aiScore: 0,
    seats: [],
    bestCoopRecord: { count: 0, heightM: 0 },
    // 模式一（shared）权威状态
    phase: 'aiming',        // 'aiming' | 'dropping' | 'collapsing'
    turnIndex: 0,
    lastDropperIndex: 0,
    engine: null,
    bodies: [],
    uidCounter: 1,
    itemQueue: [],
    queueCursor: 0,
    currentItemId: 'cube',
    nextItemId: 'bichon',
    aimX: stackCatalog.PLATFORM_X,
    aimAngle: 0,
    metrics: { count: 0, heightPx: 0, heightM: 0, topY: stackCatalog.PLATFORM_TOP_Y, stability: 100, comOffset: 0 },
    // 模式二（race）状态
    raceSeed: 0,
    raceQueue: [],
    raceDuration: 60,
    raceRemaining: 60,
    raceStates: {},
    aiRaceEngine: null,
    aiRaceBodies: [],
    aiRaceUid: 1,
    aiRaceCursor: 0,
    aiRaceCollapsed: 0,
    // 结算状态
    winnerId: null,
    winnerName: null,
    endReason: '',
    isNewRecord: false,
    punishmentText: '',
    lastWinCoins: 0,
    // 定时器
    physicsInterval: null,
    collapseTimeout: null,
    aiTimer: null,
    raceInterval: null,
    aiRaceStepInterval: null,
    aiRaceDropTimer: null,
    cleanupTimer: null
  };
}

function getOrCreateStackRoom(roomId) {
  if (!stackRooms[roomId]) {
    stackRooms[roomId] = createStackRoom(roomId);
  }
  return stackRooms[roomId];
}

function clearStackTimers(room) {
  if (!room) return;
  if (room.physicsInterval) { clearInterval(room.physicsInterval); room.physicsInterval = null; }
  if (room.collapseTimeout) { clearTimeout(room.collapseTimeout); room.collapseTimeout = null; }
  if (room.aiTimer) { clearTimeout(room.aiTimer); room.aiTimer = null; }
  if (room.raceInterval) { clearInterval(room.raceInterval); room.raceInterval = null; }
  if (room.aiRaceStepInterval) { clearInterval(room.aiRaceStepInterval); room.aiRaceStepInterval = null; }
  if (room.aiRaceDropTimer) { clearTimeout(room.aiRaceDropTimer); room.aiRaceDropTimer = null; }
  if (room.cleanupTimer) { clearTimeout(room.cleanupTimer); room.cleanupTimer = null; }
}

function serializeStackBodies(bodies) {
  return (bodies || []).map(b => ({
    uid: b.uid,
    itemId: b.itemId,
    ownerIndex: b.ownerIndex || 0,
    x: Number(b.position.x.toFixed(1)),
    y: Number(b.position.y.toFixed(1)),
    a: Number(b.angle.toFixed(3))
  }));
}

function pickRandomStackItem(excludeId) {
  const pool = stackCatalog.ITEMS;
  for (let i = 0; i < 6; i++) {
    const it = pool[Math.floor(Math.random() * pool.length)];
    if (it.id !== excludeId) return it.id;
  }
  return pool[0].id;
}

function broadcastStackState(roomId) {
  const room = stackRooms[roomId];
  if (!room) return;

  const activeSeats = room.seats.length > 0 ? room.seats : room.humans;
  const publicSeats = activeSeats.map((s, idx) => ({
    idx,
    id: s.id,
    name: s.name,
    avatar: s.avatar,
    isAI: !!s.isAI,
    isReady: !!s.isReady,
    online: s.online !== false,
    score: s.isAI ? (room.aiScore || 0) : (s.score || 0)
  }));

  const payload = {
    roomId: room.id,
    mode: room.mode,
    sharedRule: room.sharedRule,
    opponentType: room.opponentType,
    status: room.status,
    seats: publicSeats,
    humanCount: room.humans.length,
    bestCoopRecord: room.bestCoopRecord,
    // 模式一数据
    phase: room.phase,
    turnIndex: room.turnIndex,
    turnId: activeSeats[room.turnIndex]?.id || null,
    currentItemId: room.currentItemId,
    nextItemId: room.nextItemId,
    aimX: room.aimX,
    aimAngle: room.aimAngle,
    metrics: room.metrics,
    bodies: room.mode === 'shared' ? serializeStackBodies(room.bodies) : [],
    // 模式二数据
    raceSeed: room.raceSeed,
    raceQueue: room.mode === 'race' ? room.raceQueue : [],
    raceDuration: room.raceDuration,
    raceRemaining: room.raceRemaining,
    raceStates: room.raceStates,
    // 结算
    winnerId: room.winnerId,
    winnerName: room.winnerName,
    endReason: room.endReason,
    isNewRecord: !!room.isNewRecord,
    punishmentText: room.punishmentText || '',
    lastWinCoins: room.lastWinCoins || 0
  };

  room.humans.forEach(h => {
    if (!h.socketId) return;
    io.to(h.socketId).emit('stack_state', {
      ...payload,
      myId: h.id
    });
  });
}

function startStackRound(roomId) {
  const room = stackRooms[roomId];
  if (!room) return;
  if (room.opponentType === 'ai' && room.humans.length < 1) return;
  if (room.opponentType === 'pvp' && room.humans.length < 2) return;

  clearStackTimers(room);

  const seats = [];
  const p0 = room.humans[0];
  seats.push({
    id: p0.id,
    socketId: p0.socketId,
    name: p0.name,
    avatar: p0.avatar,
    isAI: false,
    isReady: true,
    online: p0.online !== false,
    score: p0.score || 0
  });

  if (room.opponentType === 'ai') {
    seats.push({
      id: 'ai_bichon_stack',
      socketId: null,
      name: 'AI小比熊',
      avatar: '/images/space-pet/pet-idle.png',
      isAI: true,
      isReady: true,
      online: true,
      score: room.aiScore || 0
    });
  } else {
    const p1 = room.humans[1];
    seats.push({
      id: p1.id,
      socketId: p1.socketId,
      name: p1.name,
      avatar: p1.avatar,
      isAI: false,
      isReady: true,
      online: p1.online !== false,
      score: p1.score || 0
    });
  }

  room.seats = seats;
  room.status = 'playing';
  room.winnerId = null;
  room.winnerName = null;
  room.endReason = '';
  room.isNewRecord = false;
  room.punishmentText = '';
  room.lastWinCoins = 0;

  if (room.mode === 'shared') {
    room.engine = stackCatalog.createEngine(Matter);
    room.collisionHooked = false;
    Matter.World.add(room.engine.world, stackCatalog.createPlatformBody(Matter));
    room.bodies = [];
    room.uidCounter = 1;
    room.phase = 'aiming';
    room.turnIndex = 0;
    room.lastDropperIndex = 0;
    const starterPool = ['cube', 'beam', 'heart_crate', 'ufo', 'bichon'];
    room.currentItemId = starterPool[Math.floor(Math.random() * starterPool.length)];
    room.nextItemId = pickRandomStackItem(room.currentItemId);
    room.aimX = stackCatalog.PLATFORM_X;
    room.aimAngle = 0;
    room.metrics = stackCatalog.computeTowerMetrics(room.bodies, stackCatalog.PLATFORM_TOP_Y);

    broadcastStackState(roomId);
    scheduleStackSharedAI(roomId);
  } else {
    // 模式二：60秒双塔同时竞速
    const duration = Math.max(4, Number(process.env.STACK_RACE_SECONDS) || 60);
    room.raceDuration = duration;
    room.raceRemaining = duration;
    room.raceSeed = Math.floor(Math.random() * 900000) + 100000;
    room.raceQueue = stackCatalog.createSeededItemQueue(room.raceSeed, 80);
    room.raceStates = {};
    seats.forEach(s => {
      room.raceStates[s.id] = {
        heightM: 0,
        count: 0,
        stability: 100,
        collapsedCount: 0,
        bodies: []
      };
    });

    broadcastStackState(roomId);
    startStackRaceLoop(roomId);
  }
}

function finishSharedStackGame(roomId) {
  const room = stackRooms[roomId];
  if (!room || room.status !== 'playing') return;
  clearStackTimers(room);

  room.status = 'ended';
  room.phase = 'ended';
  room.humans.forEach(h => { h.isReady = false; });

  const dropper = room.seats[room.lastDropperIndex] || room.seats[0];
  const survivorIndex = 1 - room.lastDropperIndex;
  const survivor = room.seats[survivorIndex] || room.seats[0];

  // 计算塌方前成功站稳的最高有效件数（不包含引起塌方的最后一个）
  const steadyMetrics = stackCatalog.computeTowerMetrics(room.bodies, stackCatalog.PLATFORM_TOP_Y);

  if (room.sharedRule === 'coop') {
    const finalCount = Math.max(steadyMetrics.count, room.metrics.count || 0);
    const finalHeight = Math.max(steadyMetrics.heightM, room.metrics.heightM || 0);
    const prevBest = room.bestCoopRecord || { count: 0, heightM: 0 };
    if (finalHeight > prevBest.heightM || (finalHeight === prevBest.heightM && finalCount > prevBest.count)) {
      room.bestCoopRecord = { count: finalCount, heightM: finalHeight };
      room.isNewRecord = true;
    }
    room.winnerId = 'coop';
    room.winnerName = '双人合筑纪录';
    room.endReason = room.isNewRecord
      ? `🎉 刷新合筑新纪录！共稳固叠加 ${finalCount} 件 · 高度 ${finalHeight.toFixed(2)}m`
      : `🏗️ 本局合筑稳固 ${finalCount} 件 · 高度 ${finalHeight.toFixed(2)}m（最高纪录 ${room.bestCoopRecord.heightM.toFixed(2)}m）`;
    const coins = Math.min(50, Math.max(15, 15 + finalCount * 2));
    room.lastWinCoins = coins;
    const rewardActor = room.humans[0];
    if (rewardActor) {
      syncPetRewardIfOnline(roomId, coins, rewardActor.name, rewardActor.avatar, `完成一局星际叠叠乐合筑(${finalCount}层)`);
    }
  } else {
    // 对抗模式：导致塌方的玩家落败，对手获胜
    survivor.score = (survivor.score || 0) + 1;
    if (survivor.isAI) {
      room.aiScore = survivor.score;
    } else {
      const hm = room.humans.find(h => h.id === survivor.id);
      if (hm) hm.score = survivor.score;
    }
    room.winnerId = survivor.id;
    room.winnerName = survivor.name;
    room.endReason = `💥 ${dropper.name} 不慎触发塔身坍塌！${survivor.name} 稳健获胜（塔高 ${Math.max(steadyMetrics.heightM, room.metrics.heightM || 0).toFixed(2)}m）`;
    room.punishmentText = STACK_PUNISHMENTS[Math.floor(Math.random() * STACK_PUNISHMENTS.length)];
    room.lastWinCoins = 25;
    const rewardActor = survivor.isAI ? room.humans[0] : survivor;
    if (rewardActor) {
      syncPetRewardIfOnline(roomId, 25, rewardActor.name, rewardActor.avatar, `完成一局星际叠叠乐对抗(${survivor.name}获胜)`);
    }
  }

  broadcastStackState(roomId);
}

function executeSharedDrop(roomId, seatIndex, rawPayload) {
  const room = stackRooms[roomId];
  if (!room || room.status !== 'playing' || room.mode !== 'shared') {
    return { ok: false, error: '当前不在轮流叠塔阶段' };
  }
  if (room.phase !== 'aiming') {
    return { ok: false, error: '上一个物件还在下落稳定中，请稍候~' };
  }
  if (seatIndex !== room.turnIndex) {
    return { ok: false, error: '还没轮到你投放哦~' };
  }

  const rawX = Number(rawPayload && rawPayload.x);
  const rawAngle = Number(rawPayload && rawPayload.angle);
  const clampedX = Math.max(60, Math.min(stackCatalog.WORLD_W - 60, Number.isFinite(rawX) ? rawX : room.aimX));
  const clampedAngle = Number.isFinite(rawAngle) ? rawAngle : room.aimAngle;

  room.aimX = clampedX;
  room.aimAngle = clampedAngle;
  room.phase = 'dropping';
  room.lastDropperIndex = seatIndex;

  const topY = room.metrics ? room.metrics.topY : stackCatalog.PLATFORM_TOP_Y;
  const spawnY = Math.min(350, topY - 135);
  const body = stackCatalog.createMatterBody(Matter, room.currentItemId, clampedX, spawnY, clampedAngle);
  body.uid = room.uidCounter++;
  body.ownerIndex = seatIndex;
  body.hasCollided = false;
  if (!room.collisionHooked) {
    room.collisionHooked = true;
    Matter.Events.on(room.engine, 'collisionStart', (ev) => {
      for (const pair of ev.pairs) {
        if (pair.bodyA && pair.bodyA.parent) pair.bodyA.parent.hasCollided = true;
        if (pair.bodyB && pair.bodyB.parent) pair.bodyB.parent.hasCollided = true;
      }
    });
  }
  room.bodies.push(body);
  Matter.World.add(room.engine.world, body);

  io.to(stackChannel(roomId)).emit('stack_drop_start', {
    uid: body.uid,
    itemId: body.itemId,
    ownerIndex: seatIndex,
    x: clampedX,
    y: spawnY,
    angle: clampedAngle
  });

  if (room.physicsInterval) clearInterval(room.physicsInterval);
  let ticks = 0;
  let calmFrames = 0;

  room.physicsInterval = setInterval(() => {
    const cur = stackRooms[roomId];
    if (!cur || cur.status !== 'playing' || cur.mode !== 'shared') {
      clearInterval(room.physicsInterval);
      room.physicsInterval = null;
      return;
    }

    Matter.Engine.update(cur.engine, 1000 / 60);
    ticks++;

    // 检查是否有任何物件掉出悬浮平台深渊
    let collapsed = false;
    for (const b of cur.bodies) {
      if (b.position.y > stackCatalog.FALL_Y || Math.abs(b.position.x - stackCatalog.PLATFORM_X) > stackCatalog.FALL_MAX_DX) {
        collapsed = true;
        break;
      }
    }

    if (collapsed && cur.phase !== 'collapsing') {
      cur.phase = 'collapsing';
      io.to(stackChannel(roomId)).emit('stack_collapse', {
        dropperIndex: cur.lastDropperIndex,
        dropperName: cur.seats[cur.lastDropperIndex]?.name || '玩家'
      });
      if (cur.collapseTimeout) clearTimeout(cur.collapseTimeout);
      cur.collapseTimeout = setTimeout(() => {
        finishSharedStackGame(roomId);
      }, 900);
    }

    if (ticks % 2 === 0 || cur.phase === 'collapsing') {
      const m = stackCatalog.computeTowerMetrics(cur.bodies, stackCatalog.PLATFORM_TOP_Y);
      if (cur.phase !== 'collapsing') cur.metrics = m;
      io.to(stackChannel(roomId)).emit('stack_frame', {
        bodies: serializeStackBodies(cur.bodies),
        metrics: m,
        phase: cur.phase
      });
    }

    // 稳固检测（最少落下 40 帧且非塌方状态；最长 260 帧超时保护确保不卡死）
    if (cur.phase === 'dropping' && ticks >= 40) {
      let allCalm = true;
      for (const b of cur.bodies) {
        const spd = Math.hypot(b.velocity.x, b.velocity.y);
        if (spd > 0.24 || Math.abs(b.angularVelocity) > 0.022) {
          allCalm = false;
          break;
        }
      }
      if (allCalm) calmFrames++;
      else calmFrames = 0;

      if (calmFrames >= 24 || ticks >= 260) {
        clearInterval(cur.physicsInterval);
        cur.physicsInterval = null;

        // 抹平残余微小抖动并确保计入高度统计
        cur.bodies.forEach(b => {
          b.hasCollided = true;
          Matter.Body.setVelocity(b, { x: 0, y: 0 });
          Matter.Body.setAngularVelocity(b, 0);
        });

        cur.metrics = stackCatalog.computeTowerMetrics(cur.bodies, stackCatalog.PLATFORM_TOP_Y);
        if (cur.sharedRule === 'coop' && (cur.metrics.heightM > cur.bestCoopRecord.heightM || (cur.metrics.heightM === cur.bestCoopRecord.heightM && cur.metrics.count > cur.bestCoopRecord.count))) {
          cur.bestCoopRecord = { count: cur.metrics.count, heightM: cur.metrics.heightM };
        }

        cur.phase = 'aiming';
        cur.turnIndex = 1 - cur.turnIndex;
        cur.currentItemId = cur.nextItemId;
        cur.nextItemId = pickRandomStackItem(cur.currentItemId);
        cur.aimX = stackCatalog.PLATFORM_X;
        cur.aimAngle = 0;

        io.to(stackChannel(roomId)).emit('stack_settled', {
          metrics: cur.metrics,
          nextTurnIndex: cur.turnIndex
        });

        broadcastStackState(roomId);
        scheduleStackSharedAI(roomId);
      }
    }
  }, 16);

  return { ok: true };
}

function scheduleStackSharedAI(roomId) {
  const room = stackRooms[roomId];
  if (!room || room.status !== 'playing' || room.mode !== 'shared' || room.phase !== 'aiming') return;
  const seat = room.seats[room.turnIndex];
  if (!seat || !seat.isAI) return;

  if (room.aiTimer) clearTimeout(room.aiTimer);
  const scale = Math.max(0.15, Number(process.env.STACK_ANIM_SCALE) || 1);
  room.aiTimer = setTimeout(() => {
    const cur = stackRooms[roomId];
    if (!cur || cur.status !== 'playing' || cur.phase !== 'aiming') return;
    const seatIdx = cur.turnIndex;
    const aiSeat = cur.seats[seatIdx];
    if (!aiSeat || !aiSeat.isAI) return;

    // 计算当前塔顶刚体的 X 坐标作为智能瞄准基准
    let targetX = stackCatalog.PLATFORM_X;
    if (cur.bodies.length > 0) {
      let topBody = cur.bodies[0];
      for (const b of cur.bodies) {
        if (b.position.y < topBody.position.y) topBody = b;
      }
      targetX = topBody.position.x;
    }
    const jitter = (Math.random() - 0.5) * Math.min(26, 6 + cur.bodies.length * 1.6);
    const finalX = Math.max(95, Math.min(stackCatalog.WORLD_W - 95, targetX + jitter));
    const finalAngle = cur.currentItemId === 'beam' || cur.currentItemId === 'bone' ? 0 : (Math.random() - 0.5) * 0.08;

    cur.aimX = finalX;
    cur.aimAngle = finalAngle;
    io.to(stackChannel(roomId)).emit('stack_aim_sync', { x: finalX, angle: finalAngle, shooterId: aiSeat.id });

    if (Math.random() < 0.65) {
      const quips = ['小比熊屏住呼吸落块啦~ 🐾', '慢慢对齐重心…别晃呀！', '这下稳稳的！✨', '有点紧张了汪~ 😅'];
      io.to(stackChannel(roomId)).emit('stack_reaction', {
        sender: aiSeat.name,
        avatar: aiSeat.avatar,
        isAI: true,
        emoji: '🐶',
        text: quips[Math.floor(Math.random() * quips.length)]
      });
    }

    cur.aiTimer = setTimeout(() => {
      executeSharedDrop(roomId, seatIdx, { x: finalX, angle: finalAngle });
    }, Math.round(350 * scale));
  }, Math.round(720 * scale));
}

function startStackRaceLoop(roomId) {
  const room = stackRooms[roomId];
  if (!room || room.mode !== 'race') return;

  // 若选择对战 AI 小比熊，启动服务端真实 Matter 引擎模拟 AI 高塔
  if (room.opponentType === 'ai') {
    const aiSeat = room.seats[1];
    const resetAiRaceBoard = () => {
      room.aiRaceEngine = stackCatalog.createEngine(Matter);
      Matter.World.add(room.aiRaceEngine.world, stackCatalog.createPlatformBody(Matter));
      room.aiRaceBodies = [];
      room.aiRaceUid = 1;
    };
    resetAiRaceBoard();

    const dropNextAiBlock = () => {
      const cur = stackRooms[roomId];
      if (!cur || cur.status !== 'playing' || cur.mode !== 'race') return;
      const itemId = cur.raceQueue[cur.aiRaceCursor % cur.raceQueue.length] || 'cube';
      cur.aiRaceCursor++;
      const m = stackCatalog.computeTowerMetrics(cur.aiRaceBodies, stackCatalog.PLATFORM_TOP_Y);
      let baseX = stackCatalog.PLATFORM_X;
      if (cur.aiRaceBodies.length > 0) {
        let topB = cur.aiRaceBodies[0];
        for (const b of cur.aiRaceBodies) if (b.position.y < topB.position.y) topB = b;
        baseX = topB.position.x;
      }
      const dx = (Math.random() - 0.5) * Math.min(28, 7 + cur.aiRaceBodies.length * 1.9);
      const x = Math.max(95, Math.min(stackCatalog.WORLD_W - 95, baseX + dx));
      const y = Math.min(350, m.topY - 110);
      const b = stackCatalog.createMatterBody(Matter, itemId, x, y, 0);
      b.uid = cur.aiRaceUid++;
      b.ownerIndex = 1;
      cur.aiRaceBodies.push(b);
      Matter.World.add(cur.aiRaceEngine.world, b);

      const delay = Math.max(700, Math.round(1550 * (Number(process.env.STACK_ANIM_SCALE) || 1)));
      cur.aiRaceDropTimer = setTimeout(dropNextAiBlock, delay);
    };
    room.aiRaceDropTimer = setTimeout(dropNextAiBlock, 600);

    let aiTickCount = 0;
    room.aiRaceStepInterval = setInterval(() => {
      const cur = stackRooms[roomId];
      if (!cur || cur.status !== 'playing' || cur.mode !== 'race') {
        clearInterval(room.aiRaceStepInterval);
        room.aiRaceStepInterval = null;
        return;
      }
      Matter.Engine.update(cur.aiRaceEngine, 1000 / 30);
      aiTickCount++;

      // 检测 AI 塔是否塌方
      let collapsed = false;
      for (const b of cur.aiRaceBodies) {
        if (b.position.y > stackCatalog.FALL_Y || Math.abs(b.position.x - stackCatalog.PLATFORM_X) > stackCatalog.FALL_MAX_DX) {
          collapsed = true;
          break;
        }
      }
      if (collapsed) {
        cur.aiRaceCollapsed++;
        resetAiRaceBoard();
      }

      if (aiTickCount % 4 === 0 && aiSeat) {
        const m = stackCatalog.computeTowerMetrics(cur.aiRaceBodies, stackCatalog.PLATFORM_TOP_Y);
        const st = {
          heightM: m.heightM,
          count: m.count,
          stability: m.stability,
          collapsedCount: cur.aiRaceCollapsed,
          bodies: serializeStackBodies(cur.aiRaceBodies)
        };
        cur.raceStates[aiSeat.id] = st;
        io.to(stackChannel(roomId)).emit('stack_race_peer', {
          seatId: aiSeat.id,
          state: st
        });
      }
    }, 33);
  }

  room.raceInterval = setInterval(() => {
    const cur = stackRooms[roomId];
    if (!cur || cur.status !== 'playing' || cur.mode !== 'race') {
      clearInterval(room.raceInterval);
      room.raceInterval = null;
      return;
    }

    cur.raceRemaining = Math.max(0, cur.raceRemaining - 1);
    io.to(stackChannel(roomId)).emit('stack_race_tick', {
      remaining: cur.raceRemaining,
      duration: cur.raceDuration
    });

    if (cur.raceRemaining <= 0) {
      clearStackTimers(cur);
      cur.status = 'ended';
      cur.humans.forEach(h => { h.isReady = false; });

      const s0 = cur.seats[0];
      const s1 = cur.seats[1];
      const st0 = cur.raceStates[s0.id] || { heightM: 0, count: 0, collapsedCount: 0 };
      const st1 = cur.raceStates[s1.id] || { heightM: 0, count: 0, collapsedCount: 0 };

      let winner = null;
      if (st0.heightM > st1.heightM) winner = s0;
      else if (st1.heightM > st0.heightM) winner = s1;
      else if (st0.count > st1.count) winner = s0;
      else if (st1.count > st0.count) winner = s1;
      else if (st0.collapsedCount < st1.collapsedCount) winner = s0;
      else if (st1.collapsedCount < st0.collapsedCount) winner = s1;

      if (winner) {
        winner.score = (winner.score || 0) + 1;
        if (winner.isAI) cur.aiScore = winner.score;
        else {
          const hm = cur.humans.find(h => h.id === winner.id);
          if (hm) hm.score = winner.score;
        }
        cur.winnerId = winner.id;
        cur.winnerName = winner.name;
        cur.endReason = `⏱️ 时间到！${winner.name} 以 ${Math.max(st0.heightM, st1.heightM).toFixed(2)}m（${winner === s0 ? st0.count : st1.count}件）高塔赢得竞速！`;
        cur.punishmentText = STACK_PUNISHMENTS[Math.floor(Math.random() * STACK_PUNISHMENTS.length)];
      } else {
        cur.winnerId = 'tie';
        cur.winnerName = '默契平局';
        cur.endReason = `💞 太有默契啦！双方都叠到了 ${st0.heightM.toFixed(2)}m 高度，平分秋色！`;
      }

      cur.lastWinCoins = 25;
      const rewardActor = cur.humans[0];
      if (rewardActor) {
        syncPetRewardIfOnline(roomId, 25, rewardActor.name, rewardActor.avatar, `完成一局星际叠叠乐60秒竞速`);
      }

      broadcastStackState(roomId);
    }
  }, 1000);
}

// 房间状态数据 (你画我猜)
const rooms = {};

// 广播房间人员与状态信息
function broadcastRoomInfo(roomId) {
  const room = rooms[roomId];
  if (!room) return;

  io.to(drawChannel(roomId)).emit('room_info', {
    players: room.players.map((p, idx) => ({
      name: p.name,
      avatar: p.avatar || '🐱',
      isReady: !!p.isReady,
      score: p.score || 0,
      isDrawer: room.state !== 'lobby' && idx === room.currentDrawerIndex,
      preferredRole: p.preferredRole || null
    })),
    playerCount: room.players.length,
    state: room.state,
    gameStarted: !!room.gameStarted,
    isPaused: !!room.isPaused,
    currentDrawerIndex: room.currentDrawerIndex
  });
}

// 选词倒计时共用循环（提升至模块级，确保计时器回调与重连逻辑均可稳定调用）
function startWordPickCountdown(roomId) {
  const room = rooms[roomId];
  if (!room || room.state !== 'selecting_word') return;
  if (room.wordPickInterval) clearInterval(room.wordPickInterval);

  room.wordPickInterval = setInterval(() => {
    if (room.wordPickPaused) return;
    room.wordPickSeconds--;
    io.to(drawChannel(roomId)).emit('word_pick_tick', { seconds: room.wordPickSeconds });

    if (room.wordPickSeconds <= 0) {
      clearInterval(room.wordPickInterval);
      room.wordPickInterval = null;
      const defaultChoice = room.candidateWords[0];
      console.log(`[${roomId}] 选词超时，自动选择第 1 个词: 【${defaultChoice.word}】`);
      startDrawingPhase(roomId, defaultChoice);
    }
  }, 1000);
}

// 仲裁下一局画手
function resolveNextDrawer(roomId) {
  const room = rooms[roomId];
  if (!room || room.players.length < 2) return;

  const p0 = room.players[0];
  const p1 = room.players[1];
  const pref0 = p0?.preferredRole;
  const pref1 = p1?.preferredRole;

  if (pref0 === 'drawer' && pref1 !== 'drawer') {
    room.currentDrawerIndex = 0;
  } else if (pref1 === 'drawer' && pref0 !== 'drawer') {
    room.currentDrawerIndex = 1;
  } else if (pref0 === 'guesser' && pref1 !== 'guesser') {
    room.currentDrawerIndex = 1;
  } else if (pref1 === 'guesser' && pref0 !== 'guesser') {
    room.currentDrawerIndex = 0;
  } else {
    room.currentDrawerIndex = 1 - room.currentDrawerIndex;
  }

  if (p0) p0.preferredRole = null;
  if (p1) p1.preferredRole = null;
}

// 开始自主选词阶段 (4 选 1 + 换一批)
function startWordSelectionPhase(roomId) {
  const room = rooms[roomId];
  if (!room || room.players.length < 2) return;

  if (room.nextRoundTimeout) {
    clearTimeout(room.nextRoundTimeout);
    room.nextRoundTimeout = null;
  }
  if (room.timerInterval) {
    clearInterval(room.timerInterval);
    room.timerInterval = null;
  }
  if (room.wordPickInterval) {
    clearInterval(room.wordPickInterval);
    room.wordPickInterval = null;
  }

  room.state = 'selecting_word';
  room.isPaused = false;
  room.wordPickPaused = false;
  room.candidateWords = getCandidateWords(4, [], room.cloudCustomWords || []);
  room.wordPickSeconds = 15;
  room.hint1Revealed = false;
  room.hint2Revealed = false;

  const drawer = room.players[room.currentDrawerIndex];
  const guesser = room.players[1 - room.currentDrawerIndex];

  console.log(`[${roomId}] 画手 ${drawer.name} 挑选词汇，备选:`, room.candidateWords.map(c => c.word));

  io.to(drawer.socketId).emit('pick_word_turn', {
    candidates: room.candidateWords,
    duration: room.wordPickSeconds
  });

  io.to(guesser.socketId).emit('guesser_waiting_pick', {
    drawerName: drawer.name,
    drawerAvatar: drawer.avatar,
    duration: room.wordPickSeconds
  });

  broadcastRoomInfo(roomId);
  startWordPickCountdown(roomId);
}

// 正式进入作画与猜题阶段
function startDrawingPhase(roomId, wordObj) {
  const room = rooms[roomId];
  if (!room || room.players.length < 2) return;

  if (room.nextRoundTimeout) {
    clearTimeout(room.nextRoundTimeout);
    room.nextRoundTimeout = null;
  }

  room.currentWordObj = wordObj;
  room.state = 'playing';
  room.isPaused = false;
  room.wordPickPaused = false;
  room.drawHistory = [];
  room.timerSeconds = Math.max(2, Number(process.env.DRAW_ROUND_SECONDS) || 90);
  room.roundStartTime = Date.now();
  room.hint1Revealed = false;
  room.hint2Revealed = false;

  const drawer = room.players[room.currentDrawerIndex];
  const guesser = room.players[1 - room.currentDrawerIndex];

  io.to(drawer.socketId).emit('round_start', {
    isDrawer: true,
    word: wordObj.word,
    hint1: wordObj.hint1,
    hint2: wordObj.hint2,
    drawerName: drawer.name,
    drawerAvatar: drawer.avatar,
    guesserName: guesser.name,
    guesserAvatar: guesser.avatar
  });

  io.to(guesser.socketId).emit('round_start', {
    isDrawer: false,
    wordLength: wordObj.word.length,
    drawerName: drawer.name,
    drawerAvatar: drawer.avatar,
    guesserName: guesser.name,
    guesserAvatar: guesser.avatar
  });

  broadcastRoomInfo(roomId);
  startOrResumeGameTimer(roomId);
}

// 安全推进到下一局（手动点击“开始下一局”或倒计时自动触发共用，防重入）
function proceedToNextRound(roomId) {
  const room = rooms[roomId];
  if (!room || room.state !== 'round_end' || room.players.length < 2) return;

  if (room.nextRoundTimeout) {
    clearTimeout(room.nextRoundTimeout);
    room.nextRoundTimeout = null;
  }
  resolveNextDrawer(roomId);
  startWordSelectionPhase(roomId);
}

// 启动或恢复游戏倒计时
function startOrResumeGameTimer(roomId) {
  const room = rooms[roomId];
  if (!room || room.state !== 'playing' || !room.currentWordObj) return;

  if (room.timerInterval) clearInterval(room.timerInterval);

  room.timerInterval = setInterval(() => {
    room.timerSeconds--;
    io.to(drawChannel(roomId)).emit('timer_tick', { seconds: room.timerSeconds });

    // 剩余 60 秒触发第一提示
    if (room.timerSeconds === 60 && !room.hint1Revealed) {
      room.hint1Revealed = true;
      io.to(drawChannel(roomId)).emit('progressive_hint', {
        level: 1,
        hint: room.currentWordObj.hint1,
        msg: `💡 进阶提示 ①：【${room.currentWordObj.hint1}】`
      });
    }

    // 剩余 30 秒触发第二提示
    if (room.timerSeconds === 30 && !room.hint2Revealed) {
      room.hint2Revealed = true;
      io.to(drawChannel(roomId)).emit('progressive_hint', {
        level: 2,
        hint: room.currentWordObj.hint2,
        msg: `💡 进阶提示 ②：【${room.currentWordObj.hint2}】`
      });
    }

    // 倒计时结束，无人猜中
    if (room.timerSeconds <= 0) {
      clearInterval(room.timerInterval);
      room.timerInterval = null;
      room.state = 'round_end';
      room.isPaused = false;

      const drawer = room.players[room.currentDrawerIndex];
      const guesser = room.players[1 - room.currentDrawerIndex];
      const autoNextSeconds = Math.max(2, Number(process.env.DRAW_AUTO_NEXT_SECONDS) || 10);

      console.log(`[${roomId}] 本局超时未猜中，答案: 【${room.currentWordObj.word}】`);

      const timeoutPayload = {
        word: room.currentWordObj.word,
        hint1: room.currentWordObj.hint1,
        hint2: room.currentWordObj.hint2,
        drawerName: drawer ? drawer.name : '画手',
        drawerAvatar: drawer ? drawer.avatar : '🎨',
        guesserName: guesser ? guesser.name : '猜题人',
        guesserAvatar: guesser ? guesser.avatar : '🤔',
        autoNextSeconds
      };
      room.lastRoundResult = { event: 'round_timeout', payload: timeoutPayload };

      io.to(drawChannel(roomId)).emit('round_timeout', timeoutPayload);

      broadcastRoomInfo(roomId);

      if (room.nextRoundTimeout) clearTimeout(room.nextRoundTimeout);
      room.nextRoundTimeout = setTimeout(() => {
        proceedToNextRound(roomId);
      }, (autoNextSeconds + 0.5) * 1000);
    }
  }, 1000);
}

io.on('connection', (socket) => {
  let userRoom = null;
  let userName = null;
  let userAvatar = null;

  socket.on('join_room', ({ room, name, avatar }) => {
    const nextRoom = (room || 'sweet520').trim() || 'sweet520';
    if (userRoom && userRoom !== nextRoom) {
      socket.leave(drawChannel(userRoom));
    }
    userRoom = nextRoom;
    userName = (name || '神秘宝贝').trim() || '神秘宝贝';
    userAvatar = avatar || '🐱';

    socket.join(drawChannel(userRoom));

    if (!rooms[userRoom]) {
      rooms[userRoom] = {
        id: userRoom,
        players: [],
        currentDrawerIndex: 0,
        currentWordObj: null,
        candidateWords: [],
        cloudCustomWords: [],
        state: 'lobby', // 'lobby' | 'selecting_word' | 'playing' | 'round_end'
        gameStarted: false,
        isPaused: false,
        timerSeconds: 90,
        timerInterval: null,
        hint1Revealed: false,
        hint2Revealed: false,
        wordPickSeconds: 15,
        wordPickInterval: null,
        wordPickPaused: false,
        nextRoundTimeout: null,
        disconnectGraceTimer: null,
        roundStartTime: 0,
        drawHistory: []
      };
    }

    const currentRoom = rooms[userRoom];

    // 异步拉取云端投喂词库（避免 Render 重启丢失）
    petStore.getRoomMeta(userRoom).then(meta => {
      if (rooms[userRoom] && Array.isArray(meta.customWords)) {
        rooms[userRoom].cloudCustomWords = meta.customWords;
      }
    }).catch(() => {});

    // 检查是否已有同名玩家重连
    const existingIndex = currentRoom.players.findIndex(p => p.name === userName);
    if (existingIndex !== -1) {
      currentRoom.players[existingIndex].socketId = socket.id;
      currentRoom.players[existingIndex].avatar = userAvatar;
      currentRoom.players[existingIndex].online = true;
      console.log(`[${userRoom}] 玩家重连并更新 Socket: ${userName} -> ${socket.id}`);

      if (
        currentRoom.disconnectGraceTimer &&
        currentRoom.players.length >= 2 &&
        currentRoom.players.every(p => p.online !== false)
      ) {
        clearTimeout(currentRoom.disconnectGraceTimer);
        currentRoom.disconnectGraceTimer = null;
        io.to(drawChannel(userRoom)).emit('partner_reconnected', { name: userName });
      }
    } else {
      const newPlayer = {
        socketId: socket.id,
        name: userName,
        avatar: userAvatar,
        online: true,
        isReady: false,
        score: 0,
        preferredRole: null
      };
      if (currentRoom.players.length >= 2) {
        currentRoom.players[1] = newPlayer;
      } else {
        currentRoom.players.push(newPlayer);
      }
    }

    broadcastRoomInfo(userRoom);

    // 如果中途重连，立即补发当前阶段完整状态
    if (currentRoom.state === 'playing') {
      socket.emit('sync_canvas', currentRoom.drawHistory);
      const isDrawer = currentRoom.players[currentRoom.currentDrawerIndex]?.name === userName;
      if (currentRoom.currentWordObj) {
        socket.emit('rejoin_round', {
          isDrawer,
          word: isDrawer ? currentRoom.currentWordObj.word : null,
          wordLength: currentRoom.currentWordObj.word.length,
          hint1: currentRoom.hint1Revealed ? currentRoom.currentWordObj.hint1 : null,
          hint2: currentRoom.hint2Revealed ? currentRoom.currentWordObj.hint2 : null,
          hint1Revealed: !!currentRoom.hint1Revealed,
          hint2Revealed: !!currentRoom.hint2Revealed,
          drawerName: currentRoom.players[currentRoom.currentDrawerIndex]?.name,
          remainingSeconds: currentRoom.timerSeconds,
          isPaused: currentRoom.isPaused
        });
      }
    } else if (currentRoom.state === 'selecting_word' && currentRoom.players.length >= 2) {
      const drawer = currentRoom.players[currentRoom.currentDrawerIndex];
      const isDrawer = drawer && drawer.name === userName;
      if (isDrawer) {
        socket.emit('pick_word_turn', {
          candidates: currentRoom.candidateWords,
          duration: currentRoom.wordPickSeconds
        });
      } else {
        socket.emit('guesser_waiting_pick', {
          drawerName: drawer ? drawer.name : '画手',
          drawerAvatar: drawer ? drawer.avatar : '🎨',
          duration: currentRoom.wordPickSeconds
        });
      }
      if (currentRoom.wordPickPaused) {
        socket.emit('word_pick_paused', {
          paused: true,
          seconds: currentRoom.wordPickSeconds
        });
      }
    } else if (currentRoom.state === 'round_end' && currentRoom.players.length >= 2) {
      socket.emit('sync_canvas', currentRoom.drawHistory || []);
      if (currentRoom.lastRoundResult) {
        socket.emit(currentRoom.lastRoundResult.event, {
          ...currentRoom.lastRoundResult.payload,
          skipSaveGallery: true
        });
      }
      if (!currentRoom.nextRoundTimeout) {
        currentRoom.nextRoundTimeout = setTimeout(() => {
          proceedToNextRound(userRoom);
        }, 6500);
      }
    }
  });

  // 玩家准备 / 取消准备
  socket.on('toggle_ready', () => {
    if (!userRoom || !rooms[userRoom]) return;
    const room = rooms[userRoom];
    if (room.state !== 'lobby') return;

    const player = room.players.find(p => p.socketId === socket.id || p.name === userName);
    if (!player) return;

    player.isReady = !player.isReady;
    broadcastRoomInfo(userRoom);

    if (room.players.length >= 2 && room.players.every(p => p.isReady)) {
      room.gameStarted = true;
      startWordSelectionPhase(userRoom);
    }
  });

  // 暂停 / 恢复游戏功能（开启双人涂鸦模式）
  socket.on('toggle_pause', () => {
    if (!userRoom || !rooms[userRoom]) return;
    const room = rooms[userRoom];
    if (room.state !== 'playing') return;

    room.isPaused = !room.isPaused;
    console.log(`[${userRoom}] 玩家 ${userName} 切换暂停状态: ${room.isPaused ? '已暂停(双人涂鸦)' : '继续游戏'}`);

    if (room.isPaused) {
      if (room.timerInterval) {
        clearInterval(room.timerInterval);
        room.timerInterval = null;
      }
    } else {
      startOrResumeGameTimer(userRoom);
    }

    io.to(drawChannel(userRoom)).emit('pause_status_changed', {
      isPaused: room.isPaused,
      operator: userName
    });
  });

  // 下一局角色意向选择
  socket.on('set_role_preference', ({ role }) => {
    if (!userRoom || !rooms[userRoom]) return;
    const room = rooms[userRoom];
    const player = room.players.find(p => p.socketId === socket.id || p.name === userName);
    if (!player) return;

    player.preferredRole = role; // 'drawer' | 'guesser'
    console.log(`[${userRoom}] 玩家 ${player.name} 选择下一局意向: ${role}`);
    broadcastRoomInfo(userRoom);
  });

  // 结算弹窗手动点击“开始下一局”（猜中或未猜中均支持立即开局）
  socket.on('start_next_round', () => {
    if (!userRoom || !rooms[userRoom]) return;
    const room = rooms[userRoom];
    if (room.state !== 'round_end' || room.players.length < 2) return;
    console.log(`[${userRoom}] 玩家 ${userName} 点击立即开始下一局`);
    proceedToNextRound(userRoom);
  });

  // 画手点“自己出题”时暂停选词倒计时，防止打字超时被系统切词
  socket.on('pause_word_pick', () => {
    if (!userRoom || !rooms[userRoom]) return;
    const room = rooms[userRoom];
    if (room.state !== 'selecting_word') return;
    const drawer = room.players[room.currentDrawerIndex];
    if (!drawer || drawer.name !== userName) return;

    room.wordPickPaused = true;
    if (room.wordPickInterval) {
      clearInterval(room.wordPickInterval);
      room.wordPickInterval = null;
    }
    io.to(drawChannel(userRoom)).emit('word_pick_paused', {
      paused: true,
      seconds: room.wordPickSeconds
    });
  });

  // 画手点“返回词库选择”时恢复选词倒计时
  socket.on('resume_word_pick', () => {
    if (!userRoom || !rooms[userRoom]) return;
    const room = rooms[userRoom];
    if (room.state !== 'selecting_word') return;
    const drawer = room.players[room.currentDrawerIndex];
    if (!drawer || drawer.name !== userName) return;

    room.wordPickPaused = false;
    io.to(drawChannel(userRoom)).emit('word_pick_paused', {
      paused: false,
      seconds: room.wordPickSeconds
    });
    startWordPickCountdown(userRoom);
  });

  // 画手刷新候选词（换一批）
  socket.on('refresh_candidates', () => {
    if (!userRoom || !rooms[userRoom]) return;
    const room = rooms[userRoom];
    if (room.state !== 'selecting_word') return;

    const drawer = room.players[room.currentDrawerIndex];
    if (!drawer || drawer.name !== userName) return;

    const oldWords = room.candidateWords.map(c => c.word);
    room.candidateWords = getCandidateWords(4, oldWords, room.cloudCustomWords || []);

    console.log(`[${userRoom}] 画手 ${drawer.name} 刷新了候选词:`, room.candidateWords.map(c => c.word));

    socket.emit('pick_word_turn', {
      candidates: room.candidateWords,
      duration: room.wordPickSeconds
    });
  });

  // 画手选定某个词
  socket.on('choose_word', ({ word, hint1, hint2 }) => {
    if (!userRoom || !rooms[userRoom]) return;
    const room = rooms[userRoom];
    if (room.state !== 'selecting_word') return;

    const drawer = room.players[room.currentDrawerIndex];
    if (!drawer || drawer.name !== userName) return;

    const cleanWord = String(word || '').trim();
    if (!cleanWord) return;

    if (room.wordPickInterval) {
      clearInterval(room.wordPickInterval);
      room.wordPickInterval = null;
    }
    room.wordPickPaused = false;

    console.log(`[${userRoom}] 画手 ${drawer.name} 选中: 【${cleanWord}】`);
    startDrawingPhase(userRoom, { word: cleanWord, hint1, hint2 });
  });

  // 绘图同步：在暂停状态下开启【双人涂鸦】，任何一方均可画画！
  socket.on('draw_action', (data) => {
    if (!userRoom || !rooms[userRoom]) return;
    const room = rooms[userRoom];
    if (room.state !== 'playing') return;

    if (!room.isPaused) {
      const currentDrawer = room.players[room.currentDrawerIndex];
      if (!currentDrawer || currentDrawer.name !== userName) return;
    }

    if (data.type === 'clear') {
      room.drawHistory = [];
    } else {
      room.drawHistory.push(data);
    }

    socket.to(drawChannel(userRoom)).emit('draw_action', data);
  });

  // 撤销上一笔（从 drawHistory 末尾移除最后一笔 start~end）
  socket.on('undo_stroke', () => {
    if (!userRoom || !rooms[userRoom]) return;
    const room = rooms[userRoom];
    if (room.state !== 'playing' || room.drawHistory.length === 0) return;

    if (!room.isPaused) {
      const currentDrawer = room.players[room.currentDrawerIndex];
      if (!currentDrawer || currentDrawer.name !== userName) return;
    }

    let lastStartIdx = -1;
    for (let i = room.drawHistory.length - 1; i >= 0; i--) {
      if (room.drawHistory[i].type === 'start') {
        lastStartIdx = i;
        break;
      }
    }

    if (lastStartIdx !== -1) {
      room.drawHistory = room.drawHistory.slice(0, lastStartIdx);
    } else {
      room.drawHistory = [];
    }

    io.to(drawChannel(userRoom)).emit('sync_canvas', room.drawHistory);
  });

  // 猜答案
  socket.on('send_guess', ({ text }) => {
    if (!userRoom || !rooms[userRoom] || !text) return;
    const room = rooms[userRoom];
    if (room.state !== 'playing' || !room.currentWordObj) return;

    const guessText = text.trim();
    const currentGuesser = room.players[1 - room.currentDrawerIndex];
    const currentDrawer = room.players[room.currentDrawerIndex];

    const isGuesser = currentGuesser && currentGuesser.name === userName;

    if (isGuesser && guessText.toLowerCase() === room.currentWordObj.word.toLowerCase()) {
      if (room.timerInterval) clearInterval(room.timerInterval);
      room.timerInterval = null;
      room.state = 'round_end';
      room.isPaused = false;

      const elapsedSeconds = Math.max(1, Math.floor((Date.now() - room.roundStartTime) / 1000));

      currentGuesser.score = (currentGuesser.score || 0) + 3;
      currentDrawer.score = (currentDrawer.score || 0) + 2;

      console.log(`[${userRoom}] 猜中！${userName} 猜中【${room.currentWordObj.word}】，耗时 ${elapsedSeconds}s`);

      syncPetRewardIfOnline(
        userRoom,
        15,
        currentGuesser.name,
        currentGuesser.avatar,
        `你画我猜猜中【${room.currentWordObj.word}】`
      );

      const autoNextSeconds = Math.max(2, Number(process.env.DRAW_AUTO_NEXT_SECONDS) || 10);

      const winPayload = {
        word: room.currentWordObj.word,
        hint1: room.currentWordObj.hint1,
        hint2: room.currentWordObj.hint2,
        drawerName: currentDrawer.name,
        drawerAvatar: currentDrawer.avatar,
        guesserName: currentGuesser.name,
        guesserAvatar: currentGuesser.avatar,
        elapsedSeconds,
        petRewardCoins: 15,
        autoNextSeconds
      };
      room.lastRoundResult = { event: 'round_win', payload: winPayload };

      io.to(drawChannel(userRoom)).emit('round_win', winPayload);

      broadcastRoomInfo(userRoom);

      if (room.nextRoundTimeout) clearTimeout(room.nextRoundTimeout);
      room.nextRoundTimeout = setTimeout(() => {
        proceedToNextRound(userRoom);
      }, (autoNextSeconds + 0.5) * 1000);
    } else {
      io.to(drawChannel(userRoom)).emit('chat_message', {
        sender: userName,
        avatar: userAvatar,
        text: guessText,
        isGuesser
      });
    }
  });

  // 快捷表情与互动弹幕
  socket.on('send_reaction', ({ emoji, text }) => {
    if (!userRoom) return;
    io.to(drawChannel(userRoom)).emit('reaction_popup', {
      sender: userName,
      avatar: userAvatar,
      emoji: emoji || '❤️',
      text: text || ''
    });
  });

  // 添加自定义新词（同步存入云端 + 本地，重启不丢）
  socket.on('add_custom_word', async ({ word }) => {
    if (!userRoom) return;
    const cleanWord = String(word || '').trim();
    if (!cleanWord || cleanWord.length > 20) return;

    const localSuccess = addCustomWord(cleanWord);
    let cloudAdded = false;
    try {
      const cloudRes = await petStore.addCloudCustomWord(userRoom, cleanWord);
      cloudAdded = cloudRes.added;
      if (rooms[userRoom]) {
        rooms[userRoom].cloudCustomWords = cloudRes.customWords;
      }
    } catch (e) {}

    if (localSuccess || cloudAdded) {
      io.to(drawChannel(userRoom)).emit('custom_word_added', {
        adder: userName,
        word: cleanWord
      });
    }
  });

  // ==================== 五子棋 Socket 交互 ====================
  let userGomokuRoom = null;
  let userGomokuName = null;
  let userGomokuAvatar = null;

  socket.on('gomoku_join', ({ room, name, avatar }) => {
    const nextRoom = (room || 'sweet520').trim() || 'sweet520';
    if (userGomokuRoom && userGomokuRoom !== nextRoom) {
      socket.leave(gomokuChannel(userGomokuRoom));
    }
    userGomokuRoom = nextRoom;
    userGomokuName = (name || '对弈高手').trim() || '对弈高手';
    userGomokuAvatar = avatar || '🐱';

    socket.join(gomokuChannel(userGomokuRoom));

    if (!gomokuRooms[userGomokuRoom]) {
      gomokuRooms[userGomokuRoom] = {
        id: userGomokuRoom,
        players: [],
        board: Array(15).fill(null).map(() => Array(15).fill(0)),
        currentTurn: 'black',
        status: 'waiting', // 'waiting' | 'playing' | 'ended'
        history: [],
        lastMove: null,
        scores: { black: 0, white: 0 },
        winner: null,
        winnerName: null,
        winningLine: null,
        punishments: null
      };
    }

    const gRoom = gomokuRooms[userGomokuRoom];
    const existingIndex = gRoom.players.findIndex(p => p.name === userGomokuName);

    if (existingIndex !== -1) {
      gRoom.players[existingIndex].socketId = socket.id;
      gRoom.players[existingIndex].avatar = userGomokuAvatar;
      console.log(`[五子棋 ${userGomokuRoom}] 玩家重连: ${userGomokuName}`);
    } else {
      let assignedColor = 'black';
      if (gRoom.players.length === 1) {
        assignedColor = (gRoom.players[0].color === 'black' ? 'white' : 'black');
      } else if (gRoom.players.length >= 2) {
        assignedColor = 'spectator';
      }

      const newPlayer = {
        socketId: socket.id,
        name: userGomokuName,
        avatar: userGomokuAvatar,
        color: assignedColor,
        isReady: false,
        score: 0
      };

      if (gRoom.players.length >= 2) {
        gRoom.players[1] = newPlayer;
      } else {
        gRoom.players.push(newPlayer);
      }
    }

    broadcastGomokuState(userGomokuRoom);

    // 异步读取房间云端自定义惩罚转盘
    petStore.getRoomMeta(userGomokuRoom).then(meta => {
      if (gomokuRooms[userGomokuRoom] && Array.isArray(meta.gomokuPunishments)) {
        gomokuRooms[userGomokuRoom].punishments = meta.gomokuPunishments;
        broadcastGomokuState(userGomokuRoom);
      }
    }).catch(() => {});
  });

  socket.on('gomoku_ready', () => {
    if (!userGomokuRoom || !gomokuRooms[userGomokuRoom]) return;
    const gRoom = gomokuRooms[userGomokuRoom];
    const player = findGomokuPlayer(gRoom, socket.id, userGomokuName);
    if (!player || player.color === 'spectator') return;

    player.isReady = !player.isReady;

    if (gRoom.players.length >= 2 && gRoom.players[0].isReady && gRoom.players[1].isReady) {
      gRoom.board = Array(15).fill(null).map(() => Array(15).fill(0));
      gRoom.history = [];
      gRoom.lastMove = null;
      gRoom.winner = null;
      gRoom.winnerName = null;
      gRoom.winningLine = null;
      gRoom.currentTurn = 'black';
      gRoom.status = 'playing';

      io.to(gomokuChannel(userGomokuRoom)).emit('gomoku_game_start', {
        currentTurn: gRoom.currentTurn,
        players: gRoom.players
      });
    }

    broadcastGomokuState(userGomokuRoom);
  });

  socket.on('gomoku_move', ({ row, col }) => {
    if (!userGomokuRoom || !gomokuRooms[userGomokuRoom]) return;
    const gRoom = gomokuRooms[userGomokuRoom];
    if (gRoom.status !== 'playing') return;

    const player = findGomokuPlayer(gRoom, socket.id, userGomokuName);
    if (!player || player.color !== gRoom.currentTurn) return;

    if (row < 0 || row >= 15 || col < 0 || col >= 15) return;
    if (gRoom.board[row][col] !== 0) return;

    const colorCode = (gRoom.currentTurn === 'black' ? 1 : 2);
    gRoom.board[row][col] = colorCode;

    const moveRecord = { row, col, color: gRoom.currentTurn, player: player.name };
    gRoom.history.push(moveRecord);
    gRoom.lastMove = moveRecord;

    // 判定胜利
    const winResult = checkGomokuWin(gRoom.board, row, col, colorCode);
    if (winResult.win) {
      gRoom.status = 'ended';
      gRoom.winner = gRoom.currentTurn;
      gRoom.winnerName = player.name;
      gRoom.winningLine = winResult.line;
      player.score = (player.score || 0) + 1;
      gRoom.players.forEach(p => p.isReady = false);

      syncPetRewardIfOnline(
        userGomokuRoom,
        35,
        gRoom.winnerName,
        player.avatar,
        '五子棋对弈五连珠获胜'
      );

      broadcastGomokuState(userGomokuRoom);
      io.to(gomokuChannel(userGomokuRoom)).emit('gomoku_game_over', {
        winner: gRoom.winner,
        winnerName: gRoom.winnerName,
        winningLine: gRoom.winningLine,
        scores: gRoom.scores,
        board: gRoom.board,
        lastMove: gRoom.lastMove,
        petRewardCoins: 35
      });
      return;
    }

    // 棋盘已满判定平局
    if (gRoom.history.length >= 225) {
      gRoom.status = 'ended';
      gRoom.winner = 'draw';
      gRoom.winningLine = null;
      gRoom.players.forEach(p => p.isReady = false);

      broadcastGomokuState(userGomokuRoom);
      io.to(gomokuChannel(userGomokuRoom)).emit('gomoku_game_over', {
        winner: 'draw',
        scores: gRoom.scores,
        board: gRoom.board,
        lastMove: gRoom.lastMove
      });
      return;
    }

    // 切换回合
    gRoom.currentTurn = (gRoom.currentTurn === 'black' ? 'white' : 'black');
    io.to(gomokuChannel(userGomokuRoom)).emit('gomoku_move_made', {
      row,
      col,
      color: moveRecord.color,
      nextTurn: gRoom.currentTurn,
      lastMove: gRoom.lastMove
    });
    broadcastGomokuState(userGomokuRoom);
  });

  socket.on('gomoku_undo_request', () => {
    if (!userGomokuRoom || !gomokuRooms[userGomokuRoom]) return;
    const gRoom = gomokuRooms[userGomokuRoom];
    if (gRoom.status !== 'playing' || gRoom.history.length === 0) return;

    const player = findGomokuPlayer(gRoom, socket.id, userGomokuName);
    if (!player) return;

    const opponent = gRoom.players.find(p => p.name !== player.name);
    if (!opponent) return;

    io.to(opponent.socketId).emit('gomoku_undo_prompt', {
      requester: player.name
    });
  });

  socket.on('gomoku_undo_response', ({ accepted }) => {
    if (!userGomokuRoom || !gomokuRooms[userGomokuRoom]) return;
    const gRoom = gomokuRooms[userGomokuRoom];
    if (gRoom.status !== 'playing' || gRoom.history.length === 0) return;

    const responder = findGomokuPlayer(gRoom, socket.id, userGomokuName);
    const requester = responder
      ? gRoom.players.find(p => p.name !== responder.name)
      : gRoom.players.find(p => p.socketId !== socket.id);
    if (!requester) return;

    if (accepted) {
      if (gRoom.history.length > 0) {
        const last = gRoom.history.pop();
        gRoom.board[last.row][last.col] = 0;

        if (gRoom.currentTurn === requester.color && gRoom.history.length > 0) {
          const prev = gRoom.history.pop();
          gRoom.board[prev.row][prev.col] = 0;
        }

        gRoom.currentTurn = requester.color;
        gRoom.lastMove = gRoom.history[gRoom.history.length - 1] || null;

        io.to(gomokuChannel(userGomokuRoom)).emit('gomoku_undo_success', {
          board: gRoom.board,
          history: gRoom.history,
          currentTurn: gRoom.currentTurn,
          lastMove: gRoom.lastMove,
          msg: `🤝 对方同意了 ${requester.name} 的悔棋请求！`
        });
        broadcastGomokuState(userGomokuRoom);
      }
    } else {
      io.to(requester.socketId).emit('gomoku_undo_rejected', {
        msg: `对方没有同意悔棋哦～`
      });
    }
  });

  // 申请和棋与回应
  socket.on('gomoku_draw_request', () => {
    if (!userGomokuRoom || !gomokuRooms[userGomokuRoom]) return;
    const gRoom = gomokuRooms[userGomokuRoom];
    if (gRoom.status !== 'playing') return;

    const player = findGomokuPlayer(gRoom, socket.id, userGomokuName);
    if (!player) return;

    const opponent = gRoom.players.find(p => p.name !== player.name);
    if (!opponent) return;

    io.to(opponent.socketId).emit('gomoku_draw_prompt', {
      requester: player.name
    });
  });

  socket.on('gomoku_draw_response', ({ accepted }) => {
    if (!userGomokuRoom || !gomokuRooms[userGomokuRoom]) return;
    const gRoom = gomokuRooms[userGomokuRoom];
    if (gRoom.status !== 'playing') return;

    const responder = findGomokuPlayer(gRoom, socket.id, userGomokuName);
    const requester = responder
      ? gRoom.players.find(p => p.name !== responder.name)
      : gRoom.players.find(p => p.socketId !== socket.id);
    if (!requester) return;

    if (accepted) {
      gRoom.status = 'ended';
      gRoom.winner = 'draw';
      gRoom.winnerName = null;
      gRoom.winningLine = null;
      gRoom.players.forEach(p => p.isReady = false);

      syncPetRewardIfOnline(
        userGomokuRoom,
        20,
        responder ? responder.name : userGomokuName,
        responder ? responder.avatar : '🤝',
        '五子棋友好和棋'
      );

      broadcastGomokuState(userGomokuRoom);
      io.to(gomokuChannel(userGomokuRoom)).emit('gomoku_game_over', {
        winner: 'draw',
        isAgreedDraw: true,
        scores: gRoom.scores,
        board: gRoom.board,
        lastMove: gRoom.lastMove,
        petRewardCoins: 20
      });
    } else {
      io.to(requester.socketId).emit('gomoku_draw_rejected', {
        msg: '对方觉得还能再战，继续加油哦！💪'
      });
    }
  });

  socket.on('gomoku_surrender', () => {
    if (!userGomokuRoom || !gomokuRooms[userGomokuRoom]) return;
    const gRoom = gomokuRooms[userGomokuRoom];
    if (gRoom.status !== 'playing') return;

    const player = findGomokuPlayer(gRoom, socket.id, userGomokuName);
    if (!player) return;
    const opponent = gRoom.players.find(p => p.name !== player.name);
    if (!opponent) return;

    gRoom.status = 'ended';
    gRoom.winner = opponent.color;
    gRoom.winnerName = opponent.name;
    gRoom.winningLine = null;
    opponent.score = (opponent.score || 0) + 1;
    gRoom.players.forEach(p => p.isReady = false);

    syncPetRewardIfOnline(
      userGomokuRoom,
      35,
      gRoom.winnerName,
      opponent.avatar,
      '完成一局五子棋对弈'
    );

    broadcastGomokuState(userGomokuRoom);
    io.to(gomokuChannel(userGomokuRoom)).emit('gomoku_game_over', {
      winner: gRoom.winner,
      winnerName: gRoom.winnerName,
      surrenderedBy: player.name,
      scores: gRoom.scores,
      board: gRoom.board,
      lastMove: gRoom.lastMove,
      petRewardCoins: 35
    });
  });

  socket.on('gomoku_restart', () => {
    if (!userGomokuRoom || !gomokuRooms[userGomokuRoom]) return;
    const gRoom = gomokuRooms[userGomokuRoom];
    
    // 交换执黑执白（保留各自 player.score，broadcastGomokuState 会按新颜色自动重算双方总比分）
    if (gRoom.players.length >= 2) {
      const c0 = gRoom.players[0].color;
      gRoom.players[0].color = gRoom.players[1].color;
      gRoom.players[1].color = c0;
    }

    gRoom.board = Array(15).fill(null).map(() => Array(15).fill(0));
    gRoom.history = [];
    gRoom.lastMove = null;
    gRoom.winner = null;
    gRoom.winnerName = null;
    gRoom.winningLine = null;
    gRoom.currentTurn = 'black';
    gRoom.status = 'playing';
    gRoom.players.forEach(p => p.isReady = true);

    io.to(gomokuChannel(userGomokuRoom)).emit('gomoku_game_start', {
      currentTurn: gRoom.currentTurn,
      players: gRoom.players,
      msg: '🔄 棋局已重置，双方已交换黑白子！'
    });
    broadcastGomokuState(userGomokuRoom);
  });

  socket.on('gomoku_spin_punishment', (data) => {
    if (!userGomokuRoom) return;
    io.to(gomokuChannel(userGomokuRoom)).emit('gomoku_punishment_result', {
      targetIndex: data.targetIndex,
      punishment: data.punishment,
      spinner: userGomokuName
    });
  });

  // 自定义五子棋惩罚转盘内容并同步云端
  socket.on('gomoku_update_punishments', async ({ punishments }) => {
    if (!userGomokuRoom || !gomokuRooms[userGomokuRoom]) return;
    try {
      const savedList = await petStore.saveGomokuPunishments(userGomokuRoom, punishments);
      gomokuRooms[userGomokuRoom].punishments = savedList;
      io.to(gomokuChannel(userGomokuRoom)).emit('gomoku_punishments_updated', {
        punishments: savedList,
        operator: userGomokuName
      });
      broadcastGomokuState(userGomokuRoom);
    } catch (err) {
      socket.emit('gomoku_error', { msg: err.message || '保存转盘内容失败' });
    }
  });

  // ==================== 电子宠物（小比熊小窝）Socket 交互 ====================
  let userPetRoom = null;
  let userPetName = null;
  let userPetAvatar = null;

  socket.on('pet_join', async ({ room, name, avatar }) => {
    try {
      const nextRoom = (room || 'sweet520').trim() || 'sweet520';
      const nextName = (name || '神秘主人').trim() || '神秘主人';
      const nextAvatar = avatar || '🐱';

      // 若之前在同一 socket 换了房间，先从旧宠物房在线列表移除
      if (userPetRoom && userPetRoom !== nextRoom) {
        socket.leave(`pet:${userPetRoom}`);
        const prevMap = petOnlineUsers.get(userPetRoom);
        if (prevMap) {
          prevMap.delete(socket.id);
          io.to(`pet:${userPetRoom}`).emit('pet_online_update', {
            onlineUsers: getPetOnlineList(userPetRoom)
          });
        }
      }

      userPetRoom = nextRoom;
      userPetName = nextName;
      userPetAvatar = nextAvatar;

      socket.join(`pet:${userPetRoom}`);

      if (!petOnlineUsers.has(userPetRoom)) {
        petOnlineUsers.set(userPetRoom, new Map());
      }
      petOnlineUsers.get(userPetRoom).set(socket.id, {
        socketId: socket.id,
        name: userPetName,
        avatar: userPetAvatar
      });

      const initial = await petStore.getOrCreatePet(userPetRoom);
      // 自动执行今日首次探望打卡（当天已打过卡则不会重复发奖）
      const checkinRes = await petStore.performAction(
        userPetRoom,
        userPetName,
        userPetAvatar,
        'daily_checkin'
      );

      const finalPet = checkinRes.pet || initial.pet;
      const finalLogs = checkinRes.logs || initial.logs;
      broadcastPetState(userPetRoom, finalPet, finalLogs);

      if (checkinRes.feedback && checkinRes.feedback.awardedCoins > 0) {
        io.to(`pet:${userPetRoom}`).emit('pet_event', {
          ok: true,
          animation: 'reward',
          actorName: userPetName,
          message: checkinRes.feedback.message
        });
      }
    } catch (err) {
      console.error('进入宠物小窝失败:', err);
      socket.emit('pet_event', {
        ok: false,
        message: '小窝加载遇到一点网络波动，请稍后刷新试试~'
      });
    }
  });

  socket.on('pet_action', async ({ action, payload }) => {
    if (!userPetRoom || !action) return;
    try {
      const result = await petStore.performAction(
        userPetRoom,
        userPetName,
        userPetAvatar,
        action,
        payload || {}
      );

      if (!result.feedback.ok) {
        socket.emit('pet_event', {
          ok: false,
          animation: result.feedback.animation || null,
          actorName: userPetName,
          message: result.feedback.message
        });
        return;
      }

      broadcastPetState(userPetRoom, result.pet, result.logs);

      if (result.feedback.cooledDown) {
        // 摸头冷却内同步动画，只给操作者轻微文案反馈
        io.to(`pet:${userPetRoom}`).emit('pet_event', {
          ok: true,
          cooledDown: true,
          animation: result.feedback.animation,
          actorName: userPetName,
          message: result.feedback.message
        });
      } else {
        io.to(`pet:${userPetRoom}`).emit('pet_event', {
          ok: true,
          animation: result.feedback.animation,
          leveledUp: result.feedback.leveledUp,
          newLevel: result.feedback.newLevel,
          actorName: userPetName,
          message: result.feedback.message
        });
      }
    } catch (err) {
      console.error('宠物互动执行异常:', err);
      socket.emit('pet_event', {
        ok: false,
        message: '操作同步失败，请稍后重试~'
      });
    }
  });

  // ==================== 欢乐斗地主 Socket 交互 ====================
  let userDdzRoom = null;
  let userDdzName = null;
  let userDdzAvatar = null;

  socket.on('ddz_join', ({ room, name, avatar, voice }) => {
    const nextRoom = (room || 'sweet520').trim() || 'sweet520';
    if (userDdzRoom && userDdzRoom !== nextRoom) {
      socket.leave(ddzChannel(userDdzRoom));
    }
    userDdzRoom = nextRoom;
    userDdzName = (name || '牌神宝贝').trim().slice(0, 12) || '牌神宝贝';
    userDdzAvatar = avatar || '🐱';
    const cleanVoice = (voice === 'male' || voice === 'female') ? voice : null;

    socket.join(ddzChannel(userDdzRoom));

    if (!ddzRooms[userDdzRoom]) {
      ddzRooms[userDdzRoom] = createDdzRoom(userDdzRoom);
    }

    const dRoom = ddzRooms[userDdzRoom];
    if (dRoom.cleanupTimer) {
      clearTimeout(dRoom.cleanupTimer);
      dRoom.cleanupTimer = null;
    }

    const existingHuman = dRoom.humans.find(h => h.name === userDdzName);
    if (existingHuman) {
      existingHuman.socketId = socket.id;
      existingHuman.avatar = userDdzAvatar;
      existingHuman.online = true;
      if (cleanVoice) existingHuman.voice = cleanVoice;
      const seatMatch = dRoom.seats.find(s => s.id === existingHuman.id);
      if (seatMatch) {
        seatMatch.socketId = socket.id;
        seatMatch.avatar = userDdzAvatar;
        seatMatch.online = true;
        if (cleanVoice) seatMatch.voice = cleanVoice;
      }
      if (dRoom.status === 'playing' || dRoom.status === 'bidding') {
        io.to(ddzChannel(userDdzRoom)).emit('ddz_partner_status', {
          name: userDdzName,
          online: true
        });
      }
    } else {
      const humanId = `h_${userDdzName}`;
      const newHuman = {
        id: humanId,
        socketId: socket.id,
        name: userDdzName,
        avatar: userDdzAvatar,
        voice: cleanVoice || 'female',
        isReady: false,
        score: 0,
        online: true
      };
      if (dRoom.humans.length >= 2) {
        dRoom.humans[1] = newHuman;
      } else {
        dRoom.humans.push(newHuman);
      }
    }

    broadcastDdzState(userDdzRoom);
  });

  socket.on('ddz_set_voice', ({ voice }) => {
    if (!userDdzRoom || !ddzRooms[userDdzRoom]) return;
    if (voice !== 'female' && voice !== 'male') return;
    const dRoom = ddzRooms[userDdzRoom];
    const human = dRoom.humans.find(h => h.socketId === socket.id || h.name === userDdzName);
    if (human) human.voice = voice;
    const seatMatch = dRoom.seats.find(s => !s.isAI && (s.socketId === socket.id || s.name === userDdzName));
    if (seatMatch) seatMatch.voice = voice;
    broadcastDdzState(userDdzRoom);
  });

  socket.on('ddz_set_mode', ({ mode }) => {
    if (!userDdzRoom || !ddzRooms[userDdzRoom]) return;
    const dRoom = ddzRooms[userDdzRoom];
    if (dRoom.status !== 'waiting' && dRoom.status !== 'ended') return;
    if (mode !== 'duo' && mode !== 'trio_ai') return;

    dRoom.mode = mode;
    dRoom.humans.forEach(h => { h.isReady = false; });
    if (dRoom.status === 'ended') {
      clearDdzFinishTimer(dRoom);
      dRoom.status = 'waiting';
      dRoom.seats = [];
      dRoom.bottomCards = [];
      dRoom.finalPlay = null;
    }
    broadcastDdzState(userDdzRoom);
  });

  socket.on('ddz_ready', () => {
    if (!userDdzRoom || !ddzRooms[userDdzRoom]) return;
    const dRoom = ddzRooms[userDdzRoom];
    if (dRoom.status !== 'waiting' && dRoom.status !== 'ended') return;

    const human = dRoom.humans.find(h => h.socketId === socket.id || h.name === userDdzName);
    if (!human) return;
    human.isReady = !human.isReady;

    if (dRoom.humans.length >= 2 && dRoom.humans[0].isReady && dRoom.humans[1].isReady) {
      startDdzRound(userDdzRoom);
    } else {
      broadcastDdzState(userDdzRoom);
    }
  });

  socket.on('ddz_bid', ({ accept }) => {
    if (!userDdzRoom || !ddzRooms[userDdzRoom]) return;
    const dRoom = ddzRooms[userDdzRoom];
    const seatIdx = dRoom.seats.findIndex(s => !s.isAI && (s.socketId === socket.id || s.name === userDdzName));
    if (seatIdx === -1) return;
    handleDdzBid(userDdzRoom, seatIdx, Boolean(accept));
  });

  socket.on('ddz_play', ({ cardIds }) => {
    if (!userDdzRoom || !ddzRooms[userDdzRoom]) return;
    const dRoom = ddzRooms[userDdzRoom];
    const seatIdx = dRoom.seats.findIndex(s => !s.isAI && (s.socketId === socket.id || s.name === userDdzName));
    if (seatIdx === -1) return;
    const res = handleDdzPlay(userDdzRoom, seatIdx, cardIds);
    if (!res.ok) {
      socket.emit('ddz_error', { msg: res.error || '不能这样出牌哦~' });
    }
  });

  socket.on('ddz_pass', () => {
    if (!userDdzRoom || !ddzRooms[userDdzRoom]) return;
    const dRoom = ddzRooms[userDdzRoom];
    const seatIdx = dRoom.seats.findIndex(s => !s.isAI && (s.socketId === socket.id || s.name === userDdzName));
    if (seatIdx === -1) return;
    const res = handleDdzPass(userDdzRoom, seatIdx);
    if (!res.ok) {
      socket.emit('ddz_error', { msg: res.error || '暂时不能过牌哦~' });
    }
  });

  socket.on('ddz_reaction', ({ emoji, text }) => {
    if (!userDdzRoom || !ddzRooms[userDdzRoom]) return;
    io.to(ddzChannel(userDdzRoom)).emit('ddz_reaction', {
      sender: userDdzName || '牌友',
      avatar: userDdzAvatar || '🐱',
      isAI: false,
      emoji: String(emoji || '💕').slice(0, 8),
      text: String(text || '').slice(0, 24)
    });
  });

  socket.on('ddz_restart', () => {
    if (!userDdzRoom || !ddzRooms[userDdzRoom]) return;
    const dRoom = ddzRooms[userDdzRoom];
    if (dRoom.humans.length < 2) return;
    startDdzRound(userDdzRoom);
  });

  // ==================== 星际霓虹台球 Socket 交互 ====================
  let userPoolRoom = null;
  let userPoolName = null;
  let userPoolAvatar = null;

  socket.on('pool_join', ({ room, name, avatar }) => {
    const nextRoom = (room || 'sweet520').trim() || 'sweet520';
    const nextName = (name || '神秘球手').trim() || '神秘球手';
    const nextAvatar = avatar || '🐱';

    if (userPoolRoom && userPoolRoom !== nextRoom) {
      socket.leave(poolChannel(userPoolRoom));
    }

    userPoolRoom = nextRoom;
    userPoolName = nextName;
    userPoolAvatar = nextAvatar;
    socket.join(poolChannel(userPoolRoom));

    const pRoom = getOrCreatePoolRoom(userPoolRoom);
    if (pRoom.cleanupTimer) {
      clearTimeout(pRoom.cleanupTimer);
      pRoom.cleanupTimer = null;
    }

    const existingHuman = pRoom.humans.find(h => h.name === userPoolName);
    if (existingHuman) {
      existingHuman.socketId = socket.id;
      existingHuman.avatar = userPoolAvatar;
      existingHuman.online = true;
      const seatMatch = pRoom.seats.find(s => s.id === existingHuman.id);
      if (seatMatch) {
        seatMatch.socketId = socket.id;
        seatMatch.avatar = userPoolAvatar;
        seatMatch.online = true;
      }
      if (pRoom.status === 'playing' || pRoom.status === 'animating') {
        io.to(poolChannel(userPoolRoom)).emit('pool_partner_status', {
          name: userPoolName,
          online: true
        });
      }
    } else {
      const humanId = `pool_${userPoolName}`;
      const newHuman = {
        id: humanId,
        socketId: socket.id,
        name: userPoolName,
        avatar: userPoolAvatar,
        isReady: false,
        score: 0,
        online: true
      };
      if (pRoom.humans.length >= 2) {
        pRoom.humans[1] = newHuman;
      } else {
        pRoom.humans.push(newHuman);
      }
    }

    broadcastPoolState(userPoolRoom);
  });

  socket.on('pool_set_mode', ({ mode, aiDifficulty }) => {
    if (!userPoolRoom || !poolRooms[userPoolRoom]) return;
    const pRoom = poolRooms[userPoolRoom];
    if (pRoom.status !== 'waiting' && pRoom.status !== 'ended') return;

    if (mode === 'pvp' || mode === 'ai') {
      pRoom.mode = mode;
    }
    if (aiDifficulty === 'casual' || aiDifficulty === 'pro') {
      pRoom.aiDifficulty = aiDifficulty;
    }

    pRoom.humans.forEach(h => { h.isReady = false; });
    if (pRoom.status === 'ended') {
      clearPoolTimers(pRoom);
      pRoom.status = 'waiting';
      pRoom.seats = [];
      pRoom.balls = [];
    }
    broadcastPoolState(userPoolRoom);
  });

  socket.on('pool_ready', () => {
    if (!userPoolRoom || !poolRooms[userPoolRoom]) return;
    const pRoom = poolRooms[userPoolRoom];
    if (pRoom.status !== 'waiting' && pRoom.status !== 'ended') return;

    const human = pRoom.humans.find(h => h.socketId === socket.id || h.name === userPoolName);
    if (!human) return;

    if (pRoom.mode === 'ai') {
      human.isReady = true;
      startPoolRound(userPoolRoom);
      return;
    }

    human.isReady = !human.isReady;
    if (pRoom.humans.length >= 2 && pRoom.humans[0].isReady && pRoom.humans[1].isReady) {
      startPoolRound(userPoolRoom);
    } else {
      broadcastPoolState(userPoolRoom);
    }
  });

  socket.on('pool_aim', ({ angle, power, spinY, spinX, pulling }) => {
    if (!userPoolRoom || !poolRooms[userPoolRoom]) return;
    const pRoom = poolRooms[userPoolRoom];
    if (pRoom.status !== 'playing') return;
    const curSeat = pRoom.seats[pRoom.currentTurnIndex];
    if (!curSeat || curSeat.isAI || curSeat.name !== userPoolName) return;

    socket.to(poolChannel(userPoolRoom)).emit('pool_aim_sync', {
      shooterId: curSeat.id,
      angle: Number(angle) || 0,
      power: Math.max(0, Math.min(1, Number(power) || 0)),
      spinY: Math.max(-1, Math.min(1, Number(spinY) || 0)),
      spinX: Math.max(-1, Math.min(1, Number(spinX) || 0)),
      pulling: !!pulling
    });
  });

  socket.on('pool_place_cue', ({ x, y }) => {
    if (!userPoolRoom || !poolRooms[userPoolRoom]) return;
    const pRoom = poolRooms[userPoolRoom];
    if (pRoom.status !== 'playing' || !pRoom.ballInHand) return;
    const curSeat = pRoom.seats[pRoom.currentTurnIndex];
    if (!curSeat || curSeat.isAI || curSeat.name !== userPoolName) return;

    const safePos = poolEngine.findSafeCuePosition(pRoom.balls, Number(x), Number(y), pRoom.isBreakShot);
    const cue = pRoom.balls.find(b => b.id === 0);
    if (cue) {
      cue.pocketed = false;
      cue.x = safePos.x;
      cue.y = safePos.y;
      cue.vx = 0;
      cue.vy = 0;
    }
    broadcastPoolState(userPoolRoom);
  });

  socket.on('pool_shoot', (shotPayload) => {
    if (!userPoolRoom || !poolRooms[userPoolRoom]) return;
    const pRoom = poolRooms[userPoolRoom];
    const seatIdx = pRoom.seats.findIndex(s => !s.isAI && (s.socketId === socket.id || s.name === userPoolName));
    if (seatIdx === -1) return;

    const res = executePoolShot(userPoolRoom, seatIdx, shotPayload);
    if (!res.ok) {
      socket.emit('pool_error', { msg: res.error || '暂时不能出杆哦~' });
    }
  });

  socket.on('pool_reaction', ({ emoji, text }) => {
    if (!userPoolRoom || !poolRooms[userPoolRoom]) return;
    io.to(poolChannel(userPoolRoom)).emit('pool_reaction', {
      sender: userPoolName || '球友',
      avatar: userPoolAvatar || '🐱',
      isAI: false,
      emoji: String(emoji || '🎱').slice(0, 8),
      text: String(text || '').slice(0, 24)
    });
  });

  socket.on('pool_restart', () => {
    if (!userPoolRoom || !poolRooms[userPoolRoom]) return;
    const pRoom = poolRooms[userPoolRoom];
    if (pRoom.mode === 'ai' && pRoom.humans.length >= 1) {
      startPoolRound(userPoolRoom);
    } else if (pRoom.mode === 'pvp' && pRoom.humans.length >= 2) {
      startPoolRound(userPoolRoom);
    }
  });

  // ==================== 星际物件叠叠乐 Socket 交互 ====================
  let userStackRoom = null;
  let userStackName = null;
  let userStackAvatar = null;

  socket.on('stack_join', ({ room, name, avatar }) => {
    const nextRoom = (room || 'sweet520').trim() || 'sweet520';
    const nextName = (name || '神秘建筑师').trim() || '神秘建筑师';
    const nextAvatar = avatar || '🐱';

    if (userStackRoom && userStackRoom !== nextRoom) {
      socket.leave(stackChannel(userStackRoom));
    }

    userStackRoom = nextRoom;
    userStackName = nextName;
    userStackAvatar = nextAvatar;
    socket.join(stackChannel(userStackRoom));

    const sRoom = getOrCreateStackRoom(userStackRoom);
    if (sRoom.cleanupTimer) {
      clearTimeout(sRoom.cleanupTimer);
      sRoom.cleanupTimer = null;
    }

    const existingHuman = sRoom.humans.find(h => h.name === userStackName);
    if (existingHuman) {
      existingHuman.socketId = socket.id;
      existingHuman.avatar = userStackAvatar;
      existingHuman.online = true;
      const seatMatch = sRoom.seats.find(s => s.id === existingHuman.id);
      if (seatMatch) {
        seatMatch.socketId = socket.id;
        seatMatch.avatar = userStackAvatar;
        seatMatch.online = true;
      }
      if (sRoom.status === 'playing') {
        io.to(stackChannel(userStackRoom)).emit('stack_partner_status', {
          name: userStackName,
          online: true
        });
      }
    } else {
      const humanId = `stack_${userStackName}`;
      const newHuman = {
        id: humanId,
        socketId: socket.id,
        name: userStackName,
        avatar: userStackAvatar,
        isReady: false,
        score: 0,
        online: true
      };
      if (sRoom.humans.length >= 2) {
        sRoom.humans[1] = newHuman;
      } else {
        sRoom.humans.push(newHuman);
      }
    }

    broadcastStackState(userStackRoom);
  });

  socket.on('stack_set_mode', ({ mode, sharedRule, opponentType }) => {
    if (!userStackRoom || !stackRooms[userStackRoom]) return;
    const sRoom = stackRooms[userStackRoom];

    if (sRoom.status === 'playing' || sRoom.status === 'ended') {
      clearStackTimers(sRoom);
      sRoom.status = 'waiting';
      sRoom.phase = 'aiming';
      sRoom.seats = [];
      sRoom.bodies = [];
      sRoom.collisionHooked = false;
    }

    if (mode === 'shared' || mode === 'race') sRoom.mode = mode;
    if (sharedRule === 'battle' || sharedRule === 'coop') sRoom.sharedRule = sharedRule;
    if (opponentType === 'pvp' || opponentType === 'ai') sRoom.opponentType = opponentType;

    sRoom.humans.forEach(h => { h.isReady = false; });
    broadcastStackState(userStackRoom);
  });

  socket.on('stack_ready', () => {
    if (!userStackRoom || !stackRooms[userStackRoom]) return;
    const sRoom = stackRooms[userStackRoom];
    if (sRoom.status !== 'waiting' && sRoom.status !== 'ended') return;

    const human = sRoom.humans.find(h => h.socketId === socket.id || h.name === userStackName);
    if (!human) return;

    if (sRoom.opponentType === 'ai') {
      human.isReady = true;
      startStackRound(userStackRoom);
      return;
    }

    human.isReady = !human.isReady;
    if (sRoom.humans.length >= 2 && sRoom.humans[0].isReady && sRoom.humans[1].isReady) {
      startStackRound(userStackRoom);
    } else {
      broadcastStackState(userStackRoom);
    }
  });

  socket.on('stack_aim', ({ x, angle }) => {
    if (!userStackRoom || !stackRooms[userStackRoom]) return;
    const sRoom = stackRooms[userStackRoom];
    if (sRoom.status !== 'playing' || sRoom.mode !== 'shared' || sRoom.phase !== 'aiming') return;
    const curSeat = sRoom.seats[sRoom.turnIndex];
    if (!curSeat || curSeat.isAI || curSeat.name !== userStackName) return;

    const clampedX = Math.max(60, Math.min(stackCatalog.WORLD_W - 60, Number(x) || stackCatalog.PLATFORM_X));
    const clampedAngle = Number(angle) || 0;
    sRoom.aimX = clampedX;
    sRoom.aimAngle = clampedAngle;

    socket.to(stackChannel(userStackRoom)).emit('stack_aim_sync', {
      shooterId: curSeat.id,
      x: clampedX,
      angle: clampedAngle
    });
  });

  socket.on('stack_drop', (payload) => {
    if (!userStackRoom || !stackRooms[userStackRoom]) return;
    const sRoom = stackRooms[userStackRoom];
    const seatIdx = sRoom.seats.findIndex(s => !s.isAI && (s.socketId === socket.id || s.name === userStackName));
    if (seatIdx === -1) return;

    const res = executeSharedDrop(userStackRoom, seatIdx, payload);
    if (!res.ok) {
      socket.emit('stack_error', { msg: res.error || '暂时不能投放哦~' });
    }
  });

  socket.on('stack_race_sync', (statePayload) => {
    if (!userStackRoom || !stackRooms[userStackRoom]) return;
    const sRoom = stackRooms[userStackRoom];
    if (sRoom.status !== 'playing' || sRoom.mode !== 'race') return;
    const mySeat = sRoom.seats.find(s => !s.isAI && (s.socketId === socket.id || s.name === userStackName));
    if (!mySeat) return;

    const cleanState = {
      heightM: Math.max(0, Number(statePayload && statePayload.heightM) || 0),
      count: Math.max(0, Math.round(Number(statePayload && statePayload.count) || 0)),
      stability: Math.max(0, Math.min(100, Math.round(Number(statePayload && statePayload.stability) || 100))),
      collapsedCount: Math.max(0, Math.round(Number(statePayload && statePayload.collapsedCount) || 0)),
      bodies: Array.isArray(statePayload && statePayload.bodies) ? statePayload.bodies.slice(0, 80) : []
    };

    sRoom.raceStates[mySeat.id] = cleanState;
    socket.to(stackChannel(userStackRoom)).emit('stack_race_peer', {
      seatId: mySeat.id,
      state: cleanState
    });
  });

  socket.on('stack_reaction', ({ emoji, text }) => {
    if (!userStackRoom || !stackRooms[userStackRoom]) return;
    io.to(stackChannel(userStackRoom)).emit('stack_reaction', {
      sender: userStackName || '玩家',
      avatar: userStackAvatar || '🐱',
      isAI: false,
      emoji: String(emoji || '🧱').slice(0, 8),
      text: String(text || '').slice(0, 24)
    });
  });

  socket.on('stack_restart', () => {
    if (!userStackRoom || !stackRooms[userStackRoom]) return;
    const sRoom = stackRooms[userStackRoom];
    if (sRoom.opponentType === 'ai' && sRoom.humans.length >= 1) {
      startStackRound(userStackRoom);
    } else if (sRoom.opponentType === 'pvp' && sRoom.humans.length >= 2) {
      startStackRound(userStackRoom);
    }
  });

  // 断开连接
  socket.on('disconnect', () => {
    console.log(`玩家离开: ${userName || userGomokuName || userPetName || userDdzName || socket.id}`);
    if (userRoom && rooms[userRoom]) {
      const room = rooms[userRoom];
      const leaver = room.players.find(p => p.socketId === socket.id);

      // 如果该 socket.id 已被新连接替换（切后台/切网重连后旧连接延迟断开），绝不能误杀当前对局
      if (leaver) {
        if (room.state === 'lobby') {
          room.players = room.players.filter(p => p.socketId !== socket.id);
          room.players.forEach(p => { p.isReady = false; });
          broadcastRoomInfo(userRoom);
          if (room.players.length === 0) {
            delete rooms[userRoom];
          }
        } else {
          leaver.online = false;
          if (room.players.every(p => p.online === false)) {
            if (room.timerInterval) clearInterval(room.timerInterval);
            if (room.wordPickInterval) clearInterval(room.wordPickInterval);
            if (room.nextRoundTimeout) clearTimeout(room.nextRoundTimeout);
            if (room.disconnectGraceTimer) clearTimeout(room.disconnectGraceTimer);
            delete rooms[userRoom];
          } else {
            io.to(drawChannel(userRoom)).emit('partner_disconnected_temp', {
              name: leaver.name,
              graceSeconds: 20
            });
            if (room.disconnectGraceTimer) clearTimeout(room.disconnectGraceTimer);
            const disconnectedRoom = userRoom;
            const leaverName = leaver.name;
            room.disconnectGraceTimer = setTimeout(() => {
              const cur = rooms[disconnectedRoom];
              if (!cur) return;
              cur.disconnectGraceTimer = null;
              if (cur.players.every(p => p.online !== false)) return;

              cur.players = cur.players.filter(p => p.online !== false);
              if (cur.timerInterval) { clearInterval(cur.timerInterval); cur.timerInterval = null; }
              if (cur.wordPickInterval) { clearInterval(cur.wordPickInterval); cur.wordPickInterval = null; }
              if (cur.nextRoundTimeout) { clearTimeout(cur.nextRoundTimeout); cur.nextRoundTimeout = null; }
              cur.state = 'lobby';
              cur.gameStarted = false;
              cur.isPaused = false;
              cur.wordPickPaused = false;
              cur.players.forEach(p => { p.isReady = false; });

              io.to(drawChannel(disconnectedRoom)).emit('room_reset_lobby', {
                reason: `${leaverName} 暂时离开了房间，已回到准备大厅`
              });
              broadcastRoomInfo(disconnectedRoom);

              if (cur.players.length === 0) {
                delete rooms[disconnectedRoom];
              }
            }, 20000);
          }
        }
      }
    }

    if (userGomokuRoom && gomokuRooms[userGomokuRoom]) {
      const gRoom = gomokuRooms[userGomokuRoom];
      if (gRoom.players.some(p => p.socketId === socket.id)) {
        gRoom.players = gRoom.players.filter(p => p.socketId !== socket.id);
        broadcastGomokuState(userGomokuRoom);
        if (gRoom.players.length === 0) {
          delete gomokuRooms[userGomokuRoom];
        }
      }
    }

    if (userPetRoom && petOnlineUsers.has(userPetRoom)) {
      const roomMap = petOnlineUsers.get(userPetRoom);
      roomMap.delete(socket.id);
      if (roomMap.size === 0) {
        petOnlineUsers.delete(userPetRoom);
      } else {
        io.to(`pet:${userPetRoom}`).emit('pet_online_update', {
          onlineUsers: getPetOnlineList(userPetRoom)
        });
      }
    }

    if (userDdzRoom && ddzRooms[userDdzRoom]) {
      const dRoom = ddzRooms[userDdzRoom];
      const leaver = dRoom.humans.find(h => h.socketId === socket.id);
      if (leaver) {
        if (dRoom.status === 'waiting') {
          dRoom.humans = dRoom.humans.filter(h => h.socketId !== socket.id);
          dRoom.humans.forEach(h => { h.isReady = false; });
          broadcastDdzState(userDdzRoom);
          if (dRoom.humans.length === 0) {
            clearDdzAiTimer(dRoom);
            delete ddzRooms[userDdzRoom];
          }
        } else {
          leaver.online = false;
          const seatMatch = dRoom.seats.find(s => s.id === leaver.id);
          if (seatMatch) seatMatch.online = false;

          io.to(ddzChannel(userDdzRoom)).emit('ddz_partner_status', {
            name: leaver.name,
            online: false
          });
          broadcastDdzState(userDdzRoom);

          if (dRoom.humans.every(h => h.online === false)) {
            const roomKey = userDdzRoom;
            if (dRoom.cleanupTimer) clearTimeout(dRoom.cleanupTimer);
            dRoom.cleanupTimer = setTimeout(() => {
              const cur = ddzRooms[roomKey];
              if (cur && cur.humans.every(h => h.online === false)) {
                clearDdzAiTimer(cur);
                delete ddzRooms[roomKey];
              }
            }, 30000);
          }
        }
      }
    }

    if (userStackRoom && stackRooms[userStackRoom]) {
      const sRoom = stackRooms[userStackRoom];
      const leaver = sRoom.humans.find(h => h.socketId === socket.id);
      if (leaver) {
        if (sRoom.status === 'waiting') {
          sRoom.humans = sRoom.humans.filter(h => h.socketId !== socket.id);
          sRoom.humans.forEach(h => { h.isReady = false; });
          broadcastStackState(userStackRoom);
          if (sRoom.humans.length === 0) {
            clearStackTimers(sRoom);
            delete stackRooms[userStackRoom];
          }
        } else {
          leaver.online = false;
          const seatMatch = sRoom.seats.find(s => s.id === leaver.id);
          if (seatMatch) seatMatch.online = false;

          io.to(stackChannel(userStackRoom)).emit('stack_partner_status', {
            name: leaver.name,
            online: false
          });
          broadcastStackState(userStackRoom);

          if (sRoom.humans.every(h => h.online === false)) {
            const roomKey = userStackRoom;
            if (sRoom.cleanupTimer) clearTimeout(sRoom.cleanupTimer);
            sRoom.cleanupTimer = setTimeout(() => {
              const cur = stackRooms[roomKey];
              if (cur && cur.humans.every(h => h.online === false)) {
                clearStackTimers(cur);
                delete stackRooms[roomKey];
              }
            }, 30000);
          }
        }
      }
    }

    if (userPoolRoom && poolRooms[userPoolRoom]) {
      const pRoom = poolRooms[userPoolRoom];
      const leaver = pRoom.humans.find(h => h.socketId === socket.id);
      if (leaver) {
        if (pRoom.status === 'waiting') {
          pRoom.humans = pRoom.humans.filter(h => h.socketId !== socket.id);
          pRoom.humans.forEach(h => { h.isReady = false; });
          broadcastPoolState(userPoolRoom);
          if (pRoom.humans.length === 0) {
            clearPoolTimers(pRoom);
            delete poolRooms[userPoolRoom];
          }
        } else {
          leaver.online = false;
          const seatMatch = pRoom.seats.find(s => s.id === leaver.id);
          if (seatMatch) seatMatch.online = false;

          io.to(poolChannel(userPoolRoom)).emit('pool_partner_status', {
            name: leaver.name,
            online: false
          });
          broadcastPoolState(userPoolRoom);

          if (pRoom.humans.every(h => h.online === false)) {
            const roomKey = userPoolRoom;
            if (pRoom.cleanupTimer) clearTimeout(pRoom.cleanupTimer);
            pRoom.cleanupTimer = setTimeout(() => {
              const cur = poolRooms[roomKey];
              if (cur && cur.humans.every(h => h.online === false)) {
                clearPoolTimers(cur);
                delete poolRooms[roomKey];
              }
            }, 30000);
          }
        }
      }
    }
  });
});

server.listen(PORT, () => {
  console.log(`===============================================`);
  console.log(`💕 情侣你画我猜服务已启动!`);
  console.log(`🌐 本地访问地址: http://localhost:${PORT}`);
  console.log(`===============================================`);
});
