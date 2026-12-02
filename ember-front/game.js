"use strict";

(() => {
  const {
    ROWS, COLS, CAMPAIGN_WAVES, DIFFICULTIES, TOWERS, ENEMIES, RESEARCH,
    createRun, wavePlan, startWave, buildProblem, build, upgradeCost, upgrade, refund, sell, updateResearch, step,
  } = EmberFront;
  const IDS = [
    "energy", "income", "core", "core-max", "core-meter", "wave", "wave-total", "wave-note",
    "phase-label", "field", "battle", "tiles", "briefing", "begin", "fresh", "speed", "pause", "launch", "restart",
    "overlay", "overlay-title", "overlay-kicker", "overlay-copy", "overlay-actions", "field-guide", "announcer",
    "settings", "settings-detail", "intel", "intel-title", "intel-total", "lane-pips", "enemy-mix", "tech-log",
    "inspect-title", "inspect-loc", "inspect-copy", "inspect-stats", "inspect-actions", "upgrade", "sell",
    "arsenal", "record-mode", "record-wave", "record-caption", "manual", "help", "close-help",
    "restart-dialog", "cancel-restart", "confirm-restart", "sound",
  ];
  const ui = Object.fromEntries(IDS.map(id => [id, document.getElementById(id)]));
  const modes = { campaign: "战役", endless: "无尽" };
  const difficulties = {
    scout: "更多起始与持续能量，敌军更弱。",
    standard: "每条防线有一次应急闸。",
    blackout: "敌军更强，起始能量更少，没有应急闸。",
  };
  const phaseNames = { idle: "待命", prep: "布防", battle: "交火", research: "研究", won: "完成", lost: "失守", paused: "暂停" };
  const storage = { run: "ember-front:run:v1", profile: "ember-front:profile:v1" };
  const towerKinds = Object.keys(TOWERS);
  const tiles = [];
  const modules = new Map();
  const battlefield = new EmberArt.Battlefield(ui.battle, ui.field);
  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  const view = {
    pick: null, hover: null, inspect: null, threats: [], effects: [], motion: !motionPreference.matches,
  };
  const defaultGuide = "敌人从右侧进入。部署防御，保护左侧反应堆。";
  const stepSize = 0.04;

  const storedProfile = readStorage(storage.profile);
  const profile = storedProfile && typeof storedProfile === "object" ? storedProfile : {};
  if (!profile.records || typeof profile.records !== "object") profile.records = {};
  let saved = validSave(readStorage(storage.run));
  let run = null;
  let plan = [];
  let paused = false;
  let speed = 1;
  let focusIndex = 0;
  let overlayState = "";
  let intelState = "";
  let techState = "";
  let previousFrame = performance.now();
  let accumulator = 0;
  let lastUpdate = 0;
  let lastSave = 0;
  let dirty = true;
  let audio;
  let lastTone = 0;

  function readStorage(key) {
    try {
      return JSON.parse(localStorage.getItem(key));
    } catch {
      return null;
    }
  }

  function writeStorage(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Play still works when browser storage is unavailable.
    }
  }

  function validSave(value) {
    if (!value || value.version !== 1 || !Object.hasOwn(modes, value.mode)
      || !Object.hasOwn(DIFFICULTIES, value.difficulty) || !["prep", "battle", "research"].includes(value.phase)) return null;
    if (!Array.isArray(value.cells) || value.cells.length !== ROWS * COLS
      || !value.cells.every(cell => cell === null || Object.hasOwn(TOWERS, cell.kind))
      || !Array.isArray(value.gates) || !Array.isArray(value.relays) || !Array.isArray(value.choices)
      || !value.choices.every(kind => Object.hasOwn(RESEARCH, kind))
      || !Array.isArray(value.queue) || !Array.isArray(value.enemies)
      || !value.enemies.every(enemy => enemy && Object.hasOwn(ENEMIES, enemy.kind))
      || !Number.isFinite(value.energy) || !Number.isInteger(value.wave) || !value.tech
      || !Object.keys(value.tech).every(kind => Object.hasOwn(RESEARCH, kind))) return null;
    return value;
  }

  function persist() {
    if (run) writeStorage(storage.run, ["won", "lost"].includes(run.phase) ? null : run);
    lastSave = performance.now();
  }

  function node(tag, className, content) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (content !== undefined) element.textContent = content;
    return element;
  }

  function text(id, value) {
    const content = String(value);
    if (ui[id].textContent !== content) ui[id].textContent = content;
  }

  function settings() {
    return {
      mode: document.querySelector('input[name="mode"]:checked').value,
      difficulty: document.querySelector('input[name="difficulty"]:checked').value,
    };
  }

  function useSettings(value) {
    for (const key of ["mode", "difficulty"]) {
      const radio = Array.from(document.getElementsByName(key)).find(input => input.value === value?.[key]);
      if (radio) radio.checked = true;
    }
  }

  function labelFor(index) {
    return (Math.floor(index / COLS) + 1) + " 路 · " + (index % COLS + 1) + " 格";
  }

  function status(message, tone = "") {
    text("field-guide", message);
    ui["field-guide"].dataset.tone = tone;
    text("announcer", message);
  }

  function initBoard() {
    for (let row = 0; row < ROWS; row += 1) {
      const rowElement = node("div", "tile-row");
      rowElement.setAttribute("role", "row");
      for (let column = 0; column < COLS; column += 1) {
        const index = row * COLS + column;
        const cell = node("div", "tile-cell");
        cell.setAttribute("role", "gridcell");
        const tile = node("button", "tile");
        tile.type = "button";
        tile.tabIndex = index === 0 ? 0 : -1;
        tile.setAttribute("aria-label", labelFor(index));
        tile.addEventListener("click", () => useTile(index));
        tile.addEventListener("focus", () => {
          tiles[focusIndex].tabIndex = -1;
          focusIndex = index;
          tile.tabIndex = 0;
          view.hover = index;
          dirty = true;
        });
        tile.addEventListener("blur", () => {
          view.hover = null;
          dirty = true;
        });
        tile.addEventListener("pointerenter", event => {
          if (event.pointerType !== "mouse") return;
          view.hover = index;
          dirty = true;
        });
        cell.append(tile);
        rowElement.append(cell);
        tiles.push(tile);
      }
      ui.tiles.append(rowElement);
    }
    ui.tiles.addEventListener("pointerleave", () => {
      view.hover = document.activeElement === tiles[focusIndex] ? focusIndex : null;
      dirty = true;
    });
    ui.tiles.addEventListener("keydown", event => {
      const row = Math.floor(focusIndex / COLS);
      const column = focusIndex % COLS;
      const next = {
        ArrowLeft: row * COLS + Math.max(0, column - 1),
        ArrowRight: row * COLS + Math.min(COLS - 1, column + 1),
        ArrowUp: Math.max(0, row - 1) * COLS + column,
        ArrowDown: Math.min(ROWS - 1, row + 1) * COLS + column,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      tiles[next].focus({ preventScroll: true });
    });
  }

  function initModules() {
    towerKinds.forEach((kind, index) => {
      const definition = TOWERS[kind];
      const button = node("button", "module");
      button.type = "button";
      button.style.setProperty("--module-color", definition.color);
      button.setAttribute("aria-pressed", "false");
      button.setAttribute("aria-label", definition.name + "，" + definition.role + "，需要 " + definition.cost + " 能量");
      button.title = definition.description;
      const icon = node("canvas");
      icon.setAttribute("aria-hidden", "true");
      EmberArt.makeModuleIcon(icon, kind);
      const key = node("kbd", "", index + 1);
      key.setAttribute("aria-hidden", "true");
      button.append(icon, key, node("strong", "", definition.name), node("span", "module-role", definition.role),
        node("span", "module-cost", "ϟ " + definition.cost));
      button.addEventListener("click", () => pickModule(kind));
      modules.set(kind, button);
      ui.arsenal.append(button);
    });
  }

  function refreshBoard() {
    if (!run) return;
    tiles.forEach((tile, index) => {
      const tower = run.cells[index];
      const detail = tower ? TOWERS[tower.kind].name + " " + tower.level + " 级" : "空地";
      const relay = run.relays.includes(index) ? "，导能格" : "";
      const label = labelFor(index) + "，" + detail + relay;
      if (tile.getAttribute("aria-label") !== label) tile.setAttribute("aria-label", label);
    });
  }

  function pickModule(kind) {
    view.pick = view.pick === kind ? null : kind;
    view.inspect = null;
    if (view.pick) {
      status(run ? "已选择" + TOWERS[kind].name + "。点空地部署，点已有设施可查看升级。" : "进入布防后可部署" + TOWERS[kind].name + "。");
      play("pick");
    } else {
      status(run ? "模块选择已取消。" : defaultGuide);
    }
    refresh();
  }

  function useTile(index) {
    if (!run || paused || !["prep", "battle"].includes(run.phase)) return;
    const tower = run.cells[index];
    if (tower) {
      view.inspect = index;
      view.pick = null;
      status(labelFor(index) + " · " + TOWERS[tower.kind].name + " " + tower.level + " 级");
      refresh();
      return;
    }
    view.inspect = null;
    if (!view.pick) {
      status(run.relays.includes(index) ? labelFor(index) + " · 导能格。先选择一个模块。" : "先选择一个模块，再点空地。");
      refresh();
      return;
    }
    const problem = buildProblem(run, index, view.pick);
    if (problem) {
      status(problem, "warn");
      refresh();
      return;
    }
    if (build(run, index, view.pick)) {
      status("已部署" + TOWERS[view.pick].name + " · " + labelFor(index));
      play("build");
      persist();
      refresh();
    }
  }

  function changeTower(action) {
    if (paused || view.inspect === null) return;
    const index = view.inspect;
    const tower = run?.cells[index];
    if (!tower) return;
    const name = TOWERS[tower.kind].name;
    if (action === "upgrade" && upgrade(run, index)) {
      status(name + "已升到 " + tower.level + " 级。");
      play("build");
    } else if (action === "sell" && sell(run, index)) {
      status("已回收" + name + "，获得 " + refund(tower) + " 能量。");
      view.inspect = null;
      play("pick");
    } else return;
    if (ui["inspect-actions"].contains(document.activeElement) && (action === "sell" || upgradeCost(tower) === null)) {
      tiles[index].focus({ preventScroll: true });
    }
    persist();
    refresh();
  }

  function updateCoreMeter(core, maximum) {
    if (ui["core-meter"].childElementCount !== maximum) {
      ui["core-meter"].replaceChildren(...Array.from({ length: maximum }, () => node("i")));
    }
    Array.from(ui["core-meter"].children).forEach((element, index) => element.classList.toggle("on", index < core));
    ui["core-meter"].dataset.critical = String(core <= 2);
  }

  function refreshInspector() {
    const tower = run && view.inspect !== null ? run.cells[view.inspect] : null;
    const kind = tower?.kind || view.pick;
    const definition = kind ? TOWERS[kind] : null;
    const showActions = Boolean(tower && !paused && (run.phase === "prep" || run.phase === "battle"));
    ui["inspect-actions"].hidden = !showActions;
    ui["inspect-stats"].hidden = !tower;
    text("inspect-title", definition?.name || "布防建议");
    text("inspect-loc", tower ? labelFor(view.inspect) : definition?.role || "");
    text("inspect-copy", definition?.description || "看攻势预报，再布置储能井与炮塔。装甲墙可以拖住敌人，保护后方火力。");
    if (tower) {
      const cost = upgradeCost(tower);
      text("inspect-stats", tower.level + " 级 · 耐久 " + Math.ceil(tower.hp) + " / " + tower.maxHp);
      text("upgrade", cost === null ? "已满级" : "升级 ϟ " + cost);
      ui.upgrade.disabled = cost === null || cost > run.energy;
      text("sell", "回收 +" + refund(tower));
    }
  }

  function refreshIntel() {
    ui.intel.hidden = !run;
    if (!run) return;
    const inBattle = run.phase === "battle";
    const entries = inBattle ? [...run.enemies, ...run.queue.slice(run.nextSpawn)] : run.phase === "prep" ? plan : [];
    const counts = Array(ROWS).fill(0);
    const mix = {};
    for (const enemy of entries) {
      counts[enemy.row] += 1;
      mix[enemy.kind] = (mix[enemy.kind] || 0) + 1;
    }
    view.threats = counts;
    const signature = JSON.stringify([run.phase, counts, mix]);
    if (signature !== intelState) {
      intelState = signature;
      text("intel-title", inBattle ? "剩余威胁" : "攻势预报");
      text("intel-total", entries.length > 0 ? "共 " + entries.length + " 名" : "路线已清空");
      ui["lane-pips"].replaceChildren(...counts.map((count, row) => {
        const pip = node("div", "lane-pip" + (count > 0 ? " hot" : ""));
        pip.append(node("span", "", (row + 1) + " 路"), node("strong", "", count));
        return pip;
      }));
      ui["enemy-mix"].replaceChildren(...Object.keys(ENEMIES).filter(kind => mix[kind]).map(kind => {
        const enemy = ENEMIES[kind];
        const label = node("li", "", enemy.name + " ×" + mix[kind]);
        label.style.setProperty("--enemy-color", enemy.color);
        label.title = enemy.detail;
        return label;
      }));
    }
    const technologies = Object.entries(run.tech);
    const techSignature = JSON.stringify(technologies);
    if (techSignature !== techState) {
      techState = techSignature;
      ui["tech-log"].hidden = technologies.length === 0;
      text("tech-log", "研究 · " + technologies.map(([kind, count]) => RESEARCH[kind].name + (count > 1 ? " ×" + count : "")).join("、"));
    }
  }

  function recordKey(mode, difficulty) {
    return mode + ":" + difficulty;
  }

  function recordRun() {
    if (!run.cleared) return;
    const key = recordKey(run.mode, run.difficulty);
    const previous = profile.records[key];
    if (!previous || run.cleared > previous.wave || (run.cleared === previous.wave && run.core > previous.core)) {
      profile.records[key] = { wave: run.cleared, core: run.core };
      writeStorage(storage.profile, profile);
    }
  }

  function showRecord(mode, difficulty) {
    const record = profile.records[recordKey(mode, difficulty)];
    text("record-mode", modes[mode] + " · " + DIFFICULTIES[difficulty].name);
    text("record-wave", record?.wave ?? "—");
    text("record-caption", record ? "最高波次" : "等待挑战");
  }

  function button(label, tone, action) {
    const element = node("button", "button " + tone, label);
    element.type = "button";
    element.addEventListener("click", action);
    return element;
  }

  function showOverlay() {
    const state = !run ? "" : paused ? "paused" : ["research", "won", "lost"].includes(run.phase) ? run.phase : "";
    if (state === overlayState) return;
    overlayState = state;
    ui.overlay.hidden = !state;
    ui.tiles.inert = Boolean(state);
    if (!state) return;
    const label = modes[run.mode] + " · " + DIFFICULTIES[run.difficulty].name;
    ui["overlay-actions"].replaceChildren();
    if (state === "research") {
      text("overlay-kicker", "已守住 " + run.cleared + " 波");
      text("overlay-title", "选择一项研究");
      text("overlay-copy", "研究效果持续本局。");
      for (const kind of run.choices) {
        const item = RESEARCH[kind];
        const option = node("button", "tech-option");
        option.type = "button";
        option.style.setProperty("--tech-color", item.color);
        const mark = node("span", "tech-mark", item.mark);
        mark.setAttribute("aria-hidden", "true");
        option.append(mark, node("strong", "", item.name), node("span", "tech-detail", item.detail));
        option.addEventListener("click", () => {
          if (!updateResearch(run, kind)) return;
          plan = wavePlan(run);
          status("研究完成 · " + item.name + "。准备应对第 " + run.wave + " 波。");
          play("build");
          persist();
          refresh();
          ui.launch.focus({ preventScroll: true });
        });
        ui["overlay-actions"].append(option);
      }
    } else if (state === "paused") {
      text("overlay-kicker", label);
      text("overlay-title", "作战暂停");
      text("overlay-copy", "战场停在当前时刻。");
      ui["overlay-actions"].append(button("继续作战", "primary", togglePause), button("重新布防", "outline", askRestart));
    } else {
      const won = state === "won";
      text("overlay-kicker", label);
      text("overlay-title", won ? "前哨守住了" : "反应堆失守");
      const seconds = Math.floor(run.time);
      const duration = Math.floor(seconds / 60) + " 分 " + seconds % 60 + " 秒";
      text("overlay-copy", "守住 " + run.cleared + " 波 · 击破 " + run.kills + " 名敌人 · 作战 " + duration);
      ui["overlay-actions"].append(button("返回任务设置", "primary", returnToBriefing));
    }
    if (!document.hidden) ui["overlay-title"].focus({ preventScroll: true });
  }

  function refresh() {
    const selected = run || settings();
    const difficulty = DIFFICULTIES[selected.difficulty];
    const phase = paused ? "paused" : run?.phase || "idle";
    const active = Boolean(run);
    ui.briefing.hidden = active;
    ui.tiles.hidden = !active;
    ui.settings.hidden = active;
    ui.field.dataset.active = String(active);
    ui.field.dataset.building = String(Boolean(view.pick));
    ui.field.closest(".layout").dataset.playing = String(active);
    ui["phase-label"].dataset.state = phase;
    text("phase-label", phaseNames[phase]);
    text("energy", run?.energy ?? difficulty.start);
    text("income", "每 3.25 秒 +" + Math.round(difficulty.income * (1 + 0.25 * (run?.tech.dynamo || 0))));
    text("core", run?.core ?? difficulty.core);
    text("core-max", " / " + difficulty.core);
    updateCoreMeter(run?.core ?? difficulty.core, difficulty.core);
    text("wave", String(run?.wave ?? 1).padStart(2, "0"));
    text("wave-total", selected.mode === "campaign" ? " / " + CAMPAIGN_WAVES : " / ∞");
    text("wave-note", phase === "battle" ? "已投入 " + run.nextSpawn + " / " + run.queue.length : phaseNames[phase]);
    text("settings-detail", (selected.mode === "campaign" ? "12 波攻势。" : "敌军逐波加强。") + difficulties[selected.difficulty]);
    text("begin", saved ? "继续上次任务" : "进入布防");
    ui.fresh.hidden = !saved;
    ui.speed.disabled = !run || !["prep", "battle"].includes(run.phase) || paused;
    ui.pause.disabled = !run || run.phase !== "battle";
    ui.restart.hidden = !run || run.phase === "lost" || run.phase === "won";
    text("speed", speed + "×");
    ui.speed.setAttribute("aria-pressed", String(speed === 2));
    text("pause", paused ? "继续" : "暂停");
    ui.launch.hidden = phase !== "prep";
    if (run?.phase === "prep") text("launch", "启动第 " + run.wave + " 波");
    for (const [kind, module] of modules) {
      module.setAttribute("aria-pressed", String(view.pick === kind));
      module.dataset.poor = String((run?.energy ?? difficulty.start) < TOWERS[kind].cost);
    }
    refreshBoard();
    refreshIntel();
    refreshInspector();
    showRecord(selected.mode, selected.difficulty);
    showOverlay();
    dirty = true;
  }

  function resetView() {
    plan = [];
    intelState = "";
    techState = "";
    paused = false;
    speed = 1;
    accumulator = 0;
    view.hover = null;
    view.inspect = null;
    view.effects = [];
  }

  function begin(resume) {
    resetView();
    run = resume && saved ? saved : createRun({ ...settings(), seed: crypto.getRandomValues(new Uint32Array(1))[0] });
    saved = null;
    useSettings(run);
    if (run.phase === "prep") plan = wavePlan(run);
    if (resume) view.pick = null;
    status(run.phase === "prep" ? "看攻势预报，选好模块再开始这一波。" : "已恢复第 " + run.wave + " 波。");
    unlockAudio();
    persist();
    refresh();
    if (run.phase !== "research") tiles[focusIndex].focus({ preventScroll: true });
  }

  function returnToBriefing() {
    resetView();
    run = null;
    saved = null;
    view.pick = null;
    writeStorage(storage.run, null);
    status(defaultGuide);
    refresh();
    ui.begin.focus({ preventScroll: true });
  }

  function askRestart() {
    if (run?.phase === "battle" && !paused) togglePause();
    ui["restart-dialog"].showModal();
  }

  function launch() {
    if (!run || !startWave(run)) return;
    accumulator = 0;
    status("第 " + run.wave + " 波开始。作战中仍可建造和升级。");
    play(run.wave % 6 === 0 ? "warning" : "build");
    persist();
    refresh();
    tiles[focusIndex].focus({ preventScroll: true });
  }

  function togglePause() {
    if (!run || run.phase !== "battle") return;
    paused = !paused;
    accumulator = 0;
    if (paused) persist();
    else unlockAudio();
    refresh();
    if (!paused && !document.hidden) tiles[focusIndex].focus({ preventScroll: true });
  }

  function unlockAudio() {
    if (!profile.sound || !window.AudioContext) return;
    try {
      audio ||= new AudioContext();
      if (audio.state === "suspended") audio.resume().catch(() => {});
    } catch {
      // Missing audio support does not interrupt play.
    }
  }

  function play(kind) {
    if (!profile.sound || !audio || audio.state !== "running") return;
    if (kind === "shot" && audio.currentTime - lastTone < 0.11) return;
    lastTone = audio.currentTime;
    const tones = {
      pick: [510, 630, 0.09, 0.035],
      build: [320, 680, 0.17, 0.052],
      warning: [220, 90, 0.33, 0.083],
      shot: [465, 210, 0.072, 0.028],
      clear: [430, 890, 0.26, 0.066],
    };
    const [from, to, duration, volume] = tones[kind];
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = kind === "warning" ? "triangle" : "sine";
    oscillator.frequency.setValueAtTime(from, lastTone);
    oscillator.frequency.exponentialRampToValueAtTime(to, lastTone + duration);
    gain.gain.setValueAtTime(volume, lastTone);
    gain.gain.exponentialRampToValueAtTime(0.001, lastTone + duration);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(lastTone);
    oscillator.stop(lastTone + duration);
  }

  function refreshSound() {
    ui.sound.setAttribute("aria-pressed", String(Boolean(profile.sound)));
    text("sound", profile.sound ? "音效开" : "音效关");
  }

  function applyEvents(events) {
    for (const event of events) {
      if (event.type === "clear") {
        status("第 " + event.wave + " 波已守住，获得 " + event.bonus + " 能量。");
        play("clear");
      } else if (event.type === "breach") {
        status("第 " + (event.row + 1) + " 路被突破，反应堆剩余 " + event.core + " 耐久。", "warn");
        play("warning");
      } else if (event.type === "gate") {
        status("第 " + (event.row + 1) + " 路应急闸已触发，这一路的敌人已清除。", "warn");
        play("warning");
      } else if (event.type === "summon") {
        status("熔核泰坦正在向相邻路线派出疾行者。", "warn");
        play("warning");
      } else if (event.type === "shot") play("shot");
      if (event.type !== "clear") {
        const duration = event.type === "shot" ? 0.18 : event.type === "gate" ? 0.65 : 0.75;
        view.effects.push({ ...event, age: 0, duration });
      }
    }
    if (view.effects.length > 130) view.effects = view.effects.slice(-130);
  }

  function animate(now) {
    const frameTime = Math.min(0.1, (now - previousFrame) / 1000);
    previousFrame = now;
    if (run && !paused && !ui.manual.open && !ui["restart-dialog"].open && !document.hidden) {
      if (run.phase === "battle") {
        const events = [];
        accumulator += frameTime * speed;
        while (accumulator >= stepSize && run.phase === "battle") {
          step(run, stepSize, events);
          accumulator -= stepSize;
        }
        applyEvents(events);
        dirty = true;
        if (run.phase !== "battle") {
          if (run.phase === "prep") plan = wavePlan(run);
          view.inspect = null;
          recordRun();
          persist();
          refresh();
        } else if (now - lastUpdate >= 125) {
          lastUpdate = now;
          refresh();
        }
        if (now - lastSave >= 5000) persist();
      }
      if (view.effects.length) {
        view.effects = view.effects.filter(effect => {
          effect.age += frameTime;
          return effect.age < effect.duration;
        });
        dirty = true;
      }
    }
    if (run && dirty) {
      battlefield.draw(run, view);
      dirty = false;
    }
    requestAnimationFrame(animate);
  }

  initBoard();
  initModules();
  useSettings(profile.settings || saved);
  if (saved) status("已存档 · " + modes[saved.mode] + " · " + DIFFICULTIES[saved.difficulty].name + " · 第 " + saved.wave + " 波");
  refreshSound();
  refresh();
  new ResizeObserver(() => { dirty = true; }).observe(ui.field);
  motionPreference.addEventListener("change", event => { view.motion = !event.matches; dirty = true; });

  ui.settings.addEventListener("change", () => {
    profile.settings = settings();
    writeStorage(storage.profile, profile);
    refresh();
  });
  ui.sound.addEventListener("click", () => {
    profile.sound = !profile.sound;
    unlockAudio();
    play("pick");
    refreshSound();
    writeStorage(storage.profile, profile);
  });
  ui.begin.addEventListener("click", () => begin(Boolean(saved)));
  ui.fresh.addEventListener("click", askRestart);
  ui.restart.addEventListener("click", askRestart);
  ui.launch.addEventListener("click", launch);
  ui.pause.addEventListener("click", togglePause);
  ui.speed.addEventListener("click", () => { speed = speed === 1 ? 2 : 1; refresh(); });
  ui.upgrade.addEventListener("click", () => changeTower("upgrade"));
  ui.sell.addEventListener("click", () => changeTower("sell"));
  ui.help.addEventListener("click", () => {
    if (run?.phase === "battle" && !paused) togglePause();
    ui.manual.showModal();
  });
  ui["close-help"].addEventListener("click", () => ui.manual.close());
  ui["cancel-restart"].addEventListener("click", () => ui["restart-dialog"].close());
  ui["confirm-restart"].addEventListener("click", () => {
    ui["restart-dialog"].close();
    if (run) returnToBriefing();
    else begin(false);
  });
  document.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || ui.manual.open || ui["restart-dialog"].open) return;
    if (event.code === "Space" && run?.phase === "battle"
      && (event.target === document.body || event.target === ui["overlay-title"] || event.target.classList.contains("tile"))) {
      event.preventDefault();
      togglePause();
    }
    if (event.key === "Escape" && !paused && (view.pick || view.inspect !== null)) {
      view.pick = null;
      view.inspect = null;
      status("选择已清除。");
      refresh();
    }
    if (/^[1-6]$/.test(event.key) && !paused && (!run || ["prep", "battle"].includes(run.phase))) {
      pickModule(towerKinds[Number(event.key) - 1]);
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && run?.phase === "battle" && !paused) togglePause();
  });
  window.addEventListener("pagehide", persist);
  requestAnimationFrame(animate);
})();
