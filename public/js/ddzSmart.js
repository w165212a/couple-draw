// 欢乐斗地主智能拆牌、出牌提示与局势决策引擎（前后端 UMD 共享模块）
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DdzSmart = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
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

  function isConsecutive(sortedRanks) {
    if (!Array.isArray(sortedRanks) || sortedRanks.length === 0) return false;
    if (sortedRanks[sortedRanks.length - 1] > 14) return false;
    for (let i = 1; i < sortedRanks.length; i++) {
      if (sortedRanks[i] !== sortedRanks[i - 1] + 1) return false;
    }
    return true;
  }

  function getCountMap(cards) {
    const map = new Map();
    for (const c of cards) {
      map.set(c.rank, (map.get(c.rank) || 0) + 1);
    }
    return map;
  }

  /**
   * 解析手牌牌型（完整支持 14 种斗地主牌型）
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
      return ranks.length === 1
        ? { type: 'triple', mainRank: ranks[0], length: 3, label: `三个${RANK_LABELS[ranks[0]]}` }
        : null;
    }

    if (n === 4) {
      if (ranks.length === 1) {
        return { type: 'bomb', mainRank: ranks[0], length: 4, label: `炸弹 ${RANK_LABELS[ranks[0]]}` };
      }
      const tripleEntry = entries.find(([, cnt]) => cnt === 3);
      return tripleEntry
        ? { type: 'triple_one', mainRank: tripleEntry[0], length: 4, label: '三带一' }
        : null;
    }

    if (n === 5) {
      const tripleEntry = entries.find(([, cnt]) => cnt === 3);
      const pairEntry = entries.find(([, cnt]) => cnt === 2);
      if (tripleEntry && pairEntry) {
        return { type: 'triple_pair', mainRank: tripleEntry[0], length: 5, label: '三带二' };
      }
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
      const quadEntry = entries.find(([, cnt]) => cnt === 4);
      if (quadEntry) {
        return { type: 'four_two_single', mainRank: quadEntry[0], length: 6, label: '四带二' };
      }
    }

    if (n === 8) {
      const quadEntries = entries.filter(([, cnt]) => cnt === 4);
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

    if (n >= 8 && n % 4 === 0) {
      const k = n / 4;
      const tripleRanks = entries
        .filter(([r, cnt]) => cnt >= 3 && r <= 14)
        .map(([r]) => r)
        .sort((a, b) => a - b);
      let bestStart = null;
      for (let i = 0; i <= tripleRanks.length - k; i++) {
        const slice = tripleRanks.slice(i, i + k);
        if (isConsecutive(slice)) bestStart = slice[0];
      }
      if (bestStart !== null) {
        return { type: 'airplane_single', mainRank: bestStart, length: k, label: '飞机带翅膀' };
      }
    }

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
        if (allWingsArePairs) bestStart = slice[0];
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

  // ==================== 最优手牌拆解引擎（最少手数原则） ====================

  function buildRankBuckets(hand) {
    const map = new Map();
    const sortedAsc = [...hand].sort(
      (a, b) => a.rank - b.rank || (SUIT_WEIGHT[a.suit] || 0) - (SUIT_WEIGHT[b.suit] || 0)
    );
    for (const c of sortedAsc) {
      if (!map.has(c.rank)) map.set(c.rank, []);
      map.get(c.rank).push(c);
    }
    return map;
  }

  function settleResidualCounts(rem, hasRocket, bombRanks, extractedCombos) {
    const triples = [];
    const pairs = [];
    const singles = [];

    for (let r = 3; r <= 17; r++) {
      const cnt = rem[r];
      if (cnt === 3) triples.push(r);
      else if (cnt === 2) pairs.push(r);
      else if (cnt === 1) singles.push(r);
      else if (cnt >= 4) {
        triples.push(r);
        for (let i = 0; i < cnt - 3; i++) singles.push(r);
      }
    }

    const airplanes = extractedCombos.filter(c => c.type === 'airplane');
    const doubleStraights = extractedCombos.filter(c => c.type === 'double_straight');
    const straights = extractedCombos.filter(c => c.type === 'straight');

    // 计算可免费吸收的低位单张/对子数量（仅吸收 <= K 的单张和 <= Q 的对子）
    const absorbableSingles = singles.filter(r => r <= 13);
    const absorbablePairs = pairs.filter(r => r <= 12);

    let sIdx = 0;
    let pIdx = 0;

    // 优先给飞机匹配翅膀，再给单独三张匹配翅膀
    for (const air of airplanes) {
      const need = air.ranks.length;
      if (absorbableSingles.length - sIdx >= need) {
        sIdx += need;
      } else if (absorbablePairs.length - pIdx >= need) {
        pIdx += need;
      }
    }
    for (let i = 0; i < triples.length; i++) {
      if (sIdx < absorbableSingles.length) {
        sIdx += 1;
      } else if (pIdx < absorbablePairs.length) {
        pIdx += 1;
      }
    }

    const leftoverSinglesCount = Math.max(0, singles.length - sIdx);
    const leftoverPairsCount = Math.max(0, pairs.length - pIdx);

    const turns =
      (hasRocket ? 1 : 0) +
      bombRanks.length +
      airplanes.length +
      doubleStraights.length +
      straights.length +
      triples.length +
      leftoverPairsCount +
      leftoverSinglesCount;

    let cost = turns * 100;

    // 保留王炸与炸弹奖励
    if (hasRocket) cost -= 55;
    cost -= bombRanks.length * 36;

    // 保持连贯组合结构奖励（同手数下优先保持顺子/连对/飞机）
    cost -= airplanes.length * 16;
    cost -= doubleStraights.length * 10;
    cost -= straights.length * 8;
    for (const st of straights) cost -= st.ranks.length * 1.2;
    for (const ds of doubleStraights) cost -= ds.ranks.length * 1.5;

    // 对未吸收的单张与对子估算控场价值 / 累赘度
    const absorbedSingleSet = new Set(absorbableSingles.slice(0, sIdx));
    for (const r of singles) {
      if (absorbedSingleSet.has(r)) continue;
      if (r <= 10) cost += 12;
      else if (r <= 13) cost += 7;
      else if (r === 14) cost += 1;
      else if (r === 15) cost -= 8;
      else if (r === 16) cost -= 14;
      else if (r === 17) cost -= 18;
    }

    const absorbedPairSet = new Set(absorbablePairs.slice(0, pIdx));
    for (const r of pairs) {
      if (absorbedPairSet.has(r)) continue;
      if (r <= 10) cost += 6;
      else if (r <= 13) cost += 2;
      else if (r === 14) cost -= 6;
      else if (r === 15) cost -= 12;
    }

    return {
      turns,
      cost,
      combos: extractedCombos.map(c => ({ type: c.type, ranks: [...c.ranks] })),
      triples,
      pairs,
      singles,
      hasRocket,
      bombRanks: [...bombRanks]
    };
  }

  function findFirstRun(rem, minCount, minLen, maxRank = 14) {
    for (let start = 3; start <= maxRank; start++) {
      if (rem[start] < minCount) continue;
      let end = start;
      while (end + 1 <= maxRank && rem[end + 1] >= minCount) end++;
      if (end - start + 1 >= minLen) {
        return { start, end };
      }
      start = end;
    }
    return null;
  }

  /**
   * 运行带记忆化与节点上限的手牌最优拆解
   */
  function decomposeHand(hand) {
    if (!Array.isArray(hand) || hand.length === 0) {
      return {
        turns: 0,
        cost: 0,
        combos: [],
        triples: [],
        pairs: [],
        singles: [],
        hasRocket: false,
        bombRanks: []
      };
    }

    const rem = new Array(18).fill(0);
    for (const c of hand) {
      rem[c.rank] = (rem[c.rank] || 0) + 1;
    }

    const hasRocket = rem[16] >= 1 && rem[17] >= 1;
    if (hasRocket) {
      rem[16] -= 1;
      rem[17] -= 1;
    }

    const bombRanks = [];
    for (let r = 3; r <= 15; r++) {
      if (rem[r] === 4) {
        bombRanks.push(r);
        rem[r] = 0;
      }
    }

    const memo = new Map();
    let bestResult = settleResidualCounts(rem, hasRocket, bombRanks, []);
    let visitedNodes = 0;
    const MAX_NODES = 500;

    function cloneEvalWithCombos(subRes, extraCombo) {
      return {
        ...subRes,
        combos: [extraCombo, ...subRes.combos]
      };
    }

    function dfs(curRem, activeCombos) {
      visitedNodes++;
      const staticRes = settleResidualCounts(curRem, hasRocket, bombRanks, activeCombos);
      if (staticRes.cost < bestResult.cost) {
        bestResult = staticRes;
      }
      if (visitedNodes >= MAX_NODES) return;

      const stateKey = curRem.slice(3, 18).join(',');
      if (memo.has(stateKey) && memo.get(stateKey) <= activeCombos.length) {
        // 已以更优或同等前置步数搜索过该剩余状态
        return;
      }
      memo.set(stateKey, activeCombos.length);

      // 1. 优先尝试提取飞机（>= 2 连三）
      const airRun = findFirstRun(curRem, 3, 2, 14);
      if (airRun) {
        for (let len = airRun.end - airRun.start + 1; len >= 2; len--) {
          for (let s = airRun.start; s + len - 1 <= airRun.end; s++) {
            const ranks = [];
            for (let r = s; r < s + len; r++) {
              curRem[r] -= 3;
              ranks.push(r);
            }
            dfs(curRem, [...activeCombos, { type: 'airplane', ranks }]);
            for (const r of ranks) curRem[r] += 3;
            if (visitedNodes >= MAX_NODES) return;
          }
        }
      }

      // 2. 尝试提取连对（>= 3 连对）
      const pairRun = findFirstRun(curRem, 2, 3, 14);
      if (pairRun) {
        for (let len = pairRun.end - pairRun.start + 1; len >= 3; len--) {
          for (let s = pairRun.start; s + len - 1 <= pairRun.end; s++) {
            const ranks = [];
            for (let r = s; r < s + len; r++) {
              curRem[r] -= 2;
              ranks.push(r);
            }
            dfs(curRem, [...activeCombos, { type: 'double_straight', ranks }]);
            for (const r of ranks) curRem[r] += 2;
            if (visitedNodes >= MAX_NODES) return;
          }
        }
      }

      // 3. 尝试提取顺子（>= 5 单顺）：限制枚举以保持高性能，同时允许拆短以保留大对子
      const strRun = findFirstRun(curRem, 1, 5, 14);
      if (strRun) {
        const maxSpan = strRun.end - strRun.start + 1;
        const candidates = [];
        // 完整最长顺
        candidates.push([strRun.start, strRun.end]);
        // 若起点或终点有对子/三张（避免为了凑长顺把大对子拆散），也尝试避开端点
        if (maxSpan >= 6) {
          candidates.push([strRun.start + 1, strRun.end]);
          candidates.push([strRun.start, strRun.end - 1]);
          candidates.push([strRun.start, strRun.start + 4]);
          candidates.push([strRun.end - 4, strRun.end]);
        }
        const triedKeys = new Set();
        for (const [s, e] of candidates) {
          if (e - s + 1 < 5) continue;
          const k = `${s}-${e}`;
          if (triedKeys.has(k)) continue;
          triedKeys.add(k);
          const ranks = [];
          for (let r = s; r <= e; r++) {
            curRem[r] -= 1;
            ranks.push(r);
          }
          dfs(curRem, [...activeCombos, { type: 'straight', ranks }]);
          for (const r of ranks) curRem[r] += 1;
          if (visitedNodes >= MAX_NODES) return;
        }
      }
    }

    dfs(rem, []);
    // 按安全兜底返回一个规整后的对象（确保字段存在）
    return cloneEvalWithCombos(bestResult, null).combos.filter(Boolean).length === bestResult.combos.length
      ? bestResult
      : bestResult;
  }

  // ==================== 智能翅膀选择器 ====================

  function pickSmartKickers(hand, excludeRanks, needCount, kickerMode, baseDecomp) {
    if (needCount <= 0) return [];
    const buckets = buildRankBuckets(hand);
    const ranks = Array.from(buckets.keys()).sort((a, b) => a - b);
    const bombSet = new Set(baseDecomp.bombRanks);

    if (kickerMode === 'pair') {
      const isolatedPairSet = new Set(baseDecomp.pairs);
      const pickedPairs = [];
      const addPair = (r) => {
        if (excludeRanks.has(r) || bombSet.has(r) || pickedPairs.some(p => p[0].rank === r)) return false;
        const arr = buckets.get(r);
        if (!arr || arr.length < 2) return false;
        pickedPairs.push(arr.slice(0, 2));
        return pickedPairs.length === needCount;
      };

      // 1. 优先孤立小对子（<= Q）
      for (const r of ranks) if (isolatedPairSet.has(r) && r <= 12 && addPair(r)) return pickedPairs.flat();
      // 2. 孤立 K/A 对子
      for (const r of ranks) if (isolatedPairSet.has(r) && r <= 14 && addPair(r)) return pickedPairs.flat();
      // 3. 其他非炸非2对子（<= 14，例如连对中的端点）
      for (const r of ranks) if (r <= 14 && buckets.get(r).length === 2 && addPair(r)) return pickedPairs.flat();
      // 4. 非炸三条拆对（<= 14）
      for (const r of ranks) if (r <= 14 && buckets.get(r).length === 3 && addPair(r)) return pickedPairs.flat();
      // 5. 万不得已才选对2
      if (addPair(15)) return pickedPairs.flat();

      return pickedPairs.length === needCount ? pickedPairs.flat() : null;
    }

    // 单张翅膀选择
    const isolatedSingleSet = new Set(baseDecomp.singles);
    const isolatedPairSet = new Set(baseDecomp.pairs);
    const longStraightEdgeRanks = new Set();
    for (const c of baseDecomp.combos) {
      if (c.type === 'straight' && c.ranks.length >= 6) {
        longStraightEdgeRanks.add(c.ranks[0]);
        longStraightEdgeRanks.add(c.ranks[c.ranks.length - 1]);
      }
    }

    const picked = [];
    const usedIds = new Set();
    const pushCard = (c) => {
      if (!c || usedIds.has(c.id)) return false;
      usedIds.add(c.id);
      picked.push(c);
      return picked.length === needCount;
    };

    // 1. 孤立小散单（<= K）
    for (const r of ranks) {
      if (excludeRanks.has(r) || bombSet.has(r)) continue;
      if (isolatedSingleSet.has(r) && r <= 13) {
        if (pushCard(buckets.get(r)[0])) return picked;
      }
    }
    // 2. 孤立 A
    if (!excludeRanks.has(14) && !bombSet.has(14) && isolatedSingleSet.has(14)) {
      if (pushCard(buckets.get(14)[0])) return picked;
    }
    // 3. 长顺子（>= 6）的端点
    for (const r of ranks) {
      if (excludeRanks.has(r) || bombSet.has(r)) continue;
      if (longStraightEdgeRanks.has(r)) {
        if (pushCard(buckets.get(r)[0])) return picked;
      }
    }
    // 4. 拆孤立小对子（<= J）
    for (const r of ranks) {
      if (excludeRanks.has(r) || bombSet.has(r)) continue;
      if (isolatedPairSet.has(r) && r <= 11) {
        for (const c of buckets.get(r)) {
          if (pushCard(c)) return picked;
        }
      }
    }
    // 5. 其他任意 <= A 的非炸单张（避免带 2 和王）
    for (const r of ranks) {
      if (excludeRanks.has(r) || bombSet.has(r) || r >= 15) continue;
      for (const c of buckets.get(r)) {
        if (pushCard(c)) return picked;
      }
    }
    // 6. 万不得已才拿 2 或单王（有王炸时尽量最后才拆）
    for (const r of [15, 16, 17]) {
      if (excludeRanks.has(r) || !buckets.has(r)) continue;
      if (baseDecomp.hasRocket && (r === 16 || r === 17)) continue;
      for (const c of buckets.get(r)) {
        if (pushCard(c)) return picked;
      }
    }
    for (const r of [16, 17]) {
      if (excludeRanks.has(r) || !buckets.has(r)) continue;
      for (const c of buckets.get(r)) {
        if (pushCard(c)) return picked;
      }
    }

    return picked.length === needCount ? picked : null;
  }

  // ==================== 候选牌组收集 ====================

  function removeCardsFromHand(hand, chosenCards) {
    const idSet = new Set(chosenCards.map(c => c.id));
    return hand.filter(c => !idSet.has(c.id));
  }

  function isSameCardGroup(cards, otherCards) {
    if (!cards || !otherCards || cards.length !== otherCards.length) return false;
    const setA = new Set(cards.map(c => c.id));
    return otherCards.every(c => setA.has(c.id));
  }

  function buildCandidatePool(hand, prevPat, baseDecomp) {
    const buckets = buildRankBuckets(hand);
    const ranks = Array.from(buckets.keys()).sort((a, b) => a - b);
    const bombSet = new Set(baseDecomp.bombRanks);
    const hasRocket = baseDecomp.hasRocket;

    const pool = [];
    const seenKeys = new Set();

    const addCandidate = (cards) => {
      if (!Array.isArray(cards) || cards.length === 0) return;
      const sorted = sortCards(cards);
      const pat = analyzeCards(sorted);
      if (!pat || !canBeat(pat, prevPat)) return;
      const key = sorted.map(c => c.id).join(',');
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        pool.push({ cards: sorted, pattern: pat });
      }
    };

    // 整手如果恰好合法可出，优先加入
    addCandidate(hand);

    if (!prevPat) {
      // 自由首发：从最优拆解提取完整牌型
      for (const combo of baseDecomp.combos) {
        if (combo.type === 'straight') {
          addCandidate(combo.ranks.map(r => buckets.get(r)[0]));
        } else if (combo.type === 'double_straight') {
          addCandidate(combo.ranks.flatMap(r => buckets.get(r).slice(0, 2)));
        } else if (combo.type === 'airplane') {
          const body = combo.ranks.flatMap(r => buckets.get(r).slice(0, 3));
          const ex = new Set(combo.ranks);
          const sKick = pickSmartKickers(hand, ex, combo.ranks.length, 'single', baseDecomp);
          if (sKick) addCandidate([...body, ...sKick]);
          const pKick = pickSmartKickers(hand, ex, combo.ranks.length, 'pair', baseDecomp);
          if (pKick) addCandidate([...body, ...pKick]);
          addCandidate(body);
        }
      }

      // 补充：三张及三带
      for (const r of baseDecomp.triples) {
        const body = buckets.get(r).slice(0, 3);
        const ex = new Set([r]);
        const sKick = pickSmartKickers(hand, ex, 1, 'single', baseDecomp);
        if (sKick) addCandidate([...body, ...sKick]);
        const pKick = pickSmartKickers(hand, ex, 1, 'pair', baseDecomp);
        if (pKick) addCandidate([...body, ...pKick]);
        addCandidate(body);
      }

      // 补充：非炸三张（即使在复杂拆解里没被拆成独立三张，如连三里的局部）
      for (const r of ranks) {
        if (!bombSet.has(r) && buckets.get(r).length === 3 && !baseDecomp.triples.includes(r)) {
          const body = buckets.get(r).slice(0, 3);
          const ex = new Set([r]);
          const sKick = pickSmartKickers(hand, ex, 1, 'single', baseDecomp);
          if (sKick) addCandidate([...body, ...sKick]);
          const pKick = pickSmartKickers(hand, ex, 1, 'pair', baseDecomp);
          if (pKick) addCandidate([...body, ...pKick]);
        }
      }

      // 对子：孤立对子 + 全部最大非炸对子（应对对手报双）
      for (const r of baseDecomp.pairs) {
        addCandidate(buckets.get(r).slice(0, 2));
      }
      for (const r of ranks) {
        if (!bombSet.has(r) && buckets.get(r).length >= 2 && r >= 13) {
          addCandidate(buckets.get(r).slice(0, 2));
        }
      }

      // 单张：孤立单张 + 非王炸高单（应对对手报单顶大）+ 其他端点单张
      for (const r of baseDecomp.singles) {
        addCandidate([buckets.get(r)[0]]);
      }
      for (const r of ranks) {
        if (!bombSet.has(r) && !(hasRocket && r >= 16)) {
          addCandidate([buckets.get(r)[0]]);
        }
      }
      // 孤立王也支持出（有王炸也可单拆供顶死或备选）
      for (const r of [17, 16]) {
        if (buckets.has(r)) addCandidate([buckets.get(r)[0]]);
      }

      // 炸弹 & 王炸
      for (const r of baseDecomp.bombRanks) {
        addCandidate(buckets.get(r));
      }
      if (hasRocket) {
        addCandidate([buckets.get(16)[0], buckets.get(17)[0]]);
      }

      return pool;
    }

    // ==================== 跟牌模式 ====================
    const pType = prevPat.type;
    const pRank = prevPat.mainRank;
    const pLen = prevPat.length;

    if (pType === 'single') {
      for (const r of ranks) {
        if (r > pRank && !bombSet.has(r)) {
          addCandidate([buckets.get(r)[0]]);
        }
      }
    } else if (pType === 'pair') {
      for (const r of ranks) {
        if (r > pRank && !bombSet.has(r) && buckets.get(r).length >= 2) {
          addCandidate(buckets.get(r).slice(0, 2));
        }
      }
    } else if (pType === 'triple') {
      for (const r of ranks) {
        if (r > pRank && !bombSet.has(r) && buckets.get(r).length >= 3) {
          addCandidate(buckets.get(r).slice(0, 3));
        }
      }
    } else if (pType === 'triple_one') {
      for (const r of ranks) {
        if (r > pRank && !bombSet.has(r) && buckets.get(r).length >= 3) {
          const kick = pickSmartKickers(hand, new Set([r]), 1, 'single', baseDecomp);
          if (kick) addCandidate([...buckets.get(r).slice(0, 3), ...kick]);
        }
      }
    } else if (pType === 'triple_pair') {
      for (const r of ranks) {
        if (r > pRank && !bombSet.has(r) && buckets.get(r).length >= 3) {
          const kick = pickSmartKickers(hand, new Set([r]), 1, 'pair', baseDecomp);
          if (kick) addCandidate([...buckets.get(r).slice(0, 3), ...kick]);
        }
      }
    } else if (pType === 'straight') {
      const sRanks = ranks.filter(r => r > pRank && r <= 14 && !bombSet.has(r));
      for (let i = 0; i <= sRanks.length - pLen; i++) {
        const sl = sRanks.slice(i, i + pLen);
        if (isConsecutive(sl)) addCandidate(sl.map(r => buckets.get(r)[0]));
      }
    } else if (pType === 'double_straight') {
      const pRanks = ranks.filter(r => r > pRank && r <= 14 && !bombSet.has(r) && buckets.get(r).length >= 2);
      for (let i = 0; i <= pRanks.length - pLen; i++) {
        const sl = pRanks.slice(i, i + pLen);
        if (isConsecutive(sl)) addCandidate(sl.flatMap(r => buckets.get(r).slice(0, 2)));
      }
    } else if (pType === 'airplane' || pType === 'airplane_single' || pType === 'airplane_pair') {
      const tRanks = ranks.filter(r => r > pRank && r <= 14 && !bombSet.has(r) && buckets.get(r).length >= 3);
      for (let i = 0; i <= tRanks.length - pLen; i++) {
        const sl = tRanks.slice(i, i + pLen);
        if (!isConsecutive(sl)) continue;
        const body = sl.flatMap(r => buckets.get(r).slice(0, 3));
        const ex = new Set(sl);
        if (pType === 'airplane') {
          addCandidate(body);
        } else if (pType === 'airplane_single') {
          const kick = pickSmartKickers(hand, ex, pLen, 'single', baseDecomp);
          if (kick) addCandidate([...body, ...kick]);
        } else {
          const kick = pickSmartKickers(hand, ex, pLen, 'pair', baseDecomp);
          if (kick) addCandidate([...body, ...kick]);
        }
      }
    } else if (pType === 'four_two_single') {
      for (const r of ranks) {
        if (r > pRank && buckets.get(r).length === 4) {
          const kick = pickSmartKickers(hand, new Set([r]), 2, 'single', baseDecomp);
          if (kick) addCandidate([...buckets.get(r), ...kick]);
        }
      }
    } else if (pType === 'four_two_pair') {
      for (const r of ranks) {
        if (r > pRank && buckets.get(r).length === 4) {
          const kick = pickSmartKickers(hand, new Set([r]), 2, 'pair', baseDecomp);
          if (kick) addCandidate([...buckets.get(r), ...kick]);
        }
      }
    }

    // 炸弹与王炸压制
    if (pType !== 'rocket') {
      for (const r of ranks) {
        if (buckets.get(r).length === 4 && (pType !== 'bomb' || r > pRank)) {
          addCandidate(buckets.get(r));
        }
      }
    }
    if (hasRocket) {
      addCandidate([buckets.get(16)[0], buckets.get(17)[0]]);
    }

    return pool;
  }

  // ==================== 局势评分与策略理由 ====================

  function isHighControlPattern(pat) {
    if (!pat) return false;
    if (pat.type === 'rocket' || pat.type === 'bomb') return true;
    if (pat.type === 'single' && pat.mainRank >= 15) return true;
    if (pat.type === 'pair' && pat.mainRank >= 14) return true;
    if ((pat.type === 'triple' || pat.type === 'triple_one' || pat.type === 'triple_pair') && pat.mainRank >= 14) {
      return true;
    }
    return false;
  }

  function isPartOfCombo(decomp, rank, targetComboType = null) {
    return decomp.combos.some(c => (!targetComboType || c.type === targetComboType) && c.ranks.includes(rank));
  }

  function scoreCandidate(cand, hand, prevPat, baseDecomp, context) {
    const {
      myRole = 'farmer',
      mode = 'duo',
      letCards = 0,
      enemyMinEffectiveCards = 17
    } = context;

    const { cards, pattern } = cand;
    const remHand = removeCardsFromHand(hand, cards);
    const letWinThreshold = mode === 'duo' && myRole === 'farmer' && letCards > 0 ? letCards : 0;

    // 1. 必胜检查：出完本手直接赢 / 触发二人让牌直接赢
    if (remHand.length <= letWinThreshold) {
      return {
        score: 1000000 - cards.length,
        isInstantWin: true,
        isTwoTurnWin: false,
        breaksStructure: false,
        reason: remHand.length === 0 ? '🏆 一手出完直接获胜！' : '🏆 出这手触发让牌直接获胜！'
      };
    }

    const afterDecomp = decomposeHand(remHand);
    const costDelta = baseDecomp.cost - afterDecomp.cost;
    const turnDelta = baseDecomp.turns - afterDecomp.turns;

    let score = costDelta * 3.5 + turnDelta * 60;
    let reason = '';
    let breaksStructure = false;

    const isBombOrRocket = pattern.type === 'bomb' || pattern.type === 'rocket';
    const isUrgentEnemy = enemyMinEffectiveCards <= 4;

    // 检查是否无故拆了已成型的顺子/连对/飞机/王炸/炸弹
    if (!isBombOrRocket && pattern.type === 'single') {
      const r = pattern.mainRank;
      const inCombo = isPartOfCombo(baseDecomp, r);
      const isRocketHalf = baseDecomp.hasRocket && (r === 16 || r === 17);
      const isIsolatedSingle = baseDecomp.singles.includes(r);
      const inPair = baseDecomp.pairs.includes(r);
      const inTriple = baseDecomp.triples.includes(r);

      if (isRocketHalf) {
        score -= 220;
        breaksStructure = true;
      } else if (inCombo) {
        score -= 130;
        breaksStructure = true;
      } else if (inTriple) {
        score -= 95;
        breaksStructure = true;
      } else if (inPair) {
        score -= 65;
        breaksStructure = true;
      } else if (isIsolatedSingle) {
        score += 45;
      }
    } else if (!isBombOrRocket && pattern.type === 'pair') {
      const r = pattern.mainRank;
      const inDoubleStr = isPartOfCombo(baseDecomp, r, 'double_straight');
      const inAirplane = isPartOfCombo(baseDecomp, r, 'airplane');
      const inTriple = baseDecomp.triples.includes(r);
      const isIsolatedPair = baseDecomp.pairs.includes(r);

      if (inAirplane || inDoubleStr) {
        score -= 115;
        breaksStructure = true;
      } else if (inTriple) {
        score -= 75;
        breaksStructure = true;
      } else if (isIsolatedPair) {
        score += 42;
      }
    }

    // 2. 两手控场收尾：
    //    情形A：先出绝对大控制牌（如大王/王炸/炸弹），剩余为短手小牌（<= 5张）且非大控制牌 -> 下把直接稳收
    //    情形B：先甩掉大块组合牌（如飞机/顺子/连对/三带），手里留一张大王/2/炸弹做保底收尾
    const remWholePattern = analyzeCards(remHand);
    const remLetWin = remHand.length <= letWinThreshold;
    const remIsSmallShortFinish = Boolean(
      (remWholePattern && !isHighControlPattern(remWholePattern) && remHand.length <= 5) ||
      remLetWin
    );
    const isAbsoluteControlLead =
      pattern.type === 'rocket' ||
      pattern.type === 'bomb' ||
      (pattern.type === 'single' && pattern.mainRank >= 16) ||
      (pattern.type === 'pair' && pattern.mainRank >= 15);
    const isTwoTurnWin = Boolean(isAbsoluteControlLead && remIsSmallShortFinish);
    const isDumpKeepControl = Boolean(remWholePattern && isHighControlPattern(remWholePattern) && !isBombOrRocket);

    if (isTwoTurnWin) {
      score += 1800;
      reason = '⚡ 大牌控场，下把直接收尾！';
    } else if (isDumpKeepControl) {
      score += 900;
      reason = '✨ 甩掉长牌组，手握大牌稳稳收尾！';
    }

    // 3. 自由出牌策略
    if (!prevPat) {
      if (!isTwoTurnWin) {
        // 先出组合牌、先走低位散牌，保留王/2/炸弹做控制
        if (isBombOrRocket) {
          score -= 320;
          reason = reason || '💣 建议保留炸弹后手收割';
        } else if (pattern.type.startsWith('airplane')) {
          score += 150 - pattern.mainRank * 3;
          reason = reason || '✈️ 先走飞机，一口气甩掉最多牌！';
        } else if (pattern.type === 'double_straight') {
          score += 120 + pattern.length * 8 - pattern.mainRank * 2.5;
          reason = reason || '👯 先走连对，高效清掉成对牌！';
        } else if (pattern.type === 'straight') {
          score += 110 + pattern.length * 10 - pattern.mainRank * 2;
          reason = reason || `📏 走${pattern.length}张完整长顺，减少手数！`;
        } else if (pattern.type === 'triple_one' || pattern.type === 'triple_pair' || pattern.type === 'triple') {
          score += 85 - pattern.mainRank * 2.5;
          reason = reason || '👌 三带顺带捎走小牌，不留散单';
        } else if (pattern.type === 'pair') {
          score += 35 - pattern.mainRank * 3;
          reason = reason || (pattern.mainRank <= 11 ? '👫 先走小对子探路' : '👫 出对子控场');
        } else if (pattern.type === 'single') {
          score += 20 - pattern.mainRank * 3.5;
          reason = reason || (pattern.mainRank <= 12 ? '🕊️ 先出孤立小单牌，不拆好牌型' : '💪 顶出大单抢回出牌权');
        }
      }

      // 对手报单：首发严防喂小单
      if (enemyMinEffectiveCards === 1 && !isTwoTurnWin) {
        if (pattern.type === 'single') {
          if (pattern.mainRank <= 13) {
            score -= 600;
            reason = '⚠️ 对手报单，尽量别送小单！';
          } else {
            score += pattern.mainRank * 18;
            reason = '🛡️ 对手报单！先顶出最大单张卡死';
          }
        } else if (!isBombOrRocket) {
          score += 260;
          reason = '🛡️ 对手报单！优先出非单牌不喂单';
        }
      } else if (enemyMinEffectiveCards === 2 && !isTwoTurnWin) {
        // 对手报双：首发避开小对子
        if (pattern.type === 'pair' && pattern.mainRank <= 12) {
          score -= 520;
          reason = '⚠️ 对手报双，尽量别喂小对子！';
        } else if (pattern.type !== 'pair' && !isBombOrRocket) {
          score += 180;
          reason = '🛡️ 对手报双！优先走其他牌型防对手溜对';
        }
      }
    } else {
      // 4. 跟牌策略
      if (isBombOrRocket) {
        if (isTwoTurnWin) {
          score += 400;
        } else if (isUrgentEnemy) {
          score += 20;
          reason = reason || '💣 对手快赢了，果断炸掉拦截！';
        } else {
          score -= 420 + (pattern.type === 'rocket' ? 80 : pattern.mainRank * 4);
          reason = reason || '💣 炸弹压制（非必要可先留着）';
        }
      } else {
        // 普通压制尽量用最小代价牌管住
        score -= pattern.mainRank * 4.5;

        if (!reason) {
          if (breaksStructure) {
            reason = '⚖️ 需略微拆牌才能管住';
          } else if (pattern.mainRank <= 11) {
            reason = '👌 顺手小牌稳稳管住，不拆好牌型';
          } else if (pattern.mainRank <= 14) {
            reason = '👍 稳健压制，保留了连顺与大王炸';
          } else {
            reason = '💪 大牌强压，争夺出牌权！';
          }
        }

        // 报单跟单：反转为优先顶大单（如 2 / 王 / A）卡住对手
        if (enemyMinEffectiveCards === 1 && pattern.type === 'single' && !isTwoTurnWin) {
          score += pattern.mainRank * 36;
          if (!breaksStructure || pattern.mainRank >= 14) {
            reason = '🛡️ 对手报单！用大单顶住不放走';
          }
        }

        // 报双跟对：优先用大对子顶住
        if (enemyMinEffectiveCards === 2 && pattern.type === 'pair' && !isTwoTurnWin) {
          score += pattern.mainRank * 28;
          reason = '🛡️ 对手报双！用大对拦截卡住';
        }
      }
    }

    return {
      score,
      isInstantWin: false,
      isTwoTurnWin,
      breaksStructure,
      reason: reason || '✨ 智能推荐出牌'
    };
  }

  /**
   * 斗地主智能出牌提示入口（浏览器与 Node.js 共用）
   * @returns {{ hints: Array, recommendPass: boolean, passReason: string }}
   */
  function getSmartHints(hand, prevPat, context = {}) {
    if (!Array.isArray(hand) || hand.length === 0) {
      return { hints: [], recommendPass: false, passReason: '' };
    }

    const baseDecomp = decomposeHand(hand);
    const pool = buildCandidatePool(hand, prevPat || null, baseDecomp);
    if (pool.length === 0) {
      return { hints: [], recommendPass: false, passReason: '' };
    }

    const scored = pool.map(cand => {
      const evalRes = scoreCandidate(cand, hand, prevPat || null, baseDecomp, context);
      return {
        cards: cand.cards,
        pattern: cand.pattern,
        score: evalRes.score,
        reason: evalRes.reason,
        isInstantWin: evalRes.isInstantWin,
        isTwoTurnWin: evalRes.isTwoTurnWin,
        breaksStructure: evalRes.breaksStructure
      };
    });

    scored.sort((a, b) => b.score - a.score);

    // 限制前 12 个高质量推荐方案（确保至少包含最优方案，且循环浏览体验清爽）
    const topHints = scored.slice(0, 12);

    // 三人局队友配合判断：上家队友出大牌或快赢时，建议先点【不出】让队友走
    let recommendPass = false;
    let passReason = '';

    const {
      mode = 'duo',
      myRole = 'farmer',
      lastPlayerRole = null,
      lastPlayerEffectiveCards = 17
    } = context;

    if (
      prevPat &&
      mode === 'trio_ai' &&
      myRole === 'farmer' &&
      lastPlayerRole === 'farmer'
    ) {
      const best = topHints[0];
      if (best && !best.isInstantWin && !best.isTwoTurnWin) {
        const bigPrev =
          prevPat.type === 'bomb' ||
          prevPat.type === 'rocket' ||
          (prevPat.type === 'single' && prevPat.mainRank >= 12) ||
          (prevPat.type === 'pair' && prevPat.mainRank >= 11) ||
          (prevPat.type.startsWith('triple') && prevPat.mainRank >= 10) ||
          prevPat.mainRank >= 9;

        const expensiveReply =
          best.pattern.type === 'bomb' ||
          best.pattern.type === 'rocket' ||
          best.pattern.mainRank >= 14 ||
          best.breaksStructure;

        if (bigPrev || lastPlayerEffectiveCards <= 4 || expensiveReply) {
          recommendPass = true;
          passReason = '🤝 队友牌很大/快赢了，建议点【不出】让队友走（再点提示可看压牌）';
        }
      }
    }

    return {
      hints: topHints,
      recommendPass,
      passReason
    };
  }

  return {
    RANK_LABELS,
    sortCards,
    isConsecutive,
    analyzeCards,
    canBeat,
    decomposeHand,
    pickSmartKickers,
    getSmartHints
  };
});
