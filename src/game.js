/**
 * HaxBall JS — Pure P2P Soccer Simulator (Vanilla ES6 Client-Side Version)
 * 100% compatible con GitHub Pages y libre de dependencias complejas.
 */

// --- CONSTANTES ---
const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 500;

const BALL_RADIUS = 10;
const PLAYER_RADIUS = 15;

const PLAYER_SPEED = 4;
const PLAYER_MASS = 1;
const BALL_MASS = 0.5;

const FRICTION = 0.985;
const WALL_BOUNCE = 0.7;

const GOAL_SIZE = 120;
const GOAL_DEPTH = 30;

const COLORS = {
  PITCH: '#1d5e2e',
  PITCH_LIGHT: '#256d37',
  LINES: '#ffffff',
  BALL: '#ffffff',
  TEAM_RED: '#e74c3c',
  TEAM_BLUE: '#3498db',
  GOAL_RED: '#c0392b',
  GOAL_BLUE: '#2980b9'
};

// --- OPERACIONES VECTORIALES (Física) ---
const add = (v1, v2) => ({ x: v1.x + v2.x, y: v1.y + v2.y });
const sub = (v1, v2) => ({ x: v1.x - v2.x, y: v1.y - v2.y });
const mul = (v, s) => ({ x: v.x * s, y: v.y * s });
const div = (v, s) => ({ x: v.x / s, y: v.y / s });
const dot = (v1, v2) => v1.x * v2.x + v1.y * v2.y;
const magSq = (v) => v.x * v.x + v.y * v.y;
const mag = (v) => Math.sqrt(magSq(v));
const normalize = (v) => {
  const m = mag(v);
  return m === 0 ? { x: 0, y: 0 } : div(v, m);
};
const dist = (v1, v2) => mag(sub(v1, v2));

/**
 * Resuelve una colisión elástica bidimensional exacta usando fórmulas de momento lineal y masa.
 */
const resolveCollision = (p1, v1, m1, p2, v2, m2) => {
  const xDiff = sub(p1, p2);
  const vDiff = sub(v1, v2);
  const mFactor1 = (2 * m2) / (m1 + m2);
  const dotVal1 = dot(vDiff, xDiff) / magSq(xDiff);
  const newV1 = sub(v1, mul(xDiff, mFactor1 * dotVal1));

  const xDiff2 = sub(p2, p1);
  const vDiff2 = sub(v2, v1);
  const mFactor2 = (2 * m1) / (m1 + m2);
  const dotVal2 = dot(vDiff2, xDiff2) / magSq(xDiff2);
  const newV2 = sub(v2, mul(xDiff2, mFactor2 * dotVal2));

  return { v1: newV1, v2: newV2 };
};

// --- CLASES DEL JUEGO ---
class Player {
  constructor(id, name, team, x, y) {
    this.id = id;
    this.name = name;
    this.team = team;
    this.pos = { x, y };
    this.vel = { x: 0, y: 0 };
    this.radius = PLAYER_RADIUS;
    this.mass = PLAYER_MASS;
    this.kicking = false;
  }

  update() {
    this.pos.x += this.vel.x;
    this.pos.y += this.vel.y;
    this.vel.x *= FRICTION;
    this.vel.y *= FRICTION;
  }
}

class Ball {
  constructor(x, y) {
    this.pos = { x, y };
    this.vel = { x: 0, y: 0 };
    this.radius = BALL_RADIUS;
    this.mass = BALL_MASS;
  }

  update() {
    this.pos.x += this.vel.x;
    this.pos.y += this.vel.y;
    this.vel.x *= FRICTION;
    this.vel.y *= FRICTION;
  }
}

class GameEngine {
  constructor(isHost) {
    this.isHost = isHost;
    this.players = [];
    this.ball = new Ball(CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2);
    this.score = { red: 0, blue: 0 };
  }

  addPlayer(id, name, team) {
    const x = team === 'red' ? 150 : CANVAS_WIDTH - 150;
    const y = CANVAS_HEIGHT / 2;
    const player = new Player(id, name, team, x, y);
    this.players.push(player);
  }

  removePlayer(id) {
    this.players = this.players.filter(p => p.id !== id);
  }

