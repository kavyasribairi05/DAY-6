const players = [
  { id: "red", name: "Red", startIndex: 3, start: [2, 5], yard: [[0, 0], [0, 1], [1, 0], [1, 1]], lane: [[3, 5], [4, 5], [5, 5]] },
  { id: "blue", name: "Blue", startIndex: 9, start: [5, 8], yard: [[0, 9], [0, 10], [1, 9], [1, 10]], lane: [[5, 7], [5, 6], [5, 5]] },
  { id: "green", name: "Green", startIndex: 15, start: [8, 5], yard: [[9, 9], [9, 10], [10, 9], [10, 10]], lane: [[7, 5], [6, 5], [5, 5]] },
  { id: "yellow", name: "Yellow", startIndex: 21, start: [5, 2], yard: [[9, 0], [9, 1], [10, 0], [10, 1]], lane: [[5, 3], [5, 4], [5, 5]] }
];

const track = [];
for (let column = 2; column <= 8; column += 1) track.push([2, column]);
for (let row = 3; row <= 8; row += 1) track.push([row, 8]);
for (let column = 7; column >= 2; column -= 1) track.push([8, column]);
for (let row = 7; row >= 3; row -= 1) track.push([row, 2]);

const pieces = players.flatMap((player) =>
  Array.from({ length: 4 }, (_, index) => ({
    id: `${player.id}-${index + 1}`,
    owner: player.id,
    number: index + 1,
    progress: null
  }))
);

const board = document.querySelector("#board");
const turnName = document.querySelector("#turn-name");
const gameMessage = document.querySelector("#game-message");
const moveHint = document.querySelector("#move-hint");
const die = document.querySelector("#die");
const rollButton = document.querySelector("#roll-button");
const continueButton = document.querySelector("#continue-button");
const playersList = document.querySelector("#players-list");
const newGameButton = document.querySelector("#new-game-button");

let currentPlayerIndex = 0;
let currentRoll = null;
let displayedRoll = null;
let legalMoves = [];
let winner = null;
let pendingPlayerIndex = null;
let bonusRollDue = false;
let currentRollIsBonus = false;

function coordinateKey([row, column]) {
  return `${row}-${column}`;
}

function positionFor(piece) {
  const player = players.find((candidate) => candidate.id === piece.owner);
  if (piece.progress === null) return player.yard[piece.number - 1];
  if (piece.progress <= track.length) {
    return track[(player.startIndex + piece.progress) % track.length];
  }
  return player.lane[piece.progress - track.length - 1];
}

function cellClasses(row, column) {
  const classes = ["cell"];
  const playerStart = players.find((player) => player.start[0] === row && player.start[1] === column);
  const lanePlayer = players.find((player) => player.lane.some(([laneRow, laneColumn]) => laneRow === row && laneColumn === column));
  const yardPlayer = players.find((player) => player.yard.some(([yardRow, yardColumn]) => yardRow === row && yardColumn === column));

  if (track.some(([trackRow, trackColumn]) => trackRow === row && trackColumn === column)) classes.push("track");
  if (playerStart) classes.push("start", playerStart.id);
  if (lanePlayer) classes.push("home-lane", lanePlayer.id);
  if (yardPlayer) classes.push("yard", yardPlayer.id);
  if (row === 5 && column === 5) classes.push("goal");
  return classes.join(" ");
}

