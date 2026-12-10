/* Edgeville: a pixel-art town of research directions, after
   Generative Agents (Park et al., UIST'23). Drawn on a 320x200 grid. */
(() => {
  'use strict';

  const root = document.getElementById('edgeville');
  if (!root) return;

  const W = 320, H = 200;
  const stage = root.querySelector('.town-stage');
  // whole canvas pixels per grid cell, matched to the shown size so the art stays crisp on any screen
  const S = Math.min(6, Math.max(3, Math.ceil((stage.clientWidth * (window.devicePixelRatio || 1)) / W)));
  const canvas = stage.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  canvas.width = W * S;
  canvas.height = H * S;

  let seed = 20260212;
  const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  const R = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };

  /* ===== Palette ===== */
  const P = {
    grass: '#a6cc80', grassD: '#97bf72', grassL: '#b5d690', grassDD: '#7fae5f', shadow: '#8cb46c',
    sand: '#eedfb3', sandD: '#d9c48f', sandL: '#f6ecca',
    water: '#86bfdc', waterD: '#6fa9c9', waterL: '#c2e2f0', bank: '#cdb98a',
    wood: '#d2a26c', woodD: '#b98a55', woodDD: '#7d5531',
    plaster: '#f1e9d6', plasterD: '#ddd1b6',
    stone: '#e4ddcd', stoneD: '#c4baa5',
    glass: '#9fcfe3', glassD: '#7fb5cf', glassL: '#dff2fa', frame: '#f8f1df',
    door: '#74492a', doorD: '#4f2f19', knob: '#e8c25a',
    leaf: '#5f9c4f', leafD: '#4a8340', leafL: '#80b865', trunk: '#7a5433',
    ink: '#3a332a', white: '#fffaf0', fence: '#f4ecda', fenceD: '#cbbd9b',
    gold: '#e9bc4c', chip: '#3d424f', teal: '#4fb3a6', red: '#d0574a',
  };
  const DIRS = [
    { roof: '#c96c4d', roofD: '#a8543b', roofL: '#df8c6e' },
    { roof: '#5e83b3', roofD: '#4a6b97', roofL: '#82a3cc' },
    { roof: '#8e69ac', roofD: '#73538f', roofL: '#ab8dc5' },
  ];

  /* ===== One building per research direction (x, y: top-left incl. roof; base = y + h) ===== */
  const BUILDINGS = [
    { id: 'efm',  name: 'Robust Perception', dir: 0, x: 20,  y: 24,  w: 88,  h: 58, door: 64 },
    { id: 'dist', name: 'Generalizable Reasoning', dir: 1, x: 170, y: 26,  w: 96,  h: 56, door: 218, top: 6 },
    { id: 'hw',   name: 'Interpretable & Human-Aligned Decision-Making', dir: 2, x: 120, y: 118, w: 100, h: 58, door: 168, top: 104 },
  ];
  const byId = Object.fromEntries(BUILDINGS.map(b => [b.id, b]));
  const CAFE = { x: 126, y: 60, w: 24, door: 138 };

  /* ===== Road graph: agents walk along the same edges that are painted ===== */
  const AVE = 93, LOW = 186;
  const NODES = { L1: [10, AVE], R1: [290, AVE], L2: [10, LOW], R2: [290, LOW],
                  PA: [96, AVE], PM: [96, 142], PB: [96, LOW],
                  'cafe:road': [CAFE.door, AVE], cafe: [CAFE.door, 83] };
  const EDGES = [['L1', 'L2', 8], ['R1', 'R2', 8], ['PA', 'PM', 6], ['PM', 'PB', 6], ['cafe:road', 'cafe', 6]];
  const DOORS = { cafe: 'cafe' };
  const avenue = ['L1', 'PA', 'R1', 'cafe:road'], low = ['L2', 'PB', 'R2'];
  for (const b of BUILDINGS) {
    const top = b.y + b.h < 100;
    NODES[b.id + ':road'] = [b.door, top ? AVE : LOW];
    NODES[b.id] = [b.door, b.y + b.h + 1];
    EDGES.push([b.id + ':road', b.id, 6]);
    DOORS[b.id] = b.id;
    (top ? avenue : low).push(b.id + ':road');
  }
  for (const [line, wd] of [[avenue, 10], [low, 8]]) {
    line.sort((a, b) => NODES[a][0] - NODES[b][0]);
    for (let i = 1; i < line.length; i++) EDGES.push([line[i - 1], line[i], wd]);
  }
  const ADJ = {};
  for (const [a, b] of EDGES) { (ADJ[a] ||= []).push(b); (ADJ[b] ||= []).push(a); }

  /* ===== Static layer ===== */
  const bg = document.createElement('canvas');
  bg.width = W * S;
  bg.height = H * S;
  const g = bg.getContext('2d');
  g.setTransform(S, 0, 0, S, 0, 0);

  function ellipse(cx, cy, rx, ry, c) {
    for (let dy = -ry; dy <= ry; dy++) {
      const half = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / ((ry + 0.5) * (ry + 0.5)))));
      R(g, cx - half, cy + dy, half * 2 + 1, 1, c);
    }
  }
  const circle = (cx, cy, r, c) => ellipse(cx, cy, r, r, c);

  function seg(a, b, wd, c) {
    const [x1, y1] = NODES[a], [x2, y2] = NODES[b], h = wd / 2;
    R(g, Math.min(x1, x2) - h, Math.min(y1, y2) - h, Math.abs(x2 - x1) + wd, Math.abs(y2 - y1) + wd, c);
  }

  function drawGround() {
    R(g, 0, 0, W, H, P.grass);
    for (let i = 0; i < 1100; i++) {
      R(g, (rand() * W) | 0, (rand() * H) | 0, rand() < 0.3 ? 2 : 1, 1, rand() < 0.55 ? P.grassD : P.grassL);
    }
    for (let i = 0; i < 80; i++) {
      const x = (rand() * W) | 0, y = (rand() * H) | 0;
      R(g, x, y, 1, 1, P.grassDD); R(g, x + 2, y, 1, 1, P.grassDD); R(g, x + 1, y + 1, 1, 1, P.grassDD);
    }

    // River Cam along the east edge
    R(g, 294, 0, 4, H, P.bank);
    R(g, 297, 0, W - 297, H, P.water);
    for (let y = 0; y < H; y += 2) if (rand() < 0.5) R(g, 297, y, 1, 2, P.waterD);
    for (let i = 0; i < 40; i++) R(g, 299 + ((rand() * 20) | 0), (rand() * H) | 0, 2, 1, P.waterD);

    // Roads: borders first so junctions merge cleanly
    for (const [a, b, wd] of EDGES) if (wd) seg(a, b, wd + 2, P.sandD);
    for (const [a, b, wd] of EDGES) if (wd) seg(a, b, wd, P.sand);
    for (const [a, b, wd] of EDGES) {
      if (!wd) continue;
      const [x1, y1] = NODES[a], [x2, y2] = NODES[b], h = wd / 2;
      const x = Math.min(x1, x2) - h, y = Math.min(y1, y2) - h;
      const w = Math.abs(x2 - x1) + wd, hh = Math.abs(y2 - y1) + wd;
      for (let i = 0; i < (w * hh) / 40; i++) {
        R(g, x + ((rand() * w) | 0), y + ((rand() * hh) | 0), 1, 1, rand() < 0.6 ? P.sandD : P.sandL);
      }
    }
  }

  function shadow(x, y, w, h) { R(g, x + 3, y + 3, w, h, P.shadow); }

  function roof(x, y, w, h, d) {
    const taper = 3;
    for (let j = 0; j < h; j++) {
      const inset = Math.round(taper * (1 - j / (h - 1)));
      let c = (h - 1 - j) % 3 === 0 ? d.roofD : d.roof;
      if (j === 0) c = d.roofL;
      if (j >= h - 2) c = d.roofD;
      R(g, x + inset, y + j, w - 2 * inset, 1, c);
    }
    R(g, x + 2, y + h, w - 4, 1, 'rgba(60,40,30,.25)');
  }

  function wall(x, y, w, h, kind) {
    if (kind === 'wood') {
      R(g, x, y, w, h, P.wood);
      for (let j = y + 2; j < y + h; j += 3) R(g, x, j, w, 1, P.woodD);
      R(g, x, y, 1, h, P.woodDD); R(g, x + w - 1, y, 1, h, P.woodDD);
    } else {
      R(g, x, y, w, h, kind === 'stone' ? P.stone : P.plaster);
      R(g, x, y, w, 1, kind === 'stone' ? P.stoneD : P.plasterD);
      R(g, x, y, 1, h, P.plasterD); R(g, x + w - 1, y, 1, h, P.plasterD);
    }
    R(g, x - 1, y + h - 2, w + 2, 2, P.stoneD);
  }

  function door(cx, base) {
    const x = cx - 3, y = base - 12;
    R(g, x - 1, y - 1, 9, 12, P.doorD);
    R(g, x, y, 7, 11, P.door);
    R(g, x + 3, y, 1, 11, P.doorD);
    R(g, x + 1, y + 2, 1, 3, P.doorD); R(g, x + 5, y + 2, 1, 3, P.doorD);
    R(g, x + 2, y + 6, 1, 1, P.knob); R(g, x + 4, y + 6, 1, 1, P.knob);
    R(g, x - 2, base - 1, 11, 1, P.stoneD);
  }

  function windowAt(x, y, w, h) {
    R(g, x - 1, y - 1, w + 2, h + 2, P.frame);
    R(g, x, y, w, h, P.glass);
    R(g, x, y + h - 2, w, 2, P.glassD);
    R(g, x + 1, y + 1, 2, 1, P.glassL); R(g, x + 1, y + 2, 1, 1, P.glassL);
    if (w > 6) R(g, x + (w >> 1), y, 1, h, P.frame);
    R(g, x - 2, y + h + 1, w + 4, 1, P.woodDD);
  }

  function sign(x, y, w, h) {
    R(g, x - 1, y - 1, w + 2, h + 2, P.woodDD);
    R(g, x, y, w, h, P.fence);
  }

  function sprite(x, y, rows, colors) {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const c = colors[row[i]];
        if (c) R(g, x + i, y + j, 1, 1, c);
      }
    });
  }

  function flowerBox(x, y, w) {
    R(g, x, y, w, 2, P.woodDD);
    for (let i = 0; i < w; i += 2) R(g, x + i, y - 1, 1, 1, ['#f38b8b', '#f8d76b', '#ffffff'][(i >> 1) % 3]);
  }

  /* Each research direction gets its own facade */
  const FACADES = {
    // I. Efficient foundation models: a workshop that tailors and fine-tunes LLMs
    efm(b, d) {
      const base = b.y + b.h, wy = b.y + 16;
      roof(b.x - 3, b.y, b.w + 6, 16, d);
      wall(b.x, wy, b.w, base - wy, 'wood');
      // blackboard: W + B·A with several B heads (HydraLoRA)
      R(g, b.x + 5, wy + 6, 28, 17, P.woodDD);
      R(g, b.x + 6, wy + 7, 26, 15, '#3f6b4f');
      R(g, b.x + 8, wy + 9, 8, 8, P.white); R(g, b.x + 9, wy + 10, 6, 6, '#3f6b4f');
      R(g, b.x + 17, wy + 12, 3, 1, P.white); R(g, b.x + 18, wy + 11, 1, 3, P.white);
      R(g, b.x + 21, wy + 9, 2, 8, '#f0a35e'); R(g, b.x + 24, wy + 9, 2, 8, '#f6d36b'); R(g, b.x + 27, wy + 9, 2, 8, '#ef8fa0');
      R(g, b.x + 21, wy + 18, 8, 2, '#8fc3ea');
      flowerBox(b.x + 5, wy + 25, 28);
      // scissors sign over the door: models cut to fit each device
      sign(b.x + 37, wy + 4, 14, 9);
      sprite(b.x + 41, wy + 5, ['x...x', '.x.x.', '..x..', '.o.o.', 'o.o.o', '.o.o.'], { x: P.ink, o: P.ink });
      // awning and display window with a mannequin
      for (let i = 0; i < 28; i++) R(g, b.x + 56 + i, wy + 2, 1, 4, (i >> 2) % 2 ? P.white : d.roof);
      R(g, b.x + 56, wy + 6, 28, 1, d.roofD);
      windowAt(b.x + 58, wy + 9, 24, 18);
      sprite(b.x + 62, wy + 10, [
        '...s...', '.ccccc.', 'ccccccc', 'cccgccc', '.ccgcc.', '..cgc..', '.ccgcc.', '.ccccc.', '...s...', '...s...', '..sss..',
      ], { c: d.roof, g: P.gold, s: P.woodDD });
      R(g, b.x + 72, wy + 18, 3, 8, '#6d9bc8'); R(g, b.x + 76, wy + 16, 3, 10, P.gold);
      door(b.door, base);
    },
    // II. Distributed and collaborative edge AI: a federation hall with a relay mast
    dist(b, d) {
      const base = b.y + b.h, wy = b.y + 20;
      const mx = b.x + 76;
      for (let y = b.top + 2; y < b.y + 6; y++) {
        R(g, mx, y, 1, 1, '#7c8593'); R(g, mx + 4, y, 1, 1, '#7c8593');
        if (y % 3 === 0) R(g, mx + 1, y, 3, 1, '#9aa3b0');
      }
      R(g, mx + 2, b.top, 1, 3, '#7c8593');
      R(g, b.x + 20, b.y - 8, 1, 10, P.ink);
      roof(b.x - 3, b.y, b.w + 6, 15, d);
      // frieze with a federated hub icon
      R(g, b.x - 1, b.y + 15, b.w + 2, 6, P.stone);
      R(g, b.x - 1, b.y + 20, b.w + 2, 1, P.stoneD);
      const cx = b.x + 48, cy = b.y + 17;
      R(g, cx - 14, cy, 29, 1, P.stoneD); R(g, cx, cy - 1, 1, 3, P.stoneD);
      for (const dx of [-15, -8, 8, 15]) R(g, cx + dx, cy, 1, 1, d.roofD);
      R(g, cx - 1, cy - 1, 3, 3, P.gold);
      wall(b.x, wy, b.w, base - wy, 'stone');
      R(g, b.x + 3, wy + 1, b.w - 6, base - wy - 6, '#cfc5b2');
      for (let i = 0; i < 8; i++) {
        const x = b.x + 4 + i * 12;
        R(g, x - 1, wy + 1, 6, 2, P.white);
        R(g, x, wy + 3, 4, base - wy - 8, P.white);
        R(g, x + 3, wy + 3, 1, base - wy - 8, P.stoneD);
        R(g, x - 1, base - 6, 6, 1, P.stoneD);
      }
      windowAt(b.x + 17, wy + 9, 5, 12); windowAt(b.x + 29, wy + 9, 5, 12);
      windowAt(b.x + 65, wy + 9, 5, 12); windowAt(b.x + 77, wy + 9, 5, 12);
      door(b.door, base - 3);
      R(g, b.x + 34, base - 4, 28, 2, P.stone); R(g, b.x + 31, base - 2, 34, 2, P.stoneD);
    },
    // III. Hardware-software co-design for real-world AI: a chip foundry with a clinic wing
    hw(b, d) {
      const base = b.y + b.h, wy = b.y + 16, fw = 70;
      const cx = b.x + 58;
      R(g, cx, b.top, 7, b.y - b.top + 6, '#b9624d');
      for (let y = b.top + 2; y < b.y + 6; y += 3) R(g, cx, y, 7, 1, '#9c4f3d');
      R(g, cx - 1, b.top, 9, 2, '#8a4334');
      roof(b.x - 3, b.y, fw + 6, 16, d);
      wall(b.x, wy, fw, base - wy, 'plaster');
      // a big chip in the window
      windowAt(b.x + 6, wy + 6, 26, 26);
      R(g, b.x + 12, wy + 12, 14, 14, P.chip);
      for (let i = 0; i < 5; i++) {
        const o = 2 + i * 3;
        R(g, b.x + 12 + o, wy + 10, 1, 2, '#c8ccd4'); R(g, b.x + 12 + o, wy + 26, 1, 2, '#c8ccd4');
        R(g, b.x + 10, wy + 12 + o, 2, 1, '#c8ccd4'); R(g, b.x + 26, wy + 12 + o, 2, 1, '#c8ccd4');
      }
      R(g, b.x + 15, wy + 15, 8, 8, '#575d6c');
      R(g, b.x + 17, wy + 17, 4, 4, P.teal);
      R(g, b.x + 18, wy + 18, 2, 2, '#a6f0e4');
      windowAt(b.x + 56, wy + 8, 9, 9);
      door(b.door, base);
      // clinic wing for real-world applications
      const x2 = b.x + fw + 2, w2 = b.w - fw - 2, wy2 = b.y + 26;
      roof(x2 - 3, b.y + 14, w2 + 6, 12, d);
      wall(x2, wy2, w2, base - wy2, 'plaster');
      R(g, x2 + 8, wy2 + 4, 12, 12, P.white);
      R(g, x2 + 8, wy2 + 4, 12, 1, P.plasterD);
      R(g, x2 + 12, wy2 + 6, 4, 8, P.teal); R(g, x2 + 10, wy2 + 8, 8, 4, P.teal);
      windowAt(x2 + 4, wy2 + 22, 7, 8); windowAt(x2 + 17, wy2 + 22, 7, 8);
    },
  };

  function tree(x, y) {
    R(g, x - 4, y, 10, 2, P.shadow);
    R(g, x, y - 4, 2, 5, P.trunk);
    circle(x + 1, y - 9, 5, P.leafD);
    circle(x + 1, y - 10, 4, P.leaf);
    R(g, x - 1, y - 13, 2, 1, P.leafL); R(g, x - 2, y - 12, 2, 1, P.leafL); R(g, x + 2, y - 10, 1, 1, P.leafL);
  }

  function bush(x, y) {
    R(g, x, y, 7, 4, P.leafD); R(g, x + 1, y - 1, 5, 2, P.leaf); R(g, x + 2, y - 1, 1, 1, P.leafL);
  }

  function lamp(x, y) {
    R(g, x - 1, y, 3, 1, '#4a4a52');
    R(g, x, y - 9, 1, 9, '#4a4a52');
    R(g, x - 1, y - 11, 3, 2, '#fbe58f');
    R(g, x - 1, y - 12, 3, 1, '#4a4a52');
  }

  function flowers(x, y, n) {
    const colors = ['#f38b8b', '#f8d76b', '#ffffff', '#c59be6'];
    for (let i = 0; i < n; i++) R(g, x + ((rand() * 10) | 0), y + ((rand() * 4) | 0), 1, 1, colors[i % 4]);
  }

  function fenceRow(x1, x2, y) {
    R(g, x1, y + 1, x2 - x1, 1, P.fenceD);
    R(g, x1, y + 3, x2 - x1, 1, P.fenceD);
    for (let x = x1; x < x2; x += 3) { R(g, x, y, 1, 5, P.fence); R(g, x, y + 5, 1, 1, P.fenceD); }
  }

  function bench(x, y) {
    R(g, x, y, 9, 2, P.woodD); R(g, x, y - 2, 9, 1, P.wood);
    R(g, x + 1, y + 2, 1, 1, P.woodDD); R(g, x + 7, y + 2, 1, 1, P.woodDD);
  }

  function cafe() {
    // Hobbs Café: a nod to the café in Generative Agents' Smallville
    const { x, y, w } = CAFE, base = 82;
    shadow(x, y + 4, w, base - y - 4);
    R(g, x, y + 6, w, base - y - 6, P.wood);
    for (let j = y + 8; j < base; j += 3) R(g, x, j, w, 1, P.woodD);
    for (let i = 0; i < w + 2; i++) R(g, x - 1 + i, y, 1, 6, (i >> 1) % 2 ? P.white : P.red);
    R(g, x - 1, y + 6, w + 2, 1, '#a63f35');
    windowAt(x + 2, y + 10, 5, 5);
    windowAt(x + 18, y + 10, 4, 5);
    sprite(x + 9, y + 8, ['www.', 'wwwh', 'www.'], { w: P.white, h: P.white });
    door(CAFE.door, base);
  }

  // Town park: a duck pond ringed by trees and benches
  function park() {
    const cx = 52, cy = 138;
    ellipse(cx, cy, 23, 14, P.bank);
    ellipse(cx, cy, 21, 12, P.water);
    for (const [x, y, w] of [[38, 132, 6], [56, 129, 5], [46, 144, 7], [62, 140, 4]]) R(g, x, y, w, 1, P.waterL);
    for (const [x, y] of [[36, 138], [66, 134], [58, 146]]) { R(g, x, y, 3, 2, P.leaf); R(g, x + 1, y, 1, 1, P.leafD); }
    R(g, 67, 135, 1, 1, '#f597c6');
    // a duck
    sprite(44, 136, ['.ww', 'www', '.ww'], { w: P.white });
    R(g, 43, 137, 1, 1, '#e9a23b'); R(g, 45, 136, 1, 1, P.ink);
    // reeds on the bank
    for (const x of [31, 33, 72, 74]) R(g, x, 128 + (x % 3), 1, 4, P.leafD);
    tree(22, 118); tree(84, 118); tree(20, 178); tree(86, 178);
    bench(34, 166); bench(60, 166);
    bush(16, 146); bush(82, 148);
    flowers(28, 102, 8); flowers(62, 102, 8); flowers(44, 172, 6);
  }

  // A quiet grove between the lab and the river
  function grove() {
    for (const [x, y] of [[240, 124], [266, 118], [284, 128], [252, 152], [278, 158], [238, 180], [266, 182]]) tree(x, y);
    bench(254, 166);
    bush(232, 140); bush(270, 138);
    flowers(244, 104, 8); flowers(262, 132, 6); flowers(232, 160, 6);
  }

  function drawStatic() {
    drawGround();

    // back fence and tree line
    for (const x of [6, 30, 54, 78, 102, 126, 150, 178, 206, 234, 262, 284]) tree(x, 14);
    fenceRow(2, 294, 15);

    for (const b of BUILDINGS) shadow(b.x - 2, b.y + 4, b.w + 4, b.h - 4);
    for (const b of BUILDINGS) FACADES[b.id](b, DIRS[b.dir]);
    cafe();
    park();
    grove();

    for (const x of [118, 160, 278]) lamp(x, 86);
    for (const x of [111, 228]) lamp(x, 110);
    for (const x of [111, 228]) lamp(x, 180);

    for (const [x, y] of [[130, 106], [150, 110], [180, 104], [206, 108]]) flowers(x, y, 7);
    bush(122, 108); bush(196, 110);

    // southern hedge
    for (let x = 2; x < 292; x += 9) bush(x, 196);
    for (const x of [26, 70, 168, 214, 262]) tree(x, 206);
  }

  /* ===== Agents ===== */
  const LINES = {
    efm: ['What does aggressive driving mean to humans?', 'From human semantics to mathematical decisions.', 'Different behavioral semantics, one decision mechanism.'],
    dist: ['Training data is finite. Reality is not.', 'New environments, universal physical principles.', 'Less data, more physics-informed intelligence.'],
    hw: ['What makes a scenario safety-critical?', 'Exploring the unknown boundaries of safety.', 'Generating scenarios to uncover hidden failures.'],
    cafe: ['Great research begins with a good coffee.', 'Less uncertainty in my coffee, please.'],
    chat: ['Welcome to a world of trustworthy autonomy!', 'The real world rarely follows a script.', 'Intelligence is more than making predictions.',
           'New scenarios, same laws of physics.', 'Trust is earned, one decision at a time.', 'See you at the next intersection!'],
  };
  const AGENT_PROFILES = [
    { name: 'Chengyue', hair: '#1d1d24', skin: '#f1cba4', shirt: '#2f4f7f', pants: '#3a3f4b',
      lines: ['Welcome to TrustVille, my little research world!', 'Bringing trustworthy autonomy into the real world.', 'Exploring the science behind autonomous intelligence.'] },
    { name: 'Newton', hair: '#6b4428', skin: '#e3b088', shirt: '#d9734e', pants: '#4d5a7a',
      lines: ['Gravity needs no training data.', 'The world changes, but physical laws remain.', 'Physics is my most reliable prior.'] },
    { name: 'Simon', hair: '#2d2a2a', skin: '#f4d2b2', shirt: '#4f86c6', pants: '#5b4a3a',
      lines: ['How do humans actually make decisions?', 'Can machines understand what cautious means?', 'Intelligence should be understandable to humans.'] },
    { name: 'Atlas', hair: '#a0522d', skin: '#f2c7a0', shirt: '#5fae84', pants: '#44506a',
      lines: ['Understanding the world before acting in it.', 'Every interaction reshapes my future.', 'My actions are part of world dynamics.'] },
    { name: 'Euler', hair: '#23232e', skin: '#e8bb92', shirt: '#8e6bbf', pants: '#3d3d48',
      lines: ['Every maneuver must respect physical constraints.', 'Missing observations do not change physical laws.', 'Mathematics helps me navigate the unknown.'] },
    { name: 'Turing', hair: '#d9ae55', skin: '#f5d6bb', shirt: '#e5b143', pants: '#5a4a6a',
      lines: ['Can intelligence generalize beyond its experience?', 'Finite data, infinite possibilities.', 'Learning patterns is not enough to understand.'] },
    { name: 'Aegis', hair: '#c4683a', skin: '#c99064', shirt: '#e46f80', pants: '#4b5568',
      lines: ['Where exactly is my safety boundary?', 'Rare scenarios can reveal fundamental weaknesses.', 'Knowing my limits makes me more trustworthy.'] },
  ];
  const START = ['PA', 'L1', 'dist:road', 'PB', 'efm:road', 'hw:road', 'R2'];

  const bubbleLayer = root.querySelector('.town-bubbles');
  // Repeat car → drone → person so any remainder removes a person first,
  // then a drone. With seven agents this yields 3 cars, 2 drones, 2 people.
  const AGENT_ORDER = ['car', 'drone', 'person'];
  const agents = AGENT_PROFILES.map((p, i) => {
    const at = START[i];
    const kind = AGENT_ORDER[i % AGENT_ORDER.length];
    const el = document.createElement('div');
    el.className = 'town-bubble';
    bubbleLayer.appendChild(el);
    const speed = kind === 'person' ? 9 + Math.random() * 5 : kind === 'car' ? 14 + Math.random() * 4 : 12 + Math.random() * 4;
    return { ...p, kind, el, x: NODES[at][0], y: NODES[at][1], from: at, to: at, t: 1,
             speed, face: 'down', inside: 0, said: 0, phase: i };
  });

  let speaking = 0;
  function say(a, text) {
    if (speaking >= 2 || a.said > 0) return;
    // keep bubbles from stacking on top of each other
    if (agents.some(o => o.said > 0 && Math.abs(o.x - a.x) < 90 && Math.abs(o.y - a.y) < 24)) return;
    a.el.replaceChildren();
    const who = document.createElement('b');
    who.textContent = a.name + ':';
    a.el.append(who, ' ' + text);
    a.el.classList.add('show');
    a.said = 3.6;
    speaking++;
  }

  function update(a, dt) {
    if (a.said > 0 && (a.said -= dt) <= 0) { a.el.classList.remove('show'); speaking--; }
    if (a.inside > 0) {
      if ((a.inside -= dt) <= 0) {
        const lines = LINES[DOORS[a.to]];
        if (lines && Math.random() < 0.75) say(a, pick(lines));
      }
      return;
    }
    if (a.t >= 1) {
      const here = a.to;
      if (DOORS[here] && a.from !== here) {
        // arrived at a door: spend a while inside
        a.inside = 2.5 + Math.random() * 4;
        a.from = here;
        return;
      }
      const ahead = ADJ[here].filter(n => n !== a.from);
      a.to = pick(ahead.length ? ahead : ADJ[here]);
      a.from = here;
      a.t = 0;
    }
    const [x1, y1] = NODES[a.from], [x2, y2] = NODES[a.to];
    const len = Math.max(1, Math.abs(x2 - x1) + Math.abs(y2 - y1));
    a.t = Math.min(1, a.t + (a.speed * dt) / len);
    a.x = x1 + (x2 - x1) * a.t;
    a.y = y1 + (y2 - y1) * a.t;
    a.face = x2 > x1 ? 'right' : x2 < x1 ? 'left' : y2 < y1 ? 'up' : 'down';
  }

  function positionBubble(a, x, y, lift) {
    if (a.said <= 0) return;
    const lx = (x / W) * 100;
    a.el.style.left = lx + '%';
    a.el.style.top = ((y - lift) / H) * 100 + '%';
    a.el.style.setProperty('--shift', lx < 22 ? '-12%' : lx > 70 ? '-88%' : '-50%');
  }

  function drawCar(a, time, x, y) {
    const horizontal = a.face === 'left' || a.face === 'right';
    const blink = Math.floor(time * 5 + a.phase) % 2;
    R(ctx, x - 4, y, 9, 1, 'rgba(70,90,50,.35)');
    if (horizontal) {
      R(ctx, x - 4, y - 5, 9, 4, a.shirt);
      R(ctx, x - 2, y - 7, 5, 2, a.shirt);
      R(ctx, x - 1, y - 6, 3, 2, P.glassL);
      R(ctx, x - 3, y - 1, 2, 1, P.ink); R(ctx, x + 2, y - 1, 2, 1, P.ink);
      const nose = a.face === 'right' ? x + 4 : x - 4;
      R(ctx, nose, y - 4, 1, 1, blink ? P.gold : P.white);
      R(ctx, a.face === 'right' ? x - 4 : x + 4, y - 3, 1, 1, P.red);
    } else {
      R(ctx, x - 3, y - 8, 7, 8, a.shirt);
      R(ctx, x - 2, y - 6, 5, 3, P.glassL);
      R(ctx, x - 3, y - 7, 1, 2, P.ink); R(ctx, x + 3, y - 7, 1, 2, P.ink);
      R(ctx, x - 3, y - 2, 1, 2, P.ink); R(ctx, x + 3, y - 2, 1, 2, P.ink);
      const noseY = a.face === 'up' ? y - 8 : y - 1;
      R(ctx, x - 2, noseY, 1, 1, blink ? P.gold : P.white);
      R(ctx, x + 2, noseY, 1, 1, blink ? P.gold : P.white);
    }
    positionBubble(a, x, y, 11);
  }

  function drawDrone(a, time, x, y) {
    const hover = Math.floor(time * 4 + a.phase) % 2;
    const airY = y - 8 - hover;
    const rotor = Math.floor(time * 10 + a.phase) % 2;
    R(ctx, x - 3, y, 7, 1, 'rgba(70,90,50,.25)');
    R(ctx, x - 5, airY - 2, 11, 1, a.pants);
    R(ctx, x - 4, airY - 3, 2, 1, rotor ? P.ink : P.glassD);
    R(ctx, x + 3, airY - 3, 2, 1, rotor ? P.ink : P.glassD);
    R(ctx, x - 2, airY - 3, 5, 4, a.shirt);
    R(ctx, x - 1, airY - 2, 3, 2, P.glassL);
    R(ctx, x - 4, airY - 1, 2, 2, a.pants); R(ctx, x + 3, airY - 1, 2, 2, a.pants);
    const noseX = a.face === 'right' ? x + 2 : a.face === 'left' ? x - 2 : x;
    const noseY = a.face === 'up' ? airY - 3 : airY;
    R(ctx, noseX, noseY, 1, 1, P.gold);
    positionBubble(a, x, y, 16);
  }

  function drawPerson(a, time, x, y) {
    const step = Math.floor(time * 6 + a.phase) % 2;
    R(ctx, x - 2, y, 5, 1, 'rgba(70,90,50,.35)');
    R(ctx, x - 1, y - 8, 3, 1, a.hair);
    R(ctx, x - 2, y - 7, 5, 1, a.hair);
    R(ctx, x - 2, y - 6, 5, 1, a.face === 'up' ? a.hair : a.skin);
    if (a.face === 'right') { R(ctx, x - 2, y - 6, 1, 1, a.hair); R(ctx, x + 1, y - 6, 1, 1, P.ink); }
    if (a.face === 'left') { R(ctx, x + 2, y - 6, 1, 1, a.hair); R(ctx, x - 1, y - 6, 1, 1, P.ink); }
    if (a.face === 'down') { R(ctx, x - 1, y - 6, 1, 1, P.ink); R(ctx, x + 1, y - 6, 1, 1, P.ink); }
    R(ctx, x - 1, y - 5, 3, 1, a.skin);
    R(ctx, x - 2, y - 4, 5, 2, a.shirt);
    R(ctx, x - 2, y - 3, 1, 1, a.skin); R(ctx, x + 2, y - 3, 1, 1, a.skin);
    R(ctx, x - 1, y - 2, 3, 1, a.pants);
    if (step) R(ctx, x, y - 1, 1, 1, a.pants);
    else { R(ctx, x - 1, y - 1, 1, 1, a.pants); R(ctx, x + 1, y - 1, 1, 1, a.pants); }

    positionBubble(a, x, y, 10);
  }

  function drawAgent(a, time) {
    const x = Math.round(a.x), y = Math.round(a.y);
    if (a.kind === 'car') drawCar(a, time, x, y);
    else if (a.kind === 'drone') drawDrone(a, time, x, y);
    else drawPerson(a, time, x, y);
  }

  /* ===== Animated scenery ===== */
  function drawScenery(time) {
    // river shimmer and a punt drifting along the Cam
    for (let i = 0; i < 14; i++) {
      const y = ((i * 31 + time * 6) % (H + 8)) - 4;
      R(ctx, 300 + ((i * 7) % 15), Math.round(y), 3, 1, P.waterL);
    }
    const py = Math.round(40 + (Math.sin(time * 0.12) * 0.5 + 0.5) * 120);
    R(ctx, 305, py - 6, 7, 14, '#8a5a35'); R(ctx, 306, py - 5, 5, 12, '#b07a4a');
    R(ctx, 307, py - 2, 3, 3, '#3d5a8a'); R(ctx, 307, py - 4, 3, 2, '#f1cba4'); R(ctx, 307, py - 5, 3, 1, '#2a2a2a');
    R(ctx, 312, py - 12, 1, 18, '#5a3d24');

    // foundry smoke
    const f = byId.hw;
    for (let i = 0; i < 3; i++) {
      const p = (time * 0.35 + i / 3) % 1;
      const s = 2 + Math.round(p * 3);
      ctx.globalAlpha = 0.75 * (1 - p);
      R(ctx, f.x + 61 - (s >> 1) + Math.round(Math.sin(time + i) * 2 + p * 5), Math.round(f.top - 3 - p * 18), s, s, '#e6e3e0');
    }
    ctx.globalAlpha = 1;

    // relay mast beacon and signal arcs
    const r = byId.dist, mx = r.x + 78;
    R(ctx, mx, r.top - 1, 1, 1, Math.floor(time * 2) % 2 ? '#ff6a5a' : '#8a2f28');
    const wave = Math.floor(time * 2.5) % 4;
    for (let k = 1; k <= wave; k++) {
      ctx.globalAlpha = 1 - k * 0.22;
      R(ctx, mx - 2 - k * 2, r.top - k, 1, 3, '#ffffff');
      R(ctx, mx + 2 + k * 2, r.top - k, 1, 3, '#ffffff');
    }
    ctx.globalAlpha = 1;

    // flag on the federation hall
    const fx = r.x + 21, fy = r.y - 8, flap = Math.floor(time * 3) % 2;
    R(ctx, fx, fy, 7, 4, DIRS[1].roof);
    R(ctx, fx + 6, fy + flap, 2, 4 - flap, DIRS[1].roof);
    R(ctx, fx + 2, fy + 1, 3, 2, P.white);
  }

  /* ===== Loop ===== */
  drawStatic();

  let last = 0, clock = 0, chatter = 3, running = false, visible = true, raf = 0;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let paused = reduceMotion;

  function frame(time) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bg, 0, 0);
    ctx.setTransform(S, 0, 0, S, 0, 0);
    drawScenery(time);
    agents.filter(a => a.inside <= 0).sort((p, q) => p.y - q.y).forEach(a => drawAgent(a, time));
  }

  function tick(now) {
    const dt = Math.min(0.1, (now - last) / 1000 || 0);
    last = now;
    clock += dt;
    for (const a of agents) update(a, dt);
    if ((chatter -= dt) <= 0) {
      chatter = 3 + Math.random() * 3;
      const a = pick(agents.filter(x => x.inside <= 0));
      if (a) say(a, pick(a.lines && Math.random() < 0.6 ? a.lines : LINES.chat));
    }
    frame(clock);
    raf = requestAnimationFrame(tick);
  }

  function sync() {
    const go = !paused && visible;
    if (go && !running) { running = true; last = performance.now(); raf = requestAnimationFrame(tick); }
    if (!go && running) { running = false; cancelAnimationFrame(raf); }
  }

  const motion = root.querySelector('.town-motion');
  const label = () => {
    motion.textContent = paused ? 'Play animation' : 'Pause animation';
    motion.setAttribute('aria-pressed', String(paused));
    if (paused) for (const a of agents) a.el.classList.remove('show');
  };
  motion.addEventListener('click', () => { paused = !paused; label(); sync(); });
  label();

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }).observe(stage);
  }
  frame(0);
  sync();

  /* ===== Static building labels ===== */
  const spots = root.querySelector('.town-spots');
  const markers = [];
  const pct = (v, total) => (v / total) * 100 + '%';

  for (const b of BUILDINGS) {
    const top = b.top ?? b.y - 2;
    const marker = document.createElement('div');
    marker.className = 'town-spot dir-' + (b.dir + 1);
    marker.setAttribute('aria-hidden', 'true');
    marker.style.left = pct(b.x - 5, W);
    marker.style.top = pct(top, H);
    marker.style.width = pct(b.w + 10, W);
    marker.style.height = pct(b.y + b.h + 2 - top, H);
    const tag = document.createElement('span');
    tag.className = 'town-label';
    const num = document.createElement('span');
    num.className = 'town-label-num';
    num.textContent = ['I', 'II', 'III'][b.dir];
    const name = document.createElement('span');
    name.className = 'town-label-name';
    name.textContent = b.name;
    tag.append(num, name);
    marker.appendChild(tag);
    spots.appendChild(marker);
    markers.push(marker);
  }

  // keep each label inside the map, sliding it sideways when a long name would run off an edge
  function fitLabels() {
    const box = stage.getBoundingClientRect();
    for (const marker of markers) {
      const tag = marker.querySelector('.town-label');
      tag.style.removeProperty('--nudge');
      const r = tag.getBoundingClientRect();
      const nudge = Math.max(0, box.left + 4 - r.left) - Math.max(0, r.right - (box.right - 4));
      if (nudge) tag.style.setProperty('--nudge', Math.round(nudge) + 'px');
    }
  }
  if ('ResizeObserver' in window) new ResizeObserver(fitLabels).observe(stage);
  else fitLabels();
  // web fonts change label widths once they arrive
  if (document.fonts) document.fonts.ready.then(fitLabels);

})();
