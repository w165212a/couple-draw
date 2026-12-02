// 欢乐斗地主核心规则引擎 & 小比熊 AI 决策模块
// 支持模式：duo（1v1 欢乐二人让牌局，46张去3/4） & trio_ai（2人 + 小比熊AI三人经典局，54张）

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

function groupByRankAsc(hand) {
  const map = new Map();
  const sortedAsc = [...hand].sort((a, b) => a.rank - b.rank || (SUIT_WEIGHT[a.suit] || 0) - (SUIT_WEIGHT[b.suit] || 0));
  for (const c of sortedAsc) {
    if (!map.has(c.rank)) map.set(c.rank, []);
    map.get(c.rank).push(c);
  }
  return map;
}

function takeKickers(map, excludeRanks, needSingles) {
  const picked = [];
  // 先从单张中拿，再从对子中拆（尽量不拆三张、炸弹、王）
  for (const maxGroupSize of [1, 2, 3]) {
    for (const [r, arr] of map.entries()) {
      if (excludeRanks.has(r) || r >= 16) continue;
      if (arr.length === maxGroupSize) {
        for (const c of arr) {
          picked.push(c);
          if (picked.length === needSingles) return picked;
        }
      }
    }
  }
  // 实在不够，允许拿王（不拆双王同时拿，或最后补）
  for (const [r, arr] of map.entries()) {
    if (excludeRanks.has(r)) continue;
    for (const c of arr) {
      if (!picked.includes(c)) {
        picked.push(c);
        if (picked.length === needSingles) return picked;
      }
    }
  }
  return picked.length === needSingles ? picked : null;
}

function takePairKickers(map, excludeRanks, needPairs) {
  const pairs = [];
  for (const exactSize of [2, 3]) {
    for (const [r, arr] of map.entries()) {
      if (excludeRanks.has(r) || r >= 16) continue;
      if (arr.length === exactSize) {
        pairs.push(arr.slice(0, 2));
        if (pairs.length === needPairs) return pairs.flat();
      }
    }
  }
  return null;
}

/**
 * 从手牌中查找所有合法的可出牌提示（按从小到大、尽量不拆炸弹排序）
 * @returns {Array<Array<object>>}
 */