function renderBoard() {
  const cellPieces = new Map();
  for (const piece of pieces) {
    const key = coordinateKey(positionFor(piece));
    if (!cellPieces.has(key)) cellPieces.set(key, []);
    cellPieces.get(key).push(piece);
  }

  const startMarks = new Map(players.map((player) => [coordinateKey(player.start), player.id]));
  const cells = [];

  for (let row = 0; row < 11; row += 1) {
    for (let column = 0; column < 11; column += 1) {
      const key = `${row}-${column}`;
      const occupants = cellPieces.get(key) || [];
      const mark = startMarks.get(key);
      const tokens = occupants.map((piece) => {
        const selectable = legalMoves.includes(piece.id);
        const label = `${players.find((player) => player.id === piece.owner).name} pawn ${piece.number}${selectable ? ", available to move" : ""}`;
        return `<button class="token ${piece.owner}${selectable ? " legal" : ""}" type="button" data-piece="${piece.id}" aria-label="${label}" title="${label}" ${selectable ? "" : "tabindex=\"-1\""}>${piece.number}</button>`;
      }).join("");

      cells.push(
        `<div class="${cellClasses(row, column)}" role="gridcell" aria-label="Row ${row + 1}, column ${column + 1}">${mark ? `<span class="start-mark ${mark}" aria-hidden="true"></span>` : ""}${tokens ? `<div class="pieces">${tokens}</div>` : ""}</div>`
      );
    }
  }

  board.innerHTML = cells.join("");
}

function renderPlayers() {
  playersList.innerHTML = players.map((player, index) => {
    const homeCount = pieces.filter((piece) => piece.owner === player.id && piece.progress === 27).length;
    const active = !winner && index === currentPlayerIndex;
    return `<div class="player-row ${player.id}${active ? " active" : ""}"><span class="player-dot" aria-hidden="true"></span><span>${player.name}${winner === player.id ? " · Winner" : ""}</span><span class="player-count">${homeCount}/4 home</span></div>`;
  }).join("");
}

function renderTurn() {
  const player = players[currentPlayerIndex];
  turnName.textContent = winner ? `${players.find((candidate) => candidate.id === winner).name} wins!` : `${player.name}'s turn`;
  turnName.style.color = `var(--${winner || player.id})`;
  die.textContent = displayedRoll === null ? "—" : displayedRoll;
  die.setAttribute("aria-label", displayedRoll === null ? "Die not rolled" : `Die shows ${displayedRoll}`);
  rollButton.disabled = winner !== null || currentRoll !== null || pendingPlayerIndex !== null;
  continueButton.hidden = pendingPlayerIndex === null || winner !== null;
  if (pendingPlayerIndex !== null) {
    continueButton.textContent = `Continue to ${players[pendingPlayerIndex].name}'s turn`;
  }
  renderPlayers();
}

function render() {
  renderBoard();
  renderTurn();
}

function canEnter(roll) {
  return roll === 6;
}

function getLegalMoves(player, roll) {
  return pieces
    .filter((piece) => piece.owner === player.id)
    .filter((piece) => piece.progress === null ? canEnter(roll) : piece.progress + roll <= 27)
    .map((piece) => piece.id);
}

function beginTurn() {
  currentRoll = null;
  displayedRoll = null;
  legalMoves = [];
  pendingPlayerIndex = null;
  bonusRollDue = false;
  currentRollIsBonus = false;
  gameMessage.textContent = "Roll the die to begin.";
  moveHint.textContent = "The die rolls 1–6; a 6 brings a pawn out of your corner.";
  render();
}

function offerNextTurn(message) {
  legalMoves = [];
  pendingPlayerIndex = (currentPlayerIndex + 1) % players.length;
  gameMessage.textContent = message;
  moveHint.textContent = `Pass the screen to ${players[pendingPlayerIndex].name}, then continue.`;
  render();
}

function advanceTurn() {
  if (pendingPlayerIndex === null) return;
  currentPlayerIndex = pendingPlayerIndex;
  beginTurn();
}

function offerBonusRoll(message) {
  currentRoll = null;
  legalMoves = [];
  bonusRollDue = true;
  currentRollIsBonus = false;
  gameMessage.textContent = message;
  moveHint.textContent = "Roll once more. Then pass the turn to the next player.";
  render();
}

