(() => {
  'use strict';

  const COLORS = {
    U: '#b99ae9', D: '#a9dec7', F: '#f5a991',
    B: '#a7c8ee', R: '#ef9fba', L: '#f3d477',
  };
  const FACE_NAMES = { U: '上面', D: '下面', F: '前面', B: '后面', R: '右面', L: '左面' };
  const AXES = { U: [0, 1, 0], D: [0, -1, 0], F: [0, 0, 1], B: [0, 0, -1], R: [1, 0, 0], L: [-1, 0, 0] };
  const NORMAL_FACE = { '0,1,0': 'U', '0,-1,0': 'D', '0,0,1': 'F', '0,0,-1': 'B', '1,0,0': 'R', '-1,0,0': 'L' };
  const LEVELS = [
    { id: 1, size: 2, name: '棉花糖起步', detail: '2 阶 · 轻轻转几下', art: '☁', scramble: [['R', 1, true], ['U', 1, false], ['F', 1, true], ['R', 1, false]] },
    { id: 2, size: 3, name: '彩虹小旅行', detail: '3 阶 · 来点小挑战', art: '🌈', scramble: [['R', 1, true], ['U', 1, true], ['F', 1, false], ['L', 1, true], ['D', 1, false], ['R', 1, false]] },
    { id: 3, size: 4, name: '星星拼拼乐', detail: '4 阶 · 双层也试试', art: '✧', scramble: [['R', 1, true], ['U', 1, false], ['F', 2, true], ['L', 1, false], ['D', 1, true], ['B', 2, false], ['R', 1, false]] },
    { id: 4, size: 5, name: '银河大冒险', detail: '5 阶 · 大魔方出发', art: '🚀', scramble: [['R', 2, true], ['U', 1, true], ['F', 1, false], ['L', 2, true], ['D', 1, false], ['B', 2, true], ['R', 1, false], ['U', 2, false]] },
    { id: 5, size: 3, name: '给星星涂颜色', detail: '3 阶 · 照图拼出正面', art: '⭐', goalFace: 'F', targetMoves: [['R', 1, true], ['U', 1, false], ['F', 1, true]], scramble: [['L', 1, true], ['D', 1, false], ['B', 1, true], ['R', 1, false]] },
  ];
  const $ = (selector) => document.querySelector(selector);
  const cube = $('#cube');
  const stage = $('#cube-stage');
  const sizeSelect = $('#size-select');
  let size = Number(sizeSelect.value);
  let pieces = [];
  let selectedFace = 'F';
  let selectedLayer = 1;
  let yaw = -34;
  let pitch = -24;
  let zoom = .85;
  let history = [];
  let redoStack = [];
  let mode = 'free';
  let activeLevel = null;
  let targetPattern = null;
  let timerStarted = Date.now();
  let timerInterval;
  let toastTimeout;
  let audioEnabled = true;
  let audioContext;
  let installPrompt;

  function createPieces() {
    const mid = (size - 1) / 2;
    const result = [];
    for (let x = -mid; x <= mid; x += 1) {
      for (let y = -mid; y <= mid; y += 1) {
        for (let z = -mid; z <= mid; z += 1) {
          const stickers = {};
          if (x === mid) stickers.R = COLORS.R;
          if (x === -mid) stickers.L = COLORS.L;
          if (y === mid) stickers.U = COLORS.U;
          if (y === -mid) stickers.D = COLORS.D;
          if (z === mid) stickers.F = COLORS.F;
          if (z === -mid) stickers.B = COLORS.B;
          result.push({ id: `${x},${y},${z}`, x, y, z, stickers });
        }
      }
    }
    return result;
  }

  function renderCube() {
    updateCubeSizing();
    cube.style.transform = `rotateX(${pitch}deg) rotateY(${yaw}deg)`;
    cube.setAttribute('aria-label', `${size} 阶魔方`);
    const fragment = document.createDocumentFragment();
    const width = Number.parseFloat(cube.style.getPropertyValue('--unit'));
    for (const piece of pieces) {
      const cubie = document.createElement('div');
      cubie.className = 'cubie';
      cubie.dataset.piece = piece.id;
      cubie.style.setProperty('--px', `${piece.x * width}px`);
      cubie.style.setProperty('--py', `${-piece.y * width}px`);
      cubie.style.setProperty('--pz', `${piece.z * width}px`);
      cubie.style.transform = 'translate(-50%, -50%) translate3d(var(--px), var(--py), var(--pz))';
      for (const [face, color] of Object.entries(piece.stickers)) {
        const sticker = document.createElement('span');
        sticker.className = `sticker face-${face}`;
        sticker.style.backgroundColor = color;
        sticker.setAttribute('aria-hidden', 'true');
        cubie.append(sticker);
      }
      fragment.append(cubie);
    }
    cube.replaceChildren(fragment);
    updateControls();
  }

  function fittedCubeSide() {
    const stageWidth = stage.clientWidth || 270;
    const stageHeight = stage.clientHeight || 316;
    const yawRadians = yaw * Math.PI / 180;
    const pitchRadians = pitch * Math.PI / 180;
    const horizontalProjection = Math.abs(Math.cos(yawRadians)) + Math.abs(Math.sin(yawRadians));
    const verticalProjection = Math.abs(Math.sin(pitchRadians) * Math.sin(yawRadians))
      + Math.abs(Math.cos(pitchRadians))
      + Math.abs(Math.sin(pitchRadians) * Math.cos(yawRadians));
    const perspectiveMargin = 1.08;
    return Math.max(48, Math.min(
      270,
      (stageWidth - 28) / (horizontalProjection * perspectiveMargin),
      (stageHeight - 68) / (verticalProjection * perspectiveMargin),
    ));
  }

  function updateCubeSizing(shrinkOnly = false, immediate = false) {
    const fittedUnit = fittedCubeSide() / size;
    const baseUnit = Math.min(56, 270 / size, fittedUnit);
    const unit = Math.max(12, Math.min(fittedUnit, baseUnit * zoom));
    const currentUnit = Number.parseFloat(cube.style.getPropertyValue('--unit'));
    const nextUnit = shrinkOnly && Number.isFinite(currentUnit) ? Math.min(currentUnit, unit) : unit;
    cube.style.setProperty('--unit', `${nextUnit}px`);
    cube.style.setProperty('--cube-size', String(size));
    for (const element of cube.querySelectorAll('.cubie')) {
      const piece = pieces.find((candidate) => candidate.id === element.dataset.piece);
      if (!piece) continue;
      if (immediate) element.style.transition = 'none';
      element.style.setProperty('--px', `${piece.x * nextUnit}px`);
      element.style.setProperty('--py', `${-piece.y * nextUnit}px`);
      element.style.setProperty('--pz', `${piece.z * nextUnit}px`);
    }
  }

  function rotateVector(vector, axis, direction) {
    const cross = [
      axis[1] * vector[2] - axis[2] * vector[1],
      axis[2] * vector[0] - axis[0] * vector[2],
      axis[0] * vector[1] - axis[1] * vector[0],
    ];
    const dot = axis[0] * vector[0] + axis[1] * vector[1] + axis[2] * vector[2];
    return cross.map((value, index) => direction * value + axis[index] * dot);
  }

  function cross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
  }

  function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }

  function rotateX(vector, degrees) {
    const angle = degrees * Math.PI / 180;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    return [vector[0], vector[1] * cosine - vector[2] * sine, vector[1] * sine + vector[2] * cosine];
  }

  function rotateY(vector, degrees) {
    const angle = degrees * Math.PI / 180;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    return [vector[0] * cosine + vector[2] * sine, vector[1], -vector[0] * sine + vector[2] * cosine];
  }

  function screenDeltaToLocal(dx, dy) {
    return rotateX(rotateY([dx, -dy, 0], -yaw), -pitch);
  }

  function isInMoveLayer(piece, face, layer) {
    const axis = AXES[face];
    const coordinate = axis[0] ? piece.x : axis[1] ? piece.y : piece.z;
    const layerCoordinate = (size - 1) / 2 - (layer - 1);
    return Math.round(coordinate * Math.sign(axis.find((value) => value !== 0)) * 2) / 2
      === Math.round(layerCoordinate * 2) / 2;
  }

  function applyMove(move, render = true) {
    const [face, layer, clockwise] = move;
    const axis = AXES[face];
    const direction = clockwise ? -1 : 1;
    for (const piece of pieces) {
      if (!isInMoveLayer(piece, face, layer)) continue;
      let position = [piece.x, piece.y, piece.z];
      let stickers = piece.stickers;
      position = rotateVector(position, axis, direction);
      const rotated = {};
      for (const [stickerFace, color] of Object.entries(stickers)) {
        const normal = AXES[stickerFace];
        const newNormal = rotateVector(normal, axis, direction);
        rotated[NORMAL_FACE[newNormal.join(',')]] = color;
      }
      [piece.x, piece.y, piece.z] = position;
      piece.stickers = rotated;
    }
    if (render) renderCube();
  }

  function turn(face, layer, clockwise, record = true) {
    const move = [face, layer, clockwise];
    applyMove(move);
    if (record) {
      history.push(move);
      redoStack = [];
      startTimer();
      checkLevel();
    }
    updateControls();
    playSound(clockwise ? 520 : 430);
  }

  function inverse(move) { return [move[0], move[1], !move[2]]; }

  function updateControls() {
    $('#undo-button').disabled = history.length === 0;
    $('#redo-button').disabled = redoStack.length === 0;
    const moveCount = history.length;
    $('#move-count').textContent = moveCount ? `已转动 ${moveCount} 步` : '还没有转动哦';
    document.querySelectorAll('.face-button').forEach((button) => button.classList.toggle('selected', button.dataset.face === selectedFace));
    document.querySelectorAll('.layer-button').forEach((button) => button.classList.toggle('selected', Number(button.dataset.layer) === selectedLayer));
  }

  function buildControls() {
    const faceRow = $('#face-row');
    faceRow.replaceChildren();
    for (const face of ['U', 'D', 'F', 'B', 'R', 'L']) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'face-button';
      button.dataset.face = face;
      button.innerHTML = `<i style="background:${COLORS[face]}"></i>${FACE_NAMES[face]}`;
      button.addEventListener('click', () => { selectedFace = face; updateControls(); playSound(360); });
      faceRow.append(button);
    }
    buildLayerControls();
  }

  function buildLayerControls() {
    const container = $('#layer-options');
    container.replaceChildren();
    for (let layer = 1; layer <= size; layer += 1) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'layer-button';
      button.dataset.layer = String(layer);
      button.textContent = String(layer);
      button.setAttribute('aria-label', `${layer} 层`);
      button.addEventListener('click', () => { selectedLayer = layer; updateControls(); });
      container.append(button);
    }
    selectedLayer = Math.min(selectedLayer, size);
    updateControls();
  }

  function randomScramble(count = size * 3 + 4) {
    const faces = ['U', 'D', 'F', 'B', 'R', 'L'];
    const moves = [];
    let lastFace = '';
    for (let i = 0; i < count; i += 1) {
      const choices = faces.filter((face) => face !== lastFace);
      const face = choices[Math.floor(Math.random() * choices.length)];
      const layer = 1 + Math.floor(Math.random() * Math.min(size, 2));
      moves.push([face, layer, Math.random() > .5]);
      lastFace = face;
    }
    return moves;
  }

  function scramble(moves = randomScramble()) {
    history = [];
    redoStack = [];
    clearTimer();
    for (const move of moves) {
      applyMove(move, false);
      history.push(move);
    }
    renderCube();
    updateControls();
    toast('魔方打乱啦，来试试吧！');
  }

  function resetCube() {
    clearTimer();
    pieces = createPieces();
    history = [];
    redoStack = [];
    if (mode === 'levels' && activeLevel) {
      for (const move of activeLevel.scramble) {
        applyMove(move, false);
        history.push(move);
      }
    }
    timerStarted = Date.now();
    $('#timer').textContent = '00:00';
    renderCube();
    updateControls();
    toast(mode === 'levels' && activeLevel ? '关卡已重新开始，加油！' : '已经回到彩色起点啦！');
  }

  function isSolved() {
    return pieces.every((piece) => Object.entries(piece.stickers).every(([face, color]) => color === COLORS[face]));
  }

  function frontFacePattern() {
    const mid = (size - 1) / 2;
    return pieces
      .filter((piece) => piece.z === mid && piece.stickers.F)
      .sort((a, b) => b.y - a.y || a.x - b.x)
      .map((piece) => piece.stickers.F);
  }

  function isGoalReached() {
    if (activeLevel?.goalFace) {
      return frontFacePattern().every((color, index) => color === targetPattern[index]);
    }
    return isSolved();
  }

  function checkLevel() {
    if (mode === 'levels' && activeLevel && isGoalReached()) {
      clearInterval(timerInterval);
      timerInterval = null;
      toast(activeLevel.goalFace ? '图案拼好啦，太厉害啦！' : `太棒啦！「${activeLevel.name}」完成！`);
      $('#level-current').innerHTML = `<span class="current-icon">🏆</span><span><b>${activeLevel.goalFace ? '目标图案完成！' : '挑战完成，太厉害啦！'}</b><small>再选一关继续冒险吧</small></span>`;
      $('#target-card').hidden = true;
      playSound(720);
    }
  }

  function startTimer() {
    if (timerInterval) return;
    timerStarted = Date.now();
    timerInterval = setInterval(() => {
      const seconds = Math.floor((Date.now() - timerStarted) / 1000);
      $('#timer').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    }, 500);
  }

  function clearTimer() {
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = null;
    timerStarted = Date.now();
    $('#timer').textContent = '00:00';
  }

  function chooseLevel(level) {
    mode = 'levels';
    activeLevel = level;
    size = level.size;
    zoom = .85;
    sizeSelect.value = String(size);
    history = [];
    redoStack = [];
    pieces = createPieces();
    targetPattern = null;
    if (level.targetMoves) {
      for (const move of level.targetMoves) applyMove(move, false);
      targetPattern = frontFacePattern();
      pieces = createPieces();
    }
    for (const move of level.scramble) {
      applyMove(move, false);
      history.push(move);
    }
    clearTimer();
    buildLayerControls();
    renderCube();
    updateMode();
    document.querySelectorAll('.level-button').forEach((button) => button.classList.toggle('selected', Number(button.dataset.level) === level.id));
    $('#level-current').innerHTML = `<span class="current-icon">✦</span><span><b>${level.name}，出发！</b><small>${level.goalFace ? '按照右侧图案拼出正面' : '把魔方转回彩色起点吧'}</small></span>`;
    if (targetPattern) {
      $('#target-grid').replaceChildren(...targetPattern.map((color) => {
        const cell = document.createElement('i');
        cell.style.backgroundColor = color;
        return cell;
      }));
      $('#target-card').hidden = false;
    } else {
      $('#target-card').hidden = true;
    }
    toast(`「${level.name}」開始，加油！`);
  }

  function buildLevels() {
    const list = $('#level-list');
    for (const level of LEVELS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'level-button';
      button.dataset.level = String(level.id);
      button.innerHTML = `<span class="level-art">${level.art}</span><span class="level-copy"><b>${level.name}</b><small>${level.detail}</small></span><span class="level-play">›</span>`;
      button.addEventListener('click', () => chooseLevel(level));
      list.append(button);
    }
  }

  function updateMode() {
    document.querySelectorAll('.mode-button').forEach((button) => button.classList.toggle('active', button.dataset.mode === mode));
    $('#free-panel').hidden = mode !== 'free';
    $('#levels-panel').hidden = mode !== 'levels';
    $('#target-card').hidden = mode !== 'levels' || !targetPattern;
    $('#timer-label').textContent = mode === 'levels' ? '挑战时间' : '转转时间';
  }

  function getGestureSpec(sticker, cubieElement, dx, dy) {
    const face = [...sticker.classList].find((name) => name.startsWith('face-'))?.slice(5);
    if (!face || !AXES[face]) return null;
    const piece = pieces.find((candidate) => candidate.id === cubieElement.dataset.piece);
    if (!piece) return null;
    const normal = AXES[face];
    const swipe = screenDeltaToLocal(dx, dy);
    const tangent = swipe.map((value, index) => Math.abs(normal[index]) > 0 ? 0 : value);
    const tangentIndex = tangent.reduce((best, value, index) => Math.abs(value) > Math.abs(tangent[best]) ? index : best, 0);
    if (Math.abs(tangent[tangentIndex]) < 1e-6) return null;
    const swipeAxis = [0, 0, 0];
    swipeAxis[tangentIndex] = Math.sign(tangent[tangentIndex]);
    const rotationAxis = cross(normal, swipeAxis);
    const turnFace = NORMAL_FACE[rotationAxis.join(',')];
    if (!turnFace) return null;
    const layer = Math.round((size - 1) / 2 - dot([piece.x, piece.y, piece.z], rotationAxis)) + 1;
    const radius = [piece.x, piece.y, piece.z].map((value, index) => value - rotationAxis[index] * dot([piece.x, piece.y, piece.z], rotationAxis));
    const rotationSign = Math.sign(dot(cross(rotationAxis, radius), swipeAxis));
    if (!rotationSign) return null;
    return { face: turnFace, layer, axis: rotationAxis, tangent: swipeAxis, rotationSign };
  }

  function gestureProgress(spec, dx, dy) {
    return dot(screenDeltaToLocal(dx, dy), spec.tangent);
  }

  function transformForRotation(axis, degrees) {
    // The model uses positive Y upward, while CSS 3D coordinates use positive Y downward.
    const cssAxis = [-axis[0], axis[1], -axis[2]];
    return `translate(-50%, -50%) rotate3d(${cssAxis.join(',')}, ${degrees}deg) translate3d(var(--px), var(--py), var(--pz))`;
  }

  function previewGesture(spec, progress) {
    const width = Math.min(56, 270 / size);
    const angle = spec.rotationSign * progress / (width * .85) * 90;
    const axisFace = NORMAL_FACE[spec.axis.join(',')];
    for (const element of cube.querySelectorAll('.cubie')) {
      const piece = pieces.find((candidate) => candidate.id === element.dataset.piece);
      if (!piece || !isInMoveLayer(piece, axisFace, spec.layer)) continue;
      element.style.transition = 'none';
      element.style.transform = transformForRotation(spec.axis, angle);
    }
  }

  function finishGesture(spec, progress) {
    const clockwise = spec.rotationSign * progress < 0;
    const move = [spec.face, spec.layer, clockwise];
    const degrees = clockwise ? -90 : 90;
    const axisFace = NORMAL_FACE[spec.axis.join(',')];
    const movingElements = [];
    for (const element of cube.querySelectorAll('.cubie')) {
      const piece = pieces.find((candidate) => candidate.id === element.dataset.piece);
      if (piece && isInMoveLayer(piece, axisFace, spec.layer)) movingElements.push(element);
    }
    for (const element of movingElements) {
      element.style.transition = 'transform .14s cubic-bezier(.2,.75,.25,1)';
      element.style.transform = transformForRotation(spec.axis, degrees);
    }
    applyMove(move, false);
    history.push(move);
    redoStack = [];
    startTimer();
    updateControls();
    checkLevel();
    playSound(clockwise ? 520 : 430);
    window.setTimeout(renderCube, 160);
  }

  function setSize(nextSize) {
    size = nextSize;
    zoom = .85;
    activeLevel = null;
    targetPattern = null;
    pieces = createPieces();
    history = [];
    redoStack = [];
    buildLayerControls();
    renderCube();
    clearTimer();
    updateMode();
  }

  function playSound(frequency = 470) {
    if (!audioEnabled) return;
    try {
      audioContext ||= new window.AudioContext();
      if (audioContext.state === 'suspended') audioContext.resume();
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(frequency * .72, audioContext.currentTime + .075);
      gain.gain.setValueAtTime(.0001, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(.045, audioContext.currentTime + .01);
      gain.gain.exponentialRampToValueAtTime(.0001, audioContext.currentTime + .11);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start();
      oscillator.stop(audioContext.currentTime + .12);
    } catch (error) {
      console.warn('音效暂时无法播放。', error);
    }
  }

  function toast(message) {
    const element = $('#toast');
    element.textContent = message;
    element.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => element.classList.remove('show'), 2200);
  }

  $('#turn-cw').addEventListener('click', () => turn(selectedFace, selectedLayer, true));
  $('#turn-ccw').addEventListener('click', () => turn(selectedFace, selectedLayer, false));
  $('#scramble-button').addEventListener('click', () => {
    activeLevel = null;
    mode = 'free';
    updateMode();
    scramble();
  });
  $('#solve-button').addEventListener('click', () => { mode = 'free'; activeLevel = null; updateMode(); resetCube(); });
  $('#reset-button').addEventListener('click', resetCube);
  $('#undo-button').addEventListener('click', () => {
    const move = history.pop();
    if (move) { applyMove(inverse(move)); redoStack.push(move); startTimer(); updateControls(); checkLevel(); }
  });
  $('#redo-button').addEventListener('click', () => {
    const move = redoStack.pop();
    if (move) { applyMove(move); history.push(move); startTimer(); updateControls(); checkLevel(); }
  });
  $('#copy-button').addEventListener('click', async () => {
    const notation = history.map(([face, layer, clockwise]) => `${face}${layer > 1 ? layer : ''}${clockwise ? '' : "'"}`).join(' ') || '（空）';
    try {
      await navigator.clipboard.writeText(notation);
      toast(`转动记录已复制：${notation}`);
    } catch {
      toast(`转动记录：${notation}`);
    }
  });
  sizeSelect.addEventListener('change', () => setSize(Number(sizeSelect.value)));
  document.querySelectorAll('.mode-button').forEach((button) => button.addEventListener('click', () => {
    mode = button.dataset.mode;
    if (mode === 'free') {
      activeLevel = null;
      clearTimer();
    }
    updateMode();
  }));
  $('#sound-toggle').addEventListener('click', (event) => {
    audioEnabled = !audioEnabled;
    event.currentTarget.textContent = audioEnabled ? '♫' : '♩';
    event.currentTarget.setAttribute('aria-label', audioEnabled ? '关闭音效' : '开启音效');
    toast(audioEnabled ? '音效已开启' : '音效已关闭');
  });

  let pointerStart = null;
  const activePointers = new Map();
  let pinchStart = null;
  let gestureAnimating = false;
  stage.addEventListener('pointerdown', (event) => {
    if (gestureAnimating || event.target.closest('button, select, summary')) return;
    stage.setPointerCapture(event.pointerId);
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (activePointers.size === 2) {
      if (pointerStart?.spec) renderCube();
      pointerStart = null;
      const [first, second] = [...activePointers.values()];
      pinchStart = {
        distance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
        zoom,
      };
      return;
    }
    if (activePointers.size > 2) return;
    const sticker = event.target.closest('.sticker');
    const cubieElement = sticker?.closest('.cubie');
    pointerStart = {
      x: event.clientX,
      y: event.clientY,
      yaw,
      pitch,
      pointerId: event.pointerId,
      sticker,
      cubieElement,
      isCubeGesture: Boolean(sticker && cubieElement),
      spec: null,
    };
  });
  stage.addEventListener('pointermove', (event) => {
    if (activePointers.has(event.pointerId)) {
      activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }
    if (pinchStart && activePointers.size >= 2) {
      const [first, second] = [...activePointers.values()];
      const distance = Math.hypot(second.x - first.x, second.y - first.y);
      zoom = Math.max(.5, Math.min(1.5, pinchStart.zoom * distance / pinchStart.distance));
      updateCubeSizing(false, true);
      return;
    }
    if (!pointerStart || pointerStart.pointerId !== event.pointerId) return;
    const dx = event.clientX - pointerStart.x;
    const dy = event.clientY - pointerStart.y;
    if (pointerStart.isCubeGesture) {
      if (!pointerStart.spec && Math.hypot(dx, dy) > 7) {
        pointerStart.spec = getGestureSpec(pointerStart.sticker, pointerStart.cubieElement, dx, dy);
      }
      if (pointerStart.spec) previewGesture(pointerStart.spec, gestureProgress(pointerStart.spec, dx, dy));
      return;
    }
    yaw = pointerStart.yaw + dx * .65;
    pitch = Math.max(-65, Math.min(65, pointerStart.pitch - dy * .55));
    cube.style.transform = `rotateX(${pitch}deg) rotateY(${yaw}deg)`;
    updateCubeSizing(true);
  });
  stage.addEventListener('pointerup', (event) => {
    activePointers.delete(event.pointerId);
    if (pinchStart) {
      pinchStart = null;
      pointerStart = null;
      cube.querySelectorAll('.cubie').forEach((element) => { element.style.transition = ''; });
      return;
    }
    if (!pointerStart || pointerStart.pointerId !== event.pointerId) return;
    const dx = event.clientX - pointerStart.x;
    const dy = event.clientY - pointerStart.y;
    if (pointerStart.spec) {
      const progress = gestureProgress(pointerStart.spec, dx, dy);
      if (Math.abs(progress) > 12) {
        gestureAnimating = true;
        finishGesture(pointerStart.spec, progress);
        window.setTimeout(() => { gestureAnimating = false; }, 170);
      } else {
        renderCube();
      }
    }
    pointerStart = null;
  });
  stage.addEventListener('pointercancel', (event) => {
    if (pointerStart?.spec) renderCube();
    activePointers.delete(event.pointerId);
    pinchStart = null;
    pointerStart = null;
    cube.querySelectorAll('.cubie').forEach((element) => { element.style.transition = ''; });
  });
  window.addEventListener('resize', () => updateCubeSizing());

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event;
    $('#install-button').hidden = false;
  });
  $('#install-button').addEventListener('click', async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null;
    $('#install-button').hidden = true;
  });

  buildControls();
  buildLevels();
  pieces = createPieces();
  renderCube();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch((error) => console.warn('离线缓存暂不可用。', error)));
  }
})();