function findPlayableHints(hand, prevPattern) {
  if (!Array.isArray(hand) || hand.length === 0) return [];
  const map = groupByRankAsc(hand);
  const ranks = Array.from(map.keys()).sort((a, b) => a - b);
  const results = [];
  const seenKeys = new Set();

  const pushUnique = (cards) => {
    if (!cards || cards.length === 0) return;
    const sorted = sortCards(cards);
    const key = sorted.map(c => c.id).join(',');
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      results.push(sorted);
    }
  };

  const bombRankSet = new Set(ranks.filter(r => map.get(r).length === 4));
  const hasRocket = map.has(16) && map.has(17);

  // 如果整手正好是一手合法大过对方的牌，最优先放入提示备选
  const wholePattern = analyzeCards(hand);
  if (wholePattern && canBeat(wholePattern, prevPattern)) {
    pushUnique(hand);
  }

  if (!prevPattern) {
    // 自由出牌：收集从长顺/飞机/连对/三带到单对单张的温和提示
    // 1. 尝试找顺子（优先找 >= 5 的最实惠顺子）
    const singleCandidates = ranks.filter(r => r <= 14 && !bombRankSet.has(r));
    for (let i = 0; i < singleCandidates.length; i++) {
      const seq = [map.get(singleCandidates[i])[0]];
      for (let j = i + 1; j < singleCandidates.length; j++) {
        if (singleCandidates[j] === singleCandidates[j - 1] + 1) {
          seq.push(map.get(singleCandidates[j])[0]);
          if (seq.length >= 5) pushUnique([...seq]);
        } else {
          break;
        }
      }
    }

    // 2. 三张 & 三带
    for (const r of ranks) {
      const arr = map.get(r);
      if (arr.length === 3) {
        const ex = new Set([r]);
        const p1 = takeKickers(map, ex, 1);
        if (p1) pushUnique([...arr, ...p1]);
        const p2 = takePairKickers(map, ex, 1);
        if (p2) pushUnique([...arr, ...p2]);
        pushUnique(arr);
      }
    }

    // 3. 纯对子（小到大）
    for (const r of ranks) {
      const arr = map.get(r);
      if (arr.length === 2) pushUnique(arr);
    }

    // 4. 单张（小到大，不含双王拆开优先）
    for (const r of ranks) {
      const arr = map.get(r);
      if (arr.length === 1 && !(hasRocket && r >= 16)) {
        pushUnique([arr[0]]);
      }
    }

    // 兜底任何第一张或炸弹
    if (results.length === 0) {
      for (const r of ranks) {
        pushUnique(map.get(r));
      }
    }
    return results;
  }

  const pType = prevPattern.type;
  const pRank = prevPattern.mainRank;
  const pLen = prevPattern.length;

  // 同牌型压制搜索（先按不拆大牌组，再允许适度拆牌）
  if (pType === 'single') {
    for (const exact of [1, 2, 3]) {
      for (const r of ranks) {
        if (r > pRank && !bombRankSet.has(r) && map.get(r).length === exact) {
          if (hasRocket && r >= 16) continue;
          pushUnique([map.get(r)[0]]);
        }
      }
    }
    // 补上王（如果能单出）
    for (const r of [16, 17]) {
      if (r > pRank && map.has(r)) pushUnique([map.get(r)[0]]);
    }
  } else if (pType === 'pair') {
    for (const exact of [2, 3]) {
      for (const r of ranks) {
        if (r > pRank && !bombRankSet.has(r) && map.get(r).length === exact) {
          pushUnique(map.get(r).slice(0, 2));
        }
      }
    }
  } else if (pType === 'triple') {
    for (const r of ranks) {
      if (r > pRank && !bombRankSet.has(r) && map.get(r).length === 3) {
        pushUnique(map.get(r).slice(0, 3));
      }
    }
  } else if (pType === 'triple_one') {
    for (const r of ranks) {
      if (r > pRank && !bombRankSet.has(r) && map.get(r).length === 3) {
        const kick = takeKickers(map, new Set([r]), 1);
        if (kick) pushUnique([...map.get(r), ...kick]);
      }
    }
  } else if (pType === 'triple_pair') {
    for (const r of ranks) {
      if (r > pRank && !bombRankSet.has(r) && map.get(r).length === 3) {
        const kick = takePairKickers(map, new Set([r]), 1);
        if (kick) pushUnique([...map.get(r), ...kick]);
      }
    }
  } else if (pType === 'straight') {
    const seqRanks = ranks.filter(r => r > pRank && r <= 14 && !bombRankSet.has(r));
    for (let i = 0; i <= seqRanks.length - pLen; i++) {
      const slice = seqRanks.slice(i, i + pLen);
      if (isConsecutive(slice)) {
        pushUnique(slice.map(r => map.get(r)[0]));
      }
    }
  } else if (pType === 'double_straight') {
    const pairRanks = ranks.filter(r => r > pRank && r <= 14 && !bombRankSet.has(r) && map.get(r).length >= 2);
    for (let i = 0; i <= pairRanks.length - pLen; i++) {
      const slice = pairRanks.slice(i, i + pLen);
      if (isConsecutive(slice)) {
        pushUnique(slice.flatMap(r => map.get(r).slice(0, 2)));
      }
    }
  } else if (pType === 'airplane' || pType === 'airplane_single' || pType === 'airplane_pair') {
    const tRanks = ranks.filter(r => r > pRank && r <= 14 && map.get(r).length >= 3);
    for (let i = 0; i <= tRanks.length - pLen; i++) {
      const slice = tRanks.slice(i, i + pLen);
      if (!isConsecutive(slice)) continue;
      const bodyCards = slice.flatMap(r => map.get(r).slice(0, 3));
      const ex = new Set(slice);
      if (pType === 'airplane') {
        pushUnique(bodyCards);
      } else if (pType === 'airplane_single') {
        const kick = takeKickers(map, ex, pLen);
        if (kick) pushUnique([...bodyCards, ...kick]);
      } else {
        const kick = takePairKickers(map, ex, pLen);
        if (kick) pushUnique([...bodyCards, ...kick]);
      }
    }
  } else if (pType === 'four_two_single') {
    for (const r of ranks) {
      if (r > pRank && map.get(r).length === 4) {
        const kick = takeKickers(map, new Set([r]), 2);
        if (kick) pushUnique([...map.get(r), ...kick]);
      }
    }
  } else if (pType === 'four_two_pair') {
    for (const r of ranks) {
      if (r > pRank && map.get(r).length === 4) {
        const kick = takePairKickers(map, new Set([r]), 2);
        if (kick) pushUnique([...map.get(r), ...kick]);
      }
    }
  }

  // 添加炸弹压制
  if (pType !== 'rocket') {
    for (const r of ranks) {
      if (map.get(r).length === 4) {
        if (pType !== 'bomb' || r > pRank) {
          pushUnique(map.get(r));
        }
      }
    }
  }

  // 添加王炸压制
  if (hasRocket) {
    pushUnique([map.get(16)[0], map.get(17)[0]]);
  }

  return results;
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
 * 小比熊 AI 出牌决策（含队友配合意识与萌趣台词）
 */