function rollDie() {
  if (winner || currentRoll !== null) return;
  currentRollIsBonus = bonusRollDue;
  bonusRollDue = false;
  currentRoll = Math.floor(Math.random() * 6) + 1;
  displayedRoll = currentRoll;
  die.classList.remove("rolling");
  void die.offsetWidth;
  die.classList.add("rolling");
  window.setTimeout(() => die.classList.remove("rolling"), 600);
  const player = players[currentPlayerIndex];
  legalMoves = getLegalMoves(player, currentRoll);

  if (legalMoves.length === 0) {
    if (currentRoll === 6 && !currentRollIsBonus) {
      offerBonusRoll("You rolled a 6. No pawn can move, but you still get your bonus roll.");
      return;
    }

    const hasPawnOnTrack = pieces.some((piece) => piece.owner === player.id && piece.progress !== null && piece.progress < 27);
    const message = hasPawnOnTrack
      ? "No pawn can move that far. Your turn passes."
      : "You need a 6 to bring a pawn out. Your turn passes.";
    offerNextTurn(message);
    return;
  }

  const hasYardPiece = pieces.some((piece) => piece.owner === player.id && piece.progress === null);
  gameMessage.textContent = `You rolled a ${currentRoll}. Choose a highlighted pawn.`;
  moveHint.textContent = hasYardPiece && canEnter(currentRoll)
    ? "Bring out a pawn, or move one already on the board. A 6 gives one bonus roll."
    : currentRollIsBonus
      ? "This is your bonus roll. After moving, your turn passes."
      : "Choose one of your highlighted pawns to move.";
  render();
}

function captureAt(piece, destination) {
  const player = players.find((candidate) => candidate.id === piece.owner);
  const isSafe = players.some((candidate) => coordinateKey(candidate.start) === coordinateKey(destination));
  if (isSafe) return 0;

  let captured = 0;
  for (const opponentPiece of pieces) {
    if (opponentPiece.owner === piece.owner || opponentPiece.progress === null || opponentPiece.progress >= 25) continue;
    if (coordinateKey(positionFor(opponentPiece)) === coordinateKey(destination)) {
      opponentPiece.progress = null;
      captured += 1;
    }
  }
  return captured;
}

function movePiece(pieceId) {
  if (currentRoll === null || !legalMoves.includes(pieceId)) return;
  const piece = pieces.find((candidate) => candidate.id === pieceId);
  const player = players[currentPlayerIndex];

  if (piece.progress === null) {
    piece.progress = 0;
  } else {
    piece.progress += currentRoll;
  }

  const destination = positionFor(piece);
  const captured = piece.progress <= track.length ? captureAt(piece, destination) : 0;
  if (pieces.filter((candidate) => candidate.owner === player.id).every((candidate) => candidate.progress === 27)) {
    winner = player.id;
    currentRoll = null;
    legalMoves = [];
    gameMessage.textContent = `${player.name} brought all four pawns home. Well played!`;
    moveHint.textContent = "Start a new game to play again.";
    render();
    return;
  }

  const messages = [];
  if (captured > 0) messages.push(`Captured ${captured} opponent ${captured === 1 ? "pawn" : "pawns"}!`);
  if (piece.progress === 27) messages.push(`${player.name}'s pawn reached home!`);
  if (currentRoll === 6 && !currentRollIsBonus) {
    const message = messages.length ? `${messages.join(" ")} You rolled a 6—take one bonus roll.` : "You rolled a 6—take one bonus roll.";
    offerBonusRoll(message);
    return;
  }

  const message = messages.length
    ? `${messages.join(" ")} ${player.name}'s turn is over.`
    : `${player.name}'s turn is over.`;
  offerNextTurn(message);
}

board.addEventListener("click", (event) => {
  const token = event.target.closest("[data-piece]");
  if (token) movePiece(token.dataset.piece);
});

rollButton.addEventListener("click", rollDie);
continueButton.addEventListener("click", advanceTurn);
newGameButton.addEventListener("click", () => {
  for (const piece of pieces) piece.progress = null;
  currentPlayerIndex = 0;
  currentRoll = null;
  displayedRoll = null;
  legalMoves = [];
  winner = null;
  pendingPlayerIndex = null;
  bonusRollDue = false;
  currentRollIsBonus = false;
  beginTurn();
});

render();
