const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');
const { spawnSync } = require('child_process');
const discordNotify = require('./discord-notify');
require('dotenv').config();

process.on('uncaughtException', (err) => {
  console.error('[FATAL] uncaughtException:', err.stack);
});
process.on('unhandledRejection', (reason) => {
  console.error('[FATAL] unhandledRejection:', reason);
});
const TetrisPCFinder = require('../tetris-pc-finder.js');
const AllSpinSearch = require('../allspin-search.js');
const { PuyoBot, bind: bindPuyoBot } = require('./puyo-bot.js');
const cc2Weights = require('./cc2-weights');
const { MISSION_DEFS } = require('../public/missions.js');

// ── Cold Clear 2 bot engine (native cc2-loadtest) ───────────────────
// cc2-loadtest の ColdClear2Bot（TBP/native バイナリ）をボット毎に起動する。
// weights（B2B/combo/Tスピン/ライン消去の重要度）は cc2-weights.js が
// native の -c config として渡す。
const { NativeCC2Engine } = require('./cc2-native');

// CC2(TBP) のピースセル定義（viewer の PIECE_CELLS と同一）。y は上向き。
const CC2_PIECE_CELLS = {
  I: [[-1,0],[0,0],[1,0],[2,0]],
  O: [[0,0],[1,0],[0,1],[1,1]],
  T: [[-1,0],[0,0],[1,0],[0,1]],
  L: [[-1,0],[0,0],[1,0],[1,1]],
  J: [[-1,0],[0,0],[1,0],[-1,1]],
  S: [[-1,0],[0,0],[0,1],[1,1]],
  Z: [[-1,1],[0,1],[0,0],[1,0]],
};
const CC2_PIECE_LETTERS = new Set(Object.keys(CC2_PIECE_CELLS));
function cc2RotateCell(x, y, orientation) {
  switch (orientation) {
    case 'north': return [x, y];
    case 'east': return [y, -x];
    case 'south': return [-x, -y];
    case 'west': return [-y, x];
    default: return null;
  }
}

// ── CLI flags ──────────────────────────────────────────────────────
// Usage: npm start -- --ai          (enable training data recording)
//        npm start -- --ai --port 4000
const argv = process.argv.slice(2);
const AI_MODE = argv.includes('--ai');
const PORT_ARG = (() => { const i = argv.indexOf('--port'); return i >= 0 ? parseInt(argv[i+1]) : null; })();

if (AI_MODE) {
  console.log('🤖 AI MODE ENABLED — match data will be recorded to ./training_data/');
  const dataDir = path.join(__dirname, '../training_data');
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
}

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
app.use(express.static(path.join(__dirname, '../public')));
app.use('/background', express.static(path.join(__dirname, '../background')));
app.use('/depth', express.static(path.join(__dirname, '../depth')));

// ── Training data helpers ─────────────────────────────────────────
const trainingDataDir = path.join(__dirname, '../training_data');

// Active recording sessions: roomId -> { matchId, players: {id: {frames:[], name}} }
const recordingSessions = {};

function startRecording(roomId, players) {
  // Always ensure training_data dir exists when recording is requested
  if (!fs.existsSync(trainingDataDir)) {
    try { fs.mkdirSync(trainingDataDir, { recursive: true }); } catch(e) {}
  }
  const matchId = `match_${Date.now()}_${roomId}`;
  recordingSessions[roomId] = {
    matchId,
    players: {},
    startTime: Date.now()
  };
  for (const p of players) {
    recordingSessions[roomId].players[p.id] = { name: p.name, frames: [] };
  }
  console.log(`[AI] Recording started: ${matchId}`);
}

function recordPlacement(roomId, playerId, frameData) {
  const session = recordingSessions[roomId];
  if (!session || !session.players[playerId]) return;
  session.players[playerId].frames.push(frameData);
}

function stopRecording(roomId, result) {
  const session = recordingSessions[roomId];
  if (!session) return;
  delete recordingSessions[roomId];

  const outPath = path.join(trainingDataDir, `${session.matchId}.json`);
  const out = {
    matchId: session.matchId,
    startTime: session.startTime,
    endTime: Date.now(),
    result,
    players: {}
  };
  for (const [pid, pdata] of Object.entries(session.players)) {
    out.players[pid] = { name: pdata.name, frames: pdata.frames };
  }
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log(`[AI] Saved: ${outPath} (${Object.values(out.players).reduce((s,p)=>s+p.frames.length,0)} frames)`);
}

// ══════════════════════════════════════════════════════════════════
// ── QUICK PLAY (クイックプレイ・登山モード) ──────────────────────
// ══════════════════════════════════════════════════════════════════
const quickplayDataDir = path.join(__dirname, '../quickplay_data');

// クライムレベル1〜11の色
const QP_CLIMB_COLORS = ['#06d6a0','#7ef7c0','#ffbe0b','#ff9f1c','#ff5e00','#ff2e63','#ff006e','#e600ff','#8a2be2','#00f5ff','#ffffff'];
function qpLevelColor(level){ const l=Math.max(1,Math.min(11,level|0)); return QP_CLIMB_COLORS[l-1]; }

function qpIsQuickRoom(room){ return !!(room && room.quickPlayMode); }
function qpIsRankedRoom(room){ return !!(room && room.rankedMode); }

const GAME_COUNTDOWN_MS = 3700;

// ── DUO MODE (ペア登頂) ────────────────────────────────────────────
// duo: 自分＋companion bot がチーム。攻撃は floor(x/2)（x>0 のとき最小1）。
function qpIsDuo(room){ return qpIsQuickRoom(room) && !!(room.roomSettings && room.roomSettings.duoOn); }
function qpIsDuoHard(room){ return qpIsDuo(room) && !!(room.roomSettings && room.roomSettings.duoHard); }
function qpHardDuoFrozen(room){
  if (!qpIsDuoHard(room)) return false;
  const comp = qpGetCompanion(room);
  const members = comp ? [...room.players, comp] : room.players.slice();
  return members.some(m => !m.alive);
}
// hard duoの凍結はduoメンバー（人間ペア/companion）だけに適用する。
// プールのボットは独立して登り続ける（人間が落ちてもmが止まらない）。
function qpHardDuoFrozenFor(room, p){
  if (!qpHardDuoFrozen(room)) return false;
  return qpIsDuoMember(room, p);
}
// duo: メンバーの火力を半分にする（切り上げ。1→1）。最後に適用する。
function qpDuoAttack(room, x){ if (x <= 0) return x; if (qpIsDuoHard(room)) return Math.floor(x / 2); if (qpIsDuo(room)) return Math.ceil(x / 2); return x; }
// 確率的丸め: 1.25→25%で2・75%で1 / 1.85→85%で2・15%で1（倍率の端数を期待値が保存されるように丸める）
function stochasticRound(x){
  const f = Math.floor(x);
  const frac = x - f;
  if (frac <= 0) return f;
  return f + (Math.random() < frac ? 1 : 0);
}
// duoの相方companion bot（いなければnull）
function qpGetCompanion(room){ return (room && room.bots || []).find(b => b._qpCompanion) || null; }
// duoメンバー（人間 or companion）か？
function qpIsDuoMember(room, p){ return !!(p && qpIsDuo(room) && (!p.isBot || p._qpCompanion)); }
// プレイヤーのMOD/モード設定の影響を受けないQPプールのボット（duo相方は除外）
function qpIsNeutralBot(room, p){ return !!(qpIsQuickRoom(room) && p && p.isBot && !p._qpCompanion); }
function qpIsNeutralBotId(room, id){ return !!(qpIsQuickRoom(room) && id && room.bots && room.bots.some(b => b.id === id && !b._qpCompanion)); }
// duo: ホストのMOD/モード設定を相方companionへ自動適用する。
// モードが違う場合はcompanionを作り直す（ホストがpuyoならPuyoBot、tetrisならCC bot）。
function qpSyncCompanionFromHost(room){
  try{
    if(!room||!qpIsDuo(room))return false;
    const host=room.host;
    const hostMode=(room.playerModes&&room.playerModes[host])||'tetris';
    const wantPuyo=hostMode==='puyo';
    let comp=qpGetCompanion(room);
    const compIsPuyo=!!(comp&&(comp.botType==='puyo'||comp.botType==='puyo_old'));
    if(comp&&(compIsPuyo===wantPuyo)){
      // クラスは一致: 作り直し不要
    }else{
      if(comp){try{if(typeof comp.stopAutonomous==='function')comp.stopAutonomous();}catch(e){} room.bots=(room.bots||[]).filter(b=>b!==comp);}
      const bag=new Bag(room.bagSeed);
      const pps=Math.max(0.5,Math.min(20,parseFloat((room.roomSettings&&room.roomSettings.companionPps)||3.0)));
      if(wantPuyo){
        comp=new PuyoBot(makeBotId(),'🧊CC-3.0(puyo)',5,room._rid,bag,null,'puyo',pps);
      }else{
        comp=new BotPlayer(makeBotId(),'🧊CC-3.0',5,room._rid,bag,null,'coldclear',pps);
      }
      comp._qpCompanion=true;
      room.bots.push(comp);
      const qp=qpEnsureState(room);
      if(qp.players&&!qp.players[comp.id])qp.players[comp.id]=qpInitState();
      if(typeof comp.startAutonomous==='function')comp.startAutonomous(200);
    }
    // MOD同期（ホストの選択を相方へ）
    const hostMods=(room.playerModLists&&room.playerModLists[host])||(room.playerMods&&room.playerMods[host]?[room.playerMods[host]]:null);
    if(Array.isArray(hostMods)&&hostMods.length){
      const l=setModList(room,comp.id,hostMods);
      comp.mod=l[0]||'none';
      comp.mods=l;
    }
    // モード同期
    if(!room.playerModes)room.playerModes={};
    room.playerModes[comp.id]=wantPuyo?'puyo':'tetris';
    return true;
  }catch(e){console.error('[qpSyncCompanion]',e&&e.message);return false;}
}
// duoメンバーの相方を返す（人間ペア優先、なければcompanion）
function qpHasHumanPair(room){ return !!(room && room._qpPartner && Object.keys(room._qpPartner).length >= 2); }
function qpGetHumanPartner(room, id){
  if (!room || !room._qpPartner || !room._qpPartner[id]) return null;
  return (room.players || []).find(h => h.id === room._qpPartner[id]) || null;
}
function qpSetHumanPartner(room, a, b){
  if (!room) return;
  room._qpPartner = { [a]: b, [b]: a };
}
function qpClearHumanPartner(room, id){
  if (!room || !room._qpPartner) return;
  const a = room._qpPartner[id];
  if (a) delete room._qpPartner[a];
  delete room._qpPartner[id];
  if (!Object.keys(room._qpPartner).length) delete room._qpPartner;
}
function qpRemoveCompanion(room){
  const comp = qpGetCompanion(room);
  if (!comp) return;
  if (comp.stop) { try { comp.stop(); } catch(e){} }
  room.bots = room.bots.filter(b => b.id !== comp.id);
  if (room.qp && room.qp.players) delete room.qp.players[comp.id];
}
function qpGetPartner(room, id){
  const p = allPlayers(room).find(x => x.id === id);
  if (!p || !qpIsDuo(room)) return null;
  const humanPartner = qpGetHumanPartner(room, id);
  if (humanPartner) return humanPartner;
  if (p.isBot && p._qpCompanion) return room.players.find(h => h.id !== id && h.alive) || room.players[0] || null;
  if (!p.isBot) return qpGetCompanion(room);
  return null;
}
// チーム判定: duoでは人間ペアまたは人間+companionのみ同チーム。それ以外は全員が敵。
function qpIsTeammate(room, a, b){
  if (!room || !a || !b || a.id === b.id) return false;
  if (!qpIsDuo(room)) return false;
  if (room._qpPartner && room._qpPartner[a.id] === b.id) return true;
  const aComp = !!(a.isBot && a._qpCompanion), bComp = !!(b.isBot && b._qpCompanion);
  return (aComp && !b.isBot) || (bComp && !a.isBot);
}

// ── クイックプレイの録画（リプレイボット用） ────────────────────
// roomId -> { startTime, seed, players: { id: { name, frames, lines } } }
const qpRecordingSessions = {};
function qpFrameKey(f){
  const p=f&&f.placedPiece;
  if(!p)return '';
  return `${p.type}:${p.rotation}:${p.x}:${p.y}`;
}
function qpNormalizeFrames(frames){
  const out=[];
  for(const f of frames||[]){
    if(!f||!f.placedPiece)continue;
    const key=qpFrameKey(f);
    const prev=out[out.length-1];
    if(prev&&qpFrameKey(prev)===key){
      prev.linesCleared=Math.max(prev.linesCleared||0,f.linesCleared||0);
      prev.timestamp=f.timestamp;
      prev.holdPiece=f.holdPiece||prev.holdPiece;
      continue;
    }
    out.push({timestamp:f.timestamp,placedPiece:f.placedPiece,holdPiece:f.holdPiece||null,linesCleared:f.linesCleared||0});
  }
  return out;
}
function qpStartRecording(roomId) {
  const room = rooms[roomId]; if (!room) return;
  if (!fs.existsSync(quickplayDataDir)) { try { fs.mkdirSync(quickplayDataDir, { recursive: true }); } catch(e){} }
  const players = {};
  for (const p of room.players) players[p.id] = { name: p.name, frames: [], lines: 0 };
  qpRecordingSessions[roomId] = { startTime: Date.now(), seed: room.bagSeed || 0, players };
  console.log(`[QP] recording started (room ${roomId})`);
}
function qpRecordPlacement(roomId, playerId, frame) {
  const s = qpRecordingSessions[roomId];
  if (!s || !s.players || !s.players[playerId]) return;
  const pd = s.players[playerId];
  const next = {
    timestamp: Date.now() - s.startTime,
    placedPiece: frame.placedPiece,
    holdPiece: frame.holdPiece || null,
    linesCleared: frame.linesCleared || 0
  };
  const last = pd.frames[pd.frames.length - 1];
  if (last && qpFrameKey(last) === qpFrameKey(next)) {
    const before = last.linesCleared || 0;
    last.linesCleared = Math.max(before, next.linesCleared || 0);
    last.timestamp = next.timestamp;
    last.holdPiece = next.holdPiece || last.holdPiece;
    pd.lines += last.linesCleared - before;
    return;
  }
  pd.frames.push(next);
  pd.lines += (next.linesCleared || 0);
}
function qpStopRecording(roomId) {
  const s = qpRecordingSessions[roomId];
  if (!s) return;
  delete qpRecordingSessions[roomId];
  const endTime = Date.now();
  const room = rooms[roomId];
  const qp = room && room.qp;
  for (const [pid, pd] of Object.entries(s.players)) {
    const durMin = Math.max(0.01, (endTime - s.startTime) / 60000);
    const apm = Math.round(pd.lines / durMin * 10) / 10;
    const pps = Math.round(pd.frames.length / (durMin * 60) * 100) / 100;
    const st = qp && qp.players && qp.players[pid];
    const play = {
      recordedAt: s.startTime,
      seed: s.seed,
      name: pd.name,
      durationMs: endTime - s.startTime,
      apm, pps,
      lines: pd.lines,
      finalM: Math.round((st ? st.m : 0) * 10) / 10,
      frames: pd.frames
    };
    qpSavePlay(pd.name, play);
  }
}
function qpSavePlay(playerName, play) {
  const file = path.join(quickplayDataDir, `plays_${playerName}.json`);
  let arr = [];
  try { arr = JSON.parse(fs.readFileSync(file, 'utf8')); if (!Array.isArray(arr)) arr = []; } catch(e){ arr = []; }
  arr = arr.filter(p => p && Array.isArray(p.frames) && p.frames.length >= 5);
  arr.push(play);
  if (arr.length > 50) arr = arr.slice(arr.length - 50);
  try { fs.writeFileSync(file, JSON.stringify(arr, null, 2)); } catch(e){ console.warn('[QP] save play failed:', e.message); }
}
function qpLoadPlays(playerName) {
  const file = path.join(quickplayDataDir, `plays_${playerName}.json`);
  try {
    const d = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Array.isArray(d)) return [];
    return d.map(p => {
      if (!p || !Array.isArray(p.frames)) return null;
      const frames = qpNormalizeFrames(p.frames);
      if (frames.length < 5) return null;
      const lines = frames.reduce((s,f) => s + (f.linesCleared || 0), 0);
      const durMin = Math.max(0.01, (p.durationMs || 60000) / 60000);
      return {
        ...p,
        frames,
        lines,
        pps: Math.round(frames.length / (durMin * 60) * 100) / 100,
        apm: Math.round(lines / durMin * 10) / 10
      };
    }).filter(Boolean);
  } catch(e){ return []; }
}

// ── ユーザー名ごとの設定（サーバー保存） ────────────────────────
const userSettingsDir = path.join(__dirname, '../user_settings');
function userSettingsFile(name){
  const safe = String(name || 'PLAYER').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64);
  return path.join(userSettingsDir, `settings_${safe}.json`);
}
function loadUserSettings(name){
  try{
    if(!fs.existsSync(userSettingsDir))fs.mkdirSync(userSettingsDir,{recursive:true});
    return JSON.parse(fs.readFileSync(userSettingsFile(name),'utf8'));
  }catch(e){ return null; }
}
function saveUserSettings(name, data){
  try{
    if(!fs.existsSync(userSettingsDir))fs.mkdirSync(userSettingsDir,{recursive:true});
    fs.writeFileSync(userSettingsFile(name), JSON.stringify(data));
  }catch(e){ console.warn('[user_settings] save failed:', e.message); }
}

const RANK_TABLE = [
  {rank:'D',  targetTR:0,     actualTR:0,       apm:6.88,  pps:0.71, vs:14.13, points:3},
  {rank:'D+', targetTR:800,   actualTR:399.19,  apm:9.35,  pps:0.79, vs:19.37, points:3},
  {rank:'C-', targetTR:1300,  actualTR:997.68,  apm:10.73, pps:0.82, vs:22.17, points:3},
  {rank:'C',  targetTR:2000,  actualTR:1899.47, apm:12.87, pps:0.88, vs:26.87, points:3},
  {rank:'C+', targetTR:3000,  actualTR:2828.61, apm:14.73, pps:0.95, vs:31.09, points:3},
  {rank:'B-', targetTR:4200,  actualTR:3900.89, apm:16.86, pps:1.00, vs:35.84, points:3},
  {rank:'B',  targetTR:5700,  actualTR:5340.23, apm:19.45, pps:1.07, vs:41.47, points:3},
  {rank:'B+', targetTR:7400,  actualTR:6982.60, apm:21.91, pps:1.13, vs:46.94, points:3},
  {rank:'A-', targetTR:9000,  actualTR:8674.02, apm:25.10, pps:1.20, vs:53.74, points:3},
  {rank:'A',  targetTR:10500, actualTR:10326.55,apm:28.72, pps:1.27, vs:61.49, points:3},
  {rank:'A+', targetTR:12000, actualTR:11951.14,apm:33.57, pps:1.37, vs:71.87, points:3},
  {rank:'S-', targetTR:13800, actualTR:13772.62,apm:39.67, pps:1.47, vs:84.63, points:5},
  {rank:'S',  targetTR:15200, actualTR:15216.24,apm:47.05, pps:1.60, vs:99.60, points:5},
  {rank:'S+', targetTR:16500, actualTR:16617.07,apm:57.13, pps:1.75, vs:120.20,points:5},
  {rank:'SS', targetTR:18000, actualTR:18294.19,apm:72.75, pps:1.98, vs:151.25,points:5},
  {rank:'U',  targetTR:20000, actualTR:20489.16,apm:98.94, pps:2.36, vs:203.40,points:7},
  {rank:'X',  targetTR:22500, actualTR:22947.78,apm:139.69,pps:2.94, vs:283.48,points:7},
  {rank:'X+', targetTR:24000, actualTR:24209.98,apm:184.10,pps:3.49, vs:366.75,points:7}
];
const rankDataDir = path.join(__dirname, '../rank_data');

// ── QP mランキング（MOD/モード別: warlock/allspin/laststand/expertmode/dropmode/normal） ──
const qpRankDir = rankDataDir;
const qpRankFile = path.join(qpRankDir, 'qp_m_ranking.json');
const QP_RANK_CATS = ['fourwide','warlock','allspin','laststand','expertmode','dropmode','normal'];
function qpRankLoad(){
  try{
    const raw=JSON.parse(fs.readFileSync(qpRankFile,'utf8'));
    const out={};
    for(const cat of QP_RANK_CATS){
      out[cat]=Array.isArray(raw&&raw[cat])?raw[cat].filter(e=>e&&typeof e.name==='string'&&Number.isFinite(e.m)).slice(0,50):[];
    }
    return out;
  }catch(e){ const out={}; QP_RANK_CATS.forEach(cat=>out[cat]=[]); return out; }
}
function qpRankSave(data){
  try{
    if(!fs.existsSync(qpRankDir))fs.mkdirSync(qpRankDir,{recursive:true});
    const out={};
    for(const cat of QP_RANK_CATS){ out[cat]=(data&&data[cat]||[]).slice(0,50); }
    fs.writeFileSync(qpRankFile,JSON.stringify(out));
  }catch(e){}
}
function qpRankCategory(room, id){
  try{
    if ((room.roomSettings && room.roomSettings.fourWideMode) || room.fourWideMode) return 'fourwide'; // 4wideは別カテゴリ // 4wideは別カテゴリ
    if (hasMod(room,id,'warlock')) return 'warlock';
    if (hasMod(room,id,'allspin')) return 'allspin';
    if (hasMod(room,id,'laststand')) return 'laststand';
    const rs=room.roomSettings||{};
    if (rs.expertMode) return 'expertmode';
    if (rs.dropMode || qpDropActive(room, allPlayers(room).find(p=>p.id===id)||{})) return 'dropmode';
  }catch(e){}
  return 'normal';
}
function qpRankRecord(room, id){
  try{
    const p=allPlayers(room).find(x=>x.id===id);
    if(!p||p.isBot)return;
    const qp=qpEnsureState(room);
    const st=qp.useGauge?qpUseGauge(room,p):qp.players[id];
    if(!st||!Number.isFinite(st.m))return;
    const cat=qpRankCategory(room,id);
    const data=qpRankLoad();
    const name=p.name||'PLAYER';
    // 同一プレイヤーの同一カテゴリ記録は最高mのみ保持
    const list=data[cat];
    const mine=list.find(e=>e.name===name);
    if(mine){ if(st.m>mine.m){ mine.m=Math.round(st.m*10)/10; mine.date=Date.now(); } }
    else list.push({name,m:Math.round(st.m*10)/10,date:Date.now()});
    list.sort((a,b)=>b.m-a.m);
    data[cat]=list.slice(0,50);
    qpRankSave(data);
    io.to(room._rid).emit('qp_ranking',{ranking:qpRankTop(data)});
  }catch(e){}
}
function qpRankTop(data,per){
  per=per||5;
  const out={};
  for(const cat of QP_RANK_CATS){ out[cat]=(data&&data[cat]||[]).slice(0,per); }
  return out;
}
function qpRankBroadcast(roomId){
  try{ io.to(roomId).emit('qp_ranking',{ranking:qpRankTop(qpRankLoad())}); }catch(e){}
}
function rankDataFile(name){
  const safe = String(name || 'PLAYER').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64);
  return path.join(rankDataDir, `rank_${safe}.json`);
}
function rankForTR(tr){
  const value = Number.isFinite(Number(tr)) ? Number(tr) : 0;
  let idx = 0;
  for (let i = 0; i < RANK_TABLE.length; i++) if (value >= RANK_TABLE[i].targetTR) idx = i;
  return Object.assign({}, RANK_TABLE[idx], {index:idx, next:RANK_TABLE[idx+1] || null});
}
function rankTRToM(tr){
  const value = Number.isFinite(Number(tr)) ? Number(tr) : 0;
  return Math.max(0, Math.min(1000, Math.round(value / 24)));
}
const RANK_BOT_VS_PER_PPS = Number(process.env.RANK_BOT_VS_PER_PPS) || 50;
function rankBotSpec(tr){
  const info = rankForTR(tr);
  const next = info.next;
  const span = next ? Math.max(1, next.targetTR - info.targetTR) : 1;
  const t = next ? (tr - info.actualTR) / span : 0;
  const scale = Math.max(1, Math.min(1.05, 1 + t));
  const targetVs = info.vs * scale;
  const targetApm = info.apm * scale;
  const rankPps = Math.max(0.05, Math.min(4.0, targetVs / RANK_BOT_VS_PER_PPS));
  return {
    tr, rank:info.rank, points:info.points, level:5, kind:'coldclear',
    botPps:rankPps, rankPps, targetVs, targetApm
  };
}
function rankedBotTRs(){
  const out = [];
  for (let i = 0; i < 30; i++) out.push(Math.round((i / 29) * 24000));
  return out;
}
function rankCreateOpponent(room, playerTR, internalRate){
  const rate = Math.max(0, Math.min(1500, Number(internalRate) || 0));
  const lower = 200 + rate * 3;
  const upper = 200 + rate * 5;
  let pool = rankedBotTRs().filter(cur => cur >= playerTR - lower && cur <= playerTR + upper);
  if (!pool.length) {
    pool = rankedBotTRs().sort((a,b) => Math.abs(a - playerTR) - Math.abs(b - playerTR)).slice(0, 5);
  }
  const candidates = pool;
  const tr = candidates[Math.floor(Math.random() * candidates.length)];
  const key = `BOT_${rankForTR(tr).rank}`;
  const saved = ensureRankBotData(key, tr);
  const spec = rankBotSpec(saved.tr);
  spec.name = `🏆${spec.rank}`;
  const bot = new BotPlayer(makeBotId(), spec.name, spec.level, room._rid, new Bag(room.bagSeed), null, spec.kind, spec.botPps);
  bot._rankBotKey = key;
  bot._rankSpec = spec;
  bot._rankTR = saved.tr;
  bot.targetVs = spec.targetVs;
  bot.startStatsTimer();
  return bot;
}
function loadRankData(name){
  const data = {name, tr:2000, internalRate:100, matches:0, wins:0, losses:0, history:[]};
  try{
    if(!fs.existsSync(rankDataDir))fs.mkdirSync(rankDataDir,{recursive:true});
    const raw = JSON.parse(fs.readFileSync(rankDataFile(name),'utf8'));
    for (const key of ['tr','internalRate','matches','wins','losses']) {
      const n = Number(raw && raw[key]);
      if (Number.isFinite(n)) data[key] = n;
    }
    if (raw && typeof raw.name === 'string' && raw.name) data.name = raw.name;
    if (raw && Array.isArray(raw.history)) data.history = raw.history.filter(h => h && typeof h === 'object').slice(-5);
  }catch(e){}
  data.tr = Math.max(0, data.tr);
  data.internalRate = Math.max(0, Math.min(1500, data.internalRate));
  return data;
}
function saveRankData(name, data){
  try{
    if(!fs.existsSync(rankDataDir))fs.mkdirSync(rankDataDir,{recursive:true});
    fs.writeFileSync(rankDataFile(name), JSON.stringify(data));
  }catch(e){ console.warn('[rank_data] save failed:', e.message); }
}
function rankHistorySummary(history){
  const recent = (Array.isArray(history) ? history : []).filter(h => h && typeof h === 'object').slice(-5);
  if (!recent.length) return {count:0, vs:0, pps:0, apm:0};
  const avg = key => recent.reduce((sum, h) => sum + (Number(h[key]) || 0), 0) / recent.length;
  return {count:recent.length, vs:avg('vs'), pps:avg('pps'), apm:avg('apm')};
}
function listRankData(){
  let files = [];
  try {
    if (!fs.existsSync(rankDataDir)) fs.mkdirSync(rankDataDir, {recursive:true});
    files = fs.readdirSync(rankDataDir);
  } catch(e) { return []; }
  const entries = [];
  for (const file of files) {
    const match = /^rank_(.+)\.json$/.exec(file);
    if (!match || match[1].startsWith('BOT_')) continue;
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(rankDataDir, file), 'utf8'));
      if (!raw || typeof raw !== 'object') continue;
      const name = (typeof raw.name === 'string' && raw.name) ? raw.name : match[1];
      const tr = Math.max(0, Number(raw.tr) || 0);
      entries.push({
        name,
        tr,
        rank: rankForTR(tr).rank,
        matches: Math.max(0, Number(raw.matches) || 0),
        wins: Math.max(0, Number(raw.wins) || 0),
        losses: Math.max(0, Number(raw.losses) || 0),
        recent: rankHistorySummary(raw.history)
      });
    } catch(e){}
  }
  entries.sort((a,b) => b.tr - a.tr || b.matches - a.matches || a.name.localeCompare(b.name));
  return entries;
}
function ensureRankBotData(key, tr){
  const data = loadRankData(key);
  if (data.matches === 0) {
    data.tr = Math.max(0, tr);
    data.internalRate = Math.max(0, Math.min(1500, Math.round(tr / 10)));
    saveRankData(key, data);
  }
  return data;
}
function applyRankAbandon(name){
  const before = loadRankData(name);
  const after = Object.assign({}, before);
  after.name = name;
  after.tr = Math.max(0, before.tr - 200);
  after.matches = before.matches + 1;
  after.losses = before.losses + 1;
  saveRankData(name, after);
  return {before, after, delta:after.tr - before.tr, rank:rankForTR(after.tr).rank};
}
function penalizeRankedLeave(room, player){
  if (!qpIsRankedRoom(room) || !player || !room.pointMatch || room.rankResultApplied) return null;
  room.rankResultApplied = true;
  const result = applyRankAbandon(player.name);
  io.to(room._rid).emit('ranked_abandon', result);
  return result;
}
function applyRankResult(name, won, opponentTR, matchInfo){
  const before = loadRankData(name);
  const opponent = Number(opponentTR) || 0;
  const expected = 1 / (1 + Math.pow(10, (opponent - before.tr) / 400));
  const info = matchInfo || {};
  const scoreFor = Math.max(0, Number(info.scoreFor) || 0);
  const scoreAgainst = Math.max(0, Number(info.scoreAgainst) || 0);
  const target = Math.max(1, Number(info.target) || 3);
  const margin = won ? scoreFor - scoreAgainst : scoreAgainst - scoreFor;
  const dominance = Math.max(0, Math.min(1, (margin - 1) / 2));
  const series = Math.min(1, (won ? scoreFor : scoreAgainst) / target);
  const pressure = won ? 1.25 - expected * 0.5 : 0.75 + expected * 0.5;
  const trGapBonus = won ? Math.min(300, Math.max(0, opponent - before.tr) / 12) : 0;
  const raw = won
    ? (100 + before.internalRate * 0.9) * pressure + dominance * 300 + series * 80 + trGapBonus
    : -(100 + before.internalRate) * pressure * (0.75 + dominance * 0.5);
  const delta = Math.round(Math.max(won ? 100 : -2000, Math.min(won ? 2000 : -100, raw)));
  const after = Object.assign({}, before);
  after.name = name;
  after.tr = Math.max(0, before.tr + delta);
  const rateGain = Math.round((won ? 1 : -1) * (10 + dominance * 160));
  after.internalRate = Math.max(0, Math.min(1500, before.internalRate + rateGain));
  after.matches = before.matches + 1;
  if (won) after.wins = before.wins + 1; else after.losses = before.losses + 1;
  if (info.stats) {
    const stats = info.stats;
    after.history = [...(Array.isArray(before.history) ? before.history : []), {
      timestamp: Date.now(),
      vs: Math.max(0, Number(stats.vs) || 0),
      pps: Math.max(0, Number(stats.pps) || 0),
      apm: Math.max(0, Number(stats.apm) || 0),
      tr: after.tr,
      rank: rankForTR(after.tr).rank,
      won: !!won
    }].slice(-5);
  }
  saveRankData(name, after);
  return {before, after, expected, delta, rank:rankForTR(after.tr).rank, scoreFor, scoreAgainst, target};
}

// ── クライム状態 ─────────────────────────────────────────────────
function qpInitState(){ return { m: 0, climbLevel: 1, climbXp: 0, targetId: null, mFromLines: 0, mFromLinesOwn: 0, mLinesTotal: 0, lastXpGain: 0, xpEarnedThisLevel: false, xpDecayPauseUntil: 0, dropPenalty: 0, leaderWin: 0, leaderLastSend: 0, leaderFxUntil: 0, leaderKeepMark: 0, leaderWhiteMark: 0, levelVisitCount: {} }; }

const QP_MISSION_GOALS = [
  [{letter:'F',count:1}],
  [{letter:'F',count:2}],
  [{letter:'F',count:3}],
  [{letter:'F',count:2},{letter:'E',count:1}],
  [{letter:'F',count:1},{letter:'E',count:2}],
  [{letter:'E',count:3}],
  [{letter:'E',count:2},{letter:'D',count:1}],
  [{letter:'E',count:1},{letter:'D',count:2}],
  [{letter:'D',count:3}],
  [{letter:'D',count:2},{letter:'C',count:1}],
  [{letter:'D',count:1},{letter:'C',count:2}],
  [{letter:'C',count:3}],
  [{letter:'C',count:2},{letter:'B',count:1}],
  [{letter:'C',count:1},{letter:'B',count:2}],
  [{letter:'B',count:3}],
  [{letter:'B',count:2},{letter:'A',count:1}],
  [{letter:'A',count:1},{letter:'B',count:1},{letter:'A',count:1}]
];
function qpMissionRanks(level){
  const idx = Math.max(1, level|0) - 1;
  return QP_MISSION_GOALS[Math.min(idx, QP_MISSION_GOALS.length - 1)].flatMap(g => Array.from({length:g.count},()=>g.letter));
}
function qpMissionSlots(level){
  const used = new Set();
  return qpMissionRanks(level).map(rank => {
    const pool = MISSION_DEFS.filter(m => m.rank === rank && !used.has(m.id));
    const fallback = MISSION_DEFS.filter(m => m.rank === rank);
    const pick = (pool.length ? pool : fallback)[Math.floor(Math.random() * (pool.length || fallback.length))] || MISSION_DEFS[0];
    used.add(pick.id);
    return { id:pick.id, rank:pick.rank, text:pick.text, done:false };
  });
}
function qpMissionReviveActive(room, deadId){
  if (qpReviveDisabled(room)) return false;
  const info = room && room._qpRevive && room._qpRevive[deadId];
  if (!info) return false;
  const dead = allPlayers(room).find(x => x.id === deadId);
  if (!dead) return false;
  if (qpHasHumanPair(room)) return true;
  return !!dead.isBot;
}
function qpMissionEnabledFor(room, p){
  if (!qpIsDuo(room) || !p || p.isBot) return false;
  if (qpHasHumanPair(room)) return true;
  return Object.keys((room && room._qpRevive) || {}).some(deadId => {
    const info = room._qpRevive[deadId];
    const dead = allPlayers(room).find(x => x.id === deadId);
    return !!(info && info.from === p.id && dead && dead.isBot);
  });
}
function qpResetMissionFor(room, pid){
  if (!room || !room._qpMissions || !room._qpMissions[pid]) return;
  const ms = room._qpMissions[pid];
  if (ms.slots) ms.slots.forEach(s => { s.done = false; });
  ms.completed = false;
}
function qpMissionState(room, pid, level){
  if (!room._qpMissions) room._qpMissions = {};
  let ms = room._qpMissions[pid];
  // レベル(m)が変わってもミッションは達成まで変更しない（完了時に同レベルで再抽定される）
  if (!ms) {
    ms = { level, slots: qpMissionSlots(level), completed: false };
    room._qpMissions[pid] = ms;
  }
  return ms;
}
function qpMissionInfo(room, p){
  if (!p || !qpMissionEnabledFor(room, p)) return null;
  const qp = qpEnsureState(room);
  const st = qp.useGauge ? qpUseGauge(room, p) : qp.players[p.id];
  const level = Math.max(1, Math.floor(((st && st.m) || 0) / 150) + 1);
  const ms = qpMissionState(room, p.id, level);
  const slots = ms.slots.map(s => ({ id:s.id, rank:s.rank, text:s.text, done:!!s.done }));
  const doneCount = slots.filter(s => s.done).length;
  return {
    level,
    slots,
    goal: slots.map(s => `${s.rank}: ${s.text}`).join(' / '),
    progress: `${doneCount}/${slots.length}`,
    completed: !!ms.completed
  };
}
function qpMissionComplete(room, pid, slotIdx, missionId){
  const p = allPlayers(room).find(x => x.id === pid);
  if (!p || !qpMissionEnabledFor(room, p)) return false;
  const qp = qpEnsureState(room);
  const st = qp.useGauge ? qpUseGauge(room, p) : qp.players[pid];
  if (!st) return false;
  const level = Math.max(1, Math.floor((st.m || 0) / 150) + 1);
  const ms = qpMissionState(room, pid, level);
  const slot = ms.slots[slotIdx];
  if (!slot || slot.id !== missionId || slot.done) return false;
  slot.done = true;
  if (ms.slots.every(s => s.done)) {
    ms.completed = true;
    const reviving = Object.keys((room && room._qpRevive) || {}).filter(deadId => room._qpRevive[deadId] && room._qpRevive[deadId].from === pid && qpMissionReviveActive(room, deadId));
    for (const deadId of reviving) {
      delete room._qpRevive[deadId];
      qpReviveMember(room, deadId);
    }
    if (!reviving.length) io.to(room._rid).emit('systemMessage', { msg: `🎯 ${p.name} がミッションLv.${level}を達成！`, type: 'mission' });
    // 全スロットクリアで新しいミッションを生成（同レベルで再抽選）
    ms.slots = qpMissionSlots(level);
    ms.completed = false;
  }
  qpBroadcast(room);
  return true;
}

// duo: チーム共有のクライムゲージ（人間＋companionが同一ゲージにXP/mを蓄積）
// note: 通常者は自分の qp.players[pid]、duoメンバーはチーム共有ゲージを指す
function qpEnsureTeamGauge(room) {
  if (!room._qpTeam) room._qpTeam = qpInitState();
  return room._qpTeam;
}
function qpUseGauge(room, p) {
  if (!p) return null;
  if (qpIsDuoMember(room, p)) return qpEnsureTeamGauge(room);
  return qpEnsureState(room).players[p.id];
}

function qpEnsureState(room) {
  if (!room.qp) room.qp = { players: {}, reTargetAccum: 0 };
  // duo: チーム共有クライムゲージ有効化（人間＋companionが同一ゲージへ、減衰は1回）
  room.qp.useGauge = !!qpIsDuo(room);
  // duo: チーム共有ゲージを有効にする（人間＋companionが同一ゲージへ、減衰は1回のみ）
  room.qp.useGauge = qpIsDuo(room);
  if (!room._qpPending) room._qpPending = {};   // targetId -> 保留中ゴミブロック配列 {lines,holes}（人間のみ）
  if (!room._qpWarn) room._qpWarn = {};         // targetId -> { until, lines } 警告中
  if (!room._qpWin) room._qpWin = {};           // targetId -> { start, count } 1秒間の累積ゴミ窓
  const all = allPlayers(room);
  for (const p of all) {
    if (!room.qp.players[p.id]) room.qp.players[p.id] = qpInitState();
  }
  for (const pid of Object.keys(room.qp.players)) {
    if (!all.find(p => p.id === pid)) delete room.qp.players[pid];
  }
  return room.qp;
}

// ランキング（m降順）
function qpGetRankList(room) {
  const qp = qpEnsureState(room);
  const all = allPlayers(room);
  return all.map(p => {
    // duo: チーム共有ゲージのm/xp/levelをそのまま表示（companionも同一値）
    const st = qp.useGauge ? qpUseGauge(room, p) : qp.players[p.id];
    const targetedBy = all.filter(x => x.alive && qp.players[x.id] && qp.players[x.id].targetId === p.id).length;
    let partnerId = null;
    if (qpIsDuo(room)) {
      const hp = qpGetHumanPartner(room, p.id);
      if (hp) partnerId = hp.id;
      else if (p.isBot && p._qpCompanion) {
        const human = room.players.find(h => h.alive) || room.players[0];
        partnerId = human ? human.id : null;
      } else if (!p.isBot) {
        const comp = qpGetCompanion(room);
        partnerId = comp ? comp.id : null;
      }
    }
    return {
      id: p.id,
      name: p.name,
      isBot: !!p.isBot,
      botType: p.botType || null,
      botLevel: p.botLevel || null,
      botPps: p.botPps || null,
      isCompanion: !!(p.isBot && p._qpCompanion),
      m: Math.round(st.m * 10) / 10,
      level: st.climbLevel,
      xp: Math.round(st.climbXp * 10) / 10,
      clearGain: Math.round(((qp.players[p.id] && qp.players[p.id].mFromLinesOwn !== undefined) ? qp.players[p.id].mFromLinesOwn : (st.mFromLines || 0)) * 10) / 10,
      fallRate: Math.round(qpDropFall(st.m) * 100) / 100,
      penaltyMult: Math.round(qpDropPenaltyMult(room, p) * 100) / 100,
      dropMode: !!(room.roomSettings && room.roomSettings.dropMode),
      color: qpLevelColor(st.climbLevel),
      targetedBy,
      rank: room.rankedMode ? ((p.isBot && p._rankSpec && p._rankSpec.rank) || (p.isBot ? null : rankForTR(loadRankData(p.name).tr).rank)) : null,
      tr: room.rankedMode ? ((p.isBot && p._rankTR) || (p.isBot ? 0 : loadRankData(p.name).tr)) : null,
      alive: !!p.alive,
      partnerId,
      targetId: st.targetId || null,
      score: p.score || 0,
      lines: p.lines || 0,
      mission: qpMissionInfo(room, p)
    };
  }).sort((a,b) => (b.m - a.m) || (b.score - a.score));
}

function qpBroadcast(room) {
  if (!room || !room._rid) return;
  io.to(room._rid).emit('qp_update', { players: qpGetRankList(room), started: !!room.started });
}

// XP加算＋レベルアップ処理。余剰XPは持ち越して飛び級できる
function qpAddXpAndLevel(room, pid, gain) {
  if (!gain || gain <= 0) return;
  const qp = qpEnsureState(room);
  const p = allPlayers(room).find(x => x.id === pid);
  const st = qp.useGauge ? qpUseGauge(room, p) : qp.players[pid];
  if (!st) return;
  // expert/drop mode: climb speedに貢献するXPは0.7倍（QPプールのボットはモードの影響を受けない）
  const modePenalty = !!(room.roomSettings && (room.roomSettings.expertMode || room.roomSettings.dropMode)) && !qpIsNeutralBot(room, p);
  if (modePenalty) gain *= 0.7;
  // hard duo: レベル上限4はduoメンバー（自分と相方）だけ。他の人も11まで上げられる。
  const duoMember = qpIsDuoMember(room, p);
  const maxLevel = (qpIsDuoHard(room) && duoMember) ? 4 : 11;
  // レベルが上がるほど獲得XP倍率を下げる: (21 - level) / 20（Lv1=1.0 … Lv11=0.5）
  gain *= (21 - Math.min(st.climbLevel, maxLevel)) / 20;
  st.climbXp += gain;
  st.lastXpGain = Date.now();
  st.xpEarnedThisLevel = true;
  // 12XPごとにレベルアップ。余剰XPは0にせず保持（多くのラインを送ると飛び級できる）
  while (st.climbXp >= QP_XP_PER_LEVEL && st.climbLevel < maxLevel) {
    st.climbLevel = Math.min(maxLevel, st.climbLevel + 1);
    st.climbXp -= QP_XP_PER_LEVEL;
    // 同じclimb speedレベルへの到達回数をカウントし、XP減衰待機時間を短縮（5→4→3→2→1秒、最小1秒）
    const lvl = st.climbLevel;
    st.levelVisitCount = st.levelVisitCount || {};
    st.levelVisitCount[lvl] = (st.levelVisitCount[lvl] || 0) + 1;
    const visitN = st.levelVisitCount[lvl];
    const pauseMs = Math.max(1000, 5000 - (visitN - 1) * 1000);
    st.xpDecayPauseUntil = Date.now() + pauseMs;
  }
  if (st.climbLevel >= maxLevel) st.climbXp = Math.min(st.climbXp, QP_XP_PER_LEVEL);
}

// 攻撃ライン数 → クライムXP・m上昇
// duo: メンバー（人間・companion bot含む）全員が同じ「チーム共有XPゲージ」へ蓄積し、XP・mともにそのまま上がる
// XP12でclimbLevel+1（時間経過減少を無視した純粋な貢献12ラインで1レベル）
// 引数: lines = m上昇の対象ライン数（送信した攻撃）/ xpLines = XP加算の対象ライン数（省略時は lines）
//   ── 相殺分は m には一切寄与しない（全モード共通）。XPは非エキスパートのみ相殺分も寄与する。
// ── LEADER窓: ライン送信で稼いだmを1秒窓に蓄積し、50を超えるたび+10m＆演出（発動でリセット） ──
function qpLeaderWindowAdd(room, p, st, gain, pid){
  st.leaderWin = (st.leaderWin || 0) + gain;
  if (st.leaderWin >= QP_LEADER_M) {
    st.leaderWin = 0;
    st.leaderKeepMark = 0;
    const qp = qpEnsureState(room);
    const ownFire = qp.players[pid];
    st.leaderWhiteMark = ownFire ? (ownFire.mFromLinesOwn !== undefined ? ownFire.mFromLinesOwn : (ownFire.mFromLines || 0)) : 0;
    st.leaderFxUntil = Date.now() + 10000; // LEADER状態: 10秒間
    st.m += 10;
    const ids = (qp.useGauge && qpIsDuoMember(room, p))
      ? allPlayers(room).filter(x => qpIsDuoMember(room, x) && x.alive).map(x => x.id)
      : [pid];
    io.to(room._rid).emit('qp_leader', { ids, m: Math.round(st.m * 10) / 10 });
  }
}
function qpGainLines(room, pid, lines, xpLines) {
  const mLineCount = Math.max(0, lines || 0);
  const xpLineCount = Math.max(0, (xpLines === undefined ? lines : xpLines) || 0);
  if (mLineCount <= 0 && xpLineCount <= 0) return;
  const qp = qpEnsureState(room);
  const p = allPlayers(room).find(x => x.id === pid);
  // duo: チーム共有ゲージ（人間とcompanion botが同一ゲージに貢献）／ 通常は自分のゲージ
  const st = qp.useGauge ? qpUseGauge(room, p) : qp.players[pid];
  if (!st) return;
  const duoMember = qpIsDuoMember(room, p);
  const mGainLines = duoMember ? qpDuoAttack(room, mLineCount) : mLineCount;
  const xpGainLines = duoMember ? qpDuoAttack(room, xpLineCount) : xpLineCount;
  // QP: 送信したラインで上がる「高度m」。climb speed（=climbLevel, 1〜11）を1〜3倍に変換:
  //   multiplier = 1 + (climbLevel - 1) / 5   (Lv1=1x … Lv11=3x)
  //   mGain = ライン数 × multiplier
  // クライムレベルは今回のXP加算前の値を使う（消した時点のclimb speedを反映）。
  const cs = st.climbLevel;
  const speedMul = 1 + (Math.max(1, Math.min(11, cs)) - 1) / 5;
  if (xpGainLines > 0) qpAddXpAndLevel(room, pid, xpGainLines);
  if (qpHardDuoFrozenFor(room, p)) return;
  const mGain = mGainLines * speedMul * (Date.now() < (st.leaderFxUntil || 0) ? 1.25 : (1/1.1)); // 全体1.1で割る（LEADER状態中は1.25倍で割らない）
  const mBefore = st.m;
  st.m += mGain;
  st.mFromLines = (st.mFromLines || 0) + mGain;
  const ownSt = qp.players[pid];
  if (ownSt) ownSt.mFromLinesOwn = (ownSt.mFromLinesOwn || 0) + mGain;
  // ── LEADER: 白い数字（1秒窓でライン送信して稼いだm。1秒送らないとリセット）が50を超えるたび
  //    +10m＆演出。発動で窓カウンタをリセットするので重ねがけは発生しない ──
  {
    const nowW = Date.now();
    if (nowW - (st.leaderLastSend || 0) > 1500) st.leaderWin = 0; // 1.5秒ラインを送らないとリセット
    st.leaderLastSend = nowW;
    // LEADER状態中は白い数字（自分のライン送信で稼いだ累計m）が前回から40以上伸びるごとに
    // 切れるまでのタイマーを10秒にリセット（効果延長）
    const ownSt2 = qp.players[pid];
    const ownGain2 = ownSt2 ? (ownSt2.mFromLinesOwn !== undefined ? ownSt2.mFromLinesOwn : (ownSt2.mFromLines || 0)) : 0;
    if (nowW < (st.leaderFxUntil || 0) && ownGain2 - (st.leaderWhiteMark || 0) >= 30) {
      st.leaderWhiteMark = ownGain2;
      st.leaderFxUntil = nowW + 10000;
      const ids = (qp.useGauge && qpIsDuoMember(room, p))
        ? allPlayers(room).filter(x => qpIsDuoMember(room, x) && x.alive).map(x => x.id)
        : [pid];
      io.to(room._rid).emit('qp_leader', { ids, m: Math.round(st.m * 10) / 10, extend: true });
    }
    qpLeaderWindowAdd(room, p, st, mGain, pid);
  }
  // 累計ライン送信ボーナス: モードに関係なく40ラインごとに multiplier*10 をmに加算（人間・bot共通）。
  // expert/drop modeではボーナス量を半減（QPプールのボットはモードの影響を受けない）。
  // climb speedは今回のXP加算前の値(cs)を使う。
  const beforeTotal = st.mLinesTotal || 0;
  st.mLinesTotal = beforeTotal + mLineCount;
  const bonusStep = 40;
  const crossed = Math.floor(st.mLinesTotal / bonusStep) - Math.floor(beforeTotal / bonusStep);
  if (crossed > 0) {
    const expert = !!(room.roomSettings && room.roomSettings.expertMode);
    const dropRoom = !!(room.roomSettings && room.roomSettings.dropMode);
    const bonus = crossed * speedMul * 10 * (((expert || dropRoom) && !qpIsNeutralBot(room, p)) ? 0.5 : 1);
    // bonus判定から1〜3秒後にmを上げる（加点演出も同じタイミングで通知）
    const delay = 1000 + Math.floor(Math.random() * 2001);
    setTimeout(() => {
      const pNow = allPlayers(room).find(x => x.id === pid);
      const stNow = qpEnsureState(room).useGauge ? qpUseGauge(room, pNow) : qpEnsureState(room).players[pid];
      if (!stNow) return;
      const bMul = Date.now() < (stNow.leaderFxUntil || 0) ? 1.25 : (1/1.1);
      const bAdd = bonus * bMul;
      stNow.m += bAdd;
      stNow.mFromLines = (stNow.mFromLines || 0) + bAdd;
      const ownNow = qpEnsureState(room).players[pid];
      if (ownNow) ownNow.mFromLinesOwn = (ownNow.mFromLinesOwn || 0) + bAdd;
      if (qpDropActive(room, pNow)) {
        stNow.dropPenalty = Math.max(0, (stNow.dropPenalty || 0) - bonus / 30);
      }
      qpLeaderWindowAdd(room, pNow, stNow, bonus, pid);
      try { io.to(pid).emit('qp_line_bonus', { m: bonus }); } catch(e){}
    }, delay);
  }
  // drop mode: 上昇 m/10 だけペナルティ倍率を下げる（最小0）
  if (qpDropActive(room, p)) {
    const gained = st.m - mBefore;
    if (gained > 0) st.dropPenalty = Math.max(0, (st.dropPenalty || 0) - gained / 30);
  }
}

// ── duo: 復活システム ─────────────────────────────────────────────
// 相方が10回ラインを消すと、ダウンしたメンバーを空の盤面で復活させる
// count は「ライン消去イベント数」で減算する（1回の消去=1）
function qpAdvanceRevive(room, pid, events){
  if (qpReviveDisabled(room)) { room._qpRevive = {}; return; }
  const rv = room._qpRevive;
  if (!rv || !events || events <= 0) return;

  for (const deadId of Object.keys(rv)) {
    const info = rv[deadId];
    if (!info || info.from !== pid) continue;
    if (qpMissionReviveActive(room, deadId)) continue;
    info.count -= 1;
    if (info.count <= 0) {
      delete rv[deadId];
      qpReviveMember(room, deadId);
    } else {
      io.to(room._rid).emit('qp_revive_progress', { deadId, byId: pid, remaining: info.count });
    }
  }
}

function qpReviveMember(room, id){
  if (qpReviveDisabled(room)) return;
  const p = allPlayers(room).find(x => x.id === id);
  if (!p || p.alive) return;
  if (room._qpMissions) delete room._qpMissions[id];
  const reviveSeed = Math.floor(Math.random()*1000000);
  if (p.isBot) {
    if (p.stop) p.stop();
    qpResetBot(p, reviveSeed);
    if (p.resetReplay) p.resetReplay();
    p.startAutonomous(400);
  } else {
    p.alive = true; p.board = null; p.score = 0; p.lines = 0; p.combo = 0; p.b2b = false;
    io.to(id).emit('qp_revive', { id, bagSeed: reviveSeed });
  }
  io.to(room._rid).emit('qp_revive_done', { id, name: p.name, isBot: !!p.isBot });
  io.to(room._rid).emit('systemMessage', { msg: `💖 ${p.name} が復活した！`, type: 'revive' });
}

// 重み付き抽選: 自分より高いmの相手ほど狙われやすい（層が上の人に送られやすい）10秒ごとに再抽選
function qpAssignTargets(room) {
  const qp = qpEnsureState(room);
  const alive = allPlayers(room).filter(p => p.alive);
  if (alive.length < 2) {
    for (const p of alive) qp.players[p.id].targetId = null;
    return;
  }
  // duo: チーム共有ゲージのmを参照（人間とcompanionは同一値）
  const pM = (o) => (qp.useGauge ? (qpUseGauge(room, o) || {}) : (qp.players[o.id] || {})).m || 0;
  for (const p of alive) {
    const st = qp.players[p.id];
    if (!st) continue;
    const myM = pM(p);
    // 自分より上でも下でも対象にする
    // duo: ペア（人間+companion / 人間+人間）は1つのターゲット実体として扱う
    const cands = [];
    for (const o of alive) {
      if (o.id === p.id || qpIsTeammate(room, p, o)) continue;
      if (cands.some(c => c.id === o.id || qpIsTeammate(room, c, o))) continue;
      cands.push(o);
    }
    if (!cands.length) { st.targetId = null; continue; }
    // 集中制限: 同一プレイヤー/botが5人以上にターゲットされるのを防ぐ
    const tgtCount = {};
    for (const q of alive) {
      const s2 = qp.players[q.id];
      if (s2 && s2.targetId) tgtCount[s2.targetId] = (tgtCount[s2.targetId] || 0) + 1;
    }
    const underLimit = cands.filter(o => (tgtCount[o.id] || 0) < 5);
    const pool = underLimit.length ? underLimit : cands; // 全員が上限のときは制限を無視
    // 重み付き抽選: mが高い人ほど狙われやすい（重み=1+m差/100）。下のmの人も重み1で多少狙われる（満遍なく）
    const weights = pool.map(o => { const d = pM(o) - myM; return 1 + Math.max(0, d) / 100; });
    let r = Math.random() * weights.reduce((s2, w) => s2 + w, 0);
    let chosen = pool[0];
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) { chosen = pool[i]; break; }
    }
    st.targetId = chosen.id;
  }
}

function qpTargetOf(room, pid, excludeId) {
  const qp = qpEnsureState(room);
  const st = qp.players[pid];
  const alive = allPlayers(room).filter(p => p.alive);
  // 割り当て済みの相手（自分より上でも下でも）を狙う
  if (st && st.targetId) {
    const t = allPlayers(room).find(x => x.id === st.targetId && x.alive);
    if (t) return t;
  }
  // 選べない場合は、生存しているプレイヤー/ボットからランダムに1人へ送る
  // duoではチーム同士には送らず、ペアは1つのターゲット実体として扱う
  const me = allPlayers(room).find(x => x.id === pid);
  const others = [];
  for (const o of alive) {
    if (o.id === pid || (me && qpIsTeammate(room, me, o))) continue;
    if (excludeId && o.id === excludeId) continue;
    if (others.some(c => c.id === o.id || qpIsTeammate(room, c, o))) continue;
    others.push(o);
  }
  return others.length ? others[Math.floor(Math.random() * others.length)] : null;
}

function qpQueueBackfire(room, player, lines) {
  const amount = Math.round(lines);
  if (!room || !room.started || !player || amount <= 0) return;
  if (player.isBot && typeof player.queueOjama === 'function' && typeof player.queueGarbage !== 'function') {
    player.queueOjama(amount);
    return;
  }
  if (player.isBot && typeof player.queueGarbage === 'function') {
    player.queueGarbage(amount, player.id, 0, undefined, 0, qpGarbageSeriality(room, player));
    return;
  }
  if (!room._qpPending) room._qpPending = {};
  if (!room._qpPending[player.id]) room._qpPending[player.id] = [];
  room._qpPending[player.id].push({ lines: amount, holeCol: Math.floor(Math.random() * COLS), seriality: qpGarbageSeriality(room, player), backfire: true });
}

// duo hard: 相方へのフレンドリーファイア（半分は切り上げ）。相殺分にも同じ処理を使う。
function qpSendDuoFriendlyFire(room, fromId, lines, lockX, lockY){
  if (!qpIsDuoHard(room) || !(lines > 0)) return;
  const fromP = allPlayers(room).find(p => p.id === fromId);
  if (!qpIsDuoMember(room, fromP)) return;
  const partner = qpGetPartner(room, fromId);
  if (!partner) return;
  const target = qpTargetOf(room, fromId);
  const ffLines = qpDuoAttack(room, lines);
  if (partner.alive && (!target || partner.id !== target.id)) {
    qpSendFriendlyFire(room, fromId, partner, ffLines, lockX, lockY);
  } else if (!partner.alive) {
    qpSendFriendlyFire(room, fromId, fromP, ffLines, lockX, lockY);
  }
}

function qpSendLines(room, fromId, target, lines, clearRows, lockX, lockY, cancelAmt) {
  const buf = room.batchComboBuffer || 0;
  if(!room._batchComboBufCache) room._batchComboBufCache = {};
  const fromP = allPlayers(room).find(p => p.id === fromId);
  const duoMember = qpIsDuoMember(room, fromP);
  // duo: メンバーの火力は「一番最後に」半減する（2人分のため）。
  // ここでは半減前の数値で全MODを計算し、最後に切り上げで半分にする。
  const baseAttack = lines;
  // ダブルガベージMOD: 「受け取るゴミの量」を2倍（受信側のMOD）
  const adj = adjustForTargetMod(room, target.id, baseAttack);
  const holes3 = 0;
  // duo: 攻撃側・受信側とも「実効100%」で、各メンバーがフルで受け取る → チーム合計=2xではなく、受信は1人1人に対し100%
  // 受けるゴミ量の倍率: 1m=1倍 → 10000m=10倍（qpClimbGarbageMult。半分の0.5はQP_RECEIVE_DMG_MULTで別掛け）
  // QP: 受け取る火力は全体的に半分（QP_RECEIVE_DMG_MULT）
  // drop mode: 受けるゴミは通常の2倍（高度倍率+降下ペナルティ倍率の両方を適用）
  // expert mode: 受けるゴミは通常の1.5倍（1.3×1.5。QPプールのボットはモードの影響を受けない）
  const expertRecv = (room.roomSettings && room.roomSettings.expertMode && !qpIsNeutralBot(room, target)) ? 1.5 : 1;
  const dropRecv = qpDropActive(room, target) ? 2.0 : 0;
  const recvBase = dropRecv > 0 ? dropRecv : expertRecv;
  // drop mode: 降下ペナルティ倍率に加えて高度による倍率も適用する
  const climbMult = qpDropActive(room, target) ? (qpClimbGarbageMult(room, target) * qpDropPenaltyMult(room, target)) : qpClimbGarbageMult(room, target);
  // duo: 火力を半分にする（切り上げ。1→1）。
  // 全MODは「半減前」の数値で計算し、半減は火力の最後の処理として行う。
  const firepower = Math.max(1, adj);
  const halved = duoMember ? qpDuoAttack(room, firepower) : firepower;
  // 1) 基本量: m倍率×全体半分 → 切り捨て（mod/mode倍率をかける前の基本量の端数は切り捨て）
  let baseReceived = stochasticRound(halved * climbMult * QP_RECEIVE_DMG_MULT);
  if (!duoMember) baseReceived = Math.max(1, baseReceived);
  // 2) mode/modの受信倍率は四捨五入後に掛ける（drop2.0/expert1.5/受信MOD）
  let received = stochasticRound(baseReceived * recvBase * receiveGarbageMultiplier(room, target.id));
  if (!duoMember) received = Math.max(1, received);
  // ぷよ参加者（bot/人間）には ojama として届ける
  // duo: ペアを1つの被ターゲット実体として扱い、両メンバーへ同じ量を届ける
  const senderPuyo = !!(room.playerModes && room.playerModes[fromId] === 'puyo')
    || !!(fromP && fromP.isBot && typeof fromP.queueOjama === 'function' && typeof fromP.queueGarbage !== 'function');
  const pm = (room.roomSettings && Number.isFinite(parseFloat(room.roomSettings.puyoPowerMult)))
    ? parseFloat(room.roomSettings.puyoPowerMult) : 1.0;
  const deliverTo = (rcpt) => {
    if (received <= 0) return; // 丸めで0になった場合はゴミを送らない
    // 穴バラけ（seriality）は受取時点のmで先に確定させる。ゴミ倍率(climbMult等)は
    // この確定後のバラけ方針のまま「量」にのみ掛かる
    const rcptSer = qpGarbageSeriality(room, rcpt);
    const rcptPuyo = (room.playerModes && room.playerModes[rcpt.id] === 'puyo')
      || (rcpt.isBot && typeof rcpt.queueOjama === 'function' && typeof rcpt.queueGarbage !== 'function');
    if (rcptPuyo) {
      // テトリス→ぷよは puyoPowerMult を反映（ぷよ→ぷよは等倍）
      const ojama = Math.max(1, Math.round(received * (senderPuyo ? 1 : pm)));
      if (rcpt.isBot && typeof rcpt.queueOjama === 'function') {
        rcpt.queueOjama(ojama);
      } else if (room.started) {
        if (!room._qpPending) room._qpPending = {};
        if (!room._qpPending[rcpt.id]) room._qpPending[rcpt.id] = [];
        room._qpPending[rcpt.id].push({ lines: ojama, holeCol: 0, seriality: rcptSer, puyo: true });
        if (!room._qpWin) room._qpWin = {};
        let pwin = room._qpWin[rcpt.id];
        if (!pwin || Date.now() - pwin.start >= QP_GARBAGE_BATCH_SEC * 1000) {
          pwin = { start: Date.now(), count: 0 };
          room._qpWin[rcpt.id] = pwin;
        }
        pwin.count += ojama;
      }
    } else if (rcpt.isBot && rcpt.queueGarbage) {
      const _botQ = (!qpIsNeutralBotId(room, rcpt.id) && hasMod(room, rcpt.id, 'laststand')) ? received * 3 : received;
      rcpt.queueGarbage(_botQ, fromId, holes3, undefined, 0, rcptSer);
    } else if (room.started) {
      // 人間: このまま保留ブロックとして積む（1秒窓で10行以上のバースト時のみ警告してから投入、未満は即時投入・穴もそのまま）
      if (!room._qpPending) room._qpPending = {};
      if (!room._qpPending[rcpt.id]) room._qpPending[rcpt.id] = [];
      // ダブルガベージMOD: キューに入る時点で2倍（1行のみの攻撃は来ない・穴は最低2行ごとにばらける）
      let qLines = received;
      if (!qpIsNeutralBotId(room, rcpt.id) && hasMod(room, rcpt.id, 'doubleGarbage')) qLines *= 2;
      // ラストスタンドMOD: ダブルガベージと同じタイミング（キュー投入時）で3倍（1ラインのチャンクは来ない）
      if (!qpIsNeutralBotId(room, rcpt.id) && hasMod(room, rcpt.id, 'laststand')) qLines *= 3;
      room._qpPending[rcpt.id].push({ lines: qLines, base: Math.round(baseReceived * recvBase), holeCol: Math.floor(Math.random()*COLS), seriality: rcptSer });
      if (!room._qpWin) room._qpWin = {};
      let win = room._qpWin[rcpt.id];
      if (!win || Date.now() - win.start >= QP_GARBAGE_BATCH_SEC * 1000) {
        win = { start: Date.now(), count: 0 };
        room._qpWin[rcpt.id] = win;
      }
      win.count += qLines;
    }
  };
  deliverTo(target);
  const targetPartner = qpGetPartner(room, target.id);
  if (targetPartner && targetPartner.alive && targetPartner.id !== target.id) deliverTo(targetPartner);

  io.to(room._rid).emit('attack_sent', {
    fromId, toId: target.id, attack: received,
    clearRows: clearRows || [], lockX: lockX || 0, lockY: lockY || 0, cancelledByGarbage: cancelAmt || 0
  });
  // バックファイア: 出した火力の100%を自分へ戻す（duoでも半減しない）
  if (qpIsQuickRoom(room) && fromP && hasMod(room, fromId, 'backfire')) {
    qpQueueBackfire(room, fromP, baseAttack);
  }
  // duo hard: 相方コンパニオンとの相互フレンドリーファイア
  // 自分の攻撃の半分を、相方の盤面へ直列穴・待ちなしで即出現させる（切り上げ。1→1）
  qpSendDuoFriendlyFire(room, fromId, lines, lockX, lockY);
}

// duo hard: 相方へのフレンドリーファイア（直列穴・待ちなし即時）
// duo hard: サーバー側で相方ヒューマンのボードへ「前の穴の直下」に直列で直付け
// 1) 相方companion botの攻撃→人間: 待ち窓・アニメーション無しで、直前の穴と同じ列の直下へ即時投入
//    人間の盤面はクライアント所有のため、サーバーは「直列穴・待ちなし」イベントを送り、
//    クライアント側で holeCol の直下へまとめて直付けする。
function qpSendFriendlyFire(room, fromId, target, lines, lockX, lockY){
  if (!lines || lines <= 0) return;
  // receiveBoost(イベント)は相方直送には乗算しない。通常攻撃の受信側(receiveGarbageMultiplier)でのみ適用
  const hc = Math.floor(Math.random()*COLS);
  // duo hard: 待ちなし・直列穴（前の穴の位置から連続、メッシネス/シリアリティに基づき確率でズレる）でクライアント直付け
  if (qpIsDuoHard(room)) {
    const eventMessier = room._qpEventMessier;
    const baseSeriality = qpGarbageSeriality(room, target); // 1.0(綺麗) ~ 0.3(ばらける)
    // eventMessier > 0 の時は強制的にランダム、それ以外は baseSeriality の確率で前の穴を維持、それ以外はズレる
    let prevHole;
    if (eventMessier !== undefined && eventMessier !== null && eventMessier > 0) {
      prevHole = hc; // イベントによる強制ばらけ
    } else if (target._lastFfHoleCol !== undefined && Math.random() < baseSeriality) {
      prevHole = target._lastFfHoleCol; // シリアリティ確率で前の穴を維持
    } else {
      prevHole = hc; // 新しいランダム穴（ズレ）
    }
    target._lastFfHoleCol = prevHole;
  if (target.isBot && typeof target.queueOjama === 'function' && typeof target.queueGarbage !== 'function') {
    // ぷよボット: 行数を ojama に換算して直接渡す。
    // bot には socket が無いので qpFlushGarbage の emit では確実に届かない。
    const qpMult = (room.roomSettings && room.roomSettings.garbageMultiplier) || 5;
    target.queueOjama(Math.max(1, Math.floor(lines * qpMult)));
  } else if (target.isBot && target.queueGarbage) {
      target.queueGarbage(lines, fromId, 0, prevHole, true, qpGarbageSeriality(room, target));
    } else if (room.started) {
      if (room.playerModes && room.playerModes[target.id] === 'puyo') {
        io.to(target.id).emit('receive_puyo_ojama', { ojama: Math.max(1, lines), fromId });
      } else {
      io.to(target.id).emit('receive_garbage', {
        lines, fromId, holeCol: prevHole, holes3: 0,
        targetMods: getModList(room, target.id), targetMod: (getModList(room, target.id)[0] || 'none'),
        duoHardDirect: true, seriality: qpGarbageSeriality(room, target)
      });
      }
    }
    io.to(room._rid).emit('attack_sent', {
      fromId, toId: target.id, attack: lines,
      clearRows: [], lockX: 0, lockY: 0, cancelledByGarbage: 0, friendly: true
    });
    io.to(room._rid).emit('qp_duo_beam', { fromId, toId: target.id, attack: lines, lockX: lockX || 0, lockY: lockY || 0 });
    return;
  }
  if (target.isBot && typeof target.queueOjama === 'function' && typeof target.queueGarbage !== 'function') {
    target.queueOjama(Math.max(1, lines));
  } else if (target.isBot && target.queueGarbage) {
    target.queueGarbage(lines, fromId, 0, hc, false);
  } else if (room.started) {
    if (room.playerModes && room.playerModes[target.id] === 'puyo') {
      io.to(target.id).emit('receive_puyo_ojama', { ojama: Math.max(1, lines), fromId });
    } else {
    io.to(target.id).emit('receive_garbage', {
      lines, fromId, holeCol: hc, holes3: 0,
      targetMods: getModList(room, target.id), targetMod: (getModList(room,target.id)[0]||'none'), duoHard: true,
      seriality: qpGarbageSeriality(room, target)
    });
    }
  }
  io.to(room._rid).emit('attack_sent', {
    fromId, toId: target.id, attack: lines,
    clearRows: [], lockX: 0, lockY: 0, cancelledByGarbage: 0, friendly: true
  });
}

// 保留ゴミを実際に相手の盤面キューへ投入（受け付けたブロックをそのまま・穴もそのまま）
function qpFlushGarbage(room, targetId, lines, holeCol, seriality, isPuyo, backfire, isWindup) {
  if (lines <= 0) return;
  // ぷよ参加者（bot/人間）には「おじゃま」として届ける。
  // テトリス用の receive_garbage を送っても puyo クライアントは消費しないため、
  // QPでぷよを選んだ人が一切ゴミを受け取れない症状になる。
  const tp = allPlayers(room).find(x => x.id === targetId);
  const targetPuyo = isPuyo
    || (room.playerModes && room.playerModes[targetId] === 'puyo')
    || (tp && tp.isBot && typeof tp.queueOjama === 'function' && typeof tp.queueGarbage !== 'function');
  if (targetPuyo) {
    if (tp && tp.isBot && typeof tp.queueOjama === 'function') { tp.queueOjama(lines); return; }
    io.to(targetId).emit('receive_puyo_ojama', { ojama: lines, fromId: 'qp' });
    return;
  }
  const hc = (holeCol === undefined || holeCol === null) ? Math.floor(Math.random() * COLS) : holeCol;
  // serialityは投入（push）時に受取時点のmで確定済み。ここで再計算しない
  const ser = (seriality === undefined || seriality === null) ? QP_SERIAL_NATURAL : seriality;
  io.to(targetId).emit('receive_garbage', {
    lines, fromId: 'qp', holeCol: hc, holes3: 0, seriality: ser,
    targetMods: getModList(room, targetId), targetMod: (getModList(room,targetId)[0]||'none'),
    backfire: !!backfire, windupChunk: !!isWindup
  });
}

// 100msティック: XP減衰・上昇・10秒ごと再ターゲット
const QP_TICK_MS = 100;
const QP_RETARGET_SEC = 10;
const QP_GARBAGE_BATCH_SEC = 1;   // 1秒窓: この窓で10行以上なら警告、未満なら即時投入
const QP_GARBAGE_WARN_MS = 3000;  // 10行以上のときの警告時間
const QP_GARBAGE_WARN_MIN = 8;
const QP_CLIMB_MULT_MAX_M = 10000;      // 受けるゴミの倍率は1m→10000mで成長する
const QP_CLIMB_MULT_MAX = 6;            // 10000mで6倍（線形）
const QP_XP_PER_LEVEL = 12;             // XP12でclimbLevel+1（純粋な貢献12ライン相当）
const QP_RECEIVE_DMG_MULT = 0.5;        // QP: 受け取る火力の全体倍率（全体で半分。代わりに高度倍率が6倍まで成長）
const QP_TARGET_WEIGHTED = true;         // ターゲット重み付き抽選（m差が大きい相手ほど狙われやすい）
const QP_LEADER_M = 50;                 // LEADER発動: 白い数字（1秒窓のライン送信m）がこの値を超えるたび+10m＆演出
const QP_SERIAL_START = 0.9;            // 初期（m=1）の穴追従率90%
const QP_SERIAL_FULL_M = 1500;          // このmまでに穴追従率が最低値まで下がる
const QP_SERIAL_NATURAL = 0.3;          // 1500m以降の穴追従率30%
const QP_HARD_DUO_RECEIVE_BOOST = 1.25;
const QP_TARGET_LOWER_RATIO = 0.4;      // QP: 自分より下のmの人を狙う確率40%（上に相手がいない場合は常に下を狙う）
const QP_HARD_DUO_TIMELINE = [
  { at: 60,  name: 'ゴミが少し荒れる',       message: '関係が停滞している...' },
  { at: 90,  name: 'ゴミが荒れる',           message: '不安が募っていく...' },
  { at: 120, name: 'ゴミがかなり荒れる',     message: '（{p2}）が放置されたと感じている...' },
  { at: 150, name: 'ゴミが少し綺麗になる',   message: '（{p1}）がうまく謝罪した...？' },
  { at: 180, name: 'ゴミがかなり綺麗になる', message: '物事は元通り...！' },
  { at: 210, name: 'ゴミが荒れる',           message: '言わなかった言葉の重み...' },
  { at: 240, name: 'ゴミがかなり荒れる',     message: '「なんで聞いてくれないの？」' },
  { at: 270, name: '復活が難しくなる',       message: '「全部お前のせいだ。」', reviveHard: true },
  { at: 300, name: 'ゴミが綺麗になる',       message: '（{p2}）がまた同じ約束をする...' },
  { at: 330, name: '永久ゴミ+4',             message: '「今度は違う。」', permanent: 4 },
  { at: 360, name: 'ゴミがかなり荒れる',     message: '習慣はそう簡単に変えられない...' },
  { at: 390, name: 'ゴミが荒れる',           message: '信頼はすべて枯れ果てた...' },
  { at: 420, name: 'ゴミが荒れる',           message: '（{p1}）が最後通牒を突きつける...' },
  { at: 450, name: 'ゴミが荒れる',           message: '（{p2}）が無駄な努力を振り返る...' },
  { at: 480, name: '受けるゴミが25%増える',  message: '最後の痛い口論...', receiveBoost: true },
  { at: 510, name: 'もう復活できない',       message: 'さようなら。', noRevive: true },
  { at: 570, name: 'ゴミがかなり綺麗になる', message: '「恋しいよ」' },
  { at: 600, name: 'ゴミが少し綺麗になる',   message: 'もし...？' },
  { at: 630, name: '永久ゴミ+12（合計16）',  message: '...', permanent: 12 }
];
const QP_FATIGUE_EVENT_TIMELINE = [
  { at: 480, name: '疲労が溜まる',                 message: '疲労が募っていく...', permanent: 2 },
  { at: 540, name: '受けるゴミが25%増える',        message: '身体が弱っていく...', receiveBoost: true },
  { at: 600, name: '永久ゴミ+3（合計5）',          message: '五感がぼやけていく...', permanent: 3 },
  { at: 660, name: '受けるゴミがさらに25%増える（合計+50%）', message: '意識が遠のいていく...', receiveBoost: true },
  { at: 720, name: '永久ゴミ+5（合計10）',         message: 'これが終わり。', permanent: 5 }
];
const QP_DROP_EVENT_TIMELINE = [
  { at: 360, name: '受けるゴミが乱雑になる', message: '力が抜けていく…' },
  { at: 420, name: '受けるゴミが25%増える', message: '不満のささやきが広がる…', receiveBoost: true },
  { at: 480, name: '永久ゴミ+3', message: '抗議者が通りに並ぶ…', permanent: 3 },
  { at: 540, name: '受けるゴミがさらに25%増える（合計+50%）', message: '最も近い味方が離反する…', receiveBoost: true },
  { at: 600, name: '永久ゴミ+5（合計8）', message: '妄想が判断を曇らせる…', permanent: 5 },
  { at: 660, name: 'ゴミがさらに乱雑になる', message: '革命が始まった…' },
  { at: 720, name: '永久ゴミ+12（合計20）', message: '一つの時代の終わり。', permanent: 12 }
];
function qpActiveEventTimeline(room){
  if (qpIsDuoHard(room)) return { kind: 'hard', list: QP_HARD_DUO_TIMELINE };
  if (room && room.roomSettings && room.roomSettings.dropMode) return { kind: 'drop', list: QP_DROP_EVENT_TIMELINE };
  return { kind: 'fatigue', list: QP_FATIGUE_EVENT_TIMELINE };
}
function qpEventMessinessFromText(name, message){
  const t = `${name || ''} ${message || ''}`;
  if (t.includes('さらに乱雑')) return 30;
  if (t.includes('乱雑になる')) return 20;
  if (t.includes('かなり荒れる')) return 25;
  if (t.includes('少し荒れる')) return 10;
  if (t.includes('荒れる')) return 15;
  if (t.includes('かなり綺麗')) return 0;
  if (t.includes('少し綺麗')) return 5;
  if (t.includes('綺麗になる')) return 0;
  return null;
}
// drop mode: 人間だけが持つ「高度に対する降下速度」(m/s)。
//   1秒あたりの降下量 = (現在のm / 160) * 0.6
// 現在mに比例するので、高度が下がるほど降下も緩やかになり、0m で静止する。
// drop mode: 1秒あたりの降下量 = 0.5 + INT(m/165) * (INT(m/165)+1) / 20
function qpDropFallRate(alt){
  const n = Math.floor(Math.max(0, alt || 0) / 165);
  return 0.5 + n * (n + 1) / 20;
}

// drop mode がこのプレイヤーに適用されるか（人間のみ。botは対象外）
function qpDropActive(room, p){
  if (!room || !room.roomSettings || !room.roomSettings.dropMode) return false;
  return !!(p && !p.isBot);
}
// 高度から降下速度(m/s)を求める: (現在のm / 160) * 0.6
function qpDropFall(alt){
  return qpDropFallRate(alt);
}

// 対象の実効m（duoではチーム共有ゲージ）
function qpEffM(room, target){
  if (!room || !target) return 0;
  const qp = qpEnsureState(room);
  const st = qp.useGauge ? qpUseGauge(room, target) : (qp.players[target.id] || null);
  return st ? (st.m || 0) : 0;
}

// drop mode: 降下している秒数/30 をそのままペナルティ倍率にする
// 上昇 m/30 でペナルティ倍率を下げる（最小0）
function qpDropPenaltyMult(room, target){
  if (!qpDropActive(room, target)) return 1;
  const qp = qpEnsureState(room);
  const st = qp.useGauge ? qpUseGauge(room, target) : qp.players[target.id];
  const penalty = st ? (st.dropPenalty || 0) : 0;
  return Math.max(0, penalty);
}

// 受けるゴミの倍率: 1mで0.5倍から始まり、100m登るごとに現状の1.1倍になっていく
function qpClimbGarbageMult(room, target){
  if (!room || !target || !qpIsQuickRoom(room)) return 1;
  const m = qpEffM(room, target);
  // 1m=1倍 → 10000m=5倍まで「線形」に成長（半分倍率QP_RECEIVE_DMG_MULTは別に掛かる）
  const clamped = Math.max(1, Math.min(QP_CLIMB_MULT_MAX_M, m));
  return 1 + (QP_CLIMB_MULT_MAX - 1) * (clamped - 1) / (QP_CLIMB_MULT_MAX_M - 1);
}

// 受け取るゴミの「綺麗さ」（穴の直列度）: 初期90%追従、1500mまでに50%まで線形に低下。
// messiness(QPイベント)は m依存の追従率に「加えて」低下。expert modeはさらに-10%。
function qpGarbageSeriality(room, target){
  const neutral = qpIsNeutralBot(room, target);
  const m = qpEffM(room, target);
  let ser;
  if (m <= 1) ser = QP_SERIAL_START;
  else if (m >= QP_SERIAL_FULL_M) ser = QP_SERIAL_NATURAL;
  else ser = QP_SERIAL_START - (m - 1) / (QP_SERIAL_FULL_M - 1) * (QP_SERIAL_START - QP_SERIAL_NATURAL);
  // QPイベントのmessiness: 追従率に加算でペナルティ（荒れるイベントほど下がる）
  if (!neutral && room && room._qpEventMessiness !== undefined && room._qpEventMessiness !== null) {
    ser -= (room._qpEventMessiness || 0) / 100;
  }
  // expert mode: 穴がずれる確率を普段より約10%上げる（穴追従率を0.1下げる）
  if (!neutral && room && room.roomSettings && room.roomSettings.expertMode) ser -= 0.1;
  return Math.max(0, Math.min(1, ser));
}
function qpHardDuoReceiveMult(room){
  return 1 + (room && room._qpHardDuoReceiveBoost ? room._qpHardDuoReceiveBoost : 0);
}
function qpReviveDisabled(room){
  return !!(qpIsDuoHard(room) && room._qpHardDuoNoRevive);
}
function qpReviveCount(room){
  return (qpIsDuoHard(room) && room._qpHardDuoReviveHard) ? 20 : 10;
}
function qpPermanentRowCount(board){
  if (!Array.isArray(board)) return 0;
  if (board._qpPermanentRows) return board._qpPermanentRows;
  return board.reduce((n,r)=>n+(((r&&r._qpPermanent)||(r&&r.length&&r.every(c=>c==='R')))?1:0),0);
}
// 恒久行（'R'）を盤面の底に固定する。通常のゴミはその上に積まれる。
function qpAnchorHardDuoPermanent(board){
  if (!Array.isArray(board)) return;
  const perm=[];
  for (let r=board.length-1;r>=0;r--){
    const row=board[r];
    if (!row) continue;
    const isPerm=row._qpPermanent||(row.length&&row.every(c=>c==='R'));
    if (!isPerm) continue;
    row._qpPermanent=true;
    perm.unshift(row);
    board.splice(r,1);
  }
  if (!perm.length) return;
  const cols=(board[0]||perm[0]||[]).length || COLS;
  while (board.length+perm.length<ROWS+HIDDEN) board.unshift(Array(cols).fill(0));
  board.push(...perm);
  board._qpPermanentRows=perm.length;
}
function qpHardDuoAddPermanentGarbage(room, lines){
  // 永久ゴミは全モードで1段ずつ1秒間隔で出現する（クライアントにも1行ずつ配信）
  let remaining = Math.max(0, lines|0);
  if (remaining <= 0) return;
  const step = () => {
    if (remaining <= 0) return;
    const roomNow = rooms[room._rid];
    if (!roomNow || !roomNow.started) { remaining = 0; return; }
    for (const bot of (roomNow && roomNow.bots) || []) {
      // duo相方（companion）だけに適用。QPプールのボットはモードの影響を受けない
      if (!bot._qpCompanion) continue;
      if (!Array.isArray(bot.board)) continue;
      const cols = bot.cols || COLS;
      const row = Array(cols).fill('R');
      row._qpPermanent = true;
      bot.board.push(row);
      bot.board.shift();
      qpAnchorHardDuoPermanent(bot.board);
      // 盤面を直接書き換えたのでCC2エンジン（duoの相方を含む）を同期し直す
      bot.totalGarbageReceived=(bot.totalGarbageReceived||0)+1;
      bot._cc2Gen=(bot._cc2Gen||0)+1;
      bot._cc2Started=false;
      if (bot._cc2Engine && bot._cc2Engine.clearSuggestions) bot._cc2Engine.clearSuggestions();
      if (typeof bot._broadcastBoardState === 'function') bot._broadcastBoardState();
    }
    roomNow._qpHardDuoPermanentRows = (roomNow._qpHardDuoPermanentRows || 0) + 1;
    io.to(roomNow._rid).emit('qp_hard_duo_permanent_garbage', { lines: 1 });
    remaining--;
    if (remaining > 0) setTimeout(step, 1000);
  };
  step();
}

function qpHardDuoPlayerNames(room){
  const p1 = (room.players || []).find(p => p.id === room.host) || (room.players || [])[0] || null;
  const p2 = p1 ? qpGetPartner(room, p1.id) : null;
  return { p1: p1 ? p1.name : 'プレイヤー1', p2: p2 ? p2.name : 'プレイヤー2' };
}
function qpHardDuoFormatMessage(room, message){
  const names = qpHardDuoPlayerNames(room);
  return String(message || '').replace(/\{p1\}/g, names.p1).replace(/\{p2\}/g, names.p2);
}

function qpEventTick(room, now) {
  if (!qpIsQuickRoom(room) || !room.started) return;
  const active = qpActiveEventTimeline(room);
  const list = active.list;
  if (!list || !list.length) return;
  if (room._qpHardDuoStepIndex === undefined) room._qpHardDuoStepIndex = 0;
  if (room._qpHardDuoMessiness === undefined) room._qpHardDuoMessiness = 0;
  if (room._qpEventMessiness === undefined) room._qpEventMessiness = null;
  if (room._qpEventMessier === undefined) room._qpEventMessier = null;
  if (typeof room._qpHardDuoReceiveBoost !== 'number') room._qpHardDuoReceiveBoost = 0;
  // イベント終了後は乱雑度を基本値へ戻す（残留すると設定以上に荒れ続ける）
  if (room._qpEventMessiness !== null && room._qpHardDuoEvent && now >= room._qpHardDuoEvent.until) {
    room._qpEventMessiness = null;
    room._qpEventMessier = null;
    room._qpHardDuoMessiness = 0;
  }
  const start = room.startTime || now;
  let applied = null;
  while (room._qpHardDuoStepIndex < list.length && now - start >= list[room._qpHardDuoStepIndex].at * 1000) {
    applied = list[room._qpHardDuoStepIndex];
    room._qpHardDuoStepIndex++;

    const eventMessiness = qpEventMessinessFromText(applied.name, applied.message);
    room._qpEventMessier = eventMessiness;
    if (eventMessiness !== null) {
      room._qpHardDuoMessiness = eventMessiness;
      room._qpEventMessiness = eventMessiness;
    }
    if (applied.reviveHard) room._qpHardDuoReviveHard = true;
    if (applied.noRevive) room._qpHardDuoNoRevive = true;
    if (applied.receiveBoost) room._qpHardDuoReceiveBoost = Math.min(0.5, room._qpHardDuoReceiveBoost + 0.25);
    if (applied.permanent) qpHardDuoAddPermanentGarbage(room, applied.permanent);
  }
  if (!applied) return;
  const next = list[room._qpHardDuoStepIndex];
  const endsAt = next ? start + next.at * 1000 : now + 60000;
  const duration = Math.max(0, endsAt - now);
  const message = qpHardDuoFormatMessage(room, applied.message);
  const names = qpHardDuoPlayerNames(room);
  room._qpHardDuoEvent = { active: applied.name, until: endsAt, nextAt: endsAt };
  io.to(room._rid).emit('qp_hard_duo_event', {
    event: { id: applied.name, name: applied.name, desc: message, kind: active.kind, messiness: room._qpEventMessiness, messier: room._qpEventMessier, noRevive: !!applied.noRevive, player1: names.p1, player2: names.p2 },
    duration,
    remaining: Math.ceil(duration / 1000),
    endsAt,
    shared: true
  });
}

function qpTick(room) {
  const qp = qpEnsureState(room);
  const now = Date.now();
  qpEventTick(room, now);
  const lastXpTick = room._qpLastXpTick || now;
  const dtMs = Math.max(0, Math.min(3000, now - lastXpTick));
  room._qpLastXpTick = now;
  const seenGauge = new Set(); // duo: チーム共有ゲージは1回だけ減衰（2人分で2重減衰しないように）
  for (const p of allPlayers(room)) {
    if (!p.alive) continue;
    // XP蓄積と同じ判定で、duoではチーム共有ゲージを指す（人間/companionは同一ゲージ）
    const st = qp.useGauge ? qpUseGauge(room, p) : qp.players[p.id];
    if (!st) continue;
    if (qp.useGauge) {
      if (seenGauge.has(st)) continue; // duo: 同一共有ゲージを2回減衰させない
      seenGauge.add(st);
    }
    // XP減衰: 実経過時間ベース。デフォルト減衰速度 = 0.5XP/秒 × (level/15 + 1)
    // qp expert mode ではさらに1.5倍。0になったら即レベルダウンしてバーを満タンに戻す
    // ただしレベル1と、そのレベルでまだXPを稼いでいない時は減衰させない
    // レベルアップ直後は5秒間減衰を停止
    if (st.climbLevel > 1 && st.xpEarnedThisLevel && now >= (st.xpDecayPauseUntil || 0)) {
      let decayRate = 0.5 * (st.climbLevel / 15 + 1);
      if (room && room.roomSettings && room.roomSettings.expertMode && !qpIsNeutralBot(room, p)) decayRate *= 1.5;
      st.climbXp -= decayRate * dtMs / 1000;
      if (st.climbXp <= 0) {
        st.climbLevel--;
        st.climbXp = QP_XP_PER_LEVEL;
      }
    }
    if (st.climbXp > QP_XP_PER_LEVEL) st.climbXp = QP_XP_PER_LEVEL;
    if (st.climbXp < 0) st.climbXp = 0;
if (qpDropActive(room, p)) {
      // drop mode: 上昇力は適用しない。重力（降下速度）のみで m は下がる。
      // m が上がるのはライン送信（qpGainLines）でサーバーが加算したときだけ。
      const dtSec = dtMs / 1000;
      const fr = qpDropFall(st.m);
      st.m = Math.max(0, st.m - fr * dtSec);
      // 降下している秒数/30 をペナルティ倍率に加算
      st.dropPenalty = (st.dropPenalty || 0) + dtSec / 30;
    } else if (!qpHardDuoFrozenFor(room, p) && now - (room._qpClimbAccum || 0) >= 1000) {
      st.m += 0.25 * st.climbLevel * (now < (st.leaderFxUntil || 0) ? 1.25 : (1/1.1));
    }
  }
  if (now - (room._qpClimbAccum || 0) >= 1000) room._qpClimbAccum = now;
  qp.reTargetAccum = (qp.reTargetAccum || 0) + QP_TICK_MS;
  if (qp.reTargetAccum >= QP_RETARGET_SEC * 1000) {
    qp.reTargetAccum = 0;
    qpAssignTargets(room);
  }

  // 定期的なライブ状態更新（ピース位置・回転などを高頻度で同期）
  const all = allPlayers(room);
  const live = all.filter(p => p.alive).map(p => ({
    id: p.id,
    currentPiece: p.currentPiece ? { type: p.currentPiece.type, rotation: p.currentPiece.rotation, x: p.currentPiece.x, y: p.currentPiece.y } : null,
    board: p.board ? p.board.map(r => r.map(c => c || 0)) : null,
    qpPermanentRows: qpPermanentRowCount(p.board),
    nextPieces: p.nextQueue ? p.nextQueue.slice(0, 5) : null,
    holdPiece: p.holdPiece,
    garbageLines: p.garbageQueue ? p.garbageQueue.reduce((s, g) => s + g.lines, 0) : 0,
    garbageQueue: p.garbageQueue || [],
    b2bCount: p.b2bCount || 0,
    combo: p.combo || -1,
  }));
  io.to(room._rid).emit('qp_live_update', { players: live, timestamp: now });

  // ── 保留ゴミの処理 ──────────────────────────────────────────
  // windupホールド: !!から5秒間はラインがキューに入らず、5秒後に回される
  for (const [tid, hold] of Object.entries(room._qpHold || {})) {
    if (now < hold.until) {
      const blks = (room._qpPending && room._qpPending[tid]) || [];
      if (blks.length){ (hold.blks=hold.blks||[]).push(...blks); if(room._qpPending) delete room._qpPending[tid]; }
      continue;
    }
    const tp = all.find(x => x.id === tid);
    if (hold.blks && hold.blks.length && tp && tp.alive){
      const heldBase=hold.blks.reduce((s,b)=>s+(b.base!==undefined?b.base:b.lines),0);
      const heldLines=hold.blks.reduce((s,b)=>s+(b.lines||0),0);
      // たまった分が8行以上: 新たなwindup判定（警告+チャンク+ホールド）
      if(heldBase>=QP_GARBAGE_WARN_MIN && heldLines>=QP_GARBAGE_WARN_MIN){
        const _warnMs=(room.roomSettings&&room.roomSettings.expertMode&&!qpIsNeutralBotId(room,tid))?2000:QP_GARBAGE_WARN_MS;
        room._qpWarn[tid]={until:now+_warnMs,lines:heldBase};
        io.to(tid).emit('qp_garbage_warning',{lines:heldBase,warnMs:_warnMs});
        const wChunks=[];let wRem=heldLines;
        for(let ci=0;ci<3&&wRem>0;ci++){const c=Math.min(4,wRem);wChunks.push(c);wRem-=c;}
        if(wRem>0)wChunks.push(wRem);
        wChunks.forEach((c,ci)=>{
          setTimeout(()=>{
            const tpNow=allPlayers(room).find(x=>x.id===tid);
            if(!tpNow||!tpNow.alive)return;
            qpFlushGarbage(room,tid,c,undefined,qpGarbageSeriality(room,tpNow),false,false);
          },1000+ci*500);
        });
        room._qpHold[tid]={until:now+4000,blks:[]};
        console.log('[WINDUP CHAIN]', tid, 'held base', heldBase, 'lines', heldLines, '-> new windup');
      } else {
        // 8未満: 4行ずつ0.5秒ごとに回す（一斉投入を避ける）
        const hChunks=[]; let hRem=heldLines;
        while(hRem>0){ const c=Math.min(4,hRem); hChunks.push(c); hRem-=c; }
        hChunks.forEach((c,ci)=>{
          setTimeout(()=>{
            const tpNow = allPlayers(room).find(x=>x.id===tid);
            if(!tpNow||!tpNow.alive)return;
            qpFlushGarbage(room, tid, c, undefined, qpGarbageSeriality(room,tpNow), false, false);
          }, ci*500);
        });
        delete room._qpHold[tid];
      }
    } else {
      delete room._qpHold[tid];
    }
  }
  // 警告終了: チャンクは警告作成時にスケジュール済み。保留分が残っていれば投入
  for (const [tid, warn] of Object.entries(room._qpWarn || {})) {
    if (now < warn.until) continue;
    const blks = (room._qpPending && room._qpPending[tid]) || [];
    const tp = all.find(x => x.id === tid);
    if (blks.length > 0 && tp && tp.alive) {
      for (const b of blks) if (b.lines > 0) qpFlushGarbage(room, tid, b.lines, b.holeCol, b.seriality, b.puyo, b.backfire);
    }
    if (room._qpPending) delete room._qpPending[tid];
    if (room._qpWin) delete room._qpWin[tid];
    delete room._qpWarn[tid];
  }
  // 1秒窓の累積判定: 10行以上は警告開始（3秒後に投入）、1〜9行は即時そのまま投入
  for (const [tid, blks] of Object.entries(room._qpPending || {})) {
    if (room._qpWarn && room._qpWarn[tid]) continue; // 警告中は上の処理に任せる
    const tp = all.find(x => x.id === tid);
    if (!tp || !tp.alive) { delete room._qpPending[tid]; if (room._qpWin) delete room._qpWin[tid]; continue; }
    if (!blks.length) continue;
    const pendingLines = blks.reduce((s, b) => s + b.lines, 0);
    // windup判定はmode/mod倍率を掛ける前の基本量（m倍率は適用済み）
    const pendingBase = blks.reduce((s, b) => s + (b.base !== undefined ? b.base : b.lines), 0);
    // 1秒窓のリセット判定
    let win = room._qpWin && room._qpWin[tid];
    if (!win || now - win.start >= QP_GARBAGE_BATCH_SEC * 1000) {
      if (!room._qpWin) room._qpWin = {};
      win = { start: now, count: 0, delivered: 0 };
      room._qpWin[tid] = win;
    }
    win.count += pendingBase;
    win.delivered = (win.delivered || 0) + pendingLines; // 実配信用（mod倍率後の行数）
    // windup判定はダブルガベージ(2倍)/ラストスタンド(3倍)などmod倍率を掛ける前の基本量で行う
    win.deliveredBase = (win.deliveredBase || 0) + pendingBase;
    if (win.count >= QP_GARBAGE_WARN_MIN && (win.deliveredBase||0) >= QP_GARBAGE_WARN_MIN && !hasMod(room, tid, 'rock')) {
      const _warnMs = (room.roomSettings && room.roomSettings.expertMode && !qpIsNeutralBotId(room, tid)) ? 2000 : QP_GARBAGE_WARN_MS;
      room._qpWarn[tid] = { until: now + _warnMs, lines: win.count };
      // 穴は警告作成時に1回だけ決める（チャンク全共通・矢印表示用にイベントへも乗せる）
      const _wHole0=Math.floor(Math.random()*COLS);
      io.to(tid).emit('qp_garbage_warning', { lines: win.count, warnMs: _warnMs, holeCol: _wHole0 });
      // ペンディング分はwindupチャンクとして配信するためクリア（ホールド経由の二重配信を防ぐ）
      if (room._qpPending) delete room._qpPending[tid];
      // windup: !!から1秒後に4行ずつ0.5秒ごと（最大3回）、残りはまとめてキューへ（チャンクは届ける行数から）
      // windupは「!!」表示から1秒後、0.5秒おきに 4+4+4+余り のチャンクを
      // 通常キューに入れる（即時出現ではない。クライアントのゴミ処理でせり上がる）。
      const wChunks=[]; let wRem=win.delivered||win.count;
      for(let ci=0;ci<3&&wRem>0;ci++){ const c=Math.min(4,wRem); wChunks.push(c); wRem-=c; }
      if(wRem>0)wChunks.push(wRem);
      // 穴は警告作成時に1回だけ決め、全チャンクで共通にする。
      // チャンクごとにランダム穴にすると設定したシリアリティ以上に穴がばらける。
      const _wSer=qpGarbageSeriality(room,tp);
      const _wHole=(typeof _wHole0==='number')?_wHole0:Math.floor(Math.random()*COLS);
      wChunks.forEach((c,ci)=>{
        setTimeout(()=>{
          const tpNow = allPlayers(room).find(x=>x.id===tid);
          if(!tpNow||!tpNow.alive)return;
          console.log('[WINDUP CHUNK]', tid, 'chunk', ci+1+'/'+wChunks.length, 'lines', c, 'at', Date.now()-now, 'ms after warn');
          qpFlushGarbage(room, tid, c, _wHole, _wSer, false, false, false);
        }, 1000+ci*500);
      });
      // windup開始から4秒間のホールド（新規ゴミはキューに入らず5秒後に回される）
      room._qpHold = room._qpHold||{};
      room._qpHold[tid] = { until: now + 4000, blks: [] };
    } else if (pendingLines > 0) {
      for (const b of blks) if (b.lines > 0) qpFlushGarbage(room, tid, b.lines, b.holeCol, b.seriality, b.puyo, b.backfire);
      delete room._qpPending[tid];
    }
  }
  // ── 死んだボットは5秒後に0mから復活 ────────────────────────────
  // （duoのcompanionは復活カウント方式なのでここでは対象外）
  const QP_BOT_REVIVE_MS = 5000;
  for (const bot of room.bots) {
    if (bot._qpCompanion) { bot._diedAt = null; continue; }
    if (bot.alive) { bot._diedAt = null; continue; }
    if (!bot._diedAt) bot._diedAt = Date.now();
    if (now - bot._diedAt < QP_BOT_REVIVE_MS) continue;
    if (bot.stop) bot.stop();
    qpResetBot(bot, Math.floor(Math.random()*1000000));
    const bst = qp.players[bot.id];
    if (bst) { bst.m = 0; bst.climbLevel = 1; bst.climbXp = 0; bst.mFromLines = 0; bst.mFromLinesOwn = 0; bst.mLinesTotal = 0; bst.targetId = null; bst.xpEarnedThisLevel = false; bst.xpDecayPauseUntil = 0; }
    if (bot.resetReplay) bot.resetReplay();
    bot._diedAt = null;
    bot.startAutonomous(400);
    io.to(room._rid).emit('qp_bot_revive', { id: bot.id, name: bot.name });
  }

  // ── duo: 死亡検知 → 生きている相方に復活カウント(10回)をセット ──


  if (qpIsDuo(room) && !qpReviveDisabled(room)) {
    if (!room._qpRevive) room._qpRevive = {};
    const comp = qpGetCompanion(room);
    const humans = room.players;
    const members = comp ? [...humans, comp] : humans;
    for (const m of members) {
      if (m.alive) continue;
      if (room._qpRevive[m.id]) continue;
      const partner = qpGetPartner(room, m.id);
      if (partner && !partner.alive) continue;
      if (partner) {
        const reviveCount = qpReviveCount(room);
        room._qpRevive[m.id] = { from: partner.id, count: reviveCount };
        if (qpMissionReviveActive(room, m.id)) qpResetMissionFor(room, partner.id);
        io.to(room._rid).emit('qp_revive_wait', {
          deadId: m.id, deadName: m.name, byId: partner.id, byName: partner.name,
          remaining: reviveCount, mission: qpMissionReviveActive(room, m.id), isBot: !!m.isBot
        });
      }
    }
  }
  qpBroadcast(room);
}

    const _dpr=Math.max(1,(typeof window!=='undefined'?window.devicePixelRatio:1)||1); // 端末DPR上限で過剰スーパーサンプリング防止
function qpStartTicker(room) {
  qpStopTicker(room);
  qpEnsureState(room);
  room._qpGarbageAccum = Date.now();
  room._qpPending = {};
  room._qpWarn = {};
  room._qpWin = {};
  qpAssignTargets(room);
  qpBroadcast(room);
  room._qpTimer = setInterval(() => {
    const r = rooms[room._rid];
    if (!r || !qpIsQuickRoom(r)) { qpStopTicker(room); return; }
    qpTick(r);
  }, QP_TICK_MS);
}
function qpStopTicker(room) {
  if (room._qpTimer) { clearInterval(room._qpTimer); room._qpTimer = null; }
}

// ── ボットプール ─────────────────────────────────────────────────
// 9体のAPM合わせボット（リプレイ記録 or 通常AI）+ 1体のColdClear 3.0pps
const QP_APM_TARGETS = [40,45,50,55,60,65,70,75,80];
const QP_BOT_COUNT = 20;
const QP_BOT_PPS_BASE = 0.5;
const QP_BOT_PPS_STEP = 0.3;
const QP_MAX_BOTS = QP_BOT_COUNT;

function qpSelectReplay(plays, targetApm, used) {
  const ok = plays.filter(p => !used.has(p));
  if (!ok.length) return null;
  return ok.reduce((best, cur) => Math.abs(cur.apm - targetApm) < Math.abs(best.apm - targetApm) ? cur : best);
}

function qpBuildBotPool(room) {
  const playerName = (room.players[0] && room.players[0].name) || 'PLAYER';
  const plays = qpLoadPlays(playerName);
  const used = new Set();
  const pool = [];
  // ピラミッド状: 0.3〜3.0ppsを2次曲線で配置（弱いbotほど多い=ピラミッドの底が広い）
  for (let i = 0; i < QP_BOT_COUNT; i++) {
    const t = QP_BOT_COUNT > 1 ? i / (QP_BOT_COUNT - 1) : 0.5;
    const botPps = Math.round((0.3 + 1.7 * t * t) * 100) / 100; // 0.3〜2.0pps（ピラミッド）
    pool.push({ kind: 'coldclear', name: `🤖NOVA-${String(i + 1).padStart(2, '0')}`, botPps, level: 5 });
  }
  return pool;
}

function qpInstantiateBots(room) {
  room.bots.forEach(b => { if (b.stop) { try { b.stop(); } catch(e){} } });
  room.bots = [];
  const pool = room.rankedMode ? rankedBotTRs().map(tr => {
    const spec = rankBotSpec(tr);
    spec.name = `🏆${spec.rank}`;
    return spec;
  }) : qpBuildBotPool(room);
  for (const spec of pool) {
    const bag = new Bag(spec.kind === 'replay' ? (spec.replay.seed || room.bagSeed) : room.bagSeed);
    let bot;
    if (spec.kind === 'replay') {
      bot = new ReplayBot(makeBotId(), spec.name, room._rid, bag, spec.replay, spec.botPps, spec.level, !!spec.ppsLock);
    } else {
      bot = new BotPlayer(makeBotId(), spec.name, spec.level, room._rid, bag, null, spec.kind, spec.botPps);
    }
    bot._qpSpec = spec;
    bot._rankSpec = spec;
    bot._rankTR = spec.tr;
    bot.targetVs = spec.targetVs || 0;
    room.bots.push(bot);
  }
  // duo: 人間の相方companion botを1体追加（🧊CC-3.0、PPSはルーム設定）
  const hasHumanPair = !!(room._qpPartner && Object.keys(room._qpPartner).length >= 2);
  if (qpIsDuo(room) && !hasHumanPair && !room.bots.find(b => b._qpCompanion)) {
    const bag = new Bag(room.bagSeed);
    const pps = Math.max(0.5, Math.min(20, parseFloat((room.roomSettings && room.roomSettings.companionPps) || 3.0)));
    // duo: 相方はホストのモードに合わせて生成（puyoならPuyoBot）
    const _hostMode=(room.playerModes&&room.playerModes[room.host])||'tetris';
    let comp;
    if(_hostMode==='puyo'){
      comp=new PuyoBot(makeBotId(), '🧊CC-3.0(puyo)', 5, room._rid, bag, null, 'puyo', pps);
      comp.botType='puyo';
    }else{
      comp=new BotPlayer(makeBotId(), '🧊CC-3.0', 5, room._rid, bag, null, 'coldclear', pps);
    }
    comp._qpCompanion = true;
    room.bots.push(comp);
    if(!room.playerModes)room.playerModes={};
    room.playerModes[comp.id]=(_hostMode==='puyo')?'puyo':'tetris';
    // duo: 相方はホストのMOD選択と統一（生成時に同期）
    const hostMods = (room.playerModLists && room.playerModLists[room.host]) || (room.playerMods && room.playerMods[room.host] ? [room.playerMods[room.host]] : null);
    if (Array.isArray(hostMods) && hostMods.length) {
      const l3 = setModList(room, comp.id, hostMods);
      comp.mod = l3[0] || 'none';
      comp.mods = l3;
    }
  }
  // ボットの初期高度(m)を強さ(botPps)に応じて 0-1000m に分散配置
  // プールは弱い順に並んでいるため、弱いボットを低高度、強いボットを高高度に
  const qp = qpEnsureState(room);
  const botsByStrength = [...room.bots].filter(b => !b._qpCompanion).sort((a, b) => (a.botPps || 0) - (b.botPps || 0));
  // ピラミッド状: 初期mは1〜1500mを2次曲線で低mに多数・高mに少数を配置（pps分布と対応）
  botsByStrength.forEach((bot, i) => {
    const t = botsByStrength.length > 1 ? i / (botsByStrength.length - 1) : 0.5;
    const m = room.rankedMode ? rankTRToM(bot._rankTR) : Math.max(1, Math.round(1500 * t * t * t)); // 1 〜 1500m（ピラミッド・急傾斜で低mに密集）
    const st = qp.players[bot.id];
    if (st) st.m = m;
  });
  // companion は人間と同じゲージを共有するため初期 m は 0
  const comp = room.bots.find(b => b._qpCompanion);
  if (comp) {
    const cst = qp.players[comp.id];
    if (cst) cst.m = 0;
  }
  // 再生成直後のボットを稼働させる（クイックプレイのスタンバイ/試合中に設定変更された場合）
  if (room.quickPlayMode && (room.started || room._qpStandby)) {
    room.bots.forEach(b => b.startAutonomous(200));
  }
}

// ボットの盤面・統計を初期化（新しくウォームアップ/試合を開始）
function qpResetBot(bot, seed) {
  bot._animSeq = (bot._animSeq || 0) + 1;
  bot._cc2Gen = (bot._cc2Gen || 0) + 1;
  bot._cc2Started = false;
  if (bot._animTimer) { clearTimeout(bot._animTimer); bot._animTimer = null; }
  if (seed && typeof Bag === 'function') {
    bot.bag = new Bag(seed);
    // CC2 は hold に 1 枚预先確保（standalone と同じ。engine と hold を同期させるため）
    bot.holdPiece = (bot.botType === 'coldclear') ? bot.bag.next() : null;
    bot.nextQueue = [];
    for (let i = 0; i < 6; i++) bot.nextQueue.push(bot.bag.next());
  }
  bot.board = Array.from({length:ROWS+HIDDEN},()=>Array(bot.cols||COLS).fill(0));
  bot.score = 0; bot.lines = 0; bot.lvl = 1;
  bot.combo = -1; bot.b2b = false; bot.alive = true; bot.ren = 0; bot.locking = false;
  if (!seed || typeof Bag !== 'function') bot.holdPiece = null;
  bot.holdUsed = false; bot.garbageQueue = []; bot._lastGarbageHoleCol = -1;
  bot.pieceCount = 0; bot.lockCount = 0; bot.totalAttackSent = 0; bot.totalGarbageSent = 0;
  bot.totalGarbageCleared = 0; bot.totalGarbageReceived = 0;
  bot.startTime = Date.now();
  bot._lastPlacementAt = Date.now();
  if (typeof bot.resetReplay === 'function') bot.resetReplay();
  bot.spawnPiece();
  if (bot.targetVs > 0 && typeof bot.startStatsTimer === 'function') bot.startStatsTimer();
}

// 全員のクライム状態をリセット（試合ごとに新しい登山）
// ただしボットは自分のm/レベルを維持する（PLAYを押しても1からにならない）
function qpActivateRankBots(room){
  const human = room.players.find(p => !p.isBot) || room.players[0];
  const tr = loadRankData(human ? human.name : 'PLAYER').tr;
  const window = Math.max(1000, tr * 0.4);
  for (const bot of (room.bots || [])) {
    const active = Math.abs((bot._rankTR || 0) - tr) <= window;
    bot.alive = active;
    bot._rankInactive = !active;
    if (active) {
      if (bot.startAutonomous) bot.startAutonomous(200);
    } else if (bot.stop) {
      bot.stop();
    }
  }
}

function qpResetClimb(room) {
  const qp = qpEnsureState(room);
  if (qp.useGauge) {
    const team = qpEnsureTeamGauge(room);
    Object.assign(team, qpInitState());
    room._qpTeam = team;
  } else {
    for (const p of allPlayers(room)) {
      if (p.isBot) continue;
      const st = qp.players[p.id];
      if (st) {
        Object.assign(st, qpInitState());
        if (room.rankedMode) st.m = rankTRToM(loadRankData(p.name).tr);
      }
    }
  }
  if (room.rankedMode) {
    for (const bot of (room.bots || [])) {
      const st = qp.players[bot.id];
      if (st) {
        Object.assign(st, qpInitState());
        st.m = rankTRToM(bot._rankTR || 0);
      }
    }
  }
  room._qpHardDuoEvent = null;
  room._qpHardDuoStepIndex = 0;
  room._qpHardDuoMessiness = 0;
  room._qpEventMessiness = null;
  room._qpEventMessier = null;
  room._qpHardDuoPermanentRows = 0;
  for(const bot of (room.bots||[])){
    if(!Array.isArray(bot.board))continue;
    bot.board._qpPermanentRows=0;
    for(const row of bot.board)if(row)delete row._qpPermanent;
  }
  room._qpHardDuoReceiveBoost = 0;
  room._qpHardDuoReviveHard = false;
  room._qpHardDuoNoRevive = false;
  room._qpPending = {};
  room._qpWarn = {};
  room._qpWin = {};
  room._qpRevive = {};
  room._qpMissions = {};
  room._qpGarbageAccum = Date.now();
  qpAssignTargets(room);
}

const rooms = {};
const lastRoom = {};
const onlinePlayers = {}; // socket.id -> name

// ── Constants (mirror client) ──────────────────────────────────────
const COLS = 10, ROWS = 20, HIDDEN = 7;
// 4Wideモード時のボード幅
const COLS_4WIDE = 4;

// ── MOD helpers ────────────────────────────────────────────────────
// レガシー名（互換）。仕様: ダブルガベージは「受け取るゴミの量」を2倍にする受信側MOD
function applyDoubleGarbage(room, senderId, lines) { return lines; }
// 受信側MODによる受信ゴミ倍率: ダブルガベージ×2（複数可で乗算）
function receiveGarbageMultiplier(room, targetId) {
  // QPプールのボットはプレイヤーのMOD/モードの影響を受けない
  if (qpIsNeutralBotId(room, targetId)) return 1;
  let m = qpHardDuoReceiveMult(room);
  // QPではダブルガベージはキュー投入時に2倍する（1行のみの攻撃が来ない・穴は最低2行ごとにばらける）
  if (!(room && qpIsQuickRoom(room)) && hasMod(room, targetId, 'doubleGarbage')) m *= 2;
  // End MOD: 受けるゴミ量を半分にする（穴だけのゴミになる代わり）
  if (hasMod(room, targetId, 'end')) m *= 0.5;
  return m;
}

// Bad Hole / Warlock MOD: 受ける側の攻撃を半減（ダブルガベージは受信2倍として別計算）
function adjustForTargetMod(room, targetId, lines) {
  if (!room) return lines;
  // QPプールのボットはプレイヤーのMODの影響を受けない
  if (!qpIsNeutralBotId(room, targetId) && (hasMod(room, targetId, 'badhole') || hasMod(room, targetId, 'warlock'))) return Math.max(1, Math.ceil(lines / 2));
  return lines;
}

// プレイヤー/ボット共通の付与可能MOD一覧（複数同時付与可）
const VALID_MODS = ['none','doubleGarbage','allspin','warlock','laststand','badhole','backfire','blazing','tower','helmet','rock','rebound','messiness','gravity','magic','dice','freefall','snow','end','block','exile'];
function sanitizeMod(mod) { return VALID_MODS.includes(mod) ? mod : 'none'; }
function normalizeModList(mods) {
  const arr = Array.isArray(mods) ? mods : (mods ? [mods] : []);
  const out = [];
  for (const m of arr) { const s = sanitizeMod(m); if (s !== 'none' && !out.includes(s)) out.push(s); }
  return out;
}
function getModList(room, id) {
  if (room && room.playerModLists && Array.isArray(room.playerModLists[id])) return room.playerModLists[id];
  const m = room && room.playerMods && room.playerMods[id];
  return (m && m !== 'none') ? [m] : [];
}
function hasMod(room, id, mod) { return getModList(room, id).includes(mod); }
// Blazing MOD: 攻撃側の火力を2倍にしてキューへ入れる（相殺されても送信量は維持）
function senderFireLines(room, senderId, lines) {
  const n = Math.max(0, lines || 0);
  return hasMod(room, senderId, 'blazing') ? n * 2 : n;
}
function setModList(room, id, mods) {
  if (!room.playerMods) room.playerMods = {};
  if (!room.playerModLists) room.playerModLists = {};
  const list = normalizeModList(mods);
  room.playerModLists[id] = list;
  room.playerMods[id] = list[0] || 'none'; // 互換（既存コードが参照する場合に備える）
  return list;
}

const PIECE_SHAPES = {
  I:[[[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],[[0,0,1,0],[0,0,1,0],[0,0,1,0],[0,0,1,0]],[[0,0,0,0],[0,0,0,0],[1,1,1,1],[0,0,0,0]],[[0,1,0,0],[0,1,0,0],[0,1,0,0],[0,1,0,0]]],
  O:[[[0,1,1,0],[0,1,1,0],[0,0,0,0],[0,0,0,0]],[[0,1,1,0],[0,1,1,0],[0,0,0,0],[0,0,0,0]],[[0,1,1,0],[0,1,1,0],[0,0,0,0],[0,0,0,0]],[[0,1,1,0],[0,1,1,0],[0,0,0,0],[0,0,0,0]]],
  T:[[[0,1,0],[1,1,1],[0,0,0]],[[0,1,0],[0,1,1],[0,1,0]],[[0,0,0],[1,1,1],[0,1,0]],[[0,1,0],[1,1,0],[0,1,0]]],
  S:[[[0,1,1],[1,1,0],[0,0,0]],[[0,1,0],[0,1,1],[0,0,1]],[[0,0,0],[0,1,1],[1,1,0]],[[1,0,0],[1,1,0],[0,1,0]]],
  Z:[[[1,1,0],[0,1,1],[0,0,0]],[[0,0,1],[0,1,1],[0,1,0]],[[0,0,0],[1,1,0],[0,1,1]],[[0,1,0],[1,1,0],[1,0,0]]],
  J:[[[1,0,0],[1,1,1],[0,0,0]],[[0,1,1],[0,1,0],[0,1,0]],[[0,0,0],[1,1,1],[0,0,1]],[[0,1,0],[0,1,0],[1,1,0]]],
  L:[[[0,0,1],[1,1,1],[0,0,0]],[[0,1,0],[0,1,0],[0,1,1]],[[0,0,0],[1,1,1],[1,0,0]],[[1,1,0],[0,1,0],[0,1,0]]]
};
const PIECE_TYPES = ['I','O','T','S','Z','J','L'];
const PLAYER_CELL_SET = new Set(PIECE_TYPES);
function isPlayerPlacedCellValue(c){return typeof c==='string'&&PLAYER_CELL_SET.has(c);}
function isGarbageCellValue(c){return c==='G'||c==='R'||c==='X'||(typeof c==='number'&&c>=1&&c<=10);}
function isGarbageOnlyBoard(board){
  let sawGarbage=false;
  for(const row of board){
    for(const c of row){
      if(isPlayerPlacedCellValue(c))return false;
      if(isGarbageCellValue(c))sawGarbage=true;
    }
  }
  return sawGarbage;
}

function seededRng(seed) {
  let s = seed >>> 0;
  const f = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 0x100000000; };
  f.state = () => s;
  return f;
}
class Bag {
  constructor(seed) { this.rng = seededRng(seed || Math.floor(Math.random()*1e6)); this.bag = []; }
  fill() {
    const a = [...PIECE_TYPES];
    for (let i = a.length-1; i > 0; i--) { const j = Math.floor(this.rng()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
    this.bag = a;
  }
  next() { if (!this.bag.length) this.fill(); return this.bag.pop(); }
  // 現在のbag/RNG状態を変えずに次のcount枚を決定的に予測して返す
  peek(count) {
    const out = [];
    let bag = this.bag.slice(); // 現在のbag残り（fill順、popで後ろから取り出される）
    let s = this.rng.state();   // 現在のRNG内部状態をスナップショット
    const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 0x100000000; };
    while (out.length < count) {
      if (!bag.length) {
        const a = [...PIECE_TYPES];
        for (let i = a.length-1; i > 0; i--) { const j = Math.floor(rnd()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
        bag = a;
      }
      out.push(bag.pop());
    }
    return out;
  }
}

function cloneBoard(b) { const c=b.map(r=>{const x=[...r];if(r&&r._qpPermanent)x._qpPermanent=true;return x;});if(b&&b._qpPermanentRows)c._qpPermanentRows=b._qpPermanentRows;return c; }
function getShape(type, rot) { return PIECE_SHAPES[type][((rot%4)+4)%4]; }

function cellsAt(type, rot, row, col) {
  const shape = getShape(type, rot);
  const cells = [];
  for (let r = 0; r < shape.length; r++) for (let c = 0; c < shape[r].length; c++) {
    if (shape[r][c]) cells.push([row + r, col + c]);
  }
  return cells;
}

function isValid(board, type, rot, x, y) {
  const shape = getShape(type, rot);
  const cols = board[0].length;
  for (let r = 0; r < shape.length; r++) for (let c = 0; c < shape[r].length; c++) {
    if (!shape[r][c]) continue;
    const nx = x+c, ny = y+r;
    if (nx < 0 || nx >= cols || ny >= ROWS+HIDDEN) return false;
    if (ny >= 0 && board[ny] && board[ny][nx]) return false;
  }
  return true;
}

function hardDropY(board, type, rot, x, startY) {
  let y = startY;
  while (isValid(board, type, rot, x, y+1)) y++;
  return y;
}

function placePiece(board, type, rot, x, y) {
  const b = cloneBoard(board);
  const shape = getShape(type, rot);
  const cols = board[0].length;
  for (let r = 0; r < shape.length; r++) for (let c = 0; c < shape[r].length; c++) {
    if (!shape[r][c]) continue;
    const ny = y+r, nx = x+c;
    if (ny >= 0 && ny < ROWS+HIDDEN && nx >= 0 && nx < cols) b[ny][nx] = type;
  }
  return b;
}

function clearLines(board) {
  const b = cloneBoard(board);
  const cols = board[0].length;
  const cleared = [];
  for (let r = ROWS+HIDDEN-1; r >= 0; r--) {
    if (!b[r].every(c => c === 'R') && b[r].every(c => c !== 0)) cleared.push(r);
  }
  for (const r of [...cleared].sort((a,v)=>v-a)) { b.splice(r,1); }
  for (let i = 0; i < cleared.length; i++) { b.unshift(Array(cols).fill(0)); }
  qpAnchorHardDuoPermanent(b);
  return { board: b, lines: cleared.length, clearedRows: cleared };
}

function detectTspin(board, type, rot, x, y) {
  if (type !== 'T') return null;
  const cols = board[0].length;
  const corners = [[0,0],[2,0],[0,2],[2,2]];
  const filled = corners.filter(([cx,cy]) => {
    const nx=x+cx, ny=y+cy;
    return (nx<0||nx>=cols||ny<0||ny>=ROWS+HIDDEN)||(ny>=0&&board[ny]&&board[ny][nx]);
  });
  if (filled.length < 3) return null;
  const front = {0:[[0,0],[2,0]],1:[[2,0],[2,2]],2:[[0,2],[2,2]],3:[[0,0],[0,2]]}[rot];
  const ff = front.filter(([cx,cy]) => {
    const nx=x+cx, ny=y+cy;
    return (nx<0||nx>=cols||ny<0||ny>=ROWS+HIDDEN)||(ny>=0&&board[ny]&&board[ny][nx]);
  });
  return ff.length >= 2 ? 'TSPIN' : 'MINI_TSPIN';
}

// S/Z/L/J/Iスピンを検出（着地状態で回転後にスピン判定）
// BOTのallplacement探索で使う: 到達経路にkickが含まれているか、
// または着地状態（下にブロック/床）でスピン確定
function detectSpin(board, type, rot, x, y, wasKicked) {
  if (type === 'T') return detectTspin(board, type, rot, x, y);

  const cols = board[0].length;
  // 着地チェック（下に何かあるか）
  const shape = getShape(type, rot);
  let atBottom = false;
  outer: for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const ny = y + r + 1;
      if (ny >= ROWS + HIDDEN || (ny >= 0 && board[ny] && board[ny][x+c])) {
        atBottom = true;
        break outer;
      }
    }
  }

  if (!atBottom) return null;

  if (type === 'I' && wasKicked && atBottom) return 'ISPIN';
  // S/Z/L/J: only count as spin when wall-kick was required (not plain drop)
  if (type === 'S' && wasKicked && atBottom) return 'SSPIN';
  if (type === 'Z' && wasKicked && atBottom) return 'ZSPIN';
  if (type === 'L' && wasKicked && atBottom) return 'LSPIN';
  if (type === 'J' && wasKicked && atBottom) return 'JSPIN';

  return null;
}

function evaluateBoard(board, linesCleared, spinType, isB2B, combo, level, ren) {
  const cols = board[0].length;
  const heights = Array(cols).fill(0);
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < ROWS+HIDDEN; r++) {
      if (board[r][c]) { heights[c] = ROWS+HIDDEN - r; break; }
    }
  }
  const maxH = Math.max(...heights);
  const sumH  = heights.reduce((a,b)=>a+b,0);
  const avgH  = sumH / cols;

  let garbageRows = 0;
  let garbageBuried = 0;
  let foundGarbage = false;
  for (let r = ROWS+HIDDEN-1; r >= 0; r--) {
    const isGarbage = board[r].some(c => c === 'G');
    if (isGarbage) {
      garbageRows++;
      foundGarbage = true;
    } else if (foundGarbage && board[r].some(c => c !== 0)) {
      garbageBuried++;
    }
  }

  // Holes analysis — dramatically strengthened
  let holes = 0, coveredDepth = 0;
  let floorGaps = 0;
  for (let c = 0; c < cols; c++) {
    let inBlock = false, d = 0;
    for (let r = 0; r < ROWS+HIDDEN; r++) {
      if (board[r][c])  { inBlock = true; d = 0; }
      else if (inBlock) { holes++; d++; coveredDepth += d * d; }
    }
    if (heights[c] > 0 && board[ROWS+HIDDEN-1][c] === 0) {
      let gapDepth = 0;
      for (let r = ROWS+HIDDEN-1; r >= 0; r--) {
        if (!board[r][c]) gapDepth++;
        else break;
      }
      floorGaps += gapDepth * gapDepth;
    }
  }

  // Overhang detection
  let overhangs = 0;
  for (let r = 1; r < ROWS+HIDDEN; r++) {
    for (let c = 0; c < cols; c++) {
      if (board[r-1][c] !== 0 && board[r][c] === 0) {
        let hasHoleBelow = false;
        for (let rr = r; rr < ROWS+HIDDEN; rr++) {
          if (board[rr][c] === 0) { hasHoleBelow = true; break; }
          else break;
        }
        if (hasHoleBelow) overhangs++;
      }
    }
  }

  // Bumpiness
  let bumpiness = 0;
  for (let c = 0; c < cols-1; c++) bumpiness += Math.abs(heights[c]-heights[c+1]);

  let score = 0;

  if (cols <= 4) {
    score += (ren || 0) * 1200;
    score += (combo || 0) * 500;
    if (linesCleared > 0) {
      if (linesCleared === 1) score += 3000;
      else score += 500;
    }
    for (let c = 0; c < cols; c++) {
      const lh = c > 0 ? heights[c-1] : 99;
      const rh = c < cols-1 ? heights[c+1] : 99;
      const wellDepth = Math.min(lh, rh) - heights[c];
      if (wellDepth >= 3) score -= wellDepth * wellDepth * 12;
    }
    score -= bumpiness * 15;
  } else {
    // ── 基本はテトリス消し優先 ───────────────────────────────
    const linePts = [0, 10, 80, 300, 2000];
    score += linePts[Math.min(linesCleared, 4)] || 0;

    // 4ライン(テトリス)を強く優先
    if (linesCleared === 4) score += 1500;
  }

  if (linesCleared > 0 && maxH > 10) score += linesCleared * (maxH - 10) * 40;
  if (spinType && linesCleared > 0) {
    score += linesCleared * 600;
  }
  if (isB2B)   score += 700;
  if (combo>0) score += 70 * combo;

  // ── REN繋ぎロジック ──────────────────────────────────────────
  const currentRen = ren || 0;
  if (currentRen >= 2) {
    // すでにREN中: 1ライン消しで繋ぐことを強く推奨
    if (linesCleared === 1) {
      score += 800 + currentRen * 200; // 繋ぐほどボーナス増加
    } else if (linesCleared === 0) {
      score -= 200; // 消さない=REN途切れ
    }
    // 高さが高い状態でREN中は穴を開けるな
    if (holes > 0 && maxH > 8) {
      score -= 500;
    }
  }
  // RENが繋がりそうな配置を評価（高さ3以上、穴なし、1ライン消し可能）
  if (linesCleared === 1 && currentRen < 2) {
    let renPotential = true;
    for (let c = 0; c < cols; c++) {
      if (heights[c] < 3) { renPotential = false; break; }
      // 穴チェック: 列内に穴があれば潜在力なし
      let inBlock = false;
      for (let r = 0; r < ROWS+HIDDEN; r++) {
        if (board[r][c]) inBlock = true;
        else if (inBlock) { renPotential = false; break; }
      }
      if (!renPotential) break;
    }
    if (renPotential && maxH <= 14) {
      score += 300; // REN開始潜力ボーナス
    }
  }
  if ((currentRen||0) >= 2) score += (currentRen||0) * 120;
  if (linesCleared > 0 && board.every(r=>r.every(c=>c===0))) score += 15000;

  if (garbageRows > 0 && linesCleared > 0) {
    score += linesCleared * garbageRows * 120;
  }

  // ── 穴ペナルティ（超強化） ────────────────────────────────────
  score -= holes        * 1000.0; // 穴は絶対ダメ
  score -= coveredDepth * 150.0;  // 深い穴は致命的
  score -= floorGaps    * 200.0;  // 底の隙間は最悪
  score -= overhangs    * 200.0;  // 張り出しもペナルティ
  score -= bumpiness    * 15.0;
  score -= sumH         * 2.5;

  if (garbageRows > 0) {
    score -= garbageRows * 60;
    score -= garbageBuried * garbageRows * 40;
  }

  if (maxH > 6)  score -= (maxH - 6)  * 20;
  if (maxH > 10) score -= (maxH - 10) * 80;
  if (maxH > 13) score -= (maxH - 13) * 250;

  // I-piece gap penalty
  for (let c = 0; c < cols - 1; c++) {
    const leftWall  = c > 0        ? heights[c-1] : heights[c] + 4;
    const rightWall = c < cols - 2 ? heights[c+2] : heights[c+1] + 4;
    const shaftDepth = Math.min(leftWall, rightWall) - Math.max(heights[c], heights[c+1]);
    if (shaftDepth >= 3) {
      score -= shaftDepth * 60;
    }
  }
  if (maxH > 16) score -= (maxH - 16) * 700;
  if (maxH > 18) score -= (maxH - 18) * 2000;
  if (maxH > 20) score -= (maxH - 20) * 5000;

  // ── 端開けウェル（テトリス用） ─────────────────────────────────
  // 端に2-3列のウェルを作ることを強く推奨（Iミノ用）
  {
    // 左端チェック
    if (heights[0] >= 2 && heights[1] >= 2) {
      const wellDepth = Math.min(heights[0], heights[1]);
      const edgeGap = wellDepth - heights[0]; // 端が深いほど良い
      if (heights[0] > heights[1]) {
        score += Math.min(heights[0] - heights[1], 4) * 80;
      }
    }
    // 右端チェック
    if (heights[cols-1] >= 2 && heights[cols-2] >= 2) {
      if (heights[cols-1] > heights[cols-2]) {
        score += Math.min(heights[cols-1] - heights[cols-2], 4) * 80;
      }
    }
    // 端が最も高い配置をボーナス（テトリス積み用）
    const edgeH = Math.max(heights[0], heights[cols-1]);
    const centerH = heights.slice(1, cols-1).reduce((a,b)=>a+b,0) / Math.max(1, cols-2);
    if (edgeH > centerH && edgeH >= 3) {
      score += (edgeH - centerH) * 30;
    }
  }

  // ウェルは低くても常時評価（maxH制限なし）
  {
    let wellCount = 0;
    let iPieceWells = 0;
    let bestWellCol = -1, bestWellDepth = 0;
    for (let c = 0; c < cols; c++) {
      const lh = c > 0      ? heights[c-1] : 99;
      const rh = c < cols-1 ? heights[c+1] : 99;
      const w = Math.min(lh - heights[c], rh - heights[c]);
      if (w >= 2) {
        wellCount++;
        if (w > bestWellDepth) { bestWellDepth = w; bestWellCol = c; }
      }
      if (w >= 3) iPieceWells++;
    }
    if (bestWellDepth >= 2) {
      const edgeDist = Math.min(bestWellCol, cols-1-bestWellCol);
      const edgeMult = edgeDist === 0 ? 2.0 : edgeDist === 1 ? 1.0 : 0.3;
      score += Math.min(bestWellDepth, 6) * 20 * edgeMult;
    }
    if (wellCount >= 2) score -= (wellCount - 1) * 300;
    // Iミノ専用の深い隙間を複数作らない
    if (iPieceWells >= 2) score -= iPieceWells * 500;
  }

  // T-spin禁止のため評価しない

  const variance = heights.reduce((a,h)=>a+Math.pow(h-avgH,2),0) / cols;
  score -= variance * 6.0;

  // 2次差分（凹凸のギザギザ）を罰す → 平坦で滑らかな積みを促す
  let smoothness = 0;
  for (let c = 1; c < cols-1; c++) smoothness += Math.abs(heights[c+1] - 2*heights[c] + heights[c-1]);
  score -= smoothness * 10.0;

  // 縦積みペナルティ（大幅強化）+ 孤立柱ペナルティ
  for (let c = 0; c < cols; c++) {
    const h = heights[c];
    if (h < 2) continue;
    const lh = c > 0 ? heights[c-1] : 0;
    const rh = c < cols-1 ? heights[c+1] : 0;
    const protrude = h - Math.max(lh, rh);
    if (protrude >= 1) {
      score -= protrude * protrude * 200;
    }
    if (protrude >= 3) {
      score -= protrude * protrude * 50;
    }
    // 孤立柱: 両隣が極端に低い
    if (lh <= 1 && rh <= 1 && h >= 4) {
      score -= h * h * 15;
    }
  }
  for (let c = 0; c < cols; c++) {
    if (heights[c] < 2) continue;
    const topRow = ROWS + HIDDEN - heights[c];
    const lEmpty = c === 0 || !board[topRow][c-1];
    const rEmpty = c === cols-1 || !board[topRow][c+1];
    if (lEmpty && rEmpty && heights[c] >= 3) {
      score -= heights[c] * 30;
    }
  }
  for (let c = 0; c < cols - 1; c++) {
    const leftNeighH  = c > 0        ? heights[c-1] : heights[c+2] || 0;
    const rightNeighH = c < cols - 2 ? heights[c+2] : heights[c-1] || 0;
    const avgNeigh = (leftNeighH + rightNeighH) / 2;
    const gap0 = avgNeigh - heights[c];
    const gap1 = avgNeigh - heights[c+1];
    if (gap0 >= 3 && gap1 >= 3) {
      const pitDepth = Math.min(gap0, gap1);
      score -= pitDepth * pitDepth * 30;
    }
  }

  // T-spin setup potential
  score += evaluateTspinSetup(board, heights);

  return score;
}

// T-spin setup evaluation (looks for actual TSD-ready slots)
function evaluateTspinSetup(board, heights) {
  const cols = board[0].length;
  let bonus = 0;
  for (let c = 1; c < cols-1; c++) {
    const lh = heights[c-1], ch = heights[c], rh = heights[c+1];
    const ld = lh - ch, rd = rh - ch;
    if (ld >= 2 && rd >= 2 && ch >= 2) {
      const bRow = ROWS+HIDDEN - ch;
      if (bRow >= 0 && bRow < ROWS+HIDDEN) {
        const hasL = c > 0      && board[bRow] && board[bRow][c-1];
        const hasR = c < cols-1 && board[bRow] && board[bRow][c+1];
        if (hasL && hasR) bonus += 1200;  // TSD-ready slot
        else if (hasL || hasR) bonus += 500;
        else bonus += 200;
      } else {
        bonus += 200;
      }
    } else if ((ld >= 2 && rd >= 1) || (ld >= 1 && rd >= 2)) {
      bonus += 60;
    }
  }
  return Math.min(bonus, 3000);
}

// SRS wall kick tables
const SRS_KICKS = {
  'I': {
    '0->1': [[1,0],[-2,0],[-2,1],[1,-2]],
    '1->0': [[-1,0],[2,0],[-1,2],[2,-1]],
    '1->2': [[-1,0],[2,0],[-1,-2],[2,1]],
    '2->1': [[-2,0],[1,0],[-2,-1],[1,2]],
    '2->3': [[2,0],[-1,0],[2,-1],[-1,2]],
    '3->2': [[1,0],[-2,0],[1,-2],[-2,1]],
    '3->0': [[1,0],[-2,0],[1,2],[-2,-1]],
    '0->3': [[-1,0],[2,0],[2,1],[-1,-2]],
  },
  'default': {
    '0->1': [[-1,0],[-1,1],[0,-2],[-1,-2]],
    '1->0': [[1,0],[1,-1],[0,2],[1,2]],
    '1->2': [[1,0],[1,-1],[0,2],[1,2]],
    '2->1': [[-1,0],[-1,1],[0,-2],[-1,-2]],
    '2->3': [[1,0],[1,1],[0,-2],[1,-2]],
    '3->2': [[-1,0],[-1,-1],[0,2],[-1,2]],
    '3->0': [[-1,0],[-1,-1],[0,2],[-1,2]],
    '0->3': [[1,0],[1,1],[0,-2],[1,-2]],
  }
};

function tryRotate(board, type, rot, x, y, dir) {
  const toRot = ((rot + dir) % 4 + 4) % 4;
  const key = `${rot}->${toRot}`;
  const kicks = (type === 'I' ? SRS_KICKS['I'] : SRS_KICKS['default'])[key] || [];
  if (isValid(board, type, toRot, x, y)) return { rot: toRot, x, y };
  for (const [kx, ky] of kicks) {
    const nx = x + kx, ny = y + ky;
    if (isValid(board, type, toRot, nx, ny)) return { rot: toRot, x: nx, y: ny };
  }
  return null;
}

// Fast placement finder for AI lookahead:
// Hard-drop only (O(rots*cols)) — no BFS, safe for deep lookahead
// Also tries SRS wall kicks for T-spin detection
function getAllPlacementsFast(board, type) {
  const results = [];
  const visited = new Set();
  const cols = board[0].length;
  const add = (rot, x, wasKicked) => {
    if (!isValid(board, type, rot, x, 0)) return;
    const y = hardDropY(board, type, rot, x, 0);
    const key = `${rot},${x},${y}`;
    if (visited.has(key)) return;
    visited.add(key);
    const spin = detectSpin(board, type, rot, x, y, wasKicked);
    const placed = placePiece(board, type, rot, x, y);
    const { board: cleared, lines } = clearLines(placed);
    results.push({ rot, x, y, board: cleared, lines, spin, type, needsSoftDrop: false });
  };
  for (let rot = 0; rot < 4; rot++) {
    for (let x = -2; x < cols + 2; x++) add(rot, x, false);
  }
  // Spin wall kicks: try each kick offset too
  const kickTypes = ['T', 'S', 'Z', 'L', 'J', 'I'];
  if (kickTypes.includes(type)) {
    for (let fromRot = 0; fromRot < 4; fromRot++) {
      for (const dir of [1, -1]) {
        const toRot = ((fromRot + dir) % 4 + 4) % 4;
        const key2 = `${fromRot}->${toRot}`;
        const kicks = (type === 'I' ? SRS_KICKS['I'] : SRS_KICKS['default'])[key2] || [];
        for (const [kx] of kicks) {
          for (let x = -2; x < cols + 2; x++) {
            // Kick is only meaningful if the piece was actually placeable in the
            // pre-rotation orientation first — otherwise this is a fake spin/reachability
            if (isValid(board, type, fromRot, x, 0)) add(toRot, x + kx, true);
          }
        }
      }
    }
  }
  return results;
}

// Full BFS-based placement finder for the CURRENT piece only (used once per move, not in lookahead)
// Finds ALL reachable placements including those only reachable via soft drop
function getAllPlacementsBFS(board, type) {
  const results = [];
  const lockedKeys = new Set();
  const visitedStates = new Set();
  const queue = [];
  const cols = board[0].length;

  const enqueue = (rot, x, y, wasKicked) => {
    const key = `${rot},${x},${y}`;
    if (visitedStates.has(key)) return;
    visitedStates.add(key);
    queue.push({ rot, x, y, wasKicked });
  };

  // Compute direct-drop positions (for needsSoftDrop flag)
  const directDrop = new Set();
  for (let rot = 0; rot < 4; rot++) {
    for (let x = -2; x < cols + 2; x++) {
      if (!isValid(board, type, rot, x, 0)) continue;
      directDrop.add(`${rot},${x},${hardDropY(board, type, rot, x, 0)}`);
    }
  }

  for (let rot = 0; rot < 4; rot++) {
    for (let x = -2; x < cols + 2; x++) {
      if (isValid(board, type, rot, x, 0)) enqueue(rot, x, 0, false);
    }
  }

  let qi = 0;
  while (qi < queue.length) {
    const { rot, x, y, wasKicked } = queue[qi++];
    for (const [dx, dy] of [[-1,0],[1,0],[0,1]]) {
      const nx = x+dx, ny = y+dy;
      if (isValid(board, type, rot, nx, ny)) enqueue(rot, nx, ny, wasKicked);
    }
    for (const dir of [1, -1]) {
      const res = tryRotate(board, type, rot, x, y, dir);
      if (res) {
        const isKicked = res.x !== x || res.y !== y;
        enqueue(res.rot, res.x, res.y, wasKicked || isKicked);
      }
    }
    if (!isValid(board, type, rot, x, y+1)) {
      const lockKey = `${rot},${x},${y}`;
      if (!lockedKeys.has(lockKey)) {
        lockedKeys.add(lockKey);
        const spin = detectSpin(board, type, rot, x, y, wasKicked);
        const placed = placePiece(board, type, rot, x, y);
        const { board: cleared, lines } = clearLines(placed);
        const needsSoftDrop = !directDrop.has(lockKey);
        results.push({ rot, x, y, board: cleared, lines, spin, type, needsSoftDrop, wasKicked });
      }
    }
  }
  return results;
}

// ── Perfect Clear Solver (4-line PC専用・高性能版) ─────────────────
//
// 設計:
//   1. 盤面が4行以下のときのみ起動
//   2. 既知の4PC openerパターンを最優先で試行
//   3. DFSで全探索（ビームサーチ+積極的剪定）
//   4. PC後はpcCycleカウンタを維持して継続PC狙い
//
// 4PC feasibility:
//   空盤から10ミノで40セル = 4行ぴったり埋まる
//   開幕: I,T,S,Z,L,J,O + 3枚追加 = 10枚で1サイクル
// ─────────────────────────────────────────────────────────────────────

// ── 4x3領域分割PC探索アルゴリズム (無効化) ──────────────────────────────
/*
// 出典: パフェ全列挙アルゴリズム (newjade, テトリスAdventCal2017)
// キーアイデア:
//   1. 4x10フィールドを4x3領域に分割（10列=3+3+3+1）
//   2. 12ブロック埋め→0ブロックへ逆順メモ化再帰
//   3. 隣接領域への「はみ出し」状態を伝播
//   4. 最終領域で壁衝突チェック
// ─────────────────────────────────────────────────────────────────

const PC_PIECE_SHAPES = {
  I: [
    [[0,0],[0,1],[0,2],[0,3]], // rot 0
    [[0,0],[1,0],[2,0],[3,0]], // rot 1
    [[0,0],[0,1],[0,2],[0,3]], // rot 2 (same as 0)
    [[0,0],[1,0],[2,0],[3,0]], // rot 3 (same as 1)
  ],
  O: [
    [[0,0],[0,1],[1,0],[1,1]],
    [[0,0],[0,1],[1,0],[1,1]],
    [[0,0],[0,1],[1,0],[1,1]],
    [[0,0],[0,1],[1,0],[1,1]],
  ],
  T: [
    [[0,0],[0,1],[0,2],[1,1]],
    [[0,0],[1,0],[1,1],[2,0]],
    [[0,1],[1,0],[1,1],[1,2]],
    [[0,1],[1,0],[1,1],[2,1]],
  ],
  S: [
    [[0,0],[0,1],[1,1],[1,2]],
    [[0,0],[1,0],[1,1],[2,1]],
    [[0,0],[0,1],[1,1],[1,2]],
    [[0,0],[1,0],[1,1],[2,1]],
  ],
  Z: [
    [[0,0],[0,1],[1,-1],[1,0]],
    [[0,0],[1,0],[1,1],[2,0]],
    [[0,0],[0,1],[1,-1],[1,0]],
    [[0,0],[1,0],[1,1],[2,0]],
  ],
  J: [
    [[0,0],[0,1],[0,2],[1,0]],
    [[0,0],[1,0],[2,0],[2,-1]],
    [[0,0],[0,1],[0,2],[1,2]],
    [[0,0],[1,0],[1,1],[2,0]],
  ],
  L: [
    [[0,0],[0,1],[0,2],[1,2]],
    [[0,0],[1,0],[2,0],[2,1]],
    [[0,0],[0,1],[0,2],[1,0]],
    [[0,0],[0,1],[1,0],[2,0]],
  ],
};

function getAllPieceRotations(type) {
  const shapes = PC_PIECE_SHAPES[type];
  if (!shapes) return [];
  const seen = new Set();
  const unique = [];
  for (let rot = 0; rot < 4; rot++) {
    const key = shapes[rot].map(([r, c]) => `${r},${c}`).sort().join('|');
    if (!seen.has(key)) {
      seen.add(key);
      unique.push({ rot, blocks: shapes[rot] });
    }
  }
  return unique;
}

// 4x3領域の全埋め組合せを生成（メモ化再帰）
// mask: 現在の埋まり状態（12ビット、列優先: col*4+row）
// filledCount: 埋まっているセル数
// returns: [{ piecesUsed, rightOverflow, placements }]
const _regionFillCache = new Map();

function generateRegionFillings(mask, filledCount, maxPieces) {
  if (filledCount === 12) {
    return [{ piecesUsed: 0, rightOverflow: 0, placements: [] }];
  }
  
  const key = `${mask},${filledCount},${maxPieces}`;
  if (_regionFillCache.has(key)) {
    return _regionFillCache.get(key);
  }
  
  const results = [];
  const emptyBits = [];
  for (let i = 0; i < 12; i++) {
    if (!(mask & (1 << i))) emptyBits.push(i);
  }
  
  // 各ミノの回転を試す
  for (const type of ['I','O','T','S','Z','J','L']) {
    const rotations = getAllPieceRotations(type);
    for (const { rot, blocks } of rotations) {
      // 4x3領域内（列0-2、行0-3）に配置可能な位置を試す
      // 最低1ブロックは領域内に入る必要がある
      for (let baseRow = -3; baseRow <= 3; baseRow++) {
        for (let baseCol = -3; baseCol <= 3; baseCol++) {
          let valid = true;
          let inRegion = false;
          let newMask = mask;
          let newFilled = filledCount;
          let rightOverflow = 0;
          let placements = [];
          
          for (const [dr, dc] of blocks) {
            const r = baseRow + dr;
            const c = baseCol + dc;
            
            if (c >= 3) {
              // 右側にはみ出し
              if (r >= 0 && r < 4) {
                rightOverflow |= (1 << (r + (c) * 4));
              } else {
                valid = false;
                break;
              }
            } else if (c < 0) {
              // 左側にはみ出し（前の領域からの受け取りと衝突）
              valid = false;
              break;
            } else {
              // 領域内
              inRegion = true;
              if (r < 0 || r >= 4) {
                valid = false;
                break;
              }
              const bit = r + c * 4;
              if (mask & (1 << bit)) {
                valid = false; // 既に埋まっている
                break;
              }
              newMask |= (1 << bit);
              newFilled++;
              placements.push({ row: r, col: c });
            }
          }
          
          if (valid && inRegion) {
            const subResults = generateRegionFillings(newMask, newFilled, maxPieces - 1);
            for (const sub of subResults) {
              results.push({
                piecesUsed: sub.piecesUsed + 1,
                rightOverflow: rightOverflow | sub.rightOverflow,
                placements: [{ type, rot, baseRow, baseCol, blocks }, ...sub.placements]
              });
            }
          }
        }
      }
    }
  }
  
  _regionFillCache.set(key, results);
  return results;
}

// メモ化キャッシュをクリア（メモリリーク防止）
function clearRegionFillCache() {
  _regionFillCache.clear();
}

// 4x10フィールドのPC解を領域分割で探索
function findPCByRegionDecomposition(board, pieces, timeLimitMs = 2000) {
  const deadline = Date.now() + timeLimitMs;
  
  // 初期盤面の高さチェック
  let highestRow = -1;
  for (let r = 0; r < ROWS + HIDDEN; r++) {
    if (board[r].some(c => c !== 0)) { highestRow = r; break; }
  }
  const occupiedHeight = highestRow === -1 ? 0 : ROWS + HIDDEN - highestRow;
  if (occupiedHeight > 6) return null; // 6行以下に制限
  
  // フィールドを4x10に正規化（下部4行のみ対象）
  const field = [];
  for (let r = ROWS + HIDDEN - 4; r < ROWS + HIDDEN; r++) {
    field.push([...board[r]]);
  }
  
  // 初期埋まり状態を取得（既にブロックがある場合）
  let initialMask = 0;
  let initialFilled = 0;
  for (let c = 0; c < 10; c++) {
    for (let r = 0; r < 4; r++) {
      if (field[r][c]) {
        initialMask |= (1 << (r + c * 4));
        initialFilled++;
      }
    }
  }
  
  // 領域分割: col 0-2, 3-5, 6-8, 9
  const regionWidths = [3, 3, 3, 1];
  const regionOffsets = [0, 3, 6, 9];
  
  // 領域1から順に解く
  function solveRegion(regionIdx, currentMask, piecesLeft, allPlacements) {
    if (Date.now() > deadline) return null;
    
    if (regionIdx === 4) {
      // 全領域終了: PC達成チェック
      // 全40セルが埋まっているか（ライン消去後）
      if (currentMask === ((1 << 40) - 1)) {
        return allPlacements;
      }
      return null;
    }
    
    const width = regionWidths[regionIdx];
    const offset = regionOffsets[regionIdx];
    
    // この領域の4xwidth部分のマスクを抽出
    let regionMask = 0;
    let regionFilled = 0;
    for (let c = 0; c < width; c++) {
      for (let r = 0; r < 4; r++) {
        const bit = r + (offset + c) * 4;
        if (currentMask & (1 << bit)) {
          regionMask |= (1 << (r + c * 4));
          regionFilled++;
        }
      }
    }
    
    // この領域の埋め方を生成
    const maxPiecesForRegion = Math.min(piecesLeft.length, 6);
    const fillings = generateRegionFillings(regionMask, regionFilled, maxPiecesForRegion);
    
    for (const filling of fillings) {
      if (Date.now() > deadline) return null;
      
      // 右側への溢れを次の領域に伝播
      let nextMask = currentMask;
      // 右側溢れビットを次の領域の位置に変換
      for (let bit = 0; bit < 16; bit++) {
        if (filling.rightOverflow & (1 << bit)) {
          const r = bit % 4;
          const c = Math.floor(bit / 4); // 領域からの相対列
          const absCol = offset + width + c; // 絶対列
          if (absCol < 10) {
            const targetBit = r + absCol * 4;
            if (nextMask & (1 << targetBit)) {
              // 既に埋まっている→衝突
              nextMask = -1;
              break;
            }
            nextMask |= (1 << targetBit);
          }
        }
      }
      if (nextMask === -1) continue;
      
      // 再帰
      const remainingPieces = piecesLeft.slice(filling.piecesUsed);
      const result = solveRegion(regionIdx + 1, nextMask, remainingPieces, [
        ...allPlacements,
        ...filling.placements.map(p => ({
          ...p,
          region: regionIdx,
          absCol: p.col + offset
        }))
      ]);
      if (result) return result;
    }
    
    return null;
  }
  
  return solveRegion(0, initialMask, pieces, []);
}
*/

// ── Perfect Clear Solver v2 ───────────────────────────────────────
// 大幅強化版:
//   - 列連結性チェック（孤立空洞の早期検出）
//   - 埋まりやすさスコアでソート（PC達成方向を優先探索）
//   - 最小必要ミノ数を事前計算して不要な深さを枝刈り
//   - 穴ゼロ厳守（filled列が連続している形のみ通過）
//   - 孤立セル数チェック（T/S/Zで埋められない形を排除）
// ─────────────────────────────────────────────────────────────────

// 盤面の「空きセルの連結成分」が全て4の倍数サイズかチェック
// PCには空きセルが4の倍数で連結されている必要がある
function checkConnectivity(board) {
  const TOTAL = ROWS + HIDDEN;
  const cols = board[0].length;
  const visited = Array.from({length: TOTAL}, () => Array(cols).fill(false));
  const components = [];

  for (let r = 0; r < TOTAL; r++) {
    for (let c = 0; c < cols; c++) {
      if (!board[r][c] && !visited[r][c]) {
        // BFS to find connected empty cells
        let size = 0;
        const queue = [[r, c]];
        visited[r][c] = true;
        let qi = 0;
        while (qi < queue.length) {
          const [cr, cc] = queue[qi++];
          size++;
          for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
            const nr = cr+dr, nc = cc+dc;
            if (nr >= 0 && nr < TOTAL && nc >= 0 && nc < cols && !board[nr][nc] && !visited[nr][nc]) {
              visited[nr][nc] = true;
              queue.push([nr, nc]);
            }
          }
        }
        components.push(size);
      }
    }
  }

  // すべての連結成分が4の倍数サイズでなければPCは不可能
  return components.every(s => s % 4 === 0);
}

// 列ごとの最高ブロック行を返す（高い列=index小）
function getBoardHeights(board) {
  const cols = board[0].length;
  const heights = Array(cols).fill(0);
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < ROWS + HIDDEN; r++) {
      if (board[r][c]) { heights[c] = ROWS + HIDDEN - r; break; }
    }
  }
  return heights;
}

// 盤面の「PC近さスコア」: 低いほど良い（ソート用）
function pcProximityScore(board, filledCells) {
  const cols = board[0].length;
  // 穴・高さ・凸凹度を組み合わせたヒューリスティック
  const heights = getBoardHeights(board);
  const maxH = Math.max(...heights);
  const bumpiness = heights.reduce((a, h, i) => i > 0 ? a + Math.abs(h - heights[i-1]) : a, 0);
  let holes = 0;
  for (let c = 0; c < cols; c++) {
    let inBlock = false;
    for (let r = 0; r < ROWS + HIDDEN; r++) {
      if (board[r][c]) inBlock = true;
      else if (inBlock) holes++;
    }
  }
  // スコアが低いほど良い配置 (ソートで昇順)
  return holes * 100 + bumpiness * 10 + maxH * 5;
}

// 4PCに特化した高速DFS v2
// board: 現在の盤面（0=空）
// pieces: 試すミノ列（最大10）
// timeLimitMs: 時間制限
function findPCSequence(board, pieces, timeLimitMs = 1000) {
  const cols = board[0].length;
  // 盤面の最高行を求める
  let highestRow = -1;
  for (let r = 0; r < ROWS + HIDDEN; r++) {
    if (board[r].some(c => c !== 0)) { highestRow = r; break; }
  }
  const occupiedHeight = highestRow === -1 ? 0 : ROWS + HIDDEN - highestRow;

  // 高すぎる場合は諦める（4PC狙いの場合8行、緊急時は6行まで）
  if (occupiedHeight > 8) return null;

  // 埋まっているセル数
  let filled = 0;
  for (let r = 0; r < ROWS + HIDDEN; r++)
    for (let c = 0; c < cols; c++)
      if (board[r][c]) filled++;

  const limit = Math.min(pieces.length, 10);

  // feasibility check: filled + n*4 が10の倍数になる最小nを求める
  let minPieces = -1;
  for (let n = 1; n <= limit; n++) {
    if ((filled + n * 4) % 10 === 0) { minPieces = n; break; }
  }
  if (minPieces < 0) return null;

  // 初期連結性チェック（空きセルが4の倍数でない列配置は不可能）
  const totalEmpty = ROWS * cols - filled; // visible rows only approx
  // NOTE: 厳密な連結性は初期盤面では省略（速度優先）

  const deadline = Date.now() + timeLimitMs;
  let best = null;

  // ── 高速な盤面評価ヘルパー ────────────────────────────────────
  function getBoardInfo(b) {
    let filled = 0, holes = 0, maxH = 0;
    const heights = Array(cols).fill(0);
    for (let c = 0; c < cols; c++) {
      let inBlock = false, colH = 0;
      for (let r = 0; r < ROWS + HIDDEN; r++) {
        const v = b[r][c];
        if (v) { filled++; inBlock = true; if (!colH) colH = ROWS + HIDDEN - r; }
        else if (inBlock) holes++;
      }
      heights[c] = colH;
      if (colH > maxH) maxH = colH;
    }
    const bumpiness = heights.reduce((a, h, i) => i > 0 ? a + Math.abs(h - heights[i-1]) : a, 0);
    return { filled, holes, maxH, bumpiness, heights };
  }

  // PC到達可能性の高速チェック
  function canReachPC(filledCells, restLen) {
    for (let n = 0; n <= restLen; n++) {
      if ((filledCells + n * 4) % 10 === 0) return true;
    }
    return false;
  }

  function dfs(b, remaining, seq, parentInfo) {
    if (best || Date.now() > deadline) return;
    if (!remaining.length) return;

    const type = remaining[0];
    const rest = remaining.slice(1);

    const placements = getAllPlacementsFast(b, type);
    if (!placements.length) return;

    // PC達成に必要な最小ミノ数を計算（枝刈り用）
    const minForPC = (() => {
      for (let n = 1; n <= remaining.length; n++) {
        if ((parentInfo.filled + n * 4) % 10 === 0) return n;
      }
      return Infinity;
    })();

    // プレースメントをスコアでソート（PC到達が速い順）
    // ライン消去 > 穴ゼロ > 低bumpiness > 低maxH
    const scored = placements.map(p => {
      const info = getBoardInfo(p.board);
      // PC達成ならスコア最高
      if (p.board.every(row => row.every(c => c === 0))) return { p, score: -1e9, info };
      // 穴があったら大ペナルティ
      const holePenalty = info.holes * 200;
      // 高さペナルティ
      const heightPenalty = info.maxH * 8;
      // 凸凹ペナルティ
      const bumpPenalty = info.bumpiness * 12;
      // ライン消去ボーナス
      const lineBonus = p.lines * 80;
      return { p, score: holePenalty + heightPenalty + bumpPenalty - lineBonus, info };
    });
    scored.sort((a, z) => a.score - z.score);

    for (const { p, score, info } of scored) {
      if (best || Date.now() > deadline) return;

      // PC達成チェック
      if (p.board.every(row => row.every(c => c === 0))) {
        best = [...seq, { type, rot: p.rot, x: p.x }];
        return;
      }

      // ── 枝刈り ──────────────────────────────────────────────
      // 1: 高さ制限（4PC圏外）
      if (info.maxH > 8) continue;

      // 2: 穴があったらカット（穴ゼロ厳守）
      if (info.holes > 0) continue;

      // 3: 残りミノでPC到達可能か
      if (!canReachPC(info.filled, rest.length)) continue;

      // 4: 列連結性チェック（隔離された空きセルがあればPC不可）
      // コストが高いので最終段階のみ実施
      if (rest.length <= 3 && info.maxH <= 6) {
        if (!checkConnectivity(p.board)) continue;
      }

      // 5: 孤立セル（幅1の列の深さ）チェック
      // 幅1の溝が3マス以上深ければほぼ埋められない
      let hasDeepShaft = false;
      for (let c = 0; c < cols; c++) {
        const lh = c > 0 ? info.heights[c-1] : 99;
        const rh = c < cols-1 ? info.heights[c+1] : 99;
        const shaft = Math.min(lh, rh) - info.heights[c];
        if (shaft >= 4) { hasDeepShaft = true; break; }
      }
      if (hasDeepShaft) continue;

      if (rest.length > 0) {
        dfs(p.board, rest, [...seq, { type, rot: p.rot, x: p.x }], info);
      }
    }
  }

  const initInfo = getBoardInfo(board);
  dfs(board, pieces.slice(0, limit), [], initInfo);
  return best;
}

// ── 4PC評価ボーナス ────────────────────────────────────────────────
// 盤面がPCに向いているかを評価する追加スコア
function evaluatePC4Fitness(board, heights) {
  let score = 0;
  const cols = board[0].length;
  const maxH = Math.max(...heights);
  const minH = Math.min(...heights);

  // 4行以下ならPCボーナス
  if (maxH <= 4) score += 2000;
  else if (maxH <= 6) score += 800;
  else if (maxH <= 8) score += 200;

  // フラットな盤面を強く評価
  const bumpiness = heights.reduce((a, h, i) => i > 0 ? a + Math.abs(h - heights[i-1]) : a, 0);
  if (bumpiness <= 2) score += 500;
  else if (bumpiness <= 4) score += 200;

  // 穴がゼロなら大ボーナス
  let holes = 0;
  for (let c = 0; c < cols; c++) {
    let hasBlock = false;
    for (let r = 0; r < ROWS + HIDDEN; r++) {
      if (board[r][c]) hasBlock = true;
      else if (hasBlock) holes++;
    }
  }
  if (holes === 0) score += 1000;
  else score -= holes * 500;

  return score;
}

// ── Bot AI decision making ──────────────────────────────────────



function botChoosePlacement(board, type, nextTypes, holdType, b2b, combo, level, botLevel, ren, pcBonus=0, attackMode=false) {
  const cols = board[0].length;
  // ── Garbage detection ──────────────────────────────────────────
  // Count garbage rows and compute max stack height
  let garbageRowCount = 0;
  for (let r = 0; r < ROWS+HIDDEN; r++) {
    if (board[r].some(c => c === 'G')) garbageRowCount++;
  }
  const heights = Array(cols).fill(0);
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < ROWS+HIDDEN; r++) {
      if (board[r][c]) { heights[c] = ROWS+HIDDEN - r; break; }
    }
  }
  const maxHeight = Math.max(...heights);

  // Garbage priority mode: when garbage is significant, boost line-clearing placements
  const garbagePriority = garbageRowCount >= 4 || (garbageRowCount >= 2 && maxHeight >= 12);

  // depth=2 max — depth=3 would be 43000+ calls and hang the server
  // 4wide mode has fewer placements, so we can afford more depth for better REN planning
  let depth = botLevel >= 2 ? 2 : 1;
  if (cols <= 4 && botLevel >= 3) depth = 3;
  
  // Beam width: limits candidates per ply so depth stays fast
  const beamWidth = botLevel >= 5 ? 12 : botLevel >= 4 ? 8 : botLevel >= 3 ? 5 : 3;

  function evalDeep(b, pieces, d, isB2B, cmb, r) {
    if (d === 0 || pieces.length === 0) return evaluateBoard(b, 0, null, false, 0, level, r);
    const pl = getAllPlacementsFast(b, pieces[0]); // fast only in lookahead!
    if (pl.length === 0) return -99999;
    // Beam pruning
    const scored = pl.map(p => {
      const newR = p.lines > 0 ? r + 1 : 0;
      const iB2B2 = isB2B && (p.lines===4||(p.spin&&p.spin!=='MINI_TSPIN'&&p.lines>0));
      const nc = cmb+(p.lines>0?1:0);
      return { p, sc: evaluateBoard(p.board, p.lines, p.spin, iB2B2, nc, level, newR) + addBonuses(p) };
    }).sort((a, b2) => b2.sc - a.sc).slice(0, beamWidth);
    let best = -Infinity;
    for (const { p, sc } of scored) {
      const newR = p.lines > 0 ? r + 1 : 0;
      const iB2B2 = isB2B && (p.lines===4||(p.spin&&p.spin!=='MINI_TSPIN'&&p.lines>0));
      const nc = cmb+(p.lines>0?1:0);
      const fut = d > 1 ? evalDeep(p.board, pieces.slice(1), d-1, iB2B2, nc, newR) * (attackMode ? 1 : 0.6) : 0;
      if (sc + fut > best) best = sc + fut;
    }
    return best;
  }

  function addBonuses(p) {
    let b = 0;
    if (p.lines === 4) b += 3000;
    if (attackMode && p.lines > 0) b += p.lines * 50000;

    // ── B2B構築: テトリス/非ミニスピンの消去はB2Bを持続・開始できる ──
    // 連続B2Bは火力が上がるため、ボットも積極的にB2Bを組むように報酬を与える。
    if (p.lines > 0) {
      const isB2Bable = p.lines === 4 || (p.spin && p.spin !== 'MINI_TSPIN' && p.lines > 0);
      if (isB2Bable) {
        b += b2b ? 1200 : 1800; // 継続より開始のほうが強く報酬（新規B2B立上げ）
      } else if (b2b) {
        b -= 2500;              // B2B切れを避ける
      }
    }

    // PC達成ボーナス
    if (p.board && p.board.every(row => row.every(c => c === 0))) {
      b += (attackMode ? 5000 : 80000) + pcBonus; // PCは最優先
      return b;
    }

    // ── Spin bonus ───────────────────────────────────────────
    if (p.spin === 'TSPIN') b += 8000;
    else if (p.spin === 'MINI_TSPIN') b += 4000;
    else if (p.spin) b += 3000;

    // PC-friendly: pcBonusが大きいとき（pcHuntMode）は
    // 盤面を低く・フラットに保つことを強く報酬
    if (pcBonus > 0 && p.board) {
      const ph = [];
      const cols = p.board[0].length;
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < ROWS + HIDDEN; r++) {
          if (p.board[r][c]) { ph.push(ROWS + HIDDEN - r); break; }
          if (r === ROWS + HIDDEN - 1) ph.push(0);
        }
      }
      b += evaluatePC4Fitness(p.board, ph) * (pcBonus / 60000);
    }

    // Garbage priority: heavily reward any line clear when garbage is threatening
    if (garbagePriority && p.lines > 0) {
      b += p.lines * garbageRowCount * 200;
      if (p.lines >= 2) b += 500;
      if (p.lines >= 4) b += 1500;
    }

    // ── 縦積みペナルティ（常時適用） ─────────────────────────
    if (p.board) {
      const cols = p.board[0].length;
      const ph = [];
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < ROWS + HIDDEN; r++) {
          if (p.board[r][c]) { ph.push(ROWS + HIDDEN - r); break; }
          if (r === ROWS + HIDDEN - 1) ph.push(0);
        }
      }
      for (let c = 0; c < cols; c++) {
        const h = ph[c];
        if (h < 2) continue;
        const lh = c > 0 ? ph[c-1] : 0;
        const rh = c < cols-1 ? ph[c+1] : 0;
        const protrude = h - Math.max(lh, rh);
        if (protrude >= 1) {
          b -= protrude * protrude * 200;
        }
      }
    }
    return b;
  }

  // Jitter: small random noise to avoid perfectly deterministic play
  // Higher botLevel = less jitter. Level5=±20, Level3=±120, Level1=±400
  const jitterAmp = [0, 400, 220, 120, 60, 20, 0][botLevel] || 0;

  // BFS for current piece (finds soft-drop reachable placements)
  function evalPlacementsBFS(useType, useHold, allowSoftDrop) {
    const placements = getAllPlacementsBFS(board, useType);
    let bestScore = -Infinity, bestPlacement = null;
    for (const p of placements) {
      if (!allowSoftDrop && p.needsSoftDrop) continue;
      const newRen = p.lines > 0 ? (ren||0) + 1 : 0;
      const iB2B = b2b && (p.lines===4||(p.spin&&p.spin!=='MINI_TSPIN'&&p.lines>0));
      const nc = combo + (p.lines > 0 ? 1 : 0);
      let sc = evaluateBoard(p.board, p.lines, p.spin, iB2B, nc, level, newRen);
      sc += addBonuses(p);
      if (depth >= 2 && nextTypes.length > 0)
        sc += evalDeep(p.board, nextTypes, depth-1, iB2B, nc, newRen) * 0.6;
      sc += (Math.random() * 2 - 1) * jitterAmp;
      if (sc > bestScore) { bestScore = sc; bestPlacement = { ...p, useHold }; }
    }
    // ソフトドロップなしの配置がない場合は許可する
    if (!bestPlacement && !allowSoftDrop) {
      return evalPlacementsBFS(useType, useHold, true);
    }
    return { bestScore, bestPlacement };
  }

  const { bestScore: sc1, bestPlacement: p1 } = evalPlacementsBFS(type, false);
  let result = p1, resultScore = sc1;

  const holdPenalty = botLevel >= 4 ? 0 : botLevel >= 3 ? 40 : 100;
  let p2 = null, bestPA = null;

  if (holdType) {
    const { bestScore: sc2, bestPlacement: p2_ } = evalPlacementsBFS(holdType, true);
    p2 = p2_;
    if (p2 && sc2 - holdPenalty > resultScore) { result = p2; resultScore = sc2 - holdPenalty; }
  } else if (nextTypes.length > 0) {
    const placementsNext = getAllPlacementsBFS(board, nextTypes[0]);
    let bestScoreA = -Infinity;
    for (const p of placementsNext) {
      const newRen = p.lines > 0 ? (ren||0) + 1 : 0;
      const iB2B = b2b && (p.lines===4||(p.spin&&p.spin!=='MINI_TSPIN'&&p.lines>0));
      const nc = combo + (p.lines > 0 ? 1 : 0);
      let sc = evaluateBoard(p.board, p.lines, p.spin, iB2B, nc, level, newRen);
      sc += addBonuses(p);
      if (depth >= 2 && nextTypes.length > 1)
        sc += evalDeep(p.board, nextTypes.slice(1), depth-1, iB2B, nc, newRen) * 0.6;
      if (sc > bestScoreA) { bestScoreA = sc; bestPA = { ...p, useHold: true }; }
    }
    if (bestPA && bestScoreA - holdPenalty > resultScore) {
      result = bestPA;
    }
  }

  // ── Survival check: force line clears when death imminent ──
  {
    const nextType = nextTypes.length > 1 ? nextTypes[1] : type;
    const cols = board[0].length;
    const spawnX = Math.floor((cols - 4) / 2);
    const spawnY = HIDDEN - 2;
    const canSpawn = (b) => isValid(b, nextType, 0, spawnX, spawnY);

    if (result && !canSpawn(result.board)) {
      // Current best leads to death — find a line-clear alternative
      const alts = [p1, p2, bestPA].filter(p => p && p !== result && p.board);
      let emergency = null;
      // Prefer line-clear placements (extend combo → defer garbage)
      for (const p of alts) {
        if (p.lines > 0 && (!emergency || p.score > emergency.score)) emergency = p;
      }
      // Fallback: any other placement
      if (!emergency) {
        for (const p of alts) {
          if (!emergency || p.score > emergency.score) emergency = p;
        }
      }
      if (emergency) result = emergency;
    }
  }

  return result;
}

// ── BotPlayer ──────────────────────────────────────────────────────
class BotPlayer {
  constructor(id, name, level, roomId, bag, customCode, botType = 'normal', botPps = null) {
    this.id = id; this.name = name; this.level = level; this.roomId = roomId;
    this.isBot = true; this.botLevel = level;
    this.botType = botType === 'allspin' ? 'allspin' : (botType === 'coldclear' ? 'coldclear' : 'normal');
    const room = rooms[roomId];
    this.botPps = (typeof botPps === 'number' && botPps > 0) ? botPps
      : (room && room.roomSettings && room.roomSettings.botPps) || 2.5;
    this.targetVs = 0;
    // Determine column count from the room if possible, otherwise default to 10
    this.cols = (room && room.roomSettings && room.roomSettings.fourWideMode) ? COLS_4WIDE : COLS;
    this.board = Array.from({length:ROWS+HIDDEN},()=>Array(this.cols).fill(0));
    this.bag = bag;
    this.nextQueue = [];
    // CC2 は TBP 仕様上 hold に 1 枚预先に確保されている前提（standalone と同じ）。
    // サーバーは hold が空のままだと「ホールドで next[0]  pulled up」になり
    // engine 側と 1 枚ずれるため、CC2 bot だけ開始時に hold へ 1 枚確保する。
    this.holdPiece = (this.botType === 'coldclear') ? this.bag.next() : null;
    for (let i = 0; i < 6; i++) this.nextQueue.push(this.bag.next());
    this.holdUsed = false;
    this.score = 0; this.lines = 0; this.lvl = 1;
    this.combo = -1; this.b2b = false; this.alive = true; this.ren = 0; this.locking = false;
    this.garbageQueue = [];
    this._lastGarbageHoleCol = -1;
    this.thinkTimer = null;
    this.currentPiece = null;
    // Custom bot code
    this.customCode = customCode || null;
    this._customFn = null;
    if (this.customCode) {
      try {
        // If the user defines function decide(state){...}, call it.
        // Otherwise just evaluate the code directly.
        this._customFn = new Function('state', this.customCode + '\nreturn (typeof decide==="function"?decide(state):void 0);');
      }
      catch(e) {
        console.warn(`[BOT] Invalid custom code for ${name}:`, e.message);
        // パースエラーをルーム全員へ通知
        const room = rooms[roomId];
        if (room) io.to(roomId).emit('bot_code_error', { type: 'parse', botName: name, message: e.message });
      }
    }
    // PC hunt state
    this.pcHuntMode = true;      // 常時PC狙いモード
    this.pcPiecesPlaced = 0;     // 累計配置数
    this.pcCycle = 0;            // 何回目のPCサイクルか
    this.pcFailed = 0;           // 連続失敗回数（多すぎたら一時停止）
    this.lastPlacements = [];
    this._pcSeq = null;
    this._pcSeqIndex = 0;
    this._pcSearching = false;
    this._pcSearchFailed = false;
    this._pcShogiCatchUp = 0;
    this._pcStartRow = 0;
    this._pcSkipUntilBag = 0; // PC失敗後、このbag数まで再探索をスキップ
    this._pcRetried = false;   // 1回リトライ済みか

    // Spin search state
    this._spinSearching = false;     // 探索中フラグ
    this._spinSeq = null;            // 実行中の手順 [{x,y,rot,usedHold,moves},...]
    this._spinSeqIndex = 0;          // 現在の手順インデックス
    this._spinSearchFailed = false;  // 探索失敗フラグ
    this._spinPhase = 0;             // 0=初回2回スピン, 1=積んでから2回スピン
    this._spinStartRow = 0;          // spin探索盤面のゲーム内開始行
    this._spinStackRemaining = 0;    // 探索失敗後、通常AIで積む残りミノ数
    this._spinGiveUp = false;        // 最大リトライ到達後は永久に通常AI

    // Stats tracking
    this.startTime = Date.now();
    this.pieceCount = 0;
    this.lockCount = 0;
    this.totalAttackSent = 0;
    this.totalGarbageSent = 0;
    this.totalGarbageCleared = 0;
    this.totalGarbageReceived = 0;
    this.pps = 0;
    this.apm = 0;
    this.vs = 0;
    this.b2bCount = 0;

    this.spawnPiece();
  }

  // PPS制御: ユーザー設定のbotPpsに基づく遅延（0.5〜3.0 PPS）
  get thinkDelay() {
    if (this.botPps && this.botPps > 0) return 1000 / this.botPps;
    return [0, 2200, 1400, 700, 280, 80][this.level] || 400;
  }
  get moveStepDelay() { return [0, 120, 80, 45, 20, 8][this.level] || 40; }

  // システム側で確定した「次21ミノ」キュー（currentを除く、次に実際にスポーンされる21枚）
  // allspinスピン探索と通常AIの両方に同じキューを供給するための共通API。
  _nextQueue21() {
    const q = [...this.nextQueue];
    const need = Math.max(0, 21 - q.length);
    if (need > 0) q.push(...this.bag.peek(need));
    return q;
  }

  refreshStats(){
    const elapsedSec = Math.max(0.001, (Date.now() - this.startTime) / 1000);
    if (elapsedSec <= 1) return false;
    this.pps = (this.lockCount || 0) / elapsedSec;
    this.apm = (this.totalAttackSent / elapsedSec) * 60;
    this.vs = ((this.totalAttackSent + this.totalGarbageCleared) / Math.max(1, this.lockCount || 1)) * this.pps * 100;
    this.tuneVsPps();
    return true;
  }
  tuneVsPps(){
    if (!this.targetVs || this.targetVs <= 0) return;
    const now = Date.now();
    if (!this._vsTuneAt) { this._vsTuneAt = now; return; }
    if (now - this._vsTuneAt < 4000) return;
    this._vsTuneAt = now;
    if ((this.lockCount || 0) < 15) return;
    if ((now - this.startTime) < 10000) return;
    const cur = this.vs || 0;
    if (!(cur > 0)) return;
    this._vsAvg = (this._vsAvg == null) ? cur : (this._vsAvg * 0.6 + cur * 0.4);
    const avg = Math.max(0.1, this._vsAvg);
    let factor = 1 + 0.2 * (this.targetVs / avg - 1);
    factor = Math.max(0.97, Math.min(1.03, factor));
    const specPps = (this._rankSpec && this._rankSpec.rankPps > 0) ? this._rankSpec.rankPps
      : ((this._rankSpec && this._rankSpec.botPps > 0) ? this._rankSpec.botPps : 0);
    if (specPps > 0 && !(this._tuneBasePps > 0)) this._tuneBasePps = specPps;
    const base = this._tuneBasePps > 0 ? this._tuneBasePps : this.botPps;
    const next = Math.max(base * 0.9, Math.min(base * 1.1, this.botPps * factor));
    this.botPps = Math.max(0.1, Math.min(4.0, next));
  }
  startStatsTimer(){
    // ゴミ定期適用タイマー（設置を待たずに投入待ちゴミを盤面へ反映）
    if (!this._garbageTimer) {
      this._garbageTimer = setInterval(()=>this._garbageTickerTick(), 400);
    }
    if (this._statsTimer) return;
    this._statsTimer = setInterval(()=>{
      if (!this.alive) return;
      if (!this.refreshStats()) return;
      io.to(this.roomId).emit('bot_stats_update',{id:this.id,pps:this.pps,apm:this.apm,vs:this.vs});
    },250);
  }
  stopStatsTimer(){
    if (this._statsTimer){clearInterval(this._statsTimer);this._statsTimer=null;}
    if (this._garbageTimer){clearInterval(this._garbageTimer);this._garbageTimer=null;}
  }
  spawnPiece() {
    this.pieceCount++;
    this.refreshStats();
    const type = this.nextQueue.shift();
    this.nextQueue.push(this.bag.next());
    const spawnX = Math.floor((this.cols - 4) / 2);
    const spawnY = HIDDEN - 2;
    this.currentPiece = { type, rotation: 0, x: spawnX, y: spawnY };
    this.holdUsed = false;
    if (!isValid(this.board, type, 0, spawnX, spawnY)) {
      this.alive = false;
      const room = rooms[this.roomId];
      if (room) {
        io.to(this.roomId).emit('player_dead', { id: this.id, name: this.name });
        checkGameEnd(this.roomId);
      }
    }
  }

  // 盤面の実効高さを返す
  _boardHeight() {
    for (let r = 0; r < ROWS + HIDDEN; r++)
      if (this.board[r].some(c => c !== 0)) return ROWS + HIDDEN - r;
    return 0;
  }

  // PCソルバーを試行し、手順を返す（なければnull）
  // nextを最大限活用して多くの組み合わせを試す
  /*
  _tryFindPC(timeLimitMs) {
    const h = this._boardHeight();
    if (h > 8) return null; // 8行超は諦める

    const cur = this.currentPiece.type;
    const next = this.nextQueue.slice(0, 9); // 最大9枚先読み
    const hold = this.holdPiece;

    // 試す組み合わせを優先順位付きでリスト化
    // [ピース列, holdFirstフラグ, 説明]
    const candidates = [];

    // パターン1: current → next（最基本）
    candidates.push({ pieces: [cur, ...next], holdFirst: false });

    if (hold) {
      // パターン2: hold → current → next（holdを先に使う）
      candidates.push({ pieces: [hold, cur, ...next.slice(0, 8)], holdFirst: true });

      // パターン3: current → hold → next（holdをnext[0]の代わりに使う）
      // holdをnext[0]の位置に差し込む
      candidates.push({ pieces: [cur, hold, ...next.slice(0, 8)], holdFirst: false, swapHold: true });
    } else if (next.length > 0) {
      // holdなし: next[0]をholdとして先使いするパターン
      // (current → next[1..] + next[0]ホールド保留)
      candidates.push({ pieces: [cur, next[0], ...next.slice(1, 9)], holdFirst: false });
    }

    // 各候補に時間を配分して試行
    const timePerCandidate = Math.floor(timeLimitMs / candidates.length);
    const startTime = Date.now();

    for (const cand of candidates) {
      // 残り時間が少なければ打ち切り
      const elapsed = Date.now() - startTime;
      if (elapsed >= timeLimitMs - 10) break;

      const remaining = timeLimitMs - elapsed;
      const allocate = Math.min(timePerCandidate, remaining);

      // 1. 領域分割アルゴリズムを試行（高速な解候補生成）
      const regionResult = findPCByRegionDecomposition(this.board, cand.pieces, allocate * 0.6);
      if (regionResult && regionResult.length > 0) {
        // 領域分割結果をDFS形式に変換
        const seq = regionResult.map(p => ({
          type: p.type,
          rot: p.rot,
          x: p.baseCol !== undefined ? p.baseCol : p.col
        }));
        return { seq, holdFirst: cand.holdFirst };
      }

      // 2. フォールバック: 既存DFS（残り時間で実行）
      const dfsTime = Math.max(50, remaining - allocate * 0.6);
      const seq = findPCSequence(this.board, cand.pieces, dfsTime);
      if (seq && seq.length > 0) {
        return { seq, holdFirst: cand.holdFirst };
      }
    }

    return null;
  }
  */

  _buildCustomState() {
    const room = rooms[this.roomId];
    const opponents = room ? [...room.players, ...room.bots]
      .filter(p => p.id !== this.id && p.alive)
      .map(p => ({
        name: p.name,
        board: p.board ? p.board.map(r => [...r]) : null,
        score: p.score || 0,
        lines: p.lines || 0,
        level: p.level || 1,
        alive: p.alive,
        combo: p.combo !== undefined ? p.combo : 0,
        b2b: !!p.b2b,
        isBot: !!p.isBot
      })) : [];
    const board = this.board.map(r => [...r]);
    const cols = this.cols;
    const spawnX = Math.floor((cols - 4) / 2);
    return {
      board,
      currentPiece: { ...this.currentPiece },
      nextQueue: this.nextQueue.slice(0, 5).map(t => t),
      holdPiece: this.holdPiece ? { type: this.holdPiece } : null,
      combo: Math.max(0, this.combo),
      b2b: this.b2b,
      lines: this.lines,
      score: this.score,
      level: this.lvl,
      ren: this.ren,
      garbageQueue: this.garbageQueue.map(g => ({ ...g })),
      opponents,
      cols,
      rows: ROWS,
      isFourWide: cols <= 4,
      bagRemaining: [...this.bag.bag],
      helpers: {
        getSpawnState: (type) => ({ x: spawnX, y: HIDDEN - 2, rotation: 0 }),
        canPlace: (type, x, y, rot) => isValid(board, type, rot, x, y),
        hardDropY: (type, x, rot) => hardDropY(board, type, rot, x, 0),
        simulateDrop: (type, x, rot) => {
          const placements = getAllPlacementsBFS(board, type);
          const r = ((rot % 4) + 4) % 4;
          const match = placements.find(p => p.rot === r && p.x === x);
          if (match) return { x: match.x, y: match.y, rotation: match.rot, wasKicked: !!match.wasKicked, spin: match.spin };
          const y = hardDropY(board, type, rot, x, 0);
          return { x, y, rotation: rot, wasKicked: false, spin: null };
        }
      }
    };
  }

  // Level 5 AI に直接フォールバック（再帰を避ける）
  _fallbackAI(onDone) {
    const placement = botChoosePlacement(
      this.board, this.currentPiece.type,
      this._nextQueue21(),
      this.holdPiece,
      this.b2b, Math.max(0, this.combo),
      this.lvl, 5, this.ren, 0
    );
    if (placement) {
      this.executePlacement(placement, onDone);
    } else if (onDone) {
      onDone();
    }
  }

  _tryPCFinder(onDone) {
    const h = this._boardHeight();
    if (h > 4) return false;

    // 探索失敗後、7巡目（bag数7）まで再探索をスキップ
    if (this._pcSearchFailed) {
      if (!this._pcRetried) {
        // 1回目の失敗 → リトライ許可
        this._pcRetried = true;
        this._pcSearchFailed = false;
      } else {
        // 2回目の失敗 → 7巡目までスキップ
        this._pcSearchFailed = false;
        this._pcSkipUntilBag = this.pcCycle + 7;
        this._pcRetried = false;
        return false;
      }
    }
    // まだスキップ期間中
    if (this._pcSkipUntilBag > 0 && this.pcCycle < this._pcSkipUntilBag) {
      return false;
    }

    // PC対象: 下部4行のみ（空盤なら4行、それ以上ならh行）
    const pcHeight = Math.max(h, 4);
    const startRow = ROWS + HIDDEN - pcHeight;

    // 空きセル数が4の倍数かチェック（下部pcHeight行のみ）
    let emptyCells = 0;
    for (let r = startRow; r < ROWS + HIDDEN; r++)
      for (let c = 0; c < this.cols; c++)
        if (!this.board[r][c]) emptyCells++;
    if (emptyCells % 4 !== 0) return false;

    // キャッシュされたソリューションがあれば手を進める
    if (this._pcSeq && this._pcSeqIndex < this._pcSeq.length) {
      return this._followPCSeq(onDone);
    }
    // ソリューション使い切り → 通常AIへ
    if (this._pcSeq) { this._pcSeq = null; return false; }

    // 探索中（非同期） → 何もしない
    if (this._pcSearching) {
      const room = rooms[this.roomId];
      if (room && room.shogiMode) this._pcShogiCatchUp++;
      return true;
    }

    // ── 新規探索開始 ──
    this._pcSearching = true;
    this._pcStartRow = startRow;

    console.log(`[PC-Finder] ${this.name}: 探索開始 h=${h}, emptyCells=${emptyCells}, startRow=${startRow}`);

    const room = rooms[this.roomId];
    if (room) {
      io.to(this.roomId).emit('bot_pc_searching', { id: this.id, name: this.name, emptyCells });
    }

    // 下部pcHeight行の0/1盤面
    const boardPC = [];
    for (let r = startRow; r < ROWS + HIDDEN; r++) {
      boardPC.push(this.board[r].map(c => c ? 1 : 0));
    }

    // キュー構築: current + next + bag残りをpeek
    const queueSnap = [this.currentPiece.type, ...this.nextQueue.slice(0, 6)];
    for (let i = this.bag.bag.length - 1; i >= 0; i--) queueSnap.push(this.bag.bag[i]);
    const holdSnap = this.holdPiece;
    const colsSnap = this.cols;

    const self = this;
    setTimeout(() => {
      try {
        const result = TetrisPCFinder.findPerfectClear({
          board: boardPC, queue: queueSnap, hold: holdSnap,
          width: colsSnap, timeLimitMs: 10000, nodeBudget: 5000000
        });

        self._pcSearching = false;
        console.log(`[PC-Finder] ${self.name}: 探索完了 success=${result.success}, nodes=${result.nodesUsed || 0}, reason=${result.reason || 'none'}`);

        if (room) {
          io.to(self.roomId).emit('bot_pc_result', {
            id: self.id, name: self.name,
            success: result.success, nodesUsed: result.nodesUsed || 0,
            reason: result.reason || null
          });
        }

        if (result.success && result.solution.length > 0) {
          self._pcSeq = result.solution;
          self._pcSeqIndex = 0;
        } else {
          self._pcSearchFailed = true;
        }
      } catch (e) {
        self._pcSearching = false;
        self._pcSearchFailed = true;
        console.error('[PC-Finder] Error:', e.message);
      }

      if (onDone) onDone();

      // ショギモード: 探索完了後に自発的にthinkを再開
      const room2 = rooms[self.roomId];
      if (room2 && room2.shogiMode && self._pcSeq) {
        setTimeout(() => { if (self.alive) self.think(() => {}); }, 50);
      }
    }, 0);

    return true;
  }

  _followPCSeq(onDone) {
    const step = this._pcSeq[this._pcSeqIndex];
    const useHold = step.usedHold || step.piece !== this.currentPiece.type;
    const bfsPlacements = getAllPlacementsBFS(this.board, step.piece);
    const rowOffset = this._pcStartRow; // PC finderのサブボード開始行

    for (const p of bfsPlacements) {
      const gameCells = cellsAt(step.piece, p.rot, p.y, p.x);
      // PC finderの座標はサブボード内相対 → ゲーム座標に変換して照合
      const match = step.cells.every(([sc, sr]) =>
        gameCells.some(([gr, gc]) => gr === sr + rowOffset && gc === sc)
      );
      if (match) {
        this._pcSeqIndex++;
        if (this._pcSeqIndex >= this._pcSeq.length) this._pcSeq = null;
        this.executePlacement({ ...p, useHold }, onDone);
        return true;
      }
    }

    // 配置見つからず → 探索無効、通常AIへ
    this._pcSeq = null;
    return false;
  }

  // ── Spin Search (allspin-bot) ─────────────────────────────────────
  // 2回スピン探索→実行→再度探索。無理なら7ミノ積んでから再度探索。
  _trySpinSearch(onDone) {
    // 実行中シーケンスがあれば進める
    if (this._spinSeq && this._spinSeqIndex < this._spinSeq.length) {
      return this._followSpinSeq(onDone);
    }
    if (this._spinSeq) { this._spinSeq = null; }

    // 探索中 → 何もしない
    if (this._spinSearching) return true;

    // 積み込み中 → 通常AIで1ミノ消費（残数減）
    if (this._spinStackRemaining > 0 && !this._spinSearchFailed) {
      this._spinStackRemaining--;
      return false; // 通常AIで積む
    }

    // 探索失敗 → 7ミノ積んでから再探索（最大3回まで）
    if (this._spinSearchFailed) {
      this._spinSearchFailed = false;
      if (!this._spinGiveUp && this._spinPhase <= 3) {
        this._spinStackRemaining = 7;
        this._spinPhase++;
        console.log(`[SpinSearch] ${this.name}: 7ミノ積み込み→再探索 (phase=${this._spinPhase})`);
      } else {
        this._spinGiveUp = true;
        console.log(`[SpinSearch] ${this.name}: 最大リトライ到達、通常AIへ`);
      }
      return false;
    }

    // 永久に諦めた → 通常AIへ
    if (this._spinGiveUp) return false;

    // ── 新規探索開始 ──
    this._spinSearching = true;
    console.log(`[SpinSearch] ${this.name}: 探索開始 phase=${this._spinPhase} (spins=2)`);

    // 探索は「スタック+数行の空き」を含むウィンドウに切り詰める(下12行)
    const boardSpin = [];
    const SEARCH_ROWS = 12;
    for (let r = ROWS + HIDDEN - SEARCH_ROWS; r < ROWS + HIDDEN; r++) {
      boardSpin.push(this.board[r].map(c => c ? 1 : 0));
    }
    const spinStartRow = ROWS + HIDDEN - SEARCH_ROWS;

    // 実キュー(current+next+bag预测)を構築する。
    // PC探索(下記)と同じく、次に実際にスポーンされるミノ列を決定的に予測して渡すことで、
    // プランがランダムな架空キューを参照せず、実行時に「配置見つからず」になるのを防ぐ。
    // 通常AIと同じ「システム側で固定した次21ミノ」を使う（キュー一貫性）。
    const queueSnap = this._nextQueue21();
    const holdSnap = this.holdPiece;
    const currentSnap = this.currentPiece && this.currentPiece.type;
    const self = this;

    setTimeout(() => {
      try {
        const beamWidth = self._spinPhase >= 2 ? 80 : 30;
        const makeOpts = (spins) => ({
          maxPieces: 12,
          beamWidth,
          hold: holdSnap,
          limit: 10,
          current: currentSnap,
          next: queueSnap,
          spins,
          diversify: true,
          attempts: 1,
          timeLimitMs: 20000,
        });

        // 1. 実キュー(current+next)で2回スピンを探索(即実行可能なプラン)
        let result = AllSpinSearch.findSpinPlan(boardSpin, makeOpts(2));
        let foundSpins = 2;

        // 2. 見つからなければ1回スピンで再試行
        if (result.length === 0) {
          console.log(`[SpinSearch] ${self.name}: 2回スピン見つからず、1回スピンで再探索`);
          result = AllSpinSearch.findSpinPlan(boardSpin, makeOpts(1));
          foundSpins = 1;
        }

        self._spinSearching = false;
        console.log(`[SpinSearch] ${self.name}: 探索完了 ${result.length}件 (spins=${foundSpins})`);

        if (result.length > 0) {
          // 1位を実行
          const best = result[0];
          self._spinSeq = best.plan;
          self._spinSeqIndex = 0;
          self._spinStartRow = spinStartRow;
          self._spinPhase = 0; // 成功したらリセット
          self._spinStackRemaining = 0;
          self._spinGiveUp = false;
          console.log(`[SpinSearch] ${self.name}: ${best.label} (${best.piecesUsed}ミノ, start=${best.startPiece})`);
        } else {
          self._spinSearchFailed = true;
          console.log(`[SpinSearch] ${self.name}: 候補なし`);
        }
      } catch (e) {
        self._spinSearching = false;
        self._spinSearchFailed = true;
        console.error('[SpinSearch] Error:', e.message);
      }
      if (onDone) onDone();
    }, 0);

    return true;
  }

  _followSpinSeq(onDone) {
    const step = this._spinSeq[this._spinSeqIndex];
    const pieceType = step.piece;
    const wantHold = !!step.usedHold;

    // 実際にそのstepで設置されるのは、ホールドを使った場合は
    // 「交換後/ホールド空きからのスポーン後」のミノになる。
    // プランは実キュー(base.nextQueue + bag.peek)を元に作られているため、
    // この「実配置ミノ」が step.piece と一致する場合のみ実行する。
    let placedType;
    if (wantHold) {
      if (this.holdPiece) placedType = this.holdPiece;        // 交換後 = ホールド側
      else placedType = this.nextQueue[0] || this.holdPiece;  // 空ホールド: 次をスポーン
    } else {
      placedType = this.currentPiece.type;
    }

    if (placedType !== pieceType) {
      console.log(`[SpinSearch] ${this.name}: 実配置ミノ不一致 (plan=${pieceType}, 実際=${placedType}, hold=${this.holdPiece}, next0=${this.nextQueue[0]})`);
      this._spinSeq = null;
      return false;
    }

    // rot変換: allspin-search('0','R','2','L') → game(0,1,2,3)
    const rotMap = { '0': 0, 'R': 1, '2': 2, 'L': 3 };
    const targetRot = rotMap[step.rot] !== undefined ? rotMap[step.rot] : parseInt(step.rot) || 0;

    // y座標変換: plan(0-11) → game(_spinStartRow+plan.y)
    const targetY = step.y + (this._spinStartRow || (ROWS + HIDDEN - 12));

    // BFS全配置から一致する物を探す
    const bfsPlacements = getAllPlacementsBFS(this.board, pieceType);
    for (const p of bfsPlacements) {
      if (p.rot === targetRot && p.x === step.x && p.y === targetY) {
        this._spinSeqIndex++;
        if (this._spinSeqIndex >= this._spinSeq.length) this._spinSeq = null;
// プランは既にスピンとして検証済み。S/Z/L/Jは wasKicked が立っていないと
        // スピン判定にならないため、スピンするステップだけは強制的にスピン扱いにする。
        const forceSpin = !!(step.isSpin);
        this.executePlacement({ ...p, useHold: wantHold, wasKicked: forceSpin || !!p.wasKicked, exactY: true }, onDone);
        return true;
      }
    }
    console.log(`[SpinSearch] ${this.name}: 配置見つからず (piece=${pieceType} rot=${step.rot} x=${step.x} y=${step.y}→${targetY})`);
    this._spinSeq = null;
    return false;
  }

  // ── COLD CLEAR 2 (TBP) ───────────────────────────────────────────
  // サーバーboard(Row0=上) → CC2 board(y=0=下, 40行) 変換
  _toCcbBoard() {
    const cols = this.cols;
    const bottomRow = ROWS + HIDDEN - 1;
    const rows = [];
    for (let y = 0; y < 40; y++) {
      const sr = bottomRow - y;
      if (sr < 0 || sr >= this.board.length) {
        rows.push(new Array(cols).fill(null));
      } else {
        const src = this.board[sr];
        const r = new Array(cols);
        // TBP の board は Option<char>（ピース文字 or null）。ゴミ行の 'G' や
        // ロック行の 'R' は engine が解釈できないため通常ピース文字へ寄せる。
        for (let c = 0; c < cols; c++) r[c] = src[c] ? (CC2_PIECE_LETTERS.has(src[c]) ? src[c] : 'T') : null;
        rows.push(r);
      }
    }
    return rows;
  }

  // CC2 の一時的な失敗（検索タイムアウト等）は QP ではエンジンを
  // 作り直して再試行する。通常 AI は最後の手段としてのみ使う。
  _cc2Recover(onDone, reason) {
    const room = rooms[this.roomId];
    const qp = !!(room && room.quickPlayMode);
    this._cc2Failures = (this._cc2Failures || 0) + 1;
    if (qp && this._cc2Failures <= 5) {
      try { if (this._cc2Engine) this._cc2Engine.dispose(); } catch (e) {}
      this._cc2Engine = null;
      this._cc2Started = false;
      this._cc2Gen = (this._cc2Gen || 0) + 1;
      console.warn(`[CC2] ${this.name}: ${reason}; restarting engine (${this._cc2Failures}/5)`);
      setTimeout(() => {
        if (this.alive && this.currentPiece) this._thinkCC2(onDone);
        else if (onDone) onDone();
      }, 50);
      return;
    }
    // 通常AIへのフォールバックは行わない。失敗カウントを戻してエンジン再起動を続ける
    this._cc2Failures = 0;
    console.warn(`[CC2] ${this.name}: ${reason}; restarting engine (persistent)`);
    try { if (this._cc2Engine) this._cc2Engine.dispose(); } catch (e) {}
    this._cc2Engine = null;
    this._cc2Started = false;
    this._cc2Gen = (this._cc2Gen || 0) + 1;
    setTimeout(() => {
      if (this.alive && this.currentPiece) this._thinkCC2(onDone);
      else if (onDone) onDone();
    }, 50);
  }

  _thinkCC2(onDone) {
    try {
    if (!this.alive || !this.currentPiece) { if (onDone) onDone(); return; }


    // CC2 は10列盤専用ため、4Wide等では通常AIにフォールバック
    if (this.cols !== COLS) {
      this._thinkNormalAI(onDone);
      return;
    }

    // weights（B2B/コンボ/Tスピン/ライン消去の重要度）は roomSettings の
    // cc2* 倍率から求める。倍率が変わったら engine を作り直す（1.5秒スロットル）。
    const room = rooms[this.roomId];
    const cc2Cfg = cc2Weights.roomConfig(room && room.roomSettings);
    if (!this._cc2Engine ||
        (this._cc2Engine.cfgSig !== cc2Cfg.sig && Date.now() - this._cc2Engine.bornAt > 1500)) {
      this._cc2Engine = new NativeCC2Engine(this.name, cc2Cfg);
      this._cc2Gen = (this._cc2Gen || 0) + 1;
      this._cc2Started = false;
      console.log(`[CC2] ${this.name}: engine created (${cc2Cfg.sig || 'default weights'})`);
    }
    const gen = this._cc2Gen;
    const eng = this._cc2Engine;
    if (!eng || eng.errored) {
      this._cc2Recover(onDone, `engine unavailable (${eng && eng.errored})`);
      return;
    }
    if (typeof eng.checkReady !== 'function' || !eng.checkReady()) {
      setTimeout(() => {
        try {
        if (gen !== this._cc2Gen) { if (onDone) onDone(); return; }
        if (!this.alive || !this._cc2Engine || !eng || typeof eng.checkReady !== 'function') { if (onDone) onDone(); return; }
        if (!eng.checkReady()) {
          this._thinkCC2(onDone);
        } else if (eng.bornAt && Date.now() - eng.bornAt < 5000) {
          this._thinkCC2(onDone);
        } else {
          this._cc2Recover(onDone, 'engine init timeout');
        }
      } catch(e) { console.error('[CC2] thinkCC2 timeout error:', e); if (onDone) onDone(); }
      }, 300);
      return;
    }

    // ── TBP（persistent）: start は1回だけ → suggest → play → new_piece ──
    // standalone と同じ流れ。start を毎手送ると非同期検索の競合で
    // 古い state の suggestion が混ざるため、engine 側に state を持たせる。
    const needStart = !this._cc2Started;
    if (needStart) {
      // standalone と同じ queue 長（current + 5 = 6）。これより長くすると
      // engine 側の queue と server の nextQueue がずれて先読みが崩れる。
      const queue = [this.currentPiece.type, ...this.nextQueue.slice(0, 5)].filter(Boolean);
      const tbpBoard = this._toCcbBoard();
      const startMsg = {
        type: 'start',
        board: tbpBoard,
        queue,
        hold: this.holdPiece ? this.holdPiece : null,
        combo: Math.max(0, (this.combo|0)),
        back_to_back: !!this.b2b,
        randomizer: { type: 'seven_bag', bag_state: [] },
        // ※ config に search 設定（threads/move_time/speculate 等）を渡すと
        //   エンジンが余分な suggestion を返して prestate がずれるため、
        //   weights パッチ用の情報のみを渡す（standalone と同じ）。
        ...(eng.cfg && eng.cfg.patchBuf ? { config: eng.cfg } : {})
      };
      eng.clearSuggestions();
      eng.send(startMsg);
      this._cc2Started = true;
    }

    // 一定の間隔を空ける（直列送信だと空 suggestion になる）
    const tSuggest = Date.now();
    setTimeout(() => {
      if (gen !== this._cc2Gen) { if (onDone) onDone(); return; }
      if (!this.alive || !this.currentPiece || !this._cc2Engine) { if (onDone) onDone(); return; }
      this._cc2Engine.send({ type: 'suggest' });
    }, 0);

    const t0 = Date.now();
    // 探索待ちの上限。PPS 制御（startAutonomous の wait）で行間にczasを
    // 入れるため、探索時間が目標 PPS を超えても通常AIへ落とさずに待つ。
    const searchBudget = Math.max(5000, this.thinkDelay * 8);
    // engine は前のサイクルで走っている検索の結果を後から返してくることが
    // あるので、現在の state と整合しない suggestion は捨てて次の proposal を待つ。
    let staleCount = 0;
    const poll = () => {
      if (gen !== this._cc2Gen) { if (onDone) onDone(); return; }
      if (!this.alive || !this._cc2Engine) { if (onDone) onDone(); return; }
      const sug = this._cc2Engine.takeSuggestion();
      if (sug && sug.moves && sug.moves.length > 0) {
        this._cc2LastSearchMs = Date.now() - tSuggest;

        if (room && room.roomSettings && room.roomSettings.season1Mode) {
          if (this._cc2Season1Best(sug.moves, onDone)) return;
          this._cc2Recover(onDone, 'season1 placement invalid');
          return;
        }
        const m = this._cc2MatchLocation(sug.moves[0]);
        if (m) {
          this._cc2Failures = 0;
          const garbageBefore = this.totalGarbageReceived;
          const mv = sug.moves[0];
          const done = () => {

            if (!this.alive) { if (onDone) onDone(); return; }
            const e2 = this._cc2Engine;
            if (!e2) { if (onDone) onDone(); return; }
            if (this.totalGarbageReceived !== garbageBefore) {
              // ゴミが盤面に来たので engine の state を取り直す
              this._cc2Started = false;
            } else {
              // 実際に置いた一手と queue の補充を engine に伝える
              // standalone と同じ順序: new_piece（補充）→ play
              // server の nextQueue は6枚（先頭が次に落ちるピース）。
              // engine 側の queue は play 後 current+5 なので、末尾2枚を補充する。
              for (const p of this.nextQueue.slice(-2)) {
                if (p) e2.send({ type: 'new_piece', piece: p });
              }
              e2.send({ type: 'play', move: mv });
            }
            if (onDone) onDone();
          };
          this.executePlacement({ rot: m.rot, x: m.x, y: m.y, exactY: true, useHold: m.useHold, wasKicked: m.wasKicked }, done);
          return;
        }
        staleCount++;
        if (staleCount <= 8 && Date.now() - t0 <= searchBudget) {
          // engine には古い state の検索結果が返ってきているので、
          // engine の state を取り直して検索し直させる
          this._cc2Started = false;
          this._cc2Engine.send({ type: 'start', board: this._toCcbBoard(), queue: [this.currentPiece.type, ...this.nextQueue.slice(0, 5)].filter(Boolean), hold: this.holdPiece || null, combo: Math.max(0, this.combo | 0), back_to_back: !!this.b2b, randomizer: { type: 'seven_bag', bag_state: [] } });
          this._cc2Started = true;
          this._cc2Engine.send({ type: 'suggest' });
          setTimeout(poll, 0);
          return;
        }
        this._cc2Recover(onDone, 'invalid move');
        return;
      }
      if (sug) {
        // 空 suggestion は「検索がまだ完了していない」だけなので、古い state と
        // 決めつけて start し直したり、即フォールバックしない。
        // suggest 再送は必要（start直後の要求をengineが取りこぼすことがある）。
        // ただし短間隔で再送すると要求がバックログして応答が遅延するため200ms間隔にする。
        if (Date.now() - t0 <= searchBudget) {
          setTimeout(() => {
            if (gen !== this._cc2Gen) { if (onDone) onDone(); return; }
            if (!this.alive || !this.currentPiece || !this._cc2Engine) { if (onDone) onDone(); return; }
            this._cc2Engine.send({ type: 'suggest' });
            poll();
          }, 200);
          return;
        }
        this._cc2Recover(onDone, 'empty suggestion');
        return;
      }

      if (Date.now() - t0 > searchBudget) {
        if (!this._qpCompanion) this._cc2Recover(onDone, 'suggestion timeout');
        else this._thinkNormalAI(onDone);
        return;
      }
      setTimeout(poll, 0);
    };
    setTimeout(poll, 0);
    } catch (e) {
      console.error(`[CC2] ${this.name}: think error:`, e);
      this._cc2Recover(onDone, 'think error');
    }
  }

  // CC2 suggestion → サーバー座標 (rot,x,y) への解決。成立しなければ null。
  // CC2 とサーバーではピースのアンカー規約が異なるため、占有セル集合が
  // 一致するサーバー座標 (rot,x,y) を全走査で特定する（接地状態のみ）。
  // BFS の到達可能性判定は 180°回転やタックを網羅しないため使わない。
  _cc2MatchLocation(mv) {
    if (!this.alive || !this.currentPiece) return null;
    const loc = mv.location;
    if (!loc || !CC2_PIECE_CELLS[loc.type] || loc.x === undefined || loc.y === undefined) return null;

    // CC2 の占有セルをサーバー座標（Row0=上）へ変換
    const bottom = ROWS + HIDDEN - 1;
    const target = new Set();
    for (const [cx, cy] of CC2_PIECE_CELLS[loc.type]) {
      const rc = cc2RotateCell(cx, cy, loc.orientation);
      if (!rc) return null;
      const [rx, ry] = rc;
      target.add(`${bottom - (loc.y + ry)},${loc.x + rx}`);
    }

    // 全 (rot,x,y) から占有セル集合が一致する接地配置を探す
    let match = null;
    outer:
    for (let rot = 0; rot < 4 && !match; rot++) {
      for (let x = -2; x < this.cols + 2; x++) {
        for (let y = -4; y < ROWS + HIDDEN; y++) {
          if (!isValid(this.board, loc.type, rot, x, y)) continue;
          if (isValid(this.board, loc.type, rot, x, y + 1)) continue; // 接地のみ
          const shape = getShape(loc.type, rot);
          const cells = new Set();
          for (let r = 0; r < shape.length; r++)
            for (let c = 0; c < shape[r].length; c++)
              if (shape[r][c]) cells.add(`${y + r},${x + c}`);
          if (cells.size !== target.size) continue;
          let same = true;
          for (const k of target) if (!cells.has(k)) { same = false; break; }
          if (same) { match = { rot, x, y }; break outer; }
        }
      }
    }
    if (!match) return null;

    const useHold = loc.type !== this.currentPiece.type;
    // ホールド/ネクストから生成できる型チェック（不一致ならフォールバック）
    const expectedType = !useHold
      ? this.currentPiece.type
      : (this.holdPiece || this.nextQueue[0]);
    if (expectedType !== loc.type) return null;

    const wasKicked = !!mv.spin && mv.spin !== 'none';
    return { type: loc.type, rot: match.rot, x: match.x, y: match.y, exactY: true, useHold, wasKicked };
  }

  _applyCC2Move(mv, onDone) {
    const m = this._cc2MatchLocation(mv);
    if (!m) {
      console.warn(`[CC2] ${this.name}: invalid move (type=${mv && mv.location && mv.location.type} cur=${this.currentPiece && this.currentPiece.type} hold=${this.holdPiece} next=${JSON.stringify(this.nextQueue.slice(0, 4))})`);
      return false;
    }
    this.executePlacement({ rot: m.rot, x: m.x, y: m.y, exactY: true, useHold: m.useHold, wasKicked: m.wasKicked }, onDone);
    return true;
  }

  // season1: allspin はスピン扱いにならず B2B も維持しないため、CC2 を主
  // 選定にしつつ、T ピースではサーバー側の全配置探索（getAllPlacementsBFS）
  // の TSPIN/MINI を最優先で強制する。非 T の ALLSPIN(ISPIN/SSPIN/LSPIN/
  // JSPIN/ZSPIN) 提案は clean 配置（スピンなし）で同じ（以上の）ライン処理
  // が可能なら置き換えて、T-spin 中心の B2B 拾いを損なわないようにする。
  _cc2Season1Best(moves, onDone) {
    if (!this.alive || !this.currentPiece) return false;
    const board = this.board;
    const type = this.currentPiece.type;
    const exec = (p) => this.executePlacement(
      { rot: p.rot, x: p.x, y: p.y, exactY: true, useHold: false, wasKicked: p.wasKicked, needsSoftDrop: p.needsSoftDrop || false },
      onDone
    );

    // 1) サーバー側の全配置（BFS: スピン・キック・ソフトドロップも網羅）
    let placements = [];
    try { placements = getAllPlacementsBFS(board, type); } catch (e) { placements = []; }

    // 2) T ピース: season1 では MINI_TSPIN は B2B 扱いにならないため、
    //    フル TSPIN のみを最優先で強制する
    if (type === 'T') {
      let tp = null;
      for (const p of placements) {
        if (p.spin !== 'TSPIN' || p.lines <= 0) continue;
        if (!tp || p.lines > tp.lines) tp = p;
      }
      if (tp) { exec(tp); return true; }
    }

    // 3) CC2 の次手を主選定として採用（ホールド使用を尊重）
    const first = moves && moves[0];
    if (first) {
      const mt = this._cc2MatchLocation(first);
      if (mt) {
        const spin = detectSpin(board, mt.type, mt.rot, mt.x, mt.y, mt.wasKicked);
        // TSPIN と無回転配置はそのまま踏襲（season1 で B2B を維持できるのは
        // フル TSPIN とテトリスだけ）
        if (spin === 'TSPIN' || !spin) { this._applyCC2Move(first, onDone); return true; }
        // MINI_TSPIN は採点ステップへ（TSPIN が無理なときに狙う +15000）。
        // ALLSPIN は season1 でスピン扱いされない → clean 配置で同じ/以上の
        // ライン処理ができれば救出して採点ステップに落とす。
        if (spin !== 'MINI_TSPIN') {
          const { lines } = clearLines(placePiece(board, mt.type, mt.rot, mt.x, mt.y));
          let clean = null;
          for (const p of placements) {
            if (p.spin) continue;
            if (!clean || p.lines > clean.lines) clean = p;
          }
          if (clean && clean.lines >= lines) { exec(clean); return true; }
        }
        // 同等の clean が無い場合は 4) の採点へ落とす。allspin は最下位
        // ランクなので BFS 配置（TSPIN/テトリス/clean）が必ず優先される。
      }
    }

    // 4) CC2 次手が成立しない → BFS と CC2 全提案を TSPIN 優先で採点して選ぶ。
    //    季節（season1）では B2B を維持できるのはフル TSPIN（isTSpin）と
    //    テトリス（lines===4）だけなので、フル TSPIN が無理なときは
    //    テトリス → MINI_TSPIN の順で狙う。
    const scoreCandidate = (spin, cleared, lines) => {
      const isFullT = spin === 'TSPIN';
      const isMini = spin === 'MINI_TSPIN';
      const isAllSpin2 = !!spin && !isFullT && !isMini;
      // allspin はスピンボーナスを与えない（plain のライン値だけ）
      const evalSpin = isAllSpin2 ? null : spin;
      let sc = evaluateBoard(cleared, lines, evalSpin, false, 0, this.level || 100, 0);
      if (isFullT && lines > 0) sc += 60000 + lines * 20000; // フル TSPIN 最優先（B2B 維持）
      else if (lines === 4) sc += 25000;                     // テトリス（B2B を維持できるので mini より優先）
      else if (isMini && lines > 0) sc += 15000;             // MINI_TSPIN（フル TSPIN が無理なら狙う）
      if (isAllSpin2) sc -= 500000; // allspin はほぼ無価値
      return { sc, rank: isAllSpin2 ? 1 : 0 };
    };
    let best = null, bestSc = -Infinity;
    const consider = (cand) => {
      const r = cand.rank, s = cand.sc;
      if (!best || r < best.rank || (r === best.rank && s > bestSc)) { best = cand; bestSc = s; }
    };
    for (const p of placements) {
      consider(Object.assign({ src: 'bfs', p }, scoreCandidate(p.spin, p.board, p.lines)));
    }
    for (let i = 0; i < moves.length; i++) {
      const mt = this._cc2MatchLocation(moves[i]);
      if (!mt) continue;
      const spin = detectSpin(board, mt.type, mt.rot, mt.x, mt.y, mt.wasKicked);
      const { board: cleared, lines } = clearLines(placePiece(board, mt.type, mt.rot, mt.x, mt.y));
      consider(Object.assign({ src: 'cc2', mv: moves[i] }, scoreCandidate(spin, cleared, lines)));
    }

    if (!best) return false;
    if (best.src === 'bfs') exec(best.p);
    else this._applyCC2Move(best.mv, onDone);
    return true;
  }

  think(onDone) {

    if (!this.alive || !this.currentPiece) { if(onDone)onDone(); return; }

    // ── COLD CLEAR 2 (server-side WASM) ─────────────────────────────
    if (this.botType === 'coldclear') {
      // 常にCC2を使用（通常AIへのフォールバックは行わない）
      return this._thinkCC2(onDone);
    }

    // ── ALLSPIN MODE ────────────────────────────────────────────────
    if (this.botType === 'allspin') {
      if (this._trySpinSearch(onDone)) return;
      // Spin search failed → 通常AIへ（PCファインダーは使わない）
      return this._thinkNormalAI(onDone);
    }

    // ── CUSTOM BOT CODE PATH (warp) ─────────────────────────────
    if (this._customFn) {
      try {
        const state = this._buildCustomState();
        const result = this._customFn(state);
        if (result && result.x !== undefined && result.rotation !== undefined) {
          const r = ((result.rotation % 4) + 4) % 4;
          const x = result.x;
          if (isValid(this.board, this.currentPiece.type, r, x, 0)) {
            this.executePlacement({ rot: r, x, useHold: !!result.useHold }, onDone);
            return;
          }
          console.warn(`[BOT] Custom placement invalid for ${this.name}: type=${this.currentPiece.type} rot=${r} x=${x}`);
        } else {
          console.warn(`[BOT] Custom code returned invalid result for ${this.name}:`, JSON.stringify(result));
        }
      } catch(e) {
        console.warn(`[BOT] Custom code error for ${this.name}:`, e.message);
        io.to(this.roomId).emit('bot_code_error', { type: 'runtime', botName: this.name, message: e.message });
      }
      // Fall through to normal AI if custom code fails/invalid
    }

    // ── PC FINDER (allspin botのみ。通常AIはスキップ) ────────────────
    if (this.botType === 'allspin' && this._tryPCFinder(onDone)) return;

    // ── ショギモード: PC後のキャッチアップ ──
    if (this._pcShogiCatchUp > 0) {
      this._pcShogiCatchUp--;
      // 通常AIで1手打つ（ループで自動的に続く）
    }

    // ── NORMAL AI (PC-FRIENDLY評価) ──────────────────────────────
    /*
    const pcActive = this.pcHuntMode && this.pcFailed < 12 && this.cols >= 10;

    if (pcActive) {
      if (this._pcSeqCache && this._pcSeqCache.length > 0) {
        const first = this._pcSeqCache[0];
        const curType = this.currentPiece.type;
        const expectedType = this._pcSeqCache[0].type;
        if (curType === expectedType || (this._pcCacheHoldFirst && this.holdPiece === expectedType)) {
          const useType = this._pcCacheHoldFirst ? this.holdPiece : curType;
          const needHold = this._pcCacheHoldFirst || curType !== expectedType;
          const bfsPlacements = getAllPlacementsBFS(this.board, useType || curType);
          const placement = bfsPlacements.find(p => p.rot === first.rot && p.x === first.x);
          if (placement) {
            this._pcSeqCache.shift();
            if (this._pcSeqCache.length === 0) this._pcSeqCache = null;
            this.executePlacement({ ...placement, useHold: needHold }, onDone);
            return;
          }
        }
        this._pcSeqCache = null;
      }

      const result = this._tryFindPC(1000);

      if (result && result.seq.length > 0) {
        this.pcFailed = 0;
        const first = result.seq[0];

        if (result.holdFirst && !this.holdPiece) {
        } else {
          const useType = result.holdFirst ? this.holdPiece : first.type;
          const needHold = result.holdFirst || first.type !== this.currentPiece.type;

          const bfsPlacements = getAllPlacementsBFS(this.board, useType || this.currentPiece.type);
          const placement = bfsPlacements.find(p => p.rot === first.rot && p.x === first.x);
          if (placement) {
            if (result.seq.length > 1) {
              this._pcSeqCache = result.seq.slice(1);
              this._pcCacheHoldFirst = false;
            }
            this.executePlacement({ ...placement, useHold: needHold }, onDone);
            return;
          }
        }
      } else {
        this.pcFailed++;
        if (this.pcFailed >= 3) this._pcSeqCache = null;
      }
    }
    */

    // ── NORMAL AI (PC-FRIENDLY評価) ──────────────────────────────
    this._thinkNormalAI(onDone);
  }

  _thinkNormalAI(onDone) {
    const h = this._boardHeight();
    const pcBonus = 0;

    let placement = botChoosePlacement(
      this.board, this.currentPiece.type,
      this._nextQueue21(),
      this.holdPiece,
      this.b2b, Math.max(0, this.combo),
      this.lvl, this.level, this.ren,
      pcBonus, this.targetVs > 0
    );

    if (placement) {
      this.executePlacement(placement, onDone);
    } else {
      // ── 最終フォールバック: 何も置けなければ現在位置のまま真下にハードドロップ ──
      const t=this.currentPiece;if(t){const fy=hardDropY(this.board,t.type,t.rotation,t.x,0);if(isValid(this.board,t.type,t.rotation,t.x,fy)){
        console.log(`[BOT] Fallback hard drop for ${this.name}`);
        this.executePlacement({rot:t.rotation,x:t.x,board:null,lines:0,spin:null,type:t.type,needsSoftDrop:false,useHold:false},onDone);return;
      }}
      console.log(`[BOT] No placement found for ${this.name}. Triggering game over.`);
      this.alive = false;
      const room = rooms[this.roomId];
      if (room) {
        io.to(this.roomId).emit('player_dead', { id: this.id, name: this.name });
        checkGameEnd(this.roomId);
      }
      if (onDone) onDone();
    }
  }

  executePlacement(placement, onDone) {
    if (!this.alive || !this.currentPiece) { if(onDone)onDone(); return; }
    if (this.locking) return;
    this.locking = true;
    const { rot, x, useHold } = placement;

    if (useHold) {
      if (this.holdPiece) {
        // ホールドにピースがある: 現在のピースとホールドを交換
        const prev = this.holdPiece;
        this.holdPiece = this.currentPiece.type;
        const _hspX = Math.floor((this.cols - 4) / 2);
        this.currentPiece = { type: prev, rotation: 0, x: _hspX, y: HIDDEN - 2 };
        this.holdUsed = true;
        // fall-through → currentPiece.type は交換後のピース
      } else {
        // ホールドが空: 現在をホールドに退避し、next[0] をスポーン
        this.holdPiece = this.currentPiece.type;
        this.holdUsed = true;
        this.spawnPiece();
        // fall-through
      }
    }

    const type = this.currentPiece.type;
    // BFSで求めた配置座標(placement.y)があればそれをそのまま使う。
    // スピンに必要な下方向キック位置にワープしないと、上から直落下させると
    // 高さがずれてスピン判定にならないため。(スピン手順のみ exactY=true)
    const targetY = placement.exactY && placement.y !== undefined && placement.y !== null
      ? placement.y
      : hardDropY(this.board, type, rot, x, 0);
    const needsSoftDrop = placement.needsSoftDrop || false;
    const wasKicked = placement.wasKicked || false;

    this._animatePlacement(type, rot, x, targetY, needsSoftDrop, wasKicked, () => {
      this._lockPiece(type, rot, x, targetY, wasKicked);
      this._lastPlacementAt = Date.now();
      if (onDone) onDone();
    });
  }

  // CC2: 最終位置をワープさせず、スポーン→回転→スライド→落下の操作列を
  // パスとして送り、クライアントでアニメーションさせる。ロックはアニメ完了後に。
  // 他のボット種別は従来どおり即時反映。
  _animatePlacement(type, rot, x, targetY, needsSoftDrop, wasKicked, done) {
    const room = rooms[this.roomId];
    const finalPiece = { type, rotation: rot, x, y: targetY, customShape: null };
    const final = { id: this.id, currentPiece: finalPiece };
    this.currentPiece = { type, rotation: rot, x, y: targetY };
    // すべてのボットでピースの移動パスを送信（クライアント側でスムーズにアニメーション）
    if (room && this.cols === COLS) {
      const path = this._buildVisualPath(type, rot, x, targetY);
      if (path.length >= 2) {
        const STEP_MS = 2;
        const dur = Math.max(4, Math.min(120, (path.length - 1) * STEP_MS));
        const animSeq = this._animSeq || 0;
        io.to(this.roomId).emit('bot_piece_path', { id: this.id, type, path, stepMs: STEP_MS, dur });
        if (this._qpCompanion && this.botPps >= 4) {
          if (done) done();
          return;
        }
        this._animTimer = setTimeout(() => {
          this._animTimer = null;
          if (animSeq !== (this._animSeq || 0) || !this.alive) return;
          if (done) done();
        }, dur);
        return;
      }
    }
    if (room) io.to(this.roomId).emit('bot_piece_update', final);
    if (done) done();
  }

  // 共通の視覚的パス生成（coldclear用 _buildCC2VisualPath を簡略化・汎用化）
  _buildVisualPath(type, rot, x, targetY) {
    const board = this.board;
    const spawnX = Math.floor((this.cols - 4) / 2);
    const steps = [];
    const push = (cr, cx, cy) => {
      const last = steps[steps.length - 1];
      if (!last || last.rot !== cr || last.x !== cx || last.y !== cy) steps.push({ rot: cr, x: cx, y: cy });
    };
    push(0, spawnX, -2);

    // 1) スポーン位置で目標回転まで回転（SRSキック）
    let cr = 0, cx = spawnX, cy = -2;
    const cw = ((rot % 4) + 4) % 4;
    const ccw = (4 - cw) % 4;
    const dir = cw <= ccw ? 1 : -1;
    const n = cw <= ccw ? cw : ccw;
    for (let i = 0; i < n; i++) {
      let res = tryRotate(board, type, cr, cx, cy, dir);
      if (!res) res = tryRotate(board, type, cr, cx, 0, dir);
      if (res) { cr = res.rot; cx = res.x; cy = Math.max(res.y, -2); }
      push(cr, cx, cy);
    }
    cr = ((cr % 4) + 4) % 4;

    // 2) 着地付近まで一気に降下（自列に空きがある間だけ）
    const approach = Math.max(1, targetY - 1);
    if (cy < approach) {
      let t = cy;
      while (t < approach && isValid(board, type, cr, cx, t + 1)) t++;
      if (t > cy) { cy = t; push(cr, cx, cy); }
    }

    // 3) 目標列までスライド（動けなければ1段下げて越える）
    let guard = 0;
    while (cx !== x && guard++ < 40) {
      const dx = cx < x ? 1 : -1;
      if (isValid(board, type, cr, cx + dx, cy)) {
        cx += dx; push(cr, cx, cy);
      } else if (isValid(board, type, cr, cx, cy + 1)) {
        cy++; push(cr, cx, cy);
        if (isValid(board, type, cr, cx + dx, cy)) {
          cx += dx; push(cr, cx, cy);
        }
      } else {
        break;
      }
    }

    // 4) 最終落下
    while (cy < targetY && isValid(board, type, cr, cx, cy + 1)) cy++;
    push(cr, cx, cy);
    return steps;
  }

  // Direct path (hard drop): rotate at top, slide, drop
  _buildDirectPath(type, rot, x, targetY) {
    const board = this.board;
    const steps = [];
    const spawnX = Math.floor((this.cols - 4) / 2);
    let cr = 0, cx = spawnX, cy = -2; // start from actual spawn position

    // Rotate using SRS (with wall kicks), try both CW and CCW
    const cwSteps = ((rot - 0) % 4 + 4) % 4;  // clockwise rotations to reach target
    const ccwSteps = (4 - cwSteps) % 4;         // counter-clockwise
    const rotSteps = cwSteps <= ccwSteps ? cwSteps : ccwSteps;
    const rotDir   = cwSteps <= ccwSteps ? 1 : -1;
    for (let i = 0; i < rotSteps; i++) {
      const res = tryRotate(board, type, cr, cx, cy, rotDir);
      if (res) { cr = res.rot; cx = res.x; cy = res.y; }
      else {
        // Can't rotate at spawn — try at y=0
        const res2 = tryRotate(board, type, cr, cx, 0, rotDir);
        if (res2) { cr = res2.rot; cx = res2.x; cy = 0; }
      }
      steps.push({ rot: cr, x: cx, y: Math.max(cy, -2) });
    }

    // Move to y=0 area before sliding (ensure piece is in visible zone for sliding)
    // Actually slide at current height if valid
    const slideY = cy;

    // Slide horizontally
    while (cx !== x) {
      const dir = cx < x ? 1 : -1;
      if (isValid(board, type, cr, cx+dir, slideY)) cx += dir;
      else if (isValid(board, type, cr, cx+dir, 0)) { cx += dir; cy = 0; }
      else break;
      steps.push({ rot: cr, x: cx, y: Math.max(cy, -2) });
    }

    // Hard drop (instant — show final position)
    steps.push({ rot: cr, x: cx, y: targetY });
    return steps;
  }

  // BFS path (soft drop): navigate through gaps
  _findPath(type, targetRot, targetX, targetY) {
    const board = this.board;
    const targetKey = `${targetRot},${targetX},${targetY}`;

    const visited = new Map();
    const _fspX = Math.floor((this.cols - 4) / 2);
    // Spawn at y=-2 (hidden zone), must search from there
    const spawnY = -2;
    const queue = [{ rot: 0, x: _fspX, y: spawnY }];
    visited.set(`0,${_fspX},${spawnY}`, null);

    let qi = 0, found = false;
    outer: while (qi < queue.length) {
      const { rot, x, y } = queue[qi++];
      const curKey = `${rot},${x},${y}`;

      for (const [dx, dy] of [[-1,0],[1,0],[0,1]]) {
        const nx = x+dx, ny = y+dy;
        const nk = `${rot},${nx},${ny}`;
        if (!visited.has(nk) && isValid(board, type, rot, nx, ny)) {
          visited.set(nk, curKey);
          if (nk === targetKey) { found = true; break outer; }
          queue.push({ rot, x: nx, y: ny });
        }
      }
      for (const dir of [1, -1]) {
        const res = tryRotate(board, type, rot, x, y, dir);
        if (res) {
          const nk = `${res.rot},${res.x},${res.y}`;
          if (!visited.has(nk)) {
            visited.set(nk, curKey);
            if (nk === targetKey) { found = true; break outer; }
            queue.push({ rot: res.rot, x: res.x, y: res.y });
          }
        }
      }
    }

    if (!found) return this._buildDirectPath(type, targetRot, targetX, targetY);

    const path = [];
    let k = targetKey;
    while (k !== null) {
      const [r, px, py] = k.split(',').map(Number);
      path.unshift({ rot: r, x: px, y: py });
      k = visited.get(k);
    }
    return path.slice(1); // skip spawn state
  }

  _lockPiece(type, rot, x, y, wasKicked) {

    const _cleanup = () => { this.locking = false; };
    if (!this.alive) { _cleanup(); return; }
    // Safety check: verify placement is actually valid
    // If y is very small (near top of hidden zone) and piece wasn't supposed to be there, skip
    if (!isValid(this.board, type, rot, x, y)) {
      // Try to find the correct Y for this position (board may have changed since think())
      let foundY = y;
      // Search upward first (piece may be inside blocks after garbage arrived)
      while (foundY > -2 && !isValid(this.board, type, rot, x, foundY)) foundY--;
      if (foundY >= -2 && isValid(this.board, type, rot, x, foundY)) {
        // Found valid Y above — use it
        y = foundY;
      } else {
        // Try dropping it further (piece may be above blocks now)
        foundY = y;
        while (isValid(this.board, type, rot, x, foundY + 1)) foundY++;
        if (isValid(this.board, type, rot, x, foundY)) {
          y = foundY;
        } else {
          // Still invalid — try shifting x by -1, 0, +1, -2, +2
          let found = false;
          for (const dx of [0, -1, 1, -2, 2]) {
            const nx = x + dx;
            if (nx < 0 || nx >= this.cols) continue;
            let ny = y;
            while (isValid(this.board, type, rot, nx, ny + 1)) ny++;
            if (isValid(this.board, type, rot, nx, ny)) {
              x = nx; y = ny; found = true; break;
            }
          }
          if (!found) {
            // Truly can't place — skip
            console.warn(`[BOT] Invalid placement skipped: ${type} rot=${rot} x=${x} y=${y}`);
            _cleanup();
            this.spawnPiece();
            return;
          }
        }
      }
    }
    // Also verify it's actually resting (can't go one lower) — if it can go lower, drop it there
    while (isValid(this.board, type, rot, x, y + 1)) y++;

    // Track placement column for anti-repeat logic
    this.lastPlacements.push(x);
    if (this.lastPlacements.length > 5) this.lastPlacements.shift();
    this.pcPiecesPlaced++;
    this.lockCount = (this.lockCount || 0) + 1;
    // 長期間PCできなければ失敗カウントを増やす（thinkで判定）
    // pcHuntModeは常時オン（continual PC cycle）

    let b = placePiece(this.board, type, rot, x, y);
    
    // Track garbage cleared for VS score
    let garbageCountInClear = 0;
    for (let r = 0; r < b.length; r++) {
      if (b[r].every(c => c !== 0)) {
        if (b[r].some(c => c === 'G')) garbageCountInClear++;
      }
    }
    this.totalGarbageCleared += garbageCountInClear;

    const { board: clearedBoard, lines, clearedRows } = clearLines(b);
    const botAllClear = lines > 0 && clearedBoard.every(r=>r.every(c=>c===0));
    const colorClear = lines > 0 && !botAllClear && isGarbageOnlyBoard(clearedBoard);

    // ── Bomb mode: detect bombs on original board before line clears ──
    let bombAttack = 0;
    const bombExplodedCells = [];
    const _bombRoom = rooms[this.roomId];
    const _bombMode = _bombRoom && _bombRoom.roomSettings && _bombRoom.roomSettings.bombMode;
    let _bombQueue = null;
    if (_bombMode) {
      const shape = getShape(type, rot);
      const bombSet = new Set();
      for (let r = 0; r < shape.length; r++) {
        for (let c = 0; c < shape[r].length; c++) {
          if (!shape[r][c]) continue;
          const py = y + r, px = x + c;
          for (const [dx, dy] of [[-1,0],[1,0],[0,-1],[0,1]]) {
            const nx = px + dx, ny = py + dy;
            if (ny >= 0 && ny < ROWS+HIDDEN && nx >= 0 && nx < this.cols) {
              if (this.board[ny][nx] === 0 && this.board[ny].some(c => c === 'G')) {
                bombSet.add(`${nx},${ny}`);
              }
            }
          }
        }
      }
      if (bombSet.size > 0) {
        const bombCells = Array.from(bombSet).map(s => {
          const [col, row] = s.split(',').map(Number);
          return { col, row };
        });
        _bombQueue = bombCells.map(cell => {
          const cAbove = clearedRows ? clearedRows.filter(r => r < cell.row).length : 0;
          const adjustedRow = cell.row - cAbove + lines;
          if (adjustedRow < 0 || adjustedRow >= ROWS+HIDDEN) return null;
          return { col: cell.col, row: adjustedRow };
        }).filter(Boolean);
      }
    }

    const spin = detectSpin(this.board, type, rot, x, y, wasKicked);
    const room = rooms[this.roomId];
    // AllSpin MOD: MINI→TSPIN for bot
    let effectiveSpin = spin;
    if (spin === 'MINI_TSPIN' && hasMod(room, this.id, 'allspin')) {
      effectiveSpin = 'TSPIN';
    }
    const isTSpin = effectiveSpin === 'TSPIN';
    const isMini = effectiveSpin === 'MINI_TSPIN';
    const isAnySpin = !!effectiveSpin && effectiveSpin !== 'MINI_TSPIN';
    const season1 = room && room.roomSettings && room.roomSettings.season1Mode;
    const isB2Bable = season1 ? (isTSpin || lines === 4 || botAllClear || colorClear) : (lines === 4 || (!!effectiveSpin && lines > 0) || botAllClear || colorClear);
    const wasB2B = this.b2b;
    const isB2B = wasB2B && isB2Bable;
    const _hasWarlock = hasMod(room, this.id, 'warlock');
    const _hasAllspin = hasMod(room, this.id, 'allspin');

    // 基本攻撃力: single0/double1/triple2/quad3 / T-spin single2,double4,triple6
    let baseAttack = 0;
    if (lines === 4) baseAttack = 3;
    else if (isTSpin) baseAttack = {1:2,2:4,3:6}[lines] || 0;
    else if (isMini) baseAttack = {1:1,2:1}[lines] || 0;
    else if (isAnySpin && lines >= 1) {
      baseAttack = season1 ? ((_hasAllspin || _hasWarlock) ? lines * 2 : lines) : ({1:0,2:1,3:2,4:3}[lines] || lines - 1);
    }
    else baseAttack = {1:0,2:1,3:2,4:3}[lines] || 0;
    this._b2bBreakHoles3 = 0;
    const puyotet = room && room.roomSettings && room.roomSettings.puyotetMode;
    const _prevRen = this.ren; // バッチコンボ用: コンボ更新前のren値
    if (lines > 0) {
      this.combo++;
      this.ren++;
    } else {
      this.combo = -1;
      this.ren = 0;
    }

    // コンボ数（0基準: 連続消去の1本目が0 / UIのCOMBO表示と同じ）
    // Magic MOD: ren-1 を用いる
    const _magicRen = hasMod(room, this.id, 'magic');
    const comboCount = _magicRen ? Math.max(0, this.ren - 1) : this.combo;

    // コンボ計算済み攻撃力（基本攻撃力>=1: 基本*(1+0.25*コンボ) / 基本0: ln式）
    let attack = 0;
    if (baseAttack >= 1) {
      attack = Math.floor(baseAttack * (1 + 0.25 * comboCount));
    } else if (comboCount <= 1) {
      attack = 0;
    } else {
      attack = Math.floor(Math.log(1 + 1.25 * comboCount));
    }
    // クイックプレイ限定: 0コンボのsingleは1
    if (qpIsQuickRoom(room) && lines === 1 && baseAttack === 0 && this.combo === 0) attack = 1;

    // B2B bonus
    if (season1) {
      // B2B bonus based on count table (only on B2B-able clears)
      if (isB2Bable) {
        if (this.b2bCount >= 68) attack += 5;
        else if (this.b2bCount >= 25) attack += 4;
        else if (this.b2bCount >= 9) attack += 3;
        else if (this.b2bCount >= 4) attack += 2;
        else if (this.b2bCount >= 2) attack += 1;
      }
    } else if (puyotet) {
      if (isB2B) attack += 1;
    } else {
      if (isB2B) {
        attack += _hasWarlock ? 2 : 1;
      }
      if (wasB2B && !isB2Bable && lines > 0 && this.b2bCount >= 4) {
        attack += this.b2bCount;
        // B2B解除分の火力は m をその B2B解除火力の 2 倍上げる
        if (qpIsQuickRoom(room)) this._b2bBreakMBonus = (this._b2bBreakMBonus || 0) + this.b2bCount * 2;
        this._b2bBreakHoles3 = Math.max(1, Math.floor(this.b2bCount / 3));
      }
    }

    // Update B2B state
    if (lines > 0) {
      if (isB2Bable) {
        const b2bStep = colorClear ? 3 : 1;
        if (this.b2b) this.b2bCount += b2bStep;
        else this.b2bCount = b2bStep;
        this.b2b = true;
      } else {
        this.b2b = false;
        this.b2bCount = 0;
      }
    }

    this.board = clearedBoard;
    if (lines > 0 && hasMod(room, this.id, 'magic')) this._randomizeGarbageHoles();
    this.lines += lines;
    this.lvl = Math.floor(this.lines/10)+1;
    this.score += lines*100*this.lvl + (isTSpin?lines*200:0);

    // ── Bomb mode: process bombs on cleared board ──
    if (_bombQueue && _bombQueue.length > 0) {
      try {
        while (_bombQueue.length > 0) {
          const { col, row } = _bombQueue.shift();
          if (row < 0 || row >= this.board.length) continue;
          bombExplodedCells.push({ col, row });
          for (let c = 0; c < this.cols; c++) {
            if (this.board[row][c] === 'G') {
              this.board[row][c] = 0;
              bombAttack++;
            }
          }
          const nr = row + 1;
          if (nr < this.board.length && this.board[nr][col] === 0 && this.board[nr].some(c => c === 'G')) {
            _bombQueue.push({ col, row: nr });
          }
        }
        // Remove empty rows created by bomb clearing
        if (bombAttack > 0) {
          const emptyRows = [];
          for (let r = 0; r < this.board.length; r++) {
            if (this.board[r].every(c => c === 0)) emptyRows.push(r);
          }
          if (emptyRows.length > 0) {
            for (const idx of emptyRows.sort((a,b)=>b-a)) {
              this.board.splice(idx, 1);
            }
            for (let i = 0; i < emptyRows.length; i++) {
              this.board.unshift(Array(this.cols).fill(0));
            }
          }
        }
      } catch(e) {
        console.error(`[BOT BOMB ERROR] ${this.name}:`, e.message);
      }
    }

    // ── Perfect Clear ──────────────────────────────────
    const allClear = this.board.every(r=>r.every(c=>c===0));
    if (allClear) {
      this.pcCycle++;
      this.pcFailed = 0;
      this.pcHuntMode = true;
    }

    // ── Final attack formula ─────────────────────────────────────
    if (room && room.roomSettings && room.roomSettings.puyotetMode) {
      attack = attack + Math.min(this.ren, 10);
    }
    // コンボ計算済み攻撃力は上で算出済み（旧 ren/コンボボーナスは新式で置換）

    if (allClear) {
      if ((room && room.roomSettings && room.roomSettings.season1Mode) || (room && room.roomSettings && room.roomSettings.puyotetMode)) {
        attack = 5; // season1/puyotet: fixed 5
      } else {
        attack = 5 + attack;  // 5段 + tetris firepower stacks
      }
    }

    let attackBeforeNerf = attack;
    // ── Time-based firepower multiplier（通常ルームのみ。QPでは人間側と同様に適用しない） ──
    if (attack > 0 && room && !qpIsQuickRoom(room)) {
      const _rs = room.roomSettings || {};
      const _elapsed = (Date.now() - this.startTime) / 1000;
      const _delay = (_rs.multiplierDelayMin ?? 1.6) * 60;
      const _interval = _rs.multiplierIntervalSec ?? 1;
      const _rate = _rs.multiplierRate ?? 0.03;
      if (_elapsed > _delay && _interval > 0) {
        const _steps = Math.floor((_elapsed - _delay) / _interval);
        attack = Math.floor(attack * (1 + _steps * _rate));
      }
    }
    // 整数化
    attack = Math.floor(attack);

    if (this.isBot && lines > 0) {
      //console.log(`[BOT ATK] ${this.name}: lines=${lines} spin=${spin} ren=${this.ren} b2b=${this.b2b} b2bCount=${this.b2bCount} allClear=${allClear} atkBefore=${attackBeforeNerf} atkAfter=${attack}`);
    }

    // Add bomb attack to total for garbage cancellation
    if (bombAttack > 0) attack += bombAttack;

    // ── Garbage cancellation logic ──────────────────────────────────
    // 相殺: Pendingのゴミ（queue全体）を対象にする
    let cancelPower = attack;
    // 到着が近い順（readyAtが小さい順）に相殺
    this.garbageQueue.sort((a,b)=>a.readyAt - b.readyAt);
    for (let i=0; i < this.garbageQueue.length && cancelPower > 0; i++) {
      const canCancel = Math.min(this.garbageQueue[i].lines, cancelPower);
      this.garbageQueue[i].lines -= canCancel;
      cancelPower -= canCancel;
    }
    this.garbageQueue = this.garbageQueue.filter(g => g.lines > 0);
    // 送信される攻撃は相殺後の残り
    const botCancelledByGarbage = attack - cancelPower;
    attack = cancelPower;
    // Blazing MOD用: 相殺に消えた分の攻撃換算（doubleGarbageの相殺倍率を考慮）。
    // blazing保持者はこの分も送信する（相殺されてもラインは送られる）。
    const botCancelMultAll = hasMod(room, this.id, 'doubleGarbage') ? 2 : 1;
    const botCancelOriginalExtra = Math.ceil(Math.max(0, botCancelledByGarbage) / botCancelMultAll);
    const botBlazingAll = hasMod(room, this.id, 'blazing');

    // すぐにせり上がるゴミ（armed）を適用（定期タイマーでも同じ処理を使う）
    const _garbageApplied = this._applyReadyGarbage() > 0;

    // duo: 相方がダウン中なら、ライン消去1回につき復活カウントを1進める。
    // attack>0に限定するとシングル消去（QPでは攻撃0）で復活が進まなくなるため
    // ライン消去の有無だけで判定する。
    if (room && lines > 0) qpAdvanceRevive(room, this.id, 1);

    if (room && attack > 0) {
      // クイックプレイ: 攻撃は1人のターゲットへ / 自身のmとXP上昇
      if (qpIsQuickRoom(room)) {
        const botCancelled = Math.max(0, botCancelledByGarbage || 0);
        const botOriginalLines = attack + botCancelOriginalExtra;
        // Blazing MOD（このMOD限定）: 火力2倍・相殺分も送信＆m上昇。非blazingは従来どおりnetのみ。
        const botFireLines = botBlazingAll ? senderFireLines(room, this.id, botOriginalLines) : attack;
        this.totalAttackSent += botFireLines;
        // 相殺分は m には寄与しない（全モード共通・Blazing MOD保持者のみ例外）。
        // XPは非エキスパート・非dropのみ相殺分も寄与させる（Blazing保持者は相殺分も送信扱いで常に寄与）。
        const botExpert = !!(room.roomSettings && room.roomSettings.expertMode);
        const botDrop = qpDropActive(room, this);
        const botModePenalty = (botExpert || botDrop) && !qpIsNeutralBot(room, this);
        const b2bBreakMExtra = this._b2bBreakMBonus || 0;
        this._b2bBreakMBonus = 0;
        qpGainLines(
          room, this.id,
          botFireLines + b2bBreakMExtra,
          (botBlazingAll ? botFireLines : attack + (botModePenalty ? 0 : botCancelled)) + b2bBreakMExtra
        );
        if (clearedRows && clearedRows.length > 0) {
        }
        const target = qpTargetOf(room, this.id);
        if (target && botFireLines > 0) {
          if (botFireLines >= 1 && botFireLines <= 3) {
            // 1〜3ラインの小攻撃は2ターゲットに半分ずつ送る
            const t2 = qpTargetOf(room, this.id, target.id);
            const half1 = Math.ceil(botFireLines / 2), half2 = Math.floor(botFireLines / 2);
            qpSendLines(room, this.id, target, half1, clearedRows || [], x, y);
            if (t2 && t2.id !== target.id && half2 > 0) qpSendLines(room, this.id, t2, half2, [], x, y);
            else if (half2 > 0) qpSendLines(room, this.id, target, half2, [], x, y);
          } else {
            qpSendLines(room, this.id, target, botFireLines, clearedRows || [], x, y);
          }
        }
        // hard duo: 相殺に使われた分も半分（切り上げ）を相方へ送る
        if (botCancelled > 0) qpSendDuoFriendlyFire(room, this.id, botCancelled, 0, 0);
        qpBroadcast(room);
      } else {
        const batchCombo = room.roomSettings && room.roomSettings.batchComboMode;
      // バッチコンボ: コンボ中に攻撃を蓄積
      if (batchCombo && this.ren >= 1) {
        if (!this.batchComboBuffer) this.batchComboBuffer = 0;
        this.batchComboBuffer += attack;
        // Blazing MOD: 相殺分は送信されるため、フラッシュ時に加算できるよう蓄積しておく（このMOD限定）
        if (botBlazingAll) this._batchCancelExtra = (this._batchCancelExtra || 0) + botCancelOriginalExtra;
        // 相手にバッチコンボの蓄積量を通知
        const humanTargets = room.players.filter(p => p.id !== this.id && p.alive);
        for (const t of humanTargets) {
          io.to(t.id).emit('batch_combo_update', { fromId: this.id, buffered: this.batchComboBuffer });
        }
      } else {
        // バッチコンボ: コンボ終了時、蓄積分を一括送信
        let totalAttack = attack;
        if (batchCombo && this.batchComboBuffer && this.batchComboBuffer > 0) {
          totalAttack += this.batchComboBuffer;
          this.batchComboBuffer = 0;
        }
        // Blazing MOD: 相殺された分（コンボ中に蓄積した分＋今回分）も火力に含める（このMOD限定）
        const _blazingCancelExtra = botBlazingAll ? ((this._batchCancelExtra || 0) + botCancelOriginalExtra) : 0;
        this._batchCancelExtra = 0;
        const botFireLines = senderFireLines(room, this.id, totalAttack + _blazingCancelExtra);
        if (bombAttack > 0) {
          const lineClearAtk = Math.max(0, botFireLines - bombAttack);
          if (lineClearAtk > 0) this.totalAttackSent += lineClearAtk;
          this.totalGarbageSent += bombAttack;
        } else {
          this.totalAttackSent += botFireLines;
        }
        const holes3 = this._b2bBreakHoles3 || 0;
        // ダブルガベージは受信側MOD。ボット直渡しはここで倍率適用、
        // 人間は deliverAttackTo 内で adjustForTargetMod×受信倍率 が適用される（二重適用しない）
        const flushBuffer = batchCombo && totalAttack > attack;
        const targets = resolveAttackTargets(room, this.id, botFireLines);
        for (const { target: t, lines: assigned } of targets) {
          if (t.isBot && typeof t.queueGarbage === 'function') {
            const recv = Math.max(1, Math.round(adjustForTargetMod(room, t.id, assigned) * receiveGarbageMultiplier(room, t.id)));
            t.queueGarbage(recv, this.id, holes3);
          } else {
            deliverAttackTo(room, this.id, t, assigned, holes3);
          }
          io.to(this.roomId).emit('attack_sent', { fromId: this.id, toId: t.id, attack: assigned, clearRows: clearedRows || [], lockX: x, lockY: y, cancelledByGarbage: botCancelledByGarbage || 0 });
          if (flushBuffer) io.to(t.id).emit('batch_combo_flush', { fromId: this.id, total: assigned });
        }
      }
      }
    } else if (room && attack === 0 && _prevRen >= 1 && this.batchComboBuffer && this.batchComboBuffer > 0) {
      // コンボ終了 (ren was >=1, now 0) but attack=0 → 蓄積分だけ送信
      const batchCombo = room.roomSettings && room.roomSettings.batchComboMode;
      if (batchCombo) {
        // Blazing MOD: 蓄積した相殺分も火力に含めて2倍で送信（このMOD限定）
        const _blazingCancelExtra = botBlazingAll ? (this._batchCancelExtra || 0) : 0;
        this._batchCancelExtra = 0;
        const totalAttack = senderFireLines(room, this.id, this.batchComboBuffer + _blazingCancelExtra);
        this.batchComboBuffer = 0;
        this.totalAttackSent += totalAttack;
        const holes3 = this._b2bBreakHoles3 || 0;
        const targets = resolveAttackTargets(room, this.id, totalAttack);
        for (const { target: t, lines: assigned } of targets) {
          if (t.isBot && typeof t.queueGarbage === 'function') {
            const recv = Math.max(1, Math.round(adjustForTargetMod(room, t.id, assigned) * receiveGarbageMultiplier(room, t.id)));
            t.queueGarbage(recv, this.id, holes3);
          } else {
            deliverAttackTo(room, this.id, t, assigned, holes3);
          }
          io.to(this.roomId).emit('attack_sent', { fromId: this.id, toId: t.id, attack: assigned, clearRows: [], lockX: x, lockY: y, cancelledByGarbage: 0 });
          io.to(t.id).emit('batch_combo_flush', { fromId: this.id, total: assigned });
        }
      }
    }

    if (room) {
      // スピン・ライン消去・ロックの視覚エフェクトを通知
      io.to(this.roomId).emit('opponent_spin', { id: this.id, spinType: effectiveSpin || 'LOCK' });
      if (lines > 0) {
        io.to(this.roomId).emit('opponent_line_clear', {
          id: this.id, count: lines, spinType: effectiveSpin, isB2B, ren: this.ren, allClear,
          attack: attack || 0, lockX: x, lockY: y, b2bCount: this.b2bCount
        });
      }
      this._broadcastBoardState(bombAttack>0?bombExplodedCells:undefined);
    }

    this.spawnPiece();

    this.locking = false;
  }

  // すぐにせり上がるゴミ（armed）を盤面へ適用して行数を返す（ロック時と定期タイマーで共用）
  _applyReadyGarbage(){
    if(!this.alive||!this.garbageQueue||!this.garbageQueue.length)return 0;
    const room=rooms[this.roomId];
    const now=Date.now();
    const armed=this.garbageQueue.filter(g=>g.readyAt<=now);
    if(!armed.length)return 0;
    this.garbageQueue=this.garbageQueue.filter(g=>g.readyAt>now);
    const remaining=armed.filter(g=>g.lines>0);
    if(!remaining.length)return 0;
    // コンボ中（ren>=1）はゴミを適用しない（PuyoTet除く）。500ms待ってキューへ戻す
    const _puyoGarbage=room&&room.roomSettings&&room.roomSettings.puyotetMode;
    if(!(_puyoGarbage||this.ren<1)){
      for(const g of remaining){this.garbageQueue.unshift({...g, readyAt:now+500});}
      return 0;
    }
    let linesToAdd=0;
    const _slowMode=room&&room.roomSettings&&room.roomSettings.slowMode;
    const CAP=_slowMode?1:8;
    const _botBadhole=!!(room&&hasMod(room,this.id,'badhole'));
    for(const g of remaining){
      if(linesToAdd>=CAP){this.garbageQueue.unshift({...g,readyAt:now+500});continue;}
      for(let i=0;i<g.lines;i++){
        if(linesToAdd>=CAP){
          this.garbageQueue.unshift({lines:g.lines-i,fromId:g.fromId,readyAt:now+500,holeCol:this._lastGarbageHoleCol>=0?this._lastGarbageHoleCol:0,holes3:g.holes3,serial:g.serial,end:g.end,seriality:g.seriality});
          break;
        }
        // QPイベントの messiness 由来 seriality を優先する
        let hc;
        const hardDuoSer=(room&&room._qpEventMessiness!==undefined&&room._qpEventMessiness!==null)?qpGarbageSeriality(room,this):null;
        const gser=hardDuoSer!==null?hardDuoSer:((g.seriality!==undefined&&g.seriality!==null)?g.seriality:(g.serial?1:0.3));
        if(g.serial&&g.holeCol!==undefined&&gser>=1){
          hc=g.holeCol;
        }else if(this._lastGarbageHoleCol>=0&&Math.random()<gser){
          hc=this._lastGarbageHoleCol;
        }else{
          // 判定に外れた行はチャンク指定列（設定確率どおり）。ランダム列にすると二重ばらけになる
          hc=g.holeCol!==undefined?g.holeCol:Math.floor(Math.random()*this.cols);
        }
        if(g.holes3){
          const shiftInterval=Math.max(1,g.holes3);
          const phase=Math.floor(linesToAdd/shiftInterval)%3;
          const baseCol=g.holeCol!==undefined?g.holeCol:hc;
          hc=(baseCol+phase)%this.cols;
        }
        hc=Math.max(0,Math.min(this.cols-1,hc|0));
        const row=Array(this.cols).fill(g.end?0:'G');
        if(!g.end){
          if(_botBadhole){
            const nh=Math.min(this.cols-1,4+Math.floor(Math.random()*3));
            const cells=[...Array(this.cols).keys()];
            for(let k=cells.length-1;k>0;k--){const j=Math.floor(Math.random()*(k+1));const t=cells[k];cells[k]=cells[j];cells[j]=t;}
            for(let k=0;k<nh;k++)row[cells[k]]=0;
          }else{
            row[hc]=0;
          }
        }
        this.board.push(row);this.board.shift();
        linesToAdd++;this.totalGarbageReceived++;
        this._lastGarbageHoleCol=hc;
      }
    }
    qpAnchorHardDuoPermanent(this.board);
    return linesToAdd;
  }

  // 現在の盤面状態をクライアントへ配信（bot_update）
  _broadcastBoardState(bombExplodedCells){
    const room=rooms[this.roomId];if(!room)return;
    const garbageLines=this.garbageQueue?this.garbageQueue.reduce((s,g)=>s+g.lines,0):0;
    io.to(this.roomId).emit('bot_update',{
      id:this.id,
      board:this.board.map(r=>r.map(c=>c||0)),
      qpPermanentRows:qpPermanentRowCount(this.board),
      score:this.score,lines:this.lines,level:this.lvl,
      nextPieces:this.nextQueue.slice(0,5),
      holdPiece:this.holdPiece,
      garbageLines,
      b2bCount:this.b2bCount,
      pps:this.pps,
      apm:this.apm,
      vs:this.vs,
      garbageQueue:this.garbageQueue,
      bombExplodedCells:bombExplodedCells
    });
  }

  // 定期ゴミ適用: 設置を待たずに投入待ちゴミを盤面へ反映して配信する
  _garbageTickerTick(){
    if(!this.alive)return;
    const n=this._applyReadyGarbage();
    if(n>0)this._broadcastBoardState();
  }

  // ── MOD: Magic ── 盤面上のゴミ行の穴位置をランダムに再配置
  _randomizeGarbageHoles(){
    for (const row of this.board){
      if(!row||!row.some(c=>c==='G'))continue;
      const positions=[];let holes=0;
      for(let i=0;i<row.length;i++){
        if(row[i]==='G'||row[i]===0){positions.push(i);if(row[i]===0)holes++;}
      }
      if(positions.length<2)continue;
      if(holes<=0)holes=1;
      if(holes>positions.length-1)holes=positions.length-1;
      for(let k=positions.length-1;k>0;k--){const j=Math.floor(Math.random()*(k+1));const t=positions[k];positions[k]=positions[j];positions[j]=t;}
      const newHoles=new Set(positions.slice(0,holes));
      for(const i of positions)row[i]=newHoles.has(i)?0:'G';
    }
  }

  queueGarbage(lines, fromId, holes3, holeCol, serial, seriality) {
    const room = rooms[this.roomId];
    // ── End MOD: 受けるゴミ量は receiveGarbageMultiplier で半減済み。3秒準備・穴だけの行（盤面全体がせり上がる）
    const _end = !!(room && hasMod(room, this.id, 'end'));
    const _block = !!(room && hasMod(room, this.id, 'block'));
    // バッチコンボ: 蓄積バッファからゴミを相殺
    if (room && room.roomSettings && room.roomSettings.batchComboMode && this.batchComboBuffer > 0) {
      const canCancel = Math.min(lines, this.batchComboBuffer);
      this.batchComboBuffer -= canCancel;
      lines -= canCancel;
      if (lines <= 0) return;
    }
    // 受け側が4wideでも、10wideの相手から穴列0..9が渡ってくることがある。
    // 範囲外の穴で row[hc] に書くと行幅が崩れて isValid/描画が壊れるので必ず収める。
    const hcRaw = (holeCol === undefined || holeCol === null) ? Math.floor(Math.random()*this.cols) : holeCol;
    const hc = Math.max(0, Math.min(this.cols - 1, hcRaw | 0));
    const delay = _block ? 3000 : (_end ? 3000 : (serial ? 0 : ((room && room.roomSettings && room.roomSettings.puyotetMode) ? 0 : 1000)));
    this.garbageQueue.push({ lines, fromId, readyAt: Date.now()+delay, holeCol: hc, holes3: holes3 || 0, serial: !!serial, end: _end, seriality: (seriality===undefined||seriality===null)?0.3:seriality });
  }

  startAutonomous(extraDelay = 0, immediateFirst = false) {
    if (this.thinkTimer) return;
    const gen = (this._autoGen = (this._autoGen || 0) + 1);
    const tick = () => {
      if (gen !== this._autoGen || !this.alive) return;
      const room = rooms[this.roomId];
      if (!room || room.shogiMode) return;
      if (!room.started && !(room.quickPlayMode && room._qpStandby)) return;
      // Use setTimeout(0) to yield to other pending timers (other bots)
      this.thinkTimer = setTimeout(() => {
        if (gen !== this._autoGen) return;
        const t0 = Date.now();
        this.think(() => {
          if (gen !== this._autoGen || !this.alive) return;
          // PPS制御: think実行時間を差し引いた残り時間だけ待って次へ
          // botPps は対戦中でも変更されるため、開始時に固定せず毎周期 this.thinkDelay を読み直す
          const elapsed = Date.now() - t0;
          const wait = Math.max(0, this.thinkDelay - elapsed);
          this.thinkTimer = setTimeout(tick, wait);
        });
      }, 0);
    };
    const begin = () => {
      if (gen !== this._autoGen) return;
      this.startTime = Date.now();
      this._lastPlacementAt = Date.now();
      this.thinkTimer = setTimeout(tick, immediateFirst ? 0 : this.thinkDelay);
    };
    this.thinkTimer = setTimeout(begin, extraDelay);
  }

  stop() {
    this.stopStatsTimer();
    this._autoGen = (this._autoGen || 0) + 1;
    if (this.thinkTimer) { clearTimeout(this.thinkTimer); this.thinkTimer = null; }
    if (this._animTimer) { clearTimeout(this._animTimer); this._animTimer = null; }
    this._animSeq = (this._animSeq || 0) + 1;
    this._cc2Gen = (this._cc2Gen || 0) + 1;
    this.alive = false;
    if (this._cc2Engine) {
      // WASM の探索スレッドを解放（放置 bot が CPU を掴み続けるのを防ぐ）
      try { if (typeof this._cc2Engine.dispose === 'function') this._cc2Engine.dispose(); } catch (e) {}
      this._cc2Engine = null;
    }
  }
}

// ── クイックプレイ用リプレイボット ───────────────────────────────
// 録画した配置を時系列で再生し、フレームが尽きたら通常AIへフォールバック。
// 猶予ライン (20 - 一番上のゴミ位置) を超えるゴミが届いたらゲームオーバー。
class ReplayBot extends BotPlayer {
  constructor(id, name, roomId, bag, record, botPps = 1.0, level = 3, ppsLock = false) {
    super(id, name, level, roomId, bag, null, 'normal', botPps);
    this.botType = 'replay';
    this._replay = record || null;
    this._frames = (record && Array.isArray(record.frames)) ? record.frames.slice() : [];
    this._frameIdx = 0;
    this._lastFrameT = null;
    this._ppsLock = !!ppsLock;
  }
  resetReplay() { this._frameIdx = 0; this._lastFrameT = null; }
  think(cb) {
    if (!this.alive || !this.currentPiece) { if (cb) cb(); return; }
    if (this._replay && this._frameIdx < this._frames.length) {
      const f = this._frames[this._frameIdx];
      const pp = f && f.placedPiece;
      if (pp && pp.type === this.currentPiece.type) {
        this._frameIdx++;
        this._lastFrameT = (typeof f.timestamp === 'number') ? f.timestamp : this._lastFrameT;
        const rot = (((pp.rotation % 4) + 4) % 4);
        this.executePlacement({ rot, x: pp.x, y: pp.y, exactY: false, useHold: false, wasKicked: false }, cb);
        return;
      }
      // 記録と不一致（ホールド等）→ フレームを進めて CC2 へ委譲
      this._frameIdx++;
    }
    this._thinkCC2(cb);
  }
  startAutonomous(extraDelay = 0) {
    if (this.thinkTimer) return;
    const gen = (this._autoGen = (this._autoGen || 0) + 1);
    const tick = () => {
      if (gen !== this._autoGen || !this.alive) return;
      const room = rooms[this.roomId];
      if (!room || room.shogiMode) return;
      if (!room.started && !(room.quickPlayMode && room._qpStandby)) return;
      this.thinkTimer = setTimeout(() => {
        if (gen !== this._autoGen) return;
        const t0 = Date.now();
        this.think(() => {
          if (gen !== this._autoGen || !this.alive) return;
          let wait = 520;
          if (this._ppsLock) {
            wait = this.thinkDelay;
          } else if (this._frameIdx < this._frames.length) {
            const f = this._frames[this._frameIdx];
            if (typeof f.timestamp === 'number' && this._lastFrameT !== null) {
              wait = Math.max(45, Math.min(2000, f.timestamp - this._lastFrameT));
            }
          }
          const used = Date.now() - t0;
          this.thinkTimer = setTimeout(tick, Math.max(30, wait - used));
        });
      }, 0);
    };
    this.thinkTimer = setTimeout(tick, extraDelay + 250);
  }
  // 猶予ライン: (20 - top visible garbage row) を超えるゴミが届いたら死亡
  queueGarbage(lines, fromId, holes3, holeCol, serial, seriality) {
    if (!this.alive) return;
    if (lines >= this._graceLines()) {
      this.alive = false;
      const room = rooms[this.roomId];
      if (room) {
        io.to(this.roomId).emit('player_dead', { id: this.id, name: this.name });
        checkGameEnd(this.roomId);
      }
      return;
    }
    super.queueGarbage(lines, fromId, holes3, holeCol, serial, seriality);
  }
  _graceLines() {
    let topRow = -1;
    for (let r = HIDDEN; r < ROWS + HIDDEN; r++) {
      const row = this.board[r];
      if (row && row.some(c => c === 'G' || c === 'R')) { topRow = r; break; }
    }
    const visible = topRow < 0 ? -1 : topRow - HIDDEN;
    return Math.max(1, ROWS - Math.max(0, visible));
  }
}


// ── Room helpers ──────────────────────────────────────────────────
function createRoom(roomId) {
  rooms[roomId] = {
    _rid: roomId, quickPlayMode: false, rankedMode: false, rankPointTarget: 3,
    players: [], bots: [], started: false, host: null, chat: [],
    bagSeed: Math.floor(Math.random()*1000000),
    mutationMode: false, mutationSeed: 0, shogiMode: false,
    lastActivity: Date.now(),
    roomSettings: {
      mutationRate: 60, gravityBase: 1000, gravityDec: 80,
      gravityMin: 50, lockDelay: 500, botLevel: 5, shogiMode: false,
      botType: 'normal', botPps: 2.5,  // ボット種類(通常AI/allspin/coldclear)・PPS設定
      recordTraining: false,  // ホストが設置データ記録を有効化できる
      soloMode: false,         // 1人でもゲーム開始できる
      fortyLineMode: false,    // 40ラインモード
      blitzMode: false,        // 2分間スコアアタックモード
      fourWideMode: false,      // 4Wideモード（ボード幅4列）
      cheeseMode: false,         // チーズモード（せり上がりゴミ）
      puyotetMode: false,        // ぷよテトモード（足し算REN・即時ゴミ・B2B固定+1）
      bombMode: false,           // ボムモード（穴にミノを設置すると縦列のゴミが消えて相手へ）
      slowMode: false,           // スローモード（非コンボ時1ラインずつせり上がり）
      season1Mode: false,        // シーズン1モード（B2Bカウント制ボーナス）
      batchComboMode: false,     // バッチコンボモード（コンボ中に攻撃を蓄積、終了時に一括送信）
      sevenPointMode: false,     // 7点マッチ（ラウンド勝者に1点、先に目標点でセット終了）
      pointTarget: 7,            // 7点マッチの目標ポイント
      targetMode: 'random',      // 攻撃対象の決め方: 'random'=ランダムな1人へ全火力 / 'spread'=生存者全員へ分散
      expertMode: false,         // QPエキスパート: ゴミ準備3秒・XP減衰1.5倍・相殺分はm/climb上昇なし（非エキスパートはXPのみ寄与）・穴ズレ+10%・即時出現
      boardRows: 20,             // 盤面の高さ（20以外はBot不可）
      puyoLookahead: 2,          // ぷよボットの読みの深さ（何手先まで読むか / 0-5）
      garbageMultiplier: 5,      // ぷよ↔テトリス変換倍率 (公式準拠: 1ライン≒おじゃま5個) (ojama=lines*n / lines=ojama/n)
      multiplierDelayMin: 1.6,   // 火力倍率開始までの時間(分)
      multiplierIntervalSec: 1,  // 火力倍率増加間隔(秒)
      multiplierRate: 0.03,      // 火力倍率の増加量(1間隔あたり)
      duoOn: false,              // duoモード（人間+companion botのチーム登頂）
      duoHard: false,            // duo難易度 hard（直列穴・即時投入）
      companionPps: 3.0,         // companion bot のPPS
      // Cold Clear 2 bot の評価 weights 倍率（1.0=既定。0〜5）
      cc2B2b: 1,                 // B2B の維持・B2B消去ボーナスの重要さ
      cc2Combo: 1,               // コンボ攻撃の重要さ
      cc2Tspin: 1,               // Tスピン（T槽/ミニ/フル）の重要さ
      cc2Attack: 1               // ライン消去・PC の重要さ（火力）
    }
  };
}
function getRoom(roomId) { return rooms[roomId]; }
function allPlayers(room) { return [...room.players, ...room.bots]; }
function addSpectator(room, socket, name) {
  if (!room.spectators) room.spectators = [];
  room.spectators = room.spectators.filter(s => s.id !== socket.id && s.name !== name);
  room.spectators.push({ id: socket.id, name });
  socket.join(room._rid);
  socket.roomId = room._rid;
  socket.playerName = name;
  lastRoom[name] = room._rid;
}

// 試合終了時にライブなボットインスタンスを、ロビー表示・次試合で再利用できる
// プレーンな entry に戻す。これをせず room.bots=[] にすると、試合終了と同時に
// ボットが部屋から消えてしまい「終了したらボットも抜ける」症状になる。
function botsToEntries(room) {
  if (!room || !Array.isArray(room.bots)) return;
  room.bots = room.bots.map(b => ({
    id: b.id, name: b.name, isBot: true,
    botLevel: b.botLevel, botType: b.botType, botPps: b.botPps,
    alive: true, mod: b.mod,
    _rankSpec: b._rankSpec, _rankTR: b._rankTR, targetVs: b.targetVs, targetApm: b.targetApm
  }));
}

function broadcastRoomUpdate(room, roomId) {
  room.lastActivity = Date.now();
  const allP = allPlayers(room).map(p => ({
    id: p.id, name: p.name, isBot: !!p.isBot, botLevel: p.botLevel || null, botType: p.botType || null
  }));
  io.to(roomId).emit('room_update', {
    players: allP, host: room.host, started: room.started,
    mutationMode: room.mutationMode, mutationSeed: room.mutationSeed,
    quickPlayMode: !!room.quickPlayMode,
    roomSettings: room.roomSettings,
    hasCustomCode: !!(room.customBot||customBotCode.has(roomId)),
    playerModes: room.playerModes||{},
    playerMods: room.playerMods||{},
    playerModLists: room.playerModLists||{}
  });
}

// ── Puyo attack sending (shared by human and bot) ─────────────────────
// 攻撃を1人の宛先に配送する。
// 送信者がテトリスなら lines は行数、ぷよなら ojama 個数として解釈する。
//
// 旧実装は「bot なら queueGarbage、それ以外は io.to(id).emit(...)」という
// 2分岐しかなく、ぷよ宛てが bot の場合 io.to(botId).emit('receive_puyo_ojama') に
// なっていた。bot には socket が無いのでこの emit は誰の Room にも届かず、
// 「テトリスからぷよに火力が送られない」症状の原因だった。
// bot には変換済みの値をメソッド直接呼び出しで渡す。
function deliverAttackTo(room, fromId, target, lines, holes3) {
  if (!room || !target || !(lines > 0)) return;
  const id = target.id;
  const mult = (room.roomSettings && room.roomSettings.garbageMultiplier) || 5;
  const senderIsPuyo = !!(room.playerModes && room.playerModes[fromId] === 'puyo');
  const hasOjama = !!(target.isBot && typeof target.queueOjama === 'function');
  const hasLines = !!(target.isBot && typeof target.queueGarbage === 'function');
  const targetIsPuyo = !!(room.playerModes && room.playerModes[id] === 'puyo') || hasOjama;
  // ダブルガベージ: 受け取るゴミ量を2倍（受信側）
  const recvMult = receiveGarbageMultiplier(room, id);

  if (targetIsPuyo) {
    let ojama = Math.floor(senderIsPuyo ? lines : lines * mult);
    ojama = Math.max(1, Math.floor(ojama * recvMult));
    if (hasOjama) target.queueOjama(ojama);
    else io.to(id).emit('receive_puyo_ojama', { ojama, fromId });
    return;
  }
  let ln = Math.floor(senderIsPuyo ? lines / mult : lines);
  ln = Math.max(1, Math.floor(adjustForTargetMod(room, id, ln) * recvMult));
  if (ln <= 0) return;
  if (hasLines) target.queueGarbage(ln, fromId, holes3 || 0);
  else io.to(id).emit('receive_garbage', { lines: ln, fromId, holes3: holes3 || 0, targetMods: getModList(room, id), targetMod: (getModList(room,id)[0]||'none') });
}

// 通常部屋の攻撃対象を決める。
//   targetMode==='random'（既定）: 生存する相手からランダムに1人へ全火力
//   targetMode==='spread': 生存する相手全員へ floor(total/n) ずつ（端数は切り捨て）
//     1人分が1以下になる場合は random にフォールバック（全火力を1人へ）
// 戻り値: [{ target, lines }]。QP は対象外（qpTargetOf / qpSendLines を使う）。
function resolveAttackTargets(room, fromId, total) {
  const out = [];
  if (!room || !(total > 0)) return out;
  const me = allPlayers(room).find(p => p.id === fromId);
  const others = allPlayers(room).filter(p =>
    p.id !== fromId && p.alive && !(me && qpIsTeammate(room, me, p)));
  if (!others.length) return out;
  const mode = (room.roomSettings && room.roomSettings.targetMode) || 'random';
  if (mode === 'spread') {
    const n = others.length;
    const per = Math.floor(total / n);
    if (per > 1) {
      for (const p of others) out.push({ target: p, lines: per });
      return out;
    }
    // 1人分が1以下 → ランダム1人へ全火力（端数切り捨てで無意味になるのを防ぐ）
  }
  const t = others[Math.floor(Math.random() * others.length)];
  out.push({ target: t, lines: total });
  return out;
}

function puyoSendAttack(room, fromId, total) {
  // 人間のぷよプレイヤーはクライアント側 garbageRate(=puyoPowerMult) で攻撃量を計算済み。
  // bot(ぷよ脳)はクライアント側レートを持たないため、サーバー側で puyoPowerMult を適用する。
  const senderIsBot = !!(room && room.bots && room.bots.some(b => b.id === fromId));
  const __pm = senderIsBot ? ((room && room.roomSettings && room.roomSettings.puyoPowerMult) || 1.0) : 1.0;
  const __atk = senderFireLines(room, fromId, Math.round((total || 0) * __pm));
  if (__atk <= 0) return;
  const targets = resolveAttackTargets(room, fromId, __atk);
  const mult = (room.roomSettings && room.roomSettings.garbageMultiplier) || 5;
  targets.forEach(({ target: p, lines: assigned }) => {
    const targetMode = (room.playerModes && room.playerModes[p.id]) || 'tetris';
    // ダブルガベージMODは「受け取るゴミの量」を2倍（受信側）
    const recvMult = receiveGarbageMultiplier(room, p.id);
    if (p.isBot && typeof p.queueOjama === 'function') {
      p.queueOjama(Math.floor(assigned * recvMult));
    } else if (p.isBot && p.queueGarbage) {
      p.queueGarbage(adjustForTargetMod(room, p.id, Math.floor(assigned * recvMult / mult)), fromId);
    } else if (targetMode === 'tetris') {
      const lines = Math.floor(assigned * recvMult / mult);
      if (lines > 0) io.to(p.id).emit('receive_garbage', { lines: adjustForTargetMod(room, p.id, lines), fromId, fromPuyo: true, targetMods: getModList(room, p.id), targetMod: (getModList(room,p.id)[0]||'none') });
    } else {
      io.to(p.id).emit('receive_puyo_ojama', { ojama: Math.floor(assigned * recvMult), fromId });
    }
    io.to(room._rid).emit('attack_sent', { fromId, toId: p.id, attack: assigned, clearRows: [] });
  });
}

function checkGameEnd(roomId) {
  const room = getRoom(roomId); if (!room || !room.started) return;
  const alive = allPlayers(room).filter(p => p.alive);
  const humanAlive = room.players.filter(p => p.alive);

  // プレイヤー（人間＋bot）が1人以下になったら終了
  // duo: 人間とcompanionが両方死んだときだけ終了（片方が生きていれば続行）
  let shouldEnd;
  if (room.isSolo) {
    if (qpIsDuo(room)) {
      const comp = qpGetCompanion(room);
      shouldEnd = humanAlive.length === 0; // 人間が全員ダウンしたら終了（companionの存続は問わない: 無限続行バグ修正）
    } else {
      shouldEnd = humanAlive.length === 0;
    }
  } else {
    shouldEnd = alive.length <= 1;
  }

  if (shouldEnd) {
    room.started = false;
    // クイックプレイ: 人間が全滅で終了 → 状態をリセットして試合前に戻す（プールからは削除しない）
    if (qpIsQuickRoom(room)) {
      qpStopRecording(roomId);
      const scores = allPlayers(room).map(p => ({ id: p.id, name: p.name, score: p.score||0, lines: p.lines||0, attackSent: p.totalAttackSent||0 }));
      if (qpIsRankedRoom(room)) {
        const qp = qpEnsureState(room);
        const standings = qpGetRankList(room);
        const human = room.players.find(p => !p.isBot) || room.players[0];
        const roundWinner = standings[0] || null;
        const pm = room.pointMatch || {round:1,target:room.rankPointTarget,points:{},totalPieces:0,totalAttackSent:0,totalElapsedMs:0};
        if (roundWinner) pm.points[roundWinner.id] = (pm.points[roundWinner.id] || 0) + 1;
        const st = human ? qp.players[human.id] : null;
        if (human && st) {
          pm.totalPieces += human.pieceCount || 0;
          pm.totalAttackSent += human.totalAttackSent || 0;
          pm.totalElapsedMs += Math.max(1, Date.now() - (room.startTime || Date.now()));
        }
        room.pointMatch = pm;
        const matchWinnerId = Object.keys(pm.points).find(id => pm.points[id] >= pm.target) || null;
        const payload = {
          winner:roundWinner ? {id:roundWinner.id,name:roundWinner.name} : null,
          standings, points:Object.assign({},pm.points), round:pm.round, target:pm.target,
          nextRoundInMs:3200, ranked:true, hostId:room.host, scores
        };
        if (matchWinnerId) {
          const current = loadRankData(human ? human.name : 'PLAYER');
          const nearestBot = room.bots.slice().sort((a,b)=>Math.abs((a._rankTR||0)-current.tr)-Math.abs((b._rankTR||0)-current.tr))[0];
          const scoreFor = human ? (pm.points[human.id] || 0) : 0;
          const scoreAgainst = human ? Object.keys(pm.points).reduce((sum,id)=>sum+(id===human.id?0:(pm.points[id]||0)),0) : 0;
          const quickSec = Math.max(0.001, (Date.now() - ((human && human.startTime) || room.startTime || Date.now())) / 1000);
          const quickPieces = human ? (human.lockCount || human.pieceCount || 0) : 0;
          const quickPps = quickPieces / quickSec;
          const quickStats = { pps: quickPps, apm: ((human && human.totalAttackSent) || 0) / quickSec * 60, vs: ((((human && human.totalAttackSent) || 0) + ((human && human.totalGarbageCleared) || 0)) / Math.max(1, quickPieces)) * quickPps * 100 };
          const result = applyRankResult(human ? human.name : 'PLAYER', matchWinnerId === (human && human.id), nearestBot ? nearestBot._rankTR : 0, {scoreFor,scoreAgainst,target:pm.target,stats:quickStats});
          room.rankPointTarget = rankForTR(result.after.tr).points;
          pm.target = room.rankPointTarget;
          payload.matchWinnerId = matchWinnerId;
          payload.rankResult = result;
          io.to(roomId).emit('rank_match_end', payload);
        } else {
          pm.round++;
          io.to(roomId).emit('rank_end', payload);
        }
      } else {
      // QP mランキング: 生存人間の最終mを記録（死亡者はgame_over時に記録済み）
      room.players.forEach(ph => { if (!ph.isBot && ph.alive && !(room._qpRankRecorded&&room._qpRankRecorded.has(ph.id))) { room._qpRankRecorded=room._qpRankRecorded||new Set(); room._qpRankRecorded.add(ph.id); qpRankRecord(room, ph.id); } });
        io.to(roomId).emit('game_end', {
          winner: null, winnerName: 'Quick Play', scores,
          quickPlay: true, isSolo: true, hostId: room.host
        });
        // 死亡後は自動で再開しない（ランクドはラウンド自動継続のため対象外）
        room._qpAwaitingStart = true;
        room._qpStartAllowed = false;
      }
      // 人間の状態のみリセット（ボットは継続）
      room.players.forEach(p => {
        if (!p.isBot) {
          p.alive = true;
          p.board = null;
          p.score = 0;
          p.lines = 0;
          p.combo = 0;
          p.b2b = false;
          p.b2bCount = 0;
          p.ren = 0;
        }
      });
      if (qpIsRankedRoom(room)) room.bots.forEach(b => qpResetBot(b, room.bagSeed));
      qpResetClimb(room);
      room._qpRevive = {};
      room._qpMissions = {};
      room._qpHardDuoEvent = null; // hard duoイベントもリセット
      room._qpStandby = true;
      qpBroadcast(room);
      io.to(roomId).emit('qp_reset', { players: qpGetRankList(room), started: false });
      return;
    }
    room.bots.forEach(b => b.stop());
    const winner = room.isSolo ? null : (alive[0] || null);
    const roundElapsedMs = Math.max(1, Date.now() - (room.startTime || Date.now()));
    const roundSec = roundElapsedMs / 1000;
    const activeMsFor = p => p.isBot ? Math.max(1, Date.now() - (p.startTime || room.startTime || Date.now())) : roundElapsedMs;
    const pieceCountFor = p => p.finalPieceCount !== undefined ? p.finalPieceCount : (p.isBot ? (p.lockCount || p.pieceCount || 0) : (p.pieceCount || 0));
    const scores = allPlayers(room).map(p => ({
      id: p.id, name: p.name, score: p.score||0, lines: p.lines||0,
      attackSent: p.totalAttackSent||0, garbageReceived: p.totalGarbageReceived||0,
      pps: p.finalPps !== undefined ? p.finalPps : (pieceCountFor(p) / (activeMsFor(p) / 1000)),
      apm: p.finalApm !== undefined ? p.finalApm : ((p.totalAttackSent||0) / (activeMsFor(p) / 1000) * 60)
    }));
    const match = !qpIsQuickRoom(room) ? room.pointMatch : null;
    if (match) {
      if (winner && match.points[winner.id] !== undefined) match.points[winner.id]++;
      if (!match.totalActiveMs) match.totalActiveMs = {};
      if (!match.totalGarbageCleared) match.totalGarbageCleared = {};
      allPlayers(room).forEach(p => {
        match.totalPieces[p.id] = (match.totalPieces[p.id]||0) + pieceCountFor(p);
        match.totalAttackSent[p.id] = (match.totalAttackSent[p.id]||0) + (p.totalAttackSent||0);
        match.totalGarbageCleared[p.id] = (match.totalGarbageCleared[p.id]||0) + (p.totalGarbageCleared||0);
        match.totalActiveMs[p.id] = (match.totalActiveMs[p.id]||0) + activeMsFor(p);
      });
      match.totalElapsedMs += roundElapsedMs;
      const averages = {};
      Object.keys(match.points).forEach(id => {
        const totalSec = Math.max(0.001, (match.totalActiveMs[id] || match.totalElapsedMs) / 1000);
        const pieces = match.totalPieces[id] || 0;
        const pps = pieces / totalSec;
        averages[id] = {
          pps,
          apm: (match.totalAttackSent[id]||0) / totalSec * 60,
          vs: ((match.totalAttackSent[id]||0) + (match.totalGarbageCleared[id]||0)) / Math.max(1, pieces) * pps * 100
        };
      });
      const matchWinnerId = Object.keys(match.points).find(id => match.points[id] >= match.target) || null;
      const payload = {
        scores, points: match.points, round: match.round, target: match.target,
        roundWinner: winner ? winner.id : null,
        roundWinnerName: winner ? winner.name : 'Draw',
        averages, isSolo: !!room.isSolo, hostId: room.host
      };
      if (matchWinnerId) {
        let rankResult = null;
        if (qpIsRankedRoom(room) && !room.rankResultApplied) {
          room.rankResultApplied = true;
          const human = room.players.find(p => !p.isBot) || room.players[0];
          const opponent = room.bots[0];
          const scoreFor = human ? (match.points[human.id] || 0) : 0;
          const scoreAgainst = human ? Object.keys(match.points).reduce((sum,id)=>sum+(id===human.id?0:(match.points[id]||0)),0) : 0;
          const humanWon = matchWinnerId === (human && human.id);
          const opponentTRBefore = (opponent && opponent._rankTR) || room.rankOpponentTR || 0;
          rankResult = applyRankResult(human ? human.name : 'PLAYER', humanWon, opponentTRBefore, {scoreFor,scoreAgainst,target:match.target,stats:human?averages[human.id]:null});
          let botRankResult = null;
          if (opponent && opponent._rankBotKey) {
            botRankResult = applyRankResult(opponent._rankBotKey, !humanWon, rankResult.before.tr, {scoreFor:scoreAgainst,scoreAgainst:scoreFor,target:match.target,stats:opponent?averages[opponent.id]:null});
            opponent._rankTR = botRankResult.after.tr;
            room.rankOpponentTR = botRankResult.after.tr;
            opponent._rankSpec = rankBotSpec(botRankResult.after.tr);
            opponent._rankSpec.name = `🏆${botRankResult.rank}`;
            opponent._rankSpec.rank = botRankResult.rank;
            opponent.name = opponent._rankSpec.name;
            opponent.botPps = opponent._rankSpec.botPps;
            opponent.targetVs = opponent._rankSpec.targetVs;
            opponent.targetApm = opponent._rankSpec.targetApm;
            payload.botRankResult = botRankResult;
          }
          room.rankPointTarget = rankForTR(rankResult.after.tr).points;
          payload.rankResult = rankResult;
          io.to(roomId).emit('ranked_state', {
            tr:rankResult.after.tr, rank:rankResult.rank, internalRate:rankResult.after.internalRate,
            target:room.rankPointTarget, points:match.points,
            opponent:opponent ? {id:opponent.id,name:opponent.name,rank:opponent._rankSpec&&opponent._rankSpec.rank,tr:opponent._rankTR} : null
          });
        }
        io.to(roomId).emit('game_end', {
          ...payload, matchEnd: true,
          winner: matchWinnerId,
          winnerName: allPlayers(room).find(p => p.id === matchWinnerId)?.name || 'Draw',
          ranked: qpIsRankedRoom(room), rankResult
        });
      } else {
        io.to(roomId).emit('round_end', { ...payload, nextRoundInMs: 3200 });
        match.round++;
      }
      stopRecording(roomId, { winner: winner ? winner.id : null, scores });
      room.players.forEach(p => { p.alive=true; p.board=null; });
      if (qpIsRankedRoom(room)) room.bots.forEach(b => { b.alive=true; b._diedAt=null; });
      else botsToEntries(room);
      room.isSolo = false;
      if (matchWinnerId) {
        room.pointMatch = null;
        if (room.spectators) room.spectators = [];
        if (qpIsRankedRoom(room)) {
          try { qpStopTicker(room); } catch(e){}
          try { qpStopRecording(roomId); } catch(e){}
          room.bots.forEach(b => { try { if (b.stop) b.stop(); } catch(e){} });
          const members = [...room.players, ...(room.spectators || [])];
          for (const m of members) {
            try {
              const s = io.sockets.sockets.get(m.id);
              if (s) { s.roomId = null; s.leave(roomId); }
            } catch(e){}
          }
          try { io.socketsLeave(roomId); } catch(e){}
          delete rooms[roomId];
          customBotCode.delete(roomId);
          return;
        }
      }
      broadcastRoomUpdate(room, roomId);
      return;
    }
    io.to(roomId).emit('game_end', {
      winner: winner ? winner.id : null,
      winnerName: winner ? winner.name : (room.isSolo ? 'Game Over' : 'Draw'),
      scores,
      isSolo: !!room.isSolo,
      hostId: room.host
    });
    // 学習データ保存
    stopRecording(roomId, { winner: winner ? winner.id : null, scores });
    room.players.forEach(p => { p.alive=true; p.board=null; });
    botsToEntries(room);
    room.isSolo = false;
    if (room.spectators) room.spectators = [];
    // ボットを entry に戻した後の部屋の状態を配信（ロビーにボットが残って見えるように）
    broadcastRoomUpdate(room, roomId);
  }
}

let _botCounter = 0;
function makeBotId() { return `bot_${Date.now()}_${_botCounter++}`; }
const BOT_NAMES = ['NOVA','APEX','ZETA','ORION','VOLT','FLUX','NEXUS','CIPHER'];
const customBotCode = new Map(); // roomId -> { code, filename }

// ── Socket.IO ─────────────────────────────────────────────────────
function markOnline(socket, name){
  socket.playerName = name;
  onlinePlayers[socket.id] = { id: socket.id, name, roomId: socket.roomId || null };
  broadcastOnlinePlayers();
}
function refreshOnlineRoom(socket){
  if (!socket.playerName || !onlinePlayers[socket.id]) return;
  onlinePlayers[socket.id].roomId = socket.roomId || null;
  broadcastOnlinePlayers();
}
function broadcastOnlinePlayers() {
  const list = Object.values(onlinePlayers);
  io.emit('online_players', list);
}

io.on('connection', (socket) => {

  console.log('connected:', socket.id);
  socket.playerName = null;

  socket.on('set_name', ({name}) => {
    if (!name) return;
    markOnline(socket, name);
    if (name !== 'Uni298') {
      discordNotify.notifyOnline(name);
    }
  });

  socket.on('get_user_settings', ({name}={}, ack) => {
    const n = String((name && String(name).trim()) || socket.playerName || '').trim();
    if (!n) { if (typeof ack === 'function') ack(null); return; }
    if (typeof ack === 'function') ack(loadUserSettings(n));
  });

  socket.on('save_user_settings', ({name, settings}={}) => {
    const n = String((name && String(name).trim()) || socket.playerName || '').trim();
    if (!n || !settings || typeof settings !== 'object' || Array.isArray(settings)) return;
    saveUserSettings(n, settings);
  });

  socket.on('get_rank_data', ({name}={}, ack) => {
    const n = String((name && String(name).trim()) || socket.playerName || '').trim();
    if (!n) { if (typeof ack === 'function') ack(null); return; }
    const data = loadRankData(n);
    if (typeof ack === 'function') ack(Object.assign({rank:rankForTR(data.tr).rank, points:rankForTR(data.tr).points},data));
  });

  socket.on('create_room', ({ name, roomId: requestedId }) => {
    if (requestedId) {
      const er = getRoom(requestedId.toUpperCase());
      if (er) {
        const rid = requestedId.toUpperCase();
        if (er.started) { socket.emit('error',{msg:'Game already started'}); return; }
        if (er.players.find(p=>p.name===name)) { socket.emit('error',{msg:'Name already in room'}); return; }
        er.players.push({id:socket.id,name,board:null,score:0,lines:0,level:1,alive:true,combo:0,b2b:false});
        socket.join(rid); socket.roomId=rid; socket.playerName=name; lastRoom[name]=rid;
        if (!onlinePlayers[socket.id]) markOnline(socket, name); else refreshOnlineRoom(socket);
        socket.emit('room_joined',{roomId:rid,players:allPlayers(er)});
        broadcastRoomUpdate(er,rid); return;
      }
    }
    const roomId = requestedId&&requestedId.length>=4 ? requestedId.toUpperCase() : Math.random().toString(36).substr(2,6).toUpperCase();
    createRoom(roomId);
    const room=getRoom(roomId);
    room.host=socket.id;
    room.players.push({id:socket.id,name,board:null,score:0,lines:0,level:1,alive:true,combo:0,b2b:false});
    room._lastHumanAt = Date.now();
    socket.join(roomId); socket.roomId=roomId; socket.playerName=name; lastRoom[name]=roomId;
    if (!onlinePlayers[socket.id]) markOnline(socket, name); else refreshOnlineRoom(socket);
    socket.emit('room_created',{roomId,players:allPlayers(room)});
    broadcastRoomUpdate(room,roomId);
  });

  socket.on('quick_play', ({name}) => {
    if (!name) return;
    let room = null;
    const lastRid = lastRoom[name];
    if (lastRid) {
      const r = getRoom(lastRid);
      if (r && qpIsQuickRoom(r)) room = r;
    }
    if (room && room.started) {
      if (lastRid !== room._rid) {
        room = null;
      } else {
        // 進行中でも観戦ではなく一緒に参加する
        if (qpMidJoinRoom(room, socket, name)) return;
        if (!room.spectators) room.spectators = [];
        if (!room.spectators.find(s => s.id === socket.id)) room.spectators.push({id: socket.id, name});
        socket.join(room._rid); socket.roomId = room._rid; socket.playerName = name; lastRoom[name] = room._rid;
        if (!onlinePlayers[socket.id]) markOnline(socket, name); else refreshOnlineRoom(socket);
        socket.emit('spectate_joined', {
          roomId: room._rid, quickPlayMode: true, host: room.host,
          players: allPlayers(room).map(p=>({id:p.id,name:p.name,isBot:!!p.isBot,botLevel:p.botLevel||null,botType:p.botType||null,board:p.board,score:p.score,lines:p.lines,level:p.level,alive:p.alive}))
        });
        socket.emit('qp_state',{ roomId: room._rid, host: room.host, started: true, players: qpGetRankList(room), roomSettings: room.roomSettings });
        return;
      }
    }
    if (!room) {
      const rid = Math.random().toString(36).substr(2,6).toUpperCase();
      createRoom(rid);
      room = getRoom(rid);
      room.quickPlayMode = true;
      room.host = socket.id;
      room.roomSettings.quickPlayMode = true;
      room.roomSettings.soloMode = true;
      room.roomSettings.recordTraining = false;
    }
    // 同名プレイヤー（リロード/別タブの残存ソケット）は重複させず、
    // 新しい接続でそのスロットを引き継ぐ。残存ソケットが host だった場合は host も移す。
    const existingQP = room.players.find(p=>p.name===name);
    if (existingQP) {
      if (existingQP.id === room.host) room.host = socket.id;
      room.players = room.players.filter(p=>p.name!==name);
    }
    room.players.push({id:socket.id,name,board:null,score:0,lines:0,level:1,alive:true,combo:0,b2b:false});
    room._lastHumanAt = Date.now();
    socket.join(room._rid); socket.roomId=room._rid; socket.playerName=name; lastRoom[name]=room._rid;
    if (!onlinePlayers[socket.id]) markOnline(socket, name); else refreshOnlineRoom(socket);
    qpEnsureState(room);
    if (!room.bots.length) qpInstantiateBots(room);
    room._qpStandby = true;
    room._qpClimbAccum = Date.now();
    qpStartTicker(room);
    room.bots.forEach(b => b.startAutonomous(200));
    socket.emit('room_created',{roomId:room._rid,quickPlayMode:true,players:allPlayers(room).map(p=>({id:p.id,name:p.name,isBot:!!p.isBot,botLevel:p.botLevel||null,botType:p.botType||null}))});
    socket.emit('qp_state',{roomId:room._rid,host:room.host,started:!!room.started,players:qpGetRankList(room),roomSettings:room.roomSettings});
    broadcastRoomUpdate(room,room._rid);
  });

  socket.on('get_rank_leaderboard', () => {
    socket.emit('rank_leaderboard', { entries: listRankData() });
  });

  socket.on('ranked_play', ({name}) => {
    if (!name) return;
    const rankData = loadRankData(name);
    const myRank = rankForTR(rankData.tr);
    const key = `rank:${name}`;
    let room = null;
    const lastRid = lastRoom[key];
    if (lastRid) {
      const r = getRoom(lastRid);
      if (r && qpIsRankedRoom(r)) room = r;
    }
    if (room && room.started) return;
    if (!room) {
      const rid = Math.random().toString(36).substr(2,6).toUpperCase();
      createRoom(rid);
      room = getRoom(rid);
      room.quickPlayMode = false;
      room.rankedMode = true;
      room.host = socket.id;
      room.roomSettings.soloMode = false;
      room.roomSettings.recordTraining = false;
      room.roomSettings.sevenPointMode = true;
      room.roomSettings.pointTarget = myRank.points;
      room.rankPointTarget = myRank.points;
      room.pointMatch = null;
      lastRoom[key] = rid;
      lastRoom[name] = rid;
    }
    const existingRanked = room.players.find(p=>p.name===name);
    if (existingRanked) {
      if (existingRanked.id === room.host) room.host = socket.id;
      room.players = room.players.filter(p=>p.name!==name);
    }
    // ホストの socket が切断済み（切断時に room.players が空になると
    // host が更新されない）だと start_game が受け付けられないので付け直す
    if (!room.players.some(p=>p.id===room.host)) room.host = socket.id;
    room.players.push({id:socket.id,name,board:null,score:0,lines:0,level:1,alive:true,combo:0,b2b:false});
    room._lastHumanAt = Date.now();
    socket.join(room._rid); socket.roomId=room._rid; socket.playerName=name;
    if (!onlinePlayers[socket.id]) markOnline(socket, name); else refreshOnlineRoom(socket);
    room.rankPointTarget = myRank.points;
    room.rankPlayerInternalRate = rankData.internalRate;
    room.roomSettings.sevenPointMode = true;
    room.roomSettings.pointTarget = myRank.points;
    room.pointMatch = null;
    room.bots.forEach(b => { if (b.stop) { try { b.stop(); } catch(e){} } });
    room.bots = [rankCreateOpponent(room, rankData.tr, rankData.internalRate)];
    const opponent = room.bots[0];
    const opponentInfo = rankForTR(opponent._rankTR);
    room.roomSettings.cc2Attack = 1;
    room.roomSettings.cc2B2b = 1;
    room.roomSettings.cc2Combo = 1;
    room.roomSettings.cc2Tspin = 1;
    room.rankOpponentTR = opponent._rankTR;
    socket.emit('room_created',{roomId:room._rid,quickPlayMode:false,rankedMode:true,players:allPlayers(room).map(p=>({id:p.id,name:p.name,isBot:!!p.isBot,botLevel:p.botLevel||null,botType:p.botType||null}))});
    socket.emit('ranked_state', {
      tr:rankData.tr, rank:myRank.rank, internalRate:rankData.internalRate,
      target:room.rankPointTarget, points:{[socket.id]:0},
      opponent:{id:opponent.id,name:opponent.name,rank:opponent._rankSpec.rank,tr:opponent._rankTR,vs:Math.round(opponent.targetVs),pps:Math.round((opponent._rankSpec.rankPps||opponent.botPps)*100)/100}
    });
    broadcastRoomUpdate(room,room._rid);
  });

  socket.on('qp_get_state', () => {
    const room = getRoom(socket.roomId);
    if (!room || !qpIsQuickRoom(room)) return;
    socket.emit('qp_state',{roomId:room._rid,host:room.host,started:!!room.started,players:qpGetRankList(room),roomSettings:room.roomSettings});
  });

  socket.on('qp_ranking_get', () => {
    socket.emit('qp_ranking',{ranking:qpRankTop(qpRankLoad())});
  });

  socket.on('qp_mission_done', ({slot, id}={}) => {
    const room = getRoom(socket.roomId);
    if (!room || !qpIsQuickRoom(room)) return;
    qpMissionComplete(room, socket.id, slot, id);
  });

  socket.on('qp_invite', ({toId}={}) => {
    const room = getRoom(socket.roomId);
    if (!room || !qpIsQuickRoom(room) || room.started || room.host !== socket.id) {
      socket.emit('qp_invite_result', { ok: false, msg: 'ホストのみ試合前に招待できます' });
      return;
    }
    const target = io.sockets.sockets.get(toId);
    if (!target || !target.playerName) {
      socket.emit('qp_invite_result', { ok: false, msg: 'そのプレイヤーはオンラインではありません' });
      return;
    }
    if (room.players.some(p => p.id === toId)) {
      socket.emit('qp_invite_result', { ok: false, msg: 'すでにこのルームにいます' });
      return;
    }
    room.roomSettings.duoOn = true;
    room.roomSettings.soloMode = false;
    target.emit('qp_invite_received', { roomId: room._rid, fromId: socket.id, fromName: socket.playerName });
    socket.emit('qp_invite_result', { ok: true, msg: `${target.playerName} を招待しました` });
  });

  socket.on('qp_invite_response', ({fromId, accept}={}) => {
    const inviter = io.sockets.sockets.get(fromId);
    if (!inviter) return;
    const room = getRoom(inviter.roomId);
    if (!room || !qpIsQuickRoom(room) || room.started || room.host !== fromId) return;
    if (!accept) {
      inviter.emit('qp_invite_result', { ok: false, msg: `${socket.playerName || 'プレイヤー'} が招待を断りました` });
      return;
    }
    const name = socket.playerName || (onlinePlayers[socket.id] && onlinePlayers[socket.id].name);
    if (!name || room.players.some(p => p.id === socket.id)) return;
    const oldRoom = getRoom(socket.roomId);
    if (oldRoom && oldRoom._rid !== room._rid) {
      oldRoom.players = oldRoom.players.filter(p => p.id !== socket.id);
      qpClearHumanPartner(oldRoom, socket.id);
      socket.leave(oldRoom._rid);
      if (oldRoom.players.length === 0 && qpIsQuickRoom(oldRoom)) {
        qpStopTicker(oldRoom);
        qpStopRecording(oldRoom._rid);
        oldRoom.bots.forEach(b => { if (b.stop) b.stop(); });
        delete rooms[oldRoom._rid];
      } else {
        broadcastRoomUpdate(oldRoom, oldRoom._rid);
      }
    }
    room.players.push({ id: socket.id, name, board: null, score: 0, lines: 0, level: 1, alive: true, combo: 0, b2b: false });
    room._lastHumanAt = Date.now();
    socket.join(room._rid);
    socket.roomId = room._rid;
    lastRoom[name] = room._rid;
    markOnline(socket, name);
    qpSetHumanPartner(room, fromId, socket.id);
    qpRemoveCompanion(room);
    qpEnsureState(room);
    room._qpStandby = true;
    io.to(room._rid).emit('qp_duo_partner', { ids: [fromId, socket.id], host: room.host });
    socket.emit('qp_state',{roomId:room._rid,host:room.host,started:!!room.started,players:qpGetRankList(room),roomSettings:room.roomSettings});
    broadcastRoomUpdate(room, room._rid);
    qpBroadcast(room);
  });

  
// ── QP進行中ルームへの途中参加: 観戦ではなく一緒に試合に加わる ──
function qpMidJoinRoom(room, socket, name) {
  const roomId = room._rid;
  // 同名の残存ソケット（リロード等）は新接続が引き継ぐ
  const existing = room.players.find(p=>p.name===name);
  if (existing) {
    if (existing.id === room.host) room.host = socket.id;
    room.players = room.players.filter(p=>p.name!==name);
  }
  room.players.push({id:socket.id,name,board:null,score:0,lines:0,level:1,alive:true,combo:0,b2b:false});
  room._lastHumanAt = Date.now();
  socket.join(roomId); socket.roomId=roomId; socket.playerName=name; lastRoom[name]=roomId;
  if (!onlinePlayers[socket.id]) markOnline(socket, name); else refreshOnlineRoom(socket);
  qpEnsureState(room);
  if (!room.bots.length) qpInstantiateBots(room);
  room._qpStandby = true;
  qpStartTicker(room);
  room.bots.forEach(b => b.startAutonomous(200));
  if (!room.playerModes) room.playerModes = {};
  room.playerModes[socket.id] = 'tetris';
  socket.emit('room_joined',{roomId,quickPlayMode:true,players:allPlayers(room).map(p=>({id:p.id,name:p.name,isBot:!!p.isBot,botLevel:p.botLevel||null,botType:p.botType||null}))});
  socket.emit('qp_state',{roomId,host:room.host,started:true,players:qpGetRankList(room),roomSettings:room.roomSettings});
  // 途中参加者に game_start を送って盤面を初期化（そのまま試合に合流）
  const rs = room.roomSettings || {};
  if (qpIsDuo(room)) qpSyncCompanionFromHost(room);
  socket.emit('game_start',{
    players:allPlayers(room).map(p=>({id:p.id,name:p.name,isBot:!!p.isBot,botLevel:p.botLevel||null,botType:p.botType||null,isCompanion:!!(p.isBot&&p._qpCompanion)})),
    bagSeed:room.bagSeed,mutationMode:room.mutationMode,mutationSeed:room.mutationSeed,
    roomSettings:rs,shogiMode:false,isSolo:false,
    allspinMode:!!rs.allspinMode,fortyLineMode:!!rs.fortyLineMode,cheeseMode:!!rs.cheeseMode,
    blitzMode:!!rs.blitzMode,fourWideMode:!!rs.fourWideMode,puyotetMode:!!rs.puyotetMode,
    bombMode:!!rs.bombMode,slowMode:!!rs.slowMode,season1Mode:!!rs.season1Mode,
    batchComboMode:!!rs.batchComboMode,sevenPointMode:!!rs.sevenPointMode,pointMatch:room.pointMatch||null,
    quickPlayMode:true,rankedMode:qpIsRankedRoom(room),
    rankPointMatch:qpIsRankedRoom(room)?(room.pointMatch||null):null,
    boardRows:(rs.slowMode&&rs.fourWideMode)?26:(rs.boardRows||20),
    playerModes:room.playerModes||{},playerMods:room.playerMods||{},
    midJoin:true
  });
  socket.to(roomId).emit('qp_player_joined_mid',{player:{id:socket.id,name,isBot:false}});
  addChatSys(roomId, `👋 ${name} が試合に参加しました`);
  broadcastRoomUpdate(room,roomId);
  return true;
}

  socket.on('join_room', ({roomId,name,mode}) => {
    const room=getRoom(roomId);
    if (!room) { socket.emit('error',{msg:'Room not found'}); return; }
    const spectatorMode = mode === 'spectator';
    // クイックプレイルームへの再入場/参加
    if (qpIsQuickRoom(room)) {
      if (room.started) {
        if (!spectatorMode) {
          if (room.players.find(p=>p.name===name)) { socket.emit('error',{msg:'Name already in room'}); return; }
          if (qpMidJoinRoom(room, socket, name)) return;
        }
        addSpectator(room, socket, name);
        socket.emit('spectate_joined',{
          roomId, quickPlayMode: true, host: room.host,
          players:allPlayers(room).map(p=>({id:p.id,name:p.name,isBot:!!p.isBot,botLevel:p.botLevel||null,botType:p.botType||null,board:p.board,score:p.score,lines:p.lines,level:p.level,alive:p.alive})),
        });
        socket.emit('qp_state',{roomId,host:room.host,started:true,players:qpGetRankList(room),roomSettings:room.roomSettings});
        return;
      }
      if (room.players.find(p=>p.name===name)) { socket.emit('error',{msg:'Name already in room'}); return; }
      room.players.push({id:socket.id,name,board:null,score:0,lines:0,level:1,alive:true,combo:0,b2b:false});
      room._lastHumanAt = Date.now();
      socket.join(roomId); socket.roomId=roomId; socket.playerName=name; lastRoom[name]=roomId;
      if (!onlinePlayers[socket.id]) markOnline(socket, name); else refreshOnlineRoom(socket);
      qpEnsureState(room);
      if (!room.bots.length) qpInstantiateBots(room);
      room._qpStandby = true;
      qpStartTicker(room);
      room.bots.forEach(b => b.startAutonomous(200));
      socket.emit('room_joined',{roomId,quickPlayMode:true,players:allPlayers(room).map(p=>({id:p.id,name:p.name,isBot:!!p.isBot,botLevel:p.botLevel||null,botType:p.botType||null}))});
      socket.emit('qp_state',{roomId,host:room.host,started:!!room.started,players:qpGetRankList(room),roomSettings:room.roomSettings});
      broadcastRoomUpdate(room,roomId);
      return;
    }
    if (room.started) {
      if (!spectatorMode) {
        socket.emit('error',{code:'in_progress',msg:'試合中です。観戦者として参加してください'});
        return;
      }
      addSpectator(room, socket, name);
      socket.emit('spectate_joined',{
        roomId,
        players:allPlayers(room).map(p=>({id:p.id,name:p.name,isBot:!!p.isBot,botLevel:p.botLevel||null,botType:p.botType||null,board:p.board,score:p.score,lines:p.lines,level:p.level,alive:p.alive})),
        host:room.host
      });
      return;
    }
    if (spectatorMode) {
      addSpectator(room, socket, name);
      socket.emit('room_joined',{roomId,players:allPlayers(room),spectator:true});
      broadcastRoomUpdate(room,roomId);
      return;
    }
    if (room.players.length >= 3) { socket.emit('error',{code:'room_full',msg:'ルームが満員です'}); return; }
    if (room.players.find(p=>p.name===name)) { socket.emit('error',{code:'duplicate_name',msg:'Name already in room'}); return; }
    room.players.push({id:socket.id,name,board:null,score:0,lines:0,level:1,alive:true,combo:0,b2b:false});
    socket.join(roomId); socket.roomId=roomId; socket.playerName=name; lastRoom[name]=roomId;
    socket.emit('room_joined',{roomId,players:allPlayers(room)});
    broadcastRoomUpdate(room,roomId);
  });

  socket.on('add_bot', ({botLevel,botFileName,botCode,botType,botPps,botMod,botMods}) => {
    const room=getRoom(socket.roomId); if (!room) return;
    if (socket.id!==room.host) return;
    // ── 盤面拡大時はBot不可 ──────────────────────────────────────
    if (room.roomSettings.boardRows && room.roomSettings.boardRows !== 20) {
      socket.emit('error',{msg:'盤面の高さを変更しているときはBotを追加できません。'});
      return;
    }
    // ── 上限（多数ボット許可） ───────────────────────────────────
    if (room.bots.length >= 10) {
      socket.emit('error',{msg:'ボットは最大10体までです。'});
      return;
    }
    // ファイルコードが一緒に送られた場合はここでアップロードも処理
    if (botCode && botFileName) {
      room.customBot = {code: botCode, filename: botFileName};
      customBotCode.set(socket.roomId, {code: botCode, filename: botFileName});
      io.to(socket.roomId).emit('bot_code_status',{active:true});
    }
    const botId=makeBotId();
    const usedNames=allPlayers(room).map(p=>p.name);


    const lvl=Math.max(1,Math.min(5,parseInt(botLevel)||room.roomSettings.botLevel||3));
    const type = botType === 'allspin' ? 'allspin' : (botType === 'coldclear' ? 'coldclear' : ((botType === 'puyo' || botType === 'puyo_old') ? botType : 'normal'));
    const pps = Math.max(0.5, Math.min(20, parseFloat(botPps) || (room.roomSettings.botPps) || 2.5));
    const cbc=room.customBot||customBotCode.get(socket.roomId);
    const baseName = botFileName || (cbc ? cbc.filename : null) || 'CUSTOM';
    let fullName;
    if(cbc||botFileName){
      let n=baseName;let i=2;
      while(usedNames.includes('🤖'+n)){n=baseName+'_'+i;i++;}
      fullName='🤖'+n;
    } else {
      const bname=BOT_NAMES.find(n=>!usedNames.includes('🤖'+n))||('BOT'+(room.bots.length+1));
      fullName='🤖'+bname;
    }
    room.bots.push({id:botId,name:fullName,isBot:true,botLevel:lvl,botType:type,botPps:pps,alive:true});
    // ボットMOD付与（複数選択可。botMods配列優先、無ければbotMod単体）
    if (!room.playerMods) room.playerMods = {};
    const botList = normalizeModList(botMods !== undefined ? botMods : botMod);
    room.bots[room.bots.length-1].mod = botList[0] || 'none';
    room.bots[room.bots.length-1].mods = botList;
    if (botList.length) setModList(room, botId, botList);
    broadcastRoomUpdate(room,socket.roomId);
    const lvlLabel = type === 'allspin' ? 'ALLSPIN' : (type === 'coldclear' ? 'COLD CLEAR' : (type === 'puyo' ? 'PUYO' : (type === 'puyo_old' ? 'PUYO (旧AI)' : `Lv.${lvl}`)));
    addChatSys(socket.roomId,`🤖 ${fullName} (${lvlLabel}) joined the room!`);
  });

  socket.on('upload_bot_code', ({code,filename}) => {
    const room=getRoom(socket.roomId); if (!room) return;
    if (socket.id!==room.host) return;
    const fname=filename||'CUSTOM';
    room.customBot = {code, filename:fname};
    customBotCode.set(socket.roomId, {code,filename:fname});
    io.to(socket.roomId).emit('bot_code_status',{active:true});
    addChatSys(socket.roomId, `📦 Custom bot code "${fname}" uploaded!`);
  });

  socket.on('clear_bot_code', () => {
    const room=getRoom(socket.roomId);
    if(room)delete room.customBot;
    customBotCode.delete(socket.roomId);
    io.to(socket.roomId).emit('bot_code_status',{active:false});
    addChatSys(socket.roomId, '🗑 Custom bot code cleared.');
  });

  socket.on('kick_bot', ({botId}) => {
    const room=getRoom(socket.roomId); if (!room) return;
    if (socket.id!==room.host) return;
    const bot=room.bots.find(b=>b.id===botId);
    if (bot) {
      if (bot.stop) bot.stop();
      if (room.playerMods) delete room.playerMods[botId];
      if (room.playerModLists) delete room.playerModLists[botId];
      if (room.playerModes) delete room.playerModes[botId];
      room.bots=room.bots.filter(b=>b.id!==botId);
    broadcastRoomUpdate(room,socket.roomId);
      addChatSys(socket.roomId,`🤖 ${bot.name} was kicked.`);
    }
  });

  socket.on('rejoin_last_room', ({name}) => {
    const roomId=lastRoom[name]; if (!roomId){socket.emit('rejoin_result',{success:false});return;}
    const room=getRoom(roomId);
    if (!room||room.started||room.players.find(p=>p.name===name)){socket.emit('rejoin_result',{success:false});return;}
    room.players.push({id:socket.id,name,board:null,score:0,lines:0,level:1,alive:true,combo:0,b2b:false});
    socket.join(roomId); socket.roomId=roomId; socket.playerName=name;
    socket.emit('rejoin_result',{success:true,roomId,players:allPlayers(room),host:room.host,mutationMode:room.mutationMode,mutationSeed:room.mutationSeed,roomSettings:room.roomSettings});
    broadcastRoomUpdate(room,roomId);
  });

  socket.on('set_mutation', ({enabled,seed}) => {
    const room=getRoom(socket.roomId); if (!room||socket.id!==room.host) return;
    room.mutationMode=!!enabled; room.mutationSeed=seed||0;
    io.to(socket.roomId).emit('mutation_update',{enabled:room.mutationMode,seed:room.mutationSeed});
    broadcastRoomUpdate(room,socket.roomId);
  });

  socket.on('set_room_settings', (ns) => {
    const room=getRoom(socket.roomId); if (!room||socket.id!==room.host) return;
    const rs=room.roomSettings;
    if (ns.mutationRate!==undefined) rs.mutationRate=Math.max(0,Math.min(100,parseInt(ns.mutationRate)||60));
    if (ns.gravityBase!==undefined) rs.gravityBase=Math.max(100,Math.min(3000,parseInt(ns.gravityBase)||1000));
    if (ns.gravityDec!==undefined) rs.gravityDec=Math.max(0,Math.min(200,parseInt(ns.gravityDec)||80));
    if (ns.gravityMin!==undefined) rs.gravityMin=Math.max(20,Math.min(500,parseInt(ns.gravityMin)||50));
    if (ns.lockDelay!==undefined) rs.lockDelay=Math.max(200,Math.min(3000,parseInt(ns.lockDelay)||500));
    if (ns.botLevel!==undefined) rs.botLevel=Math.max(1,Math.min(5,parseInt(ns.botLevel)||3));
    if (ns.botType!==undefined) rs.botType = (ns.botType === 'allspin' || ns.botType === 'coldclear' || ns.botType === 'puyo' || ns.botType === 'puyo_old') ? ns.botType : 'normal';
    if (ns.botPps!==undefined && !room.rankedMode){ rs.botPps=Math.max(0.5,Math.min(20,parseFloat(ns.botPps)||2.5)); if (room.bots) room.bots.forEach(b=>{ if (b&&b.isBot) b.botPps=rs.botPps; }); }
    if (ns.shogiMode!==undefined) rs.shogiMode=!!ns.shogiMode;
    if (ns.recordTraining!==undefined) rs.recordTraining=!!ns.recordTraining;
    if (ns.soloMode!==undefined) rs.soloMode=!!ns.soloMode;
    if (ns.allspinMode!==undefined) rs.allspinMode=!!ns.allspinMode;
    if (ns.fortyLineMode!==undefined) rs.fortyLineMode=!!ns.fortyLineMode;
    if (ns.cheeseMode!==undefined) rs.cheeseMode=!!ns.cheeseMode;
    if (ns.blitzMode!==undefined) rs.blitzMode=!!ns.blitzMode;
    if (ns.fourWideMode!==undefined) rs.fourWideMode=!!ns.fourWideMode;
    if (ns.puyotetMode!==undefined) rs.puyotetMode=!!ns.puyotetMode;
    if (ns.bombMode!==undefined) rs.bombMode=!!ns.bombMode;
    if (ns.slowMode!==undefined) rs.slowMode=!!ns.slowMode;
    if (ns.season1Mode!==undefined) rs.season1Mode=!!ns.season1Mode;
    if (ns.batchComboMode!==undefined) rs.batchComboMode=!!ns.batchComboMode;
    if (ns.sevenPointMode!==undefined) rs.sevenPointMode=!!ns.sevenPointMode;
    if (ns.pointTarget!==undefined) rs.pointTarget=Math.max(1,Math.min(99,parseInt(ns.pointTarget)||7));
    // 攻撃対象モード: 'random'（ランダムな1人へ全火力）/ 'spread'（生存者全員へ均等分散）
    if (ns.targetMode!==undefined) rs.targetMode = (ns.targetMode==='spread') ? 'spread' : 'random';
    // duo系キーはクイックプレイ専用: 通常ルームでは一切反映しない（無視）
    if (qpIsQuickRoom(room)) {
      if (ns.duoOn!==undefined) rs.duoOn=!!ns.duoOn;
      if (ns.duoHard!==undefined) rs.duoHard=!!ns.duoHard;
      if (ns.companionPps!==undefined) {
        rs.companionPps=Math.max(0.5,Math.min(20,parseFloat(ns.companionPps)||3.0));
        const comp=room.bots && room.bots.find(b=>b&&b._qpCompanion);
        if (comp) comp.botPps=rs.companionPps;
      }
      // クイックプレイのスタンバイ中に duo/companionPps が変わったらボット構成を作り直す
      if (!room.started) {
        const changedDuo = ns.duoOn !== undefined || ns.companionPps !== undefined;
        if (changedDuo && room.bots && room.bots.length) qpInstantiateBots(room);
      }
    }
    // 4WIDE版はクイックプレイロビーから選べるので、待機中でも盤幅を切り替える
    if (qpIsQuickRoom(room) && ns.fourWideMode !== undefined) {
      const wantCols = rs.fourWideMode ? COLS_4WIDE : COLS;
      if (room.bots && room.bots.length && room.bots.some(b => b && (b.cols||COLS) !== wantCols)) {
        qpInstantiateBots(room);
        if (room.bots.length) room.bots.forEach(b => b.startAutonomous(200));
      }
    }
    // drop mode はクイックプレイ専用の設定。人間にだけy加速度を持たせる
    if (qpIsQuickRoom(room) && ns.dropMode !== undefined) {
      rs.dropMode = !!ns.dropMode;
      // 降下速度は高度(m)から求める派生値なので、リセットする状態は無い。
      // 表示を即反映させるため一度だけ配信する。
      qpBroadcast(room);
    }
    // expert mode はクイックプレイ専用の設定
    // ゴミ準備0.5秒・相殺分はm/climbが上昇しない（非エキスパートは相殺分もXPに寄与）・穴ズレ+10%・ゴミは一段ずつでなく即時出現
    if (qpIsQuickRoom(room) && ns.expertMode !== undefined) {
      rs.expertMode = !!ns.expertMode;
      qpBroadcast(room);
    }
    if (ns.boardRows!==undefined) rs.boardRows=Math.max(20,Math.min(100,parseInt(ns.boardRows)||20));
    if (ns.garbageMultiplier!==undefined) rs.garbageMultiplier=Math.max(1,Math.min(10,parseInt(ns.garbageMultiplier)||2));
    if (ns.multiplierDelayMin!==undefined) rs.multiplierDelayMin=Math.max(0,Math.min(10,parseFloat(ns.multiplierDelayMin)||0));
    if (ns.multiplierIntervalSec!==undefined) rs.multiplierIntervalSec=Math.max(0.1,Math.min(10,parseFloat(ns.multiplierIntervalSec)||0.1));
    if (ns.multiplierRate!==undefined) rs.multiplierRate=Math.max(0,Math.min(0.5,parseFloat(ns.multiplierRate)||0));
    // Cold Clear 2 bot の評価 weights 倍率（通常・QP 両対応）
    for (const k of cc2Weights.ROOM_SETTING_KEYS) {
      if (ns[k]===undefined) continue;
      const v=parseFloat(ns[k]);
      rs[k]=Number.isFinite(v)?Math.max(0,Math.min(5,v)):1;
    }
    if (ns.puyoPowerMult!==undefined){ const v=parseFloat(ns.puyoPowerMult); rs.puyoPowerMult=Number.isFinite(v)?Math.max(0.25,Math.min(3.0,v)):1.0; }
    // ぷよボットの読みの深さ。既にいる puyo bot にも即時反映する。
    if (ns.puyoLookahead!==undefined){
      const v=parseInt(ns.puyoLookahead);
      rs.puyoLookahead=Number.isFinite(v)?Math.max(0,Math.min(5,v)):2;
      if (room.bots) room.bots.forEach(b=>{ if (b && b.isBot && (b.botType==='puyo' || b.botType==='puyo_old')) b.lookahead=rs.puyoLookahead; });
    }
    if (qpIsQuickRoom(room) && ns.qpPuyoBots!==undefined) rs.qpPuyoBots=!!ns.qpPuyoBots;
    broadcastRoomUpdate(room,socket.roomId);
  });

  socket.on('start_game', () => {
    startRoomMatch(socket);
  });

  // クイックプレイ: 死亡後は自動で再開しない。ホストが明示的にPLAYを押したときだけ開始する
  socket.on('qp_start_match', () => {
    const room = getRoom(socket.roomId);
    if (!room || !qpIsQuickRoom(room)) return;
    if (socket.id !== room.host) return;
    room._qpAwaitingStart = false;
    startRoomMatch(socket);
  });

  function startRoomMatch(socket) {
    const room=getRoom(socket.roomId);
    if (!room||socket.id!==room.host) return;
    const rs = room.roomSettings;
    const qpRoom = qpIsQuickRoom(room);
    // クイックプレイ: 死亡直後の自動開始はブロック（qp_start_match 経由のみ許可）
    if (qpRoom && room._qpAwaitingStart && !room._qpStartAllowed) return;
    room._qpStartAllowed = false;
    room._qpAwaitingStart = false;
    // ソロモード: 1人でも開始可能 (AllSpinモードも同様)
    const minPlayers = qpRoom ? 1 : (rs.slowMode || rs.soloMode || rs.allspinMode || rs.fortyLineMode || rs.cheeseMode || rs.blitzMode || rs.fourWideMode || rs.bombMode || rs.season1Mode) ? 1 : 2;
    if (allPlayers(room).length < minPlayers) {
      socket.emit('error',{msg: 'Need at least 1 player'}); return;
    }
    room.started=true;
  room._qpRankRecorded = new Set();
    room.startTime=Date.now();
    room._qpClimbAccum = Date.now();
    if (qpRoom) { room._qpStandby = false; }
    // duoはクイックプレイ専用: 通常ルームでは開始時に必ず無効化（duoオフ相当）
    if (!qpRoom) { rs.duoOn = false; rs.duoHard = false; rs.companionPps = 3.0; }
    room.bagSeed=Math.floor(Math.random()*1000000);
    if (room.mutationMode&&!room.mutationSeed) room.mutationSeed=Math.floor(Math.random()*1000000);
    room.players.forEach(p=>{p.board=null;p.score=0;p.lines=0;p.level=1;p.alive=true;p.combo=0;p.b2b=false;p.finalPps=undefined;p.finalApm=undefined;p.finalPieceCount=undefined;});
    if (!qpRoom && rs.sevenPointMode && !room.pointMatch) {
      room.pointMatch = {
        round: 1,
        target: rs.pointTarget || 7,
        points: {},
        totalPieces: {},
        totalAttackSent: {},
        totalGarbageCleared: {},
        totalElapsedMs: 0
      };
      allPlayers(room).forEach(p => {
        room.pointMatch.points[p.id] = 0;
        room.pointMatch.totalPieces[p.id] = 0;
        room.pointMatch.totalAttackSent[p.id] = 0;
        room.pointMatch.totalGarbageCleared[p.id] = 0;
      });
    }
    if (qpRoom) room.bots.forEach(b=>{b.alive=true;b._diedAt=null;if(b.stop)b.stop();qpResetBot(b,Math.floor(Math.random()*1000000));b.startAutonomous(200);});
    if (qpIsRankedRoom(room)) {
      room.rankResultApplied = false;
      if (!room.bots.length || !room.bots[0].spawnPiece) room.bots = [rankCreateOpponent(room, room.rankOpponentTR || 0, room.rankPlayerInternalRate || 100)];
      room.bots.forEach(b=>{b.alive=true;b._diedAt=null;if(b.stop)b.stop();qpResetBot(b,Math.floor(Math.random()*1000000));});
    }

    const humanCount=room.players.length;
    const isSolo = qpRoom || !!(rs.soloMode || rs.cheeseMode) || (humanCount === 1 && room.bots.length === 0 && !rs.season1Mode && !rs.allspinMode && !rs.fortyLineMode && !rs.blitzMode && !rs.fourWideMode);
    const doShogi=room.roomSettings.shogiMode&&humanCount===1&&room.bots.length>=1;
    room.shogiMode=doShogi;
    room.isSolo=isSolo;
    room.fortyLineMode=!!(rs.fortyLineMode);
    room.fortyLineStartTime = rs.fortyLineMode ? Date.now() : null;
    room.cheeseMode=!!(rs.cheeseMode);
    room.cheeseStartTime = rs.cheeseMode ? Date.now() : null;
    room.cheeseHandCount = 0;
    room.blitzMode=!!(rs.blitzMode);
    room.blitzStartTime = rs.blitzMode ? Date.now() : null;
    room.fourWideMode=!!(rs.fourWideMode);
    // Blitz: 120秒タイマー
    if (rs.blitzMode) {
      if (room._blitzTimer) clearTimeout(room._blitzTimer);
      room._blitzTimer = setTimeout(() => {
        if (!room.started || !room.blitzMode) return;
        const elapsed = room.blitzStartTime ? Date.now() - room.blitzStartTime : 120000;
        room.started = false;
        room.bots.forEach(b => b.stop && b.stop());
        // 最高スコアのプレイヤーを勝者に
        const alive = [...room.players, ...room.bots];
        const sorted = alive.sort((a,b) => (b.score||0)-(a.score||0));
        const winner = sorted[0] || null;
        const scores = alive.map(p => ({ id: p.id, name: p.name, score: p.score||0, lines: p.lines||0, attackSent: p.totalAttackSent||0, garbageReceived: p.totalGarbageReceived||0 }));
        io.to(room._roomId||socket.roomId).emit('blitz_end', {
          winner: winner ? winner.id : null,
          winnerName: winner ? winner.name : 'Draw',
          scores, elapsedMs: elapsed
        });
        io.to(room._roomId||socket.roomId).emit('game_end', {
          winner: winner ? winner.id : null,
          winnerName: winner ? winner.name : 'Draw',
          scores, isSolo: true, blitz: true
        });
        room.players.forEach(p => { p.alive=true; p.board=null; });
        if (qpIsQuickRoom(room)) room.bots = []; else botsToEntries(room);
        room.isSolo = false;
        room.blitzMode = false;
        room._blitzTimer = null;
      }, 120000);
      room._roomId = socket.roomId;
    }
    const cbcRoom = room.customBot || customBotCode.get(socket.roomId);
    const botCode = cbcRoom ? cbcRoom.code : null;
    let realBots;
    if (qpRoom) {
      // クイックプレイ: スタンバイ中に起動済みのボットインスタンスをそのまま再利用
      // ただし4WIDE版への切り替えはスタンバイ後にロビーで選ばれるため、
      // 盤幅が変わった時点でボットが古い列数の盤を持っているので作り直す。
      const wantCols = (room.roomSettings && room.roomSettings.fourWideMode) ? COLS_4WIDE : COLS;
      const widthMismatch = room.bots.some(b => b && (b.cols||COLS) !== wantCols);
      if (widthMismatch) {
        qpInstantiateBots(room);
        if (room.bots.length) room.bots.forEach(b => b.startAutonomous(200));
      }
      realBots = room.bots;
      realBots.forEach(b => { b.cols = wantCols; qpResetBot(b); });
    } else {
      realBots = room.bots.map(entry=>{
        // 既にインスタンス化済みのボット（rankedモード等）は再利用して再生成しない
        if (entry && typeof entry.spawnPiece === 'function') {
          if (entry && typeof entry.stopStatsTimer === 'function') entry.stopStatsTimer();
          const bag = new Bag(room.bagSeed);
          entry.bag = bag;
          entry.nextQueue = [];
          for (let i = 0; i < 6; i++) entry.nextQueue.push(bag.next());
          entry.board = Array.from({length:ROWS+HIDDEN},()=>Array(entry.cols||COLS).fill(0));
          entry.score = 0; entry.lines = 0; entry.lvl = 1;
          entry.combo = -1; entry.b2b = false; entry.alive = true; entry.ren = 0; entry.locking = false;
          entry.holdPiece = null; entry.holdUsed = false; entry.garbageQueue = []; entry._lastGarbageHoleCol = -1;
          entry.pieceCount = 0; entry.lockCount = 0; entry.totalAttackSent = 0; entry.totalGarbageSent = 0;
          entry.totalGarbageCleared = 0; entry.totalGarbageReceived = 0;
          entry.startTime = Date.now();
          entry._lastPlacementAt = Date.now();
          entry._animSeq = (entry._animSeq || 0) + 1;
          entry._cc2Gen = (entry._cc2Gen || 0) + 1;
          if (entry._animTimer) { clearTimeout(entry._animTimer); entry._animTimer = null; }
          if (typeof entry.resetReplay === 'function') entry.resetReplay();
          entry.spawnPiece();
          if (entry.targetVs > 0 && typeof entry.startStatsTimer === 'function') entry.startStatsTimer();
          return entry;
        }
        if (entry && typeof entry.stopStatsTimer === 'function') entry.stopStatsTimer();
        const bag=new Bag(room.bagSeed); // 人間と同じシードで同じミノ順を共有
        let bot;
        if (entry.botType === 'puyo' || entry.botType === 'puyo_old') {
          bot = new PuyoBot(entry.id, entry.name, entry.botLevel, socket.roomId, bag, botCode, entry.botType, entry.botPps || room.roomSettings.botPps || 2.5);
        } else {
          bot = new BotPlayer(entry.id,entry.name,entry.botLevel,socket.roomId,bag,botCode,entry.botType||'normal',entry.botPps||room.roomSettings.botPps||1.5);
        }
        if (entry.targetVs) {
          bot.targetVs = entry.targetVs;
          bot.targetApm = entry.targetApm;
          bot._rankSpec = entry._rankSpec;
          bot._rankTR = entry._rankTR;
          bot.startStatsTimer();
        }
        return bot;
      });
      room.bots = realBots;
    }

    // Puyo bot を playerModes に登録する。
    // これを怠るとクライアントは `p.isBot ? 'tetris' : 'puyo'` で当人 tetris と誤判定し、
    // 相手盤面を 20x10 で構築したうえで最初の opponent_puyo_update で全破棄・再構築してしまう。
    if (!room.playerModes) room.playerModes = {};
    {
      // playerModes は増加のみで掃除されておらず、過去ゲームの bot ID が残り続けていた。
      // 現存するプレイヤー（人間＋今回のボット）以外のキーを落とす。
      const live = new Set();
      for (const pl of room.players) if (pl && pl.id) live.add(pl.id);
      for (const b of realBots) if (b && b.id) live.add(b.id);
      for (const k of Object.keys(room.playerModes)) if (!live.has(k)) delete room.playerModes[k];
    }
    for (const b of realBots) {
      if (b && b.id) room.playerModes[b.id] = (b.botType === 'puyo' || b.botType === 'puyo_old') ? 'puyo' : 'tetris';
    }
    // 人間でモード未設定のプレイヤーは tetris とみなす。
    // 未設定のままだとクライアント側で `p.isBot ? 'tetris' : 'puyo'` に当たり、
    // ぷよ側の相手のテトリス盤面が最初の opponent_update まで puyo 盤として構築されてしまう。
    for (const pl of room.players) {
      if (pl && pl.id && !room.playerModes[pl.id]) room.playerModes[pl.id] = 'tetris';
    }

    // duo: 試合開始時にもホストのMOD/モードを相方へ再同期
    if (qpRoom) qpSyncCompanionFromHost(room);

    io.to(socket.roomId).emit('game_start',{
      players:allPlayers(room).map(p=>({id:p.id,name:p.name,isBot:!!p.isBot,botLevel:p.botLevel||null,botType:p.botType||null,isCompanion:!!(p.isBot&&p._qpCompanion)})),
      bagSeed:room.bagSeed,mutationMode:room.mutationMode,mutationSeed:room.mutationSeed,
      roomSettings:room.roomSettings,shogiMode:doShogi,isSolo,
      allspinMode:!!(room.roomSettings&&room.roomSettings.allspinMode),
      fortyLineMode:!!(room.roomSettings&&room.roomSettings.fortyLineMode),
      cheeseMode:!!(room.roomSettings&&room.roomSettings.cheeseMode),
      blitzMode:!!(room.roomSettings&&room.roomSettings.blitzMode),
      fourWideMode:!!(room.roomSettings&&room.roomSettings.fourWideMode),
      puyotetMode:!!(room.roomSettings&&room.roomSettings.puyotetMode),
      bombMode:!!(room.roomSettings&&room.roomSettings.bombMode),
      slowMode:!!(room.roomSettings&&room.roomSettings.slowMode),
      season1Mode:!!(room.roomSettings&&room.roomSettings.season1Mode),
      batchComboMode:!!(room.roomSettings&&room.roomSettings.batchComboMode),
      sevenPointMode:!!(room.roomSettings&&room.roomSettings.sevenPointMode),
      pointMatch:(!qpRoom&&room.pointMatch)?room.pointMatch:null,
      quickPlayMode:qpRoom,
      rankedMode:qpIsRankedRoom(room),
      rankPointMatch:qpIsRankedRoom(room) ? room.pointMatch : null,
      boardRows:(rs.slowMode&&rs.fourWideMode)?26:(room.roomSettings?room.roomSettings.boardRows:20),
      playerModes:room.playerModes||{},
      playerMods:room.playerMods||{}
    });

    if (qpRoom) {
      qpStartRecording(socket.roomId);
      qpResetClimb(room);
      // 既に100m以上の状態（スタンバイで登ったプールbot等）はLEADERボーナスの対象外
      qpBroadcast(room);
    }

    // 学習データ記録: AIモードが有効 かつ ホストがrecordTrainingをオンにしている場合
    // ソロ・1v1・対ボット問わず人間プレイヤーの手を記録する
    if (rs.recordTraining && room.players.length >= 1 && !qpRoom) {
      startRecording(socket.roomId, room.players);
    }

    if (rs.slowMode) {
      addChatSys(socket.roomId,'🐢 Slow mode — 1 garbage line per non-combo lock');
    }
    if (isSolo) {
      // ソロモード: ゲーム終了条件はそのプレイヤーが死んだとき
      addChatSys(socket.roomId, qpRoom ? '🎮 QUICK PLAY — climb start!' : '🎮 Solo mode — good luck!');
    } else if (!doShogi) {
      const rankedStart = qpIsRankedRoom(room);
      realBots.forEach(b => b.startAutonomous(GAME_COUNTDOWN_MS, rankedStart));
    } else {
      addChatSys(socket.roomId,'♟ SHOGI MODE: BOT waits for your move!');
    }
  }

  socket.on('shogi_human_placed', () => {
    const room=getRoom(socket.roomId); if (!room||!room.started||!room.shogiMode) return;
    room.bots.forEach(bot=>{
      if (!bot.alive) return;
      setTimeout(()=>bot.think(()=>{}), 150);
    });
  });

  socket.on('set_player_mode', ({mode}) => {
    const room = getRoom(socket.roomId); if (!room) return;
    if (!room.playerModes) room.playerModes = {};
    room.playerModes[socket.id] = (mode === 'puyo') ? 'puyo' : 'tetris';
    // duo: ホストのモード変更を相方companionにも自動適用（MOD含む・必要なら作り直し）
    if (qpIsDuo(room) && socket.id === room.host) {
      qpSyncCompanionFromHost(room);
    }
    // Broadcast updated modes to all in room
    io.to(socket.roomId).emit('player_modes_update', {playerModes: room.playerModes});
  });

  socket.on('set_player_mod', ({mod, mods}) => {
    const room = getRoom(socket.roomId); if (!room) return;
    const list = setModList(room, socket.id, (mods !== undefined) ? mods : mod);
    // duo: ホストのMOD/モード選択を相方（companion bot）にも統一して適用する
    if (qpIsDuo(room) && socket.id === room.host) {
      qpSyncCompanionFromHost(room);
    }
    io.to(socket.roomId).emit('player_mods_update', {playerMods: room.playerMods, playerModLists: room.playerModLists});
  });

  // ボットにMODを付与（ホストのみ）
  socket.on('set_bot_mod', ({botId, mod, mods}) => {
    const room = getRoom(socket.roomId); if (!room) return;
    if (socket.id!==room.host) return;
    const bot = room.bots.find(b=>b.id===botId);
    if (!bot) return;
    const list = setModList(room, botId, (mods !== undefined) ? mods : mod);
    bot.mod = list[0] || 'none';
    bot.mods = list;
    io.to(socket.roomId).emit('player_mods_update', {playerMods: room.playerMods, playerModLists: room.playerModLists});
    broadcastRoomUpdate(room, socket.roomId);
  });

  socket.on('piece_update', ({currentPiece}) => {
    const room=getRoom(socket.roomId); if (!room) return;
    socket.to(socket.roomId).emit('opponent_piece_update',{id:socket.id,currentPiece});
  });

  socket.on('stats_update', ({pps,apm,vs}) => {
    const room=getRoom(socket.roomId); if(!room)return;
    socket.to(socket.roomId).emit('opponent_stats_update',{id:socket.id,pps:pps||0,apm:apm||0,vs:vs||0});
  });

  socket.on('board_update', ({board,score,lines,level,currentPiece,nextPieces,holdPiece,pps,apm,vs,garbageQueue,b2bCount}) => {
    const room=getRoom(socket.roomId); if (!room) return;
    const player=room.players.find(p=>p.id===socket.id); if (!player) return;
    player.board=board; player.score=score; player.lines=lines; player.level=level;
    player.currentPiece=currentPiece; player.nextPieces=nextPieces; player.holdPiece=holdPiece;
    player.pps=pps; player.apm=apm; player.vs=vs; player.garbageQueue=garbageQueue; player.b2bCount=b2bCount||0;
    const garbageLines=garbageQueue?garbageQueue.reduce((s,g)=>s+g.lines,0):0;
    socket.to(socket.roomId).emit('opponent_update',{id:socket.id,board,score,lines,level,currentPiece,nextPieces,holdPiece,garbageLines,pps,apm,vs,garbageQueue,b2bCount:player.b2bCount,qpPermanentRows:qpPermanentRowCount(board)});
  });

  // ── Training data: piece placement event ──────────────────────
  // Fired by client when a piece locks down (1v1 player-only match only)
  socket.on('piece_placed', ({boardBefore, placedPiece, nextPieces, holdPiece, linesCleared, boardAfter}) => {
    const room = getRoom(socket.roomId);
    if (!room || !room.started) return;
    // クイックプレイ: リプレイ用に配置フレームを記録
    if (qpIsQuickRoom(room)) {
      qpRecordPlacement(socket.roomId, socket.id, { placedPiece, holdPiece, linesCleared: linesCleared || 0 });
      return;
    }
    const session = recordingSessions[socket.roomId];
    if (!session) {
      // セッションがない場合はここで開始（遅延参加対策）
      return;
    }
    const frame = {
      timestamp: Date.now(),
      boardBefore,
      placedPiece,
      nextPieces: Array.isArray(nextPieces) ? nextPieces : [],
      holdPiece: holdPiece || null,
      linesCleared: linesCleared || 0,
      boardAfter
    };
    recordPlacement(socket.roomId, socket.id, frame);
  });

  socket.on('lines_cleared', ({attack,allClear,spinType,clearRows,totalLines,holes3,handCount,ren,lockX,lockY,cancelledByGarbage}) => {
    const room=getRoom(socket.roomId); if (!room) return;

    // チーズモード: ハンド数を記録
    if (room.cheeseMode && handCount !== undefined) {
      room.cheeseHandCount = handCount;
    }

    // バッチコンボ: プレイヤーのrenを追跡
    if (!room.playerRens) room.playerRens = {};
    const prevRen = room.playerRens[socket.id] || 0;
    const curRen = ren || 0;
    room.playerRens[socket.id] = curRen;

    // バッチコンボ: コンボ中に攻撃を蓄積
    if (room.roomSettings && room.roomSettings.batchComboMode) {
      if (!room.batchComboBuffers) room.batchComboBuffers = {};
      if (curRen >= 1 && attack > 0) {
        // コンボ中 → バッファに蓄積
        room.batchComboBuffers[socket.id] = (room.batchComboBuffers[socket.id] || 0) + attack;
        // Blazing MOD: 相殺された分も送信されるため、フラッシュ時に加算できるよう蓄積（このMOD限定）
        if (hasMod(room, socket.id, 'blazing')) {
          if (!room.batchComboCancelExtras) room.batchComboCancelExtras = {};
          const _bcm = hasMod(room, socket.id, 'doubleGarbage') ? 2 : 1;
          room.batchComboCancelExtras[socket.id] = (room.batchComboCancelExtras[socket.id] || 0)
            + Math.ceil(Math.max(0, cancelledByGarbage || 0) / _bcm);
        }
        // 相手にバッファ更新を通知
        const others = allPlayers(room).filter(p => p.id !== socket.id && p.alive);
        others.forEach(p => {
          if (!p.isBot) {
            io.to(p.id).emit('batch_combo_update', { fromId: socket.id, buffered: room.batchComboBuffers[socket.id] });
          }
        });
        return; // 攻撃を送らずに終了
      } else if (curRen < 1 && prevRen >= 1 && (room.batchComboBuffers[socket.id] || 0) > 0) {
        // コンボ終了 → 蓄積分 + 今回の攻撃を一括送信
        // Blazing MOD: 蓄積した相殺分＋今回の相殺分も火力に含める（このMOD限定）
        const _blazeFlush = hasMod(room, socket.id, 'blazing');
        const _fcm = hasMod(room, socket.id, 'doubleGarbage') ? 2 : 1;
        const _bufCancel = _blazeFlush ? ((room.batchComboCancelExtras && room.batchComboCancelExtras[socket.id]) || 0) : 0;
        if (room.batchComboCancelExtras) room.batchComboCancelExtras[socket.id] = 0;
        attack = (attack || 0) + room.batchComboBuffers[socket.id]
          + (_blazeFlush ? _bufCancel + Math.ceil(Math.max(0, cancelledByGarbage || 0) / _fcm) : 0);
        const flushTotal = attack;
        room.batchComboBuffers[socket.id] = 0;
        // 相手にフラッシュ通知
        const others = allPlayers(room).filter(p => p.id !== socket.id && p.alive);
        others.forEach(p => {
          if (!p.isBot) {
            io.to(p.id).emit('batch_combo_flush', { fromId: socket.id, total: flushTotal });
          }
        });
      }
      // curRen >= 1 で attack === 0 の場合はバッファを維持（コンボ継続中）
    }

    // ── 40ラインモード: 達成チェック ────────────────────────────
    if (room.fortyLineMode && totalLines >= 40) {
      const elapsed = room.fortyLineStartTime ? Date.now() - room.fortyLineStartTime : 0;
      room.started = false;
      room.bots.forEach(b => b.stop && b.stop());
      const scores = allPlayers(room).map(p => ({ id: p.id, name: p.name, score: p.score||0, lines: p.lines||0, attackSent: p.totalAttackSent||0, garbageReceived: p.totalGarbageReceived||0 }));
      io.to(socket.roomId).emit('forty_line_clear', {
        playerId: socket.id,
        playerName: socket.playerName,
        elapsedMs: elapsed,
        scores
      });
      io.to(socket.roomId).emit('game_end', {
        winner: socket.id,
        winnerName: socket.playerName,
        scores,
        isSolo: true,
        fortyLine: true,
        elapsedMs: elapsed
      });
      room.players.forEach(p => { p.alive=true; p.board=null; });
      room.bots = [];
      room.isSolo = false;
      room.fortyLineMode = false;
      return;
    }

    // ── チーズモード: 達成チェック ────────────────────────────
    if (room.cheeseMode && totalLines >= 40) {
      const elapsed = room.cheeseStartTime ? Date.now() - room.cheeseStartTime : 0;
      room.started = false;
      room.bots.forEach(b => b.stop && b.stop());
      const scores = allPlayers(room).map(p => ({ id: p.id, name: p.name, score: p.score||0, lines: p.lines||0, attackSent: p.totalAttackSent||0, garbageReceived: p.totalGarbageReceived||0 }));
      io.to(socket.roomId).emit('cheese_clear', {
        playerId: socket.id,
        playerName: socket.playerName,
        elapsedMs: elapsed,
        handCount: room.cheeseHandCount || 0,
        scores
      });
      io.to(socket.roomId).emit('game_end', {
        winner: socket.id,
        winnerName: socket.playerName,
        scores,
        isSolo: true,
        cheeseClear: true,
        elapsedMs: elapsed,
        handCount: room.cheeseHandCount || 0
      });
      room.players.forEach(p => { p.alive=true; p.board=null; });
      room.bots = [];
      room.isSolo = false;
      room.cheeseMode = false;
      return;
    }

    // ── クイックプレイ: 攻撃は1人のターゲットへ / 自分のmとXPも上昇 ──
    if (qpIsQuickRoom(room)) {
      const total = attack||0;
      const expert = !!(room.roomSettings && room.roomSettings.expertMode);
      const self = room.players.find(p => p.id === socket.id) || socket;
      const drop = qpDropActive(room, self);
      const cancelled = Math.max(0, cancelledByGarbage||0);
      // 相殺前の元攻撃ライン（doubleGarbageの相殺倍率を考慮）
      const cancelMult = hasMod(room, socket.id, 'doubleGarbage') ? 2 : 1;
      const originalLines = total + Math.ceil(cancelled / cancelMult);
      // Blazing MOD（このMOD限定）: 火力2倍でキューへ。相殺されても相殺分はそのまま送信され、mも上昇する。
      // 非blazingは従来どおり: 送信は相殺後のnet、m上昇もnetのみ（相殺分はXPにのみ寄与・非エキスパート時）。
      const blazing = hasMod(room, socket.id, 'blazing');
      const fireLines = blazing ? senderFireLines(room, socket.id, originalLines) : total;
      // XP: blazingは送信ラインに合わせる（相殺分も送信扱い）。非blazingは従来どおり。
      const xpLines = blazing ? fireLines : (total + ((expert || drop) ? 0 : cancelled));
      if (cancelled > 0 && !expert && !drop) console.log('[CANCEL XP]', socket.playerName, 'attack(net)=', total, 'cancelled=', cancelled, '-> xpLines=', xpLines);
      if (fireLines > 0 || xpLines > 0) {
        // B2B解除分（もし将来使われる場合）もmに加算
        qpGainLines(room, socket.id, fireLines, xpLines);
        // duo: 相方がダウン中なら、ライン消去1回につき復活カウントを1進める
        if (clearRows && clearRows.length > 0) qpAdvanceRevive(room, socket.id, 1);
        const target = qpTargetOf(room, socket.id);
        if (target && fireLines > 0) {
          if (fireLines >= 1 && fireLines <= 3) {
            // 1〜3ラインの小攻撃は2ターゲットに半分ずつ送る
            const t2 = qpTargetOf(room, socket.id, target.id);
            const half1 = Math.ceil(fireLines / 2), half2 = Math.floor(fireLines / 2);
            qpSendLines(room, socket.id, target, half1, clearRows, lockX, lockY, cancelled);
            if (t2 && t2.id !== target.id && half2 > 0) qpSendLines(room, socket.id, t2, half2, [], lockX, lockY);
            else if (half2 > 0) qpSendLines(room, socket.id, target, half2, [], lockX, lockY);
          } else {
            qpSendLines(room, socket.id, target, fireLines, clearRows, lockX, lockY, cancelled);
          }
      }
  }
    // 全攻撃が相殺で消費された場合も相殺数字を表示させる（expert/dropでxpLinesが0でも発火）
    if (total === 0 && cancelled > 0) {
      const _ct = qpTargetOf(room, socket.id);
      if (_ct) io.to(room._rid).emit('attack_sent',{fromId:socket.id,toId:_ct.id,attack:0,clearRows:[],lockX:lockX||0,lockY:lockY||0,cancelledByGarbage:cancelled});
    }
      // hard duo: 相殺に使われた分も半分（切り上げ）を相方へ送る
      if (cancelled > 0) qpSendDuoFriendlyFire(room, socket.id, cancelled, lockX, lockY);
      if (clearRows && clearRows.length > 0) {
      }
      qpBroadcast(room);
      return;
    }

    const total=attack||0;
    const cancelled = Math.max(0, cancelledByGarbage||0);
    const cancelMult = hasMod(room, socket.id, 'doubleGarbage') ? 2 : 1;
    const originalLines = total + Math.ceil(cancelled / cancelMult);
    // Blazing MOD: 火力2倍（相殺分も送信）。非blazingは相殺後のnetのみ送信（従来どおり）。
    const fireLines = hasMod(room, socket.id, 'blazing') ? senderFireLines(room, socket.id, originalLines) : total;
    if (fireLines>0) {
      // ダブルガベージは受信側MOD（deliverAttackTo 内で受信倍率を適用）
      const targets = resolveAttackTargets(room, socket.id, fireLines);
      targets.forEach(({target:p, lines:assigned})=>{
        let finalLines = assigned;
        let targetHoles3 = holes3||0;
        if (hasMod(room, p.id, 'laststand')) {
          finalLines = assigned * 3;
          targetHoles3 = 0;
        }
        if (p.isBot && p.queueGarbage) {
          const recv = Math.max(1, Math.round(adjustForTargetMod(room, p.id, finalLines) * receiveGarbageMultiplier(room, p.id)));
          if (hasMod(room, p.id, 'badhole') || hasMod(room, p.id, 'warlock')) targetHoles3 = 0;
          p.queueGarbage(recv, socket.id, targetHoles3);
        } else {
          deliverAttackTo(room, socket.id, p, finalLines, targetHoles3);
        }
        io.to(room._rid).emit('attack_sent',{fromId:socket.id,toId:p.id,attack:assigned,clearRows:clearRows||[],lockX,lockY,cancelledByGarbage:cancelledByGarbage||0});
      });
    }
      // 全攻撃が相殺で消費された場合も相殺数字を表示させる
      if (total === 0 && Math.max(0,cancelledByGarbage||0) > 0) {
        io.to(room._rid).emit('attack_sent',{fromId:socket.id,toId:socket.id,attack:0,clearRows:[],lockX:lockX||0,lockY:lockY||0,cancelledByGarbage:Math.max(0,cancelledByGarbage||0)});
      }
  });

  // バッチコンボ: コンボ終了時に蓄積攻撃を一括送信
  socket.on('batch_combo_end', () => {
    const room=getRoom(socket.roomId); if (!room) return;
    if (!room.roomSettings || !room.roomSettings.batchComboMode) return;
    if (!room.batchComboBuffers) return;
    const buf = room.batchComboBuffers[socket.id] || 0;
    if (buf <= 0) return;
    room.batchComboBuffers[socket.id] = 0;
    // Blazing MOD: 蓄積した相殺分も火力に含める（このMOD限定）
    const _endBlaze = hasMod(room, socket.id, 'blazing');
    const _endExtra = _endBlaze ? ((room.batchComboCancelExtras && room.batchComboCancelExtras[socket.id]) || 0) : 0;
    if (room.batchComboCancelExtras) room.batchComboCancelExtras[socket.id] = 0;
    const fireBuf = senderFireLines(room, socket.id, buf + _endExtra);
    const targets = resolveAttackTargets(room, socket.id, fireBuf);
    targets.forEach(({target:p, lines:assigned})=>{
      if (p.isBot && p.queueGarbage) {
        const recv = Math.max(1, Math.round(adjustForTargetMod(room, p.id, assigned) * receiveGarbageMultiplier(room, p.id)));
        p.queueGarbage(recv, socket.id, 0);
      } else {
        deliverAttackTo(room, socket.id, p, assigned, 0);
      }
      io.to(p.id).emit('batch_combo_flush', { fromId: socket.id, total: assigned });
      io.to(room._rid).emit('attack_sent',{fromId:socket.id,toId:p.id,attack:assigned,clearRows:[]});
    });
  });

  socket.on('spin_effect', ({spinType}) => { socket.to(socket.roomId).emit('opponent_spin',{id:socket.id,spinType}); });

  // Warlock MOD: spin without line clear → send 2 lines to opponents
  socket.on('warlock_spin', (data) => {
    const room=getRoom(socket.roomId); if (!room || !room.started) return;
    if (!hasMod(room, socket.id, 'warlock')) return;
    const sentAttack = senderFireLines(room, socket.id, 2);
    const lockX = (data && data.lockX) || 0;
    const lockY = (data && data.lockY) || 0;
    // クイックプレイ: 通常のライン消しと同じく m/XP を上げ、QPのターゲットへ送信する
    if (qpIsQuickRoom(room)) {
      qpGainLines(room, socket.id, sentAttack);
      const target = qpTargetOf(room, socket.id);
      if (target) qpSendLines(room, socket.id, target, sentAttack, [], lockX, lockY);
      qpBroadcast(room);
      return;
    }
    const targets = resolveAttackTargets(room, socket.id, sentAttack);
    targets.forEach(({target:p, lines:assigned}) => {
      if (p.isBot && p.queueGarbage) {
        p.queueGarbage(Math.max(1, Math.round(adjustForTargetMod(room, p.id, assigned) * receiveGarbageMultiplier(room, p.id))), socket.id, 0);
      } else {
        deliverAttackTo(room, socket.id, p, assigned, 0);
      }
      io.to(room._rid).emit('attack_sent', {fromId:socket.id, toId:p.id, attack:assigned, clearRows:[], lockX, lockY, cancelledByGarbage:0});
    });
  });

  // Puyo → others: ojama_count sent by puyo client after chain
  socket.on('puyo_attack', ({ojama}) => {
    const room=getRoom(socket.roomId); if (!room) { console.log('[PUYO ATK] no room'); return; }
    const total = Math.floor(ojama)||0;
    console.log(`[PUYO ATK] from=${socket.playerName||socket.id} total=${total} playerModes=${JSON.stringify(room.playerModes)}`);
    if (total <= 0) return;
    // クイックプレイ: ぷよの攻撃もクライムに反映し、QPのターゲット/保留ゴミ処理に乗せる。
    // qpSendLines 側でターゲットのモードに応じて ojama / ラインを振り分ける。
    if (qpIsQuickRoom(room)) {
      // 人間のぷよプレイヤーはクライアント側 garbageRate(=puyoPowerMult) 済みのため再乗算しない
      const atk = senderFireLines(room, socket.id, Math.max(1, Math.round(total)));
      qpGainLines(room, socket.id, atk);
      const target = qpTargetOf(room, socket.id);
      if (target && target.id !== socket.id) qpSendLines(room, socket.id, target, atk, [], 0, 0);
      qpBroadcast(room);
      return;
    }
    // 通常ルーム: 振り分けは共通処理 puyoSendAttack に委譲する。
    // 旧実装はここでルーティングを重複定義しており、queueOjama を持つぷよボットを
    // 落とす分岐が無く io.to(botId).emit(...) していた。ボットは socket を持たないため
    // この emit は必ず虚空に消え、人間→ぷよボット間の攻撃が一切届かなかった。
    puyoSendAttack(room, socket.id, total);
  });

  // Puyo board update (for opponents to see)
  socket.on('puyo_board_update', (data) => {
    const room=getRoom(socket.roomId); if (!room) return;
    socket.to(socket.roomId).emit('opponent_puyo_update', {id: socket.id, ...data});
  });

  socket.on('line_clear_effect', ({count,spinType,isB2B,ren,allClear,attack,lockX,lockY,b2bCount,clearRows}) => {
    socket.to(socket.roomId).emit('opponent_line_clear',{id:socket.id,count,spinType,isB2B,ren,allClear,attack,lockX,lockY,b2bCount,
      clearRows:Array.isArray(clearRows)?clearRows.slice(0,8):undefined});
  });

  socket.on('get_rooms', () => {
    // 試合中の部屋も含めて一覧に出す（削除ボタンで試合中でも消せるようにするため）。
    // クイックプレイルーム（マッチング部屋）は対象外。
    const list=Object.entries(rooms)
      .filter(([,r])=>!qpIsQuickRoom(r))
      .map(([id,r])=>({id,players:allPlayers(r).map(p=>p.name),count:allPlayers(r).length,spectators:(r.spectators||[]).length,started:!!r.started}));
    socket.emit('rooms_list',list);
  });

  // ルーム選択画面の「削除」ボタン: 問答無用で試合中でも全員kickしてルームを消す
  socket.on('delete_room', ({roomId:rid}={}) => {
    const id=(rid||'').toUpperCase();
    const room=getRoom(id);
    if (!room) { socket.emit('room_deleted',{roomId:id}); return; }
    // 進行中タイマー・録画・ボットを停止
    try { if (room._blitzTimer) { clearTimeout(room._blitzTimer); room._blitzTimer=null; } } catch(e){}
    try { if (qpIsQuickRoom(room)) { qpStopTicker(room); qpStopRecording(id); } } catch(e){}
    try { room.bots.forEach(b=>{ if (b && b.stop) b.stop(); }); } catch(e){}
    room.bots=[];
    // ルーム内の全員（プレイヤー・観戦者）に削除を通知
    io.to(id).emit('room_deleted',{roomId:id});
    // 各自の socket をルームから外す
    const members=[...room.players, ...(room.spectators||[])];
    for (const m of members) {
      try { const s=io.sockets.sockets.get(m.id); if (s) { s.roomId=null; s.leave(id); } } catch(e){}
    }
    try { io.socketsLeave(id); } catch(e){}
    delete rooms[id];
    customBotCode.delete(id);
  });

  socket.on('get_online_players', () => {
    socket.emit('online_players', Object.values(onlinePlayers));
  });

  // ホストがルームに戻った → 全員に通知
  socket.on('host_return_to_room', () => {
    const room = getRoom(socket.roomId); if (!room) return;
    if (socket.id !== room.host) return;
    // 全員（ホスト含む）にルームへ戻るよう指示
    io.to(socket.roomId).emit('host_returned_to_room', { roomId: socket.roomId });
  });

  socket.on('rejoin_room', ({roomId:rid,name}) => {
    const room=getRoom(rid);
    if (!room){socket.emit('rejoin_result',{success:false});socket.emit('error',{msg:'Room no longer exists'});return;}

    // クイックプレイルームへの再接続
    if (qpIsQuickRoom(room)) {
      if (room.started) {
        if (!room.spectators) room.spectators=[];
        room.spectators=room.spectators.filter(s=>s.name!==name);
        room.spectators.push({id:socket.id,name});
        socket.join(rid); socket.roomId=rid; socket.playerName=name; lastRoom[name]=rid;
        socket.emit('spectate_joined',{
          roomId:rid, quickPlayMode:true, host: room.host,
          players:allPlayers(room).map(p=>({id:p.id,name:p.name,isBot:!!p.isBot,botLevel:p.botLevel||null,botType:p.botType||null,board:p.board,score:p.score,lines:p.lines,level:p.level,alive:p.alive})),
        });
        socket.emit('qp_state',{roomId:rid,host:room.host,started:true,players:qpGetRankList(room),roomSettings:room.roomSettings});
        return;
      }
      const existing=room.players.find(p=>p.name===name);
      if(existing){
        const wasHost=existing.id===room.host;
        existing.id=socket.id;
        existing.board=null;existing.score=0;existing.lines=0;existing.level=1;existing.alive=true;existing.combo=0;existing.b2b=false;
        if(wasHost)room.host=socket.id;
      } else {
        room.players.push({id:socket.id,name,board:null,score:0,lines:0,level:1,alive:true,combo:0,b2b:false});
        const isNewHost=!room.host||!room.players.find(p=>p.id===room.host);
        if(isNewHost)room.host=socket.id;
      }
      socket.join(rid); socket.roomId=rid; socket.playerName=name; lastRoom[name]=rid;
      qpEnsureState(room);
      if (!room.bots.length) qpInstantiateBots(room);
      room._qpStandby = true;
      qpStartTicker(room);
      room.bots.forEach(b => b.startAutonomous(200));
      socket.emit('rejoin_result',{
        success:true,roomId:rid,quickPlayMode:true,
        players:allPlayers(room).map(p=>({id:p.id,name:p.name,isBot:!!p.isBot,botLevel:p.botLevel||null,botType:p.botType||null})),
        host:room.host,
        mutationMode:room.mutationMode,mutationSeed:room.mutationSeed,
        roomSettings:room.roomSettings
      });
      socket.emit('qp_state',{roomId:rid,host:room.host,started:false,players:qpGetRankList(room),roomSettings:room.roomSettings});
      broadcastRoomUpdate(room,rid);
      return;
    }

    if (room.started) {
      // 試合中は観戦者として入室
      if (!room.spectators) room.spectators=[];
      // 既に同名の観戦者がいれば置き換え
      room.spectators=room.spectators.filter(s=>s.name!==name);
      room.spectators.push({id:socket.id,name});
      socket.join(rid); socket.roomId=rid; socket.playerName=name; lastRoom[name]=rid;
      socket.emit('spectate_joined',{
        roomId:rid,
        players:allPlayers(room).map(p=>({id:p.id,name:p.name,isBot:!!p.isBot,botLevel:p.botLevel||null,botType:p.botType||null,board:p.board,score:p.score,lines:p.lines,level:p.level,alive:p.alive})),
        host:room.host
      });
      return;
    }
    
    // 既に同名がいる場合は既存エントリをそのまま更新（順序とホストを維持）
    const existing=room.players.find(p=>p.name===name);
    if(existing){
      const wasHost=existing.id===room.host;
      existing.id=socket.id;
      existing.board=null;
      existing.score=0;
      existing.lines=0;
      existing.level=1;
      existing.alive=true;
      existing.combo=0;
      existing.b2b=false;
      if(wasHost)room.host=socket.id;
    } else {
      room.players.push({id:socket.id,name,board:null,score:0,lines:0,level:1,alive:true,combo:0,b2b:false});
      const isNewHost=!room.host||!room.players.find(p=>p.id===room.host);
      if(isNewHost)room.host=socket.id;
    }
    socket.join(rid); socket.roomId=rid; socket.playerName=name; lastRoom[name]=rid;
    socket.emit('rejoin_result',{
      success:true,roomId:rid,rankedMode:qpIsRankedRoom(room),
      players:allPlayers(room).map(p=>({id:p.id,name:p.name,isBot:!!p.isBot,botLevel:p.botLevel||null,botType:p.botType||null})),
      host:room.host,
      mutationMode:room.mutationMode,mutationSeed:room.mutationSeed,
      roomSettings:room.roomSettings
    });
    broadcastRoomUpdate(room,rid);
  });

  socket.on('force_end_game', () => {
    const room=getRoom(socket.roomId);
    if (!room||socket.id!==room.host||!room.started) return;
    room.started=false;
    room.bots.forEach(b=>b.stop());
    const scores=allPlayers(room).map(p=>({id:p.id,name:p.name,score:p.score||0,lines:p.lines||0,attackSent:p.totalAttackSent||0,garbageReceived:p.totalGarbageReceived||0}));
    io.to(socket.roomId).emit('game_end',{winner:null,winnerName:'FORCE ENDED',scores,isSolo:!!room.isSolo,forceEnded:true});
    stopRecording(socket.roomId,{winner:null,scores,forceEnded:true});
    room.players.forEach(p=>{p.alive=true;p.board=null;});
    if(qpIsQuickRoom(room)) room.bots=[]; else botsToEntries(room);
    room.isSolo=false;
    room.batchComboBuffers={};room.playerRens={};
    if(room.spectators)room.spectators=[];
    addChatSys(socket.roomId,'⚠ Game force-ended by host.');
  });

  socket.on('send20lines', () => {
    const room=getRoom(socket.roomId);
    if (!room||socket.id!==room.host||!room.started) return;
    const sender=room.players.find(p=>p.id===socket.id)||room.bots.find(b=>b.id===socket.id);
    if(sender) sender.totalGarbageSent = (sender.totalGarbageSent||0) + 20;
    const others=allPlayers(room).filter(p=>p.id!==socket.id&&p.alive);
    const hc=Math.floor(Math.random()*10);
    others.forEach(p=>{
      const recv = Math.max(1, Math.round(adjustForTargetMod(room, p.id, 20) * receiveGarbageMultiplier(room, p.id)));
      if(p.isBot && p.queueGarbage){
        p.queueGarbage(recv, socket.id);
      } else {
        io.to(p.id).emit('receive_garbage',{lines:recv,fromId:socket.id,holeCol:hc,targetMods:getModList(room,p.id),targetMod:(getModList(room,p.id)[0]||'none')});
      }
    });
    addChatSys(socket.roomId,`💣 Admin sent 20 lines to everyone!`);
  });

  socket.on('COUNTDOWN_RESTART', ({seconds}) => {
    const room=getRoom(socket.roomId);
    if (!room||socket.id!==room.host||!room.started) return;
    io.to(socket.roomId).emit('COUNTDOWN_RESTART',{seconds:seconds||5});
  });

  socket.on('game_over', (stats) => {

    const room=getRoom(socket.roomId); if (!room) return;
    const player=room.players.find(p=>p.id===socket.id);
    if (player) {
      player.alive=false;
      if(stats){
        player.totalAttackSent=(player.totalAttackSent||0)+(stats.totalAttackSent||0);
        player.totalGarbageSent=(player.totalGarbageSent||0)+(stats.totalGarbageSent||0);
        player.totalGarbageReceived=(player.totalGarbageReceived||0)+(stats.totalGarbageReceived||0);
        const roundSec=Math.max(0.001,(stats.elapsedMs||0)/1000);
        player.finalPieceCount=stats.pieceCount||0;
        player.finalPps=player.finalPieceCount/roundSec;
        player.finalApm=(stats.totalAttackSent||0)/roundSec*60;
      }
    }
    io.to(socket.roomId).emit('player_dead',{id:socket.id,name:player?player.name:''});
    if (qpIsQuickRoom(room) && room.started && !(room._qpRankRecorded&&(room._qpRankRecorded.has(socket.id)))) { room._qpRankRecorded=room._qpRankRecorded||new Set(); room._qpRankRecorded.add(socket.id); qpRankRecord(room, socket.id); }
    if (qpIsQuickRoom(room)) { qpAssignTargets(room); qpBroadcast(room); }
    checkGameEnd(socket.roomId);
  });

  // クイックプレイでのボット死亡時: 5ライン送った判定で撃破扱い、 killer に climb +5
  socket.on('player_dead',({id,name})=>{
    const room=getRoom(socket.roomId); if(!room)return;
    // ボット死亡かチェック
    const bot=room.bots.find(b=>b.id===id);
    if(!bot)return;
    // ターゲット(攻撃者)がいたらクライム +5 およびメッセージ
    const targetId=bot.targetId;
    if(targetId){
      const killer=room.players.find(p=>p.id===targetId);
      if(killer){
        // クライム +5 (実際には送信しないが貢献扱い)
        if(qpIsQuickRoom(room)){
          qpAddXpAndLevel(room, killer.id, 5);
          const r=qpEnsureState(room);
          const kst = r.useGauge ? qpUseGauge(room, killer) : r.players[killer.id];
          if (kst && !qpHardDuoFrozenFor(room, killer)) kst.m += 5;
        }
        // メッセージ流す
        io.to(socket.roomId).emit('systemMessage',{msg:`${name}を倒した（5ライン送った判定）`,type:'kill'});
      }
    }
  });

  socket.on('chat_message', ({message,name:clientName}) => {
    const name=socket.playerName||clientName||'Anonymous';
    const msg={id:socket.id,name,message,time:Date.now()};
    if (socket.roomId&&getRoom(socket.roomId)){const room=getRoom(socket.roomId);room.chat.push(msg);if(room.chat.length>50)room.chat.shift();}
    io.emit('chat_message',msg);
  });

  socket.on('clear_last_room', () => { if (socket.playerName) delete lastRoom[socket.playerName]; socket.roomId=null; });

  socket.on('leave_room', () => {
    const room=getRoom(socket.roomId); if (!room) return;
    if (room.playerModes) delete room.playerModes[socket.id];
    penalizeRankedLeave(room, room.players.find(p=>p.id===socket.id));
    qpClearHumanPartner(room, socket.id);
    room.players=room.players.filter(p=>p.id!==socket.id);
    socket.leave(socket.roomId);
    if (room.players.length===0&&room.bots.length===0){delete rooms[socket.roomId];customBotCode.delete(socket.roomId);socket.roomId=null;return;}
    // クイックプレイ: 人がいなくなったらボット・ティッカーも止めて部屋を破棄
    if (room.players.length===0&&qpIsQuickRoom(room)){
      qpStopTicker(room);
      qpStopRecording(socket.roomId);
      room.bots.forEach(b=>{if(b.stop)b.stop();});
      delete rooms[socket.roomId];customBotCode.delete(socket.roomId);socket.roomId=null;return;
    }
    if (room.host===socket.id&&room.players.length>0) room.host=room.players[0].id;
    io.to(socket.roomId).emit('player_left',{id:socket.id});
    broadcastRoomUpdate(room,socket.roomId);
    socket.roomId=null;
  });

  socket.on('become_spectator', () => {
    const room=getRoom(socket.roomId); if (!room) return;
    const p=room.players.find(p=>p.id===socket.id); if (!p) return;
    const name=p.name||socket.playerName||'';
    penalizeRankedLeave(room,p);
    qpClearHumanPartner(room,socket.id);
    if(room.playerModes)delete room.playerModes[socket.id];
    room.players=room.players.filter(x=>x.id!==socket.id);
    if(room.host===socket.id&&room.players.length>0)room.host=room.players[0].id;
    addSpectator(room,socket,name);
    io.to(socket.roomId).emit('player_left',{id:socket.id});
    const specPlayers=allPlayers(room).map(p=>({id:p.id,name:p.name,isBot:!!p.isBot,botLevel:p.botLevel||null,botType:p.botType||null,board:p.board,score:p.score,lines:p.lines,level:p.level,alive:p.alive}));
    if(room.started){
      socket.emit('spectate_joined',{roomId:room._rid,players:specPlayers,host:room.host,quickPlayMode:qpIsQuickRoom(room)});
    }else{
      socket.emit('room_joined',{roomId:room._rid,players:specPlayers,quickPlayMode:qpIsQuickRoom(room),spectator:true});
    }
    broadcastRoomUpdate(room,room._rid);
  });

  socket.on('disconnect', () => {
    if (socket.playerName && onlinePlayers[socket.id]) {
      delete onlinePlayers[socket.id];
      broadcastOnlinePlayers();
    }
    const room=getRoom(socket.roomId); if (!room) return;
    penalizeRankedLeave(room, room.players.find(p=>p.id===socket.id));
    qpClearHumanPartner(room, socket.id);
    room.players=room.players.filter(p=>p.id!==socket.id);
    if (room.spectators) room.spectators=room.spectators.filter(s=>s.id!==socket.id);
    if (room.players.length===0&&room.bots.length===0){delete rooms[socket.roomId];customBotCode.delete(socket.roomId);return;}
    // クイックプレイ: 人がいなくなったらボット・ティッカーも止めて部屋を破棄
    if (room.players.length===0&&qpIsQuickRoom(room)){
      qpStopTicker(room);
      qpStopRecording(socket.roomId);
      room.bots.forEach(b=>{if(b.stop)b.stop();});
      delete rooms[socket.roomId];customBotCode.delete(socket.roomId);return;
    }
    if (room.host===socket.id&&room.players.length>0) room.host=room.players[0].id;
    io.to(socket.roomId).emit('player_left',{id:socket.id});
    broadcastRoomUpdate(room,socket.roomId);
    if (room.started){room.bots.forEach(b=>b.stop());checkGameEnd(socket.roomId);}
  });
});

function addChatSys(roomId, text) {
  io.to(roomId).emit('chat_message',{id:'system',name:'SYSTEM',message:text});
}

// ══════════════════════════════════════════════════════════════════
// External Bot REST API
// ══════════════════════════════════════════════════════════════════
// Parse JSON bodies for API routes

// Botやタイマーの例外でサーバ全体が落ちないよう安全ネット
process.on('uncaughtException', (err) => {
  console.error('[FATAL] uncaughtException:', (err && err.stack) || err);
});
process.on('unhandledRejection', (err) => {
  console.error('[FATAL] unhandledRejection:', (err && err.stack) || err);
});

const PORT=process.env.PORT||3000;

server.listen(PORT,()=>{
  console.log(`Tetrix server on http://localhost:${PORT}`);
  discordNotify.init();
  // Bind PuyoBot to server functions
  bindPuyoBot({ io, rooms, puyoSendAttack, checkGameEnd });
});

// 放置ルーム/bot の掃除
// - 人間がいなくなったルーム（bot だけ残った通常ルーム等）は bot を停止して削除する。
//   bot は居眠りでも探索（CC2 は WASM スレッド）を掴むため、放置は CPU を浪費する。
// - 人間が居るが matchmaking も開始もされないまま放置されたルームも一定時間で破棄する。
function killRoomBots(room) {
  if (!room) return 0;
  let n = 0;
  try { if (qpIsQuickRoom(room)) { qpStopTicker(room); qpStopRecording(room._rid); } } catch (e) {}
  for (const b of (room.bots || [])) {
    try { if (b.stop) b.stop(); } catch (e) {}
    n++;
  }
  try { room.bots = []; } catch (e) {}
  return n;
}

function destroyRoom(room, reason) {
  if (!room) return;
  const rid = room._rid || room.roomId;
  const killed = killRoomBots(room);
  try { delete rooms[rid]; } catch (e) {}
  try { customBotCode.delete(rid); } catch (e) {}
  try {
    for (const [k, v] of Object.entries(lastRoom || {})) if (v === rid) delete lastRoom[k];
  } catch (e) {}
  console.log(`[cleanup] room ${rid} deleted (${reason}, bots killed: ${killed})`);
}

const ROOM_IDLE_MS = 10 * 60 * 1000;   // 人間が居るが何も動かないルームの寿命
const CLEANUP_INTERVAL_MS = 30 * 1000;
setInterval(() => {
  const now = Date.now();
  for (const [rid, room] of Object.entries(rooms)) {
    // 切断検知漏れの掃除: ソケットが実在しない人間エントリは除去する。
    // これにより「プレイヤーがいないのにbotだけ残るQPルーム」を確実にゼロにする。
    let swept = false;
    try {
      const live = room.players || [];
      const filtered = live.filter(p => p && (p.isBot || io.of('/').sockets.has(p.id)));
      if (filtered.length !== live.length) {
        const gone = live.filter(p => p && !filtered.includes(p) && !p.isBot);
        room.players = filtered;
        swept = true;
        for (const g of gone) {
          try { io.to(rid).emit('player_left', { id: g.id }); } catch (e) {}
          try { qpClearHumanPartner(room, g.id); } catch (e) {}
        }
      }
    } catch (e) {}
    const humans = (room.players || []).filter(p => p && !p.isBot);
    if (humans.length === 0) {
      // 人間不在 = bot だけ残った放置ルーム（QP含む）。bot を kill してルームごと削除。
      destroyRoom(room, swept ? 'no human (stale sockets swept)' : 'no human');
      continue;
    }
    if (swept) { try { broadcastRoomUpdate(room, rid); } catch (e) {} }
    // 人間が居るが idle（開始もなく操作もない）なら bot を止めて破棄する
    // QP の待機室（人間が bots の登 Clim を見ている場所）は残す。
    const last = room._lastHumanAt || room.startTime || room.createdAt || 0;
    if (!room.started && !qpIsQuickRoom(room) && (room.bots || []).length && last && now - last > ROOM_IDLE_MS) {
      destroyRoom(room, 'idle');
      continue;
    }
  }
}, CLEANUP_INTERVAL_MS);