  update(inputs) {
    if (!this.isHost) return;

    // Actualizar jugadores
    this.players.forEach(player => {
      const input = inputs[player.id] || { up: false, down: false, left: false, right: false, kick: false };
      
      let moveX = 0;
      let moveY = 0;
      if (input.up) moveY -= 1;
      if (input.down) moveY += 1;
      if (input.left) moveX -= 1;
      if (input.right) moveX += 1;

      if (moveX !== 0 || moveY !== 0) {
        const dir = normalize({ x: moveX, y: moveY });
        player.vel.x += dir.x * 0.5;
        player.vel.y += dir.y * 0.5;
        
        // Limitar velocidad máxima
        const speed = Math.sqrt(player.vel.x ** 2 + player.vel.y ** 2);
        if (speed > PLAYER_SPEED) {
          player.vel.x = (player.vel.x / speed) * PLAYER_SPEED;
          player.vel.y = (player.vel.y / speed) * PLAYER_SPEED;
        }
      }

      player.kicking = input.kick;
      player.update();

      // Límites del campo para el jugador
      player.pos.x = Math.max(player.radius, Math.min(CANVAS_WIDTH - player.radius, player.pos.x));
      player.pos.y = Math.max(player.radius, Math.min(CANVAS_HEIGHT - player.radius, player.pos.y));
    });

    // Actualizar balón
    this.ball.update();

    // Límites y rebotes del balón
    const ball = this.ball;
    if (ball.pos.y < ball.radius || ball.pos.y > CANVAS_HEIGHT - ball.radius) {
      ball.vel.y *= -WALL_BOUNCE;
      ball.pos.y = ball.pos.y < ball.radius ? ball.radius : CANVAS_HEIGHT - ball.radius;
    }

    if (ball.pos.x < ball.radius || ball.pos.x > CANVAS_WIDTH - ball.radius) {
      const isGoalArea = ball.pos.y > (CANVAS_HEIGHT - GOAL_SIZE) / 2 && ball.pos.y < (CANVAS_HEIGHT + GOAL_SIZE) / 2;
      
      if (isGoalArea) {
        if (ball.pos.x < 0) {
          this.score.blue++;
          this.resetPositions();
        } else if (ball.pos.x > CANVAS_WIDTH) {
          this.score.red++;
          this.resetPositions();
        }
      } else {
        ball.vel.x *= -WALL_BOUNCE;
        ball.pos.x = ball.pos.x < ball.radius ? ball.radius : CANVAS_WIDTH - ball.radius;
      }
    }

    // Colisiones: Jugador vs Jugador
    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        const p1 = this.players[i];
        const p2 = this.players[j];
        if (dist(p1.pos, p2.pos) < p1.radius + p2.radius) {
          const result = resolveCollision(p1.pos, p1.vel, p1.mass, p2.pos, p2.vel, p2.mass);
          p1.vel = result.v1;
          p2.vel = result.v2;
          
          // Separación anti-solapamiento
          const overlap = (p1.radius + p2.radius) - dist(p1.pos, p2.pos);
          const dir = normalize(sub(p1.pos, p2.pos));
          p1.pos = add(p1.pos, mul(dir, overlap / 2));
          p2.pos = sub(p2.pos, mul(dir, overlap / 2));
        }
      }
    }

    // Colisiones: Jugador vs Balón
    this.players.forEach(player => {
      if (dist(player.pos, ball.pos) < player.radius + ball.radius) {
        const result = resolveCollision(player.pos, player.vel, player.mass, ball.pos, ball.vel, ball.mass);
        ball.vel = result.v2;
        
        if (player.kicking) {
          const dir = normalize(sub(ball.pos, player.pos));
          ball.vel = add(ball.vel, mul(dir, 5.5)); // Potencia de disparo
        }

        // Separación anti-solapamiento
        const overlap = (player.radius + ball.radius) - dist(player.pos, ball.pos);
        const dir = normalize(sub(ball.pos, player.pos));
        ball.pos = add(ball.pos, mul(dir, overlap));
      }
    });
  }

  resetPositions() {
    this.ball.pos = { x: CANVAS_WIDTH / 2, y: CANVAS_HEIGHT / 2 };
    this.ball.vel = { x: 0, y: 0 };
    this.players.forEach(p => {
      p.pos = { 
        x: p.team === 'red' ? 150 : CANVAS_WIDTH - 150, 
        y: CANVAS_HEIGHT / 2 
      };
      p.vel = { x: 0, y: 0 };
    });
  }

  setState(newState) {
    this.score = newState.score;
    this.ball.pos = newState.ball.pos;
    this.ball.vel = newState.ball.vel;
    
    // Sincronizar jugadores
    newState.players.forEach((pData) => {
      let player = this.players.find(p => p.id === pData.id);
      if (!player) {
        player = new Player(pData.id, pData.name, pData.team, pData.pos.x, pData.pos.y);
        this.players.push(player);
      }
      player.pos = pData.pos;
      player.vel = pData.vel;
      player.kicking = pData.kicking;
      player.team = pData.team;
    });

    // Remover desconectados
    this.players = this.players.filter(p => newState.players.some((pd) => pd.id === p.id));
  }
}

