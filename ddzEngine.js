// 欢乐斗地主核心规则引擎 & 小比熊 AI 决策模块
// 支持模式：duo（1v1 欢乐二人让牌局，46张去3/4） & trio_ai（2人 + 小比熊AI三人经典局，54张）

const ddzSmart = require('./public/js/ddzSmart');

const SUITS = ['S', 'H', 'C', 'D']; // 黑桃、红桃、梅花、方块
const SUIT_WEIGHT = { J: 5, S: 4, H: 3, C: 2, D: 1 };

const RANK_LABELS = {
  3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10',
  11: 'J', 12: 'Q', 13: 'K', 14: 'A', 15: '2', 16: '小王', 17: '大王'
};

function sortCards(cards) {
  return [...cards].sort((a, b) => {
    if (b.rank !== a.rank) return b.rank - a.rank;
    return (SUIT_WEIGHT[b.suit] || 0) - (SUIT_WEIGHT[a.suit] || 0);
  });
}

function buildDeck(mode = 'duo') {
  const deck = [];
  const startRank = mode === 'duo' ? 5 : 3; // 二人斗地主去掉 3 和 4（共46张）
  for (let rank = startRank; rank <= 15; rank++) {
    for (const suit of SUITS) {
      deck.push({
        id: `${suit}_${rank}`,
        rank,
        suit,
        label: RANK_LABELS[rank]
      });
    }
  }
  deck.push({ id: 'J_16', rank: 16, suit: 'J', label: '小王' });
  deck.push({ id: 'J_17', rank: 17, suit: 'J', label: '大王' });

  // Fisher-Yates 洗牌
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function dealGame(mode = 'duo') {
  const deck = buildDeck(mode);
  if (mode === 'duo') {
    // 46 张：每人 17 张，底牌 3 张，暗弃废牌 9 张
    return {
      hands: [
        sortCards(deck.slice(0, 17)),
        sortCards(deck.slice(17, 34))
      ],
      bottomCards: sortCards(deck.slice(34, 37)),
      discardedCount: 9
    };
  }
  // trio_ai: 54 张：3人各 17 张，底牌 3 张
  return {
    hands: [
      sortCards(deck.slice(0, 17)),
      sortCards(deck.slice(17, 34)),
      sortCards(deck.slice(34, 51))
    ],
    bottomCards: sortCards(deck.slice(51, 54)),
    discardedCount: 0
  };
}

function getCountMap(cards) {
  const map = new Map();
  for (const c of cards) {
    map.set(c.rank, (map.get(c.rank) || 0) + 1);
  }
  return map;
}

function isConsecutive(sortedRanks) {
  if (sortedRanks.length === 0) return false;
  if (sortedRanks[sortedRanks.length - 1] > 14) return false; // 2 和王不能进顺/连对/飞机
  for (let i = 1; i < sortedRanks.length; i++) {
    if (sortedRanks[i] !== sortedRanks[i - 1] + 1) return false;
  }
  return true;
}

/**
 * 解析手牌牌型（完整支持 14 种斗地主牌型）
 * @returns {{ type: string, mainRank: number, length: number, label: string } | null}
 */
function analyzeCards(cards) {
  if (!Array.isArray(cards) || cards.length === 0) return null;
  const n = cards.length;
  const countMap = getCountMap(cards);
  const ranks = Array.from(countMap.keys()).sort((a, b) => a - b);
  const entries = Array.from(countMap.entries()).sort((a, b) => a[0] - b[0]);

  if (n === 1) {
    return { type: 'single', mainRank: ranks[0], length: 1, label: RANK_LABELS[ranks[0]] };
  }

  if (n === 2) {
    if (ranks.length === 2 && ranks[0] === 16 && ranks[1] === 17) {
      return { type: 'rocket', mainRank: 17, length: 2, label: '王炸！' };
    }
    if (ranks.length === 1) {
      return { type: 'pair', mainRank: ranks[0], length: 2, label: `对${RANK_LABELS[ranks[0]]}` };
    }
    return null;
  }

  if (n === 3) {
    if (ranks.length === 1) {
      return { type: 'triple', mainRank: ranks[0], length: 3, label: `三个${RANK_LABELS[ranks[0]]}` };
    }
    return null;
  }

  if (n === 4) {
    if (ranks.length === 1) {
      return { type: 'bomb', mainRank: ranks[0], length: 4, label: `炸弹 ${RANK_LABELS[ranks[0]]}` };
    }
    const tripleEntry = entries.find(([, cnt]) => cnt === 3);
    if (tripleEntry) {
      return { type: 'triple_one', mainRank: tripleEntry[0], length: 4, label: '三带一' };
    }
    return null;
  }

  if (n === 5) {
    const tripleEntry = entries.find(([, cnt]) => cnt === 3);
    const pairEntry = entries.find(([, cnt]) => cnt === 2);
    if (tripleEntry && pairEntry) {
      return { type: 'triple_pair', mainRank: tripleEntry[0], length: 5, label: '三带二' };
    }
  }

  // 顺子（>= 5张单顺）
  if (n >= 5 && entries.every(([, cnt]) => cnt === 1) && isConsecutive(ranks)) {
    return { type: 'straight', mainRank: ranks[0], length: n, label: `${n}张顺子` };
  }

  // 连对（>= 3对）
  if (n >= 6 && n % 2 === 0 && entries.every(([, cnt]) => cnt === 2) && isConsecutive(ranks)) {
    return { type: 'double_straight', mainRank: ranks[0], length: n / 2, label: `${n / 2}连对` };
  }

  // 飞机不带（>= 2连三）
  if (n >= 6 && n % 3 === 0 && entries.every(([, cnt]) => cnt === 3) && isConsecutive(ranks)) {
    return { type: 'airplane', mainRank: ranks[0], length: n / 3, label: '飞机' };
  }

  // 四带二单
  if (n === 6) {
    const quadEntry = entries.find(([, cnt]) => cnt === 4);
    if (quadEntry) {
      return { type: 'four_two_single', mainRank: quadEntry[0], length: 6, label: '四带二' };
    }
  }

  // 四带两对
  if (n === 8) {
    const quadEntries = entries.filter(([, cnt]) => cnt === 4);
    if (quadEntries.length >= 1) {
      for (let qi = quadEntries.length - 1; qi >= 0; qi--) {
        const qRank = quadEntries[qi][0];
        const remOk = entries.every(([r, cnt]) => {
          const left = r === qRank ? cnt - 4 : cnt;
          return left === 0 || left === 2 || left === 4;
        });
        if (remOk) {
          return { type: 'four_two_pair', mainRank: qRank, length: 8, label: '四带两对' };
        }
      }
    }
  }

  // 飞机带单翅膀（4*k 张，k >= 2，枚举所有 k 连三序列处理 333444555666 等边界）
  if (n >= 8 && n % 4 === 0) {
    const k = n / 4;
    const tripleRanks = entries
      .filter(([r, cnt]) => cnt >= 3 && r <= 14)
      .map(([r]) => r)
      .sort((a, b) => a - b);

    let bestStart = null;
    for (let i = 0; i <= tripleRanks.length - k; i++) {
      const slice = tripleRanks.slice(i, i + k);
      if (isConsecutive(slice)) {
        bestStart = slice[0];
      }
    }
    if (bestStart !== null) {
      return { type: 'airplane_single', mainRank: bestStart, length: k, label: '飞机带翅膀' };
    }
  }

  // 飞机带对翅膀（5*k 张，k >= 2）
  if (n >= 10 && n % 5 === 0) {
    const k = n / 5;
    const tripleRanks = entries
      .filter(([r, cnt]) => cnt >= 3 && r <= 14)
      .map(([r]) => r)
      .sort((a, b) => a - b);

    let bestStart = null;
    for (let i = 0; i <= tripleRanks.length - k; i++) {
      const slice = tripleRanks.slice(i, i + k);
      if (!isConsecutive(slice)) continue;
      const bodySet = new Set(slice);
      const allWingsArePairs = entries.every(([r, cnt]) => {
        const left = bodySet.has(r) ? cnt - 3 : cnt;
        return left >= 0 && left % 2 === 0;
      });
      if (allWingsArePairs) {
        bestStart = slice[0];
      }
    }
    if (bestStart !== null) {
      return { type: 'airplane_pair', mainRank: bestStart, length: k, label: '飞机带对' };
    }
  }

  return null;
}

/**
 * 校验 nextPattern 是否能大过 prevPattern
 */
function canBeat(nextPattern, prevPattern) {
  if (!nextPattern) return false;
  if (!prevPattern) return true;
  if (nextPattern.type === 'rocket') return true;
  if (prevPattern.type === 'rocket') return false;
  if (nextPattern.type === 'bomb') {
    if (prevPattern.type !== 'bomb') return true;
    return nextPattern.mainRank > prevPattern.mainRank;
  }
  if (prevPattern.type === 'bomb') return false;
  return (
    nextPattern.type === prevPattern.type &&
    nextPattern.length === prevPattern.length &&
    nextPattern.mainRank > prevPattern.mainRank
  );
}

/**
 * 从手牌中查找智能排序后的可出牌提示（复用共享 DdzSmart 引擎）
 * @returns {Array<Array<object>>}
 */
function findPlayableHints(hand, prevPattern, context = {}) {
  const smartRes = ddzSmart.getSmartHints(hand, prevPattern, context);
  return smartRes.hints.map(item => item.cards);
}

/**
 * 小比熊 AI 叫/抢地主决策
 */
function decideAIBid(hand, isRobPhase = false) {
  const map = getCountMap(hand);
  let score = 0;
  if (map.has(17)) score += 4;
  if (map.has(16)) score += 3;
  score += (map.get(15) || 0) * 2;
  score += (map.get(14) || 0) * 1;
  for (const [, cnt] of map.entries()) {
    if (cnt === 4) score += 4;
  }
  const threshold = isRobPhase ? 8 : 6;
  return score >= threshold;
}

/**
 * 小比熊 AI 出牌决策（含最优拆牌、报单拦截、队友配合与萌趣台词）
 */
function decideAIPlay(hand, prevPattern, context = {}) {
  const {
    mode = 'trio_ai',
    playerRole = 'farmer',
    lastPlayerRole = null,
    lastPlayerHandCount = 17,
    enemyMinHandCount = 17,
    letCards = 0
  } = context;

  const smartCtx = {
    mode,
    myRole: context.myRole || playerRole,
    lastPlayerRole,
    letCards: Number(letCards) || 0,
    lastPlayerEffectiveCards: Number.isFinite(Number(context.lastPlayerEffectiveCards))
      ? Number(context.lastPlayerEffectiveCards)
      : Number(lastPlayerHandCount) || 17,
    enemyMinEffectiveCards: Number.isFinite(Number(context.enemyMinEffectiveCards))
      ? Number(context.enemyMinEffectiveCards)
      : Number(enemyMinHandCount) || 17
  };

  // 如果能一把清空手牌直接获胜，立刻全出
  const whole = analyzeCards(hand);
  if (whole && canBeat(whole, prevPattern)) {
    return {
      cards: sortCards(hand),
      pattern: whole,
      quip: '汪呜！小比熊一口气出完赢啦~ 🎉🐾'
    };
  }

  const smart = ddzSmart.getSmartHints(hand, prevPattern, smartCtx);
  const hints = smart.hints || [];

  if (!prevPattern) {
    if (hints.length === 0) {
      return { cards: null, pattern: null, quip: '小比熊先想想~ 🐾' };
    }
    const chosenItem = hints[0];
    const pat = chosenItem.pattern;
    let quip = '汪~ 看小比熊先出这手牌！🐾';
    if (pat.type === 'straight' || pat.type === 'double_straight') {
      quip = `哇哦~ 看我的${pat.label}！✨🐶`;
    } else if (pat.type.startsWith('airplane')) {
      quip = '小比熊开飞机啦！起飞~ ✈️🐾';
    } else if (chosenItem.isTwoTurnWin) {
      quip = '哼哼，小比熊准备收尾啦~ 🏆🐶';
    }
    return { cards: chosenItem.cards, pattern: pat, quip };
  }

  // 跟牌阶段
  if (hints.length === 0) {
    return { cards: null, pattern: null, quip: '要不起呀，小比熊先过咯~ 🥺' };
  }

  // 队友配合意识（当 3 人局 AI 与上家都是农民时）
  if (smart.recommendPass) {
    return { cards: null, pattern: null, quip: '好牌！小比熊过，队友继续冲呀~ 💪🐾' };
  }

  const best = hints[0];
  const isBomb = best.pattern.type === 'bomb' || best.pattern.type === 'rocket';
  if (!isBomb || best.isInstantWin || best.isTwoTurnWin) {
    const quip = best.pattern.mainRank >= 15
      ? '哼哼，小比熊掏出大牌压住！🐶'
      : '接招吧~ 汪！🐾';
    return { cards: best.cards, pattern: best.pattern, quip };
  }

  // 仅剩炸弹或王炸可用时，判断敌人是否危险
  if (
    smartCtx.enemyMinEffectiveCards <= 5 ||
    hand.length <= 6 ||
    prevPattern.mainRank >= 14 ||
    prevPattern.type === 'bomb'
  ) {
    return {
      cards: best.cards,
      pattern: best.pattern,
      quip: best.pattern.type === 'rocket'
        ? '终极王炸！！小心毛发飞起来！🚀💣'
        : '看我的炸弹！！💣🐶'
    };
  }

  return { cards: null, pattern: null, quip: '小比熊先留一手，过~ 🐾' };
}

module.exports = {
  RANK_LABELS,
  sortCards,
  dealGame,
  analyzeCards,
  canBeat,
  findPlayableHints,
  decideAIBid,
  decideAIPlay
};
