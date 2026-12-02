"use strict";

globalThis.EmberFront = (() => {
  const ROWS = 5;
  const COLS = 9;
  const CAMPAIGN_WAVES = 12;
  const MAX_LEVEL = 3;

  const DIFFICULTIES = {
    scout: { name: "巡防", start: 320, core: 10, income: 12, health: 0.78, speed: 0.88, attack: 0.8, gates: true },
    standard: { name: "坚守", start: 280, core: 8, income: 8, health: 1, speed: 1, attack: 1, gates: true },
    blackout: { name: "断电", start: 260, core: 5, income: 7, health: 1.28, speed: 1.16, attack: 1.3, gates: false },
  };

  const TOWERS = {
    cell: {
      name: "储能井", role: "发电", color: "#f4c973", cost: 55, hp: 105, period: 9, limit: 5,
      description: "每 9 秒产生 16 能量，每局最多同时运行 5 座。导能格每次多产 4 点。",
    },
    pulse: {
      name: "脉冲炮", role: "单体", color: "#9bf5c8", cost: 75, hp: 155, period: 1, damage: 23, range: 8.7,
      description: "用高频脉冲攻击正前方目标。射程覆盖大半条路线。",
    },
    frost: {
      name: "冷凝塔", role: "减速", color: "#9fddf7", cost: 100, hp: 150, period: 1.35, damage: 15, range: 6.7,
      description: "让命中的敌人减速 48%，给同路线的火力争取时间。",
    },
    wall: {
      name: "装甲墙", role: "阻挡", color: "#c3cec8", cost: 65, hp: 560,
      description: "用厚装甲拖住敌人，配合后方炮塔。在导能格上额外增加 20% 耐久。",
    },
    arc: {
      name: "电弧塔", role: "连锁", color: "#cebcff", cost: 135, hp: 150, period: 1.7, damage: 35, range: 6,
      description: "电弧无视装甲，最多跳到两名邻近敌人，可以跨到相邻路线。",
    },
    mortar: {
      name: "震荡炮", role: "溅射", color: "#ffac87", cost: 155, hp: 145, period: 2.45, damage: 64, range: 8.7,
      description: "炮击正前方并波及同路线的敌群。与目标至少保持 1.5 格距离。",
    },
  };

  const ENEMIES = {
    crawler: { name: "灰壳", color: "#e5a47b", hp: 83, speed: 0.26, attack: 25, reward: 10, breach: 1, detail: "成群进入走廊的基础单位。" },
    runner: { name: "疾行者", color: "#f1d17d", hp: 63, speed: 0.61, attack: 20, reward: 12, breach: 1, detail: "能很快穿过缺乏火力的路线。" },
    shell: { name: "铁壳", color: "#ed9773", hp: 203, speed: 0.23, attack: 54, reward: 22, breach: 2, pulseGuard: 0.32, detail: "装甲抵消 68% 脉冲炮伤害。可用电弧塔或震荡炮破甲。" },
    weaver: { name: "织盾者", color: "#dcb2fc", hp: 156, speed: 0.32, attack: 24, reward: 18, breach: 1, detail: "周期性为附近两名敌人补上护盾，可以跨到相邻路线。" },
    titan: { name: "熔核泰坦", color: "#ff805e", hp: 1050, speed: 0.20, attack: 103, reward: 72, breach: 3, pulseGuard: 0.32, detail: "拥有重甲，会向相邻路线派出疾行者。" },
  };

  const RESEARCH = {
    focus: { name: "聚焦棱镜", detail: "所有炮塔伤害 +22%。", color: "#9bf5c8", mark: "◆" },
    cooling: { name: "热交换器", detail: "所有炮塔的攻击间隔缩短 14%。", color: "#9fddf7", mark: "✳" },
    salvage: { name: "精炼回收", detail: "击败敌人获得的能量 +30%。", color: "#f4c973", mark: "◈" },
    dynamo: { name: "超导回路", detail: "储能井和反应堆的产能 +25%。", color: "#cebcff", mark: "ϟ" },
    plating: { name: "陶瓷护甲", detail: "现有和新建防御的耐久 +35%。", color: "#c3cec8", mark: "⬢" },
    repair: { name: "检修机器人", detail: "立刻修复反应堆 3 点，所有防御恢复 40% 最大耐久。", color: "#ffac87", mark: "+" },
    cryo: { name: "低温合金", detail: "冷凝塔施加的减速延长 45%。", color: "#a1e8ee", mark: "✦" },
  };

  function randomFor(seed) {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6D2B79F5) | 0;
      let value = Math.imul(state ^ state >>> 15, state | 1);
      value ^= value + Math.imul(value ^ value >>> 7, value | 61);
      return ((value ^ value >>> 14) >>> 0) / 4294967296;
    };
  }

  function shuffle(items, random) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  function createRun({ seed, mode = "campaign", difficulty = "standard" }) {
    const settings = DIFFICULTIES[difficulty];
    const random = randomFor(seed);
    const relays = shuffle([0, 1, 2, 3, 4], random).slice(0, 3)
      .map(row => row * COLS + 1 + Math.floor(random() * 6));
    return {
      version: 1, seed, mode, difficulty, relays, phase: "prep", wave: 1, cleared: 0,
      cells: Array(ROWS * COLS).fill(null), gates: Array(ROWS).fill(settings.gates),
      energy: settings.start, core: settings.core, kills: 0, tech: {}, choices: [],
      enemies: [], queue: [], nextSpawn: 0, elapsed: 0, incomeClock: 0,
      nextEnemy: 1, time: 0,
    };
  }

  function wavePlan(run) {
    const { wave, seed, difficulty } = run;
    const random = randomFor(seed ^ Math.imul(wave, 0x51ed270b));
    const laneCount = wave === 1 ? 2 : wave === 2 ? 3 : wave <= 4 ? 4 : ROWS;
    const lanes = shuffle([0, 1, 2, 3, 4], random).slice(0, laneCount);
    const count = Math.min(57, 6 + (wave - 1) * 2 + Math.max(0, wave - 5));
    const interval = Math.max(0.52, 2.35 - wave * 0.142) / DIFFICULTIES[difficulty].speed;
    const isBoss = wave % 6 === 0;
    const queue = [];
    let at = 1.1;
    for (let index = 0; index < count; index += 1) {
      const roll = random();
      const shell = wave === 3 ? index === 2 || index === count - 3 : wave > 3 && roll < (wave >= 7 ? 0.45 : 0.33);
      const kind = wave >= 5 && (roll < 0.16 || (wave === 5 && index === 1)) ? "weaver"
        : shell ? "shell"
        : wave >= 2 && (roll < 0.67 || (wave === 2 && index === 1)) ? "runner"
        : "crawler";
      const row = index < lanes.length ? lanes[index] : lanes[Math.floor(random() * lanes.length)];
      queue.push({ kind, row, at });
      at += interval * (0.65 + random() * 0.7);
    }
    if (isBoss) {
      queue.push({ kind: "titan", row: lanes[0], at: interval * 4 + 1 });
      if (wave >= 18) queue.push({ kind: "titan", row: lanes[1], at: interval * 11 + 1 });
    }
    return queue.sort((a, b) => a.at - b.at);
  }

  function startWave(run) {
    if (run.phase !== "prep") return false;
    run.queue = wavePlan(run);
    run.elapsed = 0;
    run.nextSpawn = 0;
    run.phase = "battle";
    return true;
  }

  function updateResearch(run, kind) {
    if (run.phase !== "research" || !run.choices.includes(kind)) return false;
    run.tech[kind] = (run.tech[kind] || 0) + 1;
    if (kind === "plating") {
      run.cells.forEach((tower, index) => {
        if (!tower) return;
        const hp = maxHp(run, index, tower.kind, tower.level);
        tower.hp += hp - tower.maxHp;
        tower.maxHp = hp;
      });
    }
    if (kind === "repair") {
      run.core = Math.min(DIFFICULTIES[run.difficulty].core, run.core + 3);
      for (const tower of run.cells) {
        if (tower) tower.hp = Math.min(tower.maxHp, tower.hp + tower.maxHp * 0.4);
      }
    }
    run.choices = [];
    run.wave += 1;
    run.phase = "prep";
    return true;
  }

  function maxHp(run, index, kind, level) {
    const relay = run.relays.includes(index) && kind === "wall" ? 1.2 : 1;
    return Math.round(TOWERS[kind].hp * (1 + 0.42 * (level - 1)) * (1 + 0.35 * (run.tech.plating || 0)) * relay);
  }

  function buildProblem(run, index, kind) {
    if (!["prep", "battle"].includes(run.phase)) return "当前无法部署。";
    if (!Number.isInteger(index) || index < 0 || index >= ROWS * COLS || !Object.hasOwn(TOWERS, kind)) return "请选择防御设施。";
    if (run.cells[index]) return "这格已有防御设施。";
    const definition = TOWERS[kind];
    if (run.energy < definition.cost) return "能量不足。";
    if (definition.limit && run.cells.filter(tower => tower?.kind === kind).length >= definition.limit) return "储能井已达到部署上限。";
    const row = Math.floor(index / COLS);
    const x = index % COLS + 0.5;
    if (run.enemies.some(enemy => enemy.row === row && Math.abs(enemy.x - x) < 0.72)) return "敌人占据了这一格。";
    return "";
  }

  function build(run, index, kind) {
    if (buildProblem(run, index, kind)) return false;
    const definition = TOWERS[kind];
    const hp = maxHp(run, index, kind, 1);
    run.energy -= definition.cost;
    run.cells[index] = {
      kind, hp, maxHp: hp, level: 1, invested: definition.cost,
      cooldown: kind === "cell" ? definition.period : 0.15,
    };
    return true;
  }

  function upgradeCost(tower) {
    if (tower.level >= MAX_LEVEL) return null;
    return Math.ceil(TOWERS[tower.kind].cost * (tower.level === 1 ? 0.64 : 0.95) / 5) * 5;
  }

  function upgrade(run, index) {
    const tower = run.cells[index];
    if (!tower || !["prep", "battle"].includes(run.phase)) return false;
    const cost = upgradeCost(tower);
    if (cost === null || cost > run.energy) return false;
    const hp = maxHp(run, index, tower.kind, tower.level + 1);
    run.energy -= cost;
    tower.invested += cost;
    tower.hp = Math.min(hp, tower.hp + (hp - tower.maxHp) + hp * 0.24);
    tower.maxHp = hp;
    tower.level += 1;
    return true;
  }

  function refund(tower) {
    return Math.floor(tower.invested * 0.55);
  }

  function sell(run, index) {
    const tower = run.cells[index];
    if (!tower || !["prep", "battle"].includes(run.phase)) return false;
    run.energy += refund(tower);
    run.cells[index] = null;
    return true;
  }

  function spawn(run, kind, row, x = COLS + 0.28) {
    const definition = ENEMIES[kind];
    const settings = DIFFICULTIES[run.difficulty];
    const pressure = 1 + (run.wave - 1) * 0.08 + Math.max(0, run.wave - 12) * 0.24;
    const hp = Math.round(definition.hp * settings.health * pressure);
    const unit = {
      id: run.nextEnemy, kind, row, x, hp, maxHp: hp, slow: 0, shield: 0, ability: kind === "titan" ? 3.6 : 1.2, blocking: false,
    };
    run.nextEnemy += 1;
    run.enemies.push(unit);
    return unit;
  }

  function hit(run, enemy, damage, kind, events) {
    const armor = kind === "pulse" ? ENEMIES[enemy.kind].pulseGuard ?? 1 : 1;
    const strike = damage * armor;
    const shielded = Math.min(enemy.shield, strike);
    enemy.shield -= shielded;
    enemy.hp -= strike - shielded;
    if (enemy.hp <= 0) {
      const bounty = Math.round(ENEMIES[enemy.kind].reward * (1 + 0.3 * (run.tech.salvage || 0)));
      run.energy += bounty;
      run.kills += 1;
      events.push({ type: "kill", x: enemy.x, row: enemy.row, color: ENEMIES[enemy.kind].color, bounty });
    }
  }

  function fireTowers(run, dt, events) {
    for (let index = 0; index < run.cells.length; index += 1) {
      const tower = run.cells[index];
      if (!tower || tower.kind === "wall") continue;
      const definition = TOWERS[tower.kind];
      const relay = run.relays.includes(index);
      const row = Math.floor(index / COLS);
      const x = index % COLS + 0.5;
      tower.cooldown = Math.max(0, tower.cooldown - dt);
      if (tower.cooldown > 0) continue;
      if (tower.kind === "cell") {
        const gain = Math.round((16 + 6 * (tower.level - 1) + (relay ? 4 : 0)) * (1 + 0.25 * (run.tech.dynamo || 0)));
        tower.cooldown = definition.period;
        run.energy += gain;
        events.push({ type: "income", x, row, gain });
        continue;
      }
      const minRange = tower.kind === "mortar" ? 1.5 : 0;
      let target = null;
      for (const enemy of run.enemies) {
        const distance = enemy.x - x;
        if (enemy.hp <= 0 || enemy.row !== row || distance < minRange || distance > definition.range) continue;
        if (!target || enemy.x < target.x) target = enemy;
      }
      if (!target) continue;
      const damage = definition.damage * (1 + 0.45 * (tower.level - 1)) * (1 + 0.22 * (run.tech.focus || 0));
      tower.cooldown = definition.period * Math.pow(0.86, run.tech.cooling || 0) * (relay ? 0.85 : 1);
      events.push({ type: "shot", kind: tower.kind, x, row, toX: target.x, toRow: row });
      hit(run, target, damage, tower.kind, events);
      if (tower.kind === "frost") target.slow = 2.4 * (1 + 0.45 * (run.tech.cryo || 0));
      if (tower.kind === "mortar") {
        for (const enemy of run.enemies) {
          if (enemy !== target && enemy.hp > 0 && enemy.row === row && Math.abs(enemy.x - target.x) <= 1.2) {
            hit(run, enemy, damage * 0.63, tower.kind, events);
          }
        }
      }
      if (tower.kind === "arc") {
        const neighbors = run.enemies.filter(enemy => enemy !== target && enemy.hp > 0
          && Math.abs(enemy.row - row) <= 1 && Math.abs(enemy.x - target.x) <= 1.75);
        neighbors.sort((a, b) => Math.abs(a.x - target.x) - Math.abs(b.x - target.x));
        for (const neighbor of neighbors.slice(0, 2)) {
          hit(run, neighbor, damage * 0.54, tower.kind, events);
          events.push({ type: "shot", kind: "arc", x: target.x, row, toX: neighbor.x, toRow: neighbor.row });
        }
      }
    }
  }

  function enemyAbility(run, enemy, dt, events) {
    if (enemy.kind !== "weaver" && enemy.kind !== "titan") return;
    enemy.ability -= dt;
    if (enemy.ability > 0) return;
    if (enemy.kind === "weaver") {
      enemy.ability = 4.4;
      const nearby = run.enemies.filter(other => other !== enemy && other.hp > 0
        && Math.abs(other.row - enemy.row) <= 1 && Math.abs(other.x - enemy.x) < 1.65);
      for (const ally of nearby.slice(0, 2)) {
        ally.shield = Math.max(ally.shield, Math.max(25, ally.maxHp * 0.25));
      }
      return;
    }
    enemy.ability = 10;
    const lanes = [enemy.row - 1, enemy.row + 1].filter(row => row >= 0 && row < ROWS);
    for (const row of lanes) spawn(run, "runner", row, Math.min(COLS + 0.2, enemy.x + 1.8));
    events.push({ type: "summon", row: enemy.row, x: enemy.x });
  }

  function breached(run, enemy, events) {
    const row = enemy.row;
    if (run.gates[row]) {
      run.gates[row] = false;
      events.push({ type: "gate", row });
      // A spent gate clears one lane and leaves the other lanes in play.
      for (const other of run.enemies) {
        if (other.row === row && other.hp > 0) hit(run, other, Infinity, "gate", events);
      }
      return;
    }
    enemy.hp = 0;
    run.core = Math.max(0, run.core - ENEMIES[enemy.kind].breach);
    events.push({ type: "breach", row, core: run.core });
    if (run.core === 0) run.phase = "lost";
  }

  function moveEnemies(run, dt, events) {
    const settings = DIFFICULTIES[run.difficulty];
    const attackScale = settings.attack * (1 + (run.wave - 1) * 0.045);
    const speedScale = settings.speed * (1 + Math.min(0.55, (run.wave - 1) * 0.017));
    const count = run.enemies.length;
    for (let i = 0; i < count; i += 1) {
      const enemy = run.enemies[i];
      if (enemy.hp <= 0 || run.phase === "lost") continue;
      const definition = ENEMIES[enemy.kind];
      const dx = definition.speed * speedScale * (enemy.slow > 0 ? 0.52 : 1) * dt;
      enemy.slow = Math.max(0, enemy.slow - dt);
      const column = Math.min(COLS - 1, Math.floor(enemy.x - 0.43));
      const index = enemy.row * COLS + column;
      const tower = column >= 0 && enemy.x - dx <= column + 0.96 ? run.cells[index] : null;
      enemy.blocking = Boolean(tower);
      if (tower) {
        enemy.x = Math.min(enemy.x, column + 0.955);
        tower.hp -= definition.attack * attackScale * dt;
        if (tower.hp <= 0) {
          events.push({ type: "break", row: enemy.row, x: column + 0.5 });
          run.cells[index] = null;
        }
      } else {
        enemy.x -= dx;
        if (enemy.x < -0.28) {
          breached(run, enemy, events);
          continue;
        }
      }
      enemyAbility(run, enemy, dt, events);
    }
    run.enemies = run.enemies.filter(enemy => enemy.hp > 0);
  }

  function clearWave(run, events) {
    const bonus = 30 + Math.min(48, run.wave * 4);
    run.energy += bonus;
    run.cleared = run.wave;
    run.queue = [];
    events.push({ type: "clear", wave: run.wave, bonus });
    if (run.mode === "campaign" && run.wave === CAMPAIGN_WAVES) {
      run.phase = "won";
      return;
    }
    if (run.wave % 3 === 0) {
      const available = Object.keys(RESEARCH).filter(key => (run.tech[key] || 0) < 2);
      const random = randomFor(run.seed ^ Math.imul(run.wave, 0xe2c7b32b));
      run.choices = shuffle(available, random).slice(0, 3);
      if (run.choices.length > 0) {
        run.phase = "research";
        return;
      }
    }
    run.wave += 1;
    run.phase = "prep";
  }

  function step(run, dt, events) {
    if (run.phase !== "battle") return;
    run.time += dt;
    run.elapsed += dt;
    run.incomeClock += dt;
    if (run.incomeClock >= 3.25) {
      run.incomeClock -= 3.25;
      run.energy += Math.round(DIFFICULTIES[run.difficulty].income * (1 + 0.25 * (run.tech.dynamo || 0)));
    }
    while (run.nextSpawn < run.queue.length && run.queue[run.nextSpawn].at <= run.elapsed) {
      const next = run.queue[run.nextSpawn];
      spawn(run, next.kind, next.row);
      run.nextSpawn += 1;
    }
    fireTowers(run, dt, events);
    moveEnemies(run, dt, events);
    if (run.phase === "battle" && run.nextSpawn === run.queue.length && run.enemies.length === 0) clearWave(run, events);
  }

  return {
    ROWS, COLS, CAMPAIGN_WAVES, MAX_LEVEL, DIFFICULTIES, TOWERS, ENEMIES, RESEARCH,
    createRun, wavePlan, startWave, updateResearch, buildProblem, build, upgradeCost, upgrade, refund, sell, step,
  };
})();
