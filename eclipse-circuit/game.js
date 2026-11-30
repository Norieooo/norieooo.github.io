(() => {
  "use strict";

  const game = window.EclipseCircuit;
  const get = (id) => document.getElementById(id);
  const board = get("board");
  const cover = get("cover");
  const coverActions = get("cover-actions");
  const help = get("help-dialog");
  const modes = [...document.querySelectorAll("[data-mode]")];
  const controls = [...document.querySelectorAll("[data-action]")];
  const directions = { w: "up", a: "left", s: "down", d: "right", arrowup: "up", arrowleft: "left", arrowdown: "down", arrowright: "right" };
  const rotations = { up: 0, right: 90, down: 180, left: 270 };
  const storageKey = "eclipse-circuit.v1";
  const format = new Intl.NumberFormat("zh-CN");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const settings = load();
  const preview = game.newRun("expedition", "preview");
  const tiles = [];

  let mode = settings.mode;
  let run = null;
  let screen = "lobby";
  let restartFrom = "lobby";
  let armed = false;
  let facing = 0;
  let destinations = new Map();
  let audio;

  for (let index = 0; index < game.columns * game.rows; index += 1) {
    const tile = document.createElement("div");
    tile.className = "tile";
    tile.dataset.cell = index;
    tile.setAttribute("aria-hidden", "true");
    for (const className of ["glyph", "pilot"]) {
      const piece = document.createElement("span");
      piece.className = className;
      tile.append(piece);
    }
    tiles.push(tile);
  }
  board.append(...tiles);

  function dayKey() {
    return new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
  }

  function load() {
    const defaults = { mode: "expedition", sound: false, saves: {}, records: {} };
    try {
      const raw = JSON.parse(localStorage.getItem(storageKey));
      if (raw) {
        defaults.mode = raw.mode === "daily" ? "daily" : "expedition";
        defaults.sound = raw.sound === true;
        if (raw.saves && typeof raw.saves === "object") defaults.saves = raw.saves;
        if (raw.records && typeof raw.records === "object") defaults.records = raw.records;
      }
    } catch {
      return defaults;
    }
    return defaults;
  }

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings));
    } catch {
      // The running session also works when browser storage is unavailable.
    }
  }

  function savedRun() {
    const previous = settings.saves[mode];
    if (previous?.mode !== mode || !["playing", "upgrade"].includes(previous.phase)) return null;
    if (mode === "daily" && previous.day !== dayKey()) return null;
    return previous;
  }

  function bestRecord() {
    const record = settings.records[mode];
    if (record && (mode !== "daily" || record.day === dayKey())) return record;
    return { day: mode === "daily" ? dayKey() : "", score: 0, depth: 0 };
  }

  function storeRun() {
    settings.saves[mode] = run.phase === "over" ? null : run;
    if (mode !== "daily" || run.day === dayKey()) {
      const record = bestRecord();
      settings.records[mode] = {
        day: record.day,
        score: Math.max(record.score, run.score),
        depth: Math.max(record.depth, run.cleared)
      };
    }
    save();
  }

  function playing() {
    return screen === "run" && run?.phase === "playing" && !help.open;
  }

  function status(text, tone = "") {
    const message = get("status");
    message.textContent = text;
    message.dataset.tone = tone;
  }

  function displayHealth(state, healthLimit) {
    get("health-count").textContent = state.health + " / " + healthLimit;
    get("compact-health").textContent = state.health + "/" + healthLimit;
    drawMeter(get("health-meter"), healthLimit, state.health);
    const shield = get("shield");
    const compactShield = get("compact-shield");
    compactShield.hidden = !state.modules.shield;
    compactShield.textContent = state.shield ? "护盾就绪" : "护盾已消耗";
    compactShield.dataset.ready = state.shield;
    shield.hidden = !state.modules.shield;
    shield.textContent = state.shield ? "相位护盾就绪" : "本扇区的护盾已消耗";
  }

  function drawMeter(element, limit, amount) {
    if (element.children.length !== limit) {
      element.replaceChildren(...Array.from({ length: limit }, () => document.createElement("i")));
    }
    [...element.children].forEach((cell, index) => { cell.dataset.fill = index < amount; });
  }

  function drawHud(state) {
    const zonename = game.sectors[(state.depth - 1) % game.sectors.length];
    get("sector").textContent = "扇区 " + String(state.depth).padStart(2, "0") + " · " + zonename;
    const left = state.board.limit - state.turn;
    get("time-left").textContent = left;
    get("time-left").dataset.low = left <= 7;
    get("pause").disabled = !playing();
    const score = format.format(state.score);
    get("score").textContent = score;
    get("compact-score").textContent = score;
    displayHealth(state, game.maxHealth(state));
    const quota = state.board.quota;
    get("loot-count").textContent = state.loot + " / " + quota;
    get("compact-loot").textContent = state.loot + "/" + quota;
    drawMeter(get("loot-meter"), quota, state.loot);
    const open = game.openExit(state);
    get("exit-status").textContent = open ? "撤离点已解锁" : "撤离点未解锁";
    get("exit-status").dataset.open = open;

    const cooldown = state.cooldown;
    get("charge").textContent = cooldown ? cooldown + " 回合冷却" : "就绪";
    get("charge").dataset.cooling = cooldown > 0;
    get("dash-label").textContent = armed ? "取消冲刺" : "准备冲刺";
    get("dash-note").textContent = game.dashRange(state) === 2
      ? "一次跨过 2 格，只在落点判定脉冲。"
      : "一次跨过 2–3 格，只在落点判定脉冲。";
    const touchDash = get("touch-dash");
    touchDash.textContent = cooldown ? "冲刺 · " + cooldown : armed ? "取消冲刺" : "冲刺";
    for (const button of [get("dash"), touchDash]) {
      button.disabled = !playing() || cooldown > 0;
      button.setAttribute("aria-pressed", String(armed));
    }
    controls.forEach((button) => { button.disabled = !playing(); });

    const record = bestRecord();
    get("best-score").textContent = format.format(record.score);
    get("best-depth").textContent = record.depth;
    const installed = Object.entries(state.modules);
    get("module-list").hidden = installed.length === 0;
    get("module-items").replaceChildren(...installed.map(([id, level]) => {
      const item = document.createElement("li");
      item.textContent = game.modules[id].name + (level > 1 ? " ×" + level : "");
      item.title = game.modules[id].description;
      return item;
    }));
  }

  function drawBoard(state) {
    const { walls, exit } = state.board;
    const wallSet = new Set(walls);
    const danger = new Set(state.warning.cells);
    const loot = new Set(state.remaining);
    const open = game.openExit(state);
    destinations = new Map();
    if (playing()) {
      for (const direction of Object.keys(game.directions)) {
        const path = game.travel(state, direction, armed);
        if (path.length) destinations.set(path.at(-1), direction);
      }
    }
    for (let index = 0; index < tiles.length; index += 1) {
      const tile = tiles[index];
      const kind = wallSet.has(index) ? "wall" : index === exit ? "exit" : loot.has(index) ? "crystal" : "floor";
      tile.dataset.kind = kind;
      tile.dataset.warning = danger.has(index);
      tile.dataset.open = kind === "exit" && open;
      tile.dataset.player = index === state.player;
      tile.dataset.move = destinations.has(index) ? armed ? "dash" : "true" : "false";
    }
    board.style.setProperty("--facing", facing + "deg");
    const position = (cell) => "第 " + (Math.floor(cell / game.columns) + 1) + " 行第 " + (cell % game.columns + 1) + " 列";
    board.setAttribute("aria-label", "棋盘。飞行器在" + position(state.player) + "，撤离点在" + position(exit) +
      "。晶核在" + [...loot].map(position).join("、") + "。预警格：" + ([...danger].map(position).join("、") || "无"));
  }

  function addButton(text, callback, className = "primary-button", detail = "") {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = text;
    if (detail) {
      const info = document.createElement("span");
      info.textContent = detail;
      button.append(info);
    }
    button.addEventListener("click", callback);
    coverActions.append(button);
  }

  function drawCover(focus) {
    const phase = screen === "run" ? run.phase : screen;
    cover.hidden = phase === "playing";
    board.toggleAttribute("inert", !cover.hidden);
    if (phase === "playing") {
      if (focus) board.focus({ preventScroll: true });
      return;
    }
    cover.dataset.style = phase;
    coverActions.replaceChildren();
    const title = get("cover-title");
    const copy = get("cover-copy");
    if (phase === "lobby") {
      const resume = savedRun();
      title.textContent = mode === "daily" ? "每日挑战" : "准备出发";
      copy.textContent = resume ? "你在扇区 " + resume.depth + " 还有一段航程。" :
        "每次行动都会触发红格里的脉冲。收集足够的晶核，找到撤离点。";
      addButton(resume ? "继续游戏" : mode === "daily" ? "开始挑战" : "开始远征", () => launch());
      if (resume) addButton("重新开始", askRestart, "outline-button");
    } else if (phase === "paused") {
      title.textContent = "已暂停";
      copy.textContent = "离开这页后，回来可以从当前回合继续。";
      addButton("继续游戏", pause);
      addButton("返回模式选择", returnToLobby, "outline-button");
      addButton("重新开始", askRestart, "outline-button");
    } else if (phase === "restart") {
      title.textContent = "重新开始？";
      copy.textContent = "本模式的进行中存档将被替换，个人纪录会保留。";
      addButton("开始新一局", () => launch(true));
      addButton("取消", () => { screen = restartFrom; render(true); }, "outline-button");
    } else if (phase === "upgrade") {
      title.textContent = "撤离成功";
      copy.textContent = "选一个模块，进入下一扇区。";
      for (const id of run.picks) {
        const module = game.modules[id];
        addButton(module.name, () => equip(id), "draft-option", module.description);
      }
    } else {
      title.textContent = "远征结束";
      copy.textContent = run.cause + "。获得 " + format.format(run.score) + " 分，撤离 " + run.cleared + " 个扇区。";
      addButton("再来一局", () => launch(true));
      addButton("返回模式选择", returnToLobby, "outline-button");
    }
    if (focus) coverActions.firstElementChild?.focus({ preventScroll: true });
  }

  function render(focus = false) {
    const state = run || savedRun() || preview;
    for (const button of modes) button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
    get("mode-note").textContent = mode === "daily" ? "同一天共用一套地图，可重复挑战。" : "每次开局生成全新的路线。";
    const sound = get("sound");
    sound.textContent = settings.sound ? "音效开" : "音效关";
    sound.setAttribute("aria-pressed", String(settings.sound));
    drawBoard(state);
    drawHud(state);
    drawCover(focus);
  }

  function launch(fresh = false) {
    const day = mode === "daily" ? dayKey() : "";
    const seed = mode === "daily" ? "daily/" + day : "expedition/" + Date.now() + "/" + Math.random();
    run = (!fresh && savedRun()) || game.newRun(mode, seed, day);
    screen = "run";
    armed = false;
    facing = 0;
    storeRun();
    status(run.phase === "upgrade" ? "选择一个模块，继续远征。" : "选择安全落点，回收青色晶核。");
    render(true);
    playSound("launch");
  }

  function askRestart() {
    restartFrom = screen;
    screen = "restart";
    render(true);
  }

  function returnToLobby() {
    run = null;
    screen = "lobby";
    armed = false;
    facing = 0;
    status("选择模式，开始远征。");
    render();
  }
  function pause() {
    if (screen === "paused") {
      screen = "run";
      status(run.warning.label ? "下一回合将触发" + run.warning.label + "。" : "选择安全落点，回收青色晶核。");
    } else if (playing()) {
      screen = "paused";
      armed = false;
      status("游戏已暂停。");
    } else {
      return;
    }
    render(true);
  }

  function toggleDash() {
    if (!playing() || run.cooldown > 0) return;
    armed = !armed;
    status(armed ? "冲刺已准备，选择方向或点选虚线标记的格子。" : "冲刺已取消。");
    drawHud(run);
    drawBoard(run);
    if (armed) playSound("arm");
  }

  function equip(id) {
    if (!game.selectModule(run, id)) return;
    armed = false;
    facing = 0;
    storeRun();
    status("已获得" + game.modules[id].name + "，进入新扇区。", "positive");
    render(true);
    playSound("launch");
  }

  function move(direction, directDash = false) {
    if (!playing()) return;
    const event = game.advance(run, direction, directDash || armed);
    if (!event.ok) {
      status(event.reason || "无法移动。");
      return;
    }
    if (direction !== "wait") facing = rotations[direction];
    armed = false;
    storeRun();

    const messages = [];
    if (event.hit) messages.push(event.blocked ? "相位护盾抵挡了一次脉冲。" : "被脉冲击中，完整度 −1。");
    if (event.collected) messages.push("回收 " + event.collected + " 颗晶核。");
    if (event.bonus) messages.push("成功撤离，奖励 " + format.format(event.bonus) + " 分。");
    else if (event.opened) messages.push("撤离点已解锁。");
    if (!messages.length) {
      messages.push(run.warning.label ? "下一回合将触发" + run.warning.label + "。" : "选择安全落点。");
    }
    status(messages.join(" "), event.hit && !event.blocked ? "danger" : event.collected || event.bonus ? "positive" : "");
    render(run.phase !== "playing");

    if (!motion.matches && typeof board.animate === "function") {
      for (const cell of event.strikes) {
        tiles[cell].animate([{ filter: "brightness(1.75) saturate(1.4)" }, { filter: "none" }], { duration: 190, easing: "ease-out" });
      }
      if (event.dash) {
        for (const cell of event.path) {
          tiles[cell].animate([{ boxShadow: "inset 0 0 0 2px #b9ff79" }, { boxShadow: "inset 0 0 0 0px transparent" }], { duration: 225, easing: "ease-out" });
        }
      }
    }
    if (run.phase === "over") playSound("over");
    else if (event.bonus) playSound("launch");
    else if (event.hit && !event.blocked) playSound("hit");
    else if (event.collected) playSound("collect");
    else if (event.dash) playSound("dash");
    else playSound("step");
  }

  function playSound(kind) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!settings.sound || !Context) return;
    const notes = {
      launch: [392, 523, 659], arm: [440], collect: [659, 880],
      dash: [243, 490], step: [200], hit: [150, 104], over: [262, 196, 130]
    };
    try {
      audio ||= new Context();
      if (audio.state === "suspended") void audio.resume().catch(() => {});
      notes[kind].forEach((frequency, index) => {
        const time = audio.currentTime + index * 0.08;
        const node = audio.createOscillator();
        const envelope = audio.createGain();
        node.type = kind === "hit" ? "triangle" : "sine";
        node.frequency.value = frequency;
        envelope.gain.setValueAtTime(kind === "step" ? 0.018 : 0.05, time);
        envelope.gain.exponentialRampToValueAtTime(0.001, time + 0.13);
        node.connect(envelope).connect(audio.destination);
        node.start(time);
        node.stop(time + 0.14);
      });
    } catch {
      // Sound is optional in browsers that restrict Web Audio.
    }
  }

  for (const button of modes) {
    button.addEventListener("click", () => {
      if (mode === button.dataset.mode) return;
      mode = button.dataset.mode;
      settings.mode = mode;
      save();
      returnToLobby();
    });
  }
  for (const button of controls) {
    button.addEventListener("click", () => move(button.dataset.action));
  }
  get("pause").addEventListener("click", pause);
  get("dash").addEventListener("click", toggleDash);
  get("touch-dash").addEventListener("click", toggleDash);
  get("sound").addEventListener("click", () => {
    settings.sound = !settings.sound;
    save();
    const button = get("sound");
    button.textContent = settings.sound ? "音效开" : "音效关";
    button.setAttribute("aria-pressed", String(settings.sound));
    playSound("arm");
  });
  get("help").addEventListener("click", () => help.showModal());
  get("close-help").addEventListener("click", () => help.close());
  board.addEventListener("click", (event) => {
    if (!playing()) return;
    const tile = event.target.closest(".tile");
    if (!tile) return;
    const direction = destinations.get(Number(tile.dataset.cell));
    if (direction) move(direction);
  });

  window.addEventListener("keydown", (event) => {
    if (help.open || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape" && (playing() || screen === "paused")) {
      event.preventDefault();
      if (!event.repeat) pause();
      return;
    }
    if (!playing()) return;
    const direction = directions[event.key.toLowerCase()];
    if (direction) {
      event.preventDefault();
      if (!event.repeat) move(direction, event.shiftKey);
    } else if (!event.target.closest?.("button, a, input") && (event.code === "Space" || event.key === "Enter")) {
      event.preventDefault();
      if (!event.repeat) {
        if (event.code === "Space") toggleDash();
        else move("wait");
      }
    }
  });

  render();
})();