// --- RENDERING CANVAS ---
const drawPitch = (ctx) => {
  // Color base del césped
  ctx.fillStyle = COLORS.PITCH;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Líneas decorativas (líneas verticales de césped)
  ctx.fillStyle = COLORS.PITCH_LIGHT;
  const stripWidth = CANVAS_WIDTH / 15;
  for (let i = 0; i < 15; i += 2) {
    ctx.fillRect(i * stripWidth, 0, stripWidth, CANVAS_HEIGHT);
  }

  // Líneas del campo
  ctx.strokeStyle = COLORS.LINES;
  ctx.lineWidth = 3;

  // Línea exterior
  ctx.strokeRect(10, 10, CANVAS_WIDTH - 20, CANVAS_HEIGHT - 20);

  // Línea central
  ctx.beginPath();
  ctx.moveTo(CANVAS_WIDTH / 2, 10);
  ctx.lineTo(CANVAS_WIDTH / 2, CANVAS_HEIGHT - 10);
  ctx.stroke();

  // Círculo central
  ctx.beginPath();
  ctx.arc(CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2, 70, 0, Math.PI * 2);
  ctx.stroke();

  // Área de las porterías
  ctx.fillStyle = COLORS.GOAL_RED;
  ctx.fillRect(0, (CANVAS_HEIGHT - GOAL_SIZE) / 2, 10, GOAL_SIZE);
  
  ctx.fillStyle = COLORS.GOAL_BLUE;
  ctx.fillRect(CANVAS_WIDTH - 10, (CANVAS_HEIGHT - GOAL_SIZE) / 2, 10, GOAL_SIZE);

  // Postes de las porterías (detalles visuales)
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, (CANVAS_HEIGHT - GOAL_SIZE) / 2, 10, GOAL_SIZE);
  ctx.strokeRect(CANVAS_WIDTH - 10, (CANVAS_HEIGHT - GOAL_SIZE) / 2, 10, GOAL_SIZE);
};

