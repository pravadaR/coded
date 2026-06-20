// ====== DOM references ======
const startScreen = document.getElementById("startScreen");
const gameScreen = document.getElementById("gameScreen");
const resultsScreen = document.getElementById("resultsScreen");

const sizeButtons = document.querySelectorAll(".size-btn");
const goToGameBtn = document.getElementById("goToGameBtn");
const backBtn = document.getElementById("backBtn");
const playAgainBtn = document.getElementById("playAgainBtn");
const changeSizeBtn = document.getElementById("changeSizeBtn");

const timerDisplay = document.getElementById("timerDisplay");
const playerCanvas = document.getElementById("playerCanvas");
const algoCanvas = document.getElementById("algoCanvas");
const playerCtx = playerCanvas.getContext("2d");
const algoCtx = algoCanvas.getContext("2d");

const countdownOverlay = document.getElementById("countdownOverlay");
const countdownText = document.getElementById("countdownText");

const resultsTitle = document.getElementById("resultsTitle");
const playerTimeResult = document.getElementById("playerTimeResult");
const playerMovesResult = document.getElementById("playerMovesResult");
const algoTimeResult = document.getElementById("algoTimeResult");
const algoMovesResult = document.getElementById("algoMovesResult");

// ====== Maze data ======
let mazeSize = 10;
let cols = mazeSize;
let rows = mazeSize;
let cellSize = 32;
let grid;
let exitCell;

function createCell(row, col) {
  return {
    row,
    col,
    visited: false,
    walls: { top: true, right: true, bottom: true, left: true },
  };
}

function buildGrid() {
  grid = [];
  for (let r = 0; r < rows; r++) {
    const row = [];
    for (let c = 0; c < cols; c++) {
      row.push(createCell(r, c));
    }
    grid.push(row);
  }
}

// Used during GENERATION - which neighbors haven't been carved into yet.
function getUnvisitedNeighbors(cell) {
  const { row, col } = cell;
  const neighbors = [];

  const top = row > 0 ? grid[row - 1][col] : undefined;
  const right = col < cols - 1 ? grid[row][col + 1] : undefined;
  const bottom = row < rows - 1 ? grid[row + 1][col] : undefined;
  const left = col > 0 ? grid[row][col - 1] : undefined;

  if (top && !top.visited) neighbors.push({ cell: top, direction: "top" });
  if (right && !right.visited)
    neighbors.push({ cell: right, direction: "right" });
  if (bottom && !bottom.visited)
    neighbors.push({ cell: bottom, direction: "bottom" });
  if (left && !left.visited) neighbors.push({ cell: left, direction: "left" });

  return neighbors;
}

function removeWalls(current, next, direction) {
  if (direction === "top") {
    current.walls.top = false;
    next.walls.bottom = false;
  } else if (direction === "right") {
    current.walls.right = false;
    next.walls.left = false;
  } else if (direction === "bottom") {
    current.walls.bottom = false;
    next.walls.top = false;
  } else if (direction === "left") {
    current.walls.left = false;
    next.walls.right = false;
  }
}

// Recursive backtracking, generated all at once (no animation) so the
// carve order never leaks the solution to whoever's about to play it.
function generateMaze() {
  const stack = [];
  let current = grid[0][0];
  current.visited = true;
  stack.push(current);

  while (stack.length > 0) {
    current = stack[stack.length - 1];
    const neighbors = getUnvisitedNeighbors(current);

    if (neighbors.length === 0) {
      stack.pop();
    } else {
      const choice = neighbors[Math.floor(Math.random() * neighbors.length)];
      removeWalls(current, choice.cell, choice.direction);
      choice.cell.visited = true;
      stack.push(choice.cell);
    }
  }
}

// Used during SOLVING - which neighbors are actually reachable now that
// walls are final. Different question than getUnvisitedNeighbors above.
function getOpenNeighbors(cell) {
  const { row, col, walls } = cell;
  const neighbors = [];
  if (!walls.top && row > 0) neighbors.push(grid[row - 1][col]);
  if (!walls.right && col < cols - 1) neighbors.push(grid[row][col + 1]);
  if (!walls.bottom && row < rows - 1) neighbors.push(grid[row + 1][col]);
  if (!walls.left && col > 0) neighbors.push(grid[row][col - 1]);
  return neighbors;
}

