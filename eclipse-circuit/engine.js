(() => {
  "use strict";

  const columns = 11;
  const rows = 7;
  const size = columns * rows;
  const directions = Object.freeze({
    up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0]
  });
  const sectors = ["外环", "天线阵列", "信号舱", "磁力廊", "反应堆", "影区"];
  const modules = {
    thruster: { name: "跃迁增幅器", description: "冲刺距离上限提高到 3 格。", limit: 1 },
    capacitor: { name: "循环电容", description: "冲刺冷却缩短到 2 回合。", limit: 1 },
    shield: { name: "相位外壳", description: "每个扇区抵挡第一次脉冲伤害。", limit: 1 },
    magnet: { name: "引力线圈", description: "同时回收落点上下左右的晶核。", limit: 1 },
    armor: { name: "备用装甲", description: "完整度上限 +1，立即修复 1 点。", limit: 2 },
    prism: { name: "棱镜阵列", description: "每颗晶核的分数提高 50%。", limit: 2 },
    battery: { name: "储备电池", description: "以后每个扇区的失稳倒计时 +3。", limit: 2 },
    cache: { name: "数据缓存", description: "立即获得 350 分。" },
    repair: { name: "应急维修", description: "立即修复最多 2 点完整度。" },
    resupply: { name: "综合补给", description: "立即获得 175 分并修复 1 点完整度。" }
  };

  function hash(text) {
    let value = 2166136261;
    for (const character of text) {
      value = Math.imul(value ^ character.charCodeAt(0), 16777619);
    }
    return value >>> 0;
  }

  function random(seed) {
    return () => {
      seed = (seed + 0x6D2B79F5) >>> 0;
      let value = Math.imul(seed ^ (seed >>> 15), seed | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(values, rng) {
    const result = [...values];
    for (let i = result.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  function offset(index, dx, dy) {
    const x = index % columns + dx;
    const y = Math.floor(index / columns) + dy;
    return x >= 0 && x < columns && y >= 0 && y < rows ? y * columns + x : -1;
  }

  function neighbors(index) {
    return Object.values(directions)
      .map(([dx, dy]) => offset(index, dx, dy))
      .filter((cell) => cell >= 0);
  }

  function distances(start, walls) {
    const result = new Map([[start, 0]]);
    const queue = [start];
    for (let i = 0; i < queue.length; i += 1) {
      const cell = queue[i];
      for (const next of neighbors(cell)) {
        if (walls.has(next) || result.has(next)) continue;
        result.set(next, result.get(cell) + 1);
        queue.push(next);
      }
    }
    return result;
  }

  function makeBoard(seed, depth, battery) {
    const rng = random(hash(seed + "/sector/" + depth));
    const corners = [12, 20, 56, 64];
    const entry = Math.floor(rng() * corners.length);
    const start = corners[entry];
    const exit = corners[corners.length - 1 - entry];
    const reserved = new Set([start, exit, ...neighbors(start), ...neighbors(exit)]);
    const cells = Array.from({ length: size }, (_, index) => index);
    const walls = new Set();
    const wallTarget = Math.min(21, 10 + depth * 2);

    for (const candidate of shuffle(cells, rng)) {
      if (reserved.has(candidate)) continue;
      walls.add(candidate);
      if (distances(start, walls).size !== size - walls.size) walls.delete(candidate);
      if (walls.size === wallTarget) break;
    }

    const quota = Math.min(6, 3 + Math.floor((depth - 1) / 2));
    const distanceFromStart = distances(start, walls);
    const open = shuffle(cells.filter((cell) => !walls.has(cell) && cell !== exit && cell !== start), rng);
    const nearby = open.find((cell) => distanceFromStart.get(cell) === 2);
    const crystals = [nearby, ...open.filter((cell) => distanceFromStart.get(cell) >= 3).slice(0, quota + 1)];

    let current = start;
    let routeLength = 0;
    const unvisited = new Set(crystals);
    for (let i = 0; i < quota; i += 1) {
      const steps = distances(current, walls);
      const next = [...unvisited].reduce((closest, cell) => steps.get(cell) < steps.get(closest) ? cell : closest);
      routeLength += steps.get(next);
      unvisited.delete(next);
      current = next;
    }
    routeLength += distances(current, walls).get(exit);
    const limit = Math.max(25 + (quota - 3) * 2, routeLength + Math.max(8, 13 - depth)) + battery * 3;

    return { start, exit, walls: [...walls], crystals, quota, limit };
  }

  function forecast(run) {
    if (run.turn === 0) return { cells: [], label: "" };

    const rng = random(hash(run.seed + "/" + run.depth + "/pulse/" + run.turn));
    const walls = new Set(run.board.walls);
    const escape = shuffle(neighbors(run.player).filter((cell) => !walls.has(cell)), rng);
    const danger = new Set();
    const line = run.turn % (run.depth <= 2 ? 3 : 2) === 0;
    const sweep = (horizontal, coordinate) => {
      const length = horizontal ? columns : rows;
      for (let i = 0; i < length; i += 1) {
        danger.add(horizontal ? coordinate * columns + i : i * columns + coordinate);
      }
    };
    const pulse = (center, radius) => {
      danger.add(center);
      for (const [dx, dy] of Object.values(directions)) {
        for (let distance = 1; distance <= radius; distance += 1) {
          const cell = offset(center, dx * distance, dy * distance);
          if (cell >= 0) danger.add(cell);
        }
      }
    };

    if (line) {
      const horizontal = rng() < 0.5;
      const playerAxis = horizontal ? Math.floor(run.player / columns) : run.player % columns;
      const span = horizontal ? rows : columns;
      const coordinate = rng() < 0.75 ? playerAxis : Math.floor(rng() * span);
      sweep(horizontal, coordinate);
      if (run.depth >= 6 && run.turn % 4 === 0) {
        sweep(!horizontal, horizontal ? run.player % columns : Math.floor(run.player / columns));
      }
    } else {
      const tracked = run.depth >= 2 && run.turn % 3 === 1;
      const vicinity = [run.player, ...escape, ...escape.flatMap(neighbors)]
        .filter((cell) => !walls.has(cell));
      const center = tracked ? run.player : vicinity[Math.floor(rng() * vicinity.length)];
      pulse(center, run.depth >= 4 ? 2 : 1);
      if (run.depth >= 8 && run.turn % 3 === 2) {
        pulse(vicinity[Math.floor(rng() * vicinity.length)], 2);
      }
    }

    if (escape.every((cell) => danger.has(cell))) danger.delete(escape[0]);
    return { cells: [...danger].filter((cell) => !walls.has(cell)), label: line ? "扫描束" : "脉冲区" };
  }

  function dashRange(run) {
    return 2 + (run.modules.thruster || 0);
  }

  function maxHealth(run) {
    return 3 + (run.modules.armor || 0);
  }

  function nextSector(run) {
    run.board = makeBoard(run.seed, run.depth, run.modules.battery || 0);
    run.player = run.board.start;
    run.remaining = [...run.board.crystals];
    run.loot = 0;
    run.turn = 0;
    run.cooldown = 0;
    run.shield = Boolean(run.modules.shield);
    run.warning = forecast(run);
    run.phase = "playing";
    run.picks = [];
  }

  function newRun(mode, seed, day = "") {
    const run = { mode, seed, day, depth: 1, cleared: 0, health: 3, score: 0, modules: {}, cause: "" };
    nextSector(run);
    return run;
  }

  function openExit(run) {
    return run.loot >= run.board.quota;
  }

  function chooseOptions(run) {
    const unlocked = Object.keys(modules).filter((id) => (run.modules[id] || 0) < modules[id].limit);
    const rng = random(hash(run.seed + "/salvage/" + run.depth));
    const options = shuffle(unlocked, rng).slice(0, 3);
    if (options.length < 3) options.push("cache", "repair", "resupply");
    return options.slice(0, 3);
  }

  function selectModule(run, id) {
    if (run.phase !== "upgrade" || !run.picks.includes(id)) return false;

    if (id === "cache") {
      run.score += 350;
    } else if (id === "repair") {
      run.health = Math.min(maxHealth(run), run.health + 2);
    } else if (id === "resupply") {
      run.score += 175;
      run.health = Math.min(maxHealth(run), run.health + 1);
    } else {
      run.modules[id] = (run.modules[id] || 0) + 1;
      if (id === "armor") run.health += 1;
    }
    run.depth += 1;
    nextSector(run);
    return true;
  }

  function travel(run, direction, dash = false) {
    const vector = directions[direction];
    if (!vector || (dash && run.cooldown > 0)) return [];
    const path = [];
    const walls = new Set(run.board.walls);
    let cell = run.player;
    const distance = dash ? dashRange(run) : 1;
    for (let step = 0; step < distance; step += 1) {
      const next = offset(cell, ...vector);
      if (next < 0 || walls.has(next)) break;
      path.push(next);
      cell = next;
    }
    return path.length >= (dash ? 2 : 1) ? path : [];
  }

  function advance(run, direction, dash = false) {
    if (run.phase !== "playing") return { ok: false };
    if (direction === "wait") dash = false;
    if (dash && run.cooldown > 0) return { ok: false, reason: "冲刺还在冷却。" };
    const path = direction === "wait" ? [run.player] : travel(run, direction, dash);
    if (!path.length) {
      return { ok: false, reason: dash ? "冲刺需要同向至少两格畅通。换个方向，或取消冲刺。" : "这条路走不通。" };
    }

    const wasOpen = openExit(run);
    run.player = path.at(-1);
    run.turn += 1;
    run.cooldown = dash ? 3 - (run.modules.capacitor || 0) : Math.max(0, run.cooldown - 1);
    const reachable = new Set(path);
    if (run.modules.magnet) {
      for (const cell of neighbors(run.player)) reachable.add(cell);
    }
    const remainingBefore = run.remaining.length;
    run.remaining = run.remaining.filter((cell) => !reachable.has(cell));
    const collected = remainingBefore - run.remaining.length;
    run.loot += collected;
    run.score += collected * (120 + run.depth * 10) * (1 + (run.modules.prism || 0) * 0.5);

    const strikes = run.warning.cells;
    const hit = strikes.includes(run.player);
    const blocked = hit && run.shield;
    if (blocked) run.shield = false;
    if (hit && !blocked) run.health -= 1;

    let bonus = 0;
    if (run.health <= 0) {
      run.phase = "over";
      run.cause = "机体完整度耗尽";
    } else if (openExit(run) && run.player === run.board.exit) {
      run.cleared = run.depth;
      bonus = 400 + run.depth * 65 + (run.board.limit - run.turn) * 18;
      run.score += bonus;
      run.health = Math.min(maxHealth(run), run.health + 1);
      run.phase = "upgrade";
      run.picks = chooseOptions(run);
    } else if (run.turn >= run.board.limit) {
      run.phase = "over";
      run.cause = "扇区失稳";
    }

    run.warning = run.phase === "playing" ? forecast(run) : { cells: [], label: "" };
    return { ok: true, path, collected, hit, blocked, opened: !wasOpen && openExit(run), strikes, bonus, dash };
  }

  const api = {
    columns, rows, directions, sectors, modules, offset, neighbors, maxHealth, dashRange,
    newRun, openExit, selectModule, travel, advance
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else window.EclipseCircuit = api;
})();