const drawPlayer = (ctx, player) => {
  ctx.beginPath();
  ctx.arc(player.pos.x, player.pos.y, player.radius, 0, Math.PI * 2);
  ctx.fillStyle = player.team === 'red' ? COLORS.TEAM_RED : COLORS.TEAM_BLUE;
  ctx.fill();
  
  // Borde
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Efecto disparo (kick indicator)
  if (player.kicking) {
    ctx.beginPath();
    ctx.arc(player.pos.x, player.pos.y, player.radius + 3, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Nombre
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.8)';
  ctx.shadowBlur = 4;
  ctx.fillText(player.name, player.pos.x, player.pos.y - player.radius - 6);
  ctx.shadowBlur = 0; // Reset shadow
};

const drawBall = (ctx, ball) => {
  ctx.beginPath();
  ctx.arc(ball.pos.x, ball.pos.y, ball.radius, 0, Math.PI * 2);
  ctx.fillStyle = COLORS.BALL;
  ctx.fill();
  
  // Bordes y detalles tipo gajos
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 2;
  ctx.stroke();
};

// --- NETWORKING (PEERJS) ---
class NetworkManager {
  constructor(onMessage, onConnect, onDisconnect) {
    this.peer = new Peer();
    this.connections = [];
    this.onMessage = onMessage;
    this.onConnect = onConnect;
    this.onDisconnect = onDisconnect;

    this.peer.on('connection', (conn) => {
      this.setupConnection(conn);
    });
  }

  setupConnection(conn) {
    conn.on('open', () => {
      this.connections.push(conn);
      this.onConnect(conn);
    });

    conn.on('data', (data) => {
      this.onMessage(conn, data);
    });

    conn.on('close', () => {
      this.connections = this.connections.filter(c => c.peer !== conn.peer);
      this.onDisconnect(conn);
    });

    conn.on('error', () => {
      this.connections = this.connections.filter(c => c.peer !== conn.peer);
      this.onDisconnect(conn);
    });
  }

  connect(hostId) {
    const conn = this.peer.connect(hostId);
    this.setupConnection(conn);
    return conn;
  }

  broadcast(msg) {
    this.connections.forEach(conn => {
      if (conn.open) conn.send(msg);
    });
  }

  send(conn, msg) {
    if (conn.open) conn.send(msg);
  }
}

// --- GESTIÓN DE LA UI Y LOOP ---
document.addEventListener("DOMContentLoaded", () => {
  // Elementos del DOM
  const menuScreen = document.getElementById("menu-screen");
  const lobbyScreen = document.getElementById("lobby-screen");
  const gameScreen = document.getElementById("game-screen");

  const nicknameInput = document.getElementById("nickname-input");
  const targetIdInput = document.getElementById("target-id-input");
  const connectionError = document.getElementById("connection-error");
  const hostBtn = document.getElementById("host-btn");
  const joinBtn = document.getElementById("join-btn");
  const devWorkspaceNotice = document.getElementById("dev-workspace-notice");

  const inviteUrlText = document.getElementById("invite-url-text");
  const copyInviteBtn = document.getElementById("copy-invite-btn");
  const lobbyPlayersTitle = document.getElementById("lobby-players-title");
  const lobbyPlayersList = document.getElementById("lobby-players-list");
  const startMatchBtn = document.getElementById("start-match-btn");
  const waitingHostNotice = document.getElementById("waiting-host-notice");
  const leaveLobbyBtn = document.getElementById("leave-lobby-btn");

  const scoreRed = document.getElementById("score-red");
  const scoreBlue = document.getElementById("score-blue");
  const gameCanvas = document.getElementById("game-canvas");
  const gameRoomIdDisplay = document.getElementById("game-room-id-display");
  const quitGameBtn = document.getElementById("quit-game-btn");

  // Instancias del Motor y Network
  let engine = null;
  let network = null;
  let isHost = false;
  let myPeerId = "";
  let inputs = {}; // Almacena inputs de todos los jugadores
  let localInputs = { up: false, down: false, left: false, right: false, kick: false };
  let currentPlayersLobby = [];

  // Configuración de nombre aleatorio inicial
  nicknameInput.value = 'Jugador ' + Math.floor(100 + Math.random() * 900);

  // Comprobar parámetros URL (?room=)
  const urlParams = new URLSearchParams(window.location.search);
  const roomIdFromUrl = urlParams.get('room') || urlParams.get('host');
  if (roomIdFromUrl) {
    targetIdInput.value = roomIdFromUrl;
  }

  // Detectar si estamos en un workspace privado de dev
  const isDevWorkspace = window.location.hostname.includes('-dev-');
  if (isDevWorkspace) {
    devWorkspaceNotice.classList.remove("hidden");
  }

  // Capturar controles de teclado
  const handleKey = (e, isDown) => {
    if (gameScreen.classList.contains("hidden")) return;
    
    // Prevenir scroll
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
      e.preventDefault();
    }

    switch (e.key.toLowerCase()) {
      case 'arrowup': case 'w': localInputs.up = isDown; break;
      case 'arrowdown': case 's': localInputs.down = isDown; break;
      case 'arrowleft': case 'a': localInputs.left = isDown; break;
      case 'arrowright': case 'd': localInputs.right = isDown; break;
      case ' ': localInputs.kick = isDown; break;
    }
  };

  window.addEventListener('keydown', (e) => handleKey(e, true));
  window.addEventListener('keyup', (e) => handleKey(e, false));

  // --- CONTROL DE VISTAS ---
  const showScreen = (screen) => {
    menuScreen.classList.add("hidden");
    lobbyScreen.classList.add("hidden");
    gameScreen.classList.add("hidden");

    if (screen === 'menu') menuScreen.classList.remove("hidden");
    if (screen === 'lobby') lobbyScreen.classList.remove("hidden");
    if (screen === 'game') gameScreen.classList.remove("hidden");
  };

  // --- SINCRONIZACIÓN DE LOBBY (HOST) ---
  const syncHostLobbyState = () => {
    currentPlayersLobby = engine.players.map(p => ({
      id: p.id,
      name: p.name,
      team: p.team,
      isHost: p.id === myPeerId
    }));
    
    renderLobbyPlayers();

    network.broadcast({
      type: 'WELCOME',
      payload: { players: currentPlayersLobby }
    });
  };

  const renderLobbyPlayers = () => {
    lobbyPlayersTitle.innerText = `Jugadores Unidos (${currentPlayersLobby.length})`;
    lobbyPlayersList.innerHTML = "";

    currentPlayersLobby.forEach((p) => {
      const card = document.createElement("div");
      card.className = `flex items-center justify-between p-3.5 rounded-xl border cursor-pointer select-none transition-all ${
        p.team === 'red' 
          ? 'bg-red-500/5 border-red-500/10 hover:border-red-500/30 glow-red' 
          : 'bg-blue-500/5 border-blue-500/10 hover:border-blue-500/30 glow-blue'
      }`;

      card.innerHTML = `
        <div class="flex items-center gap-2">
          <div class="w-3 h-3 rounded-full ${p.team === 'red' ? 'bg-red-500' : 'bg-blue-500'}"></div>
          <span class="font-semibold truncate max-w-[120px]">${p.name}</span>
          ${p.isHost ? '<span class="text-[8px] uppercase tracking-widest font-mono bg-white/10 px-1 py-0.5 rounded text-gray-400">Host</span>' : ''}
        </div>
        <span class="text-[10px] uppercase font-bold tracking-wider ${p.team === 'red' ? 'text-red-400' : 'text-blue-400'}">
          ${p.team === 'red' ? 'ROJO' : 'AZUL'}
        </span>
      `;

      // Cambiar de equipo al hacer click
      card.addEventListener("click", () => {
        if (isHost) {
          const player = engine.players.find(pl => pl.id === p.id);
          if (player) {
            player.team = player.team === 'red' ? 'blue' : 'red';
            syncHostLobbyState();
          }
        } else if (p.id === myPeerId) {
          // Invitado envía solicitud de cambio de equipo
          if (network.connections[0]) {
            network.send(network.connections[0], {
              type: 'TOGGLE_TEAM'
            });
          }
        }
      });

      lobbyPlayersList.appendChild(card);
    });
  };

  // --- BOTONES / ACCIONES ---

  // Host Game
  hostBtn.addEventListener("click", () => {
    const name = nicknameInput.value.trim();
    if (!name) return;

    isHost = true;
    engine = new GameEngine(true);
    
    network = new NetworkManager(
      (conn, msg) => {
        if (msg.type === 'JOIN') {
          const redCount = engine.players.filter(p => p.team === 'red').length;
          const blueCount = engine.players.filter(p => p.team === 'blue').length;
          const chosenTeam = redCount <= blueCount ? 'red' : 'blue';

          engine.addPlayer(conn.peer, msg.payload.name, chosenTeam);
          syncHostLobbyState();
        } else if (msg.type === 'INPUT') {
          inputs[conn.peer] = msg.payload;
        } else if (msg.type === 'TOGGLE_TEAM') {
          const player = engine.players.find(p => p.id === conn.peer);
          if (player) {
            player.team = player.team === 'red' ? 'blue' : 'red';
            syncHostLobbyState();
          }
        }
      },
      (conn) => {
        console.log("Client connected: " + conn.peer);
      },
      (conn) => {
        engine.removePlayer(conn.peer);
        syncHostLobbyState();
      }
    );

    network.peer.on('open', (id) => {
      myPeerId = id;
      showScreen('lobby');
      
      // Agregar jugador local (Host)
      engine.addPlayer(id, name, 'red');
      currentPlayersLobby = [{ id, name, team: 'red', isHost: true }];
      renderLobbyPlayers();

      // Configurar botones de Host
      startMatchBtn.classList.remove("hidden");
      waitingHostNotice.classList.add("hidden");

      // Set URL
      inviteUrlText.innerText = `${window.location.origin}${window.location.pathname}?room=${id}`;
    });

    network.peer.on('error', (err) => {
      connectionError.classList.remove("hidden");
      connectionError.innerText = "Error initializing P2P match: " + err.message;
    });
  });

  // Join Game
  joinBtn.addEventListener("click", () => {
    const name = nicknameInput.value.trim();
    const targetId = targetIdInput.value.trim();
    if (!name || !targetId) return;

    isHost = false;
    engine = new GameEngine(false);

    network = new NetworkManager(
      (conn, msg) => {
        if (msg.type === 'WELCOME') {
          currentPlayersLobby = msg.payload.players;
          renderLobbyPlayers();
          showScreen('lobby');
        } else if (msg.type === 'STATE') {
          engine.setState(msg.payload);
          scoreRed.innerText = msg.payload.score.red;
          scoreBlue.innerText = msg.payload.score.blue;
          
          if (!lobbyScreen.classList.contains("hidden")) {
            showScreen('game');
            startGameLoop();
          }
        }
      },
      (conn) => {
        network.send(conn, { type: 'JOIN', payload: { name } });
      },
      () => {
        showScreen('menu');
        alert("Disconnected from Host.");
      }
    );

    network.peer.on('open', (id) => {
      myPeerId = id;
      network.connect(targetId);
    });

    network.peer.on('error', (err) => {
      connectionError.classList.remove("hidden");
      connectionError.innerText = "Could not find the game. Check Peer ID.";
    });
  });

  // Copy invite URL
  copyInviteBtn.addEventListener("click", () => {
    navigator.clipboard.writeText(inviteUrlText.innerText);
    const originalText = copyInviteBtn.innerHTML;
    copyInviteBtn.innerHTML = `<i data-lucide="check" class="w-3.5 h-3.5 text-emerald-400"></i> Copied`;
    lucide.createIcons();
    setTimeout(() => {
      copyInviteBtn.innerHTML = originalText;
      lucide.createIcons();
    }, 2000);
  });

  // Start match btn
  startMatchBtn.addEventListener("click", () => {
    showScreen('game');
    startGameLoop();
  });

  // Leave Lobby / Quit Game
  const leaveLobbyAndQuit = () => {
    if (network && network.peer) {
      network.peer.destroy();
    }
    engine = null;
    network = null;
    showScreen('menu');
  };

  leaveLobbyBtn.addEventListener("click", leaveLobbyAndQuit);
  quitGameBtn.addEventListener("click", leaveLobbyAndQuit);

  // --- GAME LOOP ---
  const canvasCtx = gameCanvas.getContext("2d");
  let animationFrameId = null;

  const startGameLoop = () => {
    if (animationFrameId) cancelAnimationFrame(animationFrameId);
    gameRoomIdDisplay.innerText = `Room ID: ${myPeerId.substring(0, 8)}...`;

    const loop = () => {
      if (!engine || !network) return;

      if (isHost) {
        // Enviar inputs locales al Host
        inputs[myPeerId] = localInputs;
        engine.update(inputs);

        // Actualizar scores locales
        scoreRed.innerText = engine.score.red;
        scoreBlue.innerText = engine.score.blue;

        // Broadcast State to Clients
        network.broadcast({
          type: 'STATE',
          payload: {
            players: engine.players.map(p => ({
              id: p.id,
              name: p.name,
              team: p.team,
              pos: p.pos,
              vel: p.vel,
              kicking: p.kicking
            })),
            ball: { pos: engine.ball.pos, vel: engine.ball.vel },
            score: engine.score
          }
        });
      } else {
        // Enviar inputs locales del Guest al Host
        if (network.connections[0]) {
          network.send(network.connections[0], { type: 'INPUT', payload: localInputs });
        }
      }

      // Dibujar Pitch, Jugadores y Balón
      drawPitch(canvasCtx);
      engine.players.forEach(p => drawPlayer(canvasCtx, p));
      drawBall(canvasCtx, engine.ball);

      animationFrameId = requestAnimationFrame(loop);
    };

    animationFrameId = requestAnimationFrame(loop);
  };
});