function cellKey(cell) {
  return `${cell.row}-${cell.col}`;
}

// BFS - kept only to report the optimal move count in the results screen.
// It is NOT what the racer animates along anymore (see computeDfsExploration).
function computeShortestPath(start, end) {
  const visited = new Set([cellKey(start)]);
  const cameFrom = new Map();
  const queue = [start];
  let i = 0;

  while (i < queue.length) {
    const current = queue[i];
    i++;
    if (current === end) break;

    getOpenNeighbors(current).forEach((neighbor) => {
      const key = cellKey(neighbor);
      if (!visited.has(key)) {
        visited.add(key);
        cameFrom.set(key, current);
        queue.push(neighbor);
      }
    });
  }

  const path = [end];
  let step = end;
  while (step !== start) {
    step = cameFrom.get(cellKey(step));
    path.push(step);
  }
  path.reverse();
  return path;
}

// Same idea as getOpenNeighbors, but returns them in a fixed priority
// order (down, then right, then up, then left) instead of a fixed
// top/right/bottom/left order. Since the exit is bottom-right, this
// biases the search toward the goal on average, while still letting it
// wander into genuine dead ends and have to backtrack out of them.
function getOpenNeighborsOrdered(cell) {
  const { row, col, walls } = cell;
  const candidates = [];
  if (!walls.bottom && row < rows - 1) candidates.push(grid[row + 1][col]);
  if (!walls.right && col < cols - 1) candidates.push(grid[row][col + 1]);
  if (!walls.top && row > 0) candidates.push(grid[row - 1][col]);
  if (!walls.left && col > 0) candidates.push(grid[row][col - 1]);
  return candidates;
}

// This is what the racer actually animates along: a depth-first search
// that walks forward into an unvisited open neighbor, and the moment it
// hits a dead end (every neighbor already visited), backs up one cell
// and tries again - the exact "go forward, backtrack, try another
// direction" behavior from the maze generator, just solving instead of
// carving. Every forward step AND every backtrack step gets recorded,
// so the full back-and-forth is visible when we play it back.
function computeDfsExploration(start, end) {
  const visited = new Set([cellKey(start)]);
  const steps = [start];
  const stack = [start];

  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    if (current === end) break;

    const nextOptions = getOpenNeighborsOrdered(current).filter(
      (neighbor) => !visited.has(cellKey(neighbor)),
    );

    if (nextOptions.length === 0) {
      // Dead end - back up to the previous cell and try from there.
      stack.pop();
      if (stack.length > 0) {
        steps.push(stack[stack.length - 1]);
      }
    } else {
      const next = nextOptions[0];
      visited.add(cellKey(next));
      stack.push(next);
      steps.push(next);
    }
  }

  return steps;
}

// ====== Drawing (shared logic, used by both boards) ======
function drawLine(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawCell(ctx, cell) {
  const x = cell.col * cellSize;
  const y = cell.row * cellSize;

  ctx.strokeStyle = "#6B4423";
  ctx.lineWidth = 2;

  if (cell.walls.top) drawLine(ctx, x, y, x + cellSize, y);
  if (cell.walls.right)
    drawLine(ctx, x + cellSize, y, x + cellSize, y + cellSize);
  if (cell.walls.bottom)
    drawLine(ctx, x, y + cellSize, x + cellSize, y + cellSize);
  if (cell.walls.left) drawLine(ctx, x, y, x, y + cellSize);
}

function drawMazeWalls(ctx) {
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      drawCell(ctx, grid[r][c]);
    }
  }
}

