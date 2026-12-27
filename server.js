const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const app = express();
const server = http.createServer(app);
const io = new Server(server);
const rooms = new Map();

app.use(express.static("public"));

function cleanRoom(code) { return String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8); }
function snapshot(room) {
  return [...room.players.values()].map(p => ({
    id: p.id, x: p.x, z: p.z, heading: p.heading,
    speed: p.speed, color: p.color, name: p.name, finished: p.finished
  }));
}
io.on("connection", socket => {
  socket.on("createRoom", ({ name }) => {
    let code;
    do { code = Math.random().toString(36).slice(2, 7).toUpperCase(); } while (rooms.has(code));
    const room = { players: new Map(), started: false, created: Date.now() };
    rooms.set(code, room);
    join(socket, code, name, room);
  });
  socket.on("joinRoom", ({ code, name }) => {
    code = cleanRoom(code);
    const room = rooms.get(code);
    if (!room) return socket.emit("notice", "Room nahi mila. Code check karo.");
    if (room.players.size >= 2) return socket.emit("notice", "Room full hai. Naya room banao.");
    join(socket, code, name, room);
  });
  function join(sock, code, name, room) {
    const slot = room.players.size;
    const player = {
      id: sock.id, name: String(name || `Player ${slot+1}`).slice(0, 16),
      x: slot === 0 ? -2 : 2, z: 0, heading: 0, speed: 0,
      color: slot === 0 ? "#22d3ee" : "#fb7185", finished: false
    };
    room.players.set(sock.id, player);
    sock.join(code);
    sock.data.room = code;
    sock.emit("joined", { code, slot, players: snapshot(room), waiting: room.players.size < 2 });
    io.to(code).emit("players", { players: snapshot(room), count: room.players.size });
    if (room.players.size === 2) {
      room.started = true;
      io.to(code).emit("raceStart", { message: "Race shuru!" });
    }
  }
  socket.on("drive", state => {
    const code = socket.data.room, room = rooms.get(code);
    if (!room || !room.players.has(socket.id)) return;
    const p = room.players.get(socket.id);
    p.x = Math.max(-8, Math.min(8, Number(state.x) || 0));
    p.z = Math.max(-5000, Math.min(5000, Number(state.z) || 0));
    p.heading = Number(state.heading) || 0;
    p.speed = Math.max(0, Math.min(1, Number(state.speed) || 0));
    p.finished = !!state.finished;
    socket.to(code).emit("players", { players: snapshot(room), count: room.players.size });
    if ([...room.players.values()].length === 2 && [...room.players.values()].every(x => x.finished)) {
      io.to(code).emit("raceOver", { players: snapshot(room) });
    }
  });
  socket.on("rematch", () => {
    const code = socket.data.room, room = rooms.get(code);
    if (!room) return;
    for (const p of room.players.values()) Object.assign(p, { x: p.id === [...room.players.keys()][0] ? -2 : 2, z: 0, heading: 0, speed: 0, finished: false });
    room.started = true;
    io.to(code).emit("rematchStart", { players: snapshot(room) });
  });
  socket.on("disconnect", () => {
    const code = socket.data.room, room = rooms.get(code);
    if (!room) return;
    room.players.delete(socket.id);
    io.to(code).emit("opponentLeft");
    io.to(code).emit("players", { players: snapshot(room), count: room.players.size });
    if (!room.players.size) rooms.delete(code);
  });
});
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Turbo Rivals running on http://localhost:${PORT}`));