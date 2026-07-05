import { useEffect, useRef, useState } from 'react';
import { Peer, DataConnection } from 'peerjs';
import { GameEngine } from './game/engine';
import { NetworkManager, NetworkMessage } from './game/network';
import { drawPitch, drawPlayer, drawBall } from './game/renderer';
import { CANVAS_WIDTH, CANVAS_HEIGHT } from './game/constants';
import { Trophy, Users, Play, Share2, ArrowLeft, Check, Copy, Laptop, HelpCircle, Gamepad2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface LobbyPlayer {
  id: string;
  name: string;
  team: 'red' | 'blue';
  isHost: boolean;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [gameState, setGameState] = useState<'menu' | 'lobby' | 'playing'>('menu');
  const [isHost, setIsHost] = useState(false);
  const [peerId, setPeerId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [playerName, setPlayerName] = useState(() => {
    return 'Player ' + Math.floor(100 + Math.random() * 900);
  });
  const [score, setScore] = useState({ red: 0, blue: 0 });
  const [lobbyPlayers, setLobbyPlayers] = useState<LobbyPlayer[]>([]);
  const [copied, setCopied] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [connectionError, setConnectionError] = useState('');

  const engineRef = useRef<GameEngine | null>(null);
  const networkRef = useRef<NetworkManager | null>(null);
  const inputsRef = useRef<Record<string, any>>({});
  const localInputsRef = useRef({ up: false, down: false, left: false, right: false, kick: false });

  // Read ?room= or ?host= parameter from URL on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const room = params.get('room') || params.get('host');
    if (room) {
      setTargetId(room);
    }
  }, []);

  // Set up Keyboard Controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (gameState !== 'playing') return;
      
      // Prevent scrolling when using arrow keys
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }

      switch (e.key.toLowerCase()) {
        case 'arrowup': case 'w': localInputsRef.current.up = true; break;
        case 'arrowdown': case 's': localInputsRef.current.down = true; break;
        case 'arrowleft': case 'a': localInputsRef.current.left = true; break;
        case 'arrowright': case 'd': localInputsRef.current.right = true; break;
        case ' ': localInputsRef.current.kick = true; break;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (gameState !== 'playing') return;
      switch (e.key.toLowerCase()) {
        case 'arrowup': case 'w': localInputsRef.current.up = false; break;
        case 'arrowdown': case 's': localInputsRef.current.down = false; break;
        case 'arrowleft': case 'a': localInputsRef.current.left = false; break;
        case 'arrowright': case 'd': localInputsRef.current.right = false; break;
        case ' ': localInputsRef.current.kick = false; break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [gameState]);

  // Sync lobby list for Host
  const syncHostLobbyState = (engine: GameEngine, network: NetworkManager) => {
    const playersList: LobbyPlayer[] = engine.state.players.map(p => ({
      id: p.id,
      name: p.name,
      team: p.team,
      isHost: p.id === network.peer.id
    }));
    setLobbyPlayers(playersList);

    // Broadcast LOBBY state to all connected guests
    network.broadcast({
      type: 'WELCOME', // Re-purposed to broadcast lobby updates
      payload: { players: playersList }
    });
  };

  const startHost = () => {
    if (!playerName.trim()) return;
    setConnecting(true);
    setConnectionError('');
    setIsHost(true);
    
    const engine = new GameEngine(true);
    engineRef.current = engine;

    const network = new NetworkManager(
      (conn, msg) => {
        if (msg.type === 'JOIN') {
          // Assign to team with fewer players
          const redCount = engine.state.players.filter(p => p.team === 'red').length;
          const blueCount = engine.state.players.filter(p => p.team === 'blue').length;
          const chosenTeam = redCount <= blueCount ? 'red' : 'blue';

          engine.addPlayer(conn.peer, msg.payload.name, chosenTeam);
          syncHostLobbyState(engine, network);
        } else if (msg.type === 'INPUT') {
          inputsRef.current[conn.peer] = msg.payload;
        } else if (msg.type === 'STATE' && msg.payload.type === 'TOGGLE_TEAM') {
          const player = engine.state.players.find(p => p.id === conn.peer);
          if (player) {
            player.team = player.team === 'red' ? 'blue' : 'red';
            syncHostLobbyState(engine, network);
          }
        }
      },
      (conn) => {
        console.log('Connected client:', conn.peer);
      },
      (conn) => {
        engine.removePlayer(conn.peer);
        syncHostLobbyState(engine, network);
      }
    );

    network.peer.on('open', (id) => {
      setPeerId(id);
      setConnecting(false);
      setGameState('lobby');
      engine.addPlayer(id, playerName, 'red');
      setLobbyPlayers([{ id, name: playerName, team: 'red', isHost: true }]);
    });

    network.peer.on('error', (err) => {
      setConnecting(false);
      setConnectionError('PeerJS Initialization failed: ' + err.message);
    });

    networkRef.current = network;
  };

  const joinGame = () => {
    if (!playerName.trim() || !targetId.trim()) return;
    setConnecting(true);
    setConnectionError('');
    setIsHost(false);

    const engine = new GameEngine(false);
    engineRef.current = engine;

    const network = new NetworkManager(
      (conn, msg) => {
        if (msg.type === 'STATE') {
          engine.setState(msg.payload);
          setScore(msg.payload.score);
          if (gameState !== 'playing') {
            setGameState('playing');
          }
        } else if (msg.type === 'WELCOME') {
          // Welcome handles lobby player list syncing
          setLobbyPlayers(msg.payload.players);
          if (gameState === 'menu') {
            setGameState('lobby');
          }
        }
      },
      (conn) => {
        setConnecting(false);
        network.send(conn, { type: 'JOIN', payload: { name: playerName } });
      },
      () => {
        setGameState('menu');
        setConnecting(false);
        alert('Disconnected from the match');
      }
    );

    network.peer.on('open', (id) => {
      setPeerId(id);
      network.connect(targetId);
    });

    network.peer.on('error', (err) => {
      setConnecting(false);
      setConnectionError('Could not connect to host. Please verify the ID.');
    });

    networkRef.current = network;
  };

  const toggleTeam = (playerId: string) => {
    if (isHost) {
      const engine = engineRef.current;
      const player = engine?.state.players.find(p => p.id === playerId);
      if (player && engineRef.current && networkRef.current) {
        player.team = player.team === 'red' ? 'blue' : 'red';
        syncHostLobbyState(engineRef.current, networkRef.current);
      }
    } else {
      // Send switch request to Host
      const network = networkRef.current;
      if (network && network.connections[0]) {
        network.send(network.connections[0], {
          type: 'STATE', // Using general state message block to pass team toggle request
          payload: { type: 'TOGGLE_TEAM' }
        });
      }
    }
  };

  const startMatch = () => {
    setGameState('playing');
  };

  const copyInviteLink = () => {
    const inviteUrl = `${window.location.origin}${window.location.pathname}?room=${peerId}`;
    navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Detect if the current page is on the private development workspace domain
  const isDevWorkspace = typeof window !== 'undefined' && window.location.hostname.includes('-dev-');

  useEffect(() => {
    if (gameState !== 'playing') return;

    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;

    const loop = () => {
      const engine = engineRef.current;
      const network = networkRef.current;
      if (!engine || !network) return;

      if (isHost) {
        // Update local inputs
        inputsRef.current[peerId] = localInputsRef.current;
        engine.update(inputsRef.current);
        setScore({ ...engine.state.score });
        
        // Broadcast state
        network.broadcast({
          type: 'STATE',
          payload: {
            players: engine.state.players.map(p => ({
              id: p.id,
              name: p.name,
              team: p.team,
              pos: p.pos,
              vel: p.vel,
              kicking: p.kicking
            })),
            ball: { pos: engine.state.ball.pos, vel: engine.state.ball.vel },
            score: engine.state.score
          }
        });
      } else {
        // Send local inputs to host
        if (network.connections[0]) {
          network.send(network.connections[0], { type: 'INPUT', payload: localInputsRef.current });
        }
      }

      // Render
      drawPitch(ctx);
      engine.state.players.forEach(p => drawPlayer(ctx, p));
      drawBall(ctx, engine.state.ball);

      animationFrameId = requestAnimationFrame(loop);
    };

    animationFrameId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animationFrameId);
  }, [gameState, isHost, peerId]);

  return (
    <div className="min-h-screen bg-[#0e0f12] text-white font-sans selection:bg-blue-500/30 overflow-x-hidden">
      {/* Background radial atmosphere */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_120%,#1a2a1a_0%,transparent_50%)] pointer-events-none" />

      <AnimatePresence mode="wait">
        {gameState === 'menu' && (
          <motion.div 
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="flex flex-col items-center justify-center min-h-screen p-4 relative z-10"
          >
            <div className="mb-10 text-center">
              <div className="inline-flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-3 py-1 rounded-full text-xs font-semibold mb-3 tracking-wider uppercase">
                <Gamepad2 size={14} /> Playable on GitHub Pages
              </div>
              <motion.h1 
                className="text-6xl md:text-8xl font-black tracking-tighter mb-2 bg-gradient-to-b from-white via-gray-100 to-gray-600 bg-clip-text text-transparent drop-shadow-xl"
              >
                HAXBALL JS
              </motion.h1>
              <p className="text-gray-400 font-mono text-xs tracking-widest uppercase">Multiplayer WebRTC P2P Simulator</p>
            </div>

            <div className="w-full max-w-md bg-[#16171b] border border-white/5 rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.8)] p-6 md:p-8 space-y-6 relative overflow-hidden">
              <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-emerald-500/30 to-transparent" />

              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-400 uppercase tracking-wider ml-1">Your Nickname</label>
                <input 
                  type="text" 
                  value={playerName}
                  maxLength={15}
                  onChange={(e) => setPlayerName(e.target.value)}
                  className="w-full bg-[#0e0f12] border border-white/10 rounded-xl px-4 py-3.5 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/50 transition-all font-medium text-lg placeholder:text-gray-600"
                  placeholder="e.g. Messi10"
                />
              </div>

              {connectionError && (
                <div className="bg-red-500/10 border border-red-500/20 text-red-400 px-4 py-3 rounded-xl text-xs font-medium">
                  {connectionError}
                </div>
              )}

              <div className="space-y-4">
                <button 
                  onClick={startHost}
                  disabled={connecting || !playerName.trim()}
                  className="w-full group relative flex items-center justify-between bg-white text-black px-6 py-4 rounded-xl font-bold hover:bg-gray-200 transition-all active:scale-[0.98] disabled:opacity-50"
                >
                  <span className="flex items-center gap-3">
                    <Play size={18} fill="currentColor" />
                    Host New Match
                  </span>
                  <span className="text-xs text-gray-500 font-mono">Create ID</span>
                </button>

                <div className="relative">
                  <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none text-gray-500">
                    <Users size={18} />
                  </div>
                  <input 
                    type="text" 
                    value={targetId}
                    onChange={(e) => setTargetId(e.target.value)}
                    className="w-full bg-[#0e0f12] border border-white/10 rounded-xl pl-12 pr-20 py-4 focus:outline-none focus:border-emerald-500 transition-all font-mono text-sm placeholder:text-gray-600"
                    placeholder="Enter Host Peer ID..."
                  />
                  <button 
                    onClick={joinGame}
                    disabled={connecting || !targetId || !playerName.trim()}
                    className="absolute right-2 top-2 bottom-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 rounded-lg font-bold transition-all text-xs"
                  >
                    {connecting ? '...' : 'Join'}
                  </button>
                </div>
              </div>

              <div className="pt-4 border-t border-white/5 flex items-center justify-between text-xs text-gray-500">
                <span className="flex items-center gap-1.5"><Laptop size={14} /> Pure P2P Connection</span>
                <span className="flex items-center gap-1.5"><HelpCircle size={14} /> Instant lobby setup</span>
              </div>
            </div>
          </motion.div>
        )}

        {gameState === 'lobby' && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center justify-center min-h-screen p-4 relative z-10"
          >
            <div className="bg-[#16171b] border border-white/5 p-8 rounded-3xl shadow-[0_25px_60px_rgba(0,0,0,0.8)] max-w-xl w-full space-y-8 relative">
              <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-blue-500/30 to-transparent" />

              <div className="text-center space-y-2">
                <div className="w-16 h-16 bg-blue-500/10 border border-blue-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Share2 className="text-blue-400" size={26} />
                </div>
                <h2 className="text-3xl font-black tracking-tight">Match Lobby</h2>
                <p className="text-gray-400 text-sm">Send this direct link to play together instantly on GitHub Pages!</p>
              </div>

              {/* Share link box */}
              <div className="space-y-2">
                <label className="text-[10px] uppercase tracking-wider font-bold text-gray-400 ml-1">Direct Invite URL</label>
                <div className="bg-[#0e0f12] p-4 rounded-xl border border-white/10 flex items-center justify-between gap-3 group">
                  <span className="text-emerald-400 font-mono text-xs truncate select-all">
                    {window.location.origin}{window.location.pathname}?room={peerId}
                  </span>
                  <button 
                    onClick={copyInviteLink}
                    className="flex-shrink-0 bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white px-3 py-2 rounded-lg transition-all text-xs font-semibold flex items-center gap-1.5"
                  >
                    {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>

              {/* Dev Workspace Domain Notice */}
              {isDevWorkspace && (
                <div className="bg-amber-500/10 border border-amber-500/20 text-amber-300 p-4 rounded-2xl text-xs space-y-1 text-left relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-1 h-full bg-amber-500" />
                  <p className="font-bold flex items-center gap-1.5">
                    ⚠️ Private Developer Workspace (403 Error)
                  </p>
                  <p className="text-gray-400 leading-relaxed">
                    The URL <span className="font-mono text-amber-200/80">"-dev-"</span> is private to your editor. Other players opening this link will get a <strong>403 Forbidden</strong> error.
                  </p>
                  <p className="text-amber-200/90 font-medium leading-relaxed pt-1">
                    👉 To play together, open the <strong>Shared App URL</strong> (which ends with <span className="font-mono text-emerald-400/90">"-pre-"</span>) by clicking the Share / Public Preview button, or host it publicly on GitHub Pages!
                  </p>
                </div>
              )}

              {/* Lobby Players list with team customization */}
              <div className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-400">Players Joined ({lobbyPlayers.length})</h3>
                  <span className="text-[10px] text-gray-500">Click a card to toggle team</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-48 overflow-y-auto">
                  {lobbyPlayers.map((player) => (
                    <motion.div
                      key={player.id}
                      onClick={() => toggleTeam(player.id)}
                      whileHover={{ scale: 1.02 }}
                      className={`flex items-center justify-between p-3.5 rounded-xl border cursor-pointer select-none transition-all ${
                        player.team === 'red' 
                          ? 'bg-red-500/5 border-red-500/10 hover:border-red-500/30' 
                          : 'bg-blue-500/5 border-blue-500/10 hover:border-blue-500/30'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <div className={`w-3 h-3 rounded-full ${player.team === 'red' ? 'bg-red-500 shadow-[0_0_8px_#ef4444]' : 'bg-blue-500 shadow-[0_0_8px_#3b82f6]'}`} />
                        <span className="font-semibold truncate max-w-[120px]">{player.name}</span>
                        {player.isHost && <span className="text-[8px] uppercase tracking-widest font-mono bg-white/10 px-1 py-0.5 rounded text-gray-400">Host</span>}
                      </div>
                      <span className={`text-[10px] uppercase font-bold tracking-wider ${player.team === 'red' ? 'text-red-400' : 'text-blue-400'}`}>
                        {player.team === 'red' ? 'RED' : 'BLUE'}
                      </span>
                    </motion.div>
                  ))}
                </div>
              </div>

              {/* Control panel based on role */}
              <div className="space-y-3 pt-2">
                {isHost ? (
                  <button 
                    onClick={startMatch}
                    className="w-full bg-emerald-500 hover:bg-emerald-400 text-black py-4 rounded-xl font-bold transition-all active:scale-[0.98] shadow-lg shadow-emerald-500/10"
                  >
                    Start Match Now
                  </button>
                ) : (
                  <div className="bg-[#0e0f12] text-gray-400 p-4 rounded-xl text-xs font-mono text-center border border-white/5">
                    Waiting for host to start the match...
                  </div>
                )}
                
                <button 
                  onClick={() => {
                    networkRef.current?.peer.destroy();
                    setGameState('menu');
                  }}
                  className="w-full bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white py-3.5 rounded-xl font-medium text-sm transition-all"
                >
                  Leave Lobby
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {gameState === 'playing' && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex flex-col items-center justify-center min-h-screen bg-black p-4 relative"
          >
            {/* HUD / Scoreboard */}
            <div className="mb-6 flex items-center gap-12 bg-[#16171b]/90 backdrop-blur-md px-10 py-4 rounded-3xl border border-white/5 shadow-2xl relative">
              <div className="absolute top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-white/10 to-transparent" />
              
              <div className="flex flex-col items-center">
                <span className="text-[10px] uppercase tracking-widest font-black text-red-500 mb-1">Red Team</span>
                <span className="text-4xl font-black font-mono tracking-tight">{score.red}</span>
              </div>
              
              <div className="flex flex-col items-center opacity-30">
                <div className="text-xs font-mono tracking-wider">VS</div>
              </div>

              <div className="flex flex-col items-center">
                <span className="text-[10px] uppercase tracking-widest font-black text-blue-500 mb-1">Blue Team</span>
                <span className="text-4xl font-black font-mono tracking-tight">{score.blue}</span>
              </div>
            </div>

            {/* Canvas wrapper */}
            <div className="relative">
              <canvas 
                ref={canvasRef} 
                width={CANVAS_WIDTH} 
                height={CANVAS_HEIGHT}
                className="rounded-2xl shadow-[0_30px_70px_rgba(0,0,0,0.9)] border-4 border-[#16171b] max-w-full aspect-[8/5]"
              />
              
              <div className="absolute -bottom-10 inset-x-0 flex justify-between px-3 text-[10px] uppercase tracking-widest font-mono text-gray-500">
                <span className="hidden sm:inline">WASD / Arrows to Move • Space to Kick</span>
                <span className="sm:hidden">Swipe controls or tilt support can be requested</span>
                <span>Room ID: {peerId.substring(0, 8)}...</span>
              </div>
            </div>

            <button 
              onClick={() => {
                networkRef.current?.peer.destroy();
                setGameState('menu');
              }}
              className="mt-16 bg-[#16171b] border border-white/5 hover:bg-[#1f2127] text-gray-400 hover:text-white px-5 py-2.5 rounded-xl flex items-center gap-2 text-xs font-bold transition-all shadow-md"
            >
              <ArrowLeft size={14} /> Quit to Menu
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