function decideAIPlay(hand, prevPattern, context = {}) {
  const { playerRole = 'farmer', lastPlayerRole = null, lastPlayerHandCount = 17, enemyMinHandCount = 17 } = context;

  // 如果能一把清空手牌直接获胜，立刻全出
  const whole = analyzeCards(hand);
  if (whole && canBeat(whole, prevPattern)) {
    return {
      cards: sortCards(hand),
      pattern: whole,
      quip: '汪呜！小比熊一口气出完赢啦~ 🎉🐾'
    };
  }

  const hints = findPlayableHints(hand, prevPattern);
  if (!prevPattern) {
    // 首发策略：优先走组合多张（但保留炸弹/王炸当底牌）
    const nonBombs = hints.filter(h => {
      const p = analyzeCards(h);
      return p && p.type !== 'bomb' && p.type !== 'rocket';
    });
    const pool = nonBombs.length > 0 ? nonBombs : hints;

    // 从顺子/三带/连对优先挑最小主点数的，最后考虑单对和最小单张
    pool.sort((a, b) => {
      const pa = analyzeCards(a);
      const pb = analyzeCards(b);
      const scoreType = (p) => {
        if (p.type === 'airplane_single' || p.type === 'airplane_pair' || p.type === 'airplane') return 5;
        if (p.type === 'straight' || p.type === 'double_straight') return 4;
        if (p.type === 'triple_one' || p.type === 'triple_pair' || p.type === 'triple') return 3;
        if (p.type === 'pair') return 2;
        return 1;
      };
      const sa = scoreType(pa);
      const sb = scoreType(pb);
      if (sb !== sa) return sb - sa;
      return pa.mainRank - pb.mainRank;
    });

    const chosen = pool[0];
    const pat = analyzeCards(chosen);
    let quip = '汪~ 看小比熊先出这手牌！🐾';
    if (pat.type === 'straight' || pat.type === 'double_straight') quip = `哇哦~ 看我的${pat.label}！✨🐶`;
    else if (pat.type.startsWith('airplane')) quip = '小比熊开飞机啦！起飞~ ✈️🐾';
    return { cards: chosen, pattern: pat, quip };
  }

  // 跟牌阶段
  if (hints.length === 0) {
    return { cards: null, pattern: null, quip: '要不起呀，小比熊先过咯~ 🥺' };
  }

  // 队友配合意识（当 3 人局 AI 与上家都是农民时）
  if (playerRole === 'farmer' && lastPlayerRole === 'farmer') {
    const firstPat = analyzeCards(hints[0]);
    const bigPrev = prevPattern.mainRank >= 12 || prevPattern.type === 'bomb' || prevPattern.type === 'rocket';
    const bigReply = firstPat && (firstPat.mainRank >= 14 || firstPat.type === 'bomb' || firstPat.type === 'rocket');
    if (bigPrev || lastPlayerHandCount <= 3 || bigReply) {
      return { cards: null, pattern: null, quip: '好牌！小比熊过，队友继续冲呀~ 💪🐾' };
    }
  }

  // 是否舍得用炸弹：非必要不乱炸，敌人快跑了再果断炸
  const nonBombs = hints.filter(h => {
    const p = analyzeCards(h);
    return p && p.type !== 'bomb' && p.type !== 'rocket';
  });

  if (nonBombs.length > 0) {
    const chosen = nonBombs[0];
    const pat = analyzeCards(chosen);
    const quip = pat.mainRank >= 15
      ? '哼哼，小比熊掏出大牌压住！🐶'
      : '接招吧~ 汪！🐾';
    return { cards: chosen, pattern: pat, quip };
  }

  // 仅剩炸弹或王炸可用时
  if (enemyMinHandCount <= 6 || hand.length <= 6 || prevPattern.mainRank >= 14) {
    const chosen = hints[0];
    const pat = analyzeCards(chosen);
    return {
      cards: chosen,
      pattern: pat,
      quip: pat.type === 'rocket' ? '终极王炸！！小心毛发飞起来！🚀💣' : '看我的炸弹！！💣🐶'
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
