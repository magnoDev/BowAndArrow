/*
 * Flecha Ligeira — jogo de arco e flecha em HTML5 Canvas.
 * Arte, personagens e fases originais, todos desenhados por código.
 */
(() => {
  'use strict';

  // ---------------------------------------------------------------- constantes
  const W = 960, H = 540;
  const GROUND = 480;
  const PLAYER_X = 78;
  const MIN_Y = 92, MAX_Y = GROUND - 44;
  const ARROW_LEN = 36;
  const GRAVITY_ARROW = 70;
  const CHARGE_TIME = 0.8;
  const MAX_LIVES = 5;

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const stage = document.getElementById('stage');
  let scale = 1;

  // ---------------------------------------------------------------- utilidades
  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(rand(a, b + 1));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const pad = (n, l) => String(Math.max(0, Math.floor(n))).padStart(l, '0');
  const $ = (id) => document.getElementById(id);

  // ---------------------------------------------------------------- estado
  const G = {
    state: 'menu',            // menu | intro | playing | clear | lost | gameover | paused
    prevState: null,
    score: 0, lives: 3, levelIndex: 0, loop: 0, arrows: 0,
    player: { y: H / 2, targetY: H / 2, charge: 0, drawing: false, cooldown: 0, invuln: 0, bob: 0 },
    shots: [], entities: [], particles: [], texts: [],
    L: null, stateT: 0, time: 0, shake: 0, flash: 0,
    stats: { shots: 0, hits: 0 },
    message: '', submitted: false, isTouch: false,
  };
  const diff = () => 1 + G.loop * 0.35;

  // ---------------------------------------------------------------- temas visuais
  const THEMES = {
    day:    { sky: ['#4fb8ec', '#c4ecff'], hills: ['#8fd07a', '#62ad52'], ground: '#3d8a38', dirt: '#6b4a2b', sun: '#fff3a0' },
    sunset: { sky: ['#f47b5a', '#ffd9a1'], hills: ['#d08a57', '#a5633b'], ground: '#5d7a2e', dirt: '#5a3c22', sun: '#ffe08a' },
    night:  { sky: ['#0f1433', '#3a3f78'], hills: ['#2a3a5c', '#1c2844'], ground: '#1d3a33', dirt: '#2a2018', moon: true },
    storm:  { sky: ['#30343f', '#6d7486'], hills: ['#4a5560', '#353e48'], ground: '#2c3d32', dirt: '#2f241a', rain: true },
  };
  const STARS = Array.from({ length: 70 }, () => ({ x: rand(0, W), y: rand(0, 320), s: rand(0.6, 1.8), p: rand(0, 6) }));
  const CLOUDS = Array.from({ length: 6 }, (_, i) => ({ x: i * 180 + rand(0, 80), y: rand(40, 170), s: rand(0.6, 1.2), v: rand(6, 16) }));
  const RAIN = Array.from({ length: 120 }, () => ({ x: rand(0, W), y: rand(0, H), v: rand(600, 900) }));

  // ---------------------------------------------------------------- fases
  // Cada fase define: nome, descrição, flechas, tema, setup() e, opcionalmente, update().
  const LEVELS = [
    {
      name: 'Festa dos Balões', desc: 'Estoure os 15 balões vermelhos!', arrows: 20, theme: 'day', label: 'Balões',
      setup(L) {
        L.goal = 15;
        for (let i = 0; i < 15; i++) addBalloon('red', i);
      },
    },
    {
      name: 'Balões Dourados', desc: 'Dourados valem o triplo. Cuidado com os balões-trovão pretos!', arrows: 20, theme: 'day', label: 'Balões',
      setup(L) {
        L.goal = 14;
        for (let i = 0; i < 10; i++) addBalloon('red', i);
        for (let i = 0; i < 4; i++) addBalloon('gold', i);
        for (let i = 0; i < 5; i++) addBalloon('black', i);
      },
    },
    {
      name: 'Vale das Geleias', desc: 'Geleias grandes se dividem em duas quando acertadas.', arrows: 24, theme: 'sunset', label: 'Geleias',
      setup(L) {
        L.goal = 12;
        for (let i = 0; i < 4; i++) addSlime(2, 480 + i * 115, GROUND - 30 - rand(0, 200));
      },
    },
    {
      name: 'Revoada de Morcegos', desc: 'Não deixe os morcegos tocarem em você!', arrows: 26, theme: 'sunset', label: 'Morcegos',
      setup(L) { L.goal = 16; L.queue = 16; L.spawnT = 0.5; L.every = 1.1; L.maxAlive = 5; },
      update(L, dt) {
        spawner(L, dt, () => addBat());
      },
    },
    {
      name: 'Alvo Andarilho', desc: 'Acerte o alvo 6 vezes. Na mosca = flecha extra!', arrows: 12, theme: 'day', label: 'Acertos',
      setup(L) { L.goal = 6; addTarget(); },
    },
    {
      name: 'Névoa Assombrada', desc: 'Fantasmas só podem ser atingidos visíveis. Alguns ziguezagueiam, outros dão investidas!', arrows: 24, theme: 'night', label: 'Fantasmas',
      setup(L) { L.goal = 14; L.queue = 14; L.spawnT = 0.3; L.every = 1.2; L.maxAlive = 5; },
      update(L, dt) {
        spawner(L, dt, () => addGhost());
      },
    },
    {
      name: 'Nuvem Rabugenta', desc: 'Derrote o chefe e desvie dos raios!', arrows: 45, theme: 'storm', label: 'Vida do chefe',
      setup(L) { const b = addBoss(); L.goal = b.maxHp; L.boss = true; },
    },
  ];

  function spawner(L, dt, make) {
    L.spawnT -= dt;
    const alive = G.entities.filter((e) => e.counts && e.alive).length;
    if (L.queue > 0 && L.spawnT <= 0 && alive < L.maxAlive) {
      L.queue--;
      L.spawnT = L.every / diff();
      make();
    }
  }

  // ---------------------------------------------------------------- criação de entidades
  function addBalloon(kind, i) {
    const d = diff();
    const speed = kind === 'gold' ? rand(120, 160) : kind === 'black' ? rand(50, 80) : rand(45, 85);
    G.entities.push({
      type: 'balloon', kind, alive: true, counts: kind !== 'black',
      baseX: rand(430, 910), x: 0, y: H + 40 + i * rand(40, 70) + rand(0, 80),
      vy: -speed * d, r: kind === 'gold' ? 18 : 22, t: rand(0, 6), sway: kind === 'gold' ? 40 : rand(6, 18),
    });
  }
  function addSlime(size, x, y) {
    const d = diff();
    G.entities.push({
      type: 'slime', size, alive: true, counts: true, x, y,
      vx: rand(-60, 60) * d, vy: 0, r: size === 2 ? 30 : 18, jump: rand(420, 600), squash: 0,
      hue: size === 2 ? 120 : 95,
    });
  }
  function addBat() {
    const d = diff();
    G.entities.push({
      type: 'bat', alive: true, counts: true, harmful: true,
      x: W + 40, baseY: rand(120, GROUND - 80), y: 0, vx: -rand(90, 150) * d,
      amp: rand(30, 110), f: rand(1.5, 3), t: rand(0, 6), r: 18,
    });
  }
  function addTarget() {
    // O alvo é desenhado como elipse (visto de lado): raio horizontal 20, vertical 44.
    G.entities.push({ type: 'target', alive: true, counts: false, x: 860, y: H / 2, t: 0, speed: 1.1 * diff(), rx: 20, ry: 44 });
  }
  const GHOST_KINDS = ['flutuante', 'ziguezague', 'investida'];
  function addGhost() {
    const d = diff();
    const kind = GHOST_KINDS[randi(0, 2)];
    const y = rand(120, GROUND - 90);
    G.entities.push({
      type: 'ghost', kind, alive: true, counts: true, harmful: true,
      x: W + 40, y, baseY: y, t: rand(0, 6), r: 24, alpha: 0,
      vx: -(kind === 'ziguezague' ? rand(55, 110) : kind === 'investida' ? rand(25, 45) : rand(35, 95)) * d,
      f: rand(1.0, 3.2),              // ritmo de aparecer/sumir
      amp: rand(60, 140),             // amplitude do ziguezague
      wf: rand(1.8, 3.6),             // frequência do ziguezague
      chase: rand(0.3, 0.9),          // quanto persegue o jogador
      dashT: rand(1.5, 3), dashing: 0, windup: 0, dvx: 0, dvy: 0,
    });
  }
  function addBoss() {
    const d = diff();
    const hp = Math.round(18 * d);
    const b = { type: 'boss', alive: true, counts: false, x: 800, y: H / 2, t: 0, hp, maxHp: hp, fireT: 2, hurtT: 0, rx: 80, ry: 58 };
    G.entities.push(b);
    return b;
  }
  function addBolt(x, y) {
    const d = diff();
    const tx = PLAYER_X, ty = G.player.y;
    const sp = 300 * Math.min(d, 1.8);
    const ang = Math.atan2(ty - y, tx - x);
    G.entities.push({ type: 'bolt', alive: true, harmful: true, x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: 10, t: 0 });
  }

  // ---------------------------------------------------------------- comportamento por tipo
  const TYPES = {
    balloon: {
      update(e, dt) {
        e.t += dt;
        e.y += e.vy * dt;
        e.x = e.baseX + Math.sin(e.t * 1.3) * e.sway;
        if (e.y < -60) { e.y = H + 50; e.baseX = rand(430, 910); }
      },
      hit(e, a) {
        e.alive = false;
        Sfx.pop();
        const col = e.kind === 'gold' ? '#ffd23f' : e.kind === 'black' ? '#333' : '#e8333a';
        burst(e.x, e.y, col, 14);
        if (e.kind === 'black') {
          const lost = Math.min(2, G.arrows);
          G.arrows -= lost;
          addScore(-100, e.x, e.y, '#ff5050');
          floatText(e.x, e.y - 24, lost ? `-${lost} flechas!` : 'Trovão!', '#ffcc00');
          G.flash = 0.25;
          Sfx.bad();
        } else {
          scoreHit(e.kind === 'gold' ? 150 : 50, e, a);
        }
        return 'pierce';
      },
    },
    slime: {
      update(e, dt) {
        e.vy += 800 * dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.squash = Math.max(0, e.squash - dt * 4);
        if (e.y + e.r >= GROUND) { e.y = GROUND - e.r; e.vy = -e.jump * Math.sqrt(diff()) * 0.9; e.squash = 1; }
        if (e.x < 420) { e.x = 420; e.vx = Math.abs(e.vx); }
        if (e.x > W - 30) { e.x = W - 30; e.vx = -Math.abs(e.vx); }
      },
      hit(e, a) {
        e.alive = false;
        Sfx.squish();
        burst(e.x, e.y, e.size === 2 ? '#4cd964' : '#a6e85c', 16);
        scoreHit(e.size === 2 ? 80 : 120, e, a);
        if (e.size === 2) {
          for (const s of [-1, 1]) {
            addSlime(1, e.x + s * 15, e.y);
            const n = G.entities[G.entities.length - 1];
            n.vx = s * rand(80, 140) * diff();
            n.vy = -rand(250, 400);
          }
        }
        return 'stop';
      },
    },
    bat: {
      update(e, dt) {
        e.t += dt;
        e.x += e.vx * dt;
        e.y = e.baseY + Math.sin(e.t * e.f) * e.amp;
        e.y = clamp(e.y, 70, GROUND - 30);
        if (e.x < -40) { e.alive = false; G.L.queue++; } // escapou: volta para a fila
      },
      hit(e, a) {
        e.alive = false;
        Sfx.hit();
        burst(e.x, e.y, '#6a4c93', 14);
        scoreHit(100, e, a);
        return 'stop';
      },
    },
    target: {
      update(e, dt) {
        e.t += dt * e.speed;
        e.y = H / 2 + 20 + Math.sin(e.t) * 165 + Math.sin(e.t * 2.7) * 25;
      },
      hitTest(e, x, y) {
        const dx = (x - e.x) / e.rx, dy = (y - e.y) / e.ry;
        return dx * dx + dy * dy < 1;
      },
      hit(e, a) {
        // A pontuação depende da altura em que a flecha entra (anéis vistos de lado).
        const dist = Math.abs(a.y - e.y);
        let pts, label;
        if (dist < 9) { pts = 300; label = 'NA MOSCA!'; G.arrows++; Sfx.bonus(); }
        else if (dist < 24) { pts = 150; label = 'Ótimo!'; Sfx.thud(); }
        else { pts = 60; label = 'Acertou'; Sfx.thud(); }
        G.L.count++;
        G.stats.hits++;
        addScore(pts, e.x, e.y - 50);
        floatText(e.x - 20, e.y - 75, label + (pts === 300 ? ' +1 flecha' : ''), pts === 300 ? '#ffe14d' : '#fff');
        e.speed += 0.18;
        burst(a.x, a.y, '#d8b07a', 8);
        a.x = e.x + 4; // crava a ponta no centro do alvo
        return 'stick';
      },
    },
    ghost: {
      update(e, dt) {
        const d = diff();
        e.t += dt;
        let target = 0.5 + 0.5 * Math.sin(e.t * e.f);
        if (e.kind === 'ziguezague') {
          e.x += e.vx * dt;
          e.baseY += (G.player.y - e.baseY) * e.chase * 0.5 * dt;
          e.y = e.baseY + Math.sin(e.t * e.wf) * e.amp;
        } else if (e.kind === 'investida') {
          if (e.dashing > 0) {
            // avança rápido na direção do jogador
            e.dashing -= dt;
            e.x += e.dvx * dt;
            e.y += e.dvy * dt;
            target = 1;
          } else if (e.windup > 0) {
            // tremida de aviso antes da investida
            e.windup -= dt;
            e.x += Math.sin(e.t * 60) * 1.5;
            target = 1;
            if (e.windup <= 0) {
              const ang = Math.atan2(G.player.y - e.y, PLAYER_X - e.x);
              const sp = rand(220, 320) * d;
              e.dvx = Math.cos(ang) * sp;
              e.dvy = Math.sin(ang) * sp;
              e.dashing = rand(0.5, 0.8);
            }
          } else {
            e.x += e.vx * dt;
            e.y += Math.sin(e.t * 2.5) * 40 * dt;
            e.dashT -= dt;
            if (e.dashT <= 0 && e.x < W - 60) { e.windup = 0.45; e.dashT = rand(1.8, 3.2) / d; }
          }
        } else {
          // flutuante: persegue o jogador com ondulação e muda de velocidade
          e.x += e.vx * (0.7 + 0.6 * Math.sin(e.t * 0.9)) * dt;
          e.y += (G.player.y - e.y) * e.chase * dt + Math.sin(e.t * 3) * 60 * dt;
        }
        e.y = clamp(e.y, 80, GROUND - 40);
        e.alpha += (target - e.alpha) * Math.min(1, dt * 6);
        if (e.x < -50) { e.x = W + 40; e.dashing = 0; e.windup = 0; }
      },
      hittable: (e) => e.alpha > 0.45,
      dangerous: (e) => e.alpha > 0.25,
      hit(e, a) {
        e.alive = false;
        Sfx.hit();
        burst(e.x, e.y, '#dff6ff', 18);
        scoreHit(120, e, a);
        return 'stop';
      },
    },
    boss: {
      update(e, dt) {
        const d = diff();
        e.t += dt;
        const rage = 1 + (1 - e.hp / e.maxHp) * 0.8;
        e.y = H / 2 - 10 + Math.sin(e.t * 0.9 * rage) * 150;
        e.x = 790 + Math.sin(e.t * 0.45) * 50;
        e.hurtT = Math.max(0, e.hurtT - dt);
        e.fireT -= dt;
        if (e.fireT <= 0) {
          e.fireT = rand(1.1, 1.9) / (d * rage);
          addBolt(e.x - 60, e.y + 20);
          Sfx.zap();
        }
      },
      hitTest(e, x, y) {
        const dx = (x - e.x) / e.rx, dy = (y - e.y) / e.ry;
        return dx * dx + dy * dy < 1;
      },
      hit(e, a) {
        e.hp--;
        e.hurtT = 0.15;
        G.L.count++;
        G.stats.hits++;
        addScore(50, a.x, a.y);
        burst(a.x, a.y, '#cfd8e3', 8);
        Sfx.hit();
        if (e.hp <= 0) {
          e.alive = false;
          Sfx.boom();
          G.shake = 0.6;
          for (let i = 0; i < 5; i++) burst(e.x + rand(-60, 60), e.y + rand(-40, 40), i % 2 ? '#ffffff' : '#9aa6b8', 20);
          addScore(2000, e.x, e.y - 20, '#ffe14d');
          for (const o of G.entities) if (o.type === 'bolt') o.alive = false;
          return 'stop';
        }
        return 'stick';
      },
    },
    bolt: {
      update(e, dt) {
        e.t += dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        if (e.x < -30 || e.y < -30 || e.y > H + 30) e.alive = false;
      },
      hittable: () => false,
    },
  };

  // ---------------------------------------------------------------- pontuação e efeitos
  function addScore(pts, x, y, color) {
    G.score = Math.max(0, G.score + pts);
    if (x !== undefined) floatText(x, y, (pts > 0 ? '+' : '') + pts, color || (pts > 0 ? '#fff' : '#ff5050'));
  }
  function scoreHit(base, e, a) {
    a.hits++;
    G.stats.hits++;
    if (e.counts) G.L.count++;
    const mult = a.hits;
    addScore(base * mult, e.x, e.y - 10, mult > 1 ? '#ffe14d' : '#fff');
    if (mult > 1) { floatText(e.x, e.y - 34, `COMBO x${mult}!`, '#ff9f1c'); Sfx.bonus(); }
  }
  function floatText(x, y, text, color) {
    G.texts.push({ x: clamp(x, 60, W - 60), y, text, color: color || '#fff', life: 1.2 });
  }
  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), s = rand(60, 260);
      G.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.4, 0.9), max: 0.9, color, size: rand(2, 5) });
    }
  }

  // ---------------------------------------------------------------- fluxo do jogo
  function newGame() {
    G.score = 0; G.lives = 3; G.levelIndex = 0; G.loop = 0;
    G.stats = { shots: 0, hits: 0 };
    G.submitted = false;
    startLevel();
  }

  function startLevel() {
    const def = LEVELS[G.levelIndex];
    G.L = { def, count: 0, goal: 1, queue: 0, failT: 0 };
    G.entities = []; G.shots = []; G.particles = []; G.texts = [];
    G.arrows = def.arrows + (G.loop > 0 ? 2 : 0);
    G.player.charge = 0; G.player.drawing = false; G.player.cooldown = 0; G.player.invuln = 0;
    def.setup(G.L);
    setState('intro');
    Sfx.level();
  }

  function setState(s) {
    G.state = s;
    G.stateT = 0;
    syncHudButtons();
  }

  function levelCleared() {
    const bonus = G.arrows * 25 * (G.levelIndex + 1 + G.loop * LEVELS.length);
    G.L.bonus = bonus;
    G.score += bonus;
    setState('clear');
    Sfx.clear();
  }

  function nextLevel() {
    G.levelIndex++;
    if (G.levelIndex >= LEVELS.length) {
      G.levelIndex = 0;
      G.loop++;
      G.lives = Math.min(MAX_LIVES, G.lives + 1);
    }
    startLevel();
  }

  function loseLife(reason) {
    if (G.state !== 'playing') return;
    G.lives--;
    G.message = reason;
    G.shake = 0.4;
    G.player.drawing = false;
    Sfx.hurt();
    burst(PLAYER_X, G.player.y, '#e74c3c', 20);
    setState('lost');
  }

  function gameOver() {
    setState('gameover');
    Sfx.over();
    setTimeout(showGameOver, 900);
  }

  const levelNumber = () => G.loop * LEVELS.length + G.levelIndex + 1;

  // ---------------------------------------------------------------- tiro
  function startDraw() {
    if (G.state !== 'playing' || G.arrows <= 0) return;
    G.player.drawing = true;
    G.player.charge = 0;
  }
  function release() {
    const p = G.player;
    if (!p.drawing) return;
    p.drawing = false;
    if (G.state !== 'playing' || G.arrows <= 0 || p.cooldown > 0) { p.charge = 0; return; }
    const power = 0.25 + 0.75 * p.charge;
    const speed = 420 + 760 * power;
    G.shots.push({ x: PLAYER_X + 22 + ARROW_LEN, y: p.y - 2, vx: speed, vy: 0, state: 'fly', hits: 0, life: 0 });
    G.arrows--;
    G.stats.shots++;
    p.cooldown = 0.28;
    p.charge = 0;
    Sfx.shoot();
  }

  // ---------------------------------------------------------------- atualização
  function update(dt) {
    G.time += dt;
    G.stateT += dt;
    G.shake = Math.max(0, G.shake - dt);
    G.flash = Math.max(0, G.flash - dt);

    // decoração
    for (const c of CLOUDS) { c.x -= c.v * dt; if (c.x < -150) { c.x = W + 100; c.y = rand(40, 170); } }
    for (const r of RAIN) { r.y += r.v * dt; r.x -= r.v * 0.2 * dt; if (r.y > H) { r.y = -10; r.x = rand(0, W + 100); } }

    if (G.state === 'paused' || G.state === 'menu') {
      if (G.state === 'menu') G.player.y = H / 2 + Math.sin(G.time) * 60;
      return;
    }

    updatePlayer(dt);
    updateParticles(dt);

    if (G.state === 'intro') {
      if (G.stateT > 2.2) setState('playing');
      return;
    }
    if (G.state === 'clear') { if (G.stateT > 2.8) nextLevel(); return; }
    if (G.state === 'lost') {
      if (G.stateT > 2.2) { if (G.lives <= 0) gameOver(); else startLevel(); }
      return;
    }
    if (G.state !== 'playing') return;

    const L = G.L;
    if (L.def.update) L.def.update(L, dt);

    for (const e of G.entities) if (e.alive) TYPES[e.type].update(e, dt);
    updateShots(dt);

    // colisão com o jogador
    if (G.player.invuln <= 0) {
      for (const e of G.entities) {
        if (!e.alive || !e.harmful) continue;
        const T = TYPES[e.type];
        if (T.dangerous && !T.dangerous(e)) continue;
        if (Math.hypot(e.x - PLAYER_X, e.y - G.player.y) < e.r + 22) {
          e.alive = false;
          loseLife(e.type === 'bolt' ? 'Atingido por um raio!' : e.type === 'bat' ? 'Mordido por um morcego!' : 'Assombrado!');
          return;
        }
      }
    }

    G.entities = G.entities.filter((e) => e.alive);

    if (L.count >= L.goal) { levelCleared(); return; }

    // sem flechas e nenhuma voando = perdeu a vida
    if (G.arrows <= 0 && !G.shots.some((s) => s.state === 'fly')) {
      L.failT += dt;
      if (L.failT > 0.8) loseLife('Acabaram as flechas!');
    } else L.failT = 0;
  }

  function updatePlayer(dt) {
    const p = G.player;
    if (keys.up) p.targetY -= 430 * dt;
    if (keys.down) p.targetY += 430 * dt;
    p.targetY = clamp(p.targetY, MIN_Y, MAX_Y);
    const dy = p.targetY - p.y;
    const maxStep = 700 * dt;
    p.y += clamp(dy, -maxStep, maxStep);
    p.cooldown = Math.max(0, p.cooldown - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    if (p.drawing) p.charge = Math.min(1, p.charge + dt / CHARGE_TIME);
  }

  function updateShots(dt) {
    for (const a of G.shots) {
      a.life += dt;
      if (a.state === 'fly') {
        const steps = 3; // sub-passos para não "atravessar" alvos pequenos
        for (let s = 0; s < steps && a.state === 'fly'; s++) {
          const h = dt / steps;
          a.vy += GRAVITY_ARROW * h;
          a.x += a.vx * h;
          a.y += a.vy * h;
          for (const e of G.entities) {
            if (!e.alive || a.state !== 'fly') continue;
            if (a.hitSet && a.hitSet.has(e)) continue;
            const T = TYPES[e.type];
            if (T.hittable && !T.hittable(e)) continue;
            const inside = T.hitTest ? T.hitTest(e, a.x, a.y) : Math.hypot(a.x - e.x, a.y - e.y) < e.r;
            if (!inside) continue;
            (a.hitSet || (a.hitSet = new Set())).add(e);
            const res = T.hit(e, a);
            if (res === 'stop') { a.state = 'fall'; a.vx *= 0.2; a.vy = -60; }
            else if (res === 'stick') { a.state = 'stuck'; a.host = e; a.ox = a.x - e.x; a.oy = a.y - e.y; }
          }
        }
        if (a.y >= GROUND + 4 && a.state === 'fly') { a.state = 'ground'; a.y = GROUND + 4; a.life = 0; }
        if (a.x > W + 60) a.state = 'dead';
      } else if (a.state === 'stuck') {
        if (!a.host.alive) { a.state = 'fall'; a.vx = rand(-40, 40); a.vy = -80; }
        else { a.x = a.host.x + a.ox; a.y = a.host.y + a.oy; }
      } else if (a.state === 'fall') {
        a.vy += 900 * dt;
        a.x += a.vx * dt;
        a.y += a.vy * dt;
        if (a.y > H + 40) a.state = 'dead';
      } else if (a.state === 'ground') {
        if (a.life > 4) a.state = 'dead';
      }
    }
    G.shots = G.shots.filter((a) => a.state !== 'dead');
  }

  function updateParticles(dt) {
    for (const p of G.particles) {
      p.life -= dt;
      p.vy += 400 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    G.particles = G.particles.filter((p) => p.life > 0);
    for (const t of G.texts) { t.life -= dt; t.y -= 40 * dt; }
    G.texts = G.texts.filter((t) => t.life > 0);
  }

  // ---------------------------------------------------------------- desenho
  function theme() {
    if (G.state === 'menu' || !G.L) return THEMES.day;
    return THEMES[G.L.def.theme];
  }

  function render() {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.save();
    if (G.shake > 0) ctx.translate(rand(-6, 6) * G.shake, rand(-6, 6) * G.shake);

    const th = theme();
    drawBackground(th);

    if (G.state === 'menu') drawMenuScene();
    for (const a of G.shots) if (a.state === 'ground') drawArrow(a, 1 - Math.max(0, a.life - 3));
    for (const e of G.entities) if (e.alive) DRAW[e.type](e);
    drawPlayer();
    for (const a of G.shots) if (a.state !== 'ground') drawArrow(a, 1);
    drawParticles();
    if (th.rain) drawRain();
    ctx.restore();

    if (G.flash > 0) { ctx.fillStyle = `rgba(255,255,220,${G.flash * 2})`; ctx.fillRect(0, 0, W, H); }

    if (G.state !== 'menu') {
      drawHud();
      if (G.isTouch && (G.state === 'playing' || G.state === 'intro')) drawTouchHints();
      drawStateBanner();
    }
  }

  function drawBackground(th) {
    const g = ctx.createLinearGradient(0, 0, 0, GROUND);
    g.addColorStop(0, th.sky[0]);
    g.addColorStop(1, th.sky[1]);
    ctx.fillStyle = g;
    ctx.fillRect(-20, -20, W + 40, GROUND + 20);

    if (th.moon) {
      for (const s of STARS) {
        ctx.globalAlpha = 0.5 + 0.5 * Math.sin(G.time * 2 + s.p);
        ctx.fillStyle = '#fff';
        ctx.fillRect(s.x, s.y, s.s, s.s);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#f4f1d0';
      circle(820, 90, 34);
      ctx.fillStyle = th.sky[0];
      circle(836, 80, 30);
    } else if (th.sun) {
      ctx.fillStyle = th.sun;
      ctx.globalAlpha = 0.35;
      circle(820, 95, 60);
      ctx.globalAlpha = 1;
      circle(820, 95, 40);
    }

    if (!th.moon) {
      ctx.fillStyle = th.rain ? 'rgba(80,86,100,0.8)' : 'rgba(255,255,255,0.85)';
      for (const c of CLOUDS) drawCloud(c.x, c.y, c.s);
    }

    hill(GROUND - 70, 40, 0.006, 1.0, th.hills[0]);
    hill(GROUND - 30, 26, 0.011, 3.0, th.hills[1]);

    ctx.fillStyle = th.ground;
    ctx.fillRect(-20, GROUND, W + 40, H - GROUND + 20);
    ctx.fillStyle = th.dirt;
    ctx.fillRect(-20, GROUND + 18, W + 40, H - GROUND);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let x = 0; x < W; x += 24) ctx.fillRect(x + ((x / 24) % 2) * 8, GROUND + 26 + ((x / 24) % 3) * 9, 6, 3);

    // torre de madeira do arqueiro
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(PLAYER_X - 38, 50, 8, GROUND - 50);
    ctx.fillRect(PLAYER_X + 30, 50, 8, GROUND - 50);
    ctx.fillStyle = '#5c3b1f';
    for (let y = 80; y < GROUND; y += 46) ctx.fillRect(PLAYER_X - 30, y, 60, 4);
    ctx.fillStyle = '#8b5e34';
    ctx.fillRect(PLAYER_X - 46, 42, 92, 12);
    ctx.fillStyle = '#444';
    circle(PLAYER_X, 48, 7);
  }

  function hill(base, amp, freq, phase, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-20, GROUND + 2);
    for (let x = -20; x <= W + 20; x += 16) {
      ctx.lineTo(x, base - Math.sin(x * freq + phase) * amp - Math.sin(x * freq * 2.3 + phase * 2) * amp * 0.4);
    }
    ctx.lineTo(W + 20, GROUND + 2);
    ctx.closePath();
    ctx.fill();
  }

  function drawCloud(x, y, s) {
    ctx.beginPath();
    ctx.arc(x, y, 22 * s, 0, Math.PI * 2);
    ctx.arc(x + 26 * s, y - 10 * s, 28 * s, 0, Math.PI * 2);
    ctx.arc(x + 56 * s, y, 22 * s, 0, Math.PI * 2);
    ctx.arc(x + 28 * s, y + 8 * s, 22 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }

  function drawRain() {
    ctx.strokeStyle = 'rgba(180,200,230,0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const r of RAIN) { ctx.moveTo(r.x, r.y); ctx.lineTo(r.x - 4, r.y + 14); }
    ctx.stroke();
  }

  function drawMenuScene() {
    // balões decorativos no menu
    for (let i = 0; i < 7; i++) {
      const y = ((H + 80) - ((G.time * (40 + i * 9) + i * 170) % (H + 160)));
      const x = 450 + i * 70 + Math.sin(G.time + i) * 12;
      DRAW.balloon({ x, y, r: i === 3 ? 18 : 22, kind: i === 3 ? 'gold' : 'red', t: G.time + i });
    }
  }

  function drawPlayer() {
    const p = G.player;
    const x = PLAYER_X, y = p.y;
    const blink = p.invuln > 0 && Math.floor(G.time * 20) % 2 === 0;
    if (G.state === 'lost' && Math.floor(G.time * 10) % 2 === 0) return;
    if (blink) return;

    // cordas e plataforma (elevador)
    ctx.strokeStyle = '#c9a66b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 22, y + 34); ctx.lineTo(x, 48);
    ctx.moveTo(x + 22, y + 34); ctx.lineTo(x, 48);
    ctx.stroke();
    ctx.fillStyle = '#9b6a3c';
    ctx.fillRect(x - 28, y + 32, 56, 9);
    ctx.fillStyle = '#6e4724';
    ctx.fillRect(x - 28, y + 38, 56, 3);

    // pernas
    ctx.fillStyle = '#3b3b58';
    ctx.fillRect(x - 9, y + 10, 7, 22);
    ctx.fillRect(x + 2, y + 10, 7, 22);
    ctx.fillStyle = '#5a3a1e';
    ctx.fillRect(x - 11, y + 28, 10, 5);
    ctx.fillRect(x + 1, y + 28, 11, 5);

    // aljava nas costas
    ctx.fillStyle = '#8a4b2a';
    ctx.save();
    ctx.translate(x - 12, y - 6);
    ctx.rotate(-0.35);
    ctx.fillRect(-5, -16, 10, 26);
    ctx.fillStyle = '#e8e2d0';
    const shown = Math.min(4, G.arrows);
    for (let i = 0; i < shown; i++) ctx.fillRect(-4 + i * 2.5, -22, 2, 7);
    ctx.restore();

    // corpo (túnica laranja com cinto)
    ctx.fillStyle = '#e07b2c';
    ctx.beginPath();
    ctx.moveTo(x - 11, y - 14); ctx.lineTo(x + 11, y - 14); ctx.lineTo(x + 13, y + 12); ctx.lineTo(x - 13, y + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5a3a1e';
    ctx.fillRect(x - 13, y + 1, 26, 4);
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(x - 2, y + 1, 4, 4);

    // cabeça
    ctx.fillStyle = '#f2c79a';
    circle(x + 1, y - 23, 9);
    ctx.fillStyle = '#222';
    ctx.fillRect(x + 5, y - 25, 2, 3);
    // cabelo e faixa
    ctx.fillStyle = '#4a2c17';
    ctx.beginPath();
    ctx.arc(x, y - 26, 9.5, Math.PI * 0.95, Math.PI * 1.95);
    ctx.fill();
    ctx.fillStyle = '#2a9d8f';
    ctx.fillRect(x - 9, y - 30, 19, 4);
    // pontas da faixa ao vento
    const wave = Math.sin(G.time * 10) * 3;
    ctx.beginPath();
    ctx.moveTo(x - 9, y - 30);
    ctx.lineTo(x - 22, y - 32 + wave);
    ctx.lineTo(x - 20, y - 26 + wave);
    ctx.lineTo(x - 9, y - 26);
    ctx.fill();

    // arco
    const bx = x + 20;
    const pull = p.drawing ? p.charge * 20 : 0;
    const sx = bx - 4 - pull, sy = y - 2;
    ctx.strokeStyle = '#7b4a1e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(bx - 4, y - 32);
    ctx.quadraticCurveTo(bx + 18, y - 2, bx - 4, y + 28);
    ctx.stroke();
    ctx.strokeStyle = '#eee';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bx - 4, y - 32); ctx.lineTo(sx, sy); ctx.lineTo(bx - 4, y + 28);
    ctx.stroke();

    // braços
    ctx.strokeStyle = '#f2c79a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + 4, y - 9); ctx.lineTo(bx + 4, y - 3);
    ctx.moveTo(x + 2, y - 7); ctx.lineTo(sx, sy);
    ctx.stroke();

    // flecha encaixada
    if (G.arrows > 0 && p.cooldown < 0.12 && G.state !== 'menu') {
      drawArrowShape(sx + ARROW_LEN, sy, 0, 1);
    }

    // barra de força
    if (p.drawing) {
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(x - 24, y - 50, 48, 6);
      ctx.fillStyle = p.charge >= 1 ? '#ff4d4d' : '#ffd23f';
      ctx.fillRect(x - 24, y - 50, 48 * p.charge, 6);
    }
  }

  function drawArrow(a, alpha) {
    const ang = a.state === 'fly' || a.state === 'fall' ? Math.atan2(a.vy, a.vx) : a.ang ?? (a.ang = Math.atan2(a.vy, a.vx));
    if (a.state === 'fly') a.ang = ang;
    drawArrowShape(a.x, a.y, ang, alpha);
  }

  function drawArrowShape(x, y, ang, alpha) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.strokeStyle = '#8b5a2b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-ARROW_LEN, 0);
    ctx.lineTo(-6, 0);
    ctx.stroke();
    ctx.fillStyle = '#c0c6cc';
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(-8, -4); ctx.lineTo(-8, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e94f37';
    ctx.beginPath();
    ctx.moveTo(-ARROW_LEN + 8, 0); ctx.lineTo(-ARROW_LEN - 1, -5); ctx.lineTo(-ARROW_LEN + 2, 0); ctx.lineTo(-ARROW_LEN - 1, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const DRAW = {
    balloon(e) {
      const col = e.kind === 'gold' ? '#ffcf33' : e.kind === 'black' ? '#2b2b33' : '#e8333a';
      const hi = e.kind === 'gold' ? '#fff3b0' : e.kind === 'black' ? '#6a6a7a' : '#ff9a9e';
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(e.x, e.y + e.r + 4);
      ctx.quadraticCurveTo(e.x + Math.sin(e.t * 3) * 8, e.y + e.r + 20, e.x, e.y + e.r + 36);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(e.x, e.y, e.r * 0.85, e.r, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(e.x - 4, e.y + e.r + 5); ctx.lineTo(e.x + 4, e.y + e.r + 5); ctx.lineTo(e.x, e.y + e.r - 2);
      ctx.fill();
      ctx.fillStyle = hi;
      ctx.beginPath();
      ctx.ellipse(e.x - e.r * 0.3, e.y - e.r * 0.4, e.r * 0.18, e.r * 0.3, -0.5, 0, Math.PI * 2);
      ctx.fill();
      if (e.kind === 'black') {
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath();
        ctx.moveTo(e.x + 3, e.y - 11); ctx.lineTo(e.x - 6, e.y + 2); ctx.lineTo(e.x, e.y + 2);
        ctx.lineTo(e.x - 3, e.y + 12); ctx.lineTo(e.x + 6, e.y - 2); ctx.lineTo(e.x, e.y - 2);
        ctx.closePath();
        ctx.fill();
      }
    },
    slime(e) {
      const sq = e.squash;
      const rx = e.r * (1 + sq * 0.3), ry = e.r * (1 - sq * 0.25);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.ellipse(e.x, GROUND + 4, e.r * (0.6 + 0.4 * (e.y / GROUND)), 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `hsl(${e.hue},65%,50%)`;
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + e.r - ry, rx, ry, 0, Math.PI, 0);
      ctx.lineTo(e.x + rx, e.y + e.r);
      ctx.lineTo(e.x - rx, e.y + e.r);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(e.x - rx * 0.4, e.y + e.r - ry * 1.5, rx * 0.2, ry * 0.25, -0.4, 0, Math.PI * 2);
      ctx.fill();
      const ey = e.y + e.r - ry * 1.1;
      ctx.fillStyle = '#fff';
      circle(e.x - rx * 0.35, ey, e.r * 0.2);
      circle(e.x + rx * 0.1, ey, e.r * 0.2);
      ctx.fillStyle = '#111';
      circle(e.x - rx * 0.4, ey + 1, e.r * 0.1);
      circle(e.x + rx * 0.05, ey + 1, e.r * 0.1);
    },
    bat(e) {
      const flap = Math.sin(e.t * 18);
      ctx.fillStyle = '#3d2b56';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.quadraticCurveTo(e.x + s * 14, e.y - 16 * flap - 4, e.x + s * 28, e.y - 10 * flap);
        ctx.quadraticCurveTo(e.x + s * 18, e.y + 4, e.x + s * 6, e.y + 6);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#5a3f7d';
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + 2, 9, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(e.x - 7, e.y - 6); ctx.lineTo(e.x - 5, e.y - 15); ctx.lineTo(e.x - 1, e.y - 7);
      ctx.moveTo(e.x + 7, e.y - 6); ctx.lineTo(e.x + 5, e.y - 15); ctx.lineTo(e.x + 1, e.y - 7);
      ctx.fill();
      ctx.fillStyle = '#ffdd33';
      circle(e.x - 4, e.y, 2.2);
      circle(e.x + 4, e.y, 2.2);
    },
    target(e) {
      ctx.fillStyle = '#6e4724';
      ctx.fillRect(e.x + 2, e.y + 30, 6, GROUND - e.y - 30);
      ctx.strokeStyle = '#555';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(e.x + 5, 0); ctx.lineTo(e.x + 5, e.y - e.r);
      ctx.stroke();
      const rings = ['#ffffff', '#222222', '#2f80ed', '#e8333a', '#ffd23f'];
      const radii = [44, 36, 26, 17, 9];
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.scale(e.rx / e.ry, 1);
      for (let i = 0; i < 5; i++) { ctx.fillStyle = rings[i]; circle(0, 0, radii[i]); }
      ctx.restore();
    },
    ghost(e) {
      ctx.save();
      ctx.globalAlpha = 0.15 + e.alpha * 0.85;
      ctx.fillStyle = '#e9f6ff';
      ctx.beginPath();
      ctx.arc(e.x, e.y - 4, e.r, Math.PI, 0);
      const bottom = e.y + e.r;
      ctx.lineTo(e.x + e.r, bottom);
      for (let i = 0; i <= 4; i++) {
        const px = e.x + e.r - (i * e.r * 2) / 4;
        ctx.lineTo(px, bottom + (i % 2 ? 0 : 6) + Math.sin(e.t * 6 + i) * 2);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#26324a';
      ctx.beginPath();
      ctx.ellipse(e.x - 9, e.y - 6, 4, 6, 0, 0, Math.PI * 2);
      ctx.ellipse(e.x + 5, e.y - 6, 4, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(e.x - 2, e.y + 8, 5, 4 + Math.sin(e.t * 4) * 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },
    boss(e) {
      const hurt = e.hurtT > 0;
      ctx.fillStyle = hurt ? '#ffffff' : '#7f8a9e';
      const x = e.x, y = e.y;
      ctx.beginPath();
      ctx.arc(x - 50, y + 10, 38, 0, Math.PI * 2);
      ctx.arc(x - 10, y - 25, 48, 0, Math.PI * 2);
      ctx.arc(x + 40, y - 5, 44, 0, Math.PI * 2);
      ctx.arc(x + 5, y + 25, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = hurt ? '#ffe' : '#9aa6b8';
      ctx.beginPath();
      ctx.arc(x - 18, y - 38, 26, 0, Math.PI * 2);
      ctx.fill();
      // rosto zangado
      ctx.fillStyle = '#1f2433';
      ctx.beginPath();
      ctx.moveTo(x - 50, y - 18); ctx.lineTo(x - 22, y - 10); ctx.lineTo(x - 50, y - 6); ctx.closePath();
      ctx.moveTo(x + 6, y - 10); ctx.lineTo(x + 32, y - 18); ctx.lineTo(x + 32, y - 6); ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffdd33';
      circle(x - 40, y - 10, 3);
      circle(x + 22, y - 10, 3);
      ctx.fillStyle = '#1f2433';
      ctx.beginPath();
      ctx.ellipse(x - 10, y + 22, 22, 8 + Math.sin(e.t * 5) * 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 4; i++) ctx.fillRect(x - 26 + i * 10, y + 15, 6, 5);
      // barra de vida
      const bw = 160;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(x - bw / 2, y - 100, bw, 10);
      ctx.fillStyle = '#e74c3c';
      ctx.fillRect(x - bw / 2 + 2, y - 98, (bw - 4) * (e.hp / e.maxHp), 6);
    },
    bolt(e) {
      ctx.strokeStyle = '#fff36b';
      ctx.lineWidth = 3;
      ctx.shadowColor = '#fff36b';
      ctx.shadowBlur = 12;
      const ang = Math.atan2(e.vy, e.vx);
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(10, 0);
      for (let i = 1; i <= 5; i++) ctx.lineTo(10 - i * 7, (i % 2 ? -6 : 6) * (0.7 + 0.3 * Math.sin(e.t * 40 + i)));
      ctx.stroke();
      ctx.restore();
      ctx.shadowBlur = 0;
    },
  };

  function drawParticles() {
    for (const p of G.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.font = 'bold 18px "Trebuchet MS", Verdana, sans-serif';
    for (const t of G.texts) {
      ctx.globalAlpha = Math.min(1, t.life * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillText(t.text, t.x + 2, t.y + 2);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  function text(str, x, y, size, color, align) {
    ctx.font = `bold ${size}px "Trebuchet MS", Verdana, sans-serif`;
    ctx.textAlign = align || 'left';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillText(str, x + 2, y + 2);
    ctx.fillStyle = color || '#fff';
    ctx.fillText(str, x, y);
  }

  function drawHud() {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, 0, W, 34);
    ctx.textBaseline = 'middle';
    text('PONTOS ' + pad(G.score, 7), 12, 18, 18, '#ffe14d');
    text('FASE ' + levelNumber(), 230, 18, 18, '#fff');
    // vidas
    for (let i = 0; i < G.lives; i++) drawHeart(330 + i * 24, 18);
    // flechas
    drawArrowShape(470, 18, 0, 1);
    text('× ' + G.arrows, 478, 18, 18, G.arrows <= 3 ? '#ff6b6b' : '#fff');
    // objetivo
    if (G.L) {
      const L = G.L;
      const label = L.boss ? L.def.label : `${L.def.label}: ${Math.min(L.count, L.goal)}/${L.goal}`;
      if (L.boss) {
        text(label, W - 260, 18, 16, '#fff', 'right');
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(W - 250, 10, 170, 16);
        ctx.fillStyle = '#e74c3c';
        ctx.fillRect(W - 248, 12, 166 * (1 - L.count / L.goal), 12);
      } else {
        text(label, W - 80, 18, 18, '#fff', 'right');
      }
    }
    ctx.textBaseline = 'alphabetic';
  }

  function drawHeart(x, y) {
    ctx.fillStyle = '#ff4d6d';
    ctx.beginPath();
    ctx.moveTo(x, y + 7);
    ctx.bezierCurveTo(x - 12, y - 2, x - 6, y - 11, x, y - 4);
    ctx.bezierCurveTo(x + 6, y - 11, x + 12, y - 2, x, y + 7);
    ctx.fill();
  }

  function drawTouchHints() {
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#fff';
    // zona de movimento
    ctx.beginPath();
    ctx.moveTo(190, 200); ctx.lineTo(210, 170); ctx.lineTo(230, 200);
    ctx.moveTo(190, 340); ctx.lineTo(210, 370); ctx.lineTo(230, 340);
    ctx.fill();
    ctx.fillRect(207, 205, 6, 130);
    // botão de tiro
    ctx.globalAlpha = 0.22;
    circle(W - 90, H - 120, 56);
    ctx.globalAlpha = 0.6;
    if (G.player.drawing) {
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(W - 90, H - 120, 56, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * G.player.charge);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.7;
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText('SEGURE E', W - 90, H - 124);
    ctx.fillText('SOLTE', W - 90, H - 106);
    ctx.restore();
  }

  function drawStateBanner() {
    const L = G.L;
    if (G.state === 'intro') {
      banner(`FASE ${levelNumber()}`, L.def.name, L.def.desc + (G.loop > 0 ? `  (Volta ${G.loop + 1})` : ''));
    } else if (G.state === 'clear') {
      banner('FASE CONCLUÍDA!', `Bônus de flechas: +${L.bonus}`, G.levelIndex === LEVELS.length - 1 ? 'Nova volta, mais difícil! +1 vida' : 'Prepare-se para a próxima...');
    } else if (G.state === 'lost') {
      banner(G.message, G.lives > 0 ? `Vidas restantes: ${G.lives}` : 'Sem vidas...', G.lives > 0 ? 'Tentando a fase de novo...' : '');
    } else if (G.state === 'gameover') {
      banner('FIM DE JOGO', `Pontuação: ${G.score}`, '');
    }
  }

  function banner(title, sub, small) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, H / 2 - 80, W, 150);
    ctx.textBaseline = 'middle';
    text(title, W / 2, H / 2 - 40, 40, '#ffe14d', 'center');
    text(sub, W / 2, H / 2 + 8, 24, '#fff', 'center');
    if (small) text(small, W / 2, H / 2 + 44, 17, '#cfe8ff', 'center');
    ctx.textBaseline = 'alphabetic';
  }

  // ---------------------------------------------------------------- entrada
  const keys = { up: false, down: false };
  const pointers = new Map();

  function toGame(e) {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  }
  const canControl = () => G.state === 'playing' || G.state === 'intro';

  stage.addEventListener('pointerdown', (e) => {
    Sfx.unlock();
    if (!canControl()) return;
    e.preventDefault();
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* */ }
    const p = toGame(e);
    if (e.pointerType === 'mouse') {
      if (e.button !== 0) return;
      pointers.set(e.pointerId, { role: 'aim' });
      G.player.targetY = p.y;
      startDraw();
    } else {
      G.isTouch = true;
      if (e.clientX < window.innerWidth * 0.45) {
        pointers.set(e.pointerId, { role: 'move', startY: p.y, startPlayerY: G.player.targetY });
      } else {
        pointers.set(e.pointerId, { role: 'aim' });
        startDraw();
      }
    }
  });
  stage.addEventListener('pointermove', (e) => {
    if (!canControl()) return;
    const p = toGame(e);
    if (e.pointerType === 'mouse') { G.player.targetY = p.y; return; }
    const info = pointers.get(e.pointerId);
    if (info && info.role === 'move') {
      G.player.targetY = clamp(info.startPlayerY + (p.y - info.startY) * 1.5, MIN_Y, MAX_Y);
    }
  });
  const endPointer = (e) => {
    const info = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (info && info.role === 'aim') release();
  };
  stage.addEventListener('pointerup', endPointer);
  stage.addEventListener('pointercancel', endPointer);
  stage.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('keydown', (e) => {
    if (e.target && e.target.tagName === 'INPUT') return;
    const k = e.key;
    if (k === 'ArrowUp' || k === 'w' || k === 'W') { keys.up = true; e.preventDefault(); }
    else if (k === 'ArrowDown' || k === 's' || k === 'S') { keys.down = true; e.preventDefault(); }
    else if (k === ' ' || k === 'Spacebar') {
      e.preventDefault();
      Sfx.unlock();
      if (!e.repeat) startDraw();
    } else if (k === 'p' || k === 'P' || k === 'Escape') {
      if (G.state === 'paused') resume(); else pause();
    } else if (k === 'Enter' && G.state === 'menu') {
      $('btn-play').click();
    }
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key;
    if (k === 'ArrowUp' || k === 'w' || k === 'W') keys.up = false;
    else if (k === 'ArrowDown' || k === 's' || k === 'S') keys.down = false;
    else if (k === ' ' || k === 'Spacebar') release();
  });

  window.addEventListener('blur', () => { keys.up = keys.down = false; pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  // ---------------------------------------------------------------- interface (DOM)
  const overlays = ['menu', 'help', 'ranking', 'pause', 'gameover'];
  function show(id) {
    for (const o of overlays) $(o).classList.toggle('hidden', o !== id);
  }
  function hideAll() { show(null); }

  function syncHudButtons() {
    const inGame = !['menu', 'gameover'].includes(G.state);
    $('btn-pause').classList.toggle('hidden', !inGame);
  }
  function syncSound() { $('btn-sound').textContent = Sfx.muted ? '🔇' : '🔊'; }

  function pause() {
    if (['menu', 'gameover', 'paused'].includes(G.state)) return;
    G.prevState = G.state;
    G.player.drawing = false;
    pointers.clear();
    setState('paused');
    show('pause');
  }
  function resume() {
    if (G.state !== 'paused') return;
    hideAll();
    G.state = G.prevState || 'playing';
    syncHudButtons();
  }
  function toMenu() {
    setState('menu');
    G.entities = []; G.shots = []; G.particles = []; G.texts = []; G.L = null;
    show('menu');
  }

  $('btn-play').addEventListener('click', () => { Sfx.unlock(); hideAll(); newGame(); });
  $('btn-help').addEventListener('click', () => show('help'));
  $('btn-ranking').addEventListener('click', () => { show('ranking'); loadRanking($('ranking-list'), $('ranking-source')); });
  document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => show('menu')));
  $('btn-resume').addEventListener('click', resume);
  $('btn-quit').addEventListener('click', toMenu);
  $('btn-pause').addEventListener('click', () => (G.state === 'paused' ? resume() : pause()));
  $('btn-sound').addEventListener('click', () => { Sfx.toggle(); syncSound(); });
  $('btn-full').addEventListener('click', toggleFullscreen);
  $('btn-again').addEventListener('click', () => { hideAll(); newGame(); });
  $('btn-menu').addEventListener('click', toMenu);
  $('score-form').addEventListener('submit', submitScore);

  function toggleFullscreen() {
    const el = document.documentElement;
    const fs = document.fullscreenElement || document.webkitFullscreenElement;
    if (fs) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else if (el.requestFullscreen) {
      el.requestFullscreen().then(() => {
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
      }).catch(() => {});
    } else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
  }

  function showGameOver() {
    show('gameover');
    $('final-score').textContent = G.score.toLocaleString('pt-BR');
    $('final-level').textContent = levelNumber();
    const acc = G.stats.shots ? Math.round((Math.min(G.stats.hits, G.stats.shots) / G.stats.shots) * 100) : 0;
    $('final-acc').textContent = acc + '%';
    const input = $('player-name');
    try { input.value = localStorage.getItem('flechaLigeira.name') || ''; } catch (e) { /* */ }
    $('score-form').classList.remove('hidden');
    $('btn-submit').disabled = false;
    $('submit-status').textContent = '';
    loadRanking($('gameover-list'), $('gameover-source'));
    if (!G.isTouch) setTimeout(() => input.focus(), 50);
  }

  async function submitScore(ev) {
    ev.preventDefault();
    if (G.submitted) return;
    const name = Leaderboard.sanitizeName($('player-name').value);
    if (!name) { $('submit-status').textContent = 'Digite seu nome.'; return; }
    G.submitted = true;
    $('btn-submit').disabled = true;
    $('submit-status').textContent = 'Enviando...';
    try { localStorage.setItem('flechaLigeira.name', name); } catch (e) { /* */ }
    const res = await Leaderboard.submit({ name, score: G.score, level: levelNumber() });
    $('submit-status').textContent = res.source === 'global'
      ? 'Pontuação registrada no ranking global!'
      : Leaderboard.remote ? `Falha no ranking global (${res.error || 'erro'}): salvo só neste aparelho.` : 'Pontuação salva no ranking deste aparelho.';
    $('score-form').classList.add('hidden');
    loadRanking($('gameover-list'), $('gameover-source'), res.entry);
  }

  async function loadRanking(listEl, sourceEl, highlight) {
    listEl.innerHTML = '';
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'Carregando...';
    listEl.appendChild(li);
    const res = await Leaderboard.top();
    sourceEl.textContent = res.source === 'global' ? '🌎 Ranking global' : res.error ? `📱 Ranking local (global indisponível: ${res.error})` : '📱 Ranking deste aparelho';
    listEl.innerHTML = '';
    if (!res.entries.length) {
      const e = document.createElement('li');
      e.className = 'empty';
      e.textContent = 'Ninguém pontuou ainda. Seja o primeiro!';
      listEl.appendChild(e);
      return;
    }
    let marked = false;
    res.entries.forEach((r, i) => {
      const row = document.createElement('li');
      const pos = document.createElement('span'); pos.className = 'pos'; pos.textContent = (i + 1) + 'º';
      const nm = document.createElement('span'); nm.className = 'name'; nm.textContent = r.name;
      const lv = document.createElement('span'); lv.className = 'lvl'; lv.textContent = 'F' + r.level;
      const sc = document.createElement('span'); sc.className = 'score'; sc.textContent = Number(r.score).toLocaleString('pt-BR');
      row.append(pos, nm, lv, sc);
      if (i < 3) row.classList.add('top' + (i + 1));
      if (!marked && highlight && r.name === highlight.name && Number(r.score) === highlight.score) { row.classList.add('me'); marked = true; }
      listEl.appendChild(row);
    });
  }

  // ---------------------------------------------------------------- redimensionamento
  function resize() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const s = Math.min(vw / W, vh / H);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = Math.floor(W * s) + 'px';
    canvas.style.height = Math.floor(H * s) + 'px';
    canvas.width = Math.floor(W * s * dpr);
    canvas.height = Math.floor(H * s * dpr);
    scale = canvas.width / W;
    const portrait = vh > vw && G.isTouch;
    $('rotate').classList.toggle('hidden', !portrait);
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));

  // ---------------------------------------------------------------- laço principal
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  G.isTouch = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
  document.body.classList.toggle('touch', G.isTouch);
  resize();
  syncSound();
  syncHudButtons();
  show('menu');
  requestAnimationFrame(frame);

  // exposto para depuração/testes
  window.__game = { G, LEVELS, startLevel, newGame };
})();