function drawEmoji(ctx, emoji, row, col) {
  const x = col * cellSize + cellSize / 2;
  const y = row * cellSize + cellSize / 2;
  ctx.font = `${cellSize * 0.65}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(emoji, x, y);
}

// Used for the algorithm's marker - a clean colored block reads as
// "this is a computed position," which fits better than a character.
function drawRoundedRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function renderPlayerBoard() {
  playerCtx.clearRect(0, 0, playerCanvas.width, playerCanvas.height);
  drawMazeWalls(playerCtx);
  drawEmoji(playerCtx, "🧀", exitCell.row, exitCell.col);
  drawEmoji(playerCtx, "🐭", player.row, player.col);
}

function renderAlgoBoard() {
  algoCtx.clearRect(0, 0, algoCanvas.width, algoCanvas.height);
  drawMazeWalls(algoCtx);
  drawEmoji(algoCtx, "🧀", exitCell.row, exitCell.col);

  // A light trail over every cell the algorithm has stepped through so
  // far - including cells it walked into and then backtracked out of.
  algoCtx.fillStyle = "rgba(127, 108, 203, 0.25)";
  for (let i = 0; i <= algoIndex; i++) {
    const cell = algoSteps[i];
    algoCtx.fillRect(
      cell.col * cellSize + 6,
      cell.row * cellSize + 6,
      cellSize - 12,
      cellSize - 12,
    );
  }

  // The algorithm's current position - a solid block, not a character.
  const pos = algoSteps[algoIndex];
  drawRoundedRect(
    algoCtx,
    pos.col * cellSize + 5,
    pos.row * cellSize + 5,
    cellSize - 10,
    cellSize - 10,
    6,
  );
  algoCtx.fillStyle = "#7F6CCB";
  algoCtx.fill();
}

// ====== Race state ======
const player = { row: 0, col: 0 };
let playerMoves = 0;

let optimalPath = []; // BFS result, used only for the "shortest possible" stat
let algoSteps = []; // DFS exploration (forward + backtrack), what actually animates
let algoIndex = 0;
// One cell per tick. Faster than before since this path includes
// backtracking overhead on top of the actual route to the exit.
const ALGO_STEP_MS = 120;
let algoTimeMs = 0;

let raceStarted = false;
let raceOver = false;
let winner = null; // "player" or "algorithm"
let playerFinishTime = null;

let raceStartTime = 0;
let timerInterval = null;
let algoInterval = null;

function updateTimerDisplay() {
  if (!raceStarted || raceOver) return;
  const elapsed = (Date.now() - raceStartTime) / 1000;
  timerDisplay.textContent = `⏱ ${elapsed.toFixed(1)}s`;
}

function cellSizeForSize(size) {
  if (size <= 10) return 32;
  if (size <= 14) return 26;
  return 20;
}

function setupRace() {
  cellSize = cellSizeForSize(mazeSize);
  cols = mazeSize;
  rows = mazeSize;

  playerCanvas.width = algoCanvas.width = cols * cellSize;
  playerCanvas.height = algoCanvas.height = rows * cellSize;

  buildGrid();
  generateMaze();
  exitCell = grid[rows - 1][cols - 1];

  player.row = 0;
  player.col = 0;
  playerMoves = 0;

  // Both racers get the SAME maze, computed once. optimalPath is only
  // used to report the shortest-possible move count later - the racer
  // itself animates along algoSteps, which includes real backtracking.
  optimalPath = computeShortestPath(grid[0][0], exitCell);
  algoSteps = computeDfsExploration(grid[0][0], exitCell);
  algoIndex = 0;
  algoTimeMs = (algoSteps.length - 1) * ALGO_STEP_MS;

  raceStarted = false;
  raceOver = false;
  winner = null;
  playerFinishTime = null;

  timerDisplay.textContent = "Get ready...";
  renderPlayerBoard();
  renderAlgoBoard();

  runCountdown(() => {
    raceStarted = true;
    raceStartTime = Date.now();
    timerInterval = setInterval(updateTimerDisplay, 100);
    algoInterval = setInterval(stepAlgorithm, ALGO_STEP_MS);
    document.addEventListener("keydown", handleKeyDown);
  });
}

function runCountdown(onDone) {
  let count = 3;
  countdownOverlay.classList.remove("hidden");
  countdownText.textContent = count;

  const interval = setInterval(() => {
    count--;
    if (count > 0) {
      countdownText.textContent = count;
    } else if (count === 0) {
      countdownText.textContent = "GO!";
    } else {
      clearInterval(interval);
      countdownOverlay.classList.add("hidden");
      onDone();
    }
  }, 700);
}

// The algorithm's "movement" - walks one step further along its
// precomputed exploration each tick, which already includes every
// forward move and every backtrack. No decisions happen at race time;
// all the searching already happened in computeDfsExploration().
function stepAlgorithm() {
  if (raceOver) return;
  algoIndex++;
  renderAlgoBoard();
  if (algoIndex >= algoSteps.length - 1) {
    clearInterval(algoInterval);
    finishRace("algorithm");
  }
}

function handleKeyDown(e) {
  if (!raceStarted || raceOver) return;

  let direction = null;
  if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") direction = "top";
  else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D")
    direction = "right";
  else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S")
    direction = "bottom";
  else if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A")
    direction = "left";
  else return;

  e.preventDefault(); // stop arrow keys from scrolling the page

  const cell = grid[player.row][player.col];
  if (cell.walls[direction]) return; // bumped a wall - ignore the move

  if (direction === "top") player.row -= 1;
  else if (direction === "right") player.col += 1;
  else if (direction === "bottom") player.row += 1;
  else if (direction === "left") player.col -= 1;

  playerMoves++;
  renderPlayerBoard();

  if (player.row === exitCell.row && player.col === exitCell.col) {
    finishRace("player");
  }
}

// Same race-condition guard as before: whichever side calls this first
// wins. Any later call (from the other side finishing a beat later)
// is silently ignored instead of double-firing the result.
function finishRace(who) {
  if (raceOver) return;
  raceOver = true;
  winner = who;

  clearInterval(timerInterval);
  clearInterval(algoInterval);
  document.removeEventListener("keydown", handleKeyDown);

  if (who === "player") {
    playerFinishTime = Date.now() - raceStartTime;
  }

  setTimeout(showResults, 900);
}

function showResults() {
  gameScreen.classList.add("hidden");
  resultsScreen.classList.remove("hidden");

  const optimalMoves = optimalPath.length - 1;
  const algoMoves = algoSteps.length - 1;

  resultsTitle.textContent =
    winner === "player"
      ? "You beat the algorithm! 🏆"
      : "The algorithm found the cheese first 🤖";

  playerTimeResult.textContent =
    playerFinishTime !== null
      ? `⏱ ${(playerFinishTime / 1000).toFixed(1)}s`
      : "Didn't finish in time";
  playerMovesResult.textContent = `${playerMoves} moves`;

  algoTimeResult.textContent = `⏱ ${(algoTimeMs / 1000).toFixed(1)}s`;
  algoMovesResult.textContent = `${algoMoves} moves (shortest possible: ${optimalMoves})`;
}

// ====== Screen navigation ======
function goToGame() {
  startScreen.classList.add("hidden");
  resultsScreen.classList.add("hidden");
  gameScreen.classList.remove("hidden");
  setupRace();
}

function abortRace() {
  clearInterval(timerInterval);
  clearInterval(algoInterval);
  document.removeEventListener("keydown", handleKeyDown);
  countdownOverlay.classList.add("hidden");
  gameScreen.classList.add("hidden");
  startScreen.classList.remove("hidden");
}

function goToStart() {
  resultsScreen.classList.add("hidden");
  startScreen.classList.remove("hidden");
}

// ====== Wire up buttons ======
sizeButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    sizeButtons.forEach((b) => b.classList.remove("selected"));
    btn.classList.add("selected");
    mazeSize = parseInt(btn.dataset.size, 10);
  });
});

goToGameBtn.addEventListener("click", goToGame);
backBtn.addEventListener("click", abortRace);
playAgainBtn.addEventListener("click", goToGame);
changeSizeBtn.addEventListener("click", goToStart);
