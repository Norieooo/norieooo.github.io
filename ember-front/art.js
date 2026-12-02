"use strict";

globalThis.EmberArt = (() => {
  const { ROWS, COLS, TOWERS, ENEMIES } = EmberFront;

  function polygon(context, points, fill, stroke, width = 1.2) {
    context.beginPath();
    context.moveTo(points[0][0], points[0][1]);
    for (const [x, y] of points.slice(1)) context.lineTo(x, y);
    context.closePath();
    context.fillStyle = fill;
    context.fill();
    if (stroke) {
      context.strokeStyle = stroke;
      context.lineWidth = width;
      context.stroke();
    }
  }

  function rounded(context, x, y, width, height, radius, fill, stroke) {
    context.beginPath();
    context.roundRect(x, y, width, height, radius);
    context.fillStyle = fill;
    context.fill();
    if (stroke) {
      context.strokeStyle = stroke;
      context.lineWidth = 1;
      context.stroke();
    }
  }

  function line(context, points, color, width) {
    context.beginPath();
    context.moveTo(points[0][0], points[0][1]);
    for (const [x, y] of points.slice(1)) context.lineTo(x, y);
    context.strokeStyle = color;
    context.lineWidth = width;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.stroke();
  }

  function ellipse(context, x, y, rx, ry, color) {
    context.beginPath();
    context.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    context.fillStyle = color;
    context.fill();
  }

  function towerBase(context, color) {
    ellipse(context, 0, 16, 25, 9, "#06090bbb");
    polygon(context, [[-24, 6], [-17, -3], [15, -3], [24, 6], [24, 13], [15, 20], [-15, 20], [-24, 13]], "#1d3132", "#0a1318");
    polygon(context, [[-24, 6], [-14, -3], [13, -3], [24, 6], [14, 15], [-14, 15]], "#50645e", "#273d3b");
    line(context, [[-20, 12], [-13, 17], [12, 17], [21, 12]], color + "b0", 1.3);
    rounded(context, -19, 3, 4, 4, 1, "#182525");
    rounded(context, 15, 3, 4, 4, 1, "#182525");
  }

  const towerBodies = {
    cell(context, color) {
      polygon(context, [[-16, 8], [-16, -13], [-11, -20], [11, -20], [16, -13], [16, 8], [10, 13], [-10, 13]], "#6b5c3c", "#221d18");
      rounded(context, -10, -16, 20, 22, 5, "#292f27", "#b09861");
      rounded(context, -6, -13, 12, 16, 4, "#ac732f");
      rounded(context, -4, -12, 8, 13, 3, color);
      line(context, [[-12, 6], [0, 9], [12, 6]], "#c2a878", 2.1);
      line(context, [[-11, -17], [-11, 2]], "#f1ce79", 1.2);
      line(context, [[11, -17], [11, 2]], "#f1ce79", 1.2);
    },
    pulse(context, color) {
      polygon(context, [[-14, -15], [2, -17], [11, -9], [10, 3], [1, 9], [-14, 5], [-19, -4]], "#557565", "#152b27");
      polygon(context, [[-14, -15], [2, -17], [10, -10], [-3, -6], [-17, -8]], "#8da894", "#385950");
      rounded(context, -7, -12, 31, 13, 2, "#304b46", "#102023");
      rounded(context, 12, -13, 12, 15, 2, "#61786a", "#243c36");
      rounded(context, 20, -11, 5, 10, 1, color);
      line(context, [[-4, -7], [15, -7]], color, 1.9);
      rounded(context, -13, -3, 6, 4, 1, "#baeed3");
    },
    frost(context, color) {
      polygon(context, [[-17, 4], [-11, -17], [2, -21], [12, -11], [13, 2], [4, 9], [-10, 9]], "#3b6878", "#162d36");
      polygon(context, [[-11, -17], [2, -21], [12, -11], [0, -6]], "#79a6b5", "#4b7385");
      line(context, [[-7, 1], [-5, -9], [3, -13], [8, -8]], color, 2.1);
      rounded(context, 5, -11, 20, 7, 2, "#537988", "#17323e");
      rounded(context, 8, -2, 17, 6, 2, "#537988", "#17323e");
      rounded(context, 21, -10, 5, 4, 1, color);
      rounded(context, 21, -1, 5, 4, 1, "#e0f8ff");
    },
    wall(context, color) {
      polygon(context, [[-20, 7], [-19, -16], [-13, -22], [13, -22], [21, -15], [21, 8], [12, 13], [-13, 13]], "#52615f", "#1c2b2b");
      polygon(context, [[-19, -16], [-13, -22], [13, -22], [21, -15], [11, -10], [-12, -10]], "#8e9f95", "#495c53");
      polygon(context, [[-12, -10], [11, -10], [14, -6], [14, 7], [8, 10], [-9, 10], [-14, 5], [-14, -6]], "#61716c", "#31423d");
      line(context, [[-10, -7], [10, -7]], color, 1.55);
      line(context, [[-14, 1], [14, 1]], "#2a3b38", 2);
      for (const x of [-17, 17]) {
        rounded(context, x - 1.5, -9, 3, 3, 1, "#cddbd0");
        rounded(context, x - 1.5, 3, 3, 3, 1, "#202f2e");
      }
    },
    arc(context, color) {
      polygon(context, [[-16, 8], [-17, -12], [-11, -15], [-7, -3], [7, -3], [11, -15], [17, -12], [16, 8]], "#5d597a", "#2b2645");
      polygon(context, [[0, -25], [10, -10], [0, 4], [-10, -10]], "#8c72b6", "#453665");
      polygon(context, [[0, -25], [2, -11], [0, 4], [-10, -10]], color);
      ellipse(context, -14, -12, 3.2, 3.2, "#deccff");
      ellipse(context, 14, -12, 3.2, 3.2, "#deccff");
      line(context, [[-13, 4], [-6, 7], [6, 7], [13, 4]], "#cfb0ff", 1.4);
    },
    mortar(context, color) {
      polygon(context, [[-16, 5], [-16, -9], [-8, -13], [10, -12], [17, -4], [15, 5], [7, 10], [-9, 11]], "#715548", "#2f2a24");
      polygon(context, [[-12, -8], [-2, -14], [12, -9], [13, -4], [6, 2], [-9, 0]], "#a07761", "#584943");
      polygon(context, [[-6, -9], [14, -22], [24, -16], [23, -8], [3, 2]], "#71584b", "#302b28");
      polygon(context, [[-6, -9], [14, -22], [24, -16], [4, -4]], "#b28a72", "#624737");
      line(context, [[14, -22], [24, -16], [23, -8]], color, 2.4);
      ellipse(context, -12, 4, 2.6, 2.2, "#ffbb8e");
    },
  };

  function drawTower(context, kind, x, y, scale, level = 1) {
    context.save();
    context.translate(x, y);
    context.scale(scale, scale);
    const color = TOWERS[kind].color;
    towerBase(context, color);
    towerBodies[kind](context, color);
    if (level >= 2) {
      for (let i = 0; i < level; i += 1) rounded(context, (i - (level - 1) / 2) * 5 - 1.5, 15, 3, 3.5, 1, color);
    }
    context.restore();
  }

  function drawEnemy(context, enemy, x, y, scale, time) {
    const { kind } = enemy;
    const color = ENEMIES[kind].color;
    const heavy = kind === "titan" || kind === "shell";
    const runner = kind === "runner";
    const weaver = kind === "weaver";
    const bob = Math.sin(time * (runner ? 19 : 11) + enemy.id * 1.1);
    const width = kind === "titan" ? 25 : heavy ? 21 : runner ? 17 : 16;
    const height = kind === "titan" ? 18 : heavy ? 14 : weaver ? 12 : 10;
    context.save();
    context.translate(x, y);
    context.scale(scale, scale);
    ellipse(context, 0, 15, width + 4, 7, "#030609a0");
    context.translate(0, bob * (enemy.blocking ? 1.1 : 1.65));
    if (enemy.shield > 0.1) {
      ellipse(context, 0, 0, width + 6, height + 9, "#d3a9ff3b");
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i += 1) {
        const dx = (i - 1) * width * 0.63;
        const stride = Math.sin(time * (runner ? 20 : 12) + i * 1.9 + enemy.id) * (enemy.blocking ? 1 : 4);
        line(context, [[dx, side * 4], [dx + 4, side * (height + 2)], [dx - 4 + stride, side * (height + 7)]], "#272327", heavy ? 5 : 3.9);
        line(context, [[dx, side * 5], [dx + 4, side * (height + 2)], [dx - 4 + stride, side * (height + 7)]], color + "8c", heavy ? 2.7 : 1.8);
      }
    }
    const hull = weaver ? "#594767" : heavy ? "#694a41" : "#5d4338";
    const plate = weaver ? "#9476a2" : heavy ? "#b57b63" : "#ae7857";
    polygon(context, [[-width, 1], [-width * 0.75, -height * 0.73], [0, -height], [width * 0.75, -height * 0.62], [width, 0], [width * 0.66, height * 0.68], [-width * 0.55, height * 0.63]], hull, "#211b20", 1.7);
    polygon(context, [[-width * 0.8, -height * 0.3], [-width * 0.5, -height * 0.9], [width * 0.42, -height], [width * 0.85, -height * 0.35], [width * 0.54, height * 0.14], [-width * 0.3, height * 0.2]], plate, "#523b3d", 1.0);
    line(context, [[width * 0.42, -height * 0.82], [width * 0.2, 0], [width * 0.44, height * 0.49]], "#40313a", 1.4);
    if (heavy || weaver) {
      polygon(context, [[-width * 0.39, -height * 0.34], [-1, -height * 0.67], [width * 0.39, -height * 0.35], [width * 0.2, height * 0.21], [-width * 0.23, height * 0.21]], color, "#69434a");
    }
    ellipse(context, -width * 0.72, 1, heavy ? 4.1 : 3, 2.8, "#fff0cf");
    if (enemy.slow > 0) {
      line(context, [[-width, -1], [-width * 0.57, -height], [width * 0.52, -height], [width, 0]], "#a8e4ff", 1.7);
    }
    context.restore();
  }

  function makeModuleIcon(canvas, kind) {
    canvas.width = 132;
    canvas.height = 108;
    drawTower(canvas.getContext("2d"), kind, 69, 55, 2);
  }

  class Battlefield {
    constructor(canvas, field) {
      this.canvas = canvas;
      this.field = field;
      this.context = canvas.getContext("2d");
      this.terrain = document.createElement("canvas");
      this.background = this.terrain.getContext("2d");
      this.resize();
    }

    resize() {
      const width = this.field.clientWidth;
      const height = this.field.clientHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      if (width === this.width && height === this.height && ratio === this.ratio) return;
      if (!width || !height) return;
      this.width = width;
      this.height = height;
      this.ratio = ratio;
      this.terrain.width = this.canvas.width = Math.round(width * ratio);
      this.terrain.height = this.canvas.height = Math.round(height * ratio);
      const style = getComputedStyle(this.field);
      const fraction = property => parseFloat(style.getPropertyValue(property)) / 100;
      this.left = width * fraction("--board-left");
      this.top = height * fraction("--board-top");
      this.dx = (width * (1 - fraction("--board-right")) - this.left) / COLS;
      this.dy = (height * (1 - fraction("--board-bottom")) - this.top) / ROWS;
      this.right = this.left + this.dx * COLS;
      this.bottom = this.top + this.dy * ROWS;
      this.size = Math.min(this.dx, this.dy);
      this.context.setTransform(ratio, 0, 0, ratio, 0, 0);
      this.background.setTransform(ratio, 0, 0, ratio, 0, 0);
      this.drawTerrain();
    }

    point(x, row) {
      return [this.left + this.dx * x, this.top + this.dy * (row + 0.5)];
    }

    drawTerrain() {
      const context = this.background;
      const gradient = context.createLinearGradient(0, 0, this.width, this.height);
      gradient.addColorStop(0, "#152a29");
      gradient.addColorStop(0.53, "#101f21");
      gradient.addColorStop(1, "#2c2925");
      context.fillStyle = gradient;
      context.fillRect(0, 0, this.width, this.height);
      for (let i = 0; i < 450; i += 1) {
        const x = ((i * 211.357) % this.width);
        const y = ((i * 121.037) % this.height);
        ellipse(context, x, y, i % 3 === 0 ? 2.8 : 1.25, 0.65, i % 7 === 0 ? "#b3c9b52c" : "#0a101640");
      }

      context.fillStyle = "#08141575";
      context.fillRect(this.left - 6, this.top - 6, this.dx * COLS + 12, this.dy * ROWS + 12);
      context.lineWidth = 1;
      for (let row = 0; row < ROWS; row += 1) {
        for (let column = 0; column < COLS; column += 1) {
          const x = this.left + column * this.dx;
          const y = this.top + row * this.dy;
          context.fillStyle = (row + column) % 2 ? "#203333" : "#293c39";
          context.fillRect(x + 1, y + 1, this.dx - 2, this.dy - 2);
          context.fillStyle = "#718c7d14";
          context.fillRect(x + 3, y + 3, this.dx - 6, 1);
          context.fillRect(x + 4, y + this.dy - 5, 2, 2);
        }
      }

      context.font = "600 " + Math.max(10, this.size * 0.18) + "px Consolas, monospace";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillStyle = "#93aba2";
      for (let row = 0; row < ROWS; row += 1) {
        const [, y] = this.point(0, row);
        context.fillText(String(row + 1), this.left * 0.30, y);
      }
      for (let column = 0; column < COLS; column += 1) {
        const [x] = this.point(column + 0.5, 0);
        context.fillText(String(column + 1).padStart(2, "0"), x, this.top * 0.53);
      }
      const track = this.width - this.right;
      for (let row = 0; row < ROWS; row += 1) {
        const [, y] = this.point(0, row);
        line(context, [[this.right + track * 0.65, y - 4], [this.right + track * 0.34, y], [this.right + track * 0.65, y + 4]], "#bd9a76", 1.45);
      }
      context.font = "650 " + (this.width > 550 ? 12 : 10) + "px sans-serif";
      context.textAlign = "left";
      context.fillStyle = "#a0c4b5";
      context.fillText("反应堆", 8, this.bottom + (this.height - this.bottom) * 0.52);
      context.textAlign = "right";
      context.fillStyle = "#c4a287";
      context.fillText("敌军入口", this.width - 8, this.bottom + (this.height - this.bottom) * 0.52);
    }

    draw(run, view) {
      this.resize();
      const context = this.context;
      context.drawImage(this.terrain, 0, 0, this.width, this.height);
      const meterScale = Math.min(1.15, this.size / 57);
      for (let row = 0; row < ROWS; row += 1) {
        const [, y] = this.point(0, row);
        if (view.threats[row]) {
          context.fillStyle = "#e9a46b29";
          context.fillRect(this.right - 3, y - this.dy * 0.43, 3, this.dy * 0.86);
        }
        const x = this.left * 0.7;
        const grip = Math.max(4, Math.min(10, this.left * 0.2));
        const color = run.gates[row] ? "#9bf0bc" : "#5a6962";
        rounded(context, x - grip / 2, y - 10, grip, 20, 2, run.gates[row] ? "#345d49" : "#263836", color);
        line(context, [[x - grip * 0.16, y - 5], [x - grip * 0.16, y + 5]], color, 1.1);
      }

      for (const index of run.relays) {
        const [x, y] = this.point(index % COLS + 0.5, Math.floor(index / COLS));
        const offset = this.size * 0.145;
        rounded(context, x - this.dx / 2 + 2, y - this.dy / 2 + 2, this.dx - 4, this.dy - 4, 3, "#72ddbc13", "#69bcaa65");
        polygon(context, [[x, y - offset], [x + offset, y], [x, y + offset], [x - offset, y]], "#8aedd344", "#85e0c7", 1);
      }

      const activeIndex = view.hover ?? view.inspect;
      if (activeIndex !== null) {
        const tower = run.cells[activeIndex];
        const kind = tower?.kind || view.pick;
        const row = Math.floor(activeIndex / COLS);
        const position = activeIndex % COLS + 0.5;
        const [x, y] = this.point(position, row);
        const color = kind ? TOWERS[kind].color : "#b6d1c7";
        const valid = !view.pick || tower || !EmberFront.buildProblem(run, activeIndex, kind);
        if (kind && TOWERS[kind].range) {
          const [from] = this.point(position + (kind === "mortar" ? 1.5 : 0), row);
          const [to] = this.point(Math.min(COLS, position + TOWERS[kind].range), row);
          if (to > from) {
            context.fillStyle = color + "16";
            context.fillRect(from, y - this.dy / 2 + 4, to - from, this.dy - 8);
            line(context, [[from, y + this.dy / 2 - 6], [to, y + this.dy / 2 - 6]], color + "80", 1.5);
          }
        }
        rounded(context, x - this.dx / 2 + 3, y - this.dy / 2 + 3, this.dx - 6, this.dy - 6, 4, valid ? "#a5efca1c" : "#ff936328", valid ? color : "#ffa488");
        if (!tower && view.pick) {
          context.globalAlpha = 0.51;
          drawTower(context, view.pick, x, y, meterScale);
          context.globalAlpha = 1;
        }
      }

      run.cells.forEach((tower, index) => {
        if (!tower) return;
        const [x, y] = this.point(index % COLS + 0.5, Math.floor(index / COLS));
        drawTower(context, tower.kind, x, y, meterScale, tower.level);
        if (tower.hp < tower.maxHp) this.health(x, y - this.size * 0.42, tower.hp / tower.maxHp, "#9ee4b6");
      });

      for (const enemy of run.enemies) {
        const [x, y] = this.point(enemy.x, enemy.row);
        const scale = meterScale * (enemy.kind === "titan" ? 1.23 : 0.95);
        drawEnemy(context, enemy, x, y, scale, view.motion ? run.time : 0);
        this.health(x, y - this.size * (enemy.kind === "titan" ? 0.48 : 0.4), enemy.hp / enemy.maxHp, ENEMIES[enemy.kind].color);
      }
      for (const effect of view.effects) this.drawEffect(effect);
    }

    health(x, y, ratio, color) {
      const width = this.size * 0.48;
      rounded(this.context, x - width / 2, y, width, 3.1, 1, "#091012");
      if (ratio > 0) rounded(this.context, x - width / 2, y, width * ratio, 2.6, 1, color);
    }

    drawEffect(effect) {
      const context = this.context;
      const ratio = Math.min(1, effect.age / effect.duration);
      const [x, y] = this.point(effect.x ?? 0, effect.row);
      context.save();
      context.globalAlpha = Math.max(0, 1 - ratio);
      if (effect.type === "shot") {
        const [tx, ty] = this.point(effect.toX, effect.toRow);
        const color = TOWERS[effect.kind].color;
        const middle = (x + tx) / 2;
        const points = effect.kind === "arc" ? [[x, y], [middle - 5, (y + ty) / 2 - 5], [middle + 7, (y + ty) / 2 + 6], [tx, ty]]
          : effect.kind === "mortar" ? [[x, y - 5], [middle, Math.min(y, ty) - 26], [tx, ty]] : [[x + 3, y - 4], [tx, ty]];
        line(context, points, color + "77", effect.kind === "arc" ? 7 : 5);
        line(context, points, color, effect.kind === "arc" ? 2.6 : 1.9);
        ellipse(context, tx, ty, 3 + ratio * 7, 3 + ratio * 7, color + "aa");
      } else if (effect.type === "gate" || effect.type === "breach") {
        context.fillStyle = effect.type === "gate" ? "#93e9c383" : "#f7704a88";
        context.fillRect(this.left, y - this.dy * 0.48, effect.type === "gate" ? this.dx * COLS * Math.min(1, ratio * 3.2) : this.dx * 1.2, this.dy * 0.96);
      } else if (effect.type === "kill" || effect.type === "income") {
        const offset = ratio * 21;
        if (effect.type === "kill") ellipse(context, x, y, 4 + ratio * 9, 4 + ratio * 7, effect.color + "88");
        context.fillStyle = "#ffe3a2";
        context.font = "700 " + (this.size > 42 ? 13 : 11) + "px Consolas, monospace";
        context.textAlign = "center";
        context.fillText("+" + (effect.bounty ?? effect.gain), x, y - this.size * 0.19 - offset);
      } else if (effect.type === "break" || effect.type === "summon") {
        const color = effect.type === "break" ? "#ffa179" : "#e8baf7";
        for (let i = 0; i < 7; i += 1) {
          const angle = i * Math.PI * 2 / 7;
          ellipse(context, x + Math.cos(angle) * ratio * 19, y + Math.sin(angle) * ratio * 15, 2, 2, color);
        }
      }
      context.restore();
    }
  }

  return { Battlefield, makeModuleIcon };
})();
