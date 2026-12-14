// ===== TETRIX ONLINE =====

// ---- Settings ----
let _gameTickerFn = null; // stored game ticker callback for cleanup
// stats.js パネル（画面左下・目立たない位置）。tick単位でFPSを計測
function _statsPanelEnsure(){
  if(window._statsPanel||typeof Stats==='undefined')return;
  try{
    const st=new Stats();
    st.showPanel(0); // 0=FPS / 1=MS / 2=MB（クリックで切替可能）
    st.dom.style.cssText='position:fixed;left:4px;bottom:4px;top:auto;right:auto;opacity:0.55;z-index:60;transform:scale(0.75);transform-origin:left bottom;';
    document.body.appendChild(st.dom);
    window._statsPanel=st;
  }catch(e){}
}
function _addGameTicker(fn) {
  _statsPanelEnsure();
  if (_gameTickerFn) gameApp.ticker.remove(_gameTickerFn);
  _gameTickerFn = (t)=>{const sp=window._statsPanel;if(sp)sp.begin();fn(t);if(sp)sp.end();};
  gameApp.ticker.add(_gameTickerFn);
}
if(typeof document!=='undefined'&&document.body)_statsPanelEnsure();
else if(typeof document!=='undefined')document.addEventListener('DOMContentLoaded',_statsPanelEnsure);

let mobileControlsEnabled = false; // Mobile controls toggle
const DEFAULT_SETTINGS={ghostOpacity:40,quality:'ultra',particles:'high',particleAmount:100,shake:'on',shakeIntensity:100,sfxVolume:70,tilt:'on',softDropInterval:50,dasDelay:133,arrInterval:20,dcdDelay:0,dasDelayUnit:'ms',arrIntervalUnit:'ms',dcdDelayUnit:'ms',swipeThreshold:10,optBoardDraw:true,optNextHold:true,optOpponentHalf:true,optLiveHalf:true,optBloomHalf:true,optStarSprites:true,qpBgBots:true,maxFPS:144,arrowSpeed:100,arrowSize:100,shakeSpeed:100,rippleStrength:100,rippleSpeed:100,
  overlayOpacity:33,
  errorBanner:'on',
  qpDepthBg:false,bloom:'off',
  uiLayout:{boardOffsetY:0,boardScale:100,sideUiOffsetY:0,sideUiFontScale:100},
  dpad:{cross:{x:2,y:55,size:160,opacity:80},shift:{x:2,y:80,size:80,opacity:80},harddrop:{x:20,y:80,size:80,opacity:80},z:{x:38,y:80,size:80,opacity:80},swapCenterDown:false},
  keys:{left:'ArrowLeft',right:'ArrowRight',rotateCW:'ArrowUp',rotateCCW:'KeyZ',rotate180:'KeyA',softDrop:'ArrowDown',hardDrop:'Space',hold:'KeyC',undo:'KeyU',reset:'KeyR'},
  // 個別FX倍率（0=OFF / 0.5=半分 / 1=通常 / 2=2倍）。設定UIの「PARTICLES (個別FX)」で変更
  fx:{debris:1,triangles:1,hardDrop:1,glassGlint:1,sparkle:1,b2bBurst:1,b2bBadgeBars:1,badgeSteam:1,fisheye:1,arrows:1,duoBeam:1,smoke:1,opClear:1,opDebris:1,opTriangles:1,opB2b:1,opBomb:1,cotton:1,steam:1,stars:1,leaderFire:1}};
// 個別FX設定の取得（0=OFF / 0.5=半分 / 1=通常 / 2=2倍）
function fxVal(name){
  const fx=settings.fx;
  if(!fx)return 1;
  const v=fx[name];
  if(v==null)return 1;
  return Math.max(0,Math.min(2,+v||0));
}
const FX_DEFS=[
  ['debris','ライン消去デブリ（自盤面の白い四角）'],
  ['triangles','直角三角形（自盤面・ライン消去）'],
  ['hardDrop','ハードドロップ粒子（アステロイド+上昇）'],
  ['glassGlint','ガラスのキラっ光'],
  ['sparkle','スピンの四芒星キラキラ'],
  ['b2bBurst','B2B枠の棒+粒クラスタ'],
  ['b2bBadgeBars','B2Bバッジの棒（継続放出）'],
  ['badgeSteam','B2B解除ポップの白湯気'],
  ['fisheye','魚眼波紋の白リング'],
  ['arrows','攻撃矢印（送信/B2B解除）'],
  ['duoBeam','稲妻（duoビーム）'],
  ['smoke','危機の煙'],
  ['opClear','相手のライン消去ドット+リング'],
  ['opDebris','相手のデブリ（白い四角）'],
  ['opTriangles','相手の直角三角形'],
  ['opB2b','相手のB2B棒（枠+バッジ）'],
  ['opBomb','相手の爆弾爆発'],
  ['cotton','背景の白い綿'],
  ['steam','湯気'],
  ['stars','背景の星'],
  ['leaderFire','リーダー演出の炎'],
];
// 設定UIの「PARTICLES (個別FX)」セクションを行生成
function buildFxSettings(){
  const wrap=document.getElementById('sec-fx');
  if(!wrap||wrap.dataset.built)return;
  wrap.dataset.built='1';
  FX_DEFS.forEach(([k,label])=>{
    const row=document.createElement('div');
    row.className='settings-row';
    row.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:0.5rem;padding:0.15rem 0;';
    const lab=document.createElement('label');
    lab.textContent=label;
    lab.style.cssText='flex:1;font-size:0.68rem;color:rgba(255,255,255,0.75);text-align:left;';
    const sel=document.createElement('select');
    sel.id='fx-'+k;
    sel.onchange=()=>updateSetting('fx_'+k,sel.value);
    [['0','OFF'],['0.5','×0.5'],['0.75','×0.75'],['1','×1'],['1.5','×1.5'],['2','×2']].forEach(([v,t])=>{
      const o=document.createElement('option');o.value=v;o.textContent=t;sel.appendChild(o);
    });
    row.appendChild(lab);row.appendChild(sel);
    wrap.appendChild(row);
  });
}
function syncFxSettings(){
  buildFxSettings();
  FX_DEFS.forEach(([k])=>{
    const el=document.getElementById('fx-'+k);
    if(el)el.value=String(fxVal(k));
  });
}
const KEY_BINDING_ACTIONS=[
  {id:'left',label:'LEFT'},{id:'right',label:'RIGHT'},
  {id:'rotateCW',label:'ROTATE CW'},{id:'rotateCCW',label:'ROTATE CCW'},{id:'rotate180',label:'ROTATE 180'},
  {id:'softDrop',label:'SOFT DROP'},{id:'hardDrop',label:'HARD DROP'},
  {id:'hold',label:'HOLD'},{id:'undo',label:'UNDO (SOLO)'},{id:'reset',label:'RESET (SOLO)'}];
function _cloneDefaultSettings(){return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));}
let settings=_cloneDefaultSettings();
// 設定はユーザー名ごとにサーバーへ保存し、ローカルにもキャッシュする（クッキーには保存しない）
function _settingsStorageKey(name){return 'tetrix_settings_'+(name||'PLAYER');}
function _currentSettingsName(){
  let n='';try{n=myName||'';}catch(e){}
  return n||getSavedName()||'PLAYER';
}
function applySavedSettings(saved){
  const base=_cloneDefaultSettings();
  try{
    if(saved&&typeof saved==='object'){
      const sd=saved.dpad,su=saved.uiLayout,sk=saved.keys;
      const obj={...saved};delete obj.dpad;delete obj.uiLayout;delete obj.keys;
      Object.assign(base,obj);
      if(obj.qpDepthBg!==undefined)base.qpDepthBg=(obj.qpDepthBg===true||obj.qpDepthBg==='on');
      if(sk&&typeof sk==='object')base.keys={...base.keys,...sk};
      if(saved.fx&&typeof saved.fx==='object')base.fx={...base.fx,...saved.fx};
      if(sd&&sd.cross&&sd.shift&&sd.z){
        base.dpad={
          cross:{...base.dpad.cross,...sd.cross},
          shift:{...base.dpad.shift,...sd.shift},
          z:{...base.dpad.z,...sd.z},
          harddrop:sd.harddrop?{...base.dpad.harddrop,...sd.harddrop}:{x:20,y:80,size:80,opacity:80},
          swapCenterDown:sd.swapCenterDown??false
        };
      }
      if(su)base.uiLayout={...base.uiLayout,...su};
    }
  }catch(e){}
  settings=base;
}
function loadSettings(name){
  let saved=null;
  try{const raw=localStorage.getItem(_settingsStorageKey(name||_currentSettingsName()));if(raw)saved=JSON.parse(raw);}catch(e){}
  applySavedSettings(saved);
}
function fetchUserSettings(name, cb){
  try{
    if(typeof socket==='undefined'||!socket){cb(null);return;}
    socket.emit('get_user_settings',{name},saved=>cb(saved||null));
  }catch(e){cb(null);}
}
function fetchRankData(name, cb){
  try{
    if(typeof socket==='undefined'||!socket){cb(null);return;}
    socket.emit('get_rank_data',{name},data=>cb(data||null));
  }catch(e){cb(null);}
}
function applyRankState(data){
  if(!data)return;
  if(typeof data.tr==='number')myRankTR=data.tr;
  if(data.rank)myRankName=data.rank;
  if(typeof data.internalRate==='number')myRankInternalRate=data.internalRate;
  if(typeof data.target==='number')rankPointTarget=data.target;
  if(data.points&&typeof data.points==='object')rankPoints=data.points;
  if(data.opponent!==undefined)rankedOpponent=data.opponent;
  const lobby=document.getElementById('lobby-rank-chip');
  if(lobby)lobby.textContent=`RANK ${myRankName} · ${Math.round(myRankTR)} TR`;
  syncRankBadge();
}
function rankedOpponentVs(){
  const target=Math.round((rankedOpponent&&Number(rankedOpponent.vs))||0);
  const live=Math.round((rankedLiveStats.opponent&&Number(rankedLiveStats.opponent.vs))||0);
  return live||target;
}
function rankedOpponentPps(){
  const target=Number((rankedOpponent&&rankedOpponent.pps)||0);
  const live=Number((rankedLiveStats.opponent&&rankedLiveStats.opponent.pps)||0);
  return (live||target).toFixed(2);
}
function syncRankBadge(){
  const set=(id,text)=>{const el=document.getElementById(id);if(el)el.textContent=text;};
  const badge=document.getElementById('qp-rank-badge');
  if(badge)badge.style.display=rankedMode?'flex':'none';
  set('qp-rank-badge-rank',myRankName);
  set('qp-rank-badge-tr',`${Math.round(myRankTR)} TR`);
  set('qp-rank-badge-points',`${rankPoints[myId]||0} / ${rankPointTarget}`);
  set('ranked-self-rank',myRankName);
  set('ranked-self-tr',`${Math.round(myRankTR)} TR`);
  set('ranked-self-points',`${rankPoints[myId]||0} / ${rankPointTarget}`);
  set('ranked-self-vs',`PPS ${(rankedLiveStats.self.pps||0).toFixed(2)} · VS ${Math.round(rankedLiveStats.self.vs||0)}`);
  set('ranked-opponent-rank',rankedOpponent?(rankedOpponent.rank||'—'):'—');
  set('ranked-opponent-tr',rankedOpponent?`${Math.round(rankedOpponent.tr||0)} TR`:'WAITING...');
  const oppVs=rankedOpponentVs();
  const oppPps=rankedOpponentPps();
  set('ranked-opponent-vs',rankedOpponent?`VS ${oppVs} · PPS ${oppPps}`:'VS —');
  set('ranked-hud-rank',myRankName);
  set('ranked-hud-tr',`${Math.round(myRankTR)} TR`);
  set('ranked-hud-points',`${rankPoints[myId]||0} / ${rankPointTarget}`);
  set('ranked-hud-opponent',rankedOpponent?`vs ${rankedOpponent.name||rankedOpponent.rank}`:'vs —');
  set('ranked-hud-self-stats',`PPS ${(rankedLiveStats.self.pps||0).toFixed(2)} · VS ${Math.round(rankedLiveStats.self.vs||0)}`);
  set('ranked-hud-opponent-stats',`PPS ${rankedOpponentPps()} · VS ${rankedOpponentVs()}`);
}
function saveSettings(){
  const name=_currentSettingsName();
  try{localStorage.setItem(_settingsStorageKey(name),JSON.stringify(settings));}catch(e){}
  try{if(typeof socket!=='undefined'&&socket)socket.emit('save_user_settings',{name,settings});}catch(e){}
}
let _keyActionMap=null,_keyActionMapRef=null;
function _getKeyActionMap(){
  const cur=(settings&&settings.keys)||DEFAULT_SETTINGS.keys;
  if(_keyActionMapRef!==cur){
    _keyActionMap={};
    for(const a in cur){if(cur[a])_keyActionMap[cur[a]]=a;}
    _keyActionMapRef=cur;
  }
  return _keyActionMap;
}
function _keyCodes(){return Object.keys(_getKeyActionMap());}
function _kb(action){return (settings.keys&&settings.keys[action])||DEFAULT_SETTINGS.keys[action];}
function _isKey(e,action){return e.code===_kb(action);}
function keyCodeLabel(code){
  if(!code)return '—';
  const m={'ArrowLeft':'←','ArrowRight':'→','ArrowUp':'↑','ArrowDown':'↓','Space':'SPACE',
    'ShiftLeft':'L-SHIFT','ShiftRight':'R-SHIFT','ControlLeft':'L-CTRL','ControlRight':'R-CTRL',
    'AltLeft':'L-ALT','AltRight':'R-ALT','Enter':'ENTER','Escape':'ESC','Backspace':'BS','Tab':'TAB',
    'CapsLock':'CAPS','Delete':'DEL','Home':'HOME','End':'END','PageUp':'PGUP','PageDown':'PGDN'};
  if(m[code])return m[code];
  if(code.startsWith('Key'))return code.slice(3);
  if(code.startsWith('Digit'))return code.slice(5);
  if(code.startsWith('Numpad'))return 'NUM'+code.slice(6);
  return code.toUpperCase();
}
let _keyCaptureAction=null;
function startKeyCapture(action){
  stopKeyCapture();
  _keyCaptureAction=action;
  const b=document.getElementById('key-'+action+'-btn');
  if(b){b.textContent='PRESS KEY...';b.classList.add('capturing');}
}
function stopKeyCapture(){
  if(!_keyCaptureAction)return;
  const b=document.getElementById('key-'+_keyCaptureAction+'-btn');
  if(b){b.textContent='CHANGE';b.classList.remove('capturing');}
  _keyCaptureAction=null;
}
document.addEventListener('keydown',e=>{
  if(!_keyCaptureAction)return;
  e.preventDefault();e.stopImmediatePropagation();
  const action=_keyCaptureAction;
  stopKeyCapture();
  if(e.code==='Escape')return;
  const keys={...settings.keys};
  for(const a of Object.keys(keys)){if(a!==action&&keys[a]===e.code)keys[a]=keys[action];}
  keys[action]=e.code;
  updateSetting('keys',keys);
},true);
function updateSetting(key,val){
  if(key==='ghost'){settings.ghostOpacity=parseInt(val);document.getElementById('ghost-val').textContent=val+'%';}
  else if(key==='overlayOpacity'){settings.overlayOpacity=parseInt(val);document.getElementById('overlay-opacity-val').textContent=val+'%';}
  else if(key==='quality'){settings.quality=val;document.getElementById('quality-val').textContent=val==='minimum'?'MINIMUM':val==='ultra'?'ULTRA':val.toUpperCase();}
  else if(key==='particles')settings.particles=val;
  else if(key==='particleAmount'){settings.particleAmount=parseInt(val);document.getElementById('particle-amount-val').textContent=val+'%';}
  else if(key==='shake')settings.shake=val;
  else if(key==='shakeIntensity'){settings.shakeIntensity=parseInt(val);document.getElementById('shake-intensity-val').textContent=val+'%';}
  else if(key==='shakeSpeed'){settings.shakeSpeed=parseInt(val);document.getElementById('shake-speed-val').textContent=val+'%';}
  else if(key==='arrowSpeed'){settings.arrowSpeed=parseInt(val);document.getElementById('arrow-speed-val').textContent=val+'%';}
  else if(key==='arrowSize'){settings.arrowSize=parseInt(val);document.getElementById('arrow-size-val').textContent=val+'%';}
  else if(key==='rippleStrength'){settings.rippleStrength=parseInt(val);document.getElementById('ripple-strength-val').textContent=val+'%';}
  else if(key==='rippleSpeed'){settings.rippleSpeed=parseInt(val);document.getElementById('ripple-speed-val').textContent=val+'%';}
  else if(key==='sfx'){settings.sfxVolume=parseInt(val);document.getElementById('sfx-val').textContent=val+'%';sfxVol=parseInt(val)/100;}
  else if(key==='tilt')settings.tilt=val;
  else if(key==='softDropInterval'){settings.softDropInterval=parseInt(val);document.getElementById('soft-drop-val').textContent=val==='0'?'INSTANT':val+'ms';}
  else if(key==='dasDelay'){settings.dasDelay=parseInt(val);const u=settings.dasDelayUnit==='frames'?'f':'ms';document.getElementById('das-delay-val').textContent=val+u;const sl=document.getElementById('das-delay-input'),nm=document.getElementById('das-delay-num');if(sl&&sl.value!=val)sl.value=val;if(nm&&nm.value!=val)nm.value=val;}
  else if(key==='arrInterval'){settings.arrInterval=parseInt(val);const u=settings.arrIntervalUnit==='frames'?'f':'ms';document.getElementById('arr-interval-val').textContent=val+u;const sl=document.getElementById('arr-interval-input'),nm=document.getElementById('arr-interval-num');if(sl&&sl.value!=val)sl.value=val;if(nm&&nm.value!=val)nm.value=val;}
  else if(key==='dcdDelay'){settings.dcdDelay=parseInt(val);const u=settings.dcdDelayUnit==='frames'?'f':'ms';document.getElementById('dcd-delay-val').textContent=val+u;const sl=document.getElementById('dcd-delay-input'),nm=document.getElementById('dcd-delay-num');if(sl&&sl.value!=val)sl.value=val;if(nm&&nm.value!=val)nm.value=val;}
  else if(key==='dasDelayUnit'){settings.dasDelayUnit=val;const el=document.getElementById('das-delay-val');if(el)el.textContent=(settings.dasDelay??0)+(val==='frames'?'f':'ms');}
  else if(key==='arrIntervalUnit'){settings.arrIntervalUnit=val;const el=document.getElementById('arr-interval-val');if(el)el.textContent=(settings.arrInterval??0)+(val==='frames'?'f':'ms');}
  else if(key==='dcdDelayUnit'){settings.dcdDelayUnit=val;const el=document.getElementById('dcd-delay-val');if(el)el.textContent=(settings.dcdDelay??0)+(val==='frames'?'f':'ms');}
  else if(key==='swipeThreshold'){settings.swipeThreshold=parseInt(val);document.getElementById('swipe-threshold-val').textContent=val+'px';}
  else if(key==='maxFPS'){settings.maxFPS=parseInt(val);document.getElementById('maxfps-val').textContent=val+'fps';if(gameApp&&gameApp.ticker)gameApp.ticker.maxFPS=parseInt(val);PIXI.Ticker.shared.maxFPS=parseInt(val);}
  else if(key==='errorBanner')settings.errorBanner=val;
  else if(key==='qpDepthBg')settings.qpDepthBg=(val===true||val==='on');
  else if(key==='bloom')settings.bloom=val;
  else if(key==='optBoardDraw')settings.optBoardDraw=(val===true||val==='on');
  else if(key==='optNextHold')settings.optNextHold=(val===true||val==='on');
  else if(key==='optOpponentHalf')settings.optOpponentHalf=(val===true||val==='on');
  else if(key==='qpBgBots')settings.qpBgBots=(val===true||val==='on');
  else if(key==='optLiveHalf')settings.optLiveHalf=(val===true||val==='on');
  else if(key==='optBloomHalf')settings.optBloomHalf=(val===true||val==='on');
  else if(key==='optStarSprites')settings.optStarSprites=(val===true||val==='on');
  else if(key&&key.startsWith&&key.startsWith('fx_')){settings.fx=settings.fx||{};settings.fx[key.slice(3)]=parseFloat(val)||0;}
  else if(key==='dpad'){if(val.part){settings.dpad[val.part]={...settings.dpad[val.part],...val.data};}else{settings.dpad={...settings.dpad,...val};}applyDpadLayout();}
  else if(key==='uiLayout'){settings.uiLayout={...settings.uiLayout,...val};applyUiLayout();}
  else if(key==='keys'){settings.keys={...settings.keys,...val};applySettingsToUI();}
  saveSettings();
}
function toggleSettings(){
  const m=document.getElementById('settings-modal');
  m.classList.toggle('open');
  // 開いた時は全セクションを閉じた状態にする
  if(m.classList.contains('open')){
    document.querySelectorAll('.settings-sec').forEach(sec=>{sec.style.display='none';});
    document.querySelectorAll('.settings-sec-head').forEach(h=>{h.textContent='▶ '+h.textContent.replace(/^[▶▼]\s*/,'');});
  }
}
function toggleSettingsSection(id){
  const wrap=document.getElementById(id);
  if(!wrap)return;
  const closed=wrap.style.display==='none';
  wrap.style.display=closed?'':'none';
  const h=wrap.previousElementSibling;
  if(h&&h.tagName==='H2')h.textContent=(closed?'▼ ':'▶ ')+h.textContent.replace(/^[▶▼]\s*/,'');
}
function toggleHostSettings(){const b=document.getElementById('host-settings-body');if(!b)return;const h=b.previousElementSibling;b.style.display=b.style.display==='none'?'':'none';if(h)h.textContent=b.style.display==='none'?'▶ ⚙ GAME SETTINGS':'▼ ⚙ GAME SETTINGS';}

// ★ 背景画像機能
let _bgImageUrl = null;
let _bgOpacity = 0.30;

function setBgImage(input) {
  const file = input.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = function(e){
    const dataUrl = e.target.result;
    try { localStorage.setItem('tetrix_bg_data', dataUrl); } catch(e) { console.warn('背景画像の保存に失敗しました（サイズ制限）', e); }
    if (_bgImageUrl) URL.revokeObjectURL(_bgImageUrl);
    _bgImageUrl = dataUrl;
    _applyBgImage();
    const nameEl = document.getElementById('bg-image-name');
    if (nameEl) nameEl.textContent = file.name;
  };
  reader.readAsDataURL(file);
}

function clearBgImage() {
  localStorage.removeItem('tetrix_bg_data');
  if (_bgImageUrl) { URL.revokeObjectURL(_bgImageUrl); _bgImageUrl = null; }
  _bgImageUrl = null;
  _applyBgImage();
  const nameEl = document.getElementById('bg-image-name');
  if (nameEl) nameEl.textContent = '未設定';
}

function updateBgOpacity(val) {
  _bgOpacity = parseInt(val) / 100;
  localStorage.setItem('tetrix_bg_opacity', _bgOpacity);
  document.getElementById('bg-opacity-val').textContent = val + '%';
  _applyBgImage();
}

function _applyBgImage() {
  const gameScreen = document.getElementById('game');
  const pixiContainer = document.getElementById('pixi-container');
  if (!_bgImageUrl) {
    const saved = localStorage.getItem('tetrix_bg_data');
    if (saved) _bgImageUrl = saved;
    const savedOpacity = localStorage.getItem('tetrix_bg_opacity');
    if (savedOpacity !== null) {
      _bgOpacity = parseFloat(savedOpacity);
      const valEl = document.getElementById('bg-opacity-val');
      const inputEl = document.getElementById('bg-opacity-input');
      if (valEl) valEl.textContent = Math.round(_bgOpacity * 100) + '%';
      if (inputEl) inputEl.value = Math.round(_bgOpacity * 100);
      }
    // PIXIのcanvasを半透明にして背景を透過
    const canvas = document.querySelector('#pixi-container canvas');
    if (canvas) {
      canvas.style.background = 'transparent';
      canvas.style.mixBlendMode = 'normal';
    }
    // pixiContainerの背景を暗いオーバーレイで調整
    if (pixiContainer) {
      pixiContainer.style.background = `rgba(3,7,18,${1 - _bgOpacity})`;
    }
    // PIXIアプリのbackgroundを透明に
    if (gameApp && gameApp.renderer) {
      try {
        gameApp.renderer.backgroundColor = 0x000000;
        gameApp.renderer.backgroundAlpha = 0;
        if (gameApp.view) gameApp.view.style.background = 'transparent';
      } catch(e) {}
    }
  } else {
    if (gameScreen) {
      gameScreen.style.backgroundImage = '';
      gameScreen.style.background = '';
    }
    if (pixiContainer) pixiContainer.style.background = '';
    const canvas = document.querySelector('#pixi-container canvas');
    if (canvas) { canvas.style.background = ''; canvas.style.mixBlendMode = ''; }
    // PIXIアプリのbackgroundを元に戻す
    if (gameApp && gameApp.renderer) {
      try {
        gameApp.renderer.backgroundColor = 0x030712;
        gameApp.renderer.backgroundAlpha = 1;
        if (gameApp.view) gameApp.view.style.background = '';
      } catch(e) {}
    }
  }
}
function resetAllSettings(){
  if(!confirm('全ての設定・名前・レイアウトをリセットしますか？')) return;
  document.cookie.split(';').forEach(c=>{
    const key=c.trim().split('=')[0];
    document.cookie=key+'=; max-age=0; path=/';
  });
  try{Object.keys(localStorage).filter(k=>k.startsWith('tetrix_settings_')).forEach(k=>localStorage.removeItem(k));}catch(e){}
  try{if(typeof socket!=='undefined'&&socket)socket.emit('save_user_settings',{name:_currentSettingsName(),settings:_cloneDefaultSettings()});}catch(e){}
  location.reload();
}
loadSettings(getSavedName());
// マイグレーション: 古いcookieにharddropがない場合はデフォルト値を補完
if (!settings.dpad.harddrop) {
  settings.dpad.harddrop = {x:20,y:80,size:80,opacity:80};
  saveSettings();
}
// マイグレーション: 古い位置(x>=68)のshift/harddrop/zを新しい左側配置にリセット
if (settings.dpad.shift.x >= 60 || settings.dpad.z.x >= 60) {
  settings.dpad.shift    = {x:2,  y:80, size:settings.dpad.shift.size||80, opacity:settings.dpad.shift.opacity||80};
  settings.dpad.harddrop = {x:20, y:80, size:settings.dpad.harddrop.size||80, opacity:settings.dpad.harddrop.opacity||80};
  settings.dpad.z        = {x:38, y:80, size:settings.dpad.z.size||80, opacity:settings.dpad.z.opacity||80};
  saveSettings();
}
// マイグレーション: harddropがzと同じy:80で重なっている場合は上にずらす
if (settings.dpad.harddrop.y === 80 && settings.dpad.harddrop.x >= 75 && settings.dpad.harddrop.x <= 85) {
  settings.dpad.harddrop.y = 68;
  saveSettings();
}

// ---- Socket ----
const socket=io({
  reconnection:true,
  reconnectionAttempts:Infinity,
  reconnectionDelay:1000,
  reconnectionDelayMax:5000,
});
let myId=null,roomId=null,myName='',isHost=false,roomPlayers=[];
let _reconnecting=false;
let shogiMode=false;
let isSoloGame=false;
let isOfflineSolo=false; // true when playing offline (no server)
let allspinMode=false;
let fortyLineMode=false;
let fortyLineTimer=null; // タイマーのsetInterval ID
let fortyLineStartTime=0;
let blitzMode=false;
let blitzTimer=null;
let blitzStartTime=0;
let cheeseMode=false;
let cheeseHandCount=0;
let cheeseTimer=null;
let cheeseStartTime=0;
let fourWideMode=false; // 4Wideモード（ボード幅4列）
let puyotetMode=false; // ぷよテトモード
let bombMode=false; // ボムモード
let slowMode=false; // スローモード
let season1Mode=false; // シーズン1モード
let batchComboMode=false; // バッチコンボモード
let isSpectator=false; // 観戦モードフラグ
let _joinedAsSpectator=false; // ルームへ観戦者として参加したか
let pointMatch=null; // 通常ルームの7点マッチ状態
let myGameMode='tetris'; // 'tetris' or 'puyo' - this player's chosen mode
let playerModes={}; // map of playerId -> 'tetris'|'puyo'
let playerMods={}; // map of playerId -> primary mod (compat)
let playerModLists={}; // map of playerId -> string[] (multiple mods)
let _allspinConsecType=null; // AllSpin penalty: consecutive clear piece type tracking
let _allspinConsecCount=0;   // AllSpin penalty: consecutive same-type count
let _warlockB2bBonus=0;      // Warlock: extra B2B bonus from penalty replacement
let _badholeNextAtk2x=false;  // BadHole: next attack is 2x after garbage clear
let _badholeGarbageCleared=false; // BadHole: whether garbage was cleared this turn
// Offline solo: wrap socket.emit to be a no-op when offline
const _origSocketEmit = socket.emit.bind(socket);
socket.emit = function(...args){
  if(isOfflineSolo) return;
  return _origSocketEmit(...args);
};

socket.on('connect',()=>{
  myId=socket.id;
  if(_reconnecting){
    _reconnecting=false;
    const banner=document.getElementById('reconnect-banner');
    if(banner)banner.remove();
    // 切断前のルームへ再接続
    if(_lastUsedRoomId&&myName){
      socket.emit('rejoin_room',{roomId:_lastUsedRoomId,name:myName});
    } else if(myName){
      showGameLobby(_lastUsedRoomId);
    } else {
      document.getElementById('name-modal').classList.remove('hidden');
    }
  }
});
socket.on('disconnect',()=>{
  _reconnecting=true;
  // 再接続バナーを表示
  let banner=document.getElementById('reconnect-banner');
  if(!banner){
    banner=document.createElement('div');
    banner.id='reconnect-banner';
    banner.style.cssText='position:fixed;top:0;left:0;right:0;z-index:9999;background:rgba(255,0,110,0.85);color:#fff;font-family:Orbitron,sans-serif;font-size:0.8rem;text-align:center;padding:0.5rem;letter-spacing:0.1em;';
    banner.textContent='⚠ CONNECTION LOST — RECONNECTING...';
    document.body.appendChild(banner);
  }
});
socket.on('reconnect',()=>{
  const banner=document.getElementById('reconnect-banner');
  if(banner){banner.textContent='✓ RECONNECTED';setTimeout(()=>banner.remove(),1500);}
});

// ---- Screen ----
function applyUiLayout(){
  // ゲーム中なら boardWrap のY座標だけリアルタイム更新（スケール・その他は次ゲームで反映）
  if(typeof renderer!=='undefined'&&renderer&&renderer.boardWrap&&typeof renderer.mainBY==='number'){
    const ui=settings.uiLayout||{};
    const sc=renderer._uiScale||1;
    // BOARD_H=560, BOARD_W=280 (定数はグローバルスコープにある)
    const bh=(typeof BOARD_H!=='undefined'?BOARD_H:560)*sc;
    renderer.boardWrap.y=renderer.mainBY+bh/2+(renderer.boardOffsetY||0);
  }
}
function showScreen(id){
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  // 設定ボタンはゲーム画面・ロビー・待機室でも表示
  const inGame=(id==='game');
  const showSettingsBtn=(id==='game'||id==='game-lobby'||id==='waiting');
  document.getElementById('settings-btn').style.display=showSettingsBtn?'block':'none';
  const sdBtn=document.getElementById('mobile-softdrop-btn');
  const lBtns=document.getElementById('mobile-left-btns');
  if(sdBtn)sdBtn.style.display='none';
  if(lBtns)lBtns.style.display='none';
  const mobileToggle=document.getElementById('mobile-toggle-btn');
  if(mobileToggle)mobileToggle.style.display=(id==='game'||id==='game-lobby')?'block':'none';
  showDpad(inGame);
  const dpadBtnWrap=document.getElementById('dpad-layout-btn-wrap');
  if(dpadBtnWrap)dpadBtnWrap.style.display=(mobileControlsEnabled&&id==='game-lobby')?'block':'none';
  // MOD selector: show in waiting room
  const modWrap=document.getElementById('mod-select-wrap');
  if(modWrap) modWrap.style.display=(id==='waiting')?'block':'none';
}

// ---- Name Modal (initial screen) ----
function getSavedName(){
  try{const m=document.cookie.split(';').find(c=>c.trim().startsWith('tetrix_name='));return m?decodeURIComponent(m.split('=')[1].trim()):''}catch(e){return '';}
}
function saveName(name){
  document.cookie='tetrix_name='+encodeURIComponent(name)+'; max-age=31536000; path=/';
}
function submitNameModal(){
  const inp=document.getElementById('name-modal-input');
  const name=inp.value.trim();
  if(!name){inp.style.borderColor='#ff006e';setTimeout(()=>inp.style.borderColor='',800);return;}
  myName=name;
  saveName(name);
  document.getElementById('name-modal').classList.add('hidden');
  socket.emit('set_name',{name});
  fetchUserSettings(name,saved=>{
    if(saved&&typeof saved==='object')applySavedSettings(saved);
    else loadSettings(name);
    applySettingsToUI();
  });
  showGameLobby(null);
}

// ─── Offline Solo Mode ──────────────────────────────────────
async function startSoloOffline(){
  const inp=document.getElementById('name-modal-input');
  const name=inp.value.trim()||'PLAYER';
  myName=name;
  saveName(name);
  fetchUserSettings(name,saved=>{
    if(saved&&typeof saved==='object')applySavedSettings(saved);
    else loadSettings(name);
    applySettingsToUI();
  });
  isOfflineSolo=true;
  isSoloGame=true;
  fourWideMode=false; puyotetMode=false; slowMode=false;
  allspinMode=false;
  fortyLineMode=false;
  blitzMode=false;
  snowCols=0; ROWS=20;

  document.getElementById('name-modal').classList.add('hidden');
  showScreen('game');
  showDpad(true);
  setupDpadButtons();

  // Use a random seed
  const bagSeed=Math.floor(Math.random()*1000000);
  roomPlayers=[{id:'offline',name,isBot:false}];
  roomSettings={gravityBase:1000,gravityDec:80,gravityMin:50,lockDelay:500,multiplierDelayMin:1.6,multiplierIntervalSec:1,multiplierRate:0.03};

  await showCountdown(bagSeed,()=>{
    if(myGameMode==='puyo') initPuyoGame(roomPlayers,bagSeed);
    else initGame(roomPlayers,bagSeed);
  });
}

// Override backToLobby for offline mode
const _origBackToLobby=backToLobby;

// ── ゲームオーバー後に観戦モードへ移行 ──────────────────────────
function _enterSpectateOnDeath(){
  if(isOfflineSolo||isSoloGame||quickPlayMode)return; // ソロ/クイックプレイなら不要
  // 2秒後（game over演出が終わった後）に観戦者へ
  setTimeout(()=>{
    if(gameState&&gameState.alive)return;
    if(puyoGameState&&puyoGameState.alive)return;
    // result-overlay が既に開いていれば観戦しない（game_end受信済み）
    if(document.getElementById('result-overlay').classList.contains('open'))return;
    // ── 全プレイヤーの盤面を一斉表示するSpectatorRendererに切り替え ──
    const alivePlayers=roomPlayers.filter(p=>p.id!==myId);
    if(alivePlayers.length>0){
      isSpectator=true;
      addChatSystem('👁 You are now spectating. Watching remaining players...');
      // 操作を無効化
      removeInput();
      stopDAS();stopSoftDrop();
      if(!gameApp)return;

      // 既存レンダラーを破棄して新しいSpectatorRendererを構築
      const oldRenderer=renderer;
      // 既存ボードデータを引き継ぐ
      const boardSnapshot={};
      if(oldRenderer&&oldRenderer.opBoardData){
        for(const pid in oldRenderer.opBoardData){
          const od=oldRenderer.opBoardData[pid];
          boardSnapshot[pid]={board:od.board,currentPiece:od.currentPiece,score:od.score,pps:od.pps,apm:od.apm,vs:od.vs,garbageQueue:od.garbageQueue};
        }
      }
      // PixiJSステージをクリアして新Rendererを生成
      gameApp.stage.removeChildren();
      const specPlayers=alivePlayers;
      renderer=new SpectatorRenderer(gameApp,specPlayers);
      // データ引き継ぎ
      specPlayers.forEach(p=>{
        const d=renderer.opBoardData[p.id];
        const snap=boardSnapshot[p.id];
        if(d&&snap){
          d.board=snap.board;
          d.currentPiece=snap.currentPiece;
          d.score=snap.score||0;
          d.pps=snap.pps||0;
          d.apm=snap.apm||0;
          d.vs=snap.vs||0;
          d.garbageQueue=snap.garbageQueue||[];
        }
      });
      renderer.drawAll();
      let _specLast2=performance.now();
      if(_gameTickerFn){gameApp.ticker.remove(_gameTickerFn);_gameTickerFn=null;}
      gameApp.ticker.add(()=>{const _now2=performance.now();const _dt2=Math.min(_now2-_specLast2,50);_specLast2=_now2;renderer.update(_dt2);});
      // スペクテーターバナーを表示
      const existing=document.getElementById('spectate-banner');
      if(!existing){
        const banner=document.createElement('div');
        banner.id='spectate-banner';
        banner.style.cssText='position:fixed;top:10px;left:50%;transform:translateX(-50%);background:rgba(255,190,11,0.15);border:1px solid rgba(255,190,11,0.5);color:#ffbe0b;padding:0.4rem 1.2rem;border-radius:20px;font-family:Orbitron,sans-serif;font-size:0.75rem;letter-spacing:0.1em;z-index:5000;text-align:center;pointer-events:none;';
        banner.innerHTML='👁 SPECTATING';
        document.body.appendChild(banner);
      }
    }
  },2000);
}

function _offlineSoloGameOverAutoReturn(){
  if(!isOfflineSolo)return;
  // Show game over screen instead of auto-return
  setTimeout(()=>{
    if(gameState && !gameState.alive){
      const elapsed = performance.now() - (gameState.startTime || performance.now());
      if(ReplayRecorder.isRecording()){
        ReplayRecorder.stop(elapsed);
        window._lastReplayData = ReplayRecorder.export();
      }
      qpShowDeathChoice(ReplayRecorder.export(), elapsed);
    }
  }, 1000);
}

function backToLobby(){
  if(isOfflineSolo){
    isOfflineSolo=false;
    isSoloGame=false;
    if(gameApp){try{gameApp.destroy(true);}catch(e){}gameApp=null;}
    document.getElementById('name-modal').classList.remove('hidden');
    showDpad(false);
    return;
  }
  _origBackToLobby();
}

// ---- Mutation Mode ----
let mutationMode=false;
let mutationSeed=0;
let roomSettings={mutationRate:60,gravityBase:1000,gravityDec:80,gravityMin:50,lockDelay:500,garbageMultiplier:5,puyoLookahead:2,multiplierDelayMin:1.6,multiplierIntervalSec:1,multiplierRate:0.03,targetMode:'random',expertMode:false};

function toggleMutation(enabled){
  if(!isHost)return;
  mutationMode=enabled;
  socket.emit('set_mutation',{enabled,seed:mutationMode?Math.floor(Math.random()*1000000):0});
}

socket.on('mutation_update',({enabled,seed})=>{
  mutationMode=enabled;
  mutationSeed=seed;
  const row=document.getElementById('mutation-row-wrap');
  if(row){
    const cb=document.getElementById('mutation-toggle');
    if(cb)cb.checked=enabled;
  }
  addChatSystem(enabled?'⚡ MUTATION MODE: ON':'⚡ MUTATION MODE: OFF');
});

// ---- Seeded RNG for mutation (deterministic per piece index) ----
function mutationRng(seed){
  let s=seed>>>0;
  return function(){s=(Math.imul(s,1664525)+1013904223)>>>0;return s/0x100000000;};
}

// Global piece counter for deterministic mutation seed
let _pieceCounter=0;

// Apply mutation to a piece shape (returns new shape matrix or null if no mutation)
function applyMutation(type, shapeMatrix){
  if(!mutationMode) return null;
  // Each piece gets a deterministic mutation based on global piece index + mutationSeed
  const rng = mutationRng(mutationSeed ^ (_pieceCounter * 6364136223846793005 + 1442695040888963407 | 0));
  _pieceCounter++;

  // Use roomSettings.mutationRate (0-100) as the threshold
  const threshold = (roomSettings.mutationRate !== undefined ? roomSettings.mutationRate : 60) / 100;
  if(rng() > threshold) return null;

  // Deep copy the shape
  const shape = shapeMatrix.map(r=>[...r]);
  // Collect all filled cells and empty cells
  const filled=[];
  const empty=[];
  for(let r=0;r<shape.length;r++)for(let c=0;c<shape[r].length;c++){
    if(shape[r][c])filled.push([r,c]);
    else empty.push([r,c]);
  }
  if(filled.length===0) return null;

  // Pick mutation type by weighted random
  // 10% stack (double vertical), 20% remove1, 20% remove2, 20% add1, 10% remove3, 20% move1
  const roll=rng();
  // stack:0-0.10, remove1:0.10-0.30, remove2:0.30-0.50, add1:0.50-0.70, remove3:0.70-0.80, move1:0.80-1.0
  if(roll<0.10){
    // STACK: type-dependent direction
    // S, Z → stack vertically (縦につなげる)
    // L, J → stack horizontally (横につなげる)
    // Others → vertical (default)
    const stackHoriz = (type==='L'||type==='J');
    const newShape=shape.map(r=>[...r]);
    if(stackHoriz){
      // Horizontal stack: find rightmost col, attach same shape to the right
      const maxC=Math.max(...filled.map(([,c])=>c));
      const shift=maxC+1;
      for(const[r,c]of filled){
        const nc=c+shift;
        while(newShape[r].length<=nc)newShape[r].push(0);
        newShape[r][nc]=1;
      }
      // Ensure all rows same length
      const ml=Math.max(...newShape.map(r=>r.length));
      for(const r2 of newShape)while(r2.length<ml)r2.push(0);
    } else {
      // Vertical stack (S, Z, and all others): stack below
      const maxR=Math.max(...filled.map(([r])=>r));
      for(const[r,c]of filled){
        const nr=r+maxR+1;
        while(newShape.length<=nr)newShape.push(Array(shape[0].length).fill(0));
        newShape[nr][c]=1;
      }
    }
    return newShape;
  } else if(roll<0.30){
    // REMOVE 1 block
    if(filled.length<=1)return null;
    const idx=Math.floor(rng()*filled.length);
    const[r,c]=filled[idx];
    shape[r][c]=0;
    return shape;
  } else if(roll<0.50){
    // REMOVE 2 blocks
    if(filled.length<=2)return null;
    const idxA=Math.floor(rng()*filled.length);
    let idxB=Math.floor(rng()*(filled.length-1));
    if(idxB>=idxA)idxB++;
    shape[filled[idxA][0]][filled[idxA][1]]=0;
    shape[filled[idxB][0]][filled[idxB][1]]=0;
    return shape;
  } else if(roll<0.70){
    // ADD 1 block (I-piece: make lowercase "i" by moving far-end block 2 cells ahead)
    if(type==='I'){
      const minC=Math.min(...filled.map(([,c])=>c));
      const maxC=Math.max(...filled.map(([,c])=>c));
      const minR=Math.min(...filled.map(([r])=>r));
      const maxR=Math.max(...filled.map(([r])=>r));
      const isHoriz=(maxC-minC)>(maxR-minR);
      const newShape=shape.map(r=>[...r]);
      if(isHoriz){
        // Horizontal I: remove rightmost block, place it 2 further right -> [x][x][x][ ][x]
        const row=filled.find(([,c])=>c===maxC)[0];
        newShape[row][maxC]=0;
        const destC=maxC+2;
        while(newShape[row].length<=destC)newShape[row].push(0);
        newShape[row][destC]=1;
        const ml=Math.max(...newShape.map(r=>r.length));
        for(const r2 of newShape)while(r2.length<ml)r2.push(0);
      } else {
        // Vertical I: remove bottom block, place it 2 further down
        const col=filled.find(([r])=>r===maxR)[1];
        newShape[maxR][col]=0;
        const destR=maxR+2;
        while(newShape.length<=destR)newShape.push(Array(newShape[0].length).fill(0));
        newShape[destR][col]=1;
      }
      return newShape;
    } else {
      // Add 1 block adjacent to a random filled cell
      if(empty.length===0)return null;
      // Find empty cells adjacent to filled cells
      const adjEmpty=[];
      for(const[r,c]of filled){
        for(const[dr,dc]of[[-1,0],[1,0],[0,-1],[0,1]]){
          const nr=r+dr,nc=c+dc;
          if(nr>=0&&nr<shape.length&&nc>=0&&nc<shape[0].length&&!shape[nr][nc]){
            adjEmpty.push([nr,nc]);
          }
        }
      }
      if(adjEmpty.length===0)return null;
      const pick=adjEmpty[Math.floor(rng()*adjEmpty.length)];
      shape[pick[0]][pick[1]]=1;
      return shape;
    }
  } else if(roll<0.80){
    // REMOVE 3 blocks
    if(filled.length<=3)return null;
    const toRemove=[];
    const tmp=[...filled];
    for(let i=0;i<3;i++){
      const idx=Math.floor(rng()*tmp.length);
      toRemove.push(tmp.splice(idx,1)[0]);
    }
    for(const[r,c]of toRemove)shape[r][c]=0;
    return shape;
  } else {
    // MOVE 1 block to an adjacent empty cell
    if(filled.length<=1)return null;
    const idx=Math.floor(rng()*filled.length);
    const[r,c]=filled[idx];
    const dirs=[[-1,0],[1,0],[0,-1],[0,1]];
    const validMoves=dirs.filter(([dr,dc])=>{
      const nr=r+dr,nc=c+dc;
      return nr>=0&&nr<shape.length&&nc>=0&&nc<shape[0].length&&!shape[nr][nc];
    });
    if(validMoves.length===0)return null;
    const[dr,dc]=validMoves[Math.floor(rng()*validMoves.length)];
    shape[r][c]=0;
    shape[r+dr][c+dc]=1;
    return shape;
  }
}

// ---- Lobby ----
let _lastUsedRoomId=null; // ロビー戻り時に両フィールドへ復元するために保持

function createRoom(){
  const name=document.getElementById('player-name').value.trim();
  if(!name){showError('Enter your name');return;}
  const rid=document.getElementById('room-id-input').value.trim().toUpperCase();
  myName=name;
  // RoomIDが入力されていればそのコードで部屋を作る
  if(rid){socket.emit('create_room',{name,roomId:rid});}
  else{socket.emit('create_room',{name});}
}
function joinRoom(){const name=document.getElementById('player-name').value.trim();const rid=document.getElementById('room-id-input').value.trim().toUpperCase();if(!name){showError('Enter your name');return;}if(!rid){showError('Enter room ID');return;}myName=name;socket.emit('join_room',{roomId:rid,name});}
function showError(msg){const el=document.getElementById('lobby-error');if(el)el.textContent=msg;}
function leaveRoom(){
  socket.emit('leave_room');
  roomId=null;roomPlayers=[];
  document.getElementById('start-btn').style.display='none';
  if(myName){showGameLobby(null);}
  else{showScreen('lobby');}
}
function becomeSpectator(){
  if(!roomId&&!qpRoomId)return;
  socket.emit('become_spectator');
}
function _syncSpectateSwitchUI(){
  const w=document.getElementById('spectate-switch-btn');
  if(w)w.style.display=_joinedAsSpectator?'none':'block';
  const q=document.getElementById('qp-spectate-btn');
  if(q)q.style.display=_joinedAsSpectator?'none':'block';
}
function startGame(){
  // duoはクイックプレイ専用: 通常ルームでは開始不可（残留duo設定があれば自動無効化）
  if(!quickPlayMode&&roomSettings&&(roomSettings.duoOn||roomSettings.duoHard)){
    roomSettings.duoOn=false;roomSettings.duoHard=false;
    socket.emit('set_room_settings',{duoOn:false,duoHard:false});
    updateRoomSettingsUI(roomSettings);
    _saveRoomSettings();
    alert('DUOはクイックプレイ専用です。通常ルームでは無効化しました。');
    return;
  }
  socket.emit('start_game');
}

function returnToRoom(){
  if(_autoReturnTimer){clearTimeout(_autoReturnTimer);_autoReturnTimer=null;}
  // ホストがルームに戻るとき全員に通知
  if(isHost && roomId) socket.emit('host_return_to_room');
  document.getElementById('result-overlay').classList.remove('open');
  const sb=document.getElementById('spectate-banner');if(sb)sb.remove();
  const fb=document.getElementById('force-end-btn');if(fb)fb.remove();
  stopDAS();stopSoftDrop();removeInput();removePuyoInput&&removePuyoInput();
  puyoGameState=null;
  // AllSpinオーバーレイを閉じる
  const ao=document.getElementById('allspin-overlay');if(ao)ao.classList.remove('active');
  asState=null; allspinMode=false;
  _stopFortyLineUI(); fortyLineMode=false;
  _stopBlitzUI(); blitzMode=false;
  _stopCheeseUI(); cheeseMode=false;
  bombMode=false;
  renderer=null;isSpectator=false;_joinedAsSpectator=false;
  if(gameApp){try{gameApp.destroy(true);}catch(e){}gameApp=null;}
  const prevRoomId = roomId || _lastUsedRoomId;
  roomId=null;roomPlayers=[];
  document.getElementById('start-btn').style.display='none';
  if(myName&&prevRoomId){
    // 前のルームへ再参加を試みる
    _lastUsedRoomId=prevRoomId;
    socket.emit('rejoin_room',{roomId:prevRoomId,name:myName});
  } else if(myName){
    showGameLobby(null);
  } else {
    showScreen('lobby');
  }
  showError('');
}

function backToLobby(){
  if(_autoReturnTimer){clearTimeout(_autoReturnTimer);_autoReturnTimer=null;}
  document.getElementById('result-overlay').classList.remove('open');
  const sb=document.getElementById('spectate-banner');if(sb)sb.remove();
  const fb=document.getElementById('force-end-btn');if(fb)fb.remove();
  stopDAS();stopSoftDrop();removeInput();removePuyoInput&&removePuyoInput();
  puyoGameState=null;
  // AllSpinオーバーレイを閉じる
  const ao=document.getElementById('allspin-overlay');if(ao)ao.classList.remove('active');
  asState=null; allspinMode=false;
  _stopFortyLineUI(); fortyLineMode=false;
  _stopBlitzUI(); blitzMode=false;
  _stopCheeseUI(); cheeseMode=false;
  bombMode=false;
  if(gameApp){try{gameApp.destroy(true);}catch(e){}gameApp=null;}
  renderer=null;isSpectator=false;_joinedAsSpectator=false;
  const prevRoomId=roomId||_lastUsedRoomId;
  // ルームから正しく退出
  if(roomId){socket.emit('leave_room');}
  roomId=null;roomPlayers=[];
  document.getElementById('start-btn').style.display='none';
  if(myName){
    showGameLobby(prevRoomId);
  } else {
    showScreen('lobby');
  }
  showError('');
}

// ---- Game Lobby ----
function showGameLobby(prevRoomId){
  document.getElementById('gl-player-name').textContent=myName.toUpperCase();
  document.getElementById('gl-error').textContent='';
  // Reset mode selection
  myGameMode='tetris';
  selectMyMode('tetris');
  const banner=document.getElementById('prev-room-banner');
  if(prevRoomId){
    document.getElementById('prev-room-id-display').textContent=prevRoomId;
    banner.style.display='flex';
    _lastUsedRoomId=prevRoomId;
  } else {
    banner.style.display='none';
  }
  showScreen('game-lobby');
  socket.emit('set_name',{name:myName});
  fetchRankData(myName,applyRankState);
  refreshRooms();
  socket.emit('get_online_players');
}

// ロビーからリプレイファイルを開く
function openReplayFromLobby(input) {
  const file = input.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (!data.events) throw new Error('Invalid replay file');
      window._lastReplayData = data;
      showScreen('game');
      showDpad(false);
      openReplayViewer(data);
    } catch(err) {
      alert('リプレイファイルの読み込みに失敗しました: ' + err.message);
    }
  };
  reader.readAsText(file);
}

function refreshRooms(){
  socket.emit('get_rooms');
}

socket.on('rooms_list',(list)=>{
  const el=document.getElementById('rooms-list');
  if(!el)return;
  if(!list||list.length===0){
    el.innerHTML='<div class="no-rooms">No open rooms</div>';return;
  }
  el.innerHTML=list.map(r=>`
    <div class="room-item">
      <div>
        <div class="room-item-id">${r.id}${r.started?' <span style="color:#ff5c8a;font-size:0.7rem">● IN GAME</span>':''}</div>
        <div class="room-item-players">${r.players.join(', ')}${r.spectators?` <span style="color:#ffbe0b">(${r.spectators}観戦)</span>`:''}</div>
      </div>
      <div style="display:flex;align-items:center;gap:0.5rem">
        <div class="room-item-join">${r.started?'試合中':`${r.count}/3`}</div>
        ${r.started?'':`<button class="room-item-play" onclick="event.stopPropagation();glJoinById('${r.id}')">JOIN ▶</button>`}
        <button class="room-item-spectate" onclick="event.stopPropagation();glSpectateById('${r.id}')">👁 観戦</button>
        <button class="room-item-delete" onclick="event.stopPropagation();deleteRoom('${r.id}')" title="ルームを削除">🗑 削除</button>
      </div>
    </div>`).join('');
});

// ルーム選択画面の削除ボタン: 確認なしで問答無用にルームを消す
function deleteRoom(rid){
  socket.emit('delete_room', { roomId: rid });
  setTimeout(()=>{ try{ refreshRooms(); }catch(e){} }, 300);
}

// ルームが（誰かによって）削除された: 試合中でも問答無用でロビーへ戻す
socket.on('room_deleted',()=>{
  roomId=null; roomPlayers=[]; quickPlayMode=false; qpRoomId=null; _lastUsedRoomId=null;
  try{ if(myName) backToLobby(); else showScreen('lobby'); }catch(e){}
  try{ refreshRooms(); }catch(e){}
});

socket.on('online_players',(list)=>{
  const el=document.getElementById('online-players-list');
  const inviteEl=document.getElementById('qp-invite-list');
  const countEl=document.getElementById('online-count');
  const canInvite=!!(quickPlayMode&&isHost);
  if(!list||list.length===0){
    if(el)el.innerHTML='<span class="no-players">None</span>';
    if(inviteEl)inviteEl.innerHTML='<span class="no-players">None</span>';
    if(countEl)countEl.textContent='0';
    return;
  }
  const html=list.map(n=>{
    const pid=(n&&n.id)||'';
    const name=String((n&&n.name)||n||'');
    const sameRoom=!!(qpRoomId&&n&&n.roomId===qpRoomId);
    const invite=(canInvite&&pid&&pid!==socket.id&&!sameRoom)?`<button class="qp-invite-btn" onclick="qpInvitePlayer('${pid}')">duo招待</button>`:'';
    return `<span class="online-player-tag">${esc(name)}${invite}</span>`;
  }).join('');
  if(el)el.innerHTML=html;
  if(inviteEl)inviteEl.innerHTML=html;
  if(countEl)countEl.textContent=list.length;
});

function glCreateRoom(){
  const rid=document.getElementById('gl-room-id-input').value.trim().toUpperCase();
  document.getElementById('gl-error').textContent='';
  if(rid)socket.emit('create_room',{name:myName,roomId:rid});
  else socket.emit('create_room',{name:myName});
}

function glJoinRoom(){
  const rid=document.getElementById('gl-join-id-input').value.trim().toUpperCase();
  if(!rid){document.getElementById('gl-error').textContent='Enter a Room ID';return;}
  glJoinById(rid);
}

function glSpectateRoom(){
  const rid=document.getElementById('gl-join-id-input').value.trim().toUpperCase();
  if(!rid){document.getElementById('gl-error').textContent='Enter a Room ID';return;}
  glSpectateById(rid);
}

function glJoinById(rid){
  document.getElementById('gl-error').textContent='';
  socket.emit('join_room',{roomId:rid,name:myName,mode:'player'});
}

function glSpectateById(rid){
  document.getElementById('gl-error').textContent='';
  socket.emit('join_room',{roomId:rid,name:myName,mode:'spectator'});
}

function rejoinPrevRoom(){
  if(!_lastUsedRoomId)return;
  document.getElementById('gl-error').textContent='';
  socket.emit('rejoin_room',{roomId:_lastUsedRoomId,name:myName});
}

function _styleModeButtons(mode, tBtnId, pBtnId, statusId) {
  const tBtn = document.getElementById(tBtnId);
  const pBtn = document.getElementById(pBtnId);
  const status = document.getElementById(statusId);
  if (mode === 'tetris') {
    if(tBtn){tBtn.style.background='rgba(0,245,255,0.2)';tBtn.style.borderColor='var(--neon-cyan)';tBtn.style.color='var(--neon-cyan)';}
    if(pBtn){pBtn.style.background='rgba(10,15,30,0.5)';pBtn.style.borderColor='rgba(255,154,206,0.3)';pBtn.style.color='rgba(255,154,206,0.5)';}
    if(status) status.textContent='Tetris selected';
  } else {
    if(pBtn){pBtn.style.background='rgba(255,154,206,0.2)';pBtn.style.borderColor='rgba(255,154,206,0.9)';pBtn.style.color='#ff9ace';}
    if(tBtn){tBtn.style.background='rgba(10,15,30,0.5)';tBtn.style.borderColor='rgba(0,245,255,0.3)';tBtn.style.color='rgba(0,245,255,0.5)';}
    if(status) status.textContent='Puyo Puyo selected';
  }
}

function selectMyMode(mode) {
  myGameMode = mode;
  if(!playerModes) playerModes={};
  playerModes[socket.id] = mode;
  socket.emit('set_player_mode', {mode});
  updatePlayerList(roomPlayers);
  _styleModeButtons(mode, 'mode-tetris-btn', 'mode-puyo-btn', 'mode-select-status');
  _styleModeButtons(mode, 'qp-mode-tetris-btn', 'qp-mode-puyo-btn', 'qp-mode-select-status');
}

// クイックプレイ画面のモードセレクタ表示を現在の選択に同期する
function _qpSyncModeButtons(){
  const mode = (playerModes && playerModes[socket.id]) || myGameMode || 'tetris';
  _styleModeButtons(mode, 'qp-mode-tetris-btn', 'qp-mode-puyo-btn', 'qp-mode-select-status');
}

// Normalize mod list from server/client
function getPlayerModList(id){
  if(Array.isArray(playerModLists?.[id])) return playerModLists[id].filter(m=>m&&m!=='none');
  const m=playerMods?.[id]; return (m&&m!=='none')?[m]:[];
}
function hasPlayerMod(id, mod){ return getPlayerModList(id).includes(mod); }
function myMods(){ return getPlayerModList(socket.id); }
function myHasMod(mod){ return hasPlayerMod(socket.id, mod); }

function _syncModSelectUI(){
  const list = (myMods && typeof myMods=== 'function') ? myMods() : (playerModLists && playerModLists[socket.id] ? playerModLists[socket.id].filter(m=>m&&m!=='none') : []);
  const safeList = (list&&list.filter) ? list.filter(m=>m&&m!=='none') : [];
  const syncList = (wrapId, descId) => {
    const wrap = document.getElementById(wrapId);
    if(!wrap) return;
    const cbs = wrap ? wrap.querySelectorAll('input[type=checkbox][data-mod]') : [];
    if(cbs) cbs.forEach(cb=>{ try{cb.checked = safeList.includes(cb.dataset.mod);}catch(e){} });
    const desc = document.getElementById(descId);
    if(desc) try{desc.textContent = safeList.map(m=>MOD_DESCRIPTIONS[m]||m).join(' / ')}catch(e){}
  };
  try{syncList('mod-select-wrap','mod-select-desc')}catch(e){}
  try{syncList('qp-mod-wrap','qp-mod-desc')}catch(e){}
  // bot add panel: checkbox grid
  try{
    const bsel = document.getElementById('bot-mod-select');
    if(bsel && bsel.querySelectorAll) bsel.querySelectorAll('input[type=checkbox][data-mod]').forEach(cb=>{ /* keep selection; don't overwrite */ });
  }catch(e){}
}

function setPlayerMod(mod){ // compat: single mod
  if(!mod || mod==='none') setPlayerMods([]);
  else setPlayerMods([mod]);
}
function setPlayerMods(mods){
  const clean = Array.from(new Set((mods||[]).filter(m=>m&&m!=='none')));
  playerMods[socket.id] = clean[0] || 'none';
  playerModLists[socket.id] = clean;
  socket.emit('set_player_mod', {mods: clean});
  _syncModSelectUI();
}
function setPlayerModToggle(mod, enabled){
  const list = myMods();
  const on = !!enabled;
  const next = on ? Array.from(new Set([...list, mod])) : list.filter(m=>m!==mod);
  setPlayerMods(next);
}

// ── MOD: Exile ── 設置したブロックとゴミが見えなくなる（ゴミの上3段は見える）
const _exileVisibleGarbageRows=3;
const MOD_DESCRIPTIONS = {
  none: '',
  doubleGarbage: '受けるゴミが2倍になる（受信側×2）',
  allspin: 'MINI→TSPIN + 連続同種消除で耐久ゴミ出現',
  warlock: 'スピン消去なしで2行送信+その瞬間にB2B+1、連続同数消去で耐久ゴミ4段、B2Bボーナス2、受けるゴミは穴バラバラ・半減・3秒準備、重力がレベルで増えない',
  laststand: '受けるゴミ3倍・10秒ためて一括投入（穴は1列に揃える）。7秒時点で10ライン以上は「!」で再構成(4+4+余り)、20以上は「!!」でさらに遅延。次のゴミの穴を盤面下に矢印で表示(2つ先まで)。開始時に永久ゴミ6段が出現',
  badhole: '受ける攻撃半減・一度に最大2段・穴4~6個・出現2秒遅延・ゴミ消去で白枠(次の消去の攻撃2倍)・盤面のゴミ行が3行未満になると0.5秒ごとに補充',
  backfire: 'QP専用: 送った火力の100%が自分へ戻る（B2B減衰なし・相手への送信量は維持）',
  blazing: '自分の攻撃が2倍でキューに入る。相殺されてもラインは送られ、mも上がる',
  tower: '永久ゴミ段数=10-レベル(最初10ライン、常に最下段)。レベルは攻撃したミノライン分で上昇、時間経過で減少(0.02/0.1秒)。受けるゴミ量×(Lv+5)/10',
  helmet: '受けるゴミは横に連続した2穴。NEXTに30%の確率で偽のミノが表示され、盤面出現時に本物へ変化。各ミノに30%の確率で1〜3回連続して出る',
  rock: '受けるゴミ(通常の穴ありゴミ)は即盤面に出現。一度に最大10ライン、10以上は3秒後に余りを出現。相殺は発生しない',
  rebound: '送った攻撃の半分が即座に自分の盤面下へゴミとして返る。穴位置は前回の穴を引き継ぎ(初回はランダム)',
  messiness: '受けるゴミの穴が乱雑(アナバラ。1行に1個の穴がバラバラ)。出現まで3秒かかる',
  gravity: '1ブロック置くごとに落下速度が1.1倍になる',
  magic: 'ラインを消すたびに、盤面上のゴミラインの穴位置がランダムに変わる。RENボーナスは(ren-1)になる',
  dice: 'ラインを消すたびに1.15秒間のエフェクトが入り操作が硬直する。穴がすごくバラバラ。開始時に10ライン分（各行7穴）のゴミがキューに入る',
  freefall: '1ピース置くごとに落下速度が1.5倍になる（上限なし）。50m上がるごとに-10ms、最低0.3秒',
  exile: '設置したブロックとゴミが見えなくなる（ゴミの上3段のみ表示）',
  snow: '4×4の盤面で開始。ラインを10送るごとに縦と横が交互に+1され、最大20×20まで広がる',
  end: '受けるゴミの量が半分になる代わりに、穴だけのゴミ（全マス空白）が出現して盤面全体がせり上がる。準備完了まで3秒',
  block: '受けるゴミは3秒の準備時間の後、アニメーションなしで一度にせり上がる（警告なし）'
};

function glBackToTitle(){
  myName='';roomId=null;_lastUsedRoomId=null;
  // Show name modal again instead of old lobby
  document.getElementById('name-modal').classList.remove('hidden');
  document.getElementById('screens').querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
}

// game-lobbyのerrorはgl-errorに表示
const _origShowError=showError;
socket.on('error',({msg})=>{
  const glErr=document.getElementById('gl-error');
  if(document.getElementById('game-lobby').classList.contains('active')&&glErr){
    glErr.textContent=msg;
  } else {
    showError(msg);
  }
});

socket.on('bot_code_status',({active})=>{
  _hasCustomBotCode=!!active;
  const el=document.getElementById('bot-code-status');
  if(el)el.textContent=active?'✅ Custom bot code active':'';
  // Update bot list badges
  const bl=document.getElementById('bot-list');
  if(bl)updateBotList(roomPlayers);
});

socket.on('bot_code_error',({type,botName,message})=>{
  const el=document.getElementById('bot-code-status');
  if(!el)return;
  const label=type==='parse'?'⚠ 構文エラー':'⚠ 実行時エラー';
  el.innerHTML=`<span style="color:#ff4d4d">${label} [${esc(botName)}]: ${esc(message)}</span>`;
  el.title=message;
});

socket.on('rejoin_result',({success,roomId:rid,players,host,mutationMode:mu,mutationSeed:ms,roomSettings:rs,quickPlayMode:qpm,rankedMode:rkm})=>{
  if(!success){
    if(myName)showGameLobby(null);
    else document.getElementById('name-modal').classList.remove('hidden');
    return;
  }
  roomId=rid;roomPlayers=players;
  isHost=(socket.id===host);
  if(rkm){
    rankedMode=true;quickPlayMode=false;
    const btn=document.getElementById('ranked-find-btn');if(btn){btn.style.display='block';btn.disabled=false;btn.textContent='▶ FIND MATCH';}
    showScreen('ranked');
    fetchRankData(myName,applyRankState);
    syncRankBadge();
    return;
  }
  if(qpm){
    quickPlayMode=true;qpRoomId=rid;
    qpMatchReset();
    _qpHardDuoEvent = null;
    showScreen('quickplay');
    qpEnsureStarfield();
    document.getElementById('qp-room-id').textContent=rid;
    socket.emit('qp_get_state');
    return;
  }
  if(mu!==undefined){mutationMode=mu;mutationSeed=ms||0;}
  if(rs){roomSettings={...roomSettings,...rs};}
  document.getElementById('room-id-display').textContent=rid;
  updatePlayerList(players);
  document.getElementById('start-btn').style.display=isHost&&(players.length>=2||(rs&&(rs.soloMode||rs.allspinMode||rs.fortyLineMode||rs.cheeseMode)&&players.length>=1))?'block':'none';
  document.getElementById('wait-status').textContent=players.length<2?'Waiting for players... (min 2)':`${players.length} players ready`;
  const mrow=document.getElementById('mutation-row-wrap');
  if(mrow)mrow.style.display=isHost?'flex':'none';
  const cb=document.getElementById('mutation-toggle');if(cb)cb.checked=!!mu;
  if(rs)updateRoomSettingsUI(rs);
  const hostControls=document.getElementById('host-settings-wrap');
  const viewOnly=document.getElementById('settings-view-wrap');
  if(hostControls)hostControls.style.display=isHost?'block':'none';
  if(viewOnly)viewOnly.style.display=!isHost&&rs?'block':'none';
  showScreen('waiting');
});

socket.on('room_created',({roomId:rid,players,quickPlayMode:qpm,rankedMode:rkm})=>{
  roomId=rid;_lastUsedRoomId=rid;roomPlayers=players;isHost=true;
  if(rkm){
    quickPlayMode=false;rankedMode=true;
    const ridEl=document.getElementById('ranked-room-id');if(ridEl)ridEl.textContent=`ROOM ${rid}`;
    const btn=document.getElementById('ranked-find-btn');if(btn){btn.style.display='none';btn.disabled=false;btn.textContent='▶ FIND MATCH';}
    showScreen('ranked');
    syncRankBadge();
    if(rankedAutoStart){rankedAutoStart=false;rankedWaitForOpponentCheck();}
    return;
  }
  if(qpm){
    quickPlayMode=true;qpRoomId=rid;
    qpPlayers=Array.isArray(players)?players:[];
    qpPlayerMap={};qpPlayers.forEach(p=>qpPlayerMap[p.id]=p);
    qpMatchReset();
    _qpHardDuoEvent = null;
    showScreen('quickplay');
    qpEnsureStarfield();
    document.getElementById('qp-play-btn').style.display='block';
    document.getElementById('qp-room-id').textContent=rid;
    socket.emit('qp_get_state');
    return;
  }
  // 保存済み設定があれば復元
  try{const saved=localStorage.getItem('tetris_roomSettings');if(saved){const p=JSON.parse(saved);Object.assign(roomSettings,p);}}catch(e){}
  // duoはクイックプレイ専用: 通常ルームでは即無効化（サーバー側でも無視される二重ガード）
  roomSettings.duoOn=false;roomSettings.duoHard=false;delete roomSettings.companionPps;
  document.getElementById('room-id-display').textContent=rid;
  showScreen('waiting');updatePlayerList(players);
  resetRoomInactivityTimer();
  document.getElementById('mutation-row-wrap').style.display='flex';
  document.getElementById('host-settings-wrap').style.display='block';
  document.getElementById('settings-view-wrap').style.display='none';
  updateRoomSettingsUI(roomSettings);
  // Push initial settings to server
  socket.emit('set_room_settings', roomSettings);
});
socket.on('room_joined',({roomId:rid,players,quickPlayMode:qpm,spectator})=>{
  roomId=rid;_lastUsedRoomId=rid;roomPlayers=players;isHost=false;
  _joinedAsSpectator=!!spectator;
  isSpectator=_joinedAsSpectator;
  _syncSpectateSwitchUI();
  if(qpm){
    quickPlayMode=true;qpRoomId=rid;
    qpPlayerMap={};qpPlayers.forEach(p=>qpPlayerMap[p.id]=p);
    qpMatchReset();
    _qpHardDuoEvent = null;
    showScreen('quickplay');
    qpEnsureStarfield();
    document.getElementById('qp-play-btn').style.display='none';
    document.getElementById('qp-room-id').textContent=rid;
    socket.emit('qp_get_state');
    return;
  }
  document.getElementById('room-id-display').textContent=rid;
  showScreen('waiting');updatePlayerList(players);
  document.getElementById('mutation-row-wrap').style.display='none';
  document.getElementById('host-settings-wrap').style.display='none';
  const oldBanner=document.getElementById('spectate-banner');if(oldBanner)oldBanner.remove();
  if(_joinedAsSpectator){
    const banner=document.createElement('div');
    banner.id='spectate-banner';
    banner.style.cssText='position:fixed;top:10px;left:50%;transform:translateX(-50%);background:rgba(255,190,11,0.15);border:1px solid rgba(255,190,11,0.5);color:#ffbe0b;padding:0.4rem 1.2rem;border-radius:20px;font-family:Orbitron,sans-serif;font-size:0.75rem;letter-spacing:0.1em;z-index:100;pointer-events:none;';
    banner.textContent='👁 観戦者として参加中';
    document.body.appendChild(banner);
  }
});
socket.on('player_modes_update',({playerModes:pm})=>{
  playerModes=pm||{};
  // Update player list display to show modes
  roomPlayers.forEach(p=>{
    const mode=pm[p.id];
    if(mode){p._gameMode=mode;}
  });
  updatePlayerList(roomPlayers);
});
socket.on('player_mods_update',({playerMods:pm, playerModLists:pml})=>{
  playerMods=pm||{};
  if(pml) playerModLists=pml||{}; else if(!playerModLists) playerModLists={};
  updatePlayerList(roomPlayers);
  try{ _syncModSelectUI(); }catch(e){}
});

socket.on('room_update',({players,host,started,mutationMode:mu,mutationSeed:ms,roomSettings:rs,hasCustomCode:hcc,playerModes:pm,playerMods:pmod,playerModLists:pml})=>{
  roomPlayers=players;isHost=(socket.id===host);
  if(pm) playerModes=pm;
  if(pmod){
    const localList = playerModLists && playerModLists[socket.id];
    playerMods={...pmod};
    if(pml) playerModLists={...playerModLists, ...pml};
    if(localList && localList.length && !(playerModLists[socket.id] && playerModLists[socket.id].length)) playerModLists[socket.id]=localList;
  } else if(pml){
    playerModLists={...playerModLists, ...pml};
  }
  updatePlayerList(players);
  try{ _syncModSelectUI(); }catch(e){}
  _hasCustomBotCode=!!hcc;
  if(!started)resetRoomInactivityTimer();
  else{if(_roomInactivityTimer)clearTimeout(_roomInactivityTimer);_removeInactivityBtn();}
  const total=players.length;
  const isSoloAllowed=rs&&(rs.soloMode||rs.allspinMode||rs.fortyLineMode||rs.cheeseMode);
  const canStart=isHost&&!started&&(total>=2||(isSoloAllowed&&total>=1));
  document.getElementById('start-btn').style.display=canStart?'block':'none';
  const feb=document.getElementById('force-end-waiting-btn');
  if(feb)feb.style.display=(isHost&&started)?'block':'none';
  document.getElementById('wait-status').textContent=started?'⚔ Match in progress...':(total<2?(isSoloAllowed?`${total} player — solo mode ON`:'Waiting for players... (add a BOT or friend)'):`${total} players ready`);
  if(mu!==undefined){mutationMode=mu;mutationSeed=ms||0;const cb=document.getElementById('mutation-toggle');if(cb)cb.checked=mu;}
  if(rs){roomSettings={...roomSettings,...rs};updateRoomSettingsUI(rs);
    // drop mode の切替は即座に背景の流れへ反映する（qp_update を待たない）
    if(rs.dropMode!==undefined)_qpDropSetMode(!!rs.dropMode);
  }
  const hostControls=document.getElementById('host-settings-wrap');
  const viewOnlySettings=document.getElementById('settings-view-wrap');
  if(hostControls)hostControls.style.display=isHost?'block':'none';
  if(viewOnlySettings)viewOnlySettings.style.display=!isHost?'block':'none';
  const mrow=document.getElementById('mutation-row-wrap');
  if(mrow)mrow.style.display=isHost?'flex':'none';
});
socket.on('player_left',()=>addChatSystem('Player left'));

// ══════════════════════════════════════════════════════════════════
// ── QUICK PLAY (クイックプレイ・登山モード) ──────────────────────
// ══════════════════════════════════════════════════════════════════
let quickPlayMode=false;
let rankedMode=false;
let myRankTR=2000;
let myRankName='C';
let myRankInternalRate=100;
let rankPointTarget=3;
let rankPoints={};
let rankedOpponent=null;
let lastRankResult=null;
let rankedSearching=false;
let rankedSearchTimer=null;
let rankedPreMatchTimer=null;
let rankedStatsTimer=null;
let rankedAutoStart=false;
let rankedLiveStats={self:{pps:0,apm:0,vs:0},opponent:{pps:0,apm:0,vs:0}};
let qpRoomId=null;
let qpPlayers=[];
let qpPlayerMap={};
let qpBoards={};              // id -> { board, score, lines, level, currentPiece, alive }
let qpSelectedId=null;
let qpHudHost=null;

// m/XP表示（サーバー値へ1秒かけて補間）
let qpMyDisplayM=0;
let qpMyLastServerM=0;
let qpMyLevel=1;
let qpMyXp=0;
let qpMyTargetedBy=0;
let qpLastGainSeen=0;
let qpLastClearGain=0;
let qpLastPartnerClearGain=0;
let qpMyPenaltyMult=0; // drop mode: 降下ペナルティ倍率（サーバー権威）
let qpMyMission=null;
let _qpHardDuoEvent=null;
// 深度効果の中心（マウスポインタ追従）
let _qpMouseCenterX = 0.5;
let _qpMouseCenterY = 0.5;

function qpIsDuoHardMode(){ return !!(roomSettings && roomSettings.duoHard && quickPlayMode); }
let qpGameStarted=false;
let qpDuoPartnerId=null;
// 死亡後にサーバーが勝手に試合を再開しないためのガード（明示的にPLAYを押したときだけ解除）
let qpAwaitingStart=false;
let qpStartRequested=false;
let qpStarSpeed=0.05;
let _qpStarSpeedTgt=0.05;
let qpStarDrop=0;
let _qpSteamBoost=0;                      // ライン消去で湯気が一瞬湧く量
let _qpLastLocalClearMs=0;
let _qpLastLocalGainMs=0; // ローカルで+Nポップを実際に表示した時刻（サーバー経由の二重表示防止用）
let _qpSteamColLv=-1,_qpSteamColVal=0x06d6a0;
// LEADER状態: m100突破で+10m＆10秒間の炎/煙パーティクル（m加速度で強さが変わる）
let _qpLeaderUntil=0;
let _qpLeaderStart=0; // 炎の量制御用（最初の1秒だけ通常量）
let _qpMBounce=0; // 白い数字によるm上昇で跳ねるエネルギー
// ── quickplay drop mode ──────────────────────────────────────────
// サーバー計算の「高度→降下速度」をクライアントで補間し、背景（星・湯気）の流れに使う。
// サーバーは qp_update でしか値を送らないので、間の降下はローカルで行う。
// ※定数は server/server.js の QP_DROP_FALL_RATE_PER_M と同値に保つこと
const _QPDROP_FALL_EVERY=100;      // HUDゲージ用（旧: 段の区切り。降下式は連続式になった）
const _QPDROP_FALL_A=0.5;          // 背景フローの正規化基準
// 1秒あたりの降下量 = 0.5 + INT(m/165) * (INT(m/165)+1) / 20
function qpDropFallRateNew(alt){
  const n=Math.floor(Math.max(0,alt||0)/165);
  return 0.5+n*(n+1)/20;
}
const _QPDROP_FALL_REF=6.0;        // HUDゲージのスケール基準（=1000mの降下速度）
let _qpDropMode=false;             // 部屋設定 dropMode の鏡像
let _qpMyAlt=0;                    // 自分の高度 m（drop mode では毎日下がる）
let _qpDropLastMs=null;            // ローカル降下の基準時刻（null=未設定。0は正常値なので未設定判定には使わない）
let _qpDropRiseUntil=0;            // サーバーでmが上がった直後の「上昇」表現の期限(ms)
let _qpReplayFlow=null;            // リプレイ再生中: 記録mから算出したflow（null=通常）
let _qpFlowDir=-1;                 // 背景が最後に流れた方向（-1=上向き/降下中, +1=下向き/上昇中）。0近傍の反転時のちらつきを抑える
let _qpStarFlow=0;                 // 星・湯気の流れを滑らかにする符号付き平滑値（+で下方向。反転時に急に切り替わらない）
let _qpDropSrvM=null;              // 直近に受け取ったサーバー権威のm。上昇判定はローカル補間値でなくこれと比較する（降下中の誤発火防止）
// 高度から降下速度(m/s)を求める: 0.5 + INT(m/165) * (INT(m/165)+1) / 20
function _qpDropFall(alt){
  return qpDropFallRateNew(alt);
}
function _qpDropSetMode(on, alt){
  const was=_qpDropMode;
  _qpDropMode=!!on;
  if(_qpDropMode&&!was){ _qpDropLastMs=performance.now(); _qpDropSrvM=null; }
  if(typeof alt==='number'&&isFinite(alt)){ _qpMyAlt=Math.max(0,alt); _qpDropLastMs=performance.now(); _qpDropSrvM=Math.max(0,alt); }
}
// 高度はサーバーが権威なので常にサーバー値を上書きする（間の降下はローカルで補間する）
function _qpDropSetAlt(alt){
  if(typeof alt!=='number'||!isFinite(alt))return;
  const a=Math.max(0,alt);
  // ライン送信などで「サーバー側のm」が実際に上がったときだけ上昇（背景が下向き）の表現を出す。
  // ローカル補間中の _qpMyAlt（降下で server より低くなっている）と比較すると降下中に誤発火するため、
  // 直近のサーバー値 _qpDropSrvM と比較する。未取得の初回のみ現在のローカル高度を基準にする。
  const prev=(_qpDropSrvM!==null)?_qpDropSrvM:_qpMyAlt;
  if(_qpDropMode&&a>prev+0.05)_qpDropRiseUntil=performance.now()+700;
  _qpDropSrvM=a;
  _qpMyAlt=a; _qpDropLastMs=performance.now();
}
// climb level による上昇表現用の速度（m/s）。実mには加算しない（背景の流れ方向の表現のみ）
function _qpDropBaseRise(){
  return 0.25*((typeof qpMyLevel!=='undefined'&&qpMyLevel)||1);
}
// 現在フレームの高度。壁時計差で降下させるので 1フレーム何回呼んでも二重に減らない
// drop mode では上昇力は無く、重力のみで m は下がる（上がるのはサーバーがライン送信で加算したときだけ）
function _qpDropAltNow(){
  if(!_qpDropMode)return 0;
  const now=performance.now();
  if(_qpDropLastMs===null)_qpDropLastMs=now;
  const dt=Math.min(3000,now-_qpDropLastMs);   // タブ非表示からの大ジャンプで底を抜かない
  _qpDropLastMs=now;
  if(dt<=0)return _qpMyAlt;
  const f=_qpDropFall(_qpMyAlt);
  _qpMyAlt=Math.max(0,_qpMyAlt-f*(dt/1000));
  return _qpMyAlt;
}
// 背景の縦スクロール係数。ネットの上下方向を符号で表す。
//   負 = 降下（落下中なので背景は上へ流れる）
//   正 = 上昇（ライン送信でmが上がった直後だけ。背景は下へ流れる）
// 大きさは 0m の降下速度を 1 とした倍率で、優勢側の速度を使う。
//   降下: 0m -1.00 / 100m -1.20 / 1000m -12.0
//   上昇: +br/0.5（br=0.25×climb level なので level1 で +0.50）
// 星と湯気の双方が速度と方向をこれから直接読む
// 実際のm変化速度(m/s・符号付き: 正=上昇)を平滑化して返す
let _qpMVel=0,_qpMVelPrev=0,_qpMVelLast=0;
function _qpMVelUpdate(dt){
  const m=qpMyDisplayM; // 表示中のm（補間値）の動きに合わせる
  const now=performance.now();
  const dts=Math.min(0.2,Math.max(0.001,(now-(_qpMVelLast||now))/1000));
  _qpMVelLast=now;
  const inst=Math.max(-10,Math.min(10,(m-_qpMVelPrev)/dts)); // 急激なジャンプも±10m/sにクランプ
  _qpMVelPrev=m;
  _qpMVel+=(inst-_qpMVel)*(1-Math.exp(-dts*1000/180));
  return _qpMVel;
}
function _qpDropFlowStep(){
  if(_qpReplayFlow!==null)return _qpReplayFlow;   // リプレイ: 記録mから算出したflowを優先
  if(!_qpDropMode)return 0;
  // 実際のm変化速度に比例（上がる速さ・下がる速さの両方を反映）
  return _qpMVelUpdate(16)/_QPDROP_FALL_A;
}
// クイックプレイ: botごとの背景の横位置をセッション中固定（試合をまたいでもワープしない）
const _qpBotXMap={};
let _qpBotLaneN=0;
function _qpBotLane(pid){
  if(_qpBotXMap[pid]!==undefined)return _qpBotXMap[pid];
  const k=_qpBotLaneN++;
  const t=(k*0.6180339887498949)%1;   // 黄金比で均等に分散（固まらない）
  _qpBotXMap[pid]=t;
  return t;
}
let qpMatchEnded=false;
let _qpMatchStartMs=0;
let qpWarnUntil=0;
let qpWarnLines=0;

const _QP_COLORS=['#06d6a0','#7ef7c0','#ffbe0b','#ff9f1c','#ff5e00','#ff2e63','#ff006e','#e600ff','#8a2be2','#00f5ff','#ffffff'];
function qpLevelColor2(l){ return _QP_COLORS[Math.max(1,Math.min(11,l|0))-1]; }
function qpFmtM(v){ return (Math.round((v||0)*10)/10).toFixed(1); }
// ぷよvsテトリスでぷよから来た火力の準備完了時間 = 攻撃力 / 3 秒
// ※lines はサーバー側で garbageMultiplier と target MOD の倍率を適用した「後の」受信行数。
//   例: ぷようが20発 → /2 → 10行 なら 10/3 秒 ≈ 3.33秒。
const _QPGARBAGE_READY_DIVISOR=3;
// ぷよから来たゴミの穴が「1列ごとにこの確率でずれる」比率
const _QPGARBAGE_PUYO_HOLE_SHIFT=0.15;
// キューに積まれたゴミが「準備完了」になるまでの時間
//  ・ぷよvsテトリスでぷよから来た火力: 攻撃力/3秒（比率適用後の受信行数。多いほど長い）
//  ・それ以外のぷよvsテトリス: 0（即時、他モードに合わせる）
//  ・Quick Play: 3秒（expert mode も3秒）/ 通常ルーム: 引数の既定値
function qpGarbageReady(ms, fromPuyo, lines){
  if(puyotetMode){
    if(fromPuyo) return Math.round(Math.max(0,lines||0)*1000/_QPGARBAGE_READY_DIVISOR);
    return 0;
  }
  if(!quickPlayMode)return ms;
  // 1m→1650mで線形に短くなる: 通常QP 3秒→2秒 / drop・expert 2秒→1秒（1650m以降は下限）
  const _m=(typeof qpMyLastServerM==='number'&&qpMyLastServerM>0)?qpMyLastServerM:1;
  const _t=Math.max(0,Math.min(1,(_m-1)/1649));
  if((roomSettings&&roomSettings.expertMode)||_qpDropMode) return Math.round(2000-1000*_t);
  return Math.round(3000-1000*_t);
}

// duo設定UIはクイックプレイ専用（ホストのみ表示）。通常ルームでは一切表示・反映しない
// CC2 weights: 通常パネル用とQP用の両方の入力をroomSettingsに合わせる
const CC2_SETTING_KEYS=[['cc2B2b','cc2-b2b'],['cc2Combo','cc2-combo'],['cc2Tspin','cc2-tspin'],['cc2Attack','cc2-attack']];
function _cc2SyncInputs(rs){
  rs=rs||roomSettings||{};
  for(const [key,id] of CC2_SETTING_KEYS){
    const v=parseFloat(rs[key]);
    const val=Number.isFinite(v)?Math.max(0,Math.min(5,v)):1;
    for(const base of [id,'qp-'+id]){
      const inp=document.getElementById(base+'-input');
      const out=document.getElementById(base+'-val');
      if(inp)inp.value=val;
      if(out)out.textContent=val.toFixed(1)+'×';
    }
  }
}

// PUYO settings sync (normal + QP)
function _puyoSyncInputs(rs){
  rs=rs||roomSettings||{};
  const v=parseFloat(rs.puyoPowerMult);
  const val=Number.isFinite(v)?Math.max(0.25,Math.min(3.0,v)):1.0;
  const ppi=document.getElementById('puyo-power-input');
  const ppv=document.getElementById('puyo-power-val');
  if(ppi)ppi.value=val;
  if(ppv)ppv.textContent=val.toFixed(2)+'×';
  const qpi=document.getElementById('qp-puyo-power-input');
  const qpv=document.getElementById('qp-puyo-power-val');
  if(qpi)qpi.value=val;
  if(qpv)qpv.textContent=val.toFixed(2)+'×';
  // ぷよボットの読みの深さ（何手先まで読むか）
  const la0=parseInt(rs.puyoLookahead,10);
  const lav=Number.isFinite(la0)?Math.max(0,Math.min(5,la0)):2;
  const lai=document.getElementById('puyo-lookahead-input');
  const lavOut=document.getElementById('puyo-lookahead-val');
  if(lai)lai.value=lav;
  if(lavOut)lavOut.textContent=lav+'手';
  const qpt=document.getElementById('qp-puyo-bots-toggle');
  if(qpt)qpt.checked=!!(rs.qpPuyoBots);
}

function qpSyncDuoPanel(show){
  const vis=(quickPlayMode&&isHost&&show);
  const wrap=document.getElementById('qp-duo-wrap');
  if(wrap)wrap.style.display=vis?'flex':'none';
  const iw=document.getElementById('qp-invite-wrap');
  if(iw)iw.style.display=vis?'flex':'none';
  const mw=document.getElementById('qp-mrank-wrap');
  if(mw)mw.style.display=quickPlayMode?'flex':'none';
  // 4WIDE 選択はホストだけ変更できる（通常の待室と同じ扱い）
  const wwrap=document.getElementById('qp-width-wrap');
  if(wwrap)wwrap.style.display=vis?'flex':'none';
  const fw=document.getElementById('qp-fourwide-toggle');
  if(fw){fw.checked=!!(roomSettings&&roomSettings.fourWideMode);fw.disabled=!vis;}
    fw.addEventListener('change',()=>{ if(!quickPlayMode||!isHost)return; const val=fw.checked; roomSettings.fourWideMode=val; socket.emit('set_room_settings',{fourWideMode:val}); });
  const dw=document.getElementById('qp-drop-wrap');
  if(dw)dw.style.display=vis?'flex':'none';
  const dtg=document.getElementById('qp-drop-toggle');
  if(dtg){dtg.checked=!!(roomSettings&&roomSettings.dropMode);dtg.disabled=!vis;}
  const ew=document.getElementById('qp-expert-wrap');
  if(ew)ew.style.display=vis?'flex':'none';
  const etg=document.getElementById('qp-expert-toggle');
  if(etg){etg.checked=!!(roomSettings&&roomSettings.expertMode);etg.disabled=!vis;}
  // CC2 weights（ホストのみ変更可）
  const cw=document.getElementById('qp-cc2-wrap');
  if(cw)cw.style.display=vis?'flex':'none';
  const pw=document.getElementById('qp-puyo-wrap');
  if(pw)pw.style.display=vis?'flex':'none';
  _cc2SyncInputs(roomSettings);_puyoSyncInputs(roomSettings);
  if(!quickPlayMode)return;
  const duoOn=document.getElementById('duo-on-toggle');if(duoOn)duoOn.checked=!!(roomSettings&&roomSettings.duoOn);
  const duoHard=document.getElementById('duo-hard-toggle');if(duoHard)duoHard.checked=!!(roomSettings&&roomSettings.duoHard);
  const cpps=document.getElementById('companion-pps-input');
  const cpv=document.getElementById('companion-pps-val');
  const pps=(roomSettings&&roomSettings.companionPps!=null)?roomSettings.companionPps:3.0;
  if(cpps)cpps.value=pps;
  if(cpv)cpv.textContent=parseFloat(pps).toFixed(1)+' PPS';
}

// 数値カラーをCanvas用CSS文字列へ（例: 0x06d6a0 → '#06d6a0'）
function qpHxf(n){
  if(typeof n==='number')return '#'+((n|0)>>>0).toString(16).padStart(6,'0');
  return n;
}

function qpCellColor(v){
  if(!v)return null;
  if(typeof v==='number'&&v>=1&&v<=7)return qpHxf(PIECE_COLORS[PIECE_TYPES[v-1]])||'#334455';
  if(typeof v==='number'&&v>=8&&v<=10)return qpHxf(PIECE_COLORS[['L','J','I'][v-8]])||'#334455';
  if(PIECE_COLORS[v])return qpHxf(PIECE_COLORS[v]);
  if(v==='G')return '#6b7686';
  if(v==='R')return '#3a4151';
  return '#445566';
}
const QP_GARBAGE_FLAG_KEYS=['serial','end','badHole','dice','messy','block','helmet','fromPuyo','laststandConsecutive','duoHard'];
let _qpGarbageTrackId=0;
function qpSyncGarbageTrack(t,item){
  t.fromId=item.fromId;t.holeCol=item.holeCol;t.holes3=item.holes3;t.lines=item.lines;
  for(const k of QP_GARBAGE_FLAG_KEYS)t[k]=!!item[k];
  return t;
}
function qpGarbageTrackMatches(t,item){
  if(t.fromId!==undefined&&item.fromId!==undefined&&t.fromId!==item.fromId)return false;
  if(t.holeCol!==undefined&&item.holeCol!==undefined&&t.holeCol!==item.holeCol)return false;
  if((t.holes3||0)!==(item.holes3||0))return false;
  for(const k of QP_GARBAGE_FLAG_KEYS){if(!!t[k]!==!!item[k])return false;}
  return true;
}
function qpMatchGarbageTracks(d,queue){
  const prev=Array.isArray(d._garbageTracks)?d._garbageTracks:[];
  const used=new Set();
  const now=performance.now();
  const next=new Array(queue.length);
  for(let qi=0;qi<queue.length;qi++){
    const item=queue[qi];
    let best=-1;
    for(let i=0;i<prev.length;i++){
      if(!used.has(i)&&qpGarbageTrackMatches(prev[i],item)){best=i;break;}
    }
    if(best>=0){used.add(best);next[qi]=qpSyncGarbageTrack(prev[best],item);}
  }
  const spare=[];
  for(let i=0;i<prev.length;i++)if(!used.has(i))spare.push(i);
  for(let qi=0;qi<queue.length;qi++){
    if(next[qi])continue;
    const item=queue[qi];
    if(spare.length){
      const i=spare.shift();used.add(i);
      next[qi]=qpSyncGarbageTrack(prev[i],item);
    }else{
      const track=qpSyncGarbageTrack({id:++_qpGarbageTrackId,start:now},item);
      next[qi]=track;
    }
  }
  d._garbageTracks=next;
  return next;
}

// ── 星の海（3Dパララックス背景） ────────────────────────────────
let _qpStarApp=null;
let _qpStars=[];
function qpEnsureStarfield(){
  qpBgPreload();
  const host=document.getElementById('qp-starfield');
  if(!host)return;
  if(_qpStarApp&&!_qpStarApp.destroyed){ return; }
  host.innerHTML='';
  const W=host.clientWidth||window.innerWidth,H=host.clientHeight||window.innerHeight;
  try{
    const app=new PIXI.Application({width:W,height:H,backgroundAlpha:0,transparent:true,resolution:settings.quality==='low'||settings.quality==='minimum'?0.5:1,autoDensity:true});
    host.appendChild(app.view);
    _qpStarApp=app;_qpStars=[];
    const count=settings.quality==='minimum'?80:260;
    const tints=[0xffffff,0x00f5ff,0xffbe0b,0xff8ab4];
    for(let i=0;i<count;i++){
      const g=new PIXI.Graphics();
      const r=Math.random();
      g.beginFill(tints[Math.floor(Math.random()*tints.length)],0.5+r*0.5);
      g.drawCircle(0,0,r<0.12?3.4:1.6);
      g.endFill();
      g.x=Math.random()*W;g.y=Math.random()*H;
      g._z=0.15+Math.random()*0.85;
      g._tw=Math.random()*Math.PI*2;
      app.stage.addChild(g);
      _qpStars.push(g);
    }
    let last=performance.now();
    app.ticker.add(()=>{
      const now=performance.now();const dt=Math.min(now-last,64);last=now;
      qpStarSpeed+=(_qpStarSpeedTgt-qpStarSpeed)*(1-Math.exp(-dt/160));
      // drop mode: 速度は |y加速度| に比例し、枯れて0以下で上へ反転する（ロビーの星の海）
      const flow=_qpDropFlowStep();
      const dropOn=_qpDropMode;
      // 流れの向き・速さを平滑化して、上昇/降下の切り替え時に滑らかに減速→反転させる
      _qpStarFlow+=((dropOn?flow:0)-_qpStarFlow)*(1-Math.exp(-dt/200));
      const vel=dropOn?(300*_qpStarFlow*0.7):((18+qpStarSpeed*460)*0.7);
      for(const s of _qpStars){
        s.y+=vel*s._z*(dt/1000) + qpStarDrop*(dt/1000);
        if(vel<0){ if(s.y<-6){s.y=H+6;s.x=Math.random()*W;} }
        else if(vel>0&&s.y>H+6){s.y=-6;s.x=Math.random()*W;}
        s._tw+=dt*0.0018;
        s.alpha=Math.max(0.15,0.45+0.4*Math.sin(s._tw)+0.2*s._z);
      }
      // ライン消去で下がる星は2秒ほどかけて滑らかに収束
      qpStarDrop*=Math.exp(-dt/4000);
    });
  }catch(e){ _qpStarApp=null; }
}
function qpDestroyStarfield(){
  if(_qpStarApp){ try{_qpStarApp.destroy(true);}catch(e){} _qpStarApp=null; }
  _qpStars=[];
  _qpStarFlow=0;
}

// ── QP プレイ中の背景（星・湯気）をテトリス/ぷよ両レンダラーで共有する ──
// 既存の GameRenderer の実装をそのまま関数化したもの。host は以下のフィールドを持つ:
//   mainBX/mainBY（盤面左上） mainBW/mainBH（盤面サイズ, 省略時は BOARD_W/H×_uiScale）
//   _uiScale, W, H, bgLayer, _qpBgStarsG, _qpBgStars,
//   _qpSteamTex, _qpRiseParticles, _qpSteamPool, _qpRiseAcc
function _qpMainBW(host){ return host.mainBW||BOARD_W*(host._uiScale||1); }
function _qpMainBH(host){ return host.mainBH||BOARD_H*(host._uiScale||1); }
// LEADER演出用: 細かい粒を大量に散らしたテクスチャ（192px）
// 1650m以降の星ゾーン用: 白い薄い綿テクスチャ（湯気参考・大きめ柔らかく薄め）
function qpCottonTextureMake(){
  const S=128;
  const cv=document.createElement('canvas');cv.width=S;cv.height=S;
  const ctx=cv.getContext('2d');
  ctx.clearRect(0,0,S,S);
  const blob=(x,y,r,a)=>{
    const g=ctx.createRadialGradient(x,y,1,x,y,r);
    g.addColorStop(0,'rgba(255,255,255,'+a+')');
    g.addColorStop(0.55,'rgba(250,250,255,'+(a*0.55)+')');
    g.addColorStop(1,'rgba(255,255,255,0)');
    // 円ではなく崩した多角形で荒い輪郭に（以前より一段荒く）
    ctx.fillStyle=g;
    ctx.beginPath();
    const pts=7;
    const ph=Math.random()*Math.PI*2;
    for(let k=0;k<=pts;k++){
      const ang=(k/pts)*Math.PI*2;
      const rr=r*(0.55+0.8*Math.sin(ang*3+ph)*(0.5+Math.random()*0.7));
      const px=x+Math.cos(ang)*rr, py=y+Math.sin(ang)*rr;
      if(k===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
    }
    ctx.closePath();ctx.fill();
  };
  // 数個の崩れた塊を重ねて荒い綿の塊に
  const n=5;
  for(let i=0;i<n;i++){
    const ang=(i/n)*Math.PI*2+Math.random();
    const rr=S*0.17*(0.5+Math.random()*0.6);
    blob(S/2+Math.cos(ang)*rr, S/2+Math.sin(ang)*rr*0.8, S*(0.16+Math.random()*0.22), 0.13+Math.random()*0.09);
  }
  blob(S/2,S/2,S*0.32,0.17);
  try{ return PIXI.Texture.from(cv); }catch(e){ return PIXI.Texture.WHITE; }
}
function qpFineGrainTextureMake(){
  const S=192;
  const cv=document.createElement('canvas');cv.width=S;cv.height=S;
  const ctx=cv.getContext('2d');
  ctx.clearRect(0,0,S,S);
  const count=settings.quality==='minimum'?700:1800;
  const ph1=Math.random()*Math.PI*2, ph2=Math.random()*Math.PI*2;
  for(let i=0;i<count;i++){
    const ang=Math.random()*Math.PI*2;
    // 円を少し崩した形（角度ごとに半径を揺らす）
    const wob=1+0.22*Math.sin(ang*3+ph1)+0.13*Math.sin(ang*5+ph2);
    const r=Math.pow(Math.random(),0.6)*S*0.46*wob;
    const x=S/2+Math.cos(ang)*r, y=S/2+Math.sin(ang)*r;
    const rad=0.3+Math.random()*0.7;
    ctx.beginPath();ctx.arc(x,y,rad,0,Math.PI*2);
    ctx.fillStyle=`rgba(255,255,255,${(0.25+Math.random()*0.6).toFixed(2)})`;
    ctx.fill();
  }
  try{ return PIXI.Texture.from(cv); }catch(e){ return PIXI.Texture.WHITE; }
}
// QP背景の星・湯気を生成する（GameRenderer._qpMakeSteamTexture と同一）
function qpSteamTextureMake(){
  // 64pxキャンバス（スケール1.1〜2倍=拡大方向のみでぼやけない）。
  // 粒: 0.5〜1.2pxの細かい歪んだ多角形。散布も腕状に崩して円形に見えないようにする
  const S=64;
  const cv=document.createElement('canvas');cv.width=S;cv.height=S;
  const ctx=cv.getContext('2d');
  ctx.clearRect(0,0,S,S);
  const ph1=Math.random()*Math.PI*2, ph2=Math.random()*Math.PI*2;
  const count=settings.quality==='minimum'?500:1100;
  for(let i=0;i<count;i++){
    const ang=Math.random()*Math.PI*2;
    const wob=1+0.34*Math.sin(ang*3+ph1)+0.18*Math.sin(ang*5+ph2)+0.1*Math.sin(ang*8+ph2);
    const r=Math.pow(Math.random(),0.55)*S*0.46*wob;
    const x=S/2+Math.cos(ang)*r, y=S/2+Math.sin(ang)*r;
    const w=0.5+Math.random()*0.7;
    ctx.save();
    ctx.translate(x,y);ctx.rotate(Math.random()*Math.PI);
    ctx.fillStyle=`rgba(255,255,255,${(0.5+Math.random()*0.45).toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(-w/2,-w*0.3);ctx.lineTo(w*0.4,-w/2);ctx.lineTo(w/2,w*0.35);ctx.lineTo(-w*0.35,w/2);
    ctx.closePath();ctx.fill();
    ctx.restore();
  }
  try{ return PIXI.Texture.from(cv); }catch(e){ return PIXI.Texture.WHITE; }
}
const QP_BG_IMG_COUNT=10;
const QP_BG_TOP_M=1650;
const QP_BG_FADE_M=80;
const QP_BG_IMG_W=2624;
const QP_BG_IMG_H=6528;
const QP_BG_TEX_W=1024;
const QP_BG_TEX_H=Math.round(QP_BG_TEX_W*QP_BG_IMG_H/QP_BG_IMG_W);
const _qpBgTexCache=new Map();
const _qpBgDepthCache=new Map();

// Depth parallax PIXI Filter — depthmap-wallpaper (rocksdanister) の fake3d 手法
// fake3d = UV + (depth - 0.5) * uPlayer / uThreshold、mirrored() でサンプリング
// uPlayer は「プレイヤーがその画像（ストリップ）内のどこにいるか」中心からのオフセット
const _qpDepthFrag=`precision mediump float;
varying vec2 vTextureCoord;
uniform sampler2D uSampler;
uniform sampler2D uDepthSampler;
uniform vec2 uThreshold;  // x/y movement intensity（小さいほどブレ大）
uniform vec2 uPlayer;     // ストリップ中心基準のプレイヤー位置オフスト (-0.5..0.5)
uniform vec2 uAreaSize;   // filter area size in px
uniform vec2 uVRange;     // visible v range inside the strip (x=offset, y=scale)
uniform float uScroll;

vec2 mirrored(vec2 v) {
  vec2 m = mod(v,2.);
  return mix(m,2.0 - m, step(1.0 ,m));
}

void main() {
  vec2 uv = vTextureCoord;
  // map the filter area back onto the full strip (filter area is clipped to the viewport)
  vec2 stripUV = vec2(uv.x, uVRange.x + uv.y * uVRange.y);
  float depth = texture2D(uDepthSampler, stripUV).r;
  vec2 fake3d = uv + (depth - 0.5) * uPlayer / uThreshold;
  // 登り速度による縦視差（px→UV）
  fake3d.y += (depth - 0.5) * uScroll / max(uAreaSize.y, 1.0);
  gl_FragColor = texture2D(uSampler, mirrored(fake3d));
}
`;

// depthmap-wallpaper 準拠のカーソル追従:
// 原点(追跡開始位置)からの差分を±0.5にクランプ（端で原点が追従しドラッグを続けられる）、
// 0.5倍してY反転、5*0.016/frameでlerp。マウスとタッチの両方に対応。
const _qpDepthCursor = { x: 0, y: 0, originX: -1, originY: -1 };
function _qpPointerMove(pageX, pageY){
  const W = window.innerWidth || 1, H = window.innerHeight || 1;
  if (_qpDepthCursor.originX < 0) { _qpDepthCursor.originX = pageX; _qpDepthCursor.originY = pageY; }
  let vx = (_qpDepthCursor.originX - pageX) / W;
  let vy = (_qpDepthCursor.originY - pageY) / H;
  const CL=2.0; // クランプ4倍（±0.5→±2.0）
  if (vx < -CL) { _qpDepthCursor.originX -= (vx + CL) * W; vx = -CL; }
  else if (vx > CL) { _qpDepthCursor.originX -= (vx - CL) * W; vx = CL; }
  if (vy < -CL) { _qpDepthCursor.originY -= (vy + CL) * H; vy = -CL; }
  else if (vy > CL) { _qpDepthCursor.originY -= (vy - CL) * H; vy = CL; }
  _qpDepthCursor.x = vx; _qpDepthCursor.y = vy;
}
function _onMouseMove(e){ _qpPointerMove(e.pageX, e.pageY); }
function _onTouchStart(e){ const t=e.touches&&e.touches[0]; if(t){ _qpDepthCursor.originX=t.pageX; _qpDepthCursor.originY=t.pageY; } }
function _onTouchMove(e){ const t=e.touches&&e.touches[0]; if(t)_qpPointerMove(t.pageX,t.pageY); }
function qpDepthCursorUpdate(){
  const px = _qpDepthCursor.x * 0.5, py = -_qpDepthCursor.y * 0.5;
  _qpDepthCursor.x_ = _qpDepthCursor.x_ === undefined ? px : _qpDepthCursor.x_ + (px - _qpDepthCursor.x_) * 0.08;
  _qpDepthCursor.y_ = _qpDepthCursor.y_ === undefined ? py : _qpDepthCursor.y_ + (py - _qpDepthCursor.y_) * 0.08;
  return { x: _qpDepthCursor.x_, y: _qpDepthCursor.y_ };
}
function qpGetDepthFilter(depthTex){
  const f = new PIXI.Filter(null, _qpDepthFrag, {
    uDepthSampler: depthTex || qpNeutralDepthTexture(),
    uThreshold: { x: 6, y: 3 },
    uPlayer: { x: 0, y: 0 },
    uAreaSize: { x: 1, y: 1 },
    uVRange: { x: 0, y: 1 },
    uScroll: 0
  });
  f.padding = 0;
  return f;
}
// 深度画像が読み込まれるまでの中性値（0.5 = 変位なし）
function qpNeutralDepthTexture(){
  if(qpNeutralDepthTexture._tex)return qpNeutralDepthTexture._tex;
  try{
    const cv=document.createElement('canvas');
    cv.width=2;cv.height=2;
    const ctx=cv.getContext('2d');
    ctx.fillStyle='rgb(128,128,128)';
    ctx.fillRect(0,0,2,2);
    qpNeutralDepthTexture._tex=PIXI.Texture.from(cv);
  }catch(e){ qpNeutralDepthTexture._tex=PIXI.Texture.WHITE; }
  return qpNeutralDepthTexture._tex;
}

function qpBgLoadDepth(i){
  const url='/depth/'+i+'.png';
  console.log('[QP BG] Loading depth map:', url);
  // Try to load existing depth map first
  if(typeof createImageBitmap!=='function'){
    return new Promise(resolve=>{
      const img=new Image();
      img.onload=()=>{
        console.log('[QP BG] Depth map loaded (Image):', i);
        resolve(PIXI.Texture.from(img));
      };
      img.onerror=()=>{
        console.warn('[QP BG] Depth map failed, using synthetic:', i);
        resolve(qpGenerateSyntheticDepth(i));
      };
      img.src=url;
    });
  }
  return fetch(url).then(r=>{
    if(!r.ok)throw new Error('HTTP '+r.status);
    console.log('[QP BG] Depth map fetched:', i, r.status);
    return r.blob();
  }).then(blob=>createImageBitmap(blob,{resizeWidth:QP_BG_TEX_W,resizeHeight:QP_BG_TEX_H,resizeQuality:'high'})
    .then(bmp=>{
      console.log('[QP BG] Depth map bitmap created:', i);
      return PIXI.Texture.from(bmp);
    }))
    .catch(e=>{
      console.warn('[QP BG] Depth map error, using synthetic:', i, e);
      return qpGenerateSyntheticDepth(i);
    });
}

// Generate synthetic depth map (fallback when ./depth/N.png is unavailable)
function qpGenerateSyntheticDepth(i){
  console.log('[QP BG] Generating synthetic depth:', i);
  return new Promise(resolve=>{
    const cv=document.createElement('canvas');
    cv.width=QP_BG_TEX_W; cv.height=QP_BG_TEX_H;
    const ctx=cv.getContext('2d');
    // vertical gradient: far (dark) at the top, near (bright) at the bottom
    const grad=ctx.createLinearGradient(0,0,0,QP_BG_TEX_H);
    grad.addColorStop(0,'rgb(40,40,40)');
    grad.addColorStop(0.5,'rgb(120,120,120)');
    grad.addColorStop(1,'rgb(220,220,220)');
    ctx.fillStyle=grad;
    ctx.fillRect(0,0,QP_BG_TEX_W,QP_BG_TEX_H);
    resolve(PIXI.Texture.from(cv));
  });
}

function qpBgDepth(i){
  if(_qpBgDepthCache.has(i))return _qpBgDepthCache.get(i);
  const p=qpBgLoadDepth(i);
  _qpBgDepthCache.set(i,p);
  return p;
}
function qpBgTextureFromImage(url){
  return new Promise(resolve=>{
    const img=new Image();
    img.onload=()=>{
      try{
        const cv=document.createElement('canvas');
        cv.width=QP_BG_TEX_W;cv.height=QP_BG_TEX_H;
        cv.getContext('2d').drawImage(img,0,0,QP_BG_TEX_W,QP_BG_TEX_H);
        resolve(PIXI.Texture.from(cv));
      }catch(e){ resolve(PIXI.Texture.from(url)); }
    };
    img.onerror=()=>{ try{ resolve(PIXI.Texture.from(url)); }catch(e){ resolve(null); } };
    img.src=url;
  });
}
function qpBgLoadTexture(i){
  const url='/background/'+i+'.webp';
  if(typeof createImageBitmap!=='function')return qpBgTextureFromImage(url);
  return fetch(url).then(r=>{
    if(!r.ok)throw new Error('HTTP '+r.status);
    return r.blob();
  }).then(blob=>createImageBitmap(blob,{resizeWidth:QP_BG_TEX_W,resizeHeight:QP_BG_TEX_H,resizeQuality:'high'})
    .then(bmp=>PIXI.Texture.from(bmp)))
    .catch(()=>qpBgTextureFromImage(url));
}
function qpBgTexture(i){
  if(_qpBgTexCache.has(i))return _qpBgTexCache.get(i);
  const p=qpBgLoadTexture(i);
  _qpBgTexCache.set(i,p);
  return p;
}
function qpBgPreload(){
  for(let i=1;i<=QP_BG_IMG_COUNT;i++)qpBgTexture(i);
}
function qpBgStripMap(m,W,H){
  const imgH=Math.max(H||0,(W||0)*(QP_BG_IMG_H/QP_BG_IMG_W));
  const stripH=imgH*QP_BG_IMG_COUNT;
  const camMax=Math.max(0,stripH-(H||0));
  const clamped=Math.max(1,Math.min(QP_BG_TOP_M,m||1));
  const camY=(1-(clamped-1)/(QP_BG_TOP_M-1))*camMax;
  const imgAlpha=Math.max(0,Math.min(1,1-((m||1)-QP_BG_TOP_M)/QP_BG_FADE_M));
  return {imgH,stripH,camY,imgAlpha,starAlpha:1-imgAlpha};
}
function qpBgImagesInit(host){
  if(!host||!host.bgLayer||host._qpBgImgLayer)return;
  const layer=new PIXI.Container();
  host.bgLayer.addChild(layer);
  host._qpBgImgLayer=layer;
  host._qpBgImgSprites=[];
  for(let i=1;i<=QP_BG_IMG_COUNT;i++){
    const sp=new PIXI.Sprite(PIXI.Texture.EMPTY);
    sp.anchor.set(0,0);sp.visible=false;
    layer.addChild(sp);
    host._qpBgImgSprites.push(sp);
    qpBgTexture(i).then(tex=>{
      if(tex&&!sp.destroyed){sp.texture=tex;sp._qpHasTex=true;}
    });
    // 各スプライトは ./background/N.webp に対応する ./depth/N.png を深度マップとして使う
    // 設定がオフの間はロードしない（オンにした時点で遅延ロード）
    const filter=qpGetDepthFilter(null);
    sp.filters=[];
    if(!host._qpBgDepthFilters)host._qpBgDepthFilters=[];
    host._qpBgDepthFilters[i-1]={filter,loaded:false,strip:i};
    sp._qpDepthOn=false;
  }
  layer.alpha=0;
}
function qpBgImagesUpdate(host, renderer){
  const layer=host._qpBgImgLayer,sprites=host._qpBgImgSprites;
  if(!layer||!sprites||!sprites.length)return {imgAlpha:0,starAlpha:1,imgH:0,stripH:0,camY:0};
  const m=(typeof qpMyDisplayM==='number')?qpMyDisplayM:(qpMyLastServerM||0);
  const map=qpBgStripMap(m,host.W,host.H);
  const filters=host._qpBgDepthFilters||[];
  const speed = typeof qpStarSpeed==='number' ? qpStarSpeed : 0;
  const scrollPx = Math.min(40, speed*2);
  for(let i=0;i<sprites.length;i++){
    const sp=sprites[i];
    const tw=(sp.texture&&sp.texture.width>1)?sp.texture.width:QP_BG_TEX_W;
    const th=(sp.texture&&sp.texture.height>1)?sp.texture.height:QP_BG_TEX_H;
    const dy=(sprites.length-1-i)*map.imgH;
    sp.x=0;sp.y=dy;
    sp.scale.set((host.W||0)/tw,map.imgH/th);
    // 画面外に出ているスプライトは描画しない（フィルタの負荷も減る）
    const top=dy-map.camY, bottom=top+map.imgH;
    const onScreen=(bottom>0&&top<(host.H||0));
    sp.visible=!!sp._qpHasTex&&onScreen;
    const fEntry=filters[i];
    if(!fEntry)continue;
    // 深度背景は設定でオンのときのみ有効（デフォルトオフ）。オン時に遅延ロード
    const wantDepth=!!settings.qpDepthBg;
    const f=fEntry.filter||fEntry;
    const hasDepth=!!(sp.filters&&sp.filters.length);
    if(wantDepth&&!hasDepth&&sp._qpHasTex){
      if(!fEntry.loaded&&!fEntry.loading){
        fEntry.loading=true;
        qpBgDepth(fEntry.strip||i).then(dtex=>{
          if(dtex&&!sp.destroyed){
            f.uniforms.uDepthSampler=dtex;
            fEntry.loaded=true;
            console.log('[QP BG] depth filter ready for background/'+(fEntry.strip||i)+'.webp');
          }
        });
      }
      if(fEntry.loaded)sp.filters=[f];
      else sp.filters=[f]; // ロード中も中性深度で有効化
    }else if(!wantDepth&&hasDepth){
      sp.filters=null;
    }
    if(!wantDepth)continue;
    // フィルタ領域（可視部分）のローカルv範囲
    const v0=Math.max(0,map.camY-dy);
    const v1=Math.min(map.imgH,map.camY+(host.H||0)-dy);
    const visH=Math.max(1,v1-v0);
    f.uniforms.uAreaSize={x:(host.W||0),y:visH};
    f.uniforms.uVRange={x:v0/map.imgH,y:visH/map.imgH};
    // 仮想ポインタ: 画像ごとに上(-1.0)→下(+1.0)へ動く（画像が変われば上に戻って繰り返す）。
    // 横方向はマウス追従（原点ドラッグ差分、lerp、クランプ4倍）
    const prog=Math.max(0,Math.min(1,((dy+map.imgH)-(map.camY+(host.H||0)))/Math.max(1,map.imgH-(host.H||0))));
    const sweepY=-1.0+prog*2.0;
    const cur=qpDepthCursorUpdate();
    f.uniforms.uPlayer={x:cur.x,y:sweepY};
    f.uniforms.uScroll=scrollPx;
  }
  layer.y = -map.camY;
  layer.alpha=map.imgAlpha;
  layer.visible=map.imgAlpha>0.001;
  return map;
}
// QP背景レイヤ（星Graphics + 湯気プール）を host に用意する
function qpBgStarsInit(host){
  host.bgLayer=new PIXI.Container();
  host.root.addChild(host.bgLayer);
  qpBgImagesInit(host);
  host._qpBgStarsG=new PIXI.Graphics();host.bgLayer.addChild(host._qpBgStarsG);
  host._qpBgStars=[];
  const n=settings.quality==='minimum'?110:settings.quality==='low'?220:400;
  for(let i=0;i<n;i++){
    host._qpBgStars.push({
      x:Math.random()*host.W,y:Math.random()*host.H,
      z:0.15+Math.random()*0.85,s:Math.random()<0.12?1.05:0.55,
      tw:Math.random()*Math.PI*2,col:[0x00f5ff,0xffbe0b,0xff8ab4,0xffffff][i%4]
    });
  }
  host._qpSteamTex=qpSteamTextureMake();
  host._qpRiseParticles=[];
  host._qpSteamPool=[];
  host._qpRiseAcc=0;
}
// ── 白い薄い綿が上から降ってくる（全高度帯で表示・加速度の影響を受ける）──
// optStarSprites の有無に関係なく呼ばれるよう独立関数化
function qpCottonUpdateFor(host,dt,move){
  if(!host._qpCottonTex){ host._qpCottonTex=qpCottonTextureMake(); host._qpCottonParticles=[]; host._qpCottonPool=[]; host._qpCottonAcc=0; }
  const _fxC=fxVal('cotton');
  if(_fxC<=0){host._qpCottonAcc=0;}
  else host._qpCottonAcc+=dt*_fxC;
  const COTTON_SPAWN=Math.floor(160/1.5); // 量はさらに半分（間隔を2倍に）
  while(host._qpCottonAcc>COTTON_SPAWN){
    host._qpCottonAcc-=COTTON_SPAWN;
    if(host._qpCottonParticles.length>48)break;
    let sp=host._qpCottonPool&&host._qpCottonPool.pop();
    if(!sp){ sp=new PIXI.Sprite(host._qpCottonTex); sp.anchor.set(0.5); }
    sp.visible=true;
    host.bgLayer.addChild(sp);
    host._qpCottonParticles.push({
      sp,x:Math.random()*host.W,y:-70-Math.random()*60,
      spd:22+Math.random()*34,
      drift:(Math.random()*2-1)*0.05, // 荒めの横揺れ
      base:120+Math.random()*160, // 綿のサイズ2倍
      rot:(Math.random()*2-1)*0.9,
      rotV:(Math.random()*2-1)*0.0012,
      wob:Math.random()*Math.PI*2,
      a:0.10+Math.random()*0.09 // 薄め
    });
  }
  const parts=host._qpCottonParticles;
  for(let i=parts.length-1;i>=0;i--){
    const p=parts[i];
    // 自身の落下速度＋背景の流れ（クライム速度＝加速度の影響）
    p.y+=(p.spd)*(dt/1000)+move*2.75; // 加速度の影響5倍
    p.wob+=dt*0.005;
    p.x+=p.drift*dt+Math.sin(p.wob)*0.05*dt*0.06;
    p.rot+=p.rotV*dt;
    if(p.y>host.H+90){ p.sp.visible=false; if(host._qpCottonPool)host._qpCottonPool.push(p.sp); parts.splice(i,1); continue; }
    p.sp.x=p.x;p.sp.y=p.y;p.sp.rotation=p.rot;
    p.sp.alpha=p.a; // starAlphaに連動させず全高度帯で表示
    p.sp.scale.set(p.base/128);
  }
}
// プレイ中の背景の星（クライム速度に応じて流れる）GameRenderer._qpBgStarsUpdate と同一
function qpBgStarsUpdateFor(host,dt,renderer){
  const bgmap=qpBgImagesUpdate(host,renderer);
  const g=host._qpBgStarsG; if(!g)return;
  g.clear();
  const starAlpha=bgmap?bgmap.starAlpha:1;
  const stars=host._qpBgStars||[];
  // 軽量化(optStarSprites): 星を個別スプライトで描画（Graphics毎フレーム再描画を回避）。エラー時は自動で旧方式へ
  if(settings.optStarSprites){ try{
    if(!host._qpStarSprites){
      host._qpStarSprites=[];
      const _starTex=fxTexture('circle');
      for(const st of stars){
        const sp=new PIXI.Sprite(_starTex);
        sp.anchor.set(0.5);
        sp.tint=st.col;
        const _ss=Math.max(0.4,st.s);sp.width=_ss*2;sp.height=_ss*2;
        host.bgLayer.addChild(sp);
        host._qpStarSprites.push(sp);
      }
    }
    if(host._qpBgStarsG&&!host._qpStarsGCleared){host._qpBgStarsG.clear();host._qpStarsGCleared=true;} // 旧Graphicsの残像を消す（初回のみ）
    for(let i=0;i<stars.length;i++){
      const st=stars[i],sp=host._qpStarSprites[i];
      if(!sp)continue;
      const a=(Math.max(0.08,0.3+0.3*Math.sin(st.tw)+0.2*st.z)*starAlpha)*fxVal('stars');
      sp.x=st.x;sp.y=st.y;sp.alpha=Math.max(0,a);
    }
    qpStarSpeed+=(_qpStarSpeedTgt-qpStarSpeed)*(1-Math.exp(-dt/160));
    const flow2=_qpDropFlowStep();
    const dropOn2=_qpDropMode;
    _qpStarFlow+=((dropOn2?flow2:0)-_qpStarFlow)*(1-Math.exp(-dt/200));
    const vel2=dropOn2?(15*_qpStarFlow):(3+qpStarSpeed*65); // スプライト側も本体と同じ速度式（TDZ修正）
    const move2=vel2*(dt/1000);
    for(const s2 of stars){
      s2.y+=move2*s2.z + qpStarDrop*(dt/1000);
      if(vel2<0){ if(s2.y<-4){s2.y=host.H+4;s2.x=Math.random()*host.W;} }
      else if(vel2>0&&s2.y>host.H+4){s2.y=-4;s2.x=Math.random()*host.W;}
      s2.tw+=dt*0.0018;
    }
    if(stars.length)qpStarDrop*=Math.exp(-dt/4000);
    // 白い綿は星スプライト方式でも更新する（旧実装ではここでreturnして描画されていなかった）
    qpCottonUpdateFor(host,dt,move2);
    qpLeaderFxUpdateFor(host,dt);
    return bgmap;
    }catch(e){ console.error('[STARS]', e&&(e.stack||e.message||e)); settings.optStarSprites=false; if(host._qpStarSprites)host._qpStarSprites.forEach(s2=>{try{s2.visible=false;}catch(e2){}}); host._qpStarSprites=null; }
  }
  qpStarSpeed+=(_qpStarSpeedTgt-qpStarSpeed)*(1-Math.exp(-dt/160));
  const flow=_qpDropFlowStep();
  const dropOn=_qpDropMode;
  // 流れを符号付きで平滑化（+で下方向）。drop mode の上昇⇔降下の反転をなめらかにする
  _qpStarFlow+=((dropOn?flow:0)-_qpStarFlow)*(1-Math.exp(-dt/200));
  const vel=dropOn?(15*_qpStarFlow):(3+qpStarSpeed*65); // 星はm加速度に合わせた流れ
  const move=vel*(dt/1000);
  const bw=_qpMainBW(host), bh=_qpMainBH(host);
  const cx=_qpMainCenterX(host);
  const below=host.mainBY+bh;
  for(const s of stars){
    s.y+=move*s.z + qpStarDrop*(dt/1000);
    if(vel<0){ if(s.y<-4){s.y=host.H+4;s.x=Math.random()*host.W;} }
    else if(vel>0&&s.y>host.H+4){s.y=-4;s.x=Math.random()*host.W;}
    s.tw+=dt*0.0018;
    if(starAlpha>0.01){
      const a=(Math.max(0.08,0.3+0.3*Math.sin(s.tw)+0.2*s.z)*starAlpha)*fxVal('stars');
      if(a>0.005){g.beginFill(s.col,a);g.drawCircle(s.x,s.y,Math.max(0.4,s.s));g.endFill();}
    }
  }
  if(stars.length)qpStarDrop*=Math.exp(-dt/4000);
  if(stars.length){
    g.beginFill(0x0a0f1e,0.6);
    g.drawRect(cx-bw/2-20,below-2,bw+40,4);
    g.endFill();
  }
  // ── 白い薄い綿が上から降ってくる（全高度帯で表示・加速度の影響を受ける） ──
  qpCottonUpdateFor(host,dt,move);
}
function qpRecycleSteamFor(host,p){
  try{ if(p.sp&&p.sp.parent)p.sp.parent.removeChild(p.sp); }catch(e){}
  if(host._qpSteamPool)host._qpSteamPool.push(p.sp);
}
// 盤面下から流れる「湯気」。GameRenderer._qpRiseUpdate と同一
function qpRiseUpdateFor(host,dt){
  if(!host._qpSteamTex)return;
  const bw=_qpMainBW(host), bh=_qpMainBH(host);
  const cx=_qpMainCenterX(host);
  const below=host.mainBY+bh;
  host._qpRiseAcc=(host._qpRiseAcc||0)+dt;
  const halfW=bw/2;
  const flow=_qpDropFlowStep();
  const dropOn=_qpDropMode;
  if(flow!==0)_qpFlowDir=Math.sign(flow);
  // 湯気も背景（星）と同じ向きへ流す: 降下(flow<0)→上へ, 上昇(flow>0)/通常→下へ
  const sflow=dropOn?_qpStarFlow:0;
  const dir=dropOn?(sflow>0.02?1:(sflow<-0.02?-1:_qpFlowDir)):1;
  // 湯気の強さはクライム速度(レベル)と白い数字(クリアゲインのブースト)で決める
  const cs=Math.min(1, 0.25+Math.min(0.45,(_qpSteamBoost||0)*0.35)+Math.min(0.3,((typeof qpMyLevel!=='undefined'?qpMyLevel:1)-1)*0.06));
  if(_qpSteamBoost>0.001)_qpSteamBoost*=Math.exp(-dt/900);
  else _qpSteamBoost=0;
  const sb=_qpSteamBoost||0;
  const spawnMs=300-cs*280;
  const _qlv=(typeof qpMyLevel!=='undefined')?qpMyLevel:1;
  if(_qlv!==_qpSteamColLv){_qpSteamColLv=_qlv;_qpSteamColVal=parseInt(((typeof qpLevelColor2==='function'&&qpLevelColor2(_qlv))||'#06d6a0').slice(1),16)||0x06d6a0;}
  const col=_qpSteamColVal;
  // 現在の流れが上向き（降下中）か。既存の粒子もこの向きに追従させる
  const rising=dropOn&&dir<0;
  const upSpeed=0.12+cs*1.35; // climb speedの影響3倍
  if(host._qpRiseAcc>spawnMs){
    host._qpRiseAcc=0;
    if(fxRate()<=0){host._qpRiseAcc=0;}
    const baseN=2;
    const _fxSt=fxVal('steam');
    if(_fxSt<=0){host._qpRiseAcc=0;}
    else{
    // climb speed が速いほど一度に湧く量も増やす（最小速度では 0.4秒に2個ほど）
    // 発生量は従来の1/2
    const n=Math.round((baseN+2+Math.round(cs*(settings.quality==='minimum'?10:20)))*fxRate()*Math.min(1.5,_fxSt)*1.5); // 発生量1.5倍
    // 湯気の同時数キャップ（超過分は生成をスキップ）
    const room=Math.max(0,64-(host._qpRiseParticles?host._qpRiseParticles.length:0));
    const n2=Math.min(n,room);
    for(let k=0;k<n2;k++){
      let sp=host._qpSteamPool&&host._qpSteamPool.pop();
      if(!sp){sp=new PIXI.Sprite(host._qpSteamTex);sp.anchor.set(0.5);sp.blendMode=PIXI.BLEND_MODES.ADD;}
      sp.blendMode=PIXI.BLEND_MODES.ADD; // 湯気を少し光らせる
      host.bgLayer.addChild(sp);
      const spd=(0.06+Math.random()*0.09)*(0.5+cs*5.1)*(1+sb*0.9); // climb speedの影響3倍
      const jet=0.03+Math.random()*0.04;
      host._qpRiseParticles.push({
        sp,
        age:0,
        x:cx+(Math.random()*2-1)*halfW*0.95*0.85*1.5,
        // 盤面の下（下端）から出し、流れの向き（dir: +1=下, -1=上）へ流す（m表示の位置より20px上）
        y:below+1+Math.random()*6-20,
        vx:(Math.random()*2-1)*0.03*(0.8+cs*0.6),
        vy:rising?jet:spd*dir,
        downV:spd,
        rising, jetAge:0, jet, upSpeed,
        riseA:rising?((jet+upSpeed)/380):0,
        life:1,
        rot:Math.random()*Math.PI*2,
        rotV:(Math.random()*2-1)*0.00025,
        base:58+Math.random()*43
      });
    }
    }
  }
  const parts=host._qpRiseParticles;
  // 流れの向きが変わったら既存の湯気も即座に追従させる
  //  - 上昇→降下: 下向きに流れていた湯気も上昇に転じる
  //  - 降下→上昇: 上昇中の湯気も即座に下向きへ（ライン送信時の遅延をなくす）
  for(let i=0;i<parts.length;i++){
    const p=parts[i];
    if(rising&&!p.rising){
      p.rising=true;
      p.jet=Math.max(0.02,p.vy);
      p.jetAge=120;
      p.upSpeed=upSpeed;
      p.riseA=(p.jet+upSpeed)/380;
      p.life=1;
    }else if(!rising&&p.rising){
      p.rising=false;
      p.life=1;
      p.vy=p.downV||0.1;
    }
  }
  for(let i=parts.length-1;i>=0;i--){
    const p=parts[i];
    if(p.rising){
      p.jetAge+=dt;
      // 最初は下向き噴射、少し経つと上向きへ加速して上昇に転じる
      if(p.jetAge>120)p.vy=Math.max(-p.upSpeed,p.jet-p.riseA*(p.jetAge-120));
    }
    p.y+=p.vy*dt;
    p.x+=p.vx*dt;
    // m加速度の影響: 登りが速いほど湯気も下に置いていかれる（星・綿と同じ流れ）
    p.y+=(dropOn?(15*_qpStarFlow):(10+(qpStarSpeed||0)*300))*(dt/1000); // 湯気もm加速度に合わせる
    if(p.rising){
      // 上昇中は途中で消えず、画面外に出てから消える
      if(p.y<-26||p.y>host.H+26){qpRecycleSteamFor(host,p);parts.splice(i,1);continue;}
    }else{
      // 画面外に出てから消える（生存時間での消滅はしない）
      if(p.y<-26||p.y>host.H+26){qpRecycleSteamFor(host,p);parts.splice(i,1);continue;}
    }
    p.age=(p.age||0)+dt;
    p.rot+=p.rotV*dt;
    p.sp.x=p.x;p.sp.y=p.y;
    p.sp.tint=col;
    let a=p.rising?0.6:Math.min(1,p.life)*0.6;
    a*=Math.min(1,(p.age||0)/140); // 出現時に短いフェードイン
    // 画面端でのフェードアウトは廃止。画面外に出てから即消える
    p.sp.alpha=a;
    p.sp.rotation=p.rot;
    p.sp.scale.set(p.base/64);
  }
  if(parts.length>560){
    // 上昇中の湯気は画面外に出るまで消さない。それ以外の古いものから間引く
    for(let i=0;i<parts.length&&parts.length>560;){
      const p=parts[i];
      if(p.rising&&p.y>-26&&p.y<host.H+26){i++;continue;}
      qpRecycleSteamFor(host,p);parts.splice(i,1);
    }
  }
  // LEADER演出（m100突破の炎・煙パーティクル）
  qpLeaderFxUpdateFor(host,dt);
}

function qpLeaderFxUpdateFor(host,dt){
  const now=performance.now();
  const active=now<_qpLeaderUntil;
  if(!host._qpLeaderInit){
    // 細粒テクスチャ（盤面の裏=bgLayerへ出す）
    host._qpLeaderTex=qpFineGrainTextureMake();
    host._qpLeaderParticles=[]; host._qpLeaderPool=[]; host._qpLeaderAcc=0;
    host._qpLeaderInit=true;
  }
  if(!active&&!(host._qpLeaderParticles&&host._qpLeaderParticles.length))return;
  const dropOn=typeof _qpDropMode!=='undefined'&&_qpDropMode;
  const bw=_qpMainBW(host),bh=_qpMainBH(host);
  const cx=_qpMainCenterX(host),bx=cx-bw/2,by=host.mainBY||0,below=by+bh;
  const ccx=bx+bw/2, ccy=by+bh/2;
  // 10秒間はずっと出続ける（基本レート固定・強度半分）
  // 最初の1秒のみ通常量、以降は半分の量。個別FX倍率を掛ける（0で放出停止）
  const _fxL=fxVal('leaderFire');
  const rateMul=_fxL<=0?0:(((now-(_qpLeaderStart||now))<1000?2.6:1.3)*_fxL);
  host._qpLeaderAcc=(host._qpLeaderAcc||0)+dt*rateMul;
  const SPAWN_MS=14;
  while(active&&host._qpLeaderAcc>SPAWN_MS){
    host._qpLeaderAcc-=SPAWN_MS;
    if(host._qpLeaderParticles.length>96)break;
    // 盤面の枠から四方向へ噴射（下・上・左・右の辺から外向き）
    const side=Math.floor(Math.random()*4);
    let x,y,vx0,vy0;
    const jet=(0.22+Math.random()*0.26)*0.7; // 噴射速度0.7倍
    if(side===0){ x=bx+Math.random()*bw; y=below; vx0=(Math.random()*2-1)*0.03; vy0=jet; }
    else if(side===1){ x=bx+Math.random()*bw; y=by; vx0=(Math.random()*2-1)*0.03; vy0=-jet; }
    else if(side===2){ x=bx; y=by+Math.random()*bh; vx0=-jet; vy0=(Math.random()*2-1)*0.03; }
    else { x=bx+bw; y=by+Math.random()*bh; vx0=jet; vy0=(Math.random()*2-1)*0.03; }
    let sp=host._qpLeaderPool&&host._qpLeaderPool.pop();
    if(!sp){ sp=new PIXI.Sprite(host._qpLeaderTex); sp.anchor.set(0.5); sp.blendMode=PIXI.BLEND_MODES.ADD; }
    sp.blendMode=PIXI.BLEND_MODES.ADD; // 炎を少し光らせる
    sp.visible=true; // プール再利用時は必ず可視化（初回以降も放出され続ける）
    host.bgLayer.addChild(sp);
    host._qpLeaderParticles.push({
      sp,x,y,
      vx:vx0,
      vy:vy0,
      life:1,
      decay:1/1100,
      damp:1/520, // 噴出後の減速
      base:(9+Math.random()*17)*1.5, // 粒子の大きさ1.5倍
      rot:(Math.random()*2-1)*0.5,
      rotV:(Math.random()*2-1)*0.001,
      wob:Math.random()*Math.PI*2
    });
  }
  const parts=host._qpLeaderParticles;
  for(let i=parts.length-1;i>=0;i--){
    const p=parts[i];
    p.life-=p.decay*dt;
    if(p.life<=0){ p.sp.visible=false; if(host._qpLeaderPool)host._qpLeaderPool.push(p.sp); parts.splice(i,1); continue; }
    p.wob+=dt*0.004;
    // 噴出減速: 初速に比べて徐々に遅くなる
    const dmp=Math.exp(-p.damp*dt);
    p.vx*=dmp; p.vy=p.vy*dmp+0.012*(1-dmp); // 減速しつつわずかに上昇へ
    p.x+=(p.vx+Math.sin(p.wob)*0.02)*dt;
    p.y+=p.vy*dt;
    // m加速度の影響: 登りが速いほど噴き出した湯気が下に置いていかれる（背景の星と同じ流れ）
    const flow=dropOn?(15*_qpStarFlow):(10+(qpStarSpeed||0)*300); // 炎もm加速度に合わせる
    p.y+=flow*(dt/1000);
    p.rot+=p.rotV*dt;
    p.sp.x=p.x;p.sp.y=p.y;p.sp.rotation=p.rot;
    // 黄→オレンジ→赤へ色が変わる細かい粒（湯気の柔らかさ）
    const t=1-p.life;
    const gC=Math.round(226-160*t), bC=Math.round(60-30*t);
    p.sp.tint=(255<<16)|(gC<<8)|bC;
    p.sp.alpha=Math.min(0.7,p.life*0.85);
    p.sp.scale.set((p.base/32)*(0.6+0.5*(1-p.life)));
  }
}

// ── リーダーボード ──────────────────────────────────────────────
function qpMissionLabel(st){
  if(!st||!st.mission)return '';
  const m=st.mission;
  return `   |   ミッションLv.${m.level||1} ${m.goal||''} (${m.progress||''})`;
}
function qpMissionPanelSync(){
  // 右上のタスク表示は廃止（復活ミッションは相手の盤面のチェーン、自分の分はHUD行に表示）
  let el=document.getElementById('qp-mission-panel');
  if(el&&el.style.display!=='none')el.style.display='none';
  return;
  if(!el){
    el=document.createElement('div');el.id='qp-mission-panel';
    el.style.cssText='position:fixed;top:76px;right:16px;z-index:70;display:none;flex-direction:column;gap:0.25rem;max-width:min(340px,80vw);padding:0.55rem 0.8rem;border:1px solid rgba(255,46,99,0.55);border-radius:10px;background:rgba(10,12,28,0.88);box-shadow:0 0 24px rgba(255,46,99,0.22);pointer-events:none;font-family:Orbitron,"Share Tech Mono",monospace;';
    document.body.appendChild(el);
    const title=document.createElement('div');title.id='qp-mission-panel-title';title.style.cssText='color:#ff2e63;font-size:0.62rem;font-weight:900;letter-spacing:0.16em';title.textContent='🎯 MISSION';el.appendChild(title);
    const text=document.createElement('div');text.id='qp-mission-panel-text';text.style.cssText='color:#ffd6e9;font-size:0.72rem;white-space:pre-line;line-height:1.45';el.appendChild(text);
  }
  const myMission=qpMyMission;
  const partnerId=qpDuoPartnerId;
  const partner=partnerId&&qpPlayerMap[partnerId];
  const partnerMission=partner?partner.mission:null;
  const isPartnerDead=partner&&!partner.alive;
  const selfDead=!!(qpPlayerMap[socket.id]&&!qpPlayerMap[socket.id].alive);
  if(!myMission && !partnerMission){el.style.display='none';return;}
  const text=el.querySelector('#qp-mission-panel-text');
  // 盤面上のチェーン表示（qpMissionChainSync）と同じミッションはパネルに2重表示しない
  const chainActive=!!(typeof renderer!=='undefined'&&renderer&&quickPlayMode);
  const myHasSlots=!!(myMission&&Array.isArray(myMission.slots)&&myMission.slots.length);
  const pHasSlots=!!(partnerMission&&Array.isArray(partnerMission.slots)&&partnerMission.slots.length);
  const chainSelfShowsPartnerMission=selfDead&&pHasSlots&&chainActive;
  const chainPartnerShowsMyMission=isPartnerDead&&myHasSlots&&chainActive;
  const sections=[];
  if(myMission && !selfDead && !chainPartnerShowsMyMission)sections.push({label:'YOU',m:myMission});
  // 死亡時は相方が持つ復活用ミッションを表示（盤面チェーン非表示時のみ）
  if(partnerMission && selfDead && !chainSelfShowsPartnerMission)sections.push({label:'PARTNER',m:partnerMission});
  if(sections.length===0){el.style.display='none';return;}
  const sig=sections.map(({label,m})=>`${label}|${m.level||1}|${m.progress||''}|${m.completed?'1':'0'}|${(m.slots||[]).map(s=>`${s.id}:${s.done?1:0}`).join(',')}|${m.goal||''}`).join('||');
  if(text&&text.__sig!==sig){
    text.__sig=sig;
    text.textContent='';
    sections.forEach(({label,m},idx)=>{
      if(idx>0){const sep=document.createElement('div');sep.textContent='---';text.appendChild(sep);}
      const header=document.createElement('div');
      header.textContent=`${label} Lv.${m.level||1}  ${m.progress||''}${m.completed?'  ✅達成':''}`;
      text.appendChild(header);
      if(Array.isArray(m.slots)&&m.slots.length){
        m.slots.forEach(s=>{
          const row=document.createElement('div');
          row.className='qp-mission-row';
          if(s.id)row.dataset.missionSlot=s.id;
          row.textContent=`${s.done?'✅':'□'} ${s.rank||''} ${s.text||''}`;
          text.appendChild(row);
        });
      }else{
        const row=document.createElement('div');row.textContent=`${m.goal||''}`;text.appendChild(row);
      }
    });
  }
  el.style.display='flex';
}
function qpMissionFlash(index,mission,color){
  const src=mission||qpMyMission;
  const slot=src&&src.slots&&src.slots[index];
  if(!slot||!slot.id||typeof document==='undefined')return;
  const sels=[`.qp-mission-row[data-mission-slot="${slot.id}"]`,`.qp-chain-line[data-mission-slot="${slot.id}"]`];
  const hud=document.getElementById('qp-hud-mission');
  if(hud&&hud.dataset.missionSlot===slot.id)sels.push('#qp-hud-mission');
  const nodes=[];
  sels.forEach(sel=>document.querySelectorAll(sel).forEach(n=>nodes.push(n)));
  const cls=color==='red'?'qp-mission-flash-r':'qp-mission-flash-y';
  nodes.forEach(node=>{
    node.classList.remove('qp-mission-flash-y');
    node.classList.remove('qp-mission-flash-r');
    void node.offsetWidth;
    node.classList.add(cls);
    setTimeout(()=>node.classList.remove(cls),340);
  });
}
function qpMissionChainSync(){
  const pc=document.getElementById('pixi-container');
  const hide=(key)=>{const el=document.getElementById('qp-mission-chain-'+key);if(el)el.style.display='none';};
  if(!pc||!renderer||!quickPlayMode){hide('self');hide('partner');return;}
  const sc=renderer._uiScale||1;
  const selfRect={x:renderer.mainBX||0,y:renderer.mainBY||0,w:renderer.mainBW||BOARD_W*sc,h:renderer.mainBH||BOARD_H*sc};
  const partnerIds=[qpDuoPartnerId,renderer._duoPartnerId,renderer._duoCompId].filter(Boolean);
  let pd=null;
  for(const pid of partnerIds){if(renderer.opBoardData&&renderer.opBoardData[pid]){pd=renderer.opBoardData[pid];break;}}
  let partnerRect=null;
  if(pd&&pd.cont){
    const psc=pd.cont.scale.x||1;
    partnerRect={x:pd.cont.x,y:pd.cont.y,w:(pd.boardW||BOARD_W)*psc,h:(pd.boardH||BOARD_H)*psc};
  } else if(renderer._featRX!==undefined){
    partnerRect={x:renderer._featRX,y:renderer._featBY,w:BOARD_W*sc,h:BOARD_H*sc};
  }
  const myState=qpPlayerMap[socket.id];
  const partnerState=qpDuoPartnerId?qpPlayerMap[qpDuoPartnerId]:null;
  const myMission=myState&&myState.mission;
  const partnerMission=partnerState&&partnerState.mission;
  const selfDead=!!(myState&&!myState.alive);
  const partnerDead=!!(partnerState&&!partnerState.alive);
  const entries=[
    {key:'self',st:myState,mission:selfDead?partnerMission:myMission,rect:selfRect},
    {key:'partner',st:partnerState,mission:partnerDead?myMission:null,rect:partnerRect}
  ];
  // チェーン表示状態（HUD行・パネルの重複防止に使用）
  _qpChainShowingPartner=!!(partnerState&&!partnerState.alive&&myMission&&Array.isArray(myMission.slots)&&myMission.slots.length);
  _qpChainShowingSelf=!!(myState&&!myState.alive&&partnerMission&&Array.isArray(partnerMission.slots)&&partnerMission.slots.length);
  let shownSelf=false,shownPartner=false;
  for(const entry of entries){
    const m=entry.mission;
    const slots=m&&Array.isArray(m.slots)?m.slots:null;
    if(!entry.st||entry.st.alive||!slots||!slots.length||!entry.rect){hide(entry.key);continue;}
    if(entry.key==='self')shownSelf=true;else shownPartner=true;
    const id='qp-mission-chain-'+entry.key;
    let el=document.getElementById(id);
    if(!el){
      el=document.createElement('div');el.id=id;el.className='qp-mission-chain-overlay';pc.appendChild(el);
    }
    if(el.parentNode!==pc)pc.appendChild(el);
    el.style.left=Math.round(entry.rect.x)+'px';
    el.style.top=Math.round(entry.rect.y)+'px';
    el.style.width=Math.round(entry.rect.w)+'px';
    el.style.height=Math.round(entry.rect.h)+'px';
    el.style.fontSize=Math.max(10,Math.min(18,entry.rect.w/11))+'px';
    const sig=slots.map(s=>`${s.done?1:0}:${s.text||''}`).join('|');
    if(el.__sig!==sig){
      el.textContent='';
      for(let i=0;i<slots.length;i++){
        const s=slots[i];
        const line=document.createElement('div');line.className='qp-chain-line';
        if(s.id)line.dataset.missionSlot=s.id;
        const icon=document.createElement('span');
        icon.className='qp-chain-icon'+(s.done?' broken':'');
        icon.textContent=s.done?'⛓️‍💥':'⛓';
        const txt=document.createElement('span');txt.textContent=s.text||'';
        line.appendChild(icon);line.appendChild(txt);el.appendChild(line);
      }
      el.__done=slots.map(s=>!!s.done);
      el.__sig=sig;
    }
    el.style.display='flex';
  }
  _qpChainShowingSelf=shownSelf;
  _qpChainShowingPartner=shownPartner;
}
let qpMissionRuntime=null;
let _qpChainShowingPartner=false;
let _qpChainShowingSelf=false;
let _qpMissionLastTick=0;
function qpResetMissionRuntime(){
  qpMissionRuntime=null;
  _qpMissionLastTick=0;
  const panel=document.getElementById('qp-mission-panel-text');
  if(panel)panel.__sig='';
}
function qpMissionGetDef(id){
  if(typeof MISSION_DEFS==='undefined'||!Array.isArray(MISSION_DEFS))return null;
  return MISSION_DEFS.find(d=>d.id===id)||null;
}
function qpMissionRuntimeFor(m){
  if(!m||!Array.isArray(m.slots)){qpMissionRuntime=null;return null;}
  const sig=`${m.level}|${m.slots.map(s=>s.id).join(',')}`;
  if(!qpMissionRuntime||qpMissionRuntime.sig!==sig){
    qpMissionRuntime={sig,slots:m.slots.map(s=>({n:0,done:!!s.done,set:[],last:null,time:0,flag:false}))};
  }
  m.slots.forEach((s,i)=>{
    const st=qpMissionRuntime.slots[i];if(!st)return;
    if(!!s.done!==!!st.done){
      if(!s.done){st.n=0;st.set=[];st.last=null;st.time=0;st.flag=false;}
      st.done=!!s.done;
    }
  });
  return qpMissionRuntime;
}
function qpMissionMarkDone(i,slot){
  const rt=qpMissionRuntimeFor(qpMyMission);if(!rt)return;
  const st=rt.slots[i];if(!st||st.done)return;
  st.done=true;
  if(qpMyMission&&qpMyMission.slots&&qpMyMission.slots[i])qpMyMission.slots[i].done=true;
  if(qpMyMission&&qpMyMission.slots){
    const done=qpMyMission.slots.filter(s=>s.done).length;
    qpMyMission.progress=`${done}/${qpMyMission.slots.length}`;
  }
  qpMissionPanelSync();
  qpMissionFlash(i,qpMyMission);
  socket.emit('qp_mission_done',{slot:i,id:slot.id});
}
function qpMissionApply(def,s,e){
  const t=def.target||1;
  const p=def.pieces||[];
  const spin=!!(e.spinType&&e.spinType!=='LOCK'&&e.spinType!=='NONE');
  const clear=e.type==='clear';
  const place=e.type==='place';
  const cnt=e.count||0;
  const firstClear=clear&&(e.ren||0)<=1;
  const noClearPlace=place&&(e.linesCleared||0)===0;
  const spinPieces=def.spinPieces||p;
  switch(def.kind){
    case 'combo': if(clear)s.n=Math.max(s.n,Math.min(t,e.ren||0));else if(noClearPlace)s.n=0; break;
    case 'clearSize': if(clear&&cnt===def.size)s.n++; break;
    case 'lines': if(clear)s.n+=cnt; break;
    case 'clearWithPiece': if(clear&&cnt===def.size&&p.includes(e.pieceType))s.n++; break;
    case 'linesWithHeldPiece': if(clear&&p.includes(e.holdPiece))s.n+=cnt; break;
    case 'hold': if(e.type==='hold')s.n++; break;
    case 'rotate': if(e.type==='rotate')s.n++; break;
    case 'consecutiveClearSize': if(clear)s.n=(cnt===def.size)?s.n+1:0;else if(noClearPlace)s.n=0; break;
    case 'spin': if(place&&spin)s.n++; break;
    case 'spinClear': if(clear&&spin&&spinPieces.includes(e.pieceType)&&cnt===def.size)s.n++; break;
    case 'spinClearPieces': if(place&&spin&&spinPieces.includes(e.pieceType))s.n++; break;
    case 'linesWithPiece': if(clear&&p.includes(e.pieceType)&&(!def.horizontal||(e.rotation||0)%2===0))s.n+=cnt; break;
    case 'attack': if(clear)s.n+=(e.attack||0); break;
    case 'place': if(place)s.n++; break;
    case 'placeConsecutive': if(place)s.n=p.includes(e.pieceType)?s.n+1:0; break;
    case 'placeCcwOnly': if(place)s.n=e.ccwOnly?s.n+1:0; break;
    case 'singleNoCombo': if(clear)s.n=(cnt===1&&firstClear)?s.n+1:0; break;
    case 'placeNoMoveRotate': if(place)s.n=(!e.moved&&!e.rotated)?s.n+1:0; break;
    case 'placeNoClear': if(place)s.n=(e.linesCleared||0)===0?s.n+1:0; break;
    case 'clearUpper': if(clear&&cnt===def.size&&(e.lockY||0)<HIDDEN+ROWS/2)s.n++; break;
    case 'clearSizeCombo': if(clear&&cnt===def.size&&(e.ren||0)>=def.minCombo)s.n++; break;
    case 'consecutiveClearPiece': if(clear)s.n=(cnt===def.size&&p.includes(e.pieceType))?s.n+1:0;else if(noClearPlace)s.n=0; break;
    case 'comboNoHold': {
      const ren=(typeof gameState!=='undefined'&&gameState)?gameState.ren:0;
      if(clear){
        if(firstClear)s.flag=false;
        if(!s.flag)s.n=Math.max(s.n,Math.min(t,e.ren||0));
      }else if(e.type==='hold'&&ren>0)s.flag=true;
      else if(noClearPlace){s.n=0;s.flag=false;}
      break;
    }
    case 'spinNoClear': if(place&&spin&&(e.linesCleared||0)===0)s.n++; break;
    case 'b2b': if(clear)s.n=Math.min(t,Math.max(0,e.b2bCount||0)); break;
    case 'quadDistinctColumns': if(clear&&cnt===4){if(!s.set.includes(e.lockX))s.set.push(e.lockX);s.n=s.set.length;} break;
    case 'holdConsecutive': if(e.type==='hold')s.n++; else if(place&&!e.holdUsed)s.n=0; break;
    case 'placeNoHold': if(place)s.n=e.holdUsed?0:s.n+1; break;
    case 'softDropHeldPlace': if(place)s.n=e.softDropHeld?s.n+1:0; break;
    case 'stackTopTime': if(e.type==='tick'){s.time=(e.topRow<=HIDDEN+2)?s.time+(e.dt||0):0;s.n=Math.floor(s.time);} break;
    case 'linesNoPieces': if(clear&&!p.includes(e.pieceType))s.n+=cnt; break;
    case 'spinMini': if(clear&&spin&&e.isMini)s.n++; break;
    case 'samePieceDoubles': if(clear){if(cnt===2){if(s.last===e.pieceType)s.n++;else{s.last=e.pieceType;s.n=1;}}else s.n=0;}else if(noClearPlace)s.n=0; break;
    case 'garbageSpin': if(clear&&spin&&p.includes(e.pieceType)&&(e.garbageCleared||0)>0)s.n=t; break;
    case 'placeColumn': if(place&&p.includes(e.pieceType)&&e.x===def.column)s.n++; break;
    case 'spinsInCombo': if(clear){if(firstClear)s.n=0;if(spin)s.n++;}else if(noClearPlace)s.n=0; break;
    case 'singleNoMoveRotate': if(clear&&cnt===1&&p.includes(e.pieceType)&&!e.moved&&!e.rotated)s.n=t; break;
    case 'placeNoDas': if(place)s.n=e.dasHeld?s.n+1:0; break;
    case 'spinDistinctPieces': if(clear&&spin&&!s.set.includes(e.pieceType)){s.set.push(e.pieceType);s.n=s.set.length;} break;
    case 'singlePure': if(clear)s.n=(cnt===1&&firstClear)?s.n+1:0; else if(e.type==='hold')s.n=0; break;
    case 'noGarbageTime': if(e.type==='tick'){s.time=(e.garbageLines||0)===0?s.time+(e.dt||0):0;s.n=Math.floor(s.time);} break;
    case 'noCancelTime': if(e.type==='tick'){s.time+=(e.dt||0);s.n=Math.floor(s.time);}else if(clear&&(e.cancelled||0)>0){s.time=0;s.n=0;} break;
    case 'tSpinUpDouble': if(clear&&spin&&e.pieceType==='T'&&cnt===2&&(e.rotation||0)===0)s.n=t; break;
    case 'clearNoMoveRotate': if(clear&&cnt===def.size&&p.includes(e.pieceType)&&!e.moved&&!e.rotated)s.n=t; break;
    case 'placeNoRotate': if(place)s.n=(p.includes(e.pieceType)&&!e.rotated)?s.n+1:0; break;
    case 'tSpinDoubleCombo': if(clear&&spin&&e.pieceType==='T'&&cnt===2)s.n=Math.max(s.n,Math.min(t,e.ren||0));else if(noClearPlace)s.n=0; break;
    case 'consecutiveSpinClear': if(clear)s.n=(spin&&p.includes(e.pieceType)&&cnt===def.size)?s.n+1:0;else if(noClearPlace)s.n=0; break;
    case 'colorClear': if(clear&&e.colorClear)s.n=t; break;
    case 'tSpinCentered': if(clear&&spin&&e.pieceType==='T'&&(cnt===2||cnt===3)&&(e.lockX===0||e.lockX===getGameCols()-1))s.n=t; break;
  }
  return (def.kind==='stackTopTime'||def.kind==='noGarbageTime'||def.kind==='noCancelTime')?s.time>=t:s.n>=t;
}
function qpMissionEvent(ev){
  if(typeof quickPlayMode==='undefined'||!quickPlayMode)return;
  const m=qpMyMission;if(!m||!Array.isArray(m.slots))return;
  const rt=qpMissionRuntimeFor(m);if(!rt)return;
  for(let i=0;i<m.slots.length;i++){
    const st=rt.slots[i];if(!st||st.done)continue;
    const def=qpMissionGetDef(m.slots[i].id);if(!def)continue;
    const beforeN=st.n,beforeTime=st.time;
    if(qpMissionApply(def,st,ev))qpMissionMarkDone(i,m.slots[i]);
    else if(def.kind!=='stackTopTime'&&def.kind!=='noGarbageTime'&&def.kind!=='noCancelTime'){
      if(st.n>beforeN||st.time>beforeTime)qpMissionFlash(i,m,'yellow');      // 進んだ: 黄色
      else if(st.n<beforeN||st.time<beforeTime)qpMissionFlash(i,m,'red');    // リセット: 赤色
    }
  }
}
function _qpMissionTick(){
  const now=performance.now();
  const dt=Math.min(0.1,Math.max(0,(_qpMissionLastTick?now-_qpMissionLastTick:0)/1000));
  _qpMissionLastTick=now;
  if(!dt||!gameState||!gameState.alive||!qpMyMission||!Array.isArray(qpMyMission.slots))return;
  const hasTimed=qpMyMission.slots.some(s=>{const d=qpMissionGetDef(s.id);return d&&(d.kind==='stackTopTime'||d.kind==='noGarbageTime'||d.kind==='noCancelTime');});
  if(!hasTimed)return;
  const b=gameState.board||[];
  let topRow=HIDDEN+ROWS,garbageLines=0;
  for(let r=0;r<b.length;r++){
    const row=b[r];if(!row)continue;
    if(row.some(c=>c==='G'||c==='R'))garbageLines++;
    if(topRow===HIDDEN+ROWS&&row.some(c=>c&&c!==0&&c!=='G'&&c!=='R'))topRow=r;
  }
  qpMissionEvent({type:'tick',dt,topRow,garbageLines});
}
function qpRenderLeaderboard(){
  qpMissionPanelSync();
  const el=document.getElementById('qp-leaderboard');if(!el)return;
  const list=qpPlayers||[];
  const countEl=document.getElementById('qp-count');
  if(countEl)countEl.textContent=list.length?`${list.length} players climbing`:'';
  if(!list.length){el.innerHTML='<div class="no-rooms" style="padding:1rem">Loading...</div>';return;}
  el.innerHTML=list.map((p,i)=>{
    const me=p.id===socket.id;
    const badge=p.targetedBy>0
      ?`<span class="qp-target-badge">▲ ×${p.targetedBy}</span>`
      :`<span class="qp-target-badge zero">▲ 0</span>`;
    return `<div class="qp-row ${me?'me':''} ${p.alive?'':'dead'}" data-id="${p.id}" onclick="qpSelect('${p.id}')">
      <div class="qp-rank">${i+1}</div>
      <div class="qp-m" style="color:${p.color||'#fff'}">${qpFmtM(p.m)}</div>
      <div class="qp-climb" style="color:${p.color||'#fff'}">Lv.${p.level||1}</div>
      <div class="qp-mission" title="${esc(p.mission?`Lv.${p.mission.level||1} ${p.mission.goal||''} ${p.mission.progress||''}`:'')}">${p.mission?`M${p.mission.level||1}`:''}</div>
      <div class="qp-name">${rankedMode&&p.rank?`[${esc(p.rank)}] `:''}${esc(p.name)}</div>
      ${badge}
    </div>`;
  }).join('');
}

// ── プレビュー（クリックしたプレイヤーの盤面を観戦） ────────────
function qpSelect(id){
  if(!qpPlayerMap[id])return;
  qpSelectedId=id;
  const nm=document.getElementById('qp-preview-name');
  const st=qpPlayerMap[id];
  if(nm)nm.textContent=(rankedMode&&st.rank?`[${st.rank}] `: '')+(st.name||'---')+'   |   m '+qpFmtM(st.m)+'   Lv.'+(st.level||1)+qpMissionLabel(st);
  qpDrawPreview(id);
}
function qpDrawPreview(id){
  const cv=document.getElementById('qp-preview-canvas');if(!cv)return;
  const ctx=cv.getContext('2d');
  const W=cv.width,H=cv.height;
  const d=qpBoards[id];
  ctx.fillStyle='#05070f';ctx.fillRect(0,0,W,H);
  if(!d||!d.board){
    ctx.fillStyle='rgba(255,255,255,0.25)';
    ctx.font='11px Share Tech Mono';ctx.textAlign='center';
    ctx.fillText('waiting for board data...',W/2,H/2);
    return;
  }
  const board=d.board;
  const rows=board.length;
  const visibleStart=Math.max(0,rows-20);
  const boardW=200;
  const cw=boardW/10;
  const ch=H/20;
  ctx.strokeStyle='rgba(255,255,255,0.04)';ctx.lineWidth=1;
  for(let x=0;x<=10;x++){ctx.beginPath();ctx.moveTo(x*cw,0);ctx.lineTo(x*cw,H);ctx.stroke();}
  for(let y=0;y<=20;y++){ctx.beginPath();ctx.moveTo(0,y*ch);ctx.lineTo(boardW,y*ch);ctx.stroke();}
  for(let r=visibleStart;r<rows;r++){
    const row=board[r];if(!row)continue;
    for(let c=0;c<Math.min(10,row.length);c++){
      const v=row[c];if(!v)continue;
      const col=qpCellColor(v);const x=c*cw,y=(r-visibleStart)*ch;
      ctx.fillStyle=col;ctx.fillRect(x+0.5,y+0.5,cw-1,ch-1);
      ctx.fillStyle='rgba(255,255,255,0.22)';ctx.fillRect(x+1,y+1,cw-2,ch*0.16);
      ctx.fillRect(x+1,y+1,cw*0.16,ch-2);
    }
  }
  if(d.currentPiece&&d.currentPiece.type){
    const t=d.currentPiece.type;
    const shape=(PIECE_SHAPES[t]?PIECE_SHAPES[t][((d.currentPiece.rotation||0)%4+4)%4]||PIECE_SHAPES[t][0]:null);
    if(shape){
      const col=qpHxf(PIECE_COLORS[t])||'#ffffff';
      ctx.fillStyle=col;ctx.globalAlpha=0.85;
      for(let rr=0;rr<shape.length;rr++)for(let cc=0;cc<shape[rr].length;cc++){
        if(!shape[rr][cc])continue;
        const gx=(d.currentPiece.x||0)+cc,gy=(d.currentPiece.y||0)+rr-visibleStart+0;
        if(gy>=0&&gy<20&&gx>=0&&gx<10)ctx.fillRect(gx*cw+0.5,gy*ch+0.5,cw-1,ch-1);
      }
      ctx.globalAlpha=1;
    }
  }
  qpDrawPreviewQueue(ctx,W,H,d);
}

// プレビューの右側にホールド＋次ミノ（キュー）を描画
function qpDrawPreviewQueue(ctx,W,H,d){
  const stripX=207;
  const boxW=W-stripX;
  if(boxW<30)return;
  const cell=Math.min(boxW/4.4,16);
  let y=6;
  // HOLD
  ctx.fillStyle='rgba(255,255,255,0.35)';
  ctx.font='7px Share Tech Mono';ctx.textAlign='left';
  ctx.fillText('HOLD',stripX,y+6);
  y+=12;
  const hp=d.holdPiece;
  if(hp){
    const shape=PIECE_SHAPES[hp]?PIECE_SHAPES[hp][0]:null;
    if(shape){qpDrawMini(ctx,stripX+2,y,shape,qpHxf(PIECE_COLORS[hp]||0xffffff),cell);}
    y+=4*cell+4;
  }else{y+=4*cell+4;}
  // NEXT QUEUE
  ctx.fillStyle='rgba(255,255,255,0.35)';
  ctx.fillText('NEXT',stripX,y+6);
  y+=12;
  const q=(d.nextPieces&&Array.isArray(d.nextPieces))?d.nextPieces.slice(0,5):[];
  if(!q.length){
    ctx.fillStyle='rgba(255,255,255,0.15)';
    ctx.font='8px Share Tech Mono';
    ctx.fillText('...',stripX+2,y+8);
    return;
  }
  for(const t of q){
    if(!PIECE_SHAPES[t])continue;
    const shape=PIECE_SHAPES[t][0];
    qpDrawMini(ctx,stripX+2,y,shape,qpHxf(PIECE_COLORS[t])||'#fff',cell);
    y+=4*cell+3;
  }
  if(d.garbageQueue&&d.garbageQueue.length){
    ctx.fillStyle='rgba(255,255,255,0.3)';
    ctx.font='7px Share Tech Mono';
    ctx.fillText('☠ G:'+d.garbageQueue.length+'+',stripX,y+6);
  }
}
function qpDrawMini(ctx,x,y,shape,color,cell){
  const rows=shape.length,cols=shape[0].length;
  const w=cols*cell,h=rows*cell;
  ctx.fillStyle=color;
  for(let rr=0;rr<rows;rr++)for(let cc=0;cc<cols;cc++){
    if(!shape[rr][cc])continue;
    ctx.fillRect(x+cc*cell+0.5,y+rr*cell+0.5,cell-1,cell-1);
  }
  ctx.fillStyle='rgba(255,255,255,0.25)';
  ctx.fillRect(x,y+1,cell*0.14,h-2);
  ctx.fillRect(x+1,y,cell*0.14,cell-1);
}
function qpSelectCurrentPlayer(){
  if(!socket)return;
  const me=qpPlayerMap[socket.id];
  const myLv=me?me.level:1;
  const myM=me?me.m:0;
  // 同じ階層（同レベル）のボットを優先して観戦、いなければmが近い相手
  let cand=qpPlayers.find(p=>p.id!==socket.id&&p.isBot&&p.level===myLv);
  if(!cand){
    const others=qpPlayers.filter(p=>p.id!==socket.id);
    others.sort((a,b)=>Math.abs((a.m||0)-myM)-Math.abs((b.m||0)-myM));
    cand=others[0];
  }
  if(cand){
    qpSelectedId=cand.id;
    const nm=document.getElementById('qp-preview-name');
    if(nm)nm.textContent=(cand.name||'---')+'   |   m '+qpFmtM(cand.m)+'   Lv.'+(cand.level||1)+qpMissionLabel(cand);
    qpDrawPreview(cand.id);
  }
}

// ── HUD（試合中のクライム表示） ──────────────────────────────────
function qpMatchReset(){
  qpMyDisplayM=0;qpMyLastServerM=0;qpMyLevel=1;qpMyXp=0;qpMyTargetedBy=0;qpLastGainSeen=0;qpLastClearGain=0;qpLastPartnerClearGain=0;qpMyPenaltyMult=0;
  if(gameState){gameState._hardDuoBottomGarbage=null;gameState._qpPermanentGarbage=0;}
  qpStarSpeed=0.05;
  _qpStarSpeedTgt=0.05;
  _qpStarFlow=0;
  _qpLastLocalClearMs=0;
  _qpLeaderUntil=0;
  qpWarnUntil=0;qpWarnLines=0;qpWarnHoleCol=-1;
  _qpRankSig='';
  // drop mode: 次の試合は y加速度 からやり直す（背景の流れも中立に戻す）
  _qpMyAlt=0;_qpDropLastMs=null;
  _qpDropSrvM=null;
  const hud=document.getElementById('qp-hud');
  if(hud)hud.style.display='none';
  const rk=document.getElementById('qp-rank');
  if(rk)rk.style.display='none';
}
let _qpGainEl=null,_qpGainVal=0,_qpGainTimer=null,_qpGainAt=0,_qpGainBlink=null;
// m表示の数字：ラインを送るといきなり出現し、mの数字の場所に吸い込まれる。
// 1秒以内の送信は加算され（吸い込み中の数字は元の場所に戻って出し直し）、0.05秒ごとに白と現在のclimb speedの色が点滅する。
function qpPushGain(n){
  const mEl=document.getElementById('qp-hud-m');
  if(!mEl)return;
  const now=performance.now();
  if(!_qpGainEl||_qpGainEl.parentNode!==document.body||now-_qpGainAt>1000){
    if(_qpGainEl&&_qpGainEl.parentNode)_qpGainEl.parentNode.removeChild(_qpGainEl);
    _qpGainEl=document.createElement('div');
    _qpGainEl.className='qp-gain-pop';
    document.body.appendChild(_qpGainEl);
    _qpGainVal=0;
    _qpGainPlace();
  }
  _qpGainVal+=n;
  _qpGainAt=now;
  _qpGainEl.textContent='+'+qpFmtM(_qpGainVal);
  _qpGainPlace();
  const scale=Math.min(3,1+Math.log10(Math.max(1,_qpGainVal))*0.9);
  _qpGainEl.style.fontSize=(1.1*scale)+'rem';
  // 吸い込み中の数字を元の場所へ戻し、吸収アニメーションを最初からやり直す
  _qpGainEl.style.transform='translate(-50%,-170%) scale(1)';
  _qpGainEl.style.animation='none';
  void _qpGainEl.offsetWidth;
  _qpGainEl.style.animation='';
  _qpGainBlinkStart();
  if(_qpGainTimer)clearTimeout(_qpGainTimer);
  _qpGainTimer=setTimeout(()=>{
    _qpGainTimer=null;
    _qpGainBlinkStop();
    if(_qpGainEl&&_qpGainEl.parentNode)_qpGainEl.parentNode.removeChild(_qpGainEl);
    _qpGainEl=null;_qpGainVal=0;
  },1500);
}
function _qpGainPlace(){
  const mEl=document.getElementById('qp-hud-m');
  if(!mEl||!_qpGainEl)return;
  const r=mEl.getBoundingClientRect();
  _qpGainEl.style.position='fixed';
  _qpGainEl.style.left=(r.left+r.width/2)+'px';
  _qpGainEl.style.top=(r.top+r.height*0.5)+'px';
}
// climb speedの色に白を多めに混ぜる
function _qpMixWhite(hex,ratio){
  const m=/^#?([0-9a-f]{6})$/i.exec(hex||'');
  if(!m)return hex;
  const n=parseInt(m[1],16);
  let r=(n>>16)&255,g=(n>>8)&255,b=n&255;
  r=Math.round(r+(255-r)*ratio);
  g=Math.round(g+(255-g)*ratio);
  b=Math.round(b+(255-b)*ratio);
  return '#'+((1<<24)+(r<<16)+(g<<8)+b).toString(16).slice(1);
}
function _qpGainBlinkStart(){
  _qpGainBlinkStop();
  if(!_qpGainEl)return;
  let on=true;
  const apply=()=>{
    if(!_qpGainEl)return;
    const white=(qpMyLevel>=11)?'#e8e8e8':'#ffffff';
    const lc=(typeof qpLevelColor2==='function')?qpLevelColor2(qpMyLevel):'#7ef7c0';
    _qpGainEl.style.color=on?white:_qpMixWhite(lc,0.7);
  };
  apply();
  _qpGainBlink=setInterval(()=>{on=!on;apply();},50);
}
function _qpGainBlinkStop(){
  if(_qpGainBlink){clearInterval(_qpGainBlink);_qpGainBlink=null;}
}
const _qpDuoGain={el:{me:null,partner:null},val:{me:0,partner:0},timer:{me:null,partner:null},blink:{me:null,partner:null},at:{me:0,partner:0}};
function qpDuoGainActive(){
  return !!(typeof quickPlayMode!=='undefined'&&quickPlayMode&&typeof roomSettings!=='undefined'&&roomSettings&&roomSettings.duoOn&&qpDuoPartnerId);
}
function qpDuoPushGain(n,side){
  if(!qpDuoGainActive()||!n||n<=0)return;
  const mEl=document.getElementById('qp-hud-m');if(!mEl)return;
  const g=qpDuoGeom();if(!g||!g.duo)return;
  side=side==='partner'?'partner':'me';
  const now=performance.now();
  let el=_qpDuoGain.el[side];
  if(!el||el.parentNode!==document.body||now-_qpDuoGain.at[side]>1000){
    if(el&&el.parentNode)el.parentNode.removeChild(el);
    el=document.createElement('div');
    el.className='qp-gain-pop qp-gain-pop-duo';
    document.body.appendChild(el);
    _qpDuoGain.el[side]=el;_qpDuoGain.val[side]=0;
  }
  _qpDuoGain.val[side]+=n;
  _qpDuoGain.at[side]=now;
  el.textContent='+'+qpFmtM(_qpDuoGain.val[side]);
  const scale=Math.min(3,1+Math.log10(Math.max(1,_qpDuoGain.val[side]))*0.9);
  el.style.fontSize=(1.1*scale)+'rem';
  const startX=side==='partner'?g.partnerX:g.myX;
  const startY=g.bottomY+14;
  const mr=mEl.getBoundingClientRect();
  // 吸い込み先はm表示の中心。要素の中心(startY+offsetHeight/2)基準で差分を取る
  // （旧実装はstartY=上端基準のままだったため、最終位置が数字の高さの半分だけ下にズレていた）
  const eh=el.offsetHeight||0;
  const dx=(mr.left+mr.width/2)-startX,dy=(mr.top+mr.height/2)-(startY+eh/2);
  el.style.position='fixed';el.style.left=startX+'px';el.style.top=startY+'px';
  el.style.setProperty('--gx100',dx+'px');
  el.style.setProperty('--gy100',dy+'px');
  el.style.transform='translate(-50%,0) scale(1)';
  el.style.animation='none';void el.offsetWidth;el.style.animation='';
  _qpDuoGainBlink(side,true);
  if(_qpDuoGain.timer[side])clearTimeout(_qpDuoGain.timer[side]);
  // 吸い込みアニメ(1s)と同期して消す（mの手前まで近づいてからフェードアウト）
  _qpDuoGain.timer[side]=setTimeout(()=>{
    _qpDuoGainBlink(side,false);
    const e=_qpDuoGain.el[side];if(e&&e.parentNode)e.parentNode.removeChild(e);
    _qpDuoGain.el[side]=null;_qpDuoGain.val[side]=0;
  },1000);
}
function _qpDuoGainBlink(side,start){
  if(_qpDuoGain.blink[side]){clearInterval(_qpDuoGain.blink[side]);_qpDuoGain.blink[side]=null;}
  if(!start||!_qpDuoGain.el[side])return;
  let on=true;
  const apply=()=>{
    if(!_qpDuoGain.el[side])return;
    const white=(qpMyLevel>=11)?'#e8e8e8':'#ffffff';
    const lc=(typeof qpLevelColor2==='function')?qpLevelColor2(qpMyLevel):'#7ef7c0';
    _qpDuoGain.el[side].style.color=on?white:_qpMixWhite(lc,0.7);
  };
  apply();
  _qpDuoGain.blink[side]=setInterval(()=>{on=!on;apply();},50);
}
// 累計40ラインのmボーナスが出た瞬間に「bonus!」を表示
function qpPushBonus(){
  const cont=document.getElementById('qp-hud-gain');if(!cont)return;
  const el=document.createElement('div');
  el.className='qp-bonus-pop';
  el.textContent='bonus!';
  cont.appendChild(el);
  setTimeout(()=>{if(el.parentNode)el.parentNode.removeChild(el);},1500);
  while(cont.querySelectorAll('.qp-bonus-pop').length>2)cont.querySelector('.qp-bonus-pop').remove();
}
// ラインを送る瞬間: 送ったライン数が多いほど、短時間だけ背景の星を速くする
function qpLocalClearBoost(n){
  _qpLastLocalClearMs=performance.now();
  _qpStarSpeedTgt=Math.max(_qpStarSpeedTgt,0.3+Math.max(0,n)*0.14);
  qpStarDrop+=Math.min(240,Math.max(30,n*14));
  // drop mode: ライン送信＝上昇。サーバー応答を待たず星と湯気の流れを即座に反転させる
  if(_qpDropMode){
    _qpDropRiseUntil=Math.max(_qpDropRiseUntil,performance.now()+700);
    _qpStarFlow=_qpDropBaseRise()/_QPDROP_FALL_A;
  }
}
// ラインを送った瞬間に湯気の速度だけを一瞬上げる（量は増やさない）
function qpSteamSendBoost(n){
  if(!(n>0))return;
  _qpSteamBoost=Math.min(2.6,_qpSteamBoost+0.3+Math.min(0.3,n*0.05));
}
function qpDuoGeom(host){
  const r=host||renderer;
  if(!r||r.mainBX===undefined)return null;
  const sc=r._uiScale||1;
  const bw=r.mainBW||BOARD_W*sc,bh=r.mainBH||BOARD_H*sc;
  const myX=(r.mainBX||0)+bw/2;
  const bottomY=(r.mainBY||0)+bh;
  const duo=!!(typeof quickPlayMode!=='undefined'&&quickPlayMode&&typeof roomSettings!=='undefined'&&roomSettings&&roomSettings.duoOn&&qpDuoPartnerId);
  let partnerX=null;
  if(duo&&typeof r._featRX==='number')partnerX=r._featRX+bw/2;
  return {duo:duo&&partnerX!==null,myX,partnerX,bottomY,bw,bh,centerX:partnerX!==null?(myX+partnerX)/2:myX};
}
function _qpMainCenterX(host){
  const g=qpDuoGeom(host);
  return g?g.centerX:(host.mainBX+(_qpMainBW(host)||BOARD_W)/2);
}
function qpMatchHudSync(){
  if(!quickPlayMode||qpMatchEnded){
    const il0=document.getElementById('qp-input-latency');if(il0&&il0.style.display!=='none')il0.style.display='none';
    return;
  }
  const hud=document.getElementById('qp-hud');if(!hud)return;
  if(renderer&&renderer.mainBX!==undefined&&renderer._uiScale){
    const sc=renderer._uiScale;
    // ぷよQPは盤面サイズが違うので mainBW/mainBH を優先する
    const bw=renderer.mainBW||BOARD_W*sc,bh=renderer.mainBH||BOARD_H*sc;
    const lv=qpDuoGeom(renderer).centerX+'px',tv=((renderer.mainBY||0)+bh+10)+'px';
    if(hud.__l!==lv){hud.__l=lv;hud.style.left=lv;}
    if(hud.__t!==tv){hud.__t=tv;hud.style.top=tv;}
  }
  if(hud.style.display!=='flex')hud.style.display='flex';
  const before=qpMyDisplayM;
  const target=qpMyLastServerM;
  qpMyDisplayM+=(target-qpMyDisplayM)*Math.min(1,1.0/60);
  const deltaM=qpMyDisplayM-before;
  // 上昇率が高いほど背景の星を速く（送信ラインによるブーストはゆっくり減衰させる）
  // 大きなm上昇でも追従できるよう上限を4まで引き上げ、m差分に比例して加速する
  _qpStarSpeedTgt=Math.max(_qpStarSpeedTgt*0.985,Math.min(4,0.04+Math.max(0,deltaM)*12));

  const mEl=document.getElementById('qp-hud-m');
  const lc=typeof qpLevelColor2==='function'?qpLevelColor2(qpMyLevel):'#7ef7c0';
  if(mEl){
    const mStr=qpFmtM(qpMyDisplayM);
    let intEl=document.getElementById('qp-hud-m-int');
    let decEl=document.getElementById('qp-hud-m-dec');
    if(!intEl||!decEl){
      mEl.textContent='';
      intEl=document.createElement('span');intEl.id='qp-hud-m-int';
      decEl=document.createElement('span');decEl.id='qp-hud-m-dec';decEl.className='qp-hud-m-dec';
      mEl.appendChild(intEl);mEl.appendChild(decEl);
    }
    const dot=mStr.indexOf('.');
    const intStr=dot>=0?mStr.slice(0,dot):mStr;
    const decStr=dot>=0?mStr.slice(dot):'';
    // 整数部は一桁ずつspanに分割（バウンス位相を桁ごとにずらす）
    if(intEl.__int!==intStr){
      intEl.__int=intStr;
      intEl.textContent='';
      intEl._digits=Array.from(intStr).map((ch,di)=>{
        const d=document.createElement('span');
        d.className='qp-hud-digit';d.style.display='inline-block';
        d.textContent=ch;
        intEl.appendChild(d);
        return d;
      });
    }
    if(decEl.__decLen!==decStr.length){
      decEl.__decLen=decStr.length;
      decEl.textContent='';
      decEl._digits=Array.from(decStr).map(()=>{
        const d=document.createElement('span');
        d.className='qp-hud-digit';d.style.display='inline-block';
        decEl.appendChild(d);
        return d;
      });
    }
    if(decEl.__dec!==decStr){
      decEl.__dec=decStr;
      const _ds=Array.from(decStr);
      decEl._digits.forEach((d,di)=>{d.textContent=_ds[di]||'';});
    }
    // 白い数字（ライン消去）でmが上がった時だけ飛び跳ねる。間隔2倍遅く・感度半分
    const _nowMs=performance.now();
    const dt0=Math.min(100,_nowMs-(mEl._lastBounceMs||_nowMs));
    mEl._lastBounceMs=_nowMs;
    if(_qpMBounce>0.001){
      _qpMBounce*=Math.exp(-dt0/420);
    }else _qpMBounce=0;
    const bAmp=Math.min(14,(1.5+qpStarSpeed*4))*_qpMBounce;
    const bPh=performance.now()*(0.004+qpStarSpeed*0.002);
    if(bAmp>0.05){
      mEl.__bounced=true;
      if(intEl&&intEl._digits)intEl._digits.forEach((d,di)=>{
        d.style.transform='translateY('+(-Math.abs(Math.sin(bPh+di*0.9))*bAmp).toFixed(1)+'px)';
      });
      if(decEl&&decEl._digits)decEl._digits.forEach((d,di)=>{
        d.style.transform='translateY('+(-Math.abs(Math.sin(bPh+1.6+di*0.9))*bAmp).toFixed(1)+'px)';
      });
    }else if(mEl.__bounced){
      mEl.__bounced=false;
      if(intEl&&intEl._digits)intEl._digits.forEach(d=>{d.style.transform='translateY(0px)';});
      if(decEl&&decEl._digits)decEl._digits.forEach(d=>{d.style.transform='translateY(0px)';});
    }
    const meState=qpPlayerMap[socket.id];
    const partnerState=qpDuoPartnerId?qpPlayerMap[qpDuoPartnerId]:null;
    // mが赤くなるのはhard duoのみ（通常duoでは色は変わらない）
    const _hardDuo=!!(roomSettings&&roomSettings.duoOn&&roomSettings.duoHard);
    const someoneDead=_hardDuo&&!!((meState&&!meState.alive)||(partnerState&&!partnerState.alive));
    if(someoneDead){
      const wave=0.5+0.5*Math.sin((performance.now()%1000)/1000*Math.PI*2);
      const r=Math.round(120+135*wave),g=Math.round(8+34*wave),b=Math.round(20+45*wave);
      mEl.__c='wave';mEl.style.color=`rgb(${r},${g},${b})`;
    }else if(mEl.__c!==lc){mEl.__c=lc;mEl.style.color=lc;}
  }
  const fill=document.getElementById('qp-hud-xp-fill');
  if(fill){
    const wv=Math.min(100,(qpMyXp/12)*100)+'%';
    if(fill.__w!==wv){fill.__w=wv;fill.style.width=wv;}
    if(fill.__b!==lc){fill.__b=lc;fill.style.background=lc;}
  }
  const chip=document.getElementById('qp-hud-level-chip');
  if(chip){
    const cv='Lv.'+(qpMyLevel||1);
    if(chip.__t!==cv){chip.__t=cv;chip.textContent=cv;}
    if(chip.__c!==lc){chip.__c=lc;chip.style.color=lc;}
  }
  const tb=document.getElementById('qp-hud-targets');
  if(tb){
    const tv2='▲ ×'+(qpMyTargetedBy||0)+' 人に狙われている';
    if(tb.__t!==tv2){tb.__t=tv2;tb.textContent=tv2;}
    const az=qpMyTargetedBy>0;
    if(!!tb.__z!==az){tb.__z=az;tb.classList.toggle('zero',!az);}
  }
  // ── 操作遅延のリアルタイム表示（DAS/ARR/DCD・入力→移動の実測） ──
  const il=document.getElementById('qp-input-latency');
  if(il){
    const fps=(typeof gameApp!=='undefined'&&gameApp&&gameApp.ticker)?Math.max(1,Math.round(gameApp.ticker.FPS||60)):60;
    const _toMs=(v,unit)=> (unit==='frames') ? Math.round((v||0)*(1000/fps)) : (v||0);
    const dasV=_toMs(settings.dasDelay??133,settings.dasDelayUnit);
    const arrV=_toMs(settings.arrInterval??20,settings.arrIntervalUnit);
    const dcdV=_toMs(settings.dcdDelay||0,settings.dcdDelayUnit);
    const uu=settings.dasDelayUnit==='frames'?'f':(settings.arrIntervalUnit==='frames'?'f':(settings.dcdDelayUnit==='frames'?'f':'ms'));
    const txt=`DAS ${dasV}ms · ARR ${arrV}ms · DCD ${dcdV}ms | ${fps}fps | 入力→反映 ${(window._lastInputLatency||0).toFixed(1)}ms`;
    if(il.__t!==txt){il.__t=txt;il.textContent=txt;}
  }
  // 操作遅延表示の位置（盤面上端の上）
  const il2=document.getElementById('qp-input-latency');
  if(il2&&renderer&&renderer.mainBX!==undefined){
    const sc=renderer._uiScale||1;
    const lx=(qpDuoGeom(renderer).centerX-(renderer.mainBW||BOARD_W*sc)/2)+'px';
    const ty=((renderer.mainBY||0)-18)+'px';
    if(il2.__l!==lx){il2.__l=lx;il2.style.left=lx;}
    if(il2.__t2!==ty){il2.__t2=ty;il2.style.top=ty;}
    if(il2.style.display!=='block')il2.style.display='block';
  }
  const mb=document.getElementById('qp-hud-mission');
  if(mb){
    // 盤面上のチェーンで同じミッションを表示中はHUD行を隠す（重複防止）
    if(_qpChainShowingPartner){ if(mb.style.display!=='none')mb.style.display='none'; }
    else if(mb.style.display==='none')mb.style.display='';
    const slots=qpMyMission&&Array.isArray(qpMyMission.slots)?qpMyMission.slots:[];
    const cur=slots.find(s=>!s.done)||null;
    const mv=qpMyMission?`ミッションLv.${qpMyMission.level||1} ${qpMyMission.progress||''}${cur?` / ${cur.text||''}`:''}`:'';
    if(mb.__t!==mv){mb.__t=mv;mb.textContent=mv;}
    mb.dataset.missionSlot=cur?cur.id:'';
  }
  // QP イベント表示: 盤面前面の半透明オーバーレイ
  let hde=document.getElementById('qp-hud-hardduo-event');
  const pixiForEvent=document.getElementById('pixi-container');
  if(!hde&&pixiForEvent){
    hde=document.createElement('div');hde.id='qp-hud-hardduo-event';
    pixiForEvent.appendChild(hde);
  }
  if(hde){
    const shownAt=_qpHardDuoEvent&&(_qpHardDuoEvent.shownAt||Date.now());
    const fade=Math.max(0,Math.min(1,(11000-(Date.now()-shownAt))/1000));
    const active=quickPlayMode&&_qpHardDuoEvent&&_qpHardDuoEvent.until&&_qpHardDuoEvent.until>Date.now()&&fade>0;
    if(active){
      const sc=(renderer&&renderer._uiScale)||1;
      const bw=(renderer&&renderer.mainBW)||BOARD_W*sc;
      const pixi=document.getElementById('pixi-container');
      if(pixi&&hde.parentNode!==pixi)pixi.appendChild(hde);
      hde.style.position='absolute';
      hde.style.left=Math.round(renderer&&renderer.mainBX||0)+'px';
      hde.style.top=Math.round((renderer&&renderer.mainBY||0)+12)+'px';
      hde.style.width=Math.round(bw)+'px';hde.style.maxWidth=Math.round(bw)+'px';
      if(!hde.__title){
        hde.textContent='';
        hde.__title=document.createElement('div');hde.__title.className='qp-hd-title';
        hde.__desc=document.createElement('div');hde.__desc.className='qp-hd-desc';
        hde.appendChild(hde.__title);hde.appendChild(hde.__desc);
      }
      const rem=Math.ceil((_qpHardDuoEvent.until-Date.now())/1000);
      const name=`⚡ ${_qpHardDuoEvent.name||'イベント'}`;
      const desc=`${_qpHardDuoEvent.desc||''}  残り${rem}s`;
      if(hde.__title.textContent!==name)hde.__title.textContent=name;
      if(hde.__desc.textContent!==desc)hde.__desc.textContent=desc;
      hde.style.opacity=String(fade);
      hde.style.display='block';
    }else if(hde.style.display!=='none'){
      hde.style.display='none';
    }
  }
  _qpMissionTick();
  qpMissionPanelSync();
  qpMissionChainSync();
  // drop mode: 降下速度ゲージ（0m で -0.6m/s、100m 登るごとに -0.2 加速）
  const ab=document.getElementById('qp-hud-accel');
  if(ab){
    if(!_qpDropMode){ if(ab.style.display!=='none')ab.style.display='none'; }
    else{
      if(ab.style.display!=='flex')ab.style.display='flex';
      const alt=_qpDropAltNow();
      const f=_qpDropFall(alt);
      // ゲージは「次の加速（+0.2）まであと何mか」を示す。
      // 現在の段が floor(alt/100) なので、次の段までの進捗 = alt%100 / 100
      const frac=(alt%_QPDROP_FALL_EVERY)/_QPDROP_FALL_EVERY;
      const af=document.getElementById('qp-hud-accel-fill');
      if(af)af.style.width=(frac*100).toFixed(1)+'%';
      // 数値は実際の縦速度。上昇力は無いので基本は降下（負）。
      // ライン送信でサーバー側のmが上がった直後だけ正（上昇）になる。
      const av=document.getElementById('qp-hud-accel-val');
      if(av){
        const rising=performance.now()<_qpDropRiseUntil;
        const v=rising?_qpDropBaseRise():-f;
        av.textContent=(v>=0?'+':'')+v.toFixed(2);
      }
      const at0=alt<=_QPDROP_FALL_EVERY*0.001;   // 0m に落ちると降下が最速になる（赤くする）
      if(!!ab.__d!==at0){ab.__d=at0;ab.classList.toggle('dry',at0);}
    }
  }
  // drop mode のときだけペナルティ倍率を表示
  const pb=document.getElementById('qp-hud-penalty');
  if(pb){
    if(!_qpDropMode){ if(pb.style.display!=='none')pb.style.display='none'; }
    else{
      if(pb.style.display!=='flex')pb.style.display='flex';
      const pv=document.getElementById('qp-hud-penalty-val');
      if(pv){
        const s='×'+(qpMyPenaltyMult||0).toFixed(2);
        if(pv.__t!==s){pv.__t=s;pv.textContent=s;}
      }
    }
  }
  qpRenderMatchRank();
}

// ── クイックプレイ画面のエントリ・退出 ──────────────────────────
function clearCurrentGameShell(){
  rankedSearching=false;rankedAutoStart=false;
  if(rankedSearchTimer){clearTimeout(rankedSearchTimer);rankedSearchTimer=null;}
  if(rankedPreMatchTimer){clearTimeout(rankedPreMatchTimer);rankedPreMatchTimer=null;}
  stopRankedStatsTicker();
  rankedLiveStats={self:{pps:0,apm:0,vs:0},opponent:{pps:0,apm:0,vs:0}};
  try{ socket.emit('leave_room'); }catch(e){}
  roomId=null;roomPlayers=[];qpRoomId=null;qpPlayers=[];qpPlayerMap={};qpBoards={};qpSelectedId=null;qpDuoPartnerId=null;
  quickPlayMode=false;rankedMode=false;rankPoints={};rankedOpponent=null;lastRankResult=null;
  isSpectator=false;_joinedAsSpectator=false;
  _qpDropMode=false;_qpMyAlt=0;_qpDropLastMs=null;qpMatchEnded=false;
  if(gameApp){try{gameApp.destroy(true);}catch(e){} gameApp=null;}
  gameState=null;renderer=null;qpDestroyStarfield();
  for(const k in _qpBotXMap)delete _qpBotXMap[k];
  _qpBotLaneN=0;
  const qh=document.getElementById('qp-hud');if(qh)qh.style.display='none';
  const qr=document.getElementById('qp-rank');if(qr)qr.style.display='none';
  const rh=document.getElementById('ranked-hud');if(rh)rh.style.display='none';
  const o=document.getElementById('result-overlay');if(o)o.classList.remove('open');
  const rr=document.getElementById('rank-result-overlay');if(rr)rr.remove();
  const rc=document.getElementById('round-curtain-overlay');if(rc)rc.classList.remove('open','closing');
  const pb=document.getElementById('qp-preview-name');if(pb)pb.textContent='---';
  _lastUsedRoomId=null;
}
function openQuickPlay(){
  if(!myName)return;
  clearCurrentGameShell();
  showScreen('quickplay');
  const layout=document.getElementById('qp-layout');if(layout)layout.className='showing-both';
  try{ _syncModSelectUI(); }catch(e){}
  _qpSyncModeButtons();
  qpEnsureStarfield();
  document.getElementById('qp-play-btn').style.display='none';
  const el=document.getElementById('qp-leaderboard');if(el)el.innerHTML='<div class="no-rooms" style="padding:1rem">Connecting...</div>';
  socket.emit('quick_play',{name:myName});
  socket.emit('get_online_players');
  syncRankBadge();
}
function rankedPrepareScreen(message){
  rankedMode=true;
  showScreen('ranked');
  const status=document.getElementById('ranked-status');
  if(status)status.textContent=message||'FIND MATCH で近いTRのbotを探します。';
  const btn=document.getElementById('ranked-find-btn');if(btn){btn.style.display='block';btn.disabled=false;btn.textContent='▶ FIND MATCH';}
  rankedOpponent=null;
  fetchRankData(myName,applyRankState);
  syncRankBadge();
}
function openRankedPlay(){
  if(!myName)return;
  clearCurrentGameShell();
  rankedPrepareScreen();
}
function rankedLeave(){
  clearCurrentGameShell();
  if(myName)showGameLobby(null);
}
function rankedReturnToLobby(){
  clearCurrentGameShell();
  rankedPrepareScreen('FIND MATCH で近いTRのbotを探します。');
}
let rankLeaderboardEntries=[];
let rankLeaderboardSelected=-1;
function openRankLeaderboard(){
  const overlay=document.getElementById('rank-leaderboard-overlay');
  const list=document.getElementById('rank-lb-list');
  const detail=document.getElementById('rank-lb-detail');
  if(list)list.innerHTML='<div class="rank-lb-empty">Loading...</div>';
  if(detail)detail.innerHTML='<div class="rank-lb-empty">プレイヤーを選択してください。</div>';
  if(overlay)overlay.classList.add('open');
  socket.emit('get_rank_leaderboard');
}
function closeRankLeaderboard(){
  const overlay=document.getElementById('rank-leaderboard-overlay');
  if(overlay)overlay.classList.remove('open');
}
function renderRankLeaderboard(entries){
  rankLeaderboardEntries=Array.isArray(entries)?entries:[];
  rankLeaderboardSelected=-1;
  const list=document.getElementById('rank-lb-list');
  if(!list)return;
  if(!rankLeaderboardEntries.length){
    list.innerHTML='<div class="rank-lb-empty">ランキングデータがありません。</div>';
    return;
  }
  list.innerHTML=rankLeaderboardEntries.map((e,i)=>`
    <button class="rank-lb-row" data-index="${i}" onclick="selectRankLeaderboard(${i})">
      <span class="rank-lb-pos">#${i+1}</span>
      <span class="rank-lb-name">${esc(e.name||'PLAYER')}</span>
      <span class="rank-lb-rank">${esc(e.rank||'D')}</span>
      <span class="rank-lb-tr">${Math.round(e.tr||0)} TR</span>
      <span class="rank-lb-avg">${e.recent&&e.recent.count?`${(e.recent.pps||0).toFixed(2)} PPS`:'NO DATA'}</span>
    </button>`).join('');
  selectRankLeaderboard(0);
}
function selectRankLeaderboard(index){
  const e=rankLeaderboardEntries[index];
  if(!e)return;
  rankLeaderboardSelected=index;
  const list=document.getElementById('rank-lb-list');
  if(list)list.querySelectorAll('.rank-lb-row').forEach((row,i)=>row.classList.toggle('selected',i===index));
  const recent=e.recent||{count:0,vs:0,pps:0,apm:0};
  const detail=document.getElementById('rank-lb-detail');
  if(!detail)return;
  detail.innerHTML=`
    <div class="rank-lb-detail-name">${esc(e.name||'PLAYER')}</div>
    <div class="rank-lb-detail-rank">${esc(e.rank||'D')}</div>
    <div class="rank-lb-detail-tr">${Math.round(e.tr||0)} TR</div>
    <div class="rank-lb-stat"><span>RECENT</span><span>${recent.count?`過去${recent.count}戦平均`:'データなし'}</span></div>
    <div class="rank-lb-stat"><span>VS AVG</span><span>${Math.round(recent.vs||0)}</span></div>
    <div class="rank-lb-stat"><span>PPS AVG</span><span>${(recent.pps||0).toFixed(2)}</span></div>
    <div class="rank-lb-stat"><span>APM AVG</span><span>${(recent.apm||0).toFixed(1)}</span></div>
    <div class="rank-lb-stat"><span>MATCHES</span><span>${e.matches||0}</span></div>
    <div class="rank-lb-stat"><span>W / L</span><span>${e.wins||0} / ${e.losses||0}</span></div>`;
}
socket.on('rank_leaderboard', data => renderRankLeaderboard(data&&data.entries));
function rankedStart(){
  if(rankedSearching||!myName)return;
  rankedSearching=true;
  rankedAutoStart=true;
  const waitMs=5000+Math.floor(Math.random()*11000);
  const btn=document.getElementById('ranked-find-btn');if(btn){btn.disabled=true;btn.textContent='検索中...';}
  const status=document.getElementById('ranked-status');
  let remain=Math.ceil(waitMs/1000);
  if(status)status.textContent=`近いTRのbotを検索中... ${remain}秒`;
  const iv=setInterval(()=>{remain--;if(status&&remain>0)status.textContent=`近いTRのbotを検索中... ${remain}秒`;},1000);
  rankedSearchTimer=setTimeout(()=>{
    clearInterval(iv);
    rankedSearchTimer=null;
    rankedSearching=false;
    if(status)status.textContent='対戦相手が見つかりました。開始します...';
    if(btn){btn.disabled=true;btn.textContent='MATCH FOUND';}
    socket.emit('ranked_play',{name:myName});
  },waitMs);
}
function rankedWaitForOpponentCheck(){
  if(rankedPreMatchTimer){clearTimeout(rankedPreMatchTimer);rankedPreMatchTimer=null;}
  const status=document.getElementById('ranked-status');
  let remain=5;
  if(status)status.textContent=`相手の情報を確認してください... ${remain}秒`;
  const iv=setInterval(()=>{remain--;if(status&&remain>0)status.textContent=`相手の情報を確認してください... ${remain}秒`;},1000);
  rankedPreMatchTimer=setTimeout(()=>{
    clearInterval(iv);rankedPreMatchTimer=null;
    if(status)status.textContent='対戦を開始します...';
    if(roomId)socket.emit('start_game');
  },5000);
}
function updateRankedStats(){
  if(!rankedMode)return;
  if(gameState&&gameState.alive&&typeof gameState._updateStats==='function'){
    gameState._updateStats();
    rankedLiveStats.self={pps:gameState.pps||0,apm:gameState.apm||0,vs:gameState.vs||0};
    try{socket.emit('stats_update',rankedLiveStats.self);}catch(e){}
  }
  syncRankBadge();
}
function startRankedStatsTicker(){
  if(rankedStatsTimer)clearInterval(rankedStatsTimer);
  rankedLiveStats={self:{pps:0,apm:0,vs:0},opponent:{pps:0,apm:0,vs:0}};
  rankedStatsTimer=setInterval(updateRankedStats,250);
  updateRankedStats();
}
function stopRankedStatsTicker(){
  if(rankedStatsTimer){clearInterval(rankedStatsTimer);rankedStatsTimer=null;}
}
function qpLeave(){
  clearCurrentGameShell();
  syncRankBadge();
  qpAwaitingStart=false;qpStartRequested=false;
  // 部屋から抜けることをサーバーへ通知（空になったQP部屋はボットも停止して破棄される）
  if(roomId){socket.emit('leave_room');roomId=null;roomPlayers=[];qpRoomId=null;}
  if(myName)showGameLobby(null);
}
function qpStart(){
  if(!roomId)return;
  qpAwaitingStart=false;
  qpStartRequested=true;
  socket.emit('qp_start_match');
}
function qpInvitePlayer(toId){
  if(!quickPlayMode||!isHost){addChatSystem('duo招待はホストだけできます');return;}
  socket.emit('qp_invite',{toId});
}
function qpRespondInvite(fromId,accept){
  socket.emit('qp_invite_response',{fromId,accept});
  if(accept){quickPlayMode=true;showScreen('quickplay');qpEnsureStarfield();}
}
// 死亡後: 試合前画面へ戻る（リプレイ保存の選択後に呼ばれる）
function qpReturnToPrematch(){
  const o=document.getElementById('result-overlay');if(o)o.classList.remove('open');
  if(gameApp){try{gameApp.destroy(true);}catch(e){}gameApp=null;}
  gameState=null;renderer=null;
  qpMatchEnded=false;
  qpBoards={};qpSelectedId=null;qpMatchReset();
  qpResetMissionRuntime();
  _qpHardDuoEvent=null;
  const oldEvent=document.getElementById('qp-hud-hardduo-event');if(oldEvent)oldEvent.style.display='none';
  const oldHud=document.getElementById('qp-hud');if(oldHud)oldHud.style.display='none';
  const me=qpPlayerMap[socket.id];
  if(me){qpMyLastServerM=me.m;qpMyLevel=me.level||1;qpMyXp=me.xp||0;qpMyTargetedBy=me.targetedBy||0;}
  showScreen('quickplay');
  const layout=document.getElementById('qp-layout');if(layout)layout.className='showing-both';
  qpEnsureStarfield();
  socket.emit('qp_get_state');
}
// 死亡時のリプレイ保存選択オーバーレイ
function qpShowDeathChoice(replayData, elapsedMs){
  window._lastReplayData = replayData;
  const o=document.getElementById('result-overlay'); if(!o)return;
  const rc=o.querySelector('.result-card');
  const hasRep=!!(replayData&&Array.isArray(replayData.events)&&replayData.events.length>0);
  const mins=Math.floor((elapsedMs||0)/60000),secs=Math.floor(((elapsedMs||0)%60000)/1000);
  const timeStr=`${String(mins).padStart(2,'0')}:${String(secs).padStart(2,'0')}`;
  rc.innerHTML=`
    <div class="result-title" style="color:#ff2e63">🏔 CLIMB OVER</div>
    <div style="color:#aaa;font-size:0.72rem;letter-spacing:0.1em;margin-top:0.4rem">達成高度</div>
    <div class="result-winner" style="color:#ffd700;font-size:1.6rem;margin:0.2rem 0">m ${qpFmtM(qpMyLastServerM)}  /  Lv.${qpMyLevel}</div>
    <div style="color:#aaa;font-size:0.8rem;margin-bottom:1rem">${timeStr} — リプレイを保存しますか？</div>
    <div style="display:flex;gap:0.5rem;justify-content:center;flex-wrap:wrap">
      ${hasRep?`<button class="btn btn-secondary" onclick="ReplayUI.watchReplay()" style="font-size:0.75rem;padding:0.5rem 1rem">▶ リプレイを見る</button>`:''}
      ${hasRep?`<button class="btn btn-primary" onclick="ReplayUI.saveReplay();qpReturnToPrematch()" style="font-size:0.75rem;padding:0.5rem 1rem">💾 保存して戻る</button>`:''}
      <button class="btn btn-secondary" onclick="qpReturnToPrematch()" style="font-size:0.75rem;padding:0.5rem 1rem">${hasRep?'保存せず戻る':'試合前に戻る'}</button>
    </div>`;
  o.classList.add('open');
}

// ── duo: 復活待ちUI ─────────────────────────────────────────────
function _qpReviveEl(id){
  let el=document.getElementById(id);
  if(!el){el=document.createElement('div');el.id=id;document.body.appendChild(el);}
  return el;
}
// 自分がダウン → 相方が10回ラインを消すまで全画面で待機
function qpShowReviveWait(remaining,mission){
  remaining=(remaining===undefined||remaining===null)?10:remaining;
  const el=_qpReviveEl('qp-revive-overlay');
  el.style.cssText='position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:90;font-family:Orbitron,sans-serif;background:rgba(3,7,18,0.35);';
  el.innerHTML=`<div style="color:#ff2e63;font-size:3rem;font-weight:900;text-shadow:0 0 40px #ff2e63;pointer-events:none">☠ DOWN</div>
    <div style="color:#fff;font-size:0.95rem;margin-top:0.6rem;letter-spacing:0.08em;pointer-events:none">${mission?'相方がミッションを達成すると復活！':'相方がクリアすると復活！'}</div>
    <div style="color:#ffbe0b;font-size:1.4rem;margin-top:0.4rem;pointer-events:none">${mission?'MISSION':'あと'} ${mission?'':`<span id="qp-revive-remaining">${remaining}</span> 回`}</div>
    <button class="btn btn-secondary" onclick="returnToRoom()" style="margin-top:2rem;font-size:0.72rem;padding:0.5rem 1.4rem;opacity:0.7">BACK TO ROOM</button>`;
  el.style.display='flex';
}
function _qpHideReviveWait(){
  const el=document.getElementById('qp-revive-overlay');if(el)el.style.display='none';
}
// 相方がダウン → 自分が10回ラインを消すまでバナー表示
function qpShowPartnerDown(remaining,mission){
  remaining=(remaining===undefined||remaining===null)?10:remaining;
  const el=_qpReviveEl('qp-partner-down');
  el.style.cssText='position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:90;pointer-events:none;font-family:Orbitron,sans-serif;background:rgba(255,46,99,0.15);border:1px solid rgba(255,46,99,0.6);color:#ff2e63;padding:0.4rem 1.2rem;border-radius:20px;font-size:0.78rem;letter-spacing:0.08em;';
  el.textContent=mission?'🎯 相方ダウン中 — ミッションを達成すると復活':`🧊 相方ダウン中 — あと ${remaining} 回ラインを消すと復活`;
  el.style.display='block';
}
function _qpHidePartnerDown(){
  const el=document.getElementById('qp-partner-down');if(el)el.style.display='none';
}
function _qpHideReviveUI(){_qpHideReviveWait();_qpHidePartnerDown();}

// ── 試合中のランキング表示 ─────────────────────────────────────
let _qpRankSig='';
function qpRenderMatchRank(){
  const panel=document.getElementById('qp-rank');if(!panel)return;
  if(!quickPlayMode||qpMatchEnded){panel.style.display='none';return;}
  const list=qpPlayers||[];
  if(!list.length)return;
  const sig=list.map(p=>p.id+':'+Math.round(p.m*2)+':'+(p.level||1)+':'+(p.alive?1:0)+':'+(p.mission?p.mission.level+':'+(p.mission.progress||''):'')).join('|');
  if(sig===_qpRankSig)return;
  _qpRankSig=sig;
  const el=document.getElementById('qp-rank-list');if(!el)return;
  const top=[...list].sort((a,b)=>(b.m-a.m)||(b.score-a.score)).slice(0,6);
  el.innerHTML=top.map((p,i)=>{
    const me=p.id===socket.id;
    return `<div class="qp-rank-row ${me?'me':''} ${p.alive?'':'dead'}">
      <span class="qp-rk">${i+1}</span>
      <span class="qp-name">${esc(p.isBot?p.name:(p.name||'YOU'))}</span>
      <span class="qp-rlvl" style="color:${p.color||'#fff'}">Lv.${p.level||1}</span>
      <span class="qp-rmission" title="${esc(p.mission?`Lv.${p.mission.level||1} ${p.mission.goal||''} ${p.mission.progress||''}`:'')}">${p.mission?`M${p.mission.level||1}`:''}</span>
      <span class="qp-rm" style="color:${p.color||'#fff'}">${qpFmtM(p.m)}</span>
    </div>`;
  }).join('');
  panel.style.display='flex';
}

// ── ソケットイベント ────────────────────────────────────────────
let _qpPendingInvite=null;
function _qpInviteOverlay(){
  let el=document.getElementById('qp-invite-overlay');
  if(!el){el=document.createElement('div');el.id='qp-invite-overlay';document.body.appendChild(el);}
  return el;
}
function qpShowInvite(fromId,fromName,rid){
  _qpPendingInvite={fromId,roomId:rid||qpRoomId};
  const name=fromName||'プレイヤー';
  const el=_qpInviteOverlay();
  el.style.cssText='position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:120;font-family:Orbitron,sans-serif;background:rgba(3,7,18,0.78);backdrop-filter:blur(4px);';
  el.innerHTML=`<div style="background:linear-gradient(160deg,#141b35,#0a1024);border:1px solid rgba(0,206,255,0.55);border-radius:14px;padding:1.4rem 1.8rem;min-width:320px;text-align:center;box-shadow:0 0 40px rgba(0,206,255,0.25)">
    <div style="color:#00ceff;font-size:1.1rem;font-weight:900;letter-spacing:0.1em">DUO INVITE</div>
    <div style="color:#fff;font-size:0.9rem;margin:0.9rem 0 1.1rem">${esc(name)} から招待が来ました</div>
    <div style="display:flex;gap:0.7rem;justify-content:center">
      <button id="qp-invite-accept" class="btn btn-primary" style="font-size:0.78rem;padding:0.5rem 1.2rem">参加する</button>
      <button id="qp-invite-decline" class="btn btn-secondary" style="font-size:0.78rem;padding:0.5rem 1.2rem">断る</button>
    </div>
  </div>`;
  const accept=el.querySelector('#qp-invite-accept');
  const decline=el.querySelector('#qp-invite-decline');
  if(accept)accept.onclick=()=>{const inv=_qpPendingInvite;_qpPendingInvite=null;el.style.display='none';if(!inv)return;qpRoomId=inv.roomId||qpRoomId;qpRespondInvite(inv.fromId,true);};
  if(decline)decline.onclick=()=>{const inv=_qpPendingInvite;_qpPendingInvite=null;el.style.display='none';if(inv)qpRespondInvite(inv.fromId,false);};
  el.style.display='flex';
}
function qpHideInvite(){_qpPendingInvite=null;const el=document.getElementById('qp-invite-overlay');if(el)el.style.display='none';}
// ── QP mランキング（MOD/モード別） ──
function qpRenderMRanking(ranking){
  if(!ranking)return;
  const wrap=document.getElementById('qp-mrank-cats');if(!wrap)return;
  wrap.querySelectorAll('.qp-mrank-cat').forEach(cat=>{
    const k=cat.dataset.cat;
    const rows=(ranking[k]||[]);
    const el=cat.querySelector('.qp-mrank-rows');
    if(!el)return;
    if(!rows.length){el.innerHTML='<span style="color:rgba(255,255,255,0.35)">—</span>';return;}
    el.innerHTML=rows.map((e,i2)=>{
      const me=(typeof myName!=='undefined')&&e.name===myName;
      const style=me?'display:flex;gap:0.4rem;align-items:baseline;color:#ffd700;font-weight:900':'display:flex;gap:0.4rem;align-items:baseline';
      return '<div style="'+style+'"><span style="opacity:0.6;width:1.1em">'+(i2+1)+'</span><span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:90px">'+esc(e.name)+'</span><span>'+qpFmtM(e.m)+'</span></div>';
    }).join('');
  });
}
socket.on('qp_ranking',({ranking})=>{
  qpRenderMRanking(ranking);
});
socket.on('qp_invite_received',({fromId,fromName,roomId:rid})=>{
  qpShowInvite(fromId,fromName,rid);
});
socket.on('qp_invite_result',({ok,msg})=>{if(msg)addChatSystem(msg);});
socket.on('qp_duo_partner',({ids,host})=>{
  if(Array.isArray(ids)&&ids.includes(socket.id)){
    qpDuoPartnerId=ids.find(id=>id!==socket.id)||null;
    quickPlayMode=true;
    isHost=host===socket.id;
    showScreen('quickplay');
    qpEnsureStarfield();
    socket.emit('qp_get_state');
  }
});
socket.on('qp_state',({roomId:rid,host,started,players,roomSettings:rs,rankedMode:ranked})=>{
  socket.emit('qp_ranking_get'); // QP mランキング要求
  if(typeof ranked==='boolean')rankedMode=ranked;
  qpRoomId=rid;roomId=rid;_lastUsedRoomId=rid;
  qpPlayers=players||[];qpPlayerMap={};
  qpPlayers.forEach(p=>qpPlayerMap[p.id]=p);
  isHost=(socket.id===host);
  // ソロのクイックプレイ: 他に人間がいなければ自分がホスト扱い（PLAYボタンを出す）
  const otherHumans=(players||[]).filter(p=>!p.isBot&&p.id!==socket.id);
  if(!started&&otherHumans.length===0)isHost=true;
  else if(started&&!isHost){}
  document.getElementById('qp-room-id').textContent=rid||'------';
  const layout=document.getElementById('qp-layout');if(layout)layout.className='showing-both';
  try{ _syncModSelectUI(); }catch(e){}
  const pt=document.getElementById('qp-play-btn');
  if(pt)pt.style.display=isHost&&!started?'block':'none';
  _qpSyncModeButtons();
  const msw=document.getElementById('qp-mode-select-wrap');
  if(msw)msw.style.display=started?'none':'flex';
  const ps=document.getElementById('qp-status-msg');
  if(ps)ps.textContent=started?'MATCH IN PROGRESS...':'試合前 — ボットのプレイを観戦できます';
  // サーバーからのルーム設定を反映（duo のオン/オフの正はサーバー側）
  if(rs)roomSettings={...roomSettings,...rs};
  qpSyncDuoPanel(!started);
  qpRenderLeaderboard();
  qpEnsureStarfield();
  syncRankBadge();
  const me=qpPlayerMap[socket.id];
  if(me){qpMyLastServerM=me.m;qpMyLevel=me.level||1;qpMyXp=me.xp||0;qpMyTargetedBy=me.targetedBy||0;qpLastClearGain=me.clearGain||0;qpMyPenaltyMult=me.penaltyMult||0;qpMyMission=me.mission||null;qpDuoPartnerId=me.partnerId||null;_qpDropSetMode(!!me.dropMode,me.m);}
  if(started && !qpGameStarted){
    qpMissionRuntime=null;
    _qpMissionLastTick=0;
  }
  qpGameStarted=started;
  qpMissionPanelSync();
  if(!qpSelectedId)qpSelectCurrentPlayer();
});

socket.on('ranked_state',(data)=>{ rankedMode=true; applyRankState(data); });
socket.on('ranked_abandon',(data)=>{
  if(data&&data.after)applyRankState({tr:data.after.tr,rank:data.rank,internalRate:data.after.internalRate});
  lastRankResult={rankResult:data};
});

socket.on('qp_update',({players,started})=>{
  if(!Array.isArray(players))return;
  qpPlayers=players;qpPlayerMap={};
  qpPlayers.forEach(p=>qpPlayerMap[p.id]=p);
  const me=qpPlayerMap[socket.id];
  if(me){
    // drop mode: 高度(m)はサーバーが権威なので常にサーバー値を上書きする。
    // 間の降下は _qpDropAltNow() が壁時計でローカル補間するので描画は滑らかになる。
    if(me.dropMode!==undefined)_qpDropSetMode(!!me.dropMode);
    if(me.m!==undefined)_qpDropSetAlt(me.m);
    qpMyLastServerM=me.m;
    qpMyLevel=me.level||1;
    qpMyXp=me.xp||0;
    qpMyTargetedBy=me.targetedBy||0;
    qpMyPenaltyMult=me.penaltyMult||0;
    qpMyMission=me.mission||null;
    qpDuoPartnerId=me.partnerId||null;
    // 白い+Nは「ライン消去でmが上がった時だけ」（受動的な上昇では出さない）
    const cg=me.clearGain||0;
    if(cg-qpLastClearGain>0.4){
      // ローカルで即時ポップ済み（表示から0.9秒以内）なら二重表示しない
      if(performance.now()-_qpLastLocalGainMs>900){
        if(qpDuoGainActive())qpDuoPushGain(cg-qpLastClearGain,'me');else qpPushGain(cg-qpLastClearGain);
      }
      _qpMBounce=1; // 白い数字でmが上がった → m表示が飛び跳ねる
      // ローカルで即時発火済みなら二重加算しない（遅延なしライン消去対応）
      if(performance.now()-_qpLastLocalClearMs>900){
        _qpStarSpeedTgt=Math.max(_qpStarSpeedTgt,Math.min(4,0.3+(cg-qpLastClearGain)*0.18));
        // ライン消去で m が上がった分、星の海もその分下に流す
        qpStarDrop+=Math.min(240,(cg-qpLastClearGain)*14);
        _qpSteamBoost=Math.min(2.2,_qpSteamBoost+0.4);
      }
    }
    qpLastClearGain=cg;
    if(qpDuoGainActive()&&qpDuoPartnerId){
      const pt=qpPlayerMap[qpDuoPartnerId];
      const pcg=pt?(pt.clearGain||0):0;
      if(pcg-qpLastPartnerClearGain>0.4)qpDuoPushGain(pcg-qpLastPartnerClearGain,'partner');
      qpLastPartnerClearGain=pcg;
    }
  }
  const meDead=!!(qpPlayerMap[socket.id]&&qpPlayerMap[socket.id].alive===false);
  if(started===false){
    const pt=document.getElementById('qp-play-btn');
    if(pt&&isHost)pt.style.display='block';
    const ps=document.getElementById('qp-status-msg');
    if(ps)ps.textContent='試合前 — ボットのプレイを観戦できます';
    qpSyncDuoPanel(true);
  } else if(meDead&&isHost){
    // duo等で自分が死亡して試合が継続中でも、ロビーから再スタートできる
    const pt=document.getElementById('qp-play-btn');
    if(pt)pt.style.display='block';
    const ps=document.getElementById('qp-status-msg');
    if(ps)ps.textContent='死亡 — PLAYで新しい試合を開始できます';
  }
  qpRenderLeaderboard();
  if(qpSelectedId&&qpPlayerMap[qpSelectedId]){
    const nm=document.getElementById('qp-preview-name');
    const sp=qpPlayerMap[qpSelectedId];
    if(nm)nm.textContent=(sp.name||'---')+'   |   m '+qpFmtM(sp.m)+'   Lv.'+(sp.level||1)+qpMissionLabel(sp);
  }
});

// 10行以上のゴミ投入前の警告（12角星・赤枠・黄色「!」・回転）
let qpWarnHoleCol=-1; // windup警告のゴミ穴位置（Last Standの矢印表示用）
socket.on('qp_garbage_warning',({lines,warnMs,holeCol})=>{
  qpWarnUntil=performance.now()+(warnMs||3000);
  qpWarnLines=lines||0;
  qpWarnHoleCol=(typeof holeCol==='number')?holeCol:-1;
});

// 累計40ラインのmボーナス → 「bonus!」表示
socket.on('qp_line_bonus',()=>{ try{qpPushBonus();}catch(e){} });

// LEADER: 白い数字50突破（サーバー検出・+10mボーナス付き）→ 10秒間の演出
socket.on('qp_leader',({ids})=>{
  if(!Array.isArray(ids)||!ids.includes(socket.id))return;
  _qpLeaderStart=performance.now();
  _qpLeaderUntil=_qpLeaderStart+10000;
});

// 試合終了 → 全員生き返り（プレビューをクリアして試合前に戻る）
socket.on('qp_reset',({players})=>{
  qpBoards={};
  qpSelectedId=null;
  qpWarnUntil=0;qpWarnLines=0;qpWarnHoleCol=-1;
  _qpHideReviveUI();
  qpMatchReset();
  qpResetMissionRuntime();
  _qpHardDuoEvent=null;
  const nm=document.getElementById('qp-preview-name');if(nm)nm.textContent='---';
  if(Array.isArray(players)){
    qpPlayers=players;
    qpPlayerMap={};
    players.forEach(p=>qpPlayerMap[p.id]=p);
    const me=qpPlayerMap[socket.id];
    if(me){qpMyLastServerM=me.m;qpMyLevel=me.level||1;qpMyXp=me.xp||0;qpMyTargetedBy=me.targetedBy||0;qpLastClearGain=me.clearGain||0;qpDuoPartnerId=me.partnerId||null;qpLastPartnerClearGain=qpDuoPartnerId&&qpPlayerMap[qpDuoPartnerId]?(qpPlayerMap[qpDuoPartnerId].clearGain||0):0;qpMyPenaltyMult=me.penaltyMult||0;qpMyMission=me.mission||null;}
  }
  qpMissionPanelSync();
  qpRenderLeaderboard();
});

// ── duo: 復活システム ────────────────────────────────────────────
// 相方がダウン → 自分が10回ラインを消すまで待機/バナー
socket.on('qp_revive_wait',({deadId,deadName,byId,remaining,isBot,mission})=>{
  if(deadId===socket.id){qpResetMissionRuntime();qpShowReviveWait(remaining||10,!!mission);}
  else if(byId===socket.id){qpShowPartnerDown(remaining||10,!!mission);}
  if(deadName)addChatSystem(mission?`💀 ${deadName} がダウン — 相方がミッションを達成すると復活`:`💀 ${deadName} がダウン — 相方が10回ラインを消すと復活`);
});
socket.on('qp_revive_progress',({deadId,byId,remaining})=>{
  if(remaining===undefined||remaining===null)return;
  if(deadId===socket.id){const el=document.getElementById('qp-revive-remaining');if(el)el.textContent=remaining;}
  else if(byId===socket.id){qpShowPartnerDown(remaining);}
});
socket.on('qp_revive_done',({id,name,isBot})=>{
  _qpHidePartnerDown();
  if(id===socket.id)_qpHideReviveWait();
  if(name)addChatSystem(`💖 ${name} が復活！`);
  // 復活したbotの盤面からELIMINATED表示を消して再表示する
  if(renderer&&renderer.opponentRevive)renderer.opponentRevive(id);
});
// QP イベント
socket.on('qp_hard_duo_event',({event,duration,endsAt})=>{
  if(event){
    _qpHardDuoEvent = { id: event.id, name: event.name, desc: event.desc, messiness: event.messiness, until: endsAt || Date.now() + duration, shownAt: Date.now() };
    addChatSystem(`⚡ QPイベント: ${event.name} — ${event.desc}`);
    if(event.noRevive){
      _qpHideReviveUI();
      _qpHidePartnerDown();
    }
  }else{
    _qpHardDuoEvent = null;
    if(gameState)gameState._hardDuoBottomGarbage=null;
  }
});
socket.on('qp_hard_duo_permanent_garbage',({lines})=>{
  if(!gameState||!lines)return;
  gameState._queuePermanentRise(lines);
});
// 通常ボットの自動復活（5秒後）
socket.on('qp_bot_revive',({id,name})=>{
  if(renderer&&renderer.opponentRevive)renderer.opponentRevive(id);
  if(name)addChatSystem(`🤖 ${name} が復活！`);
});
// 自分が復活 → 空の盤面でローカルゲームを作り直す（カウントダウン無し）
socket.on('qp_revive',({id,bagSeed})=>{
  if(id!==socket.id)return;
  _qpHideReviveUI();
  qpResetMissionRuntime();
  // ロビーへ戻った後は再入しない（ゲーム画面にいる時のみ復活で再開）
  if(quickPlayMode&&gameApp&&!qpMatchEnded){
    qpMatchEnded=false;
    initGame(roomPlayers,bagSeed);
  }
});


function setupSpectatorView(players,host,qpm){
  roomPlayers=players;
  if(host!==undefined&&host!==null)isHost=(socket.id===host);
  isSpectator=true;
  if(qpm)quickPlayMode=true;
  const oldBanner=document.getElementById('spectate-banner');if(oldBanner)oldBanner.remove();
  const oldForce=document.getElementById('force-end-btn');if(oldForce)oldForce.remove();
  showScreen('game');
  showDpad(false);
  const container=document.getElementById('pixi-container');
  container.innerHTML='';
  const W=container.clientWidth||window.innerWidth,H=container.clientHeight||window.innerHeight;
  const _dpr=Math.max(1,window.devicePixelRatio||1); // 端末DPR上限で過剰スーパーサンプリング防止
 gameApp=new PIXI.Application({width:W,height:H,backgroundColor:0x030712,backgroundAlpha:1,transparent:(typeof _bgImageUrl!=='undefined'&&!!_bgImageUrl),powerPreference:'high-performance',antialias:settings.quality==='high'||settings.quality==='ultra',resolution:Math.min(_dpr,2),autoDensity:true});
  gameApp.ticker.maxFPS = settings.maxFPS||144;
  container.appendChild(gameApp.view);
  _applyBgImage();
  gameState=null;
  renderer=new SpectatorRenderer(gameApp,players);
  players.forEach(p=>{
    const d=renderer.opBoardData[p.id];
    if(d&&p.board)d.board=p.board;
  });
  renderer.drawAll();
  let _specLast=performance.now();
  gameApp.ticker.add(()=>{const _now=performance.now();const _dt=Math.min(_now-_specLast,50);_specLast=_now;renderer.update(_dt);});
  const banner=document.createElement('div');
  banner.id='spectate-banner';
  banner.style.cssText='position:fixed;top:10px;left:50%;transform:translateX(-50%);background:rgba(255,190,11,0.15);border:1px solid rgba(255,190,11,0.5);color:#ffbe0b;padding:0.4rem 1.2rem;border-radius:20px;font-family:Orbitron,sans-serif;font-size:0.75rem;letter-spacing:0.1em;z-index:100;pointer-events:none;';
  banner.textContent='👁 SPECTATING';
  document.body.appendChild(banner);
  if(isHost){
    const fbtn=document.createElement('button');
    fbtn.id='force-end-btn';
    fbtn.textContent='⏹ FORCE END';
    fbtn.style.cssText='position:fixed;top:10px;right:12px;background:rgba(255,0,110,0.2);border:1px solid rgba(255,0,110,0.6);color:#ff006e;padding:0.4rem 1rem;border-radius:8px;font-family:Orbitron,sans-serif;font-size:0.7rem;cursor:pointer;z-index:100;letter-spacing:0.05em;';
    fbtn.onclick=forceEndGame;
    document.body.appendChild(fbtn);
  }
}

// 観戦モード: 試合中に入室した場合
socket.on('spectate_joined',({roomId:rid,players,host,quickPlayMode:qpm})=>{
  roomId=rid;_lastUsedRoomId=rid;
  _joinedAsSpectator=true;
  _syncSpectateSwitchUI();
  addChatSystem('👁 Spectating match in progress...');
  setupSpectatorView(players,host,qpm);
});

function forceEndGame(){
  if(!confirm('試合を強制終了しますか？')) return;
  socket.emit('force_end_game');
}

function updateRoomSettingsUI(rs){
  const mr=document.getElementById('mutation-rate-input');if(mr){mr.value=rs.mutationRate??60;document.getElementById('mutation-rate-val').textContent=(rs.mutationRate??60)+'%';}
  const gb=document.getElementById('gravity-base-input');if(gb){gb.value=rs.gravityBase??1000;document.getElementById('gravity-base-val').textContent=(rs.gravityBase??1000)+'ms';}
  const gd=document.getElementById('gravity-dec-input');if(gd){gd.value=rs.gravityDec??80;document.getElementById('gravity-dec-val').textContent=(rs.gravityDec??80)+'ms';}
  const gm=document.getElementById('gravity-min-input');if(gm){gm.value=rs.gravityMin??50;document.getElementById('gravity-min-val').textContent=(rs.gravityMin??50)+'ms';}
  const ld=document.getElementById('lock-delay-input');if(ld){ld.value=rs.lockDelay??1000;document.getElementById('lock-delay-val').textContent=(rs.lockDelay??1000)+'ms';}
  const bl=document.getElementById('bot-level-input');if(bl){const bv=Math.max(1,Math.min(5,parseInt(rs.botLevel)||5));bl.value=bv;document.getElementById('bot-level-val').textContent=getBotLevelLabel(bv);}
  const btSel=document.getElementById('bot-type-select');if(btSel)btSel.value=(rs.botType==='allspin'||rs.botType==='coldclear'||rs.botType==='puyo'||rs.botType==='puyo_old')?rs.botType:'normal';
  const tmSel=document.getElementById('target-mode-select');if(tmSel)tmSel.value=(rs.targetMode==='spread')?'spread':'random';
  const bps=document.getElementById('bot-pps-input');if(bps){bps.value=rs.botPps??2.5;document.getElementById('bot-pps-val').textContent=(parseFloat(rs.botPps)||2.5).toFixed(1)+' PPS';}
  _cc2SyncInputs(rs);
  _puyoSyncInputs(rs);
  // duo設定はクイックプレイ専用: 通常ルームでは同期しない
  if(quickPlayMode)qpSyncDuoPanel(true);
  const sg=document.getElementById('shogi-toggle');if(sg)sg.checked=!!(rs.shogiMode);
  const soloTog=document.getElementById('solo-toggle');if(soloTog)soloTog.checked=!!(rs.soloMode);
  const asTog=document.getElementById('allspin-toggle');if(asTog)asTog.checked=!!(rs.allspinMode);
  const flTog=document.getElementById('fortyline-toggle');if(flTog)flTog.checked=!!(rs.fortyLineMode);
  const chTog=document.getElementById('cheese-toggle');if(chTog)chTog.checked=!!(rs.cheeseMode);
  const blTog=document.getElementById('blitz-toggle');if(blTog)blTog.checked=!!(rs.blitzMode);
  const fwTog=document.getElementById('fourwide-toggle');if(fwTog)fwTog.checked=!!(rs.fourWideMode);
  const ptTog=document.getElementById('puyotet-toggle');if(ptTog)ptTog.checked=!!(rs.puyotetMode);
  const bmTog=document.getElementById('bomb-toggle');if(bmTog)bmTog.checked=!!(rs.bombMode);
  const smTog=document.getElementById('slowmode-toggle');if(smTog)smTog.checked=!!(rs.slowMode);
  const s1Tog=document.getElementById('season1-toggle');if(s1Tog)s1Tog.checked=!!(rs.season1Mode);
  const bcTog=document.getElementById('batchcombo-toggle');if(bcTog)bcTog.checked=!!(rs.batchComboMode);
  const spTog=document.getElementById('sevenpoint-toggle');if(spTog)spTog.checked=!!(rs.sevenPointMode);
  const recTog=document.getElementById('record-training-toggle');if(recTog)recTog.checked=!!(rs.recordTraining);
  const brInput=document.getElementById('board-rows-input');
  const brVal=document.getElementById('board-rows-val');
  if(brInput){brInput.value=rs.boardRows??20;if(brVal)brVal.textContent=rs.boardRows??20;}
  const gmInput=document.getElementById('garbage-mult-input');
  const gmVal=document.getElementById('garbage-mult-val');
  if(gmInput){gmInput.value=rs.garbageMultiplier??5;if(gmVal)gmVal.textContent=rs.garbageMultiplier??5;}
  const mdInput=document.getElementById('mult-delay-input');
  const mdVal=document.getElementById('mult-delay-val');
  if(mdInput){mdInput.value=rs.multiplierDelayMin??1.6;if(mdVal)mdVal.textContent=(rs.multiplierDelayMin??1.6).toFixed(1);}
  const miInput=document.getElementById('mult-interval-input');
  const miVal=document.getElementById('mult-interval-val');
  if(miInput){miInput.value=rs.multiplierIntervalSec??1;if(miVal)miVal.textContent=(rs.multiplierIntervalSec??1).toFixed(1);}
  const mrInput=document.getElementById('mult-rate-input');
  const mrVal=document.getElementById('mult-rate-val');
  if(mrInput){mrInput.value=rs.multiplierRate??0.03;if(mrVal)mrVal.textContent=(rs.multiplierRate??0.03).toFixed(3);}
  // Bot不可設定のときはAdd Botを無効化
  const addBtn=document.getElementById('add-bot-btn');
  const customCodeSection=document.querySelector('#host-settings-wrap .hs-panel>div:last-child');
  const rows=rs.boardRows||20;
  if(addBtn){
    if(rows!==20){
      addBtn.disabled=true;addBtn.style.opacity='0.3';addBtn.style.cursor='not-allowed';
      addBtn.title='Board Heightが20以外のときはBotを追加できません';
      if(customCodeSection)customCodeSection.style.display='none';
    }else{
      addBtn.disabled=false;addBtn.style.opacity='';addBtn.style.cursor='';
      addBtn.title='';
      if(customCodeSection)customCodeSection.style.display='';
    }
  }
  const vo=document.getElementById('settings-view-content');
  if(vo&&rs){
    const modeStr=mutationMode?`ON (${rs.mutationRate??60}%)`:'OFF';
    const spd=rs.gravityBase??1000;
    const spdLabel=spd>=1500?'SLOW':spd>=900?'NORMAL':spd>=500?'FAST':'VERY FAST';
    const bots=roomPlayers.filter(p=>p.isBot);
    const botStr=bots.length>0?bots.map(b=>`${b.name} ${botTypeLabel(b.botType,b.botLevel)}`).join(', '):'None';
    const gmLabel=rs.puyotetMode?`×${rs.garbageMultiplier??5}`:'—';
    const md=(rs.multiplierDelayMin??1.6).toFixed(1)+'min';const mi=(rs.multiplierIntervalSec??1).toFixed(1)+'s';const mr=(rs.multiplierRate??0.03).toFixed(3);
vo.innerHTML=`<div class="settings-view-row"><span>⚡ Mutation</span><span style="color:var(--neon-cyan)">${modeStr}</span></div><div class="settings-view-row"><span>⏩ Speed</span><span style="color:var(--neon-yellow)">${spdLabel}</span></div><div class="settings-view-row"><span>🔒 Lock Delay</span><span style="color:var(--neon-yellow)">${rs.lockDelay??1000}ms</span></div><div class="settings-view-row"><span>🤖 BOT(s)</span><span style="color:var(--neon-cyan)">${botStr}</span></div><div class="settings-view-row"><span>📏 Board Height</span><span style="color:var(--neon-cyan)">${rows}</span></div><div class="settings-view-row"><span>🔄 Garbage Rate</span><span style="color:var(--neon-yellow)">${gmLabel}</span></div><div class="settings-view-row"><span>⏱ Mult</span><span style="color:rgba(255,200,100,0.8)">${md}/${mi}/${mr}</span></div>${rs.shogiMode?'<div class="settings-view-row"><span>♟ Shogi</span><span style="color:var(--neon-yellow)">ON</span></div>':''}${rs.soloMode?'<div class="settings-view-row"><span>🎮 Solo</span><span style="color:var(--neon-cyan)">ON</span></div>':''}${rs.season1Mode?'<div class="settings-view-row"><span>🏆 Season1</span><span style="color:var(--neon-green)">ON</span></div>':''}${rs.cheeseMode?'<div class="settings-view-row"><span>🧀 Cheese</span><span style="color:var(--neon-yellow)">ON</span></div>':''}${rs.puyotetMode?'<div class="settings-view-row"><span>🍬 PuyoTet</span><span style="color:var(--neon-pink)">ON</span></div>':''}${rs.batchComboMode?'<div class="settings-view-row"><span>🔗 Batch Combo</span><span style="color:var(--neon-cyan)">ON</span></div>':''}${rs.sevenPointMode?'<div class="settings-view-row"><span>🏆 7-Point Match</span><span style="color:var(--neon-yellow)">ON</span></div>':''}${rs.recordTraining?'<div class="settings-view-row"><span>🔴 Recording</span><span style="color:#ff006e">ON</span></div>':''}`;
  }
}
function getBotLevelLabel(lvl){
  return ['','BEGINNER','EASY','STRONG','EXPERT','GOD'][lvl]||'STRONG';
}
function botTypeLabel(bt,lvl){
  return bt==='allspin'?'ALLSPIN':bt==='coldclear'?'COLD CLEAR':bt==='puyo'?'PUYO PUYO':bt==='puyo_old'?'PUYO PUYO (旧AI)':'Lv.'+(lvl||'?');
}
function _saveRoomSettings(){
  // duo系キーはクイックプレイ専用: 通常モードの保存には含めない
  const toSave={...roomSettings};
  if(!quickPlayMode){delete toSave.duoOn;delete toSave.duoHard;delete toSave.companionPps;delete toSave.dropMode;}
  try{localStorage.setItem('tetris_roomSettings',JSON.stringify(toSave));}catch(e){}
}
function updateRoomSetting(key,val){
  const boolKeys=['shogiMode','soloMode','recordTraining','allspinMode','fortyLineMode','cheeseMode','blitzMode','fourWideMode','puyotetMode','bombMode','slowMode','season1Mode','batchComboMode','sevenPointMode','duoOn','duoHard','dropMode','expertMode','qpPuyoBots'];
  const floatKeys=['multiplierDelayMin','multiplierIntervalSec','multiplierRate','companionPps','cc2B2b','cc2Combo','cc2Tspin','cc2Attack','puyoPowerMult'];
  const strKeys=['botType','targetMode'];
  // duo系キーはクイックプレイ専用: 通常ルームでは無視して反映しない
  if(!quickPlayMode&&['duoOn','duoHard','companionPps'].includes(key))return;
  let parsed;
  if(boolKeys.includes(key)) parsed=!!val;
  else if(strKeys.includes(key)) parsed=String(val);
  else if(floatKeys.includes(key)||key==='botPps') parsed=parseFloat(val)||0;
  else parsed=parseInt(val)||0;
  roomSettings[key]=parsed;
  socket.emit('set_room_settings',{[key]:parsed});
  updateRoomSettingsUI(roomSettings);
  _saveRoomSettings();
}

function addBot(){
  const lvl=parseInt(document.getElementById('bot-level-input')?.value)||roomSettings.botLevel||5;
  const type=document.getElementById('bot-type-select')?.value||roomSettings.botType||'normal';
  const pps=parseFloat(document.getElementById('bot-pps-input')?.value)||roomSettings.botPps||2.5;
  const botModWrap=document.getElementById('bot-mod-select');
  const botMods = botModWrap ? Array.from(botModWrap.querySelectorAll('input[type=checkbox][data-mod]:checked')).map(cb=>cb.dataset.mod).filter(Boolean) : [];
  const botMod = botMods[0] || 'none';
  const fi=document.getElementById('bot-code-input');
  const file=fi&&fi.files[0]?fi.files[0]:null;
  const fname=file?file.name.replace(/\.[^.]+$/, ''):null;
  if(file){
    // ファイルが選択されている場合、コードをadd_botと同時に送信する（競合状態を回避）
    const reader=new FileReader();
    reader.onload=(e)=>{
      const code=e.target.result;
      document.getElementById('bot-code-status').textContent='✅ Uploaded: '+file.name;
      _hasCustomBotCode=true;
      if(typeof updateBotList==='function')updateBotList(roomPlayers);
      socket.emit('add_bot',{botLevel:lvl,botType:type,botPps:pps,botFileName:fname,botMod,botMods});
    };
    reader.readAsText(file);
  } else {
    socket.emit('add_bot',{botLevel:lvl,botType:type,botPps:pps,botFileName:fname,botMod,botMods});
  }
}

function setBotMod(botId, mod){
  const botModWrap=document.getElementById('bot-mod-select');
  const botMods = botModWrap ? Array.from(botModWrap.querySelectorAll('input[type=checkbox][data-mod]:checked')).map(cb=>cb.dataset.mod).filter(Boolean) : [];
  socket.emit('set_bot_mod',{botId,mod:botMods[0]||mod,mods:botMods});
  if(playerMods)playerMods[botId]=botMods[0]||'none';
}

let _hasCustomBotCode=false;

function uploadBotCode(){
  const input=document.getElementById('bot-code-input');
  const file=input&&input.files[0];
  if(!file)return;
  const reader=new FileReader();
  reader.onload=(e)=>{
    socket.emit('upload_bot_code',{code:e.target.result,filename:file.name.replace(/\.[^.]+$/,'')});
    document.getElementById('bot-code-status').textContent='✅ Uploaded: '+file.name;
    _hasCustomBotCode=true;
    if(typeof updateBotList==='function')updateBotList(roomPlayers);
  };
  reader.readAsText(file);
}

function clearBotCode(){
  document.getElementById('bot-code-input').value='';
  document.getElementById('bot-code-status').textContent='🗑 Cleared';
  _hasCustomBotCode=false;
  socket.emit('clear_bot_code');
}

function kickBot(botId){
  socket.emit('kick_bot',{botId});
}

function updateBotList(players){
  const bots=players.filter(p=>p.isBot);
  const el=document.getElementById('bot-list');
  if(!el)return;
  const modLabels = {doubleGarbage:'DG', allspin:'AS', warlock:'WL', laststand:'LS', badhole:'BH', backfire:'BF', blazing:'BZ', tower:'TW', helmet:'HM', rock:'RK', rebound:'RB', messiness:'MS', gravity:'GR', magic:'MG', dice:'DI', freefall:'FF', snow:'SN', end:'EN', block:'BK'};
  const modColors = {doubleGarbage:'#ffbe0b', allspin:'#cc00ff', warlock:'#7700ff', laststand:'#ff5500', badhole:'#00ffaa', backfire:'#ff3b3b', blazing:'#ff8c00', tower:'#ff9a00', helmet:'#ff4488', rock:'#3b82f6', rebound:'#ff006e', messiness:'#a3e635', gravity:'#22d3ee', magic:'#d946ef', dice:'#f97316', freefall:'#38bdf8', snow:'#7dd3fc', end:'#a78bfa', block:'#ff3333'};
  el.innerHTML=bots.map(b=>{
    const list = playerModLists && playerModLists[b.id] ? playerModLists[b.id].filter(m=>m&&m!=='none') : (playerMods && playerMods[b.id] ? [playerMods[b.id]] : [b.mod||'none']);
    const activeMods = list.filter(m=>m&&m!=='none');
    const mod = activeMods.length ? activeMods : (playerMods&&playerMods[b.id]||b.mod||'none');
    const modOpts=['none','doubleGarbage','allspin','warlock','laststand','badhole','backfire','blazing','tower','helmet','rock','rebound','messiness','gravity','magic','dice','freefall','snow','end','block'];
    const modSel=isHost?`<select onchange="setBotMod('${b.id}',this.value)" style="background:rgba(0,20,30,0.9);color:#00f5ff;border:1px solid rgba(0,245,255,0.25);border-radius:4px;padding:0.1rem 0.3rem;font-size:0.65rem;margin-left:0.3rem">${modOpts.map(o=>`<option value="${o}" ${o===mod?'selected':''}>${o==='none'?'なし':(modLabels[o]||o)}</option>`).join('')}</select>`:`<span style="font-size:0.6rem;color:${modColors[mod]||'#fff'};background:rgba(255,255,255,0.1);border-radius:3px;padding:0 4px;margin-left:4px;font-weight:700">${modLabels[mod]||mod}</span>`;
    const modBadge = activeMods.length ? activeMods.map(m=>`<span style="font-size:0.55rem;color:${modColors[m]||'#fff'};background:rgba(255,255,255,0.1);border-radius:2px;padding:0 3px;margin:0 2px;font-weight:700">${modLabels[m]||m}</span>`).join(' / ') : (mod!=='none'?`<span style="font-size:0.6rem;color:${modColors[mod]||'#fff'};background:rgba(255,255,255,0.1);border-radius:3px;padding:0 4px;margin-left:4px;font-weight:700">${modLabels[mod]||mod}</span>`:'');
    return `<div style="display:flex;align-items:center;justify-content:space-between;padding:0.3rem 0;border-bottom:1px solid rgba(255,255,255,0.05)"><span style="color:rgba(255,255,255,0.7);font-size:0.75rem">${esc(b.name)} <span style="color:var(--neon-yellow)">${botTypeLabel(b.botType,b.botLevel)}</span>${mod!=='none'&&!isHost?'<span style="font-size:0.6rem;color:'+modColors[mod]+';background:rgba(255,255,255,0.1);border-radius:3px;padding:0 4px;margin-left:4px;font-weight:700">'+modLabels[mod]+'</span>':''}${_hasCustomBotCode?'<span style="color:#00f5ff;font-size:0.6rem;margin-left:0.3rem">[CUSTOM]</span>':''}</span><span style="display:flex;align-items:center">${modBadge}${modSel}<button onclick="kickBot('${b.id}')" style="background:rgba(255,0,110,0.2);border:1px solid rgba(255,0,110,0.4);color:#ff006e;border-radius:4px;padding:0.15rem 0.5rem;cursor:pointer;font-size:0.7rem;margin-left:0.3rem">KICK</button></span></div>`;
  }).join('');
}

function updatePlayerList(players){
  document.getElementById('player-list').innerHTML=players.map((p,i)=>{
    const mode = (playerModes[p.id] || 'tetris').toUpperCase();
    const modeColor = mode==='TETRIS'?'var(--neon-cyan)':'var(--neon-pink)';
    const mod = playerMods[p.id] || 'none';
    const modLabels = {doubleGarbage:'DG', allspin:'AS', warlock:'WL', laststand:'LS', badhole:'BH', backfire:'BF', blazing:'BZ', tower:'TW', helmet:'HM', rock:'RK', rebound:'RB', messiness:'MS', gravity:'GR', magic:'MG', dice:'DI', freefall:'FF', snow:'SN', end:'EN', block:'BK'};
    const modColors = {doubleGarbage:'#ffbe0b', allspin:'#cc00ff', warlock:'#7700ff', laststand:'#ff5500', badhole:'#00ffaa', backfire:'#ff3b3b', blazing:'#ff8c00', tower:'#ff9a00', helmet:'#ff4488', rock:'#3b82f6', rebound:'#ff006e', messiness:'#a3e635', gravity:'#22d3ee', magic:'#d946ef', dice:'#f97316', freefall:'#38bdf8', snow:'#7dd3fc', end:'#a78bfa', block:'#ff3333'};
    const modBadge = mod!=='none'?`<span style="font-size:0.6rem;color:${modColors[mod]||'#fff'};background:rgba(255,255,255,0.1);border-radius:3px;padding:0 4px;margin-left:4px;font-weight:700">${modLabels[mod]||mod}</span>`:'';
    return `<div class="player-item">
      <div class="player-avatar" style="${p.isBot?'background:rgba(255,190,11,0.2);border-color:rgba(255,190,11,0.5);color:#ffbe0b':''}">${p.name[0].toUpperCase()}</div>
      <div style="display:flex;flex-direction:column;margin-left:0.5rem">
        <span style="font-weight:700">${p.name}${p.isBot?` <span style="color:var(--neon-yellow);font-size:0.7rem">${botTypeLabel(p.botType,p.botLevel)}</span>`:''}${modBadge}</span>
        <span style="font-size:0.6rem;color:${modeColor};letter-spacing:0.1em">${mode}</span>
      </div>
      ${i===0&&!p.isBot?'<span class="host-badge">HOST</span>':''}
    </div>`;
  }).join('');
  updateBotList(players);
}

// ---- Countdown then start ----
socket.on('game_start',async ({players,bagSeed,mutationMode:mu,mutationSeed:ms,roomSettings:rs,shogiMode:sm,isSolo:solo,allspinMode:asm,fortyLineMode:flm,cheeseMode:chm,blitzMode:blm,fourWideMode:fwm,puyotetMode:ptm,batchComboMode:bcm,sevenPointMode:spm,pointMatch:pmatch,quickPlayMode:qpm,rankedMode:rkm,rankPointMatch:rpm,boardRows:br,playerModes:pm,playerMods:pmod,midJoin:mj})=>{
  // 途中参加: 進行中の試合にそのまま合流する（ガードは素通り）
  if(mj){ qpAwaitingStart=false; qpStartRequested=true; }
  // 死亡→ロビー復帰後の自動再開を遮断する（自分がPLAYを押した場合のみ許可）
  else if(qpAwaitingStart&&!qpStartRequested&&isHost){
    console.log('[QP] auto game_start ignored (waiting for explicit PLAY)');
    qpStartRequested=false;
    return;
  }
  qpAwaitingStart=false;
  qpStartRequested=false;
  // ゲーム開始時は非アクティブタイマーをクリア
  if(_roomInactivityTimer)clearTimeout(_roomInactivityTimer);
  _removeInactivityBtn();
  const rcOverlay=document.getElementById('round-curtain-overlay');if(rcOverlay)rcOverlay.classList.remove('open');
  // 観戦モードをリセット（前の試合で観戦モードになっていた場合）
  if(!_joinedAsSpectator)isSpectator=false;
  const sb=document.getElementById('spectate-banner');if(sb)sb.remove();
  roomPlayers=players;
  mutationMode=!!mu;
  mutationSeed=ms||0;
  shogiMode=!!sm;
  isSoloGame=!!solo;
  allspinMode=!!asm;
  fortyLineMode=!!flm;
  blitzMode=!!blm;
  cheeseMode=!!chm;
  fourWideMode=!!fwm;
  puyotetMode=!!ptm;
  bombMode=!!(rs&&rs.bombMode);
  slowMode=!!(rs&&rs.slowMode);
  season1Mode=!!(rs&&rs.season1Mode);
  batchComboMode=!!bcm;
  pointMatch=pmatch||null;
  if(pm) playerModes=pm;
  if(pmod) playerMods=pmod;
  if(rs)roomSettings={...roomSettings,...rs};
  quickPlayMode=!!(qpm||(rs&&rs.quickPlayMode));
  rankedMode=!!rkm||!!(rs&&rs.rankedMode);
  if(rankedMode){quickPlayMode=false;lastRankResult=null;}
  if(rankedMode&&rpm){rankPointTarget=rpm.target||rankPointTarget;rankPoints=rpm.points||{};}
  syncRankBadge();
  if(rankedMode){
    const qh=document.getElementById('qp-hud');if(qh)qh.style.display='none';
    const qr=document.getElementById('qp-rank');if(qr)qr.style.display='none';
    const rh=document.getElementById('ranked-hud');if(rh)rh.style.display='flex';
    qpMatchEnded=false;_qpMatchStartMs=performance.now();qpDestroyStarfield();
    startRankedStatsTicker();
  } else if(quickPlayMode){qpMatchReset();qpResetMissionRuntime();qpMatchEnded=false;_qpMatchStartMs=performance.now();qpDestroyStarfield();}
  if(_joinedAsSpectator){setupSpectatorView(players,null,quickPlayMode);return;}
  // ── MOD: Snow ── 4x4から開始し、送ったラインに応じて盤面が広がる（ぷよ側では無効）
  const _isPuyoSelf = (pm&&pm[myId]==='puyo')||(playerModes&&playerModes[myId]==='puyo')||myGameMode==='puyo';
  const _snowOn = !_isPuyoSelf && (myHasMod('snow') || !!(pmod && pmod[socket.id]==='snow'));
  snowCols = _snowOn ? 4 : 0;
  ROWS = _snowOn ? 4 : Math.max(20,Math.min(100,parseInt(br)||20));
  _pieceCounter=0;
  // リプレイ記録開始（クイックプレイもローカル保存できるように記録する）
  if(!fortyLineMode&&!cheeseMode&&!blitzMode){
    ReplayRecorder.start({
      players, bagSeed, myId, playerName: myName,
      roomPlayers: [...roomPlayers],
      mode: rankedMode ? 'ranked' : quickPlayMode ? 'quickplay' : (roomSettings.puyotetMode?'puyotet':'multi'),
      dropMode: !!(roomSettings&&roomSettings.dropMode),
    });
  }
  showScreen('game');
  showDpad(true);
  setupDpadButtons();
  const s20Btn=document.getElementById('send20lines-btn');
  if(s20Btn)s20Btn.style.display=isHost?'block':'none';
  if(allspinMode){
    await showCountdown(bagSeed,()=>initAllSpinGame(players,bagSeed));
  } else if(fortyLineMode){
    await showCountdown(bagSeed,()=>initFortyLineGame(players,bagSeed));
  } else if(cheeseMode){
    await showCountdown(bagSeed,()=>initCheeseGame(players,bagSeed));
  } else if(blitzMode){
    await showCountdown(bagSeed,()=>initBlitzGame(players,bagSeed));
  } else if((pm&&pm[myId]==='puyo')||(playerModes&&playerModes[myId]==='puyo')||myGameMode==='puyo'){
    // サーバーが playerModes で判定した値を優先する。ローカルの myGameMode は
    // backToLobby で tetris に戻るため 古くなることがある。
    await showCountdown(bagSeed,()=>initPuyoGame(players,bagSeed));
  } else {
    await showCountdown(bagSeed,()=>initGame(players,bagSeed));
  }
  if(sm)addChatSystem('♟ SHOGI MODE: BOT responds to each of your moves!');
  if(solo)addChatSystem('🎮 SOLO MODE — survive as long as possible!');
  if(quickPlayMode)addChatSystem('🏔 QUICK PLAY — 送ったライン数で山を登れ！');
  if(asm)addChatSystem('🌀 ALLSPIN MODE — スピンをマスターせよ！');
  if(flm)addChatSystem('📦 40 LINE MODE — 40ラインをできるだけ速くクリア！');
  if(chm)addChatSystem('🧀 CHEESE MODE — せり上がりゴミに耐えて40ラインクリア！');
  if(blm)addChatSystem('⚡ BLITZ MODE — 2分間でスコアを稼げ！');
  if(fwm)addChatSystem('◼ 4WIDE MODE — 横4列でプレイ！');
  if(ptm)addChatSystem('🍬 PUYOTET MODE — 足し算REN・即時ゴミ！');
  if(rs&&rs.bombMode)addChatSystem('💣 BOMB MODE — 穴にミノを置いて縦列のゴミを消して相手へ送れ！');
  if(rs&&rs.season1Mode)addChatSystem('🏆 SEASON1 MODE — B2B never breaks! Count-based bonus!');
  if(bcm)addChatSystem('🔗 BATCH COMBO MODE — コンボ中の攻撃を蓄積、終了時に一括送信！');
  if(rs&&rs.recordTraining)addChatSystem('🔴 Recording training data...');
  if(_hasCustomBotCode)addChatSystem('🤖 Bots are running CUSTOM AI code!');
});

const ANIM_SPEED = 1.0;

// PixiJS tickerのFPS上限を上げる（デフォルト60→120）
PIXI.Ticker.shared.maxFPS = settings.maxFPS||144; // 設定可能fps上限

// ---- Seeded RNG ----
function seededRng(seed){
  let s=seed>>>0;
  return function(){
    s=(Math.imul(s,1664525)+1013904223)>>>0;
    return s/0x100000000;
  };
}

async function showCountdown(bagSeed,cb){
  _recalcBoardSize(); // 4wideモードに応じてBOARD_W/Hを更新
  if(gameApp){try{gameApp.destroy(true);}catch(e){}gameApp=null;}
  const container=document.getElementById('pixi-container');
  container.innerHTML='';
  const W=container.clientWidth||window.innerWidth,H=container.clientHeight||window.innerHeight;
  const _dpr=Math.max(1,window.devicePixelRatio||1);
 gameApp=new PIXI.Application({width:W,height:H,backgroundColor:0x030712,backgroundAlpha:1,transparent:(typeof _bgImageUrl!=='undefined'&&!!_bgImageUrl),powerPreference:'high-performance',antialias:settings.quality==='high'||settings.quality==='ultra',resolution:Math.min(_dpr,2),autoDensity:true});
  gameApp.ticker.maxFPS = settings.maxFPS||144;
  container.appendChild(gameApp.view);
  _applyBgImage();
  gameState=new TetrisGame(bagSeed);
  gameState._defeatCallback = (result) => {
    addChatSystem('🔥 ' + (result === 'win' ? 'YOU DEFEATED THE OPPONENT!' : 'YOU WERE DEFEATED!'));
  };
  renderer=new GameRenderer(gameApp,roomPlayers,gameState);
  renderer.drawBoard();renderer.drawGhost();renderer.drawCurrent();
  renderer.drawNextPieces();renderer.drawHold();renderer.updateScoreUI();

  const wrap=document.createElement('div');
  wrap.style.cssText='position:absolute;inset:0;display:flex;align-items:center;justify-content:center;z-index:10;pointer-events:none;';
  const num=document.createElement('div');
  num.style.cssText='font-family:Orbitron,sans-serif;font-size:10rem;font-weight:900;color:#00f5ff;text-shadow:0 0 60px #00f5ff;';
  wrap.appendChild(num);container.appendChild(wrap);
  const colors=['#ff006e','#ffbe0b','#00f5ff'];
  let n=3;
  const tick=()=>{
    num.textContent=n;
    num.style.color=colors[n-1]||'#00f5ff';
    num.style.transition='none';num.style.transform='scale(2.5)';num.style.opacity='0';num.style.filter='blur(6px)';
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      num.style.transition='transform 0.45s cubic-bezier(0.17,0.67,0.35,1.25),opacity 0.3s,filter 0.35s';
      num.style.transform='scale(1)';num.style.opacity='1';num.style.filter='blur(0)';
    }));
    SFX.countdownBeep(n);
    setTimeout(()=>{num.style.transition='all 0.3s ease-in';num.style.opacity='0';num.style.filter='blur(4px)';},650);
    n--;
    if(n>0)setTimeout(tick,1000);
    else setTimeout(()=>{
      num.textContent='GO!';num.style.color='#ffbe0b';
      num.style.transition='none';num.style.transform='scale(2.5)';num.style.opacity='0';num.style.filter='blur(6px)';
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        num.style.transition='all 0.4s cubic-bezier(0.17,0.67,0.35,1.3)';
        num.style.transform='scale(1)';num.style.opacity='1';num.style.filter='blur(0)';
      }));
      SFX.countdownGo();
      setTimeout(()=>{wrap.remove();cb();},700);
    },1000);
  };
  tick();
}

// ---- Audio ----
let sfxVol=settings.sfxVolume/100;
const AudioCtx=window.AudioContext||window.webkitAudioContext;
let audioCtx=null;
function getAudio(){if(!audioCtx)audioCtx=new AudioCtx();return audioCtx;}
function playTone(freq,type,dur,vol=1,detuneCents=0){
  try{
    const ctx=getAudio(),osc=ctx.createOscillator(),g=ctx.createGain();
    osc.connect(g);g.connect(ctx.destination);
    osc.type=type;
    osc.frequency.setValueAtTime(freq,ctx.currentTime);
    if(detuneCents)osc.detune.setValueAtTime(detuneCents,ctx.currentTime);
    g.gain.setValueAtTime(vol*sfxVol,ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+dur);
    osc.start();osc.stop(ctx.currentTime+dur);
  }catch(e){}
}
function playNoise(dur,vol=0.3,bandFreq=800){
  try{const ctx=getAudio(),buf=ctx.createBuffer(1,ctx.sampleRate*dur,ctx.sampleRate),data=buf.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;const src=ctx.createBufferSource(),g=ctx.createGain(),f=ctx.createBiquadFilter();f.type='bandpass';f.frequency.value=bandFreq;src.buffer=buf;src.connect(f);f.connect(g);g.connect(ctx.destination);g.gain.setValueAtTime(vol*sfxVol,ctx.currentTime);g.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+dur);src.start();src.stop(ctx.currentTime+dur);}catch(e){}
}

// REN音程: ゲーム開始時にリセット、1RENごとに半音(2^(1/12)倍)上がる
let renSemitone=0;
const REN_BASE_FREQ=280; // 基準周波数

const SFX={
  move:()=>playTone(200,'square',0.04,0.25),
  rotate:()=>playTone(440,'square',0.07,0.35),
  lock:()=>{playNoise(0.1,0.45);playTone(100,'sawtooth',0.12,0.25);},
  spinLock:()=>{
    playNoise(0.04,0.9,1500);playTone(900,'square',0.03,0.7);
    setTimeout(()=>{playNoise(0.03,0.5,600);playTone(400,'sawtooth',0.05,0.3);},35);
  },
  clear1:()=>{playTone(523,'square',0.1,0.5);setTimeout(()=>playTone(659,'square',0.1,0.4),60);},
  clear2:()=>{[523,659,784].forEach((f,i)=>setTimeout(()=>playTone(f,'square',0.1,0.5),i*50));},
  clear3:()=>{[523,659,784,1047].forEach((f,i)=>setTimeout(()=>playTone(f,'square',0.1,0.55),i*45));},
  tetris:()=>{[523,659,784,1047,1319].forEach((f,i)=>setTimeout(()=>playTone(f,'square',0.13,0.65),i*45));setTimeout(()=>playNoise(0.25,0.3),200);},
  tspin:()=>{[700,550,400,700].forEach((f,i)=>setTimeout(()=>playTone(f,'sawtooth',0.09,0.55),i*55));},
  hardDrop:()=>{playTone(130,'sawtooth',0.09,0.5);playNoise(0.07,0.4);},
  hold:()=>playTone(320,'triangle',0.09,0.4),
  garbage:()=>{playTone(90,'sawtooth',0.18,0.5);playNoise(0.12,0.35,400);},
  garbageReceive:()=>{
    playTone(55,'sawtooth',0.35,0.65);playNoise(0.25,0.55,180);
    setTimeout(()=>playTone(75,'square',0.2,0.45),90);
    setTimeout(()=>playTone(60,'sawtooth',0.28,0.4),200);
  },
  gameover:()=>{[440,415,392,370,349,330].forEach((f,i)=>setTimeout(()=>playTone(f,'sawtooth',0.28,0.5),i*130));},
  // REN: ren数を直接受け取って半音計算 — グローバル変数不要で確実
  ren:(renCount)=>{
    // renCount=2から: 全音(2半音)ずつ上がる
    const semitone=(renCount-1)*2;
    const freq=REN_BASE_FREQ*Math.pow(2,semitone/12);
    playTone(freq,'square',0.15,0.6);
    if(renCount>=4)setTimeout(()=>playTone(freq*2,'square',0.08,0.3),45);
  },
  renReset:()=>{},
  b2b:()=>{playTone(880,'square',0.12,0.5);setTimeout(()=>playTone(1100,'square',0.09,0.35),80);},
  allClear:()=>{[523,659,784,1047,1319,1047,784,1319].forEach((f,i)=>setTimeout(()=>playTone(f,'square',0.12,0.75),i*55));},
  countdownBeep:(n)=>playTone(n===1?880:440,'square',0.14,0.55),
  countdownGo:()=>{[440,660,880,1100].forEach((f,i)=>setTimeout(()=>playTone(f,'square',0.12,0.7),i*70));},
  attack:()=>{playTone(220,'sawtooth',0.08,0.45);setTimeout(()=>playTone(330,'square',0.06,0.3),60);},
  // サイコロMOD: ライン消去エフェクト音（ダイスを振るような短い下降+上昇ジングル）
  dice:()=>{[880,740,880,1175].forEach((f,i)=>setTimeout(()=>playTone(f,'triangle',0.09,0.5),i*70));playNoise(0.12,0.3,900);},
};

// ---- Constants ----
const COLS=10,HIDDEN=7;let ROWS=20;
const COLS_4WIDE=4;
// ── MOD: サイコロ ── 硬直（エフェクト+操作不能+盤面崩落）時間 = 1.15秒
const DICE_FREEZE_MS=1150;
// ── MOD: Snow ── 動的盤面幅（0=非アクティブ。Snow中は4から最大20まで広がる）
let snowCols=0;
// ゲーム中の実効列数（4wide / Snowで切り替わる）
function getGameCols(){return snowCols>0?snowCols:(fourWideMode?COLS_4WIDE:COLS);}
// Sミノを黄緑(0x8BC34A)に変更
const PIECE_COLORS={I:0x00f5ff,O:0xffbe0b,T:0xcc00ff,S:0x8BC34A,Z:0xff006e,J:0x4361ee,L:0xff8500,G:0x445566,X:0x101014};
const PIECE_SHAPES={
  I:[[[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],[[0,0,1,0],[0,0,1,0],[0,0,1,0],[0,0,1,0]],[[0,0,0,0],[0,0,0,0],[1,1,1,1],[0,0,0,0]],[[0,1,0,0],[0,1,0,0],[0,1,0,0],[0,1,0,0]]],
  O:[[[0,1,1,0],[0,1,1,0],[0,0,0,0],[0,0,0,0]],[[0,1,1,0],[0,1,1,0],[0,0,0,0],[0,0,0,0]],[[0,1,1,0],[0,1,1,0],[0,0,0,0],[0,0,0,0]],[[0,1,1,0],[0,1,1,0],[0,0,0,0],[0,0,0,0]]],
  T:[[[0,1,0],[1,1,1],[0,0,0]],[[0,1,0],[0,1,1],[0,1,0]],[[0,0,0],[1,1,1],[0,1,0]],[[0,1,0],[1,1,0],[0,1,0]]],
  S:[[[0,1,1],[1,1,0],[0,0,0]],[[0,1,0],[0,1,1],[0,0,1]],[[0,0,0],[0,1,1],[1,1,0]],[[1,0,0],[1,1,0],[0,1,0]]],
  Z:[[[1,1,0],[0,1,1],[0,0,0]],[[0,0,1],[0,1,1],[0,1,0]],[[0,0,0],[1,1,0],[0,1,1]],[[0,1,0],[1,1,0],[1,0,0]]],
  J:[[[1,0,0],[1,1,1],[0,0,0]],[[0,1,1],[0,1,0],[0,1,0]],[[0,0,0],[1,1,1],[0,0,1]],[[0,1,0],[0,1,0],[1,1,0]]],
  L:[[[0,0,1],[1,1,1],[0,0,0]],[[0,1,0],[0,1,0],[0,1,1]],[[0,0,0],[1,1,1],[1,0,0]],[[1,1,0],[0,1,0],[0,1,0]]]
};
const KICK_JLSTZ={'0->1':[[-1,0],[-1,1],[0,-2],[-1,-2]],'1->0':[[1,0],[1,-1],[0,2],[1,2]],'1->2':[[1,0],[1,-1],[0,2],[1,2]],'2->1':[[-1,0],[-1,1],[0,-2],[-1,-2]],'2->3':[[1,0],[1,1],[0,-2],[1,-2]],'3->2':[[-1,0],[-1,-1],[0,2],[-1,2]],'3->0':[[-1,0],[-1,-1],[0,2],[-1,2]],'0->3':[[1,0],[1,1],[0,-2],[1,-2]]};
const KICK_I={'0->1':[[1,0],[-2,0],[-2,-1],[1,2]],'1->0':[[-1,0],[2,0],[-1,-2],[2,1]],'1->2':[[-1,0],[2,0],[-1,2],[2,-1]],'2->1':[[-2,0],[1,0],[-2,1],[1,-2]],'2->3':[[2,0],[-1,0],[2,1],[-1,-2]],'3->2':[[1,0],[-2,0],[1,2],[-2,-1]],'3->0':[[1,0],[-2,0],[1,-2],[-2,1]],'0->3':[[-1,0],[2,0],[-2,-1],[2,1]]};
const KICK_I_180=[[0,-1],[1,0],[0,1],[-1,0]];
// 180°回転キックテーブル（J,L,S,T,Z）。座標は右+x・上+y基準で、ボード座標ではy反転して適用
const KICK180_JLSTZ={
  '0->2':[[0,0],[0,-1],[1,-1],[-1,-1],[1,0],[-1,0]],
  '2->0':[[0,0],[0,1],[-1,1],[1,1],[-1,0],[1,0]],
  '1->3':[[0,0],[1,0],[1,-2],[1,-1],[0,-2],[0,-1]],
  '3->1':[[0,0],[-1,0],[-1,-2],[-1,-1],[0,-2],[0,-1]],
};
const PIECE_TYPES=['I','O','T','S','Z','J','L'];
const PLAYER_CELL_SET=new Set(PIECE_TYPES);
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

// ---- Seeded Bag ----
class Bag{
  constructor(seed){
    this.rng=seededRng(seed||Math.floor(Math.random()*1000000));
    this.bag=[];
  }
  fill(){
    const arr=[...PIECE_TYPES];
    for(let i=arr.length-1;i>0;i--){
      const j=Math.floor(this.rng()*(i+1));
      [arr[i],arr[j]]=[arr[j],arr[i]];
    }
    this.bag=arr;
  }
  next(){if(!this.bag.length)this.fill();return this.bag.pop();}
}

// ---- Matrix rotation helper (for mutated piece shapes) ----
function rotateMatrix(matrix, dir) {
  // dir: +1 = clockwise, -1 = counter-clockwise
  const rows = matrix.length;
  const cols = Math.max(...matrix.map(r => r.length));
  // Pad all rows to same length
  const padded = matrix.map(r => { const a = [...r]; while(a.length < cols) a.push(0); return a; });
  if (dir > 0) {
    // CW: transpose then reverse each row
    const T = Array.from({length: cols}, (_,c) => Array.from({length: rows}, (_,r) => padded[r][c]));
    return T.map(r => r.reverse());
  } else {
    // CCW: reverse each row then transpose
    const rev = padded.map(r => [...r].reverse());
    return Array.from({length: cols}, (_,c) => Array.from({length: rows}, (_,r) => rev[r][c]));
  }
}

// ---- Game State ----
let gameState=null,gameApp=null,renderer=null;

// ミノのスポーン位置: 枠上部より1マス上にスポーン
const SPAWN_Y = HIDDEN - 4; // board[HIDDEN-4] = 枠上部の4マス上

class TetrisGame{
  constructor(bagSeed){
    this.board=Array.from({length:ROWS+HIDDEN},()=>Array(getGameCols()).fill(0));
    this.bag=new Bag(bagSeed);this.nextQueue=[];
    // Helmet MOD: 偏りミノを毎ゲームランダムに決定（nextQueue生成前に確定させる）
    this._helmetLastType=null;  // Helmet: 直前のミノ種別（連続判定用）
    this._helmetStreak=0;
    // Fill nextQueue with pre-computed {type, customShape} entries
    for(let i=0;i<6;i++)this.nextQueue.push(this._makeNextEntry(this._nextType()));
    this.holdPiece=null;this.holdCustomShape=null;this.holdUsed=false;
    this.score=0;this.lines=0;this.level=1;
    this.combo=-1;this.b2b=false;this.b2bCount=0;this.ren=0;
    this.alive=true;this.locking=false;
    this.lockTimer=null;this.lockDelay=roomSettings.lockDelay||1000;
    this.lastSpin=null;this.lastSpinType=null;
    this._lastClearShown=undefined;
    this._lastClearPiece=undefined;
    this._wasRotated=false;this._wasMoved=false;this._ccwOnly=true;this._wasKicked=false;this._b2bBreakHoles3=0;
    this.garbageQueue=[];
    this._deferredGarbage=[];
    this._qpRiseQueue=null;
    this._lastGarbageHoleCol=-1;
    this.gravityMs=0;
    this._softDropAccum=0;
    renSemitone=0;

    // Stats tracking
    this.startTime = performance.now();
    this.pieceCount = 0;
    this.totalAttackSent = 0;
    this.totalGarbageSent = 0;
    this.totalGarbageCleared = 0;
    this.totalGarbageReceived = 0;
    this.defeated = false;
    this._defeatCallback = null;
    this.pps = 0;
    this.apm = 0;
    this.vs = 0;
this._garbagePushY = 0;
    this._boardDirty = true;
    this._boardHashCache = null;
    this._ghostYCache=null;
    this._ghostYCacheVal=null;
    this._lockHalf = false;
    this._bombCells = null;
    this.batchComboBuffer = 0; // バッチコンボ: 蓄積攻撃量

    // ── Snow MOD state ──
    this._snowGrowStep = 0;      // 完了済みの成長ステップ数（10ライン送信ごとに+1）
    this._snowGrowPending = false;

    // ── Tower MOD state ──
    this._towerLevel = 0.0;      // 階層（初期0）
    this._towerDisplay = 0.0;    // HUD表示用（アニメーション中の現在値）
    this._towerTarget = 0.0;     // HUD目標値
    this._towerAnim = false;     // アニメーション中フラグ
    this._towerPermanent = 0;    // 最下段の消えない永久ゴミ行数
    this._towerDecayTimer = null; // 時間経過減少用setInterval
    this._towerEl = null;        // HUD要素
    this._towerHUDT = null;
    this._lsRiseQueue = null;     // Last Stand: せり上がり中の未適用ゴミ行（消した分を相殺するため）
    this._helmetHoleBase = undefined; // Helmet: 直列ゴミの穴ベース列（次キューごとに±1ずつ蛇行）
    // 注意: _helmetBiased は constructor冒頭で決定済み（ここで上書きしない）
    this._helmetStreak = 0;           // Helmet: 偏りミノの連続残り（冒頭で0初期化済み）
    this._reboundHoleCol = undefined; // Rebound: 自分に返るゴミの穴位置（前回を引き継ぐ）
    this._badholeIdleSince = performance.now();

    this.spawnPiece();

    if(myHasMod('tower')) this._initTower();
    if(myHasMod('badhole')) this._initBadholeIdle();
    if(myHasMod('badhole')){
      // Bad Hole: 開始時に穴4~6個のゴミ10ラインをキューに溜める
      const rt=performance.now()+1200;
      this.garbageQueue.push({lines:10,fromId:socket.id,readyAt:rt,holeCol:0,holes3:0,badHole:true});
    }
    if(myHasMod('warlock')){
      // Warlock: 開始時に穴バラのガベージを5ラインキューに溜める
      const cols=getGameCols();
      const rt=performance.now()+1200;
      for(let i=0;i<5;i++){
        const hc=Math.floor(Math.random()*cols);
        this.garbageQueue.push({lines:1,fromId:socket.id,readyAt:rt,holeCol:hc,holes3:0,scatteredHole:true});
      }
    }
    if(myHasMod('laststand')){
      // Last Stand: 開始時に永久ゴミ6段（1段ずつ1秒間隔で出現）
      this._queuePermanentRise(6);
    }
    if(myHasMod('dice')){
      // Dice: 開始時に「3×3の中心に穴があいたガベージ」6個（縦3×横2）。
      // 横は2マス間隔・縦は1マス間隔 → 合計の高さは11ライン
      const cols=getGameCols();
      const ringRows=[0,4,8]; // 縦: 3段 + 1マス間隔
      const ringCols=[0,5];   // 横: 3マス + 2マス間隔
      for(let r=0;r<11;r++){
        const row=Array(cols).fill(0); // 隙間（間隔）は空きセル
        for(const rb of ringRows){
          if(r<rb||r>rb+2)continue;
          for(const cb of ringCols){
            for(let c=cb;c<cb+3&&c<cols;c++){
              row[c]='G';
              if(r===rb+1&&c===cb+1)row[c]=0; // リングの中央に穴
            }
          }
        }
        this.board.push(row);this.board.shift();
      }
      this._boardDirty=true;
    this._ghostYCache=null;
    }
    if(myHasMod('helmet')){
      // Helmet: ストreakをリセット。
      this._helmetStreak = 0;
    }
  }

  // Pre-compute a next queue entry with its customShape
  _makeNextEntry(type){
    const baseShape=PIECE_SHAPES[type][0];
    const mutated=applyMutation(type,baseShape);
    const entry={type, customShape: mutated||null};
    return entry;
  }

  // 次のミノ種別を取得（Helmet MOD の場合は偏り乱数）
  _nextType(){
    if(myHasMod('helmet')) return this._helmetNextType();
    return this.bag.next();
  }

  // Helmet: 完全ランダムな7バッグ。各ミノに30%の確率で1~3回連続して出る
  _helmetNextType(){
    if(this._helmetStreak>0){ this._helmetStreak--; return this._helmetLastType; }
    // 通常の7バッグから次を取得
    const type=this.bag.next();
    this._helmetLastType=type;
    // 30%の確率で1~3回連続して同じミノを出す
    if(Math.random()<0.3){
      this._helmetStreak = 1 + Math.floor(Math.random()*3); // 1~3連続
      this._helmetStreak--; // 今回の1個分
    }
    return type;
  }

  spawnPiece(){
    this._nextDirty=true; // NEXTキューが変わった
    this._spawnAt=performance.now(); // DCD(ミノ出現直後のDAS遅延)基準時刻
    this._spawnDasFrame=_gameFrameCount; // フレーム数設定用
    this.pieceCount++;
    this._lockResetCount=0;
    this._updateStats();
    const entry=this.nextQueue.shift();
    this.nextQueue.push(this._makeNextEntry(this._nextType()));
    const {type, customShape}=entry;
    const _spX=Math.floor((getGameCols()-4)/2);
    let _spawnY;
    if(puyotetMode){
      if((this._clutchSpawnBoost||0)>0){
        // クラッチ時: 盤面の最も高いブロックの2行上にスポーンして生存圏を確保
        let topRow=0;
        for(let r=0;r<this.board.length;r++){
          if(this.board[r].some(c=>c!==0))topRow=r+1;
        }
        _spawnY=SPAWN_Y-Math.min(Math.max(topRow-2,0),10);
      }else{
        // 通常: 標準位置にスポーン、重なったらゲームオーバー
        _spawnY=SPAWN_Y;
      }
    }else{
      // 通常: SPAWN_Y基準。クラッチ時のみ上にずらす
      _spawnY=SPAWN_Y - (this._clutchSpawnBoost||0);
      // ── MOD: Snow ── スポーン地点を1マス上に上げる
      if(myHasMod('snow')) _spawnY-=1;
    }
    this._garbagePushY=0;
    this.current={type,rotation:0,x:_spX,y:_spawnY,customShape};
    this.holdUsed=false;this.lastSpin=null;this.lastSpinType=null;this._wasRotated=false;this._wasMoved=false;this._ccwOnly=true;this._wasKicked=false;this.locking=false;
    
    // ── フリーフォールで28個以上に達している場合はスポーン直後に即座に最下部（ghostY）へスナップ ──
    if(myHasMod('freefall') && (this._freefallPieces||0)>=28){
      const gy=this.ghostY();
      this.current.y=gy;
    }

    if(renderer)renderer._wallBumpActive=false;
    // ゲームオーバー判定: スポーン位置が既存ブロックと重なったら
    // すぐには終わらず、一度設置させてから判定する
    if(!this.isValid(this.current)){
      this._pendingGameOver=true;
    } else if(myHasMod('freefall') && (this._freefallPieces||0)>=28 && !this.isValid(this.current,0,1)){
      // スポーンして1フレーム後（即座に下についた状態）にロックタイマー起動
      this.startLockTimer();
    }
  }

  _updateStats(){
    const now = performance.now();
    const elapsedSec = (now - this.startTime) / 1000;
    if (elapsedSec > 1.0) { // Calculate after 1 second to avoid initial spikes
      this.pps = this.pieceCount / elapsedSec;
      this.apm = (this.totalAttackSent / elapsedSec) * 60;
      // TETR.IO VS Score = (Attack + Garbage Cleared) / Time(s) * 60
      this.vs = ((this.totalAttackSent + this.totalGarbageCleared) / Math.max(1, this.pieceCount)) * this.pps * 100;
    }
  }

  getShape(type,rot,customShape){
    // If customShape provided, use it (mutation mode — rotation not applied to mutated shapes)
    if(customShape)return customShape;
    return PIECE_SHAPES[type][((rot%4)+4)%4];
  }

  _getShapeForPiece(piece){
    return this.getShape(piece.type,piece.rotation,piece.customShape||null);
  }

  isValid(piece,dx=0,dy=0){
    const shape=this._getShapeForPiece(piece);
    for(let r=0;r<shape.length;r++)for(let c=0;c<shape[r].length;c++){
      if(!shape[r][c])continue;
      const nx=piece.x+c+dx,ny=piece.y+r+dy;
      if(nx<0||nx>=getGameCols())return false;
      if(ny>=ROWS+HIDDEN)return false;
      if(ny>=0&&this.board[ny][nx])return false;
      // Hard Duo: 底部固定ゴミとの衝突判定
      if(this._hardDuoBottomGarbage && this._hardDuoBottomGarbage.until > Date.now()){
        const lines = this._hardDuoBottomGarbage.lines || 2;
        const bottomStart = ROWS+HIDDEN-lines;
        if(ny >= bottomStart) return false;
      }
    }
    return true;
  }

  _noteRotation(dir){
    if(dir>=0)this._ccwOnly=false;
    qpMissionEvent({type:'rotate',dir});
  }
  rotate(dir){
    if(this._diceFrozen()) return false;
    const oldRot=this.current.rotation;
    const newRot=((oldRot+(dir>0?1:3))%4+4)%4;
    this._wasKicked=false; // 前回のキック状態を引き継がない
    // スピン前の状態を保存（残像用）
    const prePiece={...this.current};
    const preShape=this._getShapeForPiece(this.current).map(r=>[...r]);
    // For custom-shaped pieces, rotate the shape matrix itself
    if(this.current.customShape){
      const rotated=rotateMatrix(this.current.customShape,dir>0?1:-1);
      const base={...this.current,rotation:newRot,customShape:rotated};
      if(this.isValid(base)){
        this.current=base;this._wasRotated=true;this._noteRotation(dir);this._updateLockAfterMove();SFX.rotate();
        this.checkSpin(0,0,false);
        if(this.lastSpin){renderer&&renderer.triggerAfterimage(prePiece,preShape,this.lastSpinType);renderer&&renderer.onSpinRotateSparkle(this.current,this.lastSpinType);}
        return true;
      }
      // Try simple kicks for custom pieces
      for(const[kx,ky]of [[-1,0],[1,0],[0,-1],[0,1],[-2,0],[2,0]]){
        const t={...base,x:base.x+kx,y:base.y-ky};
        if(this.isValid(t)){
        this.current=t;this._wasRotated=true;this._wasKicked=true;this._noteRotation(dir);this._updateLockAfterMove();SFX.rotate();
        this.checkSpin(kx,ky,true);
        if(this.lastSpin){renderer&&renderer.triggerAfterimage(prePiece,preShape,this.lastSpinType);renderer&&renderer.onSpinRotateSparkle(this.current,this.lastSpinType);}
        return true;
        }
      }
      return false;
    }
    const key=`${oldRot}->${newRot}`;
    const kicks=this.current.type==='I'?KICK_I[key]:KICK_JLSTZ[key];
    const base={...this.current,rotation:newRot};
    if(this.isValid(base)){
      this.current=base;this._wasRotated=true;this._noteRotation(dir);this._updateLockAfterMove();SFX.rotate();
      this.checkSpin(0,0,false);
      if(this.lastSpin){renderer&&renderer.triggerAfterimage(prePiece,preShape,this.lastSpinType);renderer&&renderer.onSpinRotateSparkle(this.current,this.lastSpinType);}
      return true;
    }
    if(kicks)for(const[kx,ky]of kicks){
      const t={...base,x:base.x+kx,y:base.y-ky};
      if(this.isValid(t)){
        this.current=t;this._wasRotated=true;this._wasKicked=true;this._noteRotation(dir);this._updateLockAfterMove();SFX.rotate();
        this.checkSpin(kx,ky,true);
        if(this.lastSpin){renderer&&renderer.triggerAfterimage(prePiece,preShape,this.lastSpinType);renderer&&renderer.onSpinRotateSparkle(this.current,this.lastSpinType);}
        return true;
      }
    }
    return false;
  }

  checkSpin(kx,ky,kicked){
    this.lastSpin=null;this.lastSpinType=null;
    if(this.current.customShape)return; // skip spin detection for mutated pieces
    const type=this.current.type,x=this.current.x,y=this.current.y,rot=this.current.rotation;
    // ── 4wide: 左右下に動けない + 最後の操作がスピン + Iミノではない ──
    if(fourWideMode){
      if(this._wasRotated&&type!=='I'&&type!=='O'){
        const _4wL=!this.isValid(this.current,-1,0);
        const _4wR=!this.isValid(this.current,1,0);
        const _4wD=!this.isValid(this.current,0,1);
        if(_4wL&&_4wR&&_4wD){
          this.lastSpin=type;
          this.lastSpinType=type+'SPIN';
        }
      }
      return;
    }
    // T以外(S/Z/L/J/I)は「上下左右4方向すべてに動けない(完全固定)」のみスピン扱い（Oは対象外）
    if(type!=='T'&&type!=='O'){
      const _immL=!this.isValid(this.current,-1,0);
      const _immR=!this.isValid(this.current,1,0);
      const _immD=!this.isValid(this.current,0,1);
      const _immU=!this.isValid(this.current,0,-1);
      if(_immL&&_immR&&_immD&&_immU){
        this.lastSpin=type;this.lastSpinType=type+'SPIN';
      }
      return;
    }
    if(type==='O')return;
    const _immL=!this.isValid(this.current,-1,0);
    const _immR=!this.isValid(this.current,1,0);
    const _immD=!this.isValid(this.current,0,1);
    const _immU=!this.isValid(this.current,0,-1);
    if(_immL&&_immR&&_immD&&_immU){
      this.lastSpin=type;
      this.lastSpinType='TSPIN';
      return;
    }
    if(type==='T'){
      const corners=[[0,0],[2,0],[0,2],[2,2]];
      const filled=corners.filter(([cx,cy])=>{const nx=x+cx,ny=y+cy;return(nx<0||nx>=getGameCols()||ny<0||ny>=ROWS+HIDDEN)||(ny>=0&&!!this.board[ny]?.[nx]);});
      if(filled.length>=3){
        const front={0:[[0,0],[2,0]],1:[[2,0],[2,2]],2:[[0,2],[2,2]],3:[[0,0],[0,2]]}[rot];
        const ff=front.filter(([cx,cy])=>{const nx=x+cx,ny=y+cy;return(nx<0||nx>=getGameCols()||ny<0||ny>=ROWS+HIDDEN)||(ny>=0&&!!this.board[ny]?.[nx]);});
        this.lastSpin='T';this.lastSpinType=ff.length>=2?'TSPIN':'MINI_TSPIN';
        // AllSpin MOD: MINI→TSPIN
        if(myHasMod('allspin')&&this.lastSpinType==='MINI_TSPIN') this.lastSpinType='TSPIN';
      }
    }
    // S/Z/L/J/Iの緩い判定は廃止（完全固定のみ。上の分岐でreturn済み）
  }

  // 180°回転（Aキー）: kick付きで試行、スピン判定はlockPiece時に行う
  rotate180(){
    if(!this.current)return false;
    if(this._diceFrozen()) return false;
    const prePiece={...this.current};
    const preShape=this._getShapeForPiece(this.current).map(r=>[...r]);
    const oldRot=this.current.rotation;
    const newRot=(oldRot+2)%4;

    // カスタム形状はrotateMatrix 2回
    if(this.current.customShape){
      const r1=rotateMatrix(this.current.customShape,1);
      const r2=rotateMatrix(r1,1);
      const base={...this.current,rotation:newRot,customShape:r2};
      const kicks180=[[0,0],[-1,0],[1,0],[0,1],[-1,1],[1,1]];
      for(const[kx,ky]of kicks180){
        const t={...base,x:base.x+kx,y:base.y+ky};
        if(this.isValid(t)){
          this.current=t;this._wasRotated=true;this._wasKicked=true;this._noteRotation(2);
          this._updateLockAfterMove();SFX.rotate();
          this.checkSpin(0,0,true);
          if(this.lastSpin){renderer&&renderer.triggerAfterimage(prePiece,preShape,this.lastSpinType);renderer&&renderer.onSpinRotateSparkle(this.current,this.lastSpinType);}
          return true;}
      }
      return false;
    }

    // 通常ピース: 180°kickテーブル（J,L,S,T,Zはユーザー指定テーブル。Iは対角も含む）
    const key180=`${oldRot}->${newRot}`;
    const kicks180={
      'O':[[0,0]],
      'I':[[0,0],KICK_I_180[oldRot]],
    }[this.current.type]||KICK180_JLSTZ[key180]||[[0,0],[1,0],[-1,0],[0,1],[1,1],[-1,1]];
    const base={...this.current,rotation:newRot};
    for(const[kx,ky]of kicks180){
      const t={...base,x:base.x+kx,y:base.y+ky};
      if(this.isValid(t)){
        this.current=t;this._wasRotated=true;this._wasKicked=true;
        this._noteRotation(2);
        this._updateLockAfterMove();SFX.rotate();
        this.checkSpin(0,0,true);
        if(this.lastSpin){renderer&&renderer.triggerAfterimage(prePiece,preShape,this.lastSpinType);renderer&&renderer.onSpinRotateSparkle(this.current,this.lastSpinType);}
        return true;
      }
    }
    return false;
  }

  // Cancel lock timer if piece leaves surface; reset if still on surface
  _updateLockAfterMove(){
    // ── MOD: フリーフォール ── インスタント到達後は移動・回転で穴の上に浮いても通常落下に戻らず即座に最下部へ落とす
    if(myHasMod('freefall')&&(this._freefallPieces||0)>=28&&this.current){
      const gy=this.ghostY();
      if(gy>this.current.y)this.current.y=gy;
    }
    if(!this.isValid(this.current,0,1)){
      this.tryResetLock();
    } else {
      this.cancelLock();
    }
  }

  // ── MOD: サイコロ ── ライン消去時に1.15秒のエフェクト+操作硬直 ──
  _diceFreeze(ms, effectBlocks){
    this._diceFreezeUntil=performance.now()+ms;
    this._diceFreezeStart=performance.now();
    this._diceEffectBlocks = effectBlocks || [];
    try{SFX.dice&&SFX.dice();}catch(e){}
    // 凍結中は毎フレーム再描画しないと残像が動かない（画面が止まって見える）
    if(this._diceFreezeRaf){cancelAnimationFrame(this._diceFreezeRaf);}
    const tick=()=>{
      if(!this._diceFrozen()){this._diceFreezeRaf=null;renderer&&renderer.drawBoard();return;}
      renderer&&renderer.drawBoard();
      this._diceFreezeRaf=requestAnimationFrame(tick);
    };
    this._diceFreezeRaf=requestAnimationFrame(tick);
  }
  _diceFrozen(){
    return (this._diceFreezeUntil||0)>performance.now();
  }

  move(dx){
    if(!this.current) return false;
    if(this._diceFrozen()) return false;
    if(this.isValid(this.current,dx,0)){
      this.current.x+=dx;this.lastSpin=null;this.lastSpinType=null;this._wasRotated=false;this._wasKicked=false;this._wasMoved=true;this._updateLockAfterMove();SFX.move();
      return true;
    } else {
      renderer&&renderer.onWallBump(dx);
      return false;
    }
  }

  tryResetLock(){
    if(this.lockTimer){
      // リセットごとにロック遅延を-40ms減らす（ミノごとに0からカウント）
      this._lockResetCount=(this._lockResetCount||0)+1;
      // 15回リセットしたら強制ロック
      if(this._lockResetCount>=15){this.cancelLock();this.lockPiece();return;}
      this.lockTimer=null;this._lockPending=false;this._lockHalf=false;this.startLockTimer();
    }
  }

  softDrop(){
    if(!this.current) return false;
    if(this._diceFrozen()) return false;
    if(this.isValid(this.current,0,1)){this.current.y++;this.score+=1;this.lastSpin=null;this.lastSpinType=null;this._wasRotated=false;this._wasKicked=false;return true;}
    else{this._lockHalf=true;this.startLockTimer();return false;}
  }

  hardDrop(){
    if(this._diceFrozen()) return;
    let d=0;while(this.isValid(this.current,0,1)){this.current.y++;d++;}
    this.score+=d*2;SFX.hardDrop();
    renderer&&renderer.onHardDrop(d);
    const _hdShape=this._getShapeForPiece(this.current);
    try{renderer&&renderer.onHardDropAfterimage({...this.current},d,_hdShape);}catch(e){console.error('[FX afterimage]',e);}
    this._skipLockAfterimage=true;
    ReplayRecorder.record('hard_drop',{dropped:d,pieceType:this.current.type,pieceX:this.current.x,startY:this.current.y-d});
    this.lockPiece();
  }

  _boardHash(){
    if(this._boardHashCache!==null && !this._boardDirty)return this._boardHashCache;
    const b=this.board||[];
    let h=0x811c9dc5;
    for(let r=0;r<b.length;r++){
      const row=b[r];
      if(!row){h=(h*31+7)|0;continue;}
      for(let c=0;c<row.length;c++){
        const v=row[c];
        h=(h*33+((typeof v==='number')?(v+11):(v?v.charCodeAt(0)+c:1)))|0;
      }
      h=(h*31+(row.some(x=>x==='G'||x==='R')?5:3))|0;
    }
    h=h|0;
    this._boardHashCache=h;
    return h;
  }

  ghostY(){
    // 現在ミノの状態と盤面ハッシュに基づいてゴースト位置をキャッシュ
    const key=this.current.x+'|'+this.current.y+'|'+this.current.rotation+'|'+this.current.type+'|'+(this.current.customShape?'c':'')+'|'+this._boardHash();
    if(this._ghostYCache===key)return this._ghostYCacheVal;
    let gy=this.current.y;while(this.isValid({...this.current,y:gy+1}))gy++;
    this._ghostYCache=key;this._ghostYCacheVal=gy;
    return gy;}

  startLockTimer(){
    if(this._lockPending)return;
    this.lockStartTime=performance.now();
    let base;
    const _lh=Math.max(0,_qpMyAlt||0);
    const _lv=Math.min(10,_lh/165); // 1650m超ではロック遅延は減少しない
    if(myHasMod('gravity')){
      base=Math.round((31-_lv-Math.max(0,_lv-5))*1000/60);
    } else if(myHasMod('freefall')){
      base=Math.round((26-_lv-Math.min(_lv,5))*1000/60);
    } else {
      base=this._lockHalf?Math.min(this.lockDelay,500):this.lockDelay;
    }
    const ffRed=0;
    const delay=Math.max(40,base-ffRed); // ロック遅延はリセットで減衰させない（15回リセットで強制設置）
    this._lockDelayActual=delay;
    this._lockPending=true; // setTimeout廃止: updateGravityのループ内で判定（タイマージッター排除）
  }
  cancelLock(){if(this._lockPending){this._lockPending=false; this.lockTimer=false;}}

  lockPiece(){
    if(this.locking)return;
    this.locking=true;this.cancelLock();
    // ── MOD: Gravity (自プレイヤー) ── 1ブロック置くごとに落下速度を1.1倍する
    if(myHasMod('gravity'))this._gravityMult=(this._gravityMult||1)*1.1;
    // ── MOD: フリーフォール ── 1ピース置くごとに落下速度1.5倍（上限なし）・固定時間-1ms（最低0.3秒）
    if(myHasMod('freefall')){this._freefallMult=(this._freefallMult||1)*1.5;this._freefallPieces=(this._freefallPieces||0)+1;}
    // ── Solo MOD: アンドゥ用に配置前の状態を保存 ──
    if(isOfflineSolo||isSoloGame){
      if(!this._undoStack)this._undoStack=[];
      this._undoStack.push({
        board:this.board.map(r=>[...r]),
        garbageQueue:this.garbageQueue.map(g=>({...g})),
        score:this.score,lines:this.lines,level:this.level,
        ren:this.ren,combo:this.combo,b2b:this.b2b,b2bCount:this.b2bCount,
        holdPiece:this.holdPiece,holdCustomShape:this.holdCustomShape,holdUsed:this.holdUsed,
        nextQueue:this.nextQueue.map(e=>e&&{...e}),
        current:{type:this.current.type,rotation:this.current.rotation,x:this.current.x,y:this.current.y,customShape:this.current.customShape||null}
      });
      if(this._undoStack.length>50)this._undoStack.shift();
    }
    // B2B値を保存（clearLines内でリセットされる前に）
    this._b2bCancelRemain = this.b2bCount || 0;
    // Re-evaluate spin at lock time (at current position)
    if(this._wasRotated){
      // ロック時の最終位置で再評価（「上に動ける→キャンセル」は廃止：
      // 左右下が封鎖されていれば上に空きがあってもスピン成立）
      this.checkSpin(0,0,this._wasKicked||false);
      if(this.lastSpin){renderer&&renderer.onSpinTilt(0);renderer&&renderer.triggerAfterimage(this.current,this._getShapeForPiece(this.current),this.lastSpinType);}
    } else {
      this.lastSpin=null;this.lastSpinType=null;
    }
    renderer&&renderer._endBadge();
    const shape=this._getShapeForPiece(this.current);
    const wasSpin=!!this.lastSpin,spinType=this.lastSpinType;
    this._lockX=this.current.x;this._lockY=this.current.y;this._lockType=this.current.type;
    this._lockRot=this.current.rotation||0;
    // T-spin afterimage: スピン回転時に既にトリガー済みのため、ここでは不要
    // Snapshot board state BEFORE placement for training data
    this._boardBefore=roomSettings.recordTraining?this.board.map(r=>r.map(c=>c||0)):null;
    // ロック前にゲームオーバーライン(HIDDEN行)を超えているか記録
    // ただし打つ行為自体は許可する（clearLines後にspawnで判定）
    let lockedInDanger=false;
    for(let r=0;r<shape.length;r++)for(let c=0;c<shape[r].length;c++){
      if(!shape[r][c])continue;
      const ny=this.current.y+r;
      if(ny<HIDDEN)lockedInDanger=true;
    }
    this._lockedInDanger=lockedInDanger;
    // 盤面より上(ny<0)のブロックがある場合、盤面全体を下方シフトして対応
    const cols=getGameCols();
    let minNY=Infinity;
    for(let r=0;r<shape.length;r++)for(let c=0;c<shape[r].length;c++){
      if(!shape[r][c])continue;
      const ny=this.current.y+r;
      if(ny<minNY)minNY=ny;
    }
    if(minNY<0){
      const shift=-minNY;
      for(let i=0;i<shift;i++)this.board.unshift(Array(cols).fill(0));
      this.current.y+=shift;
    }
    // Bomb mode: 設置ミノの隣接マスに爆弾穴(空+Gあり)があれば検出
    if(bombMode){
      this._bombCells=[];
      const dirs=[[0,1],[0,-1],[1,0],[-1,0]];
      for(let r=0;r<shape.length;r++)for(let c=0;c<shape[r].length;c++){
        if(!shape[r][c])continue;
        const ny=this.current.y+r,nx=this.current.x+c;
        for(const [dx,dy] of dirs){
          const bx=nx+dx,by=ny+dy;
          if(by<0||by>=this.board.length||bx<0||bx>=cols)continue;
          if(this.board[by][bx]===0&&this.board[by].some(cell=>cell==='G'||cell==='R')){
            if(!this._bombCells.find(b=>b.col===bx&&b.row===by))
              this._bombCells.push({col:bx,row:by});
          }
        }
      }
      if(this._bombCells.length===0)this._bombCells=null;
    }
    const _placedCells=[];
    for(let r=0;r<shape.length;r++)for(let c=0;c<shape[r].length;c++){
      if(!shape[r][c])continue;
      const ny=this.current.y+r,nx=this.current.x+c;
      if(ny>=0&&ny<ROWS+HIDDEN&&nx>=0&&nx<cols){this.board[ny][nx]=this.current.type;_placedCells.push({x:nx,y:ny});}
    }
    this._boardDirty=true;
    this._ghostYCache=null;
    try{renderer&&renderer.onLockStar&&renderer.onLockStar(_placedCells);}catch(e){console.error('[FX lockStar]',e);}
    // 設置したブロックの残像（ブロック色・ブラー）
    if(!this._skipLockAfterimage){try{renderer&&renderer.triggerAfterimage(this.current,shape,null);}catch(e){console.error('[FX afterimage]',e);}}
    this._skipLockAfterimage=false;
    const isMini = spinType && spinType.startsWith('MINI');
    if(wasSpin){
      // スピン時にも四芒星を出す（設置セル）
      if(_placedCells&&_placedCells.length)renderer&&renderer.onLockStar&&renderer.onLockStar(_placedCells);
      SFX.spinLock();
      playNoise(0.025,0.5,2500);
      socket.emit('spin_effect',{spinType});ReplayRecorder.record('spin_effect',{spinType});try{renderer&&renderer.onSpinSparkle(this._lockX,this._lockY,this._lockType,spinType);}catch(e){console.error('[FX spin]',e);}
    }
    else SFX.lock();
    this.clearLines();

    qpMissionEvent({type:'place',pieceType:this._lockType,rotation:this._lockRot,x:this._lockX,y:this._lockY,linesCleared:this._lastLinesCleared||0,spinType:wasSpin?spinType:null,isMini,holdUsed:this.holdUsed,moved:this._wasMoved,rotated:this._wasRotated,ccwOnly:this._ccwOnly!==false,softDropHeld:!!keyState[_kb('softDrop')],dasHeld:dasState.dir !== 0});

    // 相殺後に残ったゴミを適用（コンボ中はclearLines内の相殺でキャンセルされる）
    if (this.alive) this._applyReadyGarbage();

    // ── Tower MOD: 階層の減少は時間経過で行う（_initTowerのsetInterval参照） ──
    // Bad Hole MOD: アクティビティ更新（放置タイマーリセット）
    this._badholeIdleSince=performance.now();

    // ── チーズモード: ハンドカウント ─────────────────────────
    if (cheeseMode && this.alive) {
      cheeseHandCount++;
    }
  }

  // ── Solo MOD: 1手前の盤面に戻す（アンドゥ） ──
  undo(){
    if(!this._undoStack||this._undoStack.length===0)return false;
    const s=this._undoStack.pop();
    this.board=s.board.map(r=>[...r]);
    this._boardDirty=true;
    this._ghostYCache=null;
    this.garbageQueue=s.garbageQueue.map(g=>({...g}));
    this.score=s.score;this.lines=s.lines;this.level=s.level;
    this.ren=s.ren;this.combo=s.combo;this.b2b=s.b2b;this.b2bCount=s.b2bCount;
    this.holdPiece=s.holdPiece;this.holdCustomShape=s.holdCustomShape;this.holdUsed=s.holdUsed;
    if(s.nextQueue)this.nextQueue=s.nextQueue.map(e=>e&&{...e});
    if(this.current){
      // 戻したミノはスポーン位置から再スポーン
      const cols=getGameCols();
      this.current={type:s.current.type,rotation:0,x:Math.floor((cols-4)/2),y:SPAWN_Y,customShape:s.current.customShape};
    }
    this.cancelLock();this.locking=false;this.gravityMs=0;this._lockHalf=false;this._garbagePushY=0;
    SFX.hold();
    return true;
  }

  // ── Solo MOD: 盤面を全消去（リセット） ──
  resetBoard(){
    const cols=getGameCols();
    this.board=Array(ROWS+HIDDEN).fill(0).map(()=>Array(cols).fill(0));
    this._boardDirty=true;
    this._ghostYCache=null;
    this.garbageQueue=[];
    this._qpRiseQueue=null;
    this._undoStack=[];
    this.holdPiece=null;this.holdCustomShape=null;this.holdUsed=false;
    // ── Solo MOD: 次のミノもリセット（新しい7バッグで作り直し、現在のミノもbagから引いて再スポーン） ──
    this.bag=new Bag();
    this._helmetLastType=null;this._helmetStreak=0;
    this.nextQueue=[];
    if(this.current){
      const t=this._nextType();
      const cx=Math.floor((cols-4)/2);
      this.current={type:t,rotation:0,x:cx,y:SPAWN_Y,customShape:this._makeNextEntry(t).customShape||null};
    }
    for(let i=0;i<6;i++)this.nextQueue.push(this._makeNextEntry(this._nextType()));
    this.gravityMs=0;this._lockHalf=false;this.cancelLock();this._garbagePushY=0;
    SFX.hold();
  }

  getSeason1B2BBonus(b2bCount){
    if (b2bCount >= 68) return 5;
    if (b2bCount >= 25) return 4;
    if (b2bCount >= 9) return 3;
    if (b2bCount >= 4) return 2;
    if (b2bCount >= 2) return 1;
    return 0;
  }

  clearLines(){
    const hadPendingGO=this._pendingGameOver;
    this._pendingGameOver=false;
    let cleared=[];
    let garbageCountInClear = 0;
    for(let r=this.board.length-1;r>=0;r--){
      const row=this.board[r];
      // ── Rock MOD: 穴なしゴミ(R)行は満杯だが自動消去させない（シールドとして残る。消費は _removeRockGarbage 経由） ──
      const isRockRow = row.every(c=>c==='R');
      if(!isRockRow && row.every(c=>c!==0) && !row.some(c=>typeof c==='number'&&c>=1&&c<=10) && !row.includes('X')){
        cleared.push(r);
        if(row.some(c=>c==='G'||c==='R')) garbageCountInClear++;
      }
    }
    const count=cleared.length;
    this.totalGarbageCleared += garbageCountInClear;
    // ── Last Stand: せり上がり中に消した分を、せり上がり（未適用ゴミ）から相殺 ──
    if(count>0) this._cancelLastStandRise(count);
    this._lastLinesCleared=count; // for training data
    this._lastCancelledByGarbage=0;
    const is180Spin=this.lastSpin==='180';
    // 180°スピンはライン消去があった場合のみスピン扱い（確定はcount>0後に上書き）
    const rawIsSpin=!!this.lastSpin;
    let spinType=this.lastSpinType,isSpin=rawIsSpin&&!is180Spin,isMini=spinType&&spinType.startsWith('MINI'),isTSpin=this.lastSpin==='T';

    let allClear=false,colorClear=false;
    if(count>0){
      const testBoard=this.board.map(r=>[...r]);
      const desc=[...cleared].sort((a,b)=>b-a);
      for(const idx of desc)testBoard.splice(idx,1);
      allClear=testBoard.every(row=>row.every(c=>c===0));
      colorClear=!allClear&&isGarbageOnlyBoard(testBoard);
    }

    if(count>0){
      // ── MOD: サイコロ ── ラインを消すたびにエフェクト+操作硬直。上のラインはすぐには降りてこない
      if(myHasMod('dice')){
        const effectBlocks = [];
        for(const r of cleared) {
          for(let c=0; c<getGameCols(); c++) {
            if(this.board[r][c] !== 0) {
              const alphaBase = 0.2 + Math.random() * 0.5;
              // 同じ場所に2つの重なった正方形を生成し、それぞれ異なるランダム速度で飛び散らせる
              for(let k=0; k<2; k++){
                effectBlocks.push({
                  r, c,
                  alpha: alphaBase,
                  vx: (Math.random() - 0.5) * 6,     // 飛び散る横速度
                  vy: -2 - Math.random() * 4         // 飛び散る縦速度（上方へ）
                });
              }
            }
            this.board[r][c] = 0; // 行の内容は消すが、行自体は残す（上のラインを浮かせたままにする）
          }
        }
        this._boardDirty=true;
        this._ghostYCache=null;
        this._diceFreeze(DICE_FREEZE_MS, effectBlocks);
        
        // 1.15秒後にボードを崩落させる
        setTimeout(() => {
          if(!this.alive) return;
          const desc=[...cleared].sort((a,b)=>b-a);
          for(const idx of desc)this.board.splice(idx,1);
          for(let i=0;i<count;i++)this.board.unshift(Array(getGameCols()).fill(0));
          while(this.board.length>ROWS+HIDDEN&&this.board[0].every(c=>c===0))this.board.shift();
          this._anchorHardDuoPermanent();
          this._anchorPenaltyRows();
          this._boardDirty=true;
          this._ghostYCache=null;
          renderer&&renderer.drawBoard();
        }, DICE_FREEZE_MS);
      } else {
        // *** FIX: Remove cleared lines FIRST before adding garbage ***
        // This prevents index shifting bugs when garbage is added simultaneously
        const desc=[...cleared].sort((a,b)=>b-a);
        for(const idx of desc)this.board.splice(idx,1);
        for(let i=0;i<count;i++)this.board.unshift(Array(getGameCols()).fill(0));
        this._boardDirty=true;
    this._ghostYCache=null;

        // 空行のみトリム、ロック済みセルは保持
        while(this.board.length>ROWS+HIDDEN&&this.board[0].every(c=>c===0))this.board.shift();
        this._anchorHardDuoPermanent();
        this._anchorPenaltyRows();
      }

      // ── MOD: Magic ── ライン消去ごとに、盤面上のゴミ行の穴位置をランダム化
      if(count>0 && myHasMod('magic')) this._randomizeGarbageHoles();

      // 180°スピン: ライン消去が1枚以上あった場合のみスピン有効（傾きなし）
      if(is180Spin&&count>=1){isSpin=true;}
      this.combo++;this.ren++;
      if(this.ren>1)SFX.ren(this.ren);

      // ── Attack Calculation (基本攻撃力 + コンボ + B2Bボーナス) ────
      const isPenta=count===5;
      const isB2Bable = season1Mode ? (isTSpin || count===4 || isPenta || allClear || colorClear) : (count===4 || isPenta || (isSpin) || allClear || colorClear);
      const wasB2B = this.b2b;
      const isB2B = wasB2B && isB2Bable;

      // 基本攻撃力: single0/double1/triple2/quad3 / T-spin single2,double4,triple6
      let baseAttack=0;
      if(isPenta){
        baseAttack=6;
      }
      else{
        const isNonTSpin=isSpin&&!isTSpin&&count>0;
        if(isTSpin&&!isMini) baseAttack={1:2,2:4,3:6}[count]||0;
        else if(isTSpin&&isMini) baseAttack={1:1,2:1}[count]||0;
        else if(isNonTSpin){
          // Warlock/AllSpin MOD: T以外のスピンもフルスピン（T-spin相当の火力）
          baseAttack=(myHasMod('allspin')||myHasMod('warlock'))?({1:2,2:4,3:6}[count]||count):({1:0,2:1,3:2,4:3}[count]||count-1);
        }
        else if(puyotetMode){
          // puyotetMode: 小〜中火力を底上げ（Single=1〜Quad=4。1行=おじゃま5個相当のため）
          baseAttack=Math.min(4,count);
        }
        else baseAttack={1:0,2:1,3:2,4:3}[count]||0;
      }

      // コンボ数（0基準: 連続消去の1本目が0 / UIのCOMBO表示と同じ）
      // Magic MOD: ren-1 を用いる
      const _magicRen=myHasMod('magic');
      const comboCount=_magicRen?Math.max(0,this.ren-1):this.combo;

      // コンボ計算済み攻撃力（基本攻撃力>=1: 基本*(1+0.25*コンボ) / 基本0: ln式）
      let attack=0;
      if(baseAttack>=1){
        attack=Math.floor(baseAttack*(1+0.25*comboCount));
      }else if(comboCount<=1){
        attack=0;
      }else{
        attack=Math.floor(Math.log(1+1.25*comboCount));
      }
      // クイックプレイ限定: 0コンボのsingleは1（botもプレイヤーも）
      if(typeof quickPlayMode!=='undefined'&&quickPlayMode&&count===1&&baseAttack===0&&this.combo===0){ attack=1; }

      // B2B bonus
      let warlockB2bProtected=0; // Warlock: B2B+2 は後段の半減で目減りしないよう保護
      if(season1Mode){
        this._b2bBreakHoles3 = 0;
        if(isB2Bable){
          // B2Bボーナスは「今回の消去で更新後のカウント」基準（旧実装は更新前カウント→最初の2連鎖でボーナス0）
          const _b2bStep=colorClear?3:1;
          const _newB2b=this.b2b?this.b2bCount+_b2bStep:Math.max(1,_b2bStep);
          attack += this.getSeason1B2BBonus(_newB2b);
        }
      } else if(puyotetMode){
        if(isB2B) attack += 1;
      } else {
        // Warlock MOD: B2Bボーナスは+2（通常は+1）
        const b2bBonus=myHasMod('warlock')?2:1;
        if(isB2B) {
          attack += b2bBonus;
          if(myHasMod('warlock')) warlockB2bProtected=b2bBonus;
        }
        // B2B Break: accumulated b2bCount sent as lines
        if (wasB2B && !isB2Bable && count > 0 && this.b2bCount >= 4) {
          attack += this.b2bCount;
          this._b2bBreakHoles3 = Math.max(1, Math.floor(this.b2bCount / 3));
        } else {
          this._b2bBreakHoles3 = 0;
        }
      }

      // ── PC bonus ──────────────────────────────────────────────
      if (allClear) {
        attack = 5; // パーフェクトクリア: 5ライン（全モード共通）
      }

      // ── Time-based firepower multiplier（通常ルームのみ。QPでは適用しない） ──
      if(attack>0 && !(typeof quickPlayMode!=='undefined'&&quickPlayMode)){
        const elapsedSec = (performance.now() - this.startTime) / 1000;
        const delaySec = (roomSettings.multiplierDelayMin ?? 1.6) * 60;
        const interval = roomSettings.multiplierIntervalSec ?? 1;
        const rate = roomSettings.multiplierRate ?? 0.03;
        if (elapsedSec > delaySec && interval > 0) {
          const steps = Math.floor((elapsedSec - delaySec) / interval);
          attack = Math.floor(attack * (1 + steps * rate));
        }
      }

      // ── Bad Hole MOD: blight ──
      // ゴミを含む消去で起動。次のライン消し(スピン問わず)で火力2倍になり、その時点で解除。
      if(myHasMod('badhole')){
        if(_badholeNextAtk2x && attack>0){
          attack*=2;
          _badholeNextAtk2x=false;
        }
        if(garbageCountInClear > 0){
          _badholeNextAtk2x=true;
        }
      }

      // ── 全モード共通: ゴミを消したら1ラインボーナス(相手へ送信) ──
      if(garbageCountInClear > 0) attack += 1;

      // ── Bomb mode: 爆弾の行を全消去 + 下方向へ連鎖 ──────────
      // 先にbombCellの行インデックスを補正 (remove/unshift後)
      let bombAttack = 0;
      const bombExplodedCells=[];
      if(bombMode && this._bombCells && this._bombCells.length > 0){
        const bombQueue=[];
        for(const cell of this._bombCells){
          const cAbove=cleared.filter(r=>r<cell.row).length;
          const adjustedRow=cell.row-cAbove+count;
          if(adjustedRow>=0&&adjustedRow<this.board.length){
            bombQueue.push({col:cell.col,row:adjustedRow});
          }
        }
        while(bombQueue.length>0){
          const {col,row}=bombQueue.shift();
          if(row<0||row>=this.board.length)continue;
          bombExplodedCells.push({col,row});
          for(let c=0;c<this.board[row].length;c++){
            if(this.board[row][c]==='G'||this.board[row][c]==='R'){
              this.board[row][c]=0;
              bombAttack++;
            }
          }
          const nr=row+1;
          if(nr<this.board.length && this.board[nr][col]===0 && this.board[nr].some(c=>c==='G'||c==='R')){
            bombQueue.push({col,row:nr});
          }
        }
        this.totalGarbageSent += bombAttack;
        this._bombCells = null;
        // Collapse empty rows created by bomb clearing; blocks above fall down
        if(bombAttack > 0){
          const emptyRows=[];
          for(let r=0;r<this.board.length;r++){
            if(this.board[r].every(c=>c===0)){
              emptyRows.push(r);
            }
          }
          if(emptyRows.length>0){
            const cols=getGameCols();
            for(const idx of emptyRows.sort((a,b)=>b-a)){
              this.board.splice(idx,1);
            }
            for(let i=0;i<emptyRows.length;i++){
              this.board.unshift(Array(cols).fill(0));
            }
          }
          renderer&&renderer.onBombExplode(bombExplodedCells);
        }
      }

      // Add bomb attack to total attack for cancellation
      attack += bombAttack;

      // ── Garbage Cancellation ────────────────────────────────────
      // 相殺: Pendingのゴミ（queue全体）を対象にする（windup中でもキューに入ったガベージは相殺可能）
      // ── MOD: ダブルガベージ/ラストスタンド ── 相殺力2倍（同じ攻撃で2倍のゴミ行を相殺）
      const _cancelMult=(myHasMod('doubleGarbage'))?2:1;
      let cancelPower = attack*_cancelMult; // 相殺力（ゴミ行換算）
      // 到着が近い順（readyAtが小さい順）に相殺
      this.garbageQueue.sort((a,b)=>a.readyAt-b.readyAt);
      for(let i=0;i<this.garbageQueue.length&&cancelPower>0;i++){
        const canCancel=Math.min(this.garbageQueue[i].lines,cancelPower);
        this.garbageQueue[i].lines-=canCancel;
        cancelPower-=canCancel;
      }
      this.garbageQueue=this.garbageQueue.filter(g=>g.lines>0);
      // 相殺したゴミ行数
      const cancelledByGarbage = attack*_cancelMult - cancelPower;
      this._lastCancelledByGarbage = cancelledByGarbage;
      if(cancelledByGarbage>0 && renderer && typeof renderer.onGarbageCancelled==='function'){
        renderer.onGarbageCancelled(cancelledByGarbage);
      }
      // 相殺数字は自盤面のミノ位置から即時表示（部分相殺でも確実に出す）
      if(cancelledByGarbage>0 && renderer && typeof renderer.showOwnCancelNumber==='function'){
        try{renderer.showOwnCancelNumber(cancelledByGarbage,this._lockX,this._lockY);}catch(e){}
      }
      // 相殺に消費した攻撃 = 相殺ゴミ行数/倍率（切り上げ）。残りが送信攻撃
      attack=Math.max(0, attack - Math.ceil(cancelledByGarbage/_cancelMult));
      this._lastAttackSent=attack; // 直近の攻撃値（彷徨う粒子などの発動条件用）

      // ── MOD: Warlock ── 攻撃半減は廃止（1倍に戻す）。B2B+2ボーナスは従来どおり加算済み
      // （旧: attack=Math.ceil((attack-_protect)/2)+_protect）

      // ── Tower MOD: 階層上昇は「攻撃したミノライン分」をそのまま加算 ──
      if(myHasMod('tower') && attack>0){
        this._towerLevel=Math.min(9,Math.max(0, this._towerLevel + attack));
        this._updateTowerPermanent();
        this._updateTowerHUD(attack);
      }
      // ── Tower MOD: 実際に送信する攻撃だけを (階層+5)/10 倍にする（相殺・階層には影響させない） ──
      if(myHasMod('tower') && attack>0){
        const towerFactor=(this._towerLevel+5)/10;
        attack=Math.max(0,Math.round(attack*towerFactor));
      }

      // ── 1.5秒以内に送信したライン数の累計が6ライン以上: 魚眼レンズ+白リング ──
      // （showAttackBadge 側でも累積カウントするため、ここではリプルのみ発火）
      if(attack>0&&renderer&&renderer.onBigAttackRipple){
        const nowMs=performance.now();
        if(!renderer._rippleWindowStart||nowMs-renderer._rippleWindowStart>=1500)renderer._rippleWindowCount=0;
        renderer._rippleWindowStart=nowMs;
        renderer._rippleWindowCount=(renderer._rippleWindowCount||0)+attack;
        if(renderer._rippleWindowCount>=10){
          renderer._rippleWindowCount=0;
          renderer.onBigAttackRipple(attack,this._lockX,this._lockY,this._lockType,this._lockRot);
        }
      }
      // ── 送信: 置いたミノの位置から相手のゴミゲージへ矢印エフェクト（数に応じて拡大・ランダム色・ベジェ軌道） ──
      if(attack>0&&renderer&&renderer.onLinesSent)renderer.onLinesSent(attack,this._lockX,this._lockY,this._lockType,this._lockRot);

      // ── Rebound MOD: 送った攻撃の半分を即座に自分の盤面下にゴミとして出す ──
      if(myHasMod('rebound') && attack>0){
        const reb=Math.floor(attack/2);
        if(reb>0){
          const cols=getGameCols();
          for(let i=0;i<reb;i++){
            const hc=(this._reboundHoleCol!==undefined)?this._reboundHoleCol:Math.floor(Math.random()*cols);
            this._reboundHoleCol=hc;
            const row=Array(cols).fill('G');
            row[hc]=0;
            this._pushRow(row);
            this.board.shift();
            this.totalGarbageReceived++;
            if(this.current){this.current.y=Math.max(-HIDDEN,this.current.y-1);this._garbagePushY++;}
          }
        }
      }

      // ゴミはロック時に適用（遅延適用）
      // キューに残して次のlockPieceでまとめて適用

      // Update B2B state
      const prevB2bCount=this.b2bCount;
      if(isB2Bable){
        const b2bStep=colorClear?3:1;
        if(this.b2b){this.b2bCount+=b2bStep;}
        else {this.b2bCount=b2bStep;}
        this.b2b=true;
        if(this.b2bCount>1) SFX.b2b();
      }
      else{
        this.b2bCount=0;this.b2b=false;this._wlB2bPieceN=0;
        if(wasB2B && !season1Mode && renderer) renderer.onB2BBreak(prevB2bCount);
      }
      // ── MOD: Warlock ── B2B4以上の間は7ミノ設置ごとにB2B+1
      if(myHasMod('warlock')&&this.b2b&&this.b2bCount>=4){
        this._wlB2bPieceN=(this._wlB2bPieceN||0)+1;
        if(this._wlB2bPieceN>=7){
          this._wlB2bPieceN=0;
          this.b2bCount++;
          if(renderer){renderer._b2bCount=this.b2bCount;}
          try{renderer&&renderer.updateB2bBadge();}catch(e){}
        }
      }
      // B2B等の盤面状態変化を即時送信（相手表示を最新に保つ）
      try{this._emitBoardUpdate();}catch(e){}

      const pts=this.calcScore(count,isTSpin,isMini,isB2B,this.combo);
      this.score+=pts;this.lines+=count;this.level=Math.floor(this.lines/10)+1;

      // バッチコンボ: コンボ中に攻撃を蓄積（ローカルUI用）
      if(batchComboMode && this.ren >= 1 && attack > 0) {
        this.batchComboBuffer += attack;
      } else if(batchComboMode && this.ren < 1 && this.batchComboBuffer > 0) {
        // コンボ終了 → バッファリセット（サーバーが一括送信済み）
        this.batchComboBuffer = 0;
      }

      if(attack>0||cancelledByGarbage>0||fortyLineMode||cheeseMode){
        const lineClearAtk = Math.max(0, attack - bombAttack);
        if(lineClearAtk > 0) this.totalAttackSent += lineClearAtk;
        if(lineClearAtk > 0 && typeof quickPlayMode!=='undefined' && quickPlayMode) qpSteamSendBoost(lineClearAtk);
        socket.emit('lines_cleared',{attack,allClear,spinType,clearRows:cleared,totalLines:this.lines,holes3:this._b2bBreakHoles3||undefined,handCount:cheeseMode?cheeseHandCount:undefined,ren:this.ren,lockX:this._lockX,lockY:this._lockY,cancelledByGarbage});
      }
      // ── MOD: Snow ── 送ったライン数に応じて盤面を広げる（描画の再構築は非同期で行う）
      this._checkSnowGrow();
      // 相手に視覚エフェクトを送信（clearRows: 消した行のインデックス。相手側で正確な位置にパーティクルを出す）
      const lcEv={count,spinType,isB2B:isB2B||false,b2bCount:this.b2bCount,ren:this.ren,allClear,colorClear,attack,
        lockX:this._lockX,lockY:this._lockY,lockType:this._lockType,lockRot:this._lockRot,
        clearRows:(Array.isArray(cleared)?cleared:[]).slice(0,8)};
      socket.emit('line_clear_effect',lcEv);
      ReplayRecorder.record('line_clear_effect',lcEv);
      qpMissionEvent({type:'clear',count,spinType,isMini,pieceType:this._lockType,rotation:this._lockRot,lockX:this._lockX,lockY:this._lockY,ren:this.ren,b2bCount:this.b2bCount,allClear,colorClear,attack,garbageCleared:garbageCountInClear,cancelled:cancelledByGarbage,holdPiece:this.holdPiece,holdUsed:this.holdUsed,moved:this._wasMoved,rotated:this._wasRotated});

      if(count===1)SFX.clear1();
      else if(count===2)SFX.clear2();
      else if(count===3)SFX.clear3();
      else if(count===5){SFX.tetris();SFX.b2b();} // penta clear special SFX
      else SFX.tetris();
      if(isSpin&&isTSpin)SFX.tspin();
      if(allClear)SFX.allClear();

      try{renderer&&renderer.onLineClear(cleared,count,spinType,isB2B,this.combo,this.ren,allClear,attack,this.b2bCount,cancelledByGarbage);}catch(e){console.error('[FX lineClear]',e);}
      // ライン消去後はゴミの競り上がりをストップ。
      // 0.1秒ごとのせり上がり(QP/LastStand)中に消した場合は0.4秒間停止する
      const _rising=!!((this._qpRiseQueue&&this._qpRiseQueue.length)||(this._lsRiseQueue&&this._lsRiseQueue.length));
      this._risePauseUntil=performance.now()+(_rising?200:100);
    } else {
      // Bomb mode: ライン消去なし、爆弾の行を全消去 + 下連鎖
      let bombAttack = 0;
      const bombExplodedCells=[];
      if(bombMode && this._bombCells && this._bombCells.length > 0){
        const bombQueue=[...this._bombCells];
        while(bombQueue.length>0){
          const {col,row}=bombQueue.shift();
          if(row<0||row>=this.board.length)continue;
          bombExplodedCells.push({col,row});
          for(let c=0;c<this.board[row].length;c++){
            if(this.board[row][c]==='G'||this.board[row][c]==='R'){
              this.board[row][c]=0;
              bombAttack++;
            }
          }
          const nr=row+1;
          if(nr<this.board.length && this.board[nr][col]===0 && this.board[nr].some(c=>c==='G'||c==='R')){
            bombQueue.push({col,row:nr});
          }
        }
        this.totalGarbageSent += bombAttack;
        this._bombCells = null;
        // Collapse empty rows created by bomb clearing; blocks above fall down
        if(bombAttack > 0){
          const emptyRows=[];
          for(let r=0;r<this.board.length;r++){
            if(this.board[r].every(c=>c===0)){
              emptyRows.push(r);
            }
          }
          if(emptyRows.length>0){
            const cols=getGameCols();
            for(const idx of emptyRows.sort((a,b)=>b-a)){
              this.board.splice(idx,1);
            }
            for(let i=0;i<emptyRows.length;i++){
              this.board.unshift(Array(cols).fill(0));
            }
          }
          this._boardDirty=true;
          this._ghostYCache=null;
          renderer&&renderer.onBombExplode(bombExplodedCells);
          socket.emit('lines_cleared',{attack:bombAttack,bombDefuse:true});
        }
      }

      if(this.ren>0){SFX.renReset();}
      this.combo=-1;this.ren=0;
      if(batchComboMode) this.batchComboBuffer=0;
      renderer&&renderer.endComboLabel();
      // 相手にRENリセットを通知
      socket.emit('line_clear_effect',{count:0,spinType:null,isB2B:false,ren:0,allClear:false});
      // バッチコンボ: コンボ終了時に蓄積攻撃を送信
      socket.emit('batch_combo_end',{ren:0});
      // ゴミは次のlockPieceまで遅延
    }

    // ── チーズモード: 消したガベージ行数分ゴミをせり上げる ──
    if (cheeseMode && garbageCountInClear > 0) {
      const cols = getGameCols();
      for (let i = 0; i < garbageCountInClear; i++) {
        const hole = Math.floor(Math.random() * cols);
        const garbageRow = Array(cols).fill('G');
        garbageRow[hole] = 0;
        this.board.shift();
        this.board.push(garbageRow);
      }
      this._boardDirty=true;
      this._ghostYCache=null;
    }

    // ── Durable Garbage: 耐久値减少 → 通常ゴミに変換 ──
    if(count>0){
      const cols=getGameCols();
      for(let r=0;r<this.board.length;r++){
        for(let c=0;c<cols;c++){
          const v=this.board[r][c];
          if(typeof v==='number'&&v>=1&&v<=10){
            if(v-1<=0){
              // 耐久消滅: 通常ゴミ行に変換（穴はランダム）。ペナルティ行は盤面下固定を保つ
              const holeCol=Math.floor(Math.random()*cols);
              const nr=Array(cols).fill('G');
              nr[holeCol]=0;
              if(this.board[r]&&this.board[r]._qpPenalty)nr._qpPenalty=true;
              this.board[r]=nr;
            } else {
              this.board[r][c]=v-1;
            }
          }
        }
      }
      this._anchorPenaltyRows();
    }

    // ── AllSpin / Warlock Penalty: 同数連続ライン消去でペナルティ ──
    if(count>0 && (myHasMod('allspin')||myHasMod('warlock'))){
      // 連続判定キー。
      // AllSpin: (スピン種別+消去行数)。sspin double ≠ tspin double
      // Warlock: スピン消去は行数で分類(sspin double と tspin double は同じ)。スピン以外は全て同一カテゴリ
      let curKey;
      if(myHasMod('warlock')){
        if(spinType && count>=1 && count<=3) curKey='spin-'+count;
        else curKey='other';
      }else{
        curKey=(spinType||'none')+'-'+count;
      }
      if(_allspinConsecType!==null && _allspinConsecType!==curKey){
        _allspinConsecCount=1;
        _allspinConsecType=curKey;
      } else {
        _allspinConsecCount++;
        _allspinConsecType=curKey;
      }
      if(_allspinConsecCount>=2){
        if(myHasMod('warlock')){
          // Warlock: 同数連続消去ペナルティ → 耐久ゴミ2段（解除まで10ライン必要）
          const cols=getGameCols();
          const WL_RELEASE=10;
          for(let i=0;i<2;i++){
            const dRow=Array(cols).fill(WL_RELEASE);
            dRow._qpPenalty=true;
            this._pushRow(dRow);this.board.shift();
          }
          this._anchorPenaltyRows();
          if(this.current){this.current.y=Math.max(-HIDDEN,this.current.y-2);this._garbagePushY+=2;}
          renderer&&renderer.onGarbageApplied(2);
          renderer&&renderer.onGarbageRowAdded(2);
        }else{
          // AllSpin: 耐久ゴミ1段
          const cols=getGameCols();
          const dRow=Array(cols).fill(8);
          dRow._qpPenalty=true;
          this._pushRow(dRow);this.board.shift();
          this._anchorPenaltyRows();
          if(this.current){this.current.y=Math.max(-HIDDEN,this.current.y-1);this._garbagePushY++;}
          renderer&&renderer.onGarbageApplied(1);
          renderer&&renderer.onGarbageRowAdded(1);
        }
      }
    } else if(count===0){
      // ── Warlock: スピン消去なし → 2行送信 + B2B+1（180°スピンもスピン判定に含める） ──
      if(myHasMod('warlock') && this.lastSpin){
        socket.emit('warlock_spin',{lockX:this._lockX||0,lockY:this._lockY||0,lockType:this._lockType||'',lockRot:this._lockRot||0});
        this.b2bCount++;
        this.b2b=true;
        SFX.spinLock();
        // HUD: ライン消しなしでもB2Bを即時反映（従来は次のライン消しまで更新されなかった）
        if(renderer){
          renderer._b2bCount=this.b2bCount;
          renderer._triggerLightning(this.b2bCount);
          renderer._punchB2bBadge();
          renderer.updateB2bBadge();
        }
        // ライン消しなしスピンは連続ライン消去ストリークを切る。
        // これにより次のライン消しスピンにペナルティ（耐久ゴミ）を与えない。
        _allspinConsecType=null;
        _allspinConsecCount=0;
      }
      // ペナルティ判定: ライン消しなしスピン以外の消去なし設置ではストリークを維持する
      // （違う種類のライン消しを挟んだ場合のみリセットされる）
    }

    // ── AllSpin / Warlock MOD: 「前回消去ライン数」をHUDへ常時反映 ──
    if(renderer && renderer.updateLastClear && renderer._lastClearMod){
      if(count>0){ this._lastClearShown=count; this._lastClearPiece=this._lockType; }
      renderer.updateLastClear(this._lastClearShown!==undefined?this._lastClearShown:-1, this._lastClearPiece);
    }

    this.lastSpin=null;this.lastSpinType=null;
    // ── Training data: emit piece_placed ────────────────────────
    if((roomSettings.recordTraining||quickPlayMode)&&this._boardBefore){
      try{
        socket.emit('piece_placed',{
          boardBefore: this._boardBefore,
          placedPiece: {type:this._lockType, rotation:this._lockRot, x:this._lockX, y:this._lockY},
          nextPieces: this.nextQueue.slice(0,5).map(p=>(typeof p==='string'?p:(p&&p.type)||p||'')),
          holdPiece: this.holdPiece||null,
          linesCleared: this._lastLinesCleared||0,
          boardAfter: this.board.map(r=>r.map(c=>c||0))
        });
      }catch(err){console.warn('[record] piece_placed error',err);}
    }
    const wasInDanger=this._lockedInDanger;
    this._lockedInDanger=false;
    const _linesCleared=this._lastLinesCleared||0;
    // クイックプレイ: ライン消去と同時に星を流す（サーバー確認待ちの遅延をなくす）
    // expert/drop: 相殺したラインは登らない（m/climb speedを上げない）→ 星の加速も送った分だけ
    const _cancelledLines=this._lastCancelledByGarbage||0;
    const _noCancelledXp=(roomSettings&&roomSettings.expertMode)||_qpDropMode;
    const _boostLines=_noCancelledXp?Math.max(0,_linesCleared-_cancelledLines):_linesCleared;
    if(typeof quickPlayMode!=='undefined'&&quickPlayMode&&_boostLines>0&&!this._pendingGameOver){
      qpLocalClearBoost(_boostLines);
      // 白い+Nポップもサーバー応答を待たず即表示（送ったラインから推定。正確な値はqp_updateで反映）
      if(!_qpDropMode){
        const _atk=(typeof attack==='number')?attack:0;
        const _mLines=(roomSettings&&roomSettings.duoHard)?Math.floor(_atk/2):((roomSettings&&roomSettings.duoOn)?Math.ceil(_atk/2):_atk);
        const _mul=1+((Math.max(1,Math.min(11,(typeof qpMyLevel!=='undefined'?qpMyLevel:1)|0))-1)/5);
        const _est=Math.round(_mLines*_mul*10)/10;
        if(_est>0.4){
          _qpMBounce=1;
          _qpLastLocalGainMs=performance.now();
          if(qpDuoGainActive())qpDuoPushGain(_est,'me');else qpPushGain(_est);
        }
      }
    }
    // CLUTCH: 上部ギリギリでラインを消して初めてクラッチ
    // ── Defeat notification (just a message, no game over) ──
    if(!this.defeated && (this.totalGarbageSent + this.totalAttackSent) >= 20){
      this.defeated = true;
      if(this._defeatCallback) this._defeatCallback('win');
    }
    this._clutchSpawnBoost=(wasInDanger&&_linesCleared>0)?10:0;
    this._boardDirty=true;
    this._ghostYCache=null;
    this.spawnPiece();
    this._clutchSpawnBoost=0;
    if(wasInDanger&&_linesCleared>0&&this.alive&&!this._pendingGameOver){
      renderer&&renderer.onClutch();
    }
    this._emitBoardUpdate();
    // Shogi mode: notify server that human placed a piece
    if(shogiMode)socket.emit('shogi_human_placed');
    // ゲームオーバー判定: pendingGameOverまたはスポーン失敗
    if(!this.alive||this._pendingGameOver||hadPendingGO){
      this.alive=false;this._pendingGameOver=false;
      this._stopPermanentRise&&this._stopPermanentRise();
    if(this._diceFreezeRaf){cancelAnimationFrame(this._diceFreezeRaf);this._diceFreezeRaf=null;}
    if(this._badholeCheck){clearInterval(this._badholeCheck);this._badholeCheck=null;}
      this._destroyTower();
      if(!isOfflineSolo){socket.emit('game_over',{totalAttackSent:this.totalAttackSent,totalGarbageReceived:this.totalGarbageReceived,pieceCount:this.pieceCount,elapsedMs:performance.now()-this.startTime});_enterSpectateOnDeath();}renderer&&renderer.onGameOver();_offlineSoloGameOverAutoReturn();
    }
  }

  _applyGarbageCap(armed, cap){
    let linesToAdd = 0;
    const now = performance.now();
    const remainingToBoard = [];
    const backToQueue = [];
    
    for (const g of armed) {
      if (linesToAdd >= cap) {
        backToQueue.push({...g, readyAt: now + qpGarbageReady(500, g.fromPuyo, g.lines)});
      } else {
        const canAdd = Math.min(g.lines, cap - linesToAdd);
        if (canAdd > 0) remainingToBoard.push({...g, lines: canAdd});
        if (canAdd < g.lines) {
          backToQueue.push({...g, lines: g.lines - canAdd, readyAt: now + qpGarbageReady(500, g.fromPuyo, g.lines - canAdd)});
        }
        linesToAdd += canAdd;
      }
    }
    
    if (linesToAdd > 0) {
      this._applyGarbageAnimated(remainingToBoard, linesToAdd);
    }
    for (const g of backToQueue) this.garbageQueue.unshift(g);
  }

  // ぷよから来たゴミの穴を1行ぶん決める。
  // 基本は直列穴（1回の送信につき穴列を固定＝穴が読みやすい）だが、
  // 行ごとに15%の確率で穴がずれる。ずれ率を低く保つことで読みやすさと
  // 「穴を完全には読ませない」バランスを取る。
  _puyoHoleCol(baseCol, cols){
    if(baseCol===undefined||baseCol===null) return Math.floor(Math.random()*cols);
    if(Math.random()>=_QPGARBAGE_PUYO_HOLE_SHIFT) return baseCol;
    if(cols<=1) return baseCol;
    // 同じ列を引いたら引き直す（=実際に「ずれた」ことを保証する）
    let c=baseCol;
    for(let i=0;i<8;i++){ c=Math.floor(Math.random()*cols); if(c!==baseCol) break; }
    return c;
  }

  // おじゃまミノ: 同じ穴のものをセットで、0.1秒ごとにグループを追加 + 振動
  _applyGarbageAnimated(armed,total){
    // 穴位置でグループ化
    const groups=[];
    const em=(_qpHardDuoEvent&&(_qpHardDuoEvent.until||0)>Date.now())?_qpHardDuoEvent.messiness:null;
    const hardSer=(quickPlayMode&&em!==undefined&&em!==null)?Math.max(0,1-em/100):null;
    for(const chunk of armed){
      const col=(chunk.helmet&&chunk.holeBase!==undefined)?chunk.holeBase:(chunk.holeCol!==undefined?chunk.holeCol:Math.floor(Math.random()*getGameCols()));
      let merged=false;
      for(const g of groups){
        if(g.col===col){g.count+=chunk.lines;merged=true;break;}
      }
      if(!merged)groups.push({col,count:chunk.lines,fromPuyo:!!chunk.fromPuyo,dice:!!chunk.dice,diceHoles:chunk.diceHoles,helmet:!!chunk.helmet,holeBase:chunk.holeBase,end:!!chunk.end,seriality:hardSer!==null?hardSer:((chunk.seriality!==undefined&&chunk.seriality!==null)?chunk.seriality:0.3)});
    }
    // 各グループの行データを作成
    const groupRows=groups.map(g=>{
      const rows=[];
      for(let i=0;i<g.count;i++){
        const cols=getGameCols();
        const row=Array(cols).fill('G');
        if(g.end){
          // ── End: 穴だけのゴミ（全マス空白） ──
          row.fill(0);
        }else if(g.dice){
          // ── サイコロ: 穴を開ける（開始時ゴミは diceHoles 個、通常は1個） ──
          const nh=Math.min(cols-1, Math.max(1, (g.diceHoles|0)||1));
          const cells=[...Array(cols).keys()];
          for(let k=cells.length-1;k>0;k--){const j=Math.floor(Math.random()*(k+1));const t=cells[k];cells[k]=cells[j];cells[j]=t;}
          for(let k=0;k<nh;k++)row[cells[k]]=0;
        }else if(g.helmet){
          // ── Helmet: 横に連続した2穴 ──
          const base=Math.max(0,Math.min(cols-2, g.holeBase!==undefined?g.holeBase:0));
          row[base]=0;
          row[base+1]=0;
        }else{
          // 30%で上の穴と同じ列に（直列）、それ以外はグループの既定列
          let holeCol;
          if(g.fromPuyo){
            // ぷよからのゴミ: 基本は固定列、行ごとに15%でずれる
            holeCol=this._puyoHoleCol(g.col, cols);
          }else if(this._lastGarbageHoleCol>=0&&Math.random()<g.seriality){
            holeCol=this._lastGarbageHoleCol;
          }else{
            // シリアリティ判定に外れた行はチャンク指定列（サーバーが確率計算済み）に従う。
            // ここでランダム列にすると二重ばらけになり設定確率以上に荒れる。
            holeCol=g.col;
          }
          row[holeCol]=0;
          this._lastGarbageHoleCol=holeCol;
        }
        rows.push(row);
      }
      return rows;
    });
    const instant = armed.some(g=>g.block);
    let idx=0;
    const applyGroup=()=>{
      if(idx>=groupRows.length)return;
      const rows=groupRows[idx];
      for(const row of rows){this._pushRow(row);this.board.shift();this.totalGarbageReceived++;if(this.current){this.current.y=Math.max(-HIDDEN,this.current.y-1);this._garbagePushY++;}}
      idx++;
      if(renderer){
        renderer.onGarbageRowAdded(rows.length); // まとめて振動
      }
      if(idx<groupRows.length&&!instant)setTimeout(applyGroup,100);
      else if(idx<groupRows.length)applyGroup();
    };
    SFX.garbageReceive();
    renderer&&renderer.onGarbageApplied(total);
    applyGroup();
  }

  // duo hard: 相方からの直列穴ゴミをキュー・アニメーション無しで即座に盤面へ出現させる
  applyGarbageDirect(lines,fromId,holeCol,seriality){
    lines=lines|0;
    if(lines<=0)return;
    const cols=getGameCols();
    let ch=(holeCol!==undefined&&holeCol!==null)?holeCol:Math.floor(Math.random()*cols);
    // 注意: 穴の維持/散らばり確率はサーバー側(qpSendFriendlyFire)で1回だけ適用済み。
    // ここで行ごとに再度散らばらせると二重ばらけ(穴バラすぎ)になるため全行 same column。
    const rows=[];
    for(let i=0;i<lines;i++){
      const row=Array(cols).fill('G');
      row[ch]=0;
      rows.push(row);
    }
    for(const row of rows){
      this._pushRow(row);
      this.board.shift();
      this.totalGarbageReceived++;
      if(this.current){this.current.y=Math.max(-HIDDEN,this.current.y-1);this._garbagePushY++;}
    }
    this._lastGarbageHoleCol=ch;
    renderer&&renderer.onGarbageRowAdded&&renderer.onGarbageRowAdded(rows.length);
    renderer&&renderer.onGarbageApplied&&renderer.onGarbageApplied(lines);
    SFX.garbageReceive();
  }

  _emitBoardUpdate(){
    const data = {
      board:this.board.map(row=>row.map(c=>c||0)),
      score:this.score,lines:this.lines,level:this.level,
      currentPiece:{...this.current},nextPieces:this.nextQueue.slice(0,5),holdPiece:this.holdPiece,
      // Stats
      pps: this.pps,
      apm: this.apm,
      vs: this.vs,
      garbageQueue: this.garbageQueue,
      b2bCount: this.b2bCount,
      cheeseHandCount: cheeseMode ? cheeseHandCount : undefined,
      tiltAngle: renderer ? (renderer.tiltAngle||0) : 0,
      shakePower: renderer ? (renderer.shakePower||0) : 0,
      boardOffsetY: renderer ? (renderer.boardOffsetY||0) : 0,
    };
    // クイックプレイ: リプレイ再生で m / climb speed を出せるように記録
    if(typeof quickPlayMode!=='undefined'&&quickPlayMode){
      const _qme=(typeof qpPlayerMap!=='undefined'&&qpPlayerMap)?qpPlayerMap[socket.id]:null;
      data.qpM=_qme?(_qme.m||0):0;
      data.qpLevel=_qme?(_qme.level||1):1;
      data.qpClimbSpeed=(typeof qpStarSpeed==='number')?qpStarSpeed:0;
    }
    socket.emit('board_update', data);
    ReplayRecorder.record('board_update', data);
  }

  // ロック時に準備済みゴミを一括適用
  // Puyoからのゴミ用: 直前の穴(および左右1列)に重ならないランダム穴を返す
  _applyReadyGarbage(){
    const now=performance.now();
    // ライン消去後0.1秒の競り上がり停止
    if(this._risePauseUntil&&now<this._risePauseUntil)return;
    const armed=this.garbageQueue.filter(g=>g.readyAt<=now);
    if(armed.length===0)return;
    // コンボ中はゴミを適用しない（次のロックまで待つ）
    if(this.ren>=1&&!puyotetMode)return;
    // Last Stand: せり上がり中は次のゴミを出現させない（終わるまで待つ）
    if(this._lsRiseQueue&&this._lsRiseQueue.length>0)return;
    this.garbageQueue=this.garbageQueue.filter(g=>g.readyAt>now);
    const cap=(slowMode&&!puyotetMode)?1:(puyotetMode?8:(fourWideMode?4:10));
    let linesToAdd=0;
    const backToQueue=[];
    const lsRows=[]; // Last Stand: 0.2秒ごとに1段ずつ適用する行
    const qpRows=[]; // Quick Play: 0.2秒ごとに1段ずつせり上げる行
    for(const g of armed){
      if(linesToAdd>=cap){backToQueue.push({...g,readyAt:now+qpGarbageReady(300,g.fromPuyo,g.lines)});continue;}
      const canAdd=Math.min(g.lines,cap-linesToAdd);
      if(canAdd>0){
        const cols=getGameCols();
        // ── 穴バラ判定: エントリごとに1回（倍率で行数が増えても判定は1回）。
        // 倍率が行数を増やす前に判定を下し、増えた行は同じ判定に従う ──
        let entryHole;
        const _ser=(g.seriality!==undefined&&g.seriality!==null)?g.seriality:0.3;
        if(this._lastGarbageHoleCol>=0&&Math.random()<_ser){
          entryHole=this._lastGarbageHoleCol; // 前回の穴を維持（直列）
        }else{
          entryHole=g.holeCol!==undefined?g.holeCol:Math.floor(Math.random()*cols);
        }
        for(let i=0;i<canAdd;i++){
          let holeCol;
          // ── ぷよからのゴミ: 基本は固定穴、行ごとに15%でずれる（独自挙動） ──
          if(g.fromPuyo){
            holeCol=this._puyoHoleCol(g.holeCol, cols);
          }
          // ── Warlock: 散らばった穴（各行ランダム・独自挙動） ──
          else if(g.scatteredHole){
            holeCol=g.holeCol!==undefined?g.holeCol:Math.floor(Math.random()*cols);
          }
          // ── 通常 / Last Stand / Helmet: エントリ判定に従う ──
          else{
            holeCol=entryHole;
          }
          if(g.holes3){
            const shiftInterval = Math.max(1, g.holes3);
            const phase = Math.floor(linesToAdd / shiftInterval) % 3;
            const baseCol = g.holeCol !== undefined ? g.holeCol : holeCol;
            holeCol = (baseCol + phase) % cols;
          }
          const row=Array(cols).fill('G');
          // ── End: 穴だけのゴミ（全マス空白。盤面全体が1段せり上がる） ──
          if(g.end){
            row.fill(0);
          }
          // ── Bad Hole: 網目模様（ゴミ・穴を交互に、行ごとにずらして配置） ──
          else if(g.badHole){
            this._badholeMeshN=(this._badholeMeshN||0)+1;
            const off=(this._badholeMeshN%2);
            for(let c=0;c<cols;c++){ if((c+off)%2===0)row[c]=0; }
          }else if(g.messy){
            const hc=Math.floor(Math.random()*cols);
            row[hc]=0;
          }else if(g.helmet){
            // ── Helmet: 横に連続した2穴 ──
            const base=Math.max(0,Math.min(cols-2, g.holeBase!==undefined?g.holeBase:0));
            row[base]=0;
            row[base+1]=0;
          }else if(g.dice){
            // ── サイコロ: 穴を開ける（開始時ゴミは diceHoles 個、通常は1個） ──
            const nh=Math.min(cols-1, Math.max(1, (g.diceHoles|0)||1));
            const cells=[...Array(cols).keys()];
            for(let k=cells.length-1;k>0;k--){const j=Math.floor(Math.random()*(k+1));const t=cells[k];cells[k]=cells[j];cells[j]=t;}
            for(let k=0;k<nh;k++)row[cells[k]]=0;
          }else{
            row[holeCol]=0;
          }
          // ── Rock MOD: 受けたゴミを穴なし(R)にする ──
          if(myHasMod('rock') && !g.end){
            for(let c=0;c<cols;c++) row[c]='R';
          }
          // ── Block: 一気に出る（laststandの1段ずつのせり上がりより優先） ──
          // ── Last Stand / Quick Play: 0.2秒ごとに1段ずつ出現 ──
          if(g.block){
            this._pushRow(row);this.board.shift();
            this.totalGarbageReceived++;
            if(this.current){this.current.y=Math.max(-HIDDEN,this.current.y-1);this._garbagePushY++;}
          }else if(g.laststandConsecutive){
            lsRows.push(row);
          }else if(quickPlayMode&&!(roomSettings&&roomSettings.expertMode)&&!_qpDropMode){
            qpRows.push(row);
          }else{
            this._pushRow(row);this.board.shift();
            this.totalGarbageReceived++;
            if(this.current){this.current.y=Math.max(-HIDDEN,this.current.y-1);this._garbagePushY++;}
          }
          linesToAdd++;
          this._lastGarbageHoleCol=holeCol;
        }
      }
      if(canAdd<g.lines)backToQueue.push({...g,lines:g.lines-canAdd,readyAt:now+qpGarbageReady(300,g.fromPuyo,g.lines-canAdd)});
    }
    for(const g of backToQueue)this.garbageQueue.unshift(g);
    if(linesToAdd>0){
      this.cancelLock();
      SFX.garbage();
      renderer&&renderer.onGarbageApplied(linesToAdd);
    }
    // Last Stand rows: 1段ずつ200ms間隔でせり上げ（未適用分は _lsRiseQueue に保持し、消した分と相殺可能）
    if(lsRows.length>0){
      if(this._lsRiseQueue&&this._lsRiseQueue.length>0){
        // 既にせり上がり中: 新しいごみを既存の上昇キューに追加し、同時上昇を防ぐ（順次処理される）
        for(const r of lsRows)this._lsRiseQueue.push(r);
      }else{
        this._lsRiseQueue=lsRows;
        const applyLsRow=()=>{
          if(!this._lsRiseQueue||this._lsRiseQueue.length===0){this._lsRiseQueue=null;return;}
          const row=this._lsRiseQueue.shift();
          this._pushRow(row);this.board.shift();
          this.totalGarbageReceived++;
          if(this.current){this.current.y=Math.max(-HIDDEN,this.current.y-1);this._garbagePushY++;}
          renderer&&renderer.onGarbageRowAdded(1);
          if(this._lsRiseQueue.length>0)setTimeout(applyLsRow,100);
          else this._lsRiseQueue=null;
        };
        applyLsRow();
      }
    }else if(qpRows.length>0){
      // Quick Play: 用意したゴミはまとめて出現せず、0.2秒ごとに1段ずつせり上げる
      if(this._qpRiseQueue)this._qpRiseQueue.push(...qpRows);
      else this._beginRiseQueue(qpRows);
    }else{
      renderer&&renderer.onGarbageRowAdded(linesToAdd);
    }
  }

  // 0.2秒ごとに1段ずつゴミをせり上げる（Quick Play用。適用中は _qpRiseQueue に保持）
  _beginRiseQueue(rows){
    if(!rows||rows.length===0)return;
    if(this._qpRiseQueue){this._qpRiseQueue.push(...rows);return;}
    this._qpRiseQueue=rows;
    const applyOne=()=>{
      const q=this._qpRiseQueue;
      if(!q||q.length===0){this._qpRiseQueue=null;return;}
      // ライン消去後0.1秒の競り上がり停止
      if(this._risePauseUntil&&performance.now()<this._risePauseUntil){setTimeout(applyOne,40);return;}
      const row=q.shift();
      this._pushRow(row);this.board.shift();
      this.totalGarbageReceived++;
      if(this.current){this.current.y=Math.max(-HIDDEN,this.current.y-1);this._garbagePushY++;}
      if(renderer&&renderer.onGarbageRowAdded)renderer.onGarbageRowAdded(1);
      if(q.length>0)setTimeout(applyOne,100);
      else this._qpRiseQueue=null;
    };
    applyOne();
  }

  // 現在ミノ位置のみ軽量送信（毎フレーム近い頻度で呼ばれる）
  _emitCurrentPiece(){
    if(!this.current)return;
    socket.emit('piece_update',{currentPiece:{...this.current}});
    ReplayRecorder.record('piece_update',{currentPiece:{...this.current}});
  }

  // ── Tower MOD ────────────────────────────────────────────────
  // 永久ブロック(X)を最下段(床)に固定し、通常ゴミはその上に出現する。
  // 'X' は絶対に一番下(床)で固定され、通常ゴミは 'X' の直上に居座る。
  _pushRow(row){
    this._boardDirty=true; // ゴミ行追加で盤面を再描画
    this._ghostYCache=null;
    this.board.push(row);
    if(this._towerPermanent>0)this._anchorTowerPermanent();
    if(this._qpPermanentGarbage>0)this._anchorHardDuoPermanent();
    this._anchorPenaltyRows();
  }

  // AllSpin/Warlock のペナルティ行（耐久ゴミ）は盤面下（床）に固定する
  _anchorPenaltyRows(){
    const pRows=[];
    for(let r=this.board.length-1;r>=0;r--){
      const row=this.board[r];
      if(row&&row._qpPenalty){pRows.unshift(row);this.board.splice(r,1);}
    }
    if(pRows.length===0)return;
    this.board.push(...pRows);
  }

  // 永久ゴミ('R')を1段ずつ1秒間隔で盤面へ出現させる（全モード共通）
  _queuePermanentRise(n){
    if(!(n>0))return;
    this._qpPermanentGarbage=(this._qpPermanentGarbage||0)+n;
    this._permanentRiseCount=(this._permanentRiseCount||0)+n;
    if(this._permanentRiseTimer)return;
    const step=()=>{
      this._permanentRiseTimer=null;
      if(!this.alive||!(this._permanentRiseCount>0)){this._permanentRiseCount=0;return;}
      const cols=getGameCols();
      const row=Array(cols).fill('R');
      row._qpPermanent=true;
      this.board.push(row);
      this.board.shift();
      this._permanentRiseCount--;
      if(this.current){this.current.y=Math.max(-HIDDEN,this.current.y-1);this._garbagePushY++;}
      this._anchorHardDuoPermanent();
      this._boardDirty=true;
    this._ghostYCache=null;
      try{renderer&&renderer.onGarbageRowAdded&&renderer.onGarbageRowAdded(1);}catch(e){}
      if(this._permanentRiseCount>0)this._permanentRiseTimer=setTimeout(step,1000);
    };
    this._permanentRiseTimer=setTimeout(step,50);
  }
  _stopPermanentRise(){
    if(this._permanentRiseTimer){clearTimeout(this._permanentRiseTimer);this._permanentRiseTimer=null;}
    this._permanentRiseCount=0;
  }

  _anchorHardDuoPermanent(){
    if(!this._qpPermanentGarbage)return;
    const perm=[];
    for(let r=this.board.length-1;r>=0;r--){
      const row=this.board[r];
      if(row&&row.every(c=>c==='R')){perm.unshift(row);this.board.splice(r,1);}
    }
    if(!perm.length)return;
    const cols=getGameCols();
    while(this.board.length+perm.length<ROWS+HIDDEN)this.board.unshift(Array(cols).fill(0));
    this.board.push(...perm);
  }

  // 盤面中の全 'X' 行を集め、最下段(床)に再配置する（長さ中立）。
  // これにより 'X' は盤面の底に固定され、通常ゴミはその上に出現する。
  _anchorTowerPermanent(){
    if(this._towerPermanent<=0)return;
    const xRows=[];
    for(let r=this.board.length-1;r>=0;r--){
      if(this.board[r]&&this.board[r].includes('X')){
        xRows.unshift(this.board[r]);this.board.splice(r,1);
      }
    }
    if(xRows.length===0)return;
    const insertAt=this.board.length; // 末尾(底)に挿入 → 'X' が床、通常ゴミはその上
    this.board.splice(insertAt,0,...xRows);
  }

  // 消去時の直角三角形パーティクル（薄い白・小さめ・10個・飛び散る）
  // Last Stand: せり上がり中の未適用ゴミを、消したライン数分だけ相殺（減らす）
  _cancelLastStandRise(n){
    if(!this._lsRiseQueue||n<=0)return 0;
    const removed=Math.min(n,this._lsRiseQueue.length);
    this._lsRiseQueue.splice(0,removed);
    return removed;
  }

  // Rock MOD: 底から n 段の穴なしゴミ(R)行を除去（盤面長を保つ）
  _removeRockGarbage(n){
    if(n<=0)return 0;
    const cols=getGameCols();
    let removed=0;
    for(let i=0;i<n;i++){
      let idx=-1;
      for(let r=this.board.length-1;r>=0;r--){
        if(this.board[r]&&this.board[r].every(c=>c==='R')){idx=r;break;}
      }
      if(idx<0)break;
      this.board.splice(idx,1);
      this.board.unshift(Array(cols).fill(0));
      if(this.current){this.current.y=Math.min(ROWS+HIDDEN-1,this.current.y+1);this._garbagePushY=Math.max(0,this._garbagePushY-1);}
      removed++;
    }
    if(removed>0){this._boardDirty=true;this._ghostYCache=null;}
    return removed;
  }

  _initTower(){
    if(this._towerEl){try{this._towerEl.remove();}catch(e){} this._towerEl=null;}
    if(this._towerDecayTimer){clearInterval(this._towerDecayTimer);this._towerDecayTimer=null;}
    this._towerLevel=0.0;this._towerPermanent=0;
    this._towerDisplay=0.0;this._towerTarget=0.0;this._towerAnim=false;
    this._updateTowerPermanent();
    this._updateTowerHUD(0);
    // ── Tower MOD: 0.1秒ごとに階層 -0.02（時間経過でゴミが増える。減少は以前の2倍） ──
    this._towerDecayTimer=setInterval(()=>{
      if(!this.alive){clearInterval(this._towerDecayTimer);this._towerDecayTimer=null;return;}
      if(!myHasMod('tower')){clearInterval(this._towerDecayTimer);this._towerDecayTimer=null;return;}
      this._towerLevel=Math.max(0,Math.min(9,this._towerLevel-0.02));
      this._updateTowerPermanent();
      this._updateTowerHUD(-0.02);
    },100);
  }

  _towerTargetRows(){
    // 永久ゴミの数 = 10 - レベル（最初はレベル0で10ライン）
    return Math.max(1, 10 - Math.round(this._towerLevel));
  }

  _updateTowerPermanent(){
    if(this._towerPermanent===undefined)return;
    // 盤面の実際の 'X' 行数と同期し、_towerPermanent のズレ(>5個や隠し段への侵入)を防ぐ
    let actualX=0;
    for(const row of this.board){
      if(row&&row.includes('X'))actualX++;
    }
    this._towerPermanent=actualX;
    const target=this._towerTargetRows();
    while(this._towerPermanent<target){
      const cols=getGameCols();
      const row=Array(cols).fill('X'); // 消えない（穴なし）。通常ゴミと同じく最下段へ
      this.board.push(row);this.board.shift();
      if(this.current){this.current.y=Math.max(-HIDDEN,this.current.y-1);this._garbagePushY++;}
      this._towerPermanent++;
      this._boardDirty=true;
      this._ghostYCache=null;
      this._emitBoardUpdate&&this._emitBoardUpdate();
    }
    while(this._towerPermanent>target){
      // 不要になった永久ゴミは即時消す（穴空きゴミには変換しない）。
      // 盤面から行を削除するだけで、プレイヤーの消去判定(ライン数/スコア/攻撃)には含めない。
      let idx=-1;
      for(let r=0;r<this.board.length;r++){
        const b=this.board[r];
        if(b&&b.includes('X')){idx=r;break;}
      }
      if(idx<0)break;
      const cols=getGameCols();
      this.board.splice(idx,1);                     // 行を削除（消える）
      this.board.unshift(Array(cols).fill(0));      // 長さを保つために非表示段へ空行を補充
      if(this.current){this.current.y=Math.min(ROWS+HIDDEN-1,this.current.y+1);this._garbagePushY=Math.max(0,this._garbagePushY-1);}
      this._towerPermanent--;
      this._boardDirty=true;
      this._ghostYCache=null;
      this._emitBoardUpdate&&this._emitBoardUpdate();
    }
    this._anchorTowerPermanent();
  }

  _updateTowerHUD(delta){
    if(!this._towerEl){
      const pc=document.getElementById('pixi-container');
      if(!pc)return;
      const el=document.createElement('div');
      el.id='tower-level-hud';
      el.style.cssText='position:absolute;z-index:600;font-family:Orbitron,sans-serif;font-size:1.1rem;color:#ff9a00;letter-spacing:0.05em;text-shadow:0 0 8px rgba(255,154,0,0.6);pointer-events:none;text-align:center;';
      pc.appendChild(el);this._towerEl=el;
    }
    // NEXTプレビューの下に配置（グローバル座標。毎回再計算で追従）
    try{
      const fsc=renderer._uiScale||1;
      const gp=renderer.nextCont.toGlobal({x:0,y:265*fsc+14});
      const canvas=renderer.app.view;
      const rect=canvas.getBoundingClientRect();
      const ratioX=rect.width/renderer.app.screen.width;
      const ratioY=rect.height/renderer.app.screen.height;
      const pcRect=document.getElementById('pixi-container').getBoundingClientRect();
      const sx=rect.left-pcRect.left+gp.x*ratioX;
      const sy=rect.top-pcRect.top+gp.y*ratioY;
      this._towerEl.style.left=Math.round(sx)+'px';
      this._towerEl.style.top=Math.round(sy)+'px';
    }catch(e){ this._towerEl.style.left='70%'; this._towerEl.style.top='8px'; }
    this._towerTarget=this._towerLevel;
    if(this._towerAnim)return; // アニメーション中はループが目標値を追う
    this._towerAnim=true;
    const startVal=this._towerDisplay;
    const startTime=performance.now();
    const dur=350;
    const dir=delta>=0?'up':'down';
    const step=()=>{
      const t=Math.min(1,(performance.now()-startTime)/dur);
      const e=1-Math.pow(1-t,3);
      const val=startVal+(this._towerTarget-startVal)*e;
      this._towerDisplay=val;
      this._towerEl.textContent='Lv '+val.toFixed(2);
      const off=(1-t)*(dir==='up'?-6:6);
      this._towerEl.style.transform='translateY('+off+'px)';
      this._towerEl.style.color=(dir==='up'?'#00ff88':'#ff3366');
      if(t<1){requestAnimationFrame(step);}
      else{
        this._towerDisplay=this._towerTarget;
        this._towerEl.textContent='Lv '+this._towerTarget.toFixed(2);
        this._towerEl.style.transform='translateY(0)';
        this._towerEl.style.color='#ff9a00';
        this._towerAnim=false;
      }
    };
    requestAnimationFrame(step);
  }

  _destroyTower(){
    if(this._towerEl){try{this._towerEl.remove();}catch(e){} this._towerEl=null;}
  }

  // ── Bad Hole: 盤面のゴミ行が3行未満のとき、0.5秒ごとに1行ずつ補充 ──
  _spawnBadHoleLine(){
    const cols=getGameCols();
    const row=Array(cols).fill('G');
    const numHoles=Math.min(cols-1, 4+Math.floor(Math.random()*3));
    const cells=[...Array(cols).keys()];
    for(let k=cells.length-1;k>0;k--){const j=Math.floor(Math.random()*(k+1));const t=cells[k];cells[k]=cells[j];cells[j]=t;}
    for(let h=0;h<numHoles;h++){ row[cells[h]]=0; }
    this._pushRow(row);this.board.shift();
    this.totalGarbageReceived++;
    if(this.current){this.current.y=Math.max(-HIDDEN,this.current.y-1);this._garbagePushY++;}
    renderer&&renderer.onGarbageApplied(1);
    renderer&&renderer.onGarbageRowAdded(1);
  }

  _initBadholeIdle(){
    if(this._badholeCheck)clearInterval(this._badholeCheck);
    this._badholeIdleSince=performance.now();
    this._badholeCheck=setInterval(()=>{
      if(!this.alive||!this.current)return;
      // 初期4ラインなど、badholeの保留ゴミがある間は補充しない（二重出現防止）
      if(this.garbageQueue.some(g=>g.badHole&&g.lines>0))return;
      let gRows=0;
      for(const row of this.board){ if(row&&row.some(c=>c==='G')) gRows++; }
      if(gRows<3) this._spawnBadHoleLine();
    },500);
  }

  // ── MOD: Magic ── 盤面上のゴミ行の穴位置をランダムに再配置
  _randomizeGarbageHoles(){
    for(const row of this.board){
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
    this._boardDirty=true;
    this._ghostYCache=null;
  }

  queueGarbage(lines,fromId,holes3,targetMod,holeCol,duoHard,seriality,fromPuyo,modList){
    // 受信側MOD判定: サーバーから来たMOD配列（複数可）を優先し、無ければ先頭MOD文字列のみ
    const _ml=Array.isArray(modList)?modList.filter(m=>m&&m!=='none'):((targetMod&&targetMod!=='none')?[targetMod]:[]);
    const has=m=>_ml.includes(m);
    // ── MOD: Rock ── 完全仕様変更: ゴミは即盤面に出現（キューに溜まらない）。
    // 一度に出るのは最大10ライン。10以上は3秒後に余りを10ライン以内で出す（以降繰り返し）。
    // キューを経由しないため相殺は発生しない。全行穴なし('R')。
    if(has('rock')){
      const pushRows=(n,baseHole,ser)=>{
        const cols=getGameCols();
        for(let i=0;i<n;i++){
          let hc;
          if(this._lastGarbageHoleCol>=0&&Math.random()<ser){hc=this._lastGarbageHoleCol;}
          else{hc=(baseHole!==undefined&&baseHole!==null)?baseHole:Math.floor(Math.random()*cols);}
          hc=Math.max(0,Math.min(cols-1,hc|0));
          const row=Array(cols).fill('G'); // 通常のゴミ（穴あり）
          row[hc]=0;
          this._lastGarbageHoleCol=hc;
          this.board.push(row);
          this.board.shift();
        }
        this.totalGarbageReceived+=n;
        if(this.current){this.current.y=Math.max(-HIDDEN,this.current.y-n);this._garbagePushY+=n;}
        this._boardDirty=true;
    this._ghostYCache=null;
        try{renderer&&renderer.onGarbageApplied&&renderer.onGarbageApplied(n);}catch(e){}
        try{renderer&&renderer.onGarbageRowAdded&&renderer.onGarbageRowAdded(n);}catch(e){}
        SFX&&SFX.garbage&&SFX.garbage();
      };
      // 穴のばらけ方: 通常キューと同じ（シリアリティで前の穴に追従・外れたら配送の穴列）
      const rser=(seriality===undefined||seriality===null)?0.3:Math.max(0,Math.min(1,seriality));
      const rbase=(holeCol!==undefined&&holeCol!==null)?holeCol:Math.floor(Math.random()*getGameCols());
      let rest=lines|0;
      const first=Math.min(10,Math.max(0,rest));
      if(first>0){pushRows(first,rbase,rser);rest-=first;}
      if(rest>0){
        this._rockPending=(this._rockPending||0)+rest;
        if(!this._rockTimer){
          const schedule=()=>{
            this._rockTimer=setTimeout(()=>{
              this._rockTimer=null;
              if(!this.alive||!(this._rockPending>0))return;
              const n=Math.min(10,this._rockPending);
              this._rockPending-=n;
              pushRows(n,rbase,rser);
              if(this._rockPending>0)schedule();
            },3000);
          };
          schedule();
        }
      }
      return;
    }
    // バッチコンボ: 蓄積バッファからゴミを相殺
    if(batchComboMode && this.batchComboBuffer > 0){
      const canCancel=Math.min(lines,this.batchComboBuffer);
      this.batchComboBuffer-=canCancel;
      lines-=canCancel;
      if(lines<=0)return;
    }
    // ── duo hard: 全行同じholeColの直列穴・待ちなし即時（MODによる再ロールより優先） ──
    if(duoHard){
      const ch=(holeCol!==undefined&&holeCol!==null)?holeCol:Math.floor(Math.random()*getGameCols());
      const ser=(seriality===undefined||seriality===null)?1:Math.max(0,Math.min(1,seriality));
      const readyAt=performance.now();
      while(lines>0){const chunk=Math.min(lines,10);this.garbageQueue.push({lines:chunk,fromId,readyAt,holeCol:ch,holes3:0,duoHard:true,seriality:ser});lines-=chunk;}
      return;
    }
    // ── MOD: Tower (受ける側) ── 受けるゴミ量を階層で乗算
    if(has('tower')){
      const lv=this._towerLevel||0;
      lines=Math.max(0,Math.round(lines*(lv+5)/10));
      const readyAt=performance.now()+qpGarbageReady(1000);
      const holeCol=Math.floor(Math.random()*getGameCols());
      this.garbageQueue.push({lines,fromId,readyAt,holeCol,holes3:holes3||0});
      return;
    }
    // ── MOD: Block (受ける側) ── 3秒待ってから一括出現（laststandより優先。溜めずに一気にせり上がる） ──
    if(has('block')){
      const readyAt=performance.now()+3000;
      const holeCol=Math.floor(Math.random()*getGameCols());
      this.garbageQueue.push({lines,fromId,readyAt,holeCol,holes3:holes3||0,block:true});
      return;
    }
    // ── MOD: Last Stand (受ける側) ── 3倍はサーバー側で適用済み。
    // 専用の10秒蓄積windupは廃止し、QP標準の保留/警告windupに統一。
    // ── MOD: Bad Hole (受ける側) ── 攻撃半減(サーバー側)・一度に最大2段・穴5~7個・出現2秒
    if(has('badhole')){
      lines=Math.min(lines,2);
      const readyAt=performance.now()+2000;
      const holeCol=Math.floor(Math.random()*getGameCols());
      this.garbageQueue.push({lines,fromId,readyAt,holeCol,holes3:0,badHole:true});
      return;
    }
    // ── MOD: Warlock (受ける側) ── 半減・3秒準備・穴がバラバラ
    if(has('warlock')){
      const readyAt=performance.now()+3000;
      for(let i=0;i<lines;i++){
        const hc=Math.floor(Math.random()*getGameCols());
        this.garbageQueue.push({lines:1,fromId,readyAt,holeCol:hc,holes3:0,scatteredHole:true});
      }
      return;
    }
    // ── MOD: Messiness (受ける側) ── 受けるゴミの穴が乱雑(アナバラ)・出現まで3秒
    if(has('messiness')){
      const readyAt=performance.now()+3000;
      const holeCol=Math.floor(Math.random()*getGameCols());
      this.garbageQueue.push({lines,fromId,readyAt,holeCol,holes3:0,messy:true});
      return;
    }
    // ── MOD: サイコロ (受ける側) ── 穴がすごくバラバラ（受信量の減少なし）
    if(has('dice')){
      const readyAt=performance.now()+qpGarbageReady(1000);
      if(!puyotetMode&&lines>10){
        while(lines>0){const chunk=Math.min(lines,10);this.garbageQueue.push({lines:chunk,fromId,readyAt,holes3:0,dice:true});lines-=chunk;}
      }else{this.garbageQueue.push({lines,fromId,readyAt,holes3:0,dice:true});}
      return;
    }
    // ── MOD: Helmet (受ける側) ── 2つ隣り合わせの穴・直列・次キューごとに±1列ずつ蛇行
    if(has('helmet')){
      if(this._helmetHoleBase===undefined){
        this._helmetHoleBase=Math.floor(Math.random()*(getGameCols()-1));
      }
      const base=this._helmetHoleBase;
      const readyAt=performance.now()+qpGarbageReady(1000);
      for(let i=0;i<lines;i++){
        this.garbageQueue.push({lines:1,fromId,readyAt,holeBase:base,holes3:0,helmet:true});
      }
      // 次のキューイベント用に±1(またはそのまま)ずらす（蛇行）
      const d=[-1,0,1][Math.floor(Math.random()*3)];
      this._helmetHoleBase=Math.max(0,Math.min(getGameCols()-2, base+d));
      return;
    }
    // ── MOD: End (受ける側) ── 受信量はサーバー側で半減・3秒準備・穴だけ(全マス空白)のゴミで盤面全体がせり上がる
    if(has('end')){
      const readyAt=performance.now()+3000;
      this.garbageQueue.push({lines,fromId,readyAt,holes3:0,end:true});
      return;
    }
    // ── MOD: Rock (受ける側) ── 穴なしゴミ(R)化は _applyReadyGarbage で行う。ここでは通常エントリを積む
    if(has('rock')){
      const readyAt=performance.now()+qpGarbageReady(1000);
      if(!puyotetMode&&lines>10){
        while(lines>0){const chunk=Math.min(lines,10);const holeCol=Math.floor(Math.random()*getGameCols());this.garbageQueue.push({lines:chunk,fromId,readyAt,holeCol,holes3:holes3||0});lines-=chunk;}
      }else{const holeCol=Math.floor(Math.random()*getGameCols());this.garbageQueue.push({lines,fromId,readyAt,holeCol,holes3:holes3||0});}
      return;
    }
    // ── 通常処理 ──
    // 準備完了時間。ぷよから来た火力（ぷよvsテトリス）は「受信ミノ/4秒」。
    const readyAt=performance.now()+qpGarbageReady(1000,fromPuyo,lines);
    // ── Puyoからのゴミ: 1回の送信につき穴列を固定する（直列穴） ──
    // seriality:0 により通常分岐でも g.holeCol がそのまま使われる。
    // fromPuyo を残すのは、1回のロック上限で持ち越し randomised されたgarden再度
    // 「残りミノ/4秒」で待ちなおすため。
    if(fromPuyo){
      const puyoHoleCol=Math.floor(Math.random()*getGameCols());
      this.garbageQueue.push({lines,fromId,readyAt,holeCol:puyoHoleCol,holes3:0,seriality:0,fromPuyo:true});
      return;
    }
    if(!puyotetMode&&lines>10){
      while(lines>0){const chunk=Math.min(lines,10);const holeCol=Math.floor(Math.random()*getGameCols());this.garbageQueue.push({lines:chunk,fromId,readyAt,holeCol,holes3:holes3||0,seriality:(seriality===undefined||seriality===null)?0.3:seriality});lines-=chunk;}
    }else{const holeCol=Math.floor(Math.random()*getGameCols());this.garbageQueue.push({lines,fromId,readyAt,holeCol,holes3:holes3||0,seriality:(seriality===undefined||seriality===null)?0.3:seriality});}
  }

  calcScore(count,isTSpin,isMini,isB2B,combo){
    const base={1:100,2:300,3:500,4:800};
    const ts={0:400,1:800,2:1200,3:1600};
    const mini={1:200,2:400};
    let pts=isTSpin&&!isMini?(ts[count]||0):isMini?(mini[count]||100):(base[count]||0);
    if(isB2B)pts=Math.floor(pts*1.5);
    pts*=this.level;
    if(combo>0)pts+=50*combo*this.level;
    return pts;
  }

  // ── MOD: Snow ── 送ったライン10ごとに盤面を1段/1列ずつ交互に広げる（最大20x20）
  // 10ラインごとのステップ: 奇数=縦+1, 偶数=横+1
  _checkSnowGrow(){
    if(!myHasMod('snow'))return;
    if(!this.alive)return;
    const target=Math.floor((this.totalAttackSent||0)/10);
    if(target<=(this._snowGrowStep||0))return;
    if(this._snowGrowPending)return;
    const step=Math.min(target,32); // 4x4→20x20 は32ステップ
    if(step<=(this._snowGrowStep||0))return;
    this._snowGrowPending=true;
    // ライン消去処理・描画コールの終了後に盤面サイズを反映する
    setTimeout(()=>{
      this._snowGrowPending=false;
      if(!this.alive||gameState!==this)return;
      if(!(snowCols>0))return;
      const t2=Math.min(Math.floor((this.totalAttackSent||0)/10),32);
      if(t2<=(this._snowGrowStep||0))return;
      this._applySnowGrowth(t2);
    },0);
  }

  _applySnowGrowth(step){
    if(!myHasMod('snow'))return;
    if(!(snowCols>0))return;
    const targetH=Math.min(20,4+Math.ceil(step/2));
    const targetW=Math.min(20,4+Math.floor(step/2));
    // 幅を右側へ追加（既存ブロック位置は保持）
    while(getGameCols()<targetW){
      for(const row of this.board)row.push(0);
      snowCols=getGameCols()+1;
    }
    // 高さを可視領域の上側へ追加（底に寄せたまま上に余白を増やす）
    while(ROWS<targetH){
      this.board.splice(HIDDEN,0,new Array(getGameCols()).fill(0));
      ROWS++;
    }
    this._snowGrowStep=step;
    this._boardDirty=true;
    this._ghostYCache=null;
    _snowRebuildRenderer();
    try{
      if(typeof addChatSystem==='function'&&document.getElementById('chat-messages'))addChatSystem(`❄ SNOW — 盤面が ${getGameCols()}×${ROWS} に広がった`);
    }catch(e){}
  }

  hold(){
    this._nextDirty=true;this._holdDirty=true; // HOLD/NEXTが変わった
    if(this._diceFrozen()) return;
    if(myHasMod('helmet'))return; // Helmet MOD: ホールド使用不可
    if(this.holdUsed)return;
    this.holdUsed=true;
    const type=this.current.type;
    const customShape=this.current.customShape||null;
    if(this.holdPiece!==null){
      const nextType=this.holdPiece;
      const nextCustomShape=this.holdCustomShape||null;
      this.holdPiece=type;
      this.holdCustomShape=customShape;
      const _spX2=Math.floor((getGameCols()-4)/2);
      // ── MOD: Snow ── スポーン地点を1マス上に上げる
      const _spawnBaseY=SPAWN_Y-(myHasMod('snow')?1:0);
      this.current={type:nextType,rotation:0,x:_spX2,y:_spawnBaseY,customShape:nextCustomShape};
      this.lastSpin=null;this.lastSpinType=null;this._wasRotated=false;this._wasMoved=false;this._ccwOnly=true;this._wasKicked=false;this.locking=false;
      if(renderer)renderer._wallBumpActive=false;
      // スポーン位置が埋まっている場合、10マス上まで探す
      if(!this.isValid(this.current)){
        let found=false;
        for(let yOff=-1;yOff>=-10;yOff--){
          const t={...this.current,y:_spawnBaseY+yOff};
          if(this.isValid(t)){this.current.y=_spawnBaseY+yOff;found=true;break;}
        }
        if(!found){
          this.alive=false;if(!isOfflineSolo){socket.emit("game_over",{totalAttackSent:this.totalAttackSent,totalGarbageReceived:this.totalGarbageReceived,pieceCount:this.pieceCount,elapsedMs:performance.now()-this.startTime});_enterSpectateOnDeath();}renderer&&renderer.onGameOver();_offlineSoloGameOverAutoReturn();
        }
      }
    }else{
      this.holdPiece=type;
      this.holdCustomShape=customShape;
      this.spawnPiece();
      if(!this.alive||this._pendingGameOver){
        this.alive=false;this._pendingGameOver=false;
        if(this._badholeCheck){clearInterval(this._badholeCheck);this._badholeCheck=null;}
        this._destroyTower();
        if(!isOfflineSolo){socket.emit('game_over',{totalAttackSent:this.totalAttackSent,totalGarbageReceived:this.totalGarbageReceived,pieceCount:this.pieceCount,elapsedMs:performance.now()-this.startTime});_enterSpectateOnDeath();}renderer&&renderer.onGameOver();_offlineSoloGameOverAutoReturn();
      }
    }
    this.cancelLock();SFX.hold();
    qpMissionEvent({type:'hold',pieceType:type});
  }

  updateGravity(dt){
    if(!this.alive)return;
    this._updateSoftDrop(dt);
    const base=roomSettings.gravityBase||1000;
    const dec=roomSettings.gravityDec||80;
    const min=roomSettings.gravityMin||50;
    // ── QP通常モード（drop/expert以外）: 最大重力を半分に（落下間隔の下限を2倍） ──
    const minMs=(quickPlayMode&&!_qpDropMode&&!roomSettings.expertMode)?min*2:min;
    // ── MOD: Warlock ── 重力はレベルで増えない
    const lvDrop=myHasMod('warlock')?0:(this.level-1)*dec;
    let msPerDrop=Math.max(minMs,base-lvDrop);

    // ── Altitude acceleration for non-freefall/non-gravity/non-dice modes (every 300m, up to 1.5x at 1500m) ──
    if(!myHasMod('freefall')&&!myHasMod('gravity')&&!myHasMod('dice')&&quickPlayMode){
      const alt=(_qpMyAlt||0);
      const steps=Math.min(5, Math.floor(alt / 300)); // 300mごとに1ステップ (1500mで5ステップ)
      // 1500mで1.5倍になるよう、1ステップあたり (1 + steps * 0.1) で割る (=速度が1.5倍になる)
      const altMult=1 + steps * 0.1;
      msPerDrop/=altMult;
    }

    if(quickPlayMode){
      const elapsedSec=Math.max(0,(performance.now()-(this.startTime||performance.now()))/1000);
      const g=0.02+elapsedSec*0.0005;
      msPerDrop=1000/(g*60);
    }

    // ── MOD: Gravity (自プレイヤー) ── 高度に応じた重力（0.5 + h(h+165)/544500 [row/s]）
    // 高度は自分のm（クライム高度）。drop modeの降下高度(_qpMyAlt)ではなくmそのものを使う
    if(myHasMod('gravity')){
      const gh=Math.max(0,(typeof qpMyDisplayM==='number')?qpMyDisplayM:(qpMyLastServerM||0));
      msPerDrop=1000/(0.5+gh*(gh+165)/544500);
    }
    
    // ── MOD: サイコロ ── 重力はデフォルトのまま（レベルや高度で速くならない）
    if(myHasMod('dice')){
      // サイコロ時は高度やレベルによる加速を適用しない（初期gravityBaseを使用）
      msPerDrop=Math.max(minMs, base);
    }
    
    // ── MOD: フリーフォール ── 1ミノ置くごとに速くなり、28個でインスタント（無制限）に到達
    if(myHasMod('freefall')){
      const pieces=Math.min(28, this._freefallPieces||0);
      if(pieces>=28){
        msPerDrop=0.0001;
      } else {
        // 0個から28個にかけて、base から 0.0001 へ少しずつ速くする
        const t=pieces/28; // 0.0 -> 1.0
        // 線形またはべき乗で補間
        msPerDrop=msPerDrop * (1 - t) + 0.0001 * t;
      }
    }

    this.gravityMs+=dt;
    if(this.gravityMs>=msPerDrop){
      this.gravityMs=0;
      if(myHasMod('freefall')&&(this._freefallPieces||0)>=28){
        // ── MOD: フリーフォール（インスタント）── 1フレーム1マスではなく1フレームで最下部まで一気に落下
        while(this.isValid(this.current,0,1))this.current.y++;
        this._lockHalf=false;this.startLockTimer();
      }
      else if(this.isValid(this.current,0,1)){this.current.y++;this.lastSpin=null;this.lastSpinType=null;this._wasRotated=false;this._wasKicked=false;}
      else{this._lockHalf=false;this.startLockTimer();}
    }
  // ロック遅延判定: ゲームループ同期（processDAS直後に実行される）
  if(this._lockPending){
    if(performance.now()-this.lockStartTime>=this._lockDelayActual){
      this._lockPending=false;this.lockTimer=null;
      if(!this.isValid(this.current,0,1))this.lockPiece();
    }
  }
  }

  _updateSoftDrop(dt){
    if(!this.alive||!this.current)return;
    if(!keyState[_kb('softDrop')]&&!_softDropping){this._softDropAccum=0;return;}
    const interval=settings.softDropInterval??50;
    if(interval===0){
      while(this.isValid(this.current,0,1)){this.current.y++;this.score+=1;}
      return;
    }
    this._softDropAccum+=dt;
    while(this._softDropAccum>=interval){
      this._softDropAccum-=interval;
      this.softDrop();
    }
  }
}

function groupByBatch(items){
  const groups=[];
  for(const item of items){
    let found=false;
    for(const g of groups){if(Math.abs(g[0].readyAt-item.readyAt)<200){g.push(item);found=true;break;}}
    if(!found)groups.push([item]);
  }
  return groups;
}

// ---- PixiJS Renderer ----
const CELL=28;
// BOARD_W/Hはゲーム開始時に動的に計算（4wideモード対応）
let BOARD_W=COLS*CELL,BOARD_H=ROWS*CELL;
function _recalcBoardSize(){BOARD_W=getGameCols()*CELL;BOARD_H=ROWS*CELL;}

// ── MOD: Snow ── 盤面サイズ変更後にレンダラを作り直す（ゲーム状態は保持）
function _snowRebuildRenderer(){
  if(!gameApp||!gameState)return;
  if(renderer){
    try{
      if(renderer.root){if(renderer.root.parent)renderer.root.parent.removeChild(renderer.root);renderer.root.destroy({children:true});}
    }catch(e){}
    try{
      if(renderer.effectsLayer){if(renderer.effectsLayer.parent)renderer.effectsLayer.parent.removeChild(renderer.effectsLayer);renderer.effectsLayer.destroy({children:true});}
    }catch(e){}
    renderer=null;
  }
  _recalcBoardSize();
  try{
    renderer=new GameRenderer(gameApp,roomPlayers,gameState);
    renderer.drawBoard();renderer.drawGhost();renderer.drawCurrent();
    renderer.drawNextPieces();renderer.drawHold();renderer.updateScoreUI();
  }catch(e){ console.error('[Snow] renderer rebuild failed',e); }
}
const ABOVE_BOARD=CELL*2; // 枠は可視エリア上2マス分

// ── 内部論理ステップ ──
// 描画はディスプレイのリフレッシュレート(rAF=60fps等)に制限されるが、
// ゲームロジック(DAS/ARR・重力・ソフトドロップ)は設定のmaxFPSに同期した内部レートで回す。
// 60fpsディスプレイでも設定144fpsなら1描画フレームあたり2〜3サブステップ実行される。
let _logicStepCounter=0; // 内部論理fps計測用（実際に実行されたステップ数）
function makeLogicRunner(fn){
  let acc=0;
  return (rawDt)=>{
    // フレーム数単位のDAS/ARR/DCD設定は描画フレームカウント前提のため従来どおり1ステップで処理
    if(settings.dasDelayUnit==='frames'||settings.arrIntervalUnit==='frames'||settings.dcdDelayUnit==='frames'){fn(rawDt);_logicStepCounter++;return;}
    // 設定のmaxFPSに内部論理を同期（ディスプレイのリフレッシュレートに制限されない）
    const step=1000/Math.max(30,settings.maxFPS||144);
    acc+=rawDt;
    let steps=0;
    while(acc>=step&&steps<16){acc-=step;fn(step);_logicStepCounter++;steps++;}
    if(steps>=16)acc=0; // 極端な遅延時は蓄積を破棄
  };
}

function initGame(players,bagSeed){
  puyoGameState = null; // reset puyo state
  _allspinConsecType=null;_allspinConsecCount=0; // reset AllSpin penalty
  _warlockB2bBonus=0;_badholeNextAtk2x=false;_badholeGarbageCleared=false;
  setupInput();

  // Create/reset PIXI app and renderer
  _recalcBoardSize();
  if(gameApp){try{gameApp.destroy(true);}catch(e){}gameApp=null;}
  const container=document.getElementById('pixi-container');
  container.innerHTML='';
  const W=container.clientWidth||window.innerWidth,H=container.clientHeight||window.innerHeight;
  const _dpr=Math.max(1,window.devicePixelRatio||1);
  gameApp=new PIXI.Application({width:W,height:H,backgroundColor:0x030712,backgroundAlpha:1,transparent:(typeof _bgImageUrl!=='undefined'&&!!_bgImageUrl),powerPreference:'high-performance',antialias:settings.quality==='high'||settings.quality==='ultra',resolution:Math.min(_dpr,2),autoDensity:true});
  gameApp.ticker.maxFPS = settings.maxFPS||144;
  container.appendChild(gameApp.view);
  _applyBgImage();

  gameState=new TetrisGame(bagSeed);
  gameState._defeatCallback = (result) => {
    addChatSystem('🔥 ' + (result === 'win' ? 'YOU DEFEATED THE OPPONENT!' : 'YOU WERE DEFEATED!'));
  };
  renderer=new GameRenderer(gameApp,roomPlayers,gameState);
  renderer.drawBoard();renderer.drawGhost();renderer.drawCurrent();
  renderer.drawNextPieces();renderer.drawHold();renderer.updateScoreUI();

  let lastTime=performance.now();
  let lastEmit=0;
  const EMIT_INTERVAL=50; // 50ms = 20fps で現在ミノ位置を送信
  const runLogic=makeLogicRunner((dt)=>{processDAS(dt);gameState.updateGravity(dt);});
  _addGameTicker(()=>{
    const now=performance.now();
    const rawDt=Math.min(now-lastTime,100);
    lastTime=now;
    if(gameState&&gameState.alive){
      // 入力→反映レイテンシ: イベント発生後、最初の描画フレームまでの時間
      if(window._inputEventAt){window._lastInputLatency=now-window._inputEventAt;window._inputEventAt=0;}
      _gameFrameCount++;
      runLogic(rawDt);
      // 現在ミノ位置を定期的にリアルタイム送信
      if(now-lastEmit>=EMIT_INTERVAL){
        lastEmit=now;
        gameState._emitCurrentPiece();
      }
    }
    renderer&&renderer.update(rawDt*ANIM_SPEED);
  });
}

// ==========================================
// ===== ALLSPIN MODE =======================
// ==========================================

// 10種類のスピンチャレンジ定義
const ALLSPIN_CHALLENGES = [
  {
    id:'tspin_double', label:'T-SPIN DOUBLE', targetSpin:'TSPIN', targetLines:2,
    color:'#cc00ff', hint:'Tミノを使って2ライン消去のTスピンを決めろ！',
    piece:'T'
  },
  {
    id:'tspin_triple', label:'T-SPIN TRIPLE', targetSpin:'TSPIN', targetLines:3,
    color:'#ff00cc', hint:'T-Spin Tripleを決めよう。縦穴を作れ！',
    piece:'T'
  },
  {
    id:'tspin_single', label:'T-SPIN SINGLE', targetSpin:'TSPIN', targetLines:1,
    color:'#dd44ff', hint:'1ライン消去のTスピン。準備の盤面を活かせ！',
    piece:'T'
  },
  {
    id:'mini_tspin', label:'MINI T-SPIN', targetSpin:'MINI_TSPIN', targetLines:1,
    color:'#aa66ff', hint:'ミニTスピンでも十分！回転で滑り込め',
    piece:'T'
  },
  {
    id:'ispin', label:'I-SPIN', targetSpin:'ISPIN', targetLines:1,
    color:'#00f5ff', hint:'Iミノをキックで回転させながらはめ込め！',
    piece:'I'
  },
  {
    id:'sspin', label:'S-SPIN', targetSpin:'SSPIN', targetLines:1,
    color:'#8BC34A', hint:'Sミノを着地後に回転させて消去！',
    piece:'S'
  },
  {
    id:'zspin', label:'Z-SPIN', targetSpin:'ZSPIN', targetLines:1,
    color:'#ff006e', hint:'Zミノを着地後に回転させて消去！',
    piece:'Z'
  },
  {
    id:'lspin', label:'L-SPIN', targetSpin:'LSPIN', targetLines:1,
    color:'#ff8500', hint:'Lミノを底に沿わせてスピン。タイミングが鍵！',
    piece:'L'
  },
  {
    id:'jspin', label:'J-SPIN', targetSpin:'JSPIN', targetLines:1,
    color:'#4361ee', hint:'Jミノのスピンを決めよう！',
    piece:'J'
  },
  {
    id:'spin180', label:'180° SPIN', targetSpin:'SPIN180', targetLines:1,
    color:'#ffffff', hint:'Aキーで180°回転させながらラインを消去！',
    piece:null // any
  },
];

// ============================================================
// AllSpin 盤面パターン定義
//
// 設計規則:
//   - rows配列: 各要素が盤面1行（HIDDEN行目〜ROWS+HIDDEN-1行目 = board[HIDDEN..ROWS+HIDDEN-1]）
//     インデックス0=rows[0]が最上段(board[HIDDEN]=board[3])
//     インデックス19=最下段(board[22])
//   - 0=空セル、1=ブロック（後でランダム色で着色）
//   - 10列固定
//   - spinCount: NEXTに詰めるミノ数（連続スピン回数）
//   - piece: 使うミノ種
//   - hint: 操作ガイド
//
// 各スピンのSRS/着地条件:
//   T-spin: Tピース回転後に「前面コーナー2つが埋まっている」
//   S-spin: Sピースが着地状態で回転（回転後に下にブロック/床）
//   Z-spin: Zピースが着地状態で回転
//   L-spin: Lピースが着地状態で回転
//   J-spin: Jピースが着地状態で回転
//   I-spin: Iピースがkickを使って回転
//   180-spin: 180°回転（Aキー）でkickして滑り込む
// ============================================================

// 盤面をboard配列（ROWS+HIDDEN行×COLS列）に変換する
// rows: 20行分（上→下）、0=空 1=ブロック
function makeBoardFromRows(rows, rng) {
  const colors = ['I','L','J','S','Z','T','O'];
  const b = Array.from({length:ROWS+HIDDEN}, ()=>Array(getGameCols()).fill(0));
  for(let i=0;i<rows.length&&i<ROWS;i++){
    const boardRow = HIDDEN + i;
    for(let c=0;c<getGameCols();c++){
      if(rows[i][c]) b[boardRow][c] = colors[Math.floor(rng()*colors.length)];
    }
  }
  return b;
}

// ============================================================
// 各チャレンジのパターンリスト
// patterns配列: 複数バリエーションをランダム選択
// ============================================================
const ALLSPIN_PATTERNS = {

  // ─────────────────────────────────────────────────
  // T-SPIN DOUBLE: T字穴を横4〜5箇所連続
  // Tミノ rot=2 (▽)で下から滑り込む。
  // 穴: 上2行で[1,0,1]、下1行で[0,0,0] → T字
  // 穴の横には必ずブロックで支持
  // ─────────────────────────────────────────────────
  tspin_double: [
    {
      // 右寄りT字穴×5列（交互TSD連続）
      // 各穴: 行A=[..1,0,1..] 行B=[..0,0,0..] の2行ペア
      // 穴位置(中心x): 1,3,5,7 の4箇所
      rows: [
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [1,0,1,1,1,0,1,1,1,1],  // 穴A: x=1 (left slot)
        [0,0,0,1,0,0,0,1,1,1],  // 穴B: x=1
        [1,0,1,1,1,0,1,1,1,1],  // 穴A: x=5 (right slot) / x=1 continuation
        [0,0,0,1,0,0,0,1,1,1],
        [1,0,1,1,1,0,1,1,1,1],
        [0,0,0,1,0,0,0,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
      ],
      spinCount: 6,
    },
    {
      // 左半分: T字穴×3、右壁塞ぎ
      // rot=1 (▷) で右から入るTSD
      rows: [
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [1,1,0,1,1,1,0,1,1,1],
        [1,0,0,0,1,0,0,0,1,1],
        [1,1,0,1,1,1,0,1,1,1],
        [1,0,0,0,1,0,0,0,1,1],
        [1,1,0,1,1,1,0,1,1,1],
        [1,0,0,0,1,0,0,0,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
      ],
      spinCount: 6,
    },
  ],

  // ─────────────────────────────────────────────────
  // T-SPIN TRIPLE: 深い縦穴（3行使う）
  // rot=0 (△) で上からキックで入る、あるいは
  // rot=2 (▽) で底のキックで3行全消し
  // 穴形状: 上1行[1,0,1] 中1行[0,0,0] 下1行[1,0,1]
  // 実際には "overhang + TSD" 的な形
  // ─────────────────────────────────────────────────
  tspin_triple: [
    {
      // T-spin Triple用: タワー穴×3
      // 各穴: 3行深で1本の縦穴+overhang
      // 穴位置: c=1, c=5 の2箇所
      rows: [
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [1,0,1,1,1,0,1,1,1,1],
        [0,0,0,1,0,0,0,1,1,1],
        [0,0,1,1,0,0,1,1,1,1],
        [1,0,1,1,1,0,1,1,1,1],
        [0,0,0,1,0,0,0,1,1,1],
        [0,0,1,1,0,0,1,1,1,1],
        [1,0,1,1,1,0,1,1,1,1],
        [0,0,0,1,0,0,0,1,1,1],
        [0,0,1,1,0,0,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
      ],
      spinCount: 6,
    },
  ],

  // ─────────────────────────────────────────────────
  // T-SPIN SINGLE: 1ライン消去のTスピン
  // rot=3 (◁) or rot=1 (▷) で横から挟む
  // 穴: [1,0,0,0] の1行（Tが横向きで入る）
  // ─────────────────────────────────────────────────
  tspin_single: [
    {
      // 左壁からのTSS: rot=1 (▷向き) で左から差し込む
      // 穴: c=0〜2 に [0,0,0]、c=3に壁
      // 2行でペア: 上[1,0,1,1,...] 下[0,0,0,1,...]
      rows: [
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [1,0,1,1,1,0,1,1,1,1],
        [0,0,0,1,0,0,0,1,1,1],
        [1,0,1,1,1,0,1,1,1,1],
        [0,0,0,1,0,0,0,1,1,1],
        [1,0,1,1,1,0,1,1,1,1],
        [0,0,0,1,0,0,0,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
      ],
      spinCount: 6,
    },
  ],

  // ─────────────────────────────────────────────────
  // MINI T-SPIN: kick1つ（0→R or 0→L）で滑り込む
  // 穴形状: [0,0,1] + [0,1,1] → Tが引っかかる形
  // ─────────────────────────────────────────────────
  mini_tspin: [
    {
      // ミニTSS: 左コーナー引っかかりパターン
      // Tをrot=0で落として、左回転(→rot=3)でL字に滑り込む
      rows: [
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,1,0,0,1,0,0,1,0],
        [0,1,1,0,1,1,0,1,1,0],
        [1,1,1,1,1,1,1,1,1,1],
        [0,0,1,0,0,1,0,0,1,0],
        [0,1,1,0,1,1,0,1,1,0],
        [1,1,1,1,1,1,1,1,1,1],
        [0,0,1,0,0,1,0,0,1,0],
        [0,1,1,0,1,1,0,1,1,0],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
      ],
      spinCount: 6,
    },
  ],

  // ─────────────────────────────────────────────────
  // I-SPIN: IミノをSRSキックで縦穴に入れる
  // KICK_I '0->1' or '2->3' の第3・4キックで
  // 縦向きIが横穴に滑り込む
  //
  // 最も代表的: 横向きI(rot=0)を右回転(→rot=1)するとき
  // kick3: [-2,-1]（左2、上1）で狭い縦穴に入る
  //
  // 盤面: 縦3マスの穴を横に4〜5個並べる
  // 穴の上はoverhang（天井）で1マス塞ぐ
  // ─────────────────────────────────────────────────
  ispin: [
    {
      // I-spin: 縦穴4連 (overhang付き)
      // 穴: c=1〜3（幅1、深さ4） overhangがc=1上端を塞ぐ
      // Iをrot=0で上に置き、右回転(kick3)で縦穴へ
      rows: [
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [1,0,1,0,1,0,1,0,1,1],  // overhang: 偶数列に天井
        [0,0,0,0,0,0,0,0,0,1],
        [0,0,0,0,0,0,0,0,0,1],
        [0,0,0,0,0,0,0,0,0,1],
        [1,0,1,0,1,0,1,0,1,1],
        [0,0,0,0,0,0,0,0,0,1],
        [0,0,0,0,0,0,0,0,0,1],
        [0,0,0,0,0,0,0,0,0,1],
        [1,0,1,0,1,0,1,0,1,1],
        [0,0,0,0,0,0,0,0,0,1],
        [0,0,0,0,0,0,0,0,0,1],
        [0,0,0,0,0,0,0,0,0,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
      ],
      spinCount: 6,
    },
    {
      // I-spin variant: 横向きに狭い穴を横から差し込む
      // rot=1(縦)のIを左回転(→rot=0)で幅1の隙間に水平に入れる
      // 穴: 1行だけ空いた行を4〜6個並べる
      rows: [
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [1,0,0,0,0,1,1,1,1,1],  // 左端から横向きIを差し込む穴
        [1,1,1,1,1,1,1,1,1,1],
        [1,0,0,0,0,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,0,0,0,0,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,0,0,0,0,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,0,0,0,0,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,0,0,0,0,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
      ],
      spinCount: 6,
    },
  ],

  // ─────────────────────────────────────────────────
  // S-SPIN: Sミノ着地後に回転してライン消去
  // SRSなし（着地状態での回転判定）
  //
  // Sミノ rot=0:
  //   [0,1,1]
  //   [1,1,0]
  // Sミノ rot=1 (右回転後):
  //   [0,1,0]
  //   [0,1,1]
  //   [0,0,1]
  //
  // 実用的なS-spin:
  // 段差構造で rot=0 Sを着地→右回転(rot=1)でライン消去
  // 穴: 2行で [1,1,0,0,1,1,1,1,1,1] と [1,0,0,1,1,1,1,1,1,1]
  // ─────────────────────────────────────────────────
  sspin: [
    {
      // S-spin: 段差穴を左から右へ5連続
      // 各穴は2行使用、左ずつシフト
      // Sをrot=1(縦向き)で着地後、左回転(→rot=0)で横ラインに
      rows: [
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [1,0,0,1,0,0,1,0,0,1],
        [0,0,1,0,0,1,0,0,1,1],
        [1,0,0,1,0,0,1,0,0,1],
        [0,0,1,0,0,1,0,0,1,1],
        [1,0,0,1,0,0,1,0,0,1],
        [0,0,1,0,0,1,0,0,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
      ],
      spinCount: 6,
    },
  ],

  // ─────────────────────────────────────────────────
  // Z-SPIN: Zミノ着地後に回転
  // Zミノ rot=0:
  //   [1,1,0]
  //   [0,1,1]
  // Zミノ rot=1 (右回転後):
  //   [0,0,1]
  //   [0,1,1]
  //   [0,1,0]
  //
  // S-spinの鏡像パターン
  // ─────────────────────────────────────────────────
  zspin: [
    {
      // Z-spin: 段差穴（Sの逆）
      rows: [
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [1,0,0,1,0,0,1,0,0,1],
        [0,0,1,0,0,1,0,0,1,1],
        [1,0,0,1,0,0,1,0,0,1],
        [0,0,1,0,0,1,0,0,1,1],
        [1,0,0,1,0,0,1,0,0,1],
        [0,0,1,0,0,1,0,0,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
      ],
      spinCount: 6,
    },
  ],

  // ─────────────────────────────────────────────────
  // L-SPIN: Lミノ着地後に回転
  // Lミノ rot=2:
  //   [0,0,0]
  //   [1,1,1]
  //   [1,0,0]
  // 右回転(→rot=3):
  //   [1,1,0]
  //   [0,1,0]
  //   [0,1,0]
  //
  // 使いやすいL-spin:
  // Lをrot=1(縦右)で着地、右回転(→rot=2)で横ラインへ
  // rot=1:
  //   [0,1,0]
  //   [0,1,0]
  //   [0,1,1]
  // ─────────────────────────────────────────────────
  lspin: [
    {
      // L-spin: コーナー引っかかり×6
      // rot=1(縦)で着地→右回転(rot=2)でライン消去
      // 穴の形: 右コーナーがあるL字穴
      rows: [
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,1,0,0,1,0,0,1,1],
        [0,0,0,0,0,0,0,0,0,1],
        [1,1,1,1,1,1,1,0,1,1],
        [0,0,1,0,0,1,0,0,1,1],
        [0,0,0,0,0,0,0,0,0,1],
        [1,1,1,1,1,1,1,0,1,1],
        [0,0,1,0,0,1,0,0,1,1],
        [0,0,0,0,0,0,0,0,0,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
      ],
      spinCount: 6,
    },
  ],

  // ─────────────────────────────────────────────────
  // J-SPIN: Jミノ着地後に回転（Lの鏡像）
  // Jミノ rot=3(縦左)で着地→左回転(rot=2)でライン消去
  // rot=3:
  //   [1,1,0]
  //   [0,1,0]
  //   [0,1,0]
  // ─────────────────────────────────────────────────
  jspin: [
    {
      // J-spin: 左コーナー引っかかり×6
      rows: [
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [1,0,0,1,0,0,1,0,0,1],
        [1,0,0,0,0,0,0,0,0,1],
        [1,0,1,1,1,1,1,1,1,1],
        [1,0,0,1,0,0,1,0,0,1],
        [1,0,0,0,0,0,0,0,0,1],
        [1,0,1,1,1,1,1,1,1,1],
        [1,0,0,1,0,0,1,0,0,1],
        [1,0,0,0,0,0,0,0,0,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
      ],
      spinCount: 6,
    },
  ],

  // ─────────────────────────────────────────────────
  // 180° SPIN: Tミノ180°（Aキー）で天井裏に滑り込む
  // rot=0(△)→rot=2(▽)で天井のある穴に入る
  // kick180テーブル: [[0,0],[1,0],[-1,0],[0,1],[1,1],[-1,1]]
  // 穴形状: 上overhang + 下3マス空き（T字型、上が塞がれた形）
  // ─────────────────────────────────────────────────
  spin180: [
    {
      // 180 T-spin: overhang穴×5
      // Tをrot=0で穴の上に置き、Aで180回転してoverhangの下に入る
      rows: [
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [1,0,1,1,1,0,1,1,1,1],  // overhang (天井)
        [0,0,0,1,0,0,0,1,1,1],  // 穴（T字の下）
        [1,1,1,1,1,0,1,1,1,1],  // 仕切り
        [1,0,1,1,1,0,1,1,1,1],
        [0,0,0,1,0,0,0,1,1,1],
        [1,1,1,1,1,0,1,1,1,1],
        [1,0,1,1,1,0,1,1,1,1],
        [0,0,0,1,0,0,0,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
      ],
      spinCount: 6,
    },
    {
      // 180 J-spin: Jミノ180°でoverhangの下へ
      rows: [
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [0,0,0,0,0,0,0,0,0,0],
        [1,0,0,1,1,0,0,1,1,1],  // overhang
        [0,0,0,0,0,0,0,0,1,1],
        [1,1,0,1,1,1,0,1,1,1],
        [1,0,0,1,1,0,0,1,1,1],
        [0,0,0,0,0,0,0,0,1,1],
        [1,1,0,1,1,1,0,1,1,1],
        [1,0,0,1,1,0,0,1,1,1],
        [0,0,0,0,0,0,0,0,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
        [1,1,1,1,1,1,1,1,1,1],
      ],
      spinCount: 6,
    },
  ],
};

// =====================================================
// ===== 40 LINE MODE ==================================
// テトリスの「40ライン」モード:
//   - 40ライン消去タイムアタック
//   - ゴミなし・ソロプレイ
//   - 残りライン数と経過タイムをリアルタイム表示
//   - 達成時にタイムを表示してゲーム終了
// =====================================================

function initFortyLineGame(players, bagSeed) {
  _allspinConsecType=null;_allspinConsecCount=0;
  _warlockB2bBonus=0;_badholeNextAtk2x=false;_badholeGarbageCleared=false;
  setupInput();

  fortyLineStartTime = performance.now();
  fortyLineMode = true;

  // リプレイ記録開始
  ReplayRecorder.start({
    players,
    bagSeed,
    myId,
    playerName: myName,
    roomPlayers: [...roomPlayers],
    mode: 'fortyline'
  });

  // タイマーUIを作成
  _createFortyLineUI();
  // ボード背後オーバーレイを有効化
  if (renderer && renderer._modeOverlayText) {
    renderer._modeOverlayText.text = '40';
    renderer._modeOverlayText.style.fill = '#ffffff33';
    renderer._modeOverlayText.visible = true;
    if (renderer._modeOverlaySubText) { renderer._modeOverlaySubText.text = '00:00.0'; renderer._modeOverlaySubText.visible = true; }
  }

  // タイマー更新はゲームticker内で16ms間隔に統合（setInterval廃止）
  fortyLineTimer = null;

  // ゲームループ
  let lastTime = performance.now();
  let lastEmit = 0;
  let lastUi = 0;
  const EMIT_INTERVAL = 50;
  const runLogic = makeLogicRunner((dt)=>{processDAS(dt);gameState.updateGravity(dt);});
  _addGameTicker(() => {
    const now = performance.now();
    const rawDt = Math.min(now - lastTime, 100);
    lastTime = now;
    if (gameState && gameState.alive) {
      runLogic(rawDt);
      if (now - lastEmit >= EMIT_INTERVAL) {
        lastEmit = now;
        gameState._emitCurrentPiece();
      }
    }
    if (now - lastUi >= 16 && gameState && gameState.alive) { lastUi = now; _updateFortyLineUI(); }
    renderer && renderer.update(rawDt * ANIM_SPEED);
  });
}

function _createFortyLineUI() {
  // 上部の小さなオーバーレイは廃止。ボード後ろに大きく薄く表示
  const old = document.getElementById('fortyliner-overlay');
  if (old) old.remove();
  // PIXIのGraphics/Textはrendererが持つので、ここではDOMではなくrenderer経由で作る
  _updateFortyLineUI();
}

function _getOverlayAlpha(hex2) {
  // settings.overlayOpacityを0-100として16進2桁に変換
  const pct = (settings.overlayOpacity !== undefined ? settings.overlayOpacity : 33) / 100;
  const v = Math.round(pct * 255).toString(16).padStart(2,'0');
  return v;
}

function _updateFortyLineUI() {
  const remaining = Math.max(0, 40 - (gameState ? gameState.lines : 0));
  const elapsed = performance.now() - fortyLineStartTime;
  const mins = Math.floor(elapsed / 60000);
  const secs = Math.floor((elapsed % 60000) / 1000);
  const tenths = Math.floor((elapsed % 1000) / 100);
  if (renderer && renderer._modeOverlayText) {
    const _remStr=String(remaining).padStart(2, '0');
    if(renderer._modeOverlayText.text!==_remStr)renderer._modeOverlayText.text = _remStr;
    const a = _getOverlayAlpha();
    const aHi = Math.min(255, Math.round(parseInt(a,16)*1.5)).toString(16).padStart(2,'0');
    const fillCol = remaining <= 10 ? `#ff006e${aHi}` : remaining <= 20 ? `#ffffff${aHi}` : `#ffffff${a}`;
    const _mst=renderer._modeOverlayText;
    if(_mst._lastFill!==fillCol||!_mst._style){
      _mst._lastFill=fillCol;
      if(!_mst._style)_mst._style=new PIXI.TextStyle({
        fontFamily: 'Orbitron, sans-serif',
        fontSize: Math.round(BOARD_W * 0.55),
        fill: fillCol,
        fontWeight: '900',
        align: 'center',
      });
      else{_mst._style.fontSize=Math.round(BOARD_W * 0.55);_mst._style.fill=fillCol;}
      _mst.style=_mst._style;
    }
    renderer._modeOverlayText.anchor.set(0.5);
    if (renderer._modeOverlaySubText) {
      const _subStr = `${String(mins).padStart(2,'0')}:${String(secs).padStart(2,'0')}.${tenths}`;
      if(renderer._modeOverlaySubText.text!==_subStr)renderer._modeOverlaySubText.text = _subStr;
    }
  }
  // クライアント側で即座にタイマー停止（サーバー応答待ちなしで遅延ゼロ）
  if (remaining <= 0 && fortyLineTimer) {
    clearInterval(fortyLineTimer);
    fortyLineTimer = null;
  }
}

function _stopFortyLineUI() {
  if (fortyLineTimer) { clearInterval(fortyLineTimer); fortyLineTimer = null; }
  if (renderer && renderer._modeOverlayText) {
    try { renderer._modeOverlayText.visible = false; } catch(e) {}
  }
}

// サーバーから40ライン達成通知を受信
socket.on('forty_line_clear', ({ playerName, elapsedMs }) => {
  _stopFortyLineUI();
  fortyLineMode = false;

  // リプレイ記録を停止
  ReplayRecorder.stop(elapsedMs);

  // 達成タイムを表示してからリプレイUIを開く
  const mins = Math.floor(elapsedMs / 60000);
  const secs = Math.floor((elapsedMs % 60000) / 1000);
  const ms = Math.floor((elapsedMs % 1000) / 10);
  const timeStr = `${String(mins).padStart(2,'0')}:${String(secs).padStart(2,'0')}.${String(ms).padStart(2,'0')}`;

  // 達成フラッシュ演出
  const flash = document.createElement('div');
  flash.style.cssText = `
    position:fixed;top:0;left:0;width:100%;height:100%;
    background:rgba(0,0,0,0.85);z-index:10000;
    display:flex;flex-direction:column;align-items:center;justify-content:center;
    font-family:monospace;color:#fff;pointer-events:none;
  `;
  flash.innerHTML = `
    <div style="font-size:48px;font-weight:bold;color:#00f5ff;letter-spacing:4px;">40 LINES!</div>
    <div style="font-size:28px;color:#ffd700;margin-top:16px;">${timeStr}</div>
    <div style="font-size:16px;color:#aaa;margin-top:8px;">${playerName}</div>
  `;
  document.body.appendChild(flash);
  setTimeout(() => {
    flash.remove();
    // リプレイUIを表示
    showReplayUI(ReplayRecorder.export(), elapsedMs, playerName);
  }, 3000);
});

// =====================================================
// ===== CHEESE MODE ====================================
// 40ラインクリアを目指すモード。開始時に10ラインの
// ゴミがせり上がり、ライン消去後に消した行数分だけ
// 下から1マス穴のゴミがせり上がる。
// =====================================================

function initCheeseGame(players, bagSeed) {
  _allspinConsecType=null;_allspinConsecCount=0;
  _warlockB2bBonus=0;_badholeNextAtk2x=false;_badholeGarbageCleared=false;
  setupInput();

  cheeseStartTime = performance.now();
  cheeseMode = true;
  cheeseHandCount = 0;

  // リプレイ記録開始
  ReplayRecorder.start({
    players, bagSeed, myId, playerName: myName,
    roomPlayers: [...roomPlayers],
    mode: 'cheese'
  });

  // 初期10ラインのゴミをせり上げ
  if (gameState) {
    const cols = getGameCols();
    for (let i = 0; i < 10; i++) {
      const hole = Math.floor(Math.random() * cols);
      const garbageRow = Array(cols).fill('G');
      garbageRow[hole] = 0;
      gameState.board.shift();
      gameState.board.push(garbageRow);
    }
    // 上部の空行をトリム
    while (gameState.board.length > ROWS + HIDDEN && gameState.board[0].every(c => c === 0)) {
      gameState.board.shift();
    }
    gameState._boardDirty = true;
  }

  _createCheeseUI();

  // ボード背後オーバーレイを有効化
  if (renderer && renderer._modeOverlayText) {
    renderer._modeOverlayText.text = '40';
    renderer._modeOverlayText.style.fill = '#ffffff33';
    renderer._modeOverlayText.visible = true;
    if (renderer._modeOverlaySubText) { renderer._modeOverlaySubText.text = 'HANDS: 0'; renderer._modeOverlaySubText.visible = true; }
  }

  // タイマー更新はゲームticker内で16ms間隔に統合（setInterval廃止）
  cheeseTimer = null;

  let lastTime = performance.now();
  let lastEmit = 0;
  let lastUi = 0;
  const EMIT_INTERVAL = 50;
  const runLogic = makeLogicRunner((dt)=>{processDAS(dt);gameState.updateGravity(dt);});
  _addGameTicker(() => {
    const now = performance.now();
    const rawDt = Math.min(now - lastTime, 100);
    lastTime = now;
    if (gameState && gameState.alive) {
      runLogic(rawDt);
      if (now - lastEmit >= EMIT_INTERVAL) {
        lastEmit = now;
        gameState._emitCurrentPiece();
      }
    }
    if (now - lastUi >= 16 && gameState && gameState.alive) { lastUi = now; _updateCheeseUI(); }
    renderer && renderer.update(rawDt * ANIM_SPEED);
  });
}

function _createCheeseUI() {
  const old = document.getElementById('cheese-overlay');
  if (old) old.remove();
  _updateCheeseUI();
}

function _updateCheeseUI() {
  const remaining = Math.max(0, 40 - (gameState ? gameState.lines : 0));
  const elapsed = performance.now() - cheeseStartTime;
  const mins = Math.floor(elapsed / 60000);
  const secs = Math.floor((elapsed % 60000) / 1000);
  const tenths = Math.floor((elapsed % 1000) / 100);
  if (renderer && renderer._modeOverlayText) {
    const _remStr=String(remaining).padStart(2, '0');
    if(renderer._modeOverlayText.text!==_remStr)renderer._modeOverlayText.text = _remStr;
    const a = _getOverlayAlpha();
    const aHi = Math.min(255, Math.round(parseInt(a,16)*1.5)).toString(16).padStart(2,'0');
    const fillCol = remaining <= 10 ? `#ff006e${aHi}` : remaining <= 20 ? `#ffffff${aHi}` : `#ffffff${a}`;
    const _mst=renderer._modeOverlayText;
    if(_mst._lastFill!==fillCol||!_mst._style){
      _mst._lastFill=fillCol;
      if(!_mst._style)_mst._style=new PIXI.TextStyle({
        fontFamily: 'Orbitron, sans-serif',
        fontSize: Math.round(BOARD_W * 0.55),
        fill: fillCol,
        fontWeight: '900',
        align: 'center',
      });
      else{_mst._style.fontSize=Math.round(BOARD_W * 0.55);_mst._style.fill=fillCol;}
      _mst.style=_mst._style;
    }
    renderer._modeOverlayText.anchor.set(0.5);
    if (renderer._modeOverlaySubText) {
      const _subStr = `HANDS: ${cheeseHandCount}  ${String(mins).padStart(2,'0')}:${String(secs).padStart(2,'0')}.${tenths}`;
      if(renderer._modeOverlaySubText.text!==_subStr)renderer._modeOverlaySubText.text = _subStr;
    }
  }
  if (remaining <= 0 && cheeseTimer) {
    clearInterval(cheeseTimer);
    cheeseTimer = null;
  }
}

function _stopCheeseUI() {
  if (cheeseTimer) { clearInterval(cheeseTimer); cheeseTimer = null; }
  if (renderer && renderer._modeOverlayText) {
    try { renderer._modeOverlayText.visible = false; } catch(e) {}
  }
}

// サーバーからチーズモード達成通知を受信
socket.on('cheese_clear', ({ playerName, elapsedMs, handCount }) => {
  _stopCheeseUI();
  cheeseMode = false;
  cheeseHandCount = handCount || 0;

  ReplayRecorder.stop(elapsedMs, undefined, handCount || 0);

  const mins = Math.floor(elapsedMs / 60000);
  const secs = Math.floor((elapsedMs % 60000) / 1000);
  const ms = Math.floor((elapsedMs % 1000) / 10);
  const timeStr = `${String(mins).padStart(2,'0')}:${String(secs).padStart(2,'0')}.${String(ms).padStart(2,'0')}`;

  const flash = document.createElement('div');
  flash.style.cssText = `
    position:fixed;top:0;left:0;width:100%;height:100%;
    background:rgba(0,0,0,0.85);z-index:10000;
    display:flex;flex-direction:column;align-items:center;justify-content:center;
    font-family:monospace;color:#fff;pointer-events:none;
  `;
  flash.innerHTML = `
    <div style="font-size:44px;font-weight:bold;color:#ffbe0b;letter-spacing:4px;">🧀 CHEESE MODE CLEAR!</div>
    <div style="font-size:28px;color:#ffd700;margin-top:16px;">${timeStr}</div>
    <div style="font-size:18px;color:#aaa;margin-top:8px;">HANDS: ${handCount}</div>
    <div style="font-size:16px;color:#aaa;margin-top:4px;">${playerName}</div>
  `;
  document.body.appendChild(flash);
  setTimeout(() => {
    flash.remove();
    showReplayUI(ReplayRecorder.export(), elapsedMs, playerName);
  }, 3000);
});

// =====================================================
// ===== BLITZ MODE ====================================
// 2分間でスコアを競うタイムアタックモード
// =====================================================

function initBlitzGame(players, bagSeed) {
  _allspinConsecType=null;_allspinConsecCount=0;
  _warlockB2bBonus=0;_badholeNextAtk2x=false;_badholeGarbageCleared=false;
  setupInput();
  blitzStartTime = performance.now();
  blitzMode = true;

  // リプレイ記録開始
  ReplayRecorder.start({
    players, bagSeed, myId, playerName: myName,
    roomPlayers: [...roomPlayers],
    mode: 'blitz'
  });

  _createBlitzUI();
  // ボード背後オーバーレイを有効化
  if (renderer && renderer._modeOverlayText) {
    renderer._modeOverlayText.text = '2:00';
    renderer._modeOverlayText.style.fill = '#ffffff2a';
    renderer._modeOverlayText.visible = true;
    if (renderer._modeOverlaySubText) { renderer._modeOverlaySubText.text = '0'; renderer._modeOverlaySubText.visible = true; }
  }
  const _blitzClientTimeout = setTimeout(() => {
    if (!blitzMode) return;
    const finalScore = gameState ? gameState.score : 0;
    blitzMode = false;
    _stopBlitzUI();
    ReplayRecorder.stop(120000);
    showBlitzReplayUI(ReplayRecorder.export(), finalScore, myName);
  }, 120500); // 120.5秒（サーバーより少し遅らせる）
  // タイムアウトIDをグローバルに保持してblitz_endで解除できるように
  window._blitzClientTimeout = _blitzClientTimeout;
  blitzTimer = null;

  let lastTime = performance.now();
  let lastEmit = 0;
  let lastUi = 0;
  const EMIT_INTERVAL = 50;
  const runLogic = makeLogicRunner((dt)=>{processDAS(dt);gameState.updateGravity(dt);});
  _addGameTicker(() => {
    const now = performance.now();
    const rawDt = Math.min(now - lastTime, 100);
    lastTime = now;
    if (gameState && gameState.alive) {
      runLogic(rawDt);
      if (now - lastEmit >= EMIT_INTERVAL) {
        lastEmit = now;
        gameState._emitCurrentPiece();
      }
    }
    if (now - lastUi >= 16 && gameState && gameState.alive) { lastUi = now; _updateBlitzUI(); }
    renderer && renderer.update(rawDt * ANIM_SPEED);
  });
}

function _createBlitzUI() {
  // 上部オーバーレイは廃止。ボード後ろに大きく薄く表示
  const old = document.getElementById('blitz-overlay');
  if (old) old.remove();
  _updateBlitzUI();
}

function _updateBlitzUI() {
  const elapsed = performance.now() - blitzStartTime;
  const remaining = Math.max(0, 120000 - elapsed);
  const mins = Math.floor(remaining / 60000);
  const secs = Math.floor((remaining % 60000) / 1000);
  if (renderer && renderer._modeOverlayText) {
    const _timeStr = `${mins}:${String(secs).padStart(2,'0')}`;
    if(renderer._modeOverlayText.text!==_timeStr)renderer._modeOverlayText.text = _timeStr;
    const a = _getOverlayAlpha();
    const aHi = Math.min(255, Math.round(parseInt(a,16)*1.5)).toString(16).padStart(2,'0');
    const fillCol = remaining < 10000 ? `#ff006e${aHi}` : remaining < 30000 ? `#ffffff${aHi}` : `#ffffff${a}`;
    const _mst=renderer._modeOverlayText;
    if(_mst._lastFill!==fillCol||!_mst._style){
      _mst._lastFill=fillCol;
      if(!_mst._style)_mst._style=new PIXI.TextStyle({
        fontFamily: 'Orbitron, sans-serif',
        fontSize: Math.round(BOARD_W * 0.42),
        fill: fillCol,
        fontWeight: '900',
        align: 'center',
      });
      else{_mst._style.fontSize=Math.round(BOARD_W * 0.42);_mst._style.fill=fillCol;}
      _mst.style=_mst._style;
    }
    renderer._modeOverlayText.anchor.set(0.5);
    if (renderer._modeOverlaySubText) {
      const _scoreStr = gameState ? gameState.score.toLocaleString() : '0';
      if(renderer._modeOverlaySubText.text!==_scoreStr)renderer._modeOverlaySubText.text = _scoreStr;
    }
  }
  // クライアント側で即座にタイマー停止（遅延ゼロ）
  if (remaining <= 0 && blitzTimer) {
    clearInterval(blitzTimer);
    blitzTimer = null;
  }
}

function _stopBlitzUI() {
  if (blitzTimer) { clearInterval(blitzTimer); blitzTimer = null; }
  // PIXIテキストはrenderer破棄時に消える（DOM要素なし）
  if (renderer && renderer._modeOverlayText) {
    try { renderer._modeOverlayText.visible = false; } catch(e) {}
  }
}

// サーバーからBlitz終了通知を受信
socket.on('blitz_end', ({ winner, winnerName, scores, elapsedMs }) => {
  if (window._blitzClientTimeout) { clearTimeout(window._blitzClientTimeout); window._blitzClientTimeout = null; }
  _stopBlitzUI();
  blitzMode = false;

  const finalScore = gameState ? gameState.score : 0;
  ReplayRecorder.stop(120000, finalScore);

  // フラッシュ演出
  const flash = document.createElement('div');
  flash.style.cssText = `
    position:fixed;top:0;left:0;width:100%;height:100%;
    background:rgba(0,0,0,0.88);z-index:10000;
    display:flex;flex-direction:column;align-items:center;justify-content:center;
    font-family:Orbitron,sans-serif;color:#fff;pointer-events:none;
  `;
  const sortedScores = [...scores].sort((a,b)=>b.score-a.score);
  const scoreRows = sortedScores.map(s => `<div style="color:${s.id===myId?'#00f5ff':'#aaa'};font-size:14px;margin:4px 0">${s.name}: ${s.score.toLocaleString()}</div>`).join('');
  flash.innerHTML = `
    <div style="font-size:42px;font-weight:bold;color:#ff006e;letter-spacing:4px;">⚡ BLITZ END!</div>
    <div style="font-size:22px;color:#ffd700;margin-top:12px;">${winnerName}</div>
    <div style="margin-top:16px;">${scoreRows}</div>
  `;
  document.body.appendChild(flash);
  setTimeout(() => {
    flash.remove();
    showBlitzReplayUI(ReplayRecorder.export(), finalScore, myName);
  }, 3000);
});

function showBlitzReplayUI(replayData, finalScore, playerName) {
  const o = document.getElementById('result-overlay');
  const rc = o.querySelector('.result-card');

  rc.innerHTML = `
    <div class="result-title" style="color:#ff006e">⚡ BLITZ RESULT</div>
    <div class="result-winner" style="color:#ffd700;font-size:1.6rem;margin:0.5rem 0">${finalScore.toLocaleString()} pts</div>
    <div style="color:#aaa;font-size:0.8rem;margin-bottom:1rem">${playerName}</div>

    <div style="display:flex;gap:0.5rem;justify-content:center;flex-wrap:wrap;margin-bottom:1rem">
      <button class="btn btn-secondary" onclick="BlitzReplayUI.watchReplay()" style="font-size:0.75rem;padding:0.5rem 1rem">▶ リプレイを見る</button>
      <button class="btn btn-secondary" onclick="BlitzReplayUI.saveReplay()" style="font-size:0.75rem;padding:0.5rem 1rem">💾 保存</button>
      <label class="btn btn-secondary" style="font-size:0.75rem;padding:0.5rem 1rem;cursor:pointer">
        📂 読み込む
        <input type="file" accept=".tetreplay,.json" style="display:none" onchange="BlitzReplayUI.loadFromFile(this)">
      </label>
    </div>

    <div style="display:flex;gap:0.5rem;justify-content:center;flex-wrap:wrap">
      <button class="btn btn-primary" onclick="returnToRoom()" style="font-size:0.75rem">RETURN TO ROOM</button>
      <button class="btn btn-secondary" onclick="backToLobby()" style="font-size:0.75rem">BACK TO LOBBY</button>
    </div>
  `;
  o.classList.add('open');
  window._lastReplayData = replayData;
}

const BlitzReplayUI = {
  watchReplay() {
    const data = window._lastReplayData;
    if (!data || !data.events || data.events.length === 0) { alert('リプレイデータがありません'); return; }
    document.getElementById('result-overlay').classList.remove('open');
    openBlitzReplayViewer(data);
  },
  saveReplay() {
    const data = window._lastReplayData;
    if (!data) return;
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const score = data.meta && data.meta.finalScore ? data.meta.finalScore : 0;
    a.href = url; a.download = `tetrix_blitz_${score}.tetreplay`;
    a.click(); URL.revokeObjectURL(url);
  },
  loadFromFile(input) {
    const file = input.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);
        if (!data.events) throw new Error('Invalid replay file');
        window._lastReplayData = data;
        document.getElementById('result-overlay').classList.remove('open');
        openBlitzReplayViewer(data);
      } catch(err) {
        alert('リプレイファイルの読み込みに失敗しました: ' + err.message);
      }
    };
    reader.readAsText(file);
  }
};

function openBlitzReplayViewer(replayData) {
  // 40ラインのビューワーを再利用（blitz用ラベルを追加）
  openReplayViewer(replayData, 'blitz');
}

// =====================================================
// ===== REPLAY SYSTEM =================================
// 40ラインモード専用リプレイシステム
// - ゲーム中の全イベントをタイムスタンプ付きで記録
// - 記録終了後にファイル保存 / 読み込み / 再生が可能
// - 再生中はPixiJSレンダラーを使いリアルタイム速度で描画
// =====================================================

const ReplayRecorder = (() => {
  let _events = [];
  let _startTime = 0;
  let _recording = false;
  let _meta = {};

  function start(meta) {
    _events = [];
    _startTime = performance.now();
    _recording = true;
    _meta = { ...meta, recordedAt: Date.now() };
  }

  function record(type, data) {
    if (!_recording) return;
    _events.push({ t: performance.now() - _startTime, type, data });
  }

  function stop(elapsedMs, finalScore, handCount) {
    _recording = false;
    _meta.elapsedMs = elapsedMs;
    if (finalScore !== undefined) _meta.finalScore = finalScore;
    else if (gameState) _meta.finalScore = gameState.score;
    if (handCount !== undefined) _meta.handCount = handCount;
  }

  function export_() {
    return { meta: { ..._meta }, events: _events.map(e => ({ ...e, data: JSON.parse(JSON.stringify(e.data)) })) };
  }

  function isRecording() { return _recording; }

  return { start, record, stop, export: export_, isRecording };
})();

// リプレイプレイヤー
const ReplayPlayer = (() => {
  let _replay = null;
  let _paused = false;
  let _speed = 1.0;
  let _currentIdx = 0;
  let _startWallTime = 0;
  let _startReplayTime = 0;
  let _timer = null;
  let _onEventCb = null;
  let _onDoneCb = null;
  let _onProgressCb = null;

  function load(replayData) {
    _replay = replayData;
    _currentIdx = 0;
    _paused = true;
  }

  function play(onEvent, onDone, onProgress) {
    if (!_replay) return;
    _onEventCb = onEvent;
    _onDoneCb = onDone;
    _onProgressCb = onProgress;
    _currentIdx = 0;
    _paused = false;
    _startWallTime = performance.now();
    _startReplayTime = 0;
    _tick();
  }

  function pause() {
    if (!_paused) {
      // 現在のreplayT位置を保存してからpause
      const wallElapsed = performance.now() - _startWallTime;
      _startReplayTime = _startReplayTime + wallElapsed * _speed;
      _startWallTime = performance.now();
    }
    _paused = true;
    if (_timer) { cancelAnimationFrame(_timer); _timer = null; }
  }
  function resume() {
    if (_paused) {
      _paused = false;
      // replayT = _startReplayTime + wallElapsed * _speed
      // wallElapsed = (replayT - _startReplayTime) / _speed
      // When resuming, replayT stays at _startReplayTime (current position)
      // so wallElapsed = 0, meaning _startWallTime = now
      _startWallTime = performance.now();
      // _startReplayTime already holds current replay position
      _tick();
    }
  }
  function setSpeed(s) {
    if (!_paused) {
      // Adjust _startReplayTime to current position before changing speed
      const wallElapsed = performance.now() - _startWallTime;
      _startReplayTime = _startReplayTime + wallElapsed * _speed;
      _startWallTime = performance.now();
    }
    _speed = s;
  }
  function stop() { _paused = true; if (_timer) { cancelAnimationFrame(_timer); _timer = null; } _currentIdx = 0; _replay = null; }

  function seekTo(pct) {
    if (!_replay) return;
    const targetT = (_replay.meta.elapsedMs || 0) * pct;
    const wasPlaying = !_paused;
    // Stop current tick
    if (_timer) { cancelAnimationFrame(_timer); _timer = null; }
    _paused = true;
    // Reset to beginning and apply all events up to targetT
    _currentIdx = 0;
    // Apply events up to target time
    // First reset game state by re-applying from start
    while (_currentIdx < _replay.events.length && _replay.events[_currentIdx].t <= targetT) {
      _onEventCb && _onEventCb(_replay.events[_currentIdx]);
      _currentIdx++;
    }
    _startReplayTime = targetT;
    _startWallTime = performance.now();
    if (wasPlaying) {
      _paused = false;
      _tick();
    }
  }

  function _tick() {
    if (_paused || !_replay) return;
    const wallElapsed = performance.now() - _startWallTime;
    const replayT = _startReplayTime + wallElapsed * _speed;

    while (_currentIdx < _replay.events.length && _replay.events[_currentIdx].t <= replayT) {
      _onEventCb && _onEventCb(_replay.events[_currentIdx]);
      _currentIdx++;
    }

    const totalMs = _replay.meta.elapsedMs || 1;
    _onProgressCb && _onProgressCb(Math.min(replayT / totalMs, 1), replayT);

    if (_currentIdx >= _replay.events.length && replayT >= totalMs) {
      _paused = true;
      _onDoneCb && _onDoneCb();
      return;
    }

    _timer = requestAnimationFrame(_tick);
  }

  function _getCurT() {
    if (_paused) return _startReplayTime;
    const wallElapsed = performance.now() - _startWallTime;
    return _startReplayTime + wallElapsed * _speed;
  }

  return { load, play, pause, resume, setSpeed, stop, seekTo, get paused() { return _paused; }, _getCurT };
})();

// リプレイUIを表示
function showReplayUI(replayData, elapsedMs, playerName) {
  const isCheese = replayData && replayData.meta && replayData.meta.mode === 'cheese';
  const handCount = replayData && replayData.meta && replayData.meta.handCount || 0;

  const o = document.getElementById('result-overlay');
  const rc = o.querySelector('.result-card');

  const mins = Math.floor(elapsedMs / 60000);
  const secs = Math.floor((elapsedMs % 60000) / 1000);
  const ms = Math.floor((elapsedMs % 1000) / 10);
  const timeStr = `${String(mins).padStart(2,'0')}:${String(secs).padStart(2,'0')}.${String(ms).padStart(2,'0')}`;

  rc.innerHTML = isCheese ? `
    <div class="result-title" style="color:#ffbe0b">🧀 CHEESE MODE CLEAR</div>
    <div class="result-winner" style="color:#ffd700;font-size:1.8rem;margin:0.5rem 0">${timeStr}</div>
    <div style="font-size:1.1rem;color:#ffbe0b;margin-bottom:0.5rem">HANDS: ${handCount}</div>
    <div style="color:#aaa;font-size:0.8rem;margin-bottom:1rem">${playerName}</div>

    <div style="display:flex;gap:0.5rem;justify-content:center;flex-wrap:wrap;margin-bottom:1rem">
      <button class="btn btn-secondary" onclick="ReplayUI.watchReplay()" style="font-size:0.75rem;padding:0.5rem 1rem">▶ リプレイを見る</button>
      <button class="btn btn-secondary" onclick="ReplayUI.saveReplay()" style="font-size:0.75rem;padding:0.5rem 1rem">💾 保存</button>
      <label class="btn btn-secondary" style="font-size:0.75rem;padding:0.5rem 1rem;cursor:pointer">
        📂 読み込む
        <input type="file" accept=".tetreplay,.json" style="display:none" onchange="ReplayUI.loadFromFile(this)">
      </label>
    </div>

    <div style="display:flex;gap:0.5rem;justify-content:center;flex-wrap:wrap">
      <button class="btn btn-primary" onclick="returnToRoom()" style="font-size:0.75rem">RETURN TO ROOM</button>
      <button class="btn btn-secondary" onclick="backToLobby()" style="font-size:0.75rem">BACK TO LOBBY</button>
    </div>
  ` : `
    <div class="result-title" style="color:#00f5ff">🏁 40 LINE CLEAR</div>
    <div class="result-winner" style="color:#ffd700;font-size:1.8rem;margin:0.5rem 0">${timeStr}</div>
    <div style="color:#aaa;font-size:0.8rem;margin-bottom:1rem">${playerName}</div>

    <div style="display:flex;gap:0.5rem;justify-content:center;flex-wrap:wrap;margin-bottom:1rem">
      <button class="btn btn-secondary" onclick="ReplayUI.watchReplay()" style="font-size:0.75rem;padding:0.5rem 1rem">▶ リプレイを見る</button>
      <button class="btn btn-secondary" onclick="ReplayUI.saveReplay()" style="font-size:0.75rem;padding:0.5rem 1rem">💾 保存</button>
      <label class="btn btn-secondary" style="font-size:0.75rem;padding:0.5rem 1rem;cursor:pointer">
        📂 読み込む
        <input type="file" accept=".tetreplay,.json" style="display:none" onchange="ReplayUI.loadFromFile(this)">
      </label>
    </div>

    <div style="display:flex;gap:0.5rem;justify-content:center;flex-wrap:wrap">
      <button class="btn btn-primary" onclick="returnToRoom()" style="font-size:0.75rem">RETURN TO ROOM</button>
      <button class="btn btn-secondary" onclick="backToLobby()" style="font-size:0.75rem">BACK TO LOBBY</button>
    </div>
  `;
  o.classList.add('open');

  window._lastReplayData = replayData;
}

// リプレイUI操作オブジェクト
const ReplayUI = {
  watchReplay() {
    const data = window._lastReplayData;
    if (!data || !data.events || data.events.length === 0) { alert('リプレイデータがありません'); return; }
    document.getElementById('result-overlay').classList.remove('open');
    openReplayViewer(data);
  },

  saveReplay() {
    const data = window._lastReplayData;
    if (!data) return;
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const meta = data.meta || {};
    const elMs = meta.elapsedMs || 0;
    const mins = String(Math.floor(elMs/60000)).padStart(2,'0');
    const secs = String(Math.floor((elMs%60000)/1000)).padStart(2,'0');
    const ms = String(Math.floor((elMs%1000)/10)).padStart(2,'0');
    const modeLabel = meta.mode === 'blitz' ? 'blitz' : meta.mode === 'fortyline' ? '40line' : meta.mode === 'cheese' ? 'cheese' : meta.mode === 'quickplay' ? 'quickplay' : 'multi';
    a.href = url; a.download = `tetrix_${modeLabel}_${mins}${secs}${ms}.tetreplay`;
    a.click(); URL.revokeObjectURL(url);
  },

  loadFromFile(input) {
    const file = input.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);
        if (!data.events) throw new Error('Invalid replay file');
        window._lastReplayData = data;
        document.getElementById('result-overlay').classList.remove('open');
        openReplayViewer(data);
      } catch(err) {
        alert('リプレイファイルの読み込みに失敗しました: ' + err.message);
      }
    };
    reader.readAsText(file);
  }
};

// リプレイビューワーを開く（PixiJSで再生）
function openReplayViewer(replayData, mode) {
  // 既存のPixiAppがあれば破棄
  if (gameApp) { try { gameApp.destroy(true); } catch(e) {} gameApp = null; }
  renderer = null;

  // リプレイ状態（エフェクト追跡用）
  const replayState = {
    _b2bCount: 0,
    _lastWasB2B: false,
    _ren: 0,
    qpM: 0,
    qpLevel: 1,
    qpClimbSpeed: 0,
  };

  const meta = replayData.meta || {};
  const players = meta.players || [{ id: meta.myId || 'p1', name: meta.playerName || 'Player' }];
  const bagSeed = meta.bagSeed || 0;

  // PixiJS初期化（通常ゲームと同様）
  const container = document.getElementById('pixi-container');
  container.innerHTML = '';
  const W = container.clientWidth || window.innerWidth;
  const H = container.clientHeight || window.innerHeight;
  const _dpr = Math.max(1, window.devicePixelRatio || 1);
  gameApp = new PIXI.Application({ width: W, height: H, backgroundColor: 0x030712, backgroundAlpha: 1, transparent: (typeof _bgImageUrl!=='undefined'&&!!_bgImageUrl), powerPreference: 'high-performance', antialias: settings.quality==='high'||settings.quality==='ultra', resolution: Math.min(_dpr,2), autoDensity: true });
  _applyBgImage();

  // ダミーのゲーム状態（レンダラー用）
  snowCols=0; // Snow MODの動的幅をリセット（リプレイは固定サイズで表示）
  gameState = new TetrisGame(bagSeed);
  gameState.alive = false; // 重力など無効化
  // クイックプレイのリプレイ判定（レンダラー生成前に必要）
  const _isQuickplayReplay = (meta && meta.mode === 'quickplay') || mode === 'quickplay';
  const _isDropModeReplay = !!meta.dropMode;
  renderer = new GameRenderer(gameApp, players, gameState, {qpBg: _isQuickplayReplay});
  renderer.drawBoard(); renderer.drawGhost(); renderer.drawCurrent();
  renderer.drawNextPieces(); renderer.drawHold(); renderer.updateScoreUI();
  // リプレイ用: ゴミキューのreadyAtをリプレイ時刻軸に引き直す基準
  renderer._replayGarbageBase = null;

  showScreen('game');

  // モード判定（applyEventクロージャで参照）
  const isBlitzReplay = mode === 'blitz' || (meta && meta.mode === 'blitz');
  const isFortyLineReplay = !isBlitzReplay && (mode === 'fortyline' || (meta && meta.mode === 'fortyline'));
  const isCheeseReplay = !isBlitzReplay && !isFortyLineReplay && (mode === 'cheese' || (meta && meta.mode === 'cheese'));

  // モード別ボード背後オーバーレイ
  if (renderer && renderer._modeOverlayText) {
    if (isFortyLineReplay) {
      renderer._modeOverlayText.text = '40';
      renderer._modeOverlayText.style = new PIXI.TextStyle({ fontFamily: 'Orbitron, sans-serif', fontSize: Math.round(BOARD_W * 0.55), fill: '#ffffff33', fontWeight: '900', align: 'center' });
      renderer._modeOverlayText.anchor.set(0.5);
      renderer._modeOverlayText.visible = true;
      if (renderer._modeOverlaySubText) renderer._modeOverlaySubText.visible = false;
    } else if (isBlitzReplay) {
      renderer._modeOverlayText.text = '2:00';
      renderer._modeOverlayText.style = new PIXI.TextStyle({ fontFamily: 'Orbitron, sans-serif', fontSize: Math.round(BOARD_W * 0.42), fill: '#ffffff2a', fontWeight: '900', align: 'center' });
      renderer._modeOverlayText.anchor.set(0.5);
      renderer._modeOverlayText.visible = true;
      if (renderer._modeOverlaySubText) { renderer._modeOverlaySubText.visible = true; }
    } else if (isCheeseReplay) {
      renderer._modeOverlayText.text = '40';
      renderer._modeOverlayText.style = new PIXI.TextStyle({ fontFamily: 'Orbitron, sans-serif', fontSize: Math.round(BOARD_W * 0.55), fill: '#ffffff33', fontWeight: '900', align: 'center' });
      renderer._modeOverlayText.anchor.set(0.5);
      renderer._modeOverlayText.visible = true;
      if (renderer._modeOverlaySubText) { renderer._modeOverlaySubText.text = 'HANDS: 0'; renderer._modeOverlaySubText.visible = true; }
    }
  }
  let _replayLastTime = performance.now();
  // クイックプレイのリプレイ: m と climb speed を表示
  const isQuickplayReplay = _isQuickplayReplay;
  // ドロップモードのリプレイ: 背景の星・湯気の速度/向き/色を記録mから再現
  if (isQuickplayReplay) {
    _qpDropMode = _isDropModeReplay;
    _qpMyAlt = 0; _qpDropLastMs = 0; _qpDropRiseUntil = 0; _qpReplayFlow = null;
    _qpDropSrvM = null;
    _qpStarFlow = 0;
    qpMyLevel = 1;
  }
  let qpReplayHud = null, _lastQpHudLv = 0;
  if (isQuickplayReplay) {
    qpReplayHud = new PIXI.Text('', new PIXI.TextStyle({
      fontFamily: 'Share Tech Mono, monospace', fontSize: 22,
      fill: '#7ef7c0', stroke: '#000000', strokeThickness: 5, letterSpacing: 2, fontWeight: '700'
    }));
    qpReplayHud.x = 18; qpReplayHud.y = 14;
    gameApp.stage.addChild(qpReplayHud);
  }
  _addGameTicker(() => {
    const now = performance.now();
    const dt = Math.min(now - _replayLastTime, 50);
    _replayLastTime = now;
    // ドロップモードのリプレイ: 記録mから背景の星・湯気の flow を算出（速度/向き/色を再現）
    if (isQuickplayReplay) {
      qpMyLevel = replayState.qpLevel || 1;
      if (_isDropModeReplay) {
        if (typeof ReplayPlayer !== 'undefined' && ReplayPlayer.paused) {
          _qpReplayFlow = 0;
        } else if (performance.now() < _qpDropRiseUntil) {
          _qpReplayFlow = _qpDropBaseRise() / _QPDROP_FALL_A;
        } else {
          _qpReplayFlow = -_qpDropFall(replayState.qpM) / _QPDROP_FALL_A;
        }
      } else {
        // 非ドロップのQP: 記録した climb speed で星の流れを再現
        qpStarSpeed = replayState.qpClimbSpeed || 0;
      }
    }
    if (renderer) renderer.update(dt * ANIM_SPEED);
    if (qpReplayHud) {
      qpReplayHud.text = `m ${qpFmtM(replayState.qpM)}   Lv.${replayState.qpLevel || 1}   CLIMB SPEED ${Math.round((replayState.qpClimbSpeed || 0) * 100)}%`;
      if (replayState.qpLevel !== _lastQpHudLv) {
        _lastQpHudLv = replayState.qpLevel;
        try { qpReplayHud.style.fill = (typeof qpLevelColor2 === 'function') ? qpLevelColor2(replayState.qpLevel || 1) : '#7ef7c0'; } catch(e) {}
      }
    }
  });

  // リプレイUI（コントロールパネル）を作成
  const ctrl = _createReplayControlPanel(replayData.meta, mode);
  document.body.appendChild(ctrl);

  // イベントハンドラ（リプレイイベントをゲームUIに反映）
  function applyEvent(ev) {
    const { type, data } = ev;
    if (!renderer) return;

    switch (type) {
      case 'board_update': {
        // 自分のボード更新
        if (gameState) {
          gameState.board = data.board.map(r => [...r]);
          gameState._boardDirty = true;
          gameState._ghostYCache = null;
          if (data.currentPiece) gameState.current = { ...data.currentPiece };
          if (data.nextPieces) gameState.nextQueue = data.nextPieces;
          if (data.holdPiece !== undefined) gameState.holdPiece = data.holdPiece;
          gameState.score = data.score || 0;
          gameState.lines = data.lines || 0;
          gameState.level = data.level || 1;
          // クイックプレイ記録: m / climb speed
          if (data.qpM !== undefined) {
            replayState.qpM = data.qpM;
            replayState.qpLevel = data.qpLevel || 1;
            replayState.qpClimbSpeed = data.qpClimbSpeed || 0;
            // ライブと同じ判定で「上昇」表現（m増加→700msの下向きflow）を再現
            if (isQuickplayReplay && _isDropModeReplay) _qpDropSetAlt(data.qpM);
          }
          if (data.garbageQueue) {
            // リプレイ同期: readyAtは元ゲームの絶対時刻なのでリプレイ時刻軸に引き直す
            // （初回のboard_updateを基準に一度だけオフセット計算 → 途中のずれを防ぐ）
            if (renderer._replayGarbageBase == null && data.garbageQueue.length && data.garbageQueue[0].readyAt != null) {
              const rtNow = (typeof ReplayPlayer._getCurT === 'function') ? ReplayPlayer._getCurT() : 0;
              renderer._replayGarbageBase = data.garbageQueue[0].readyAt - rtNow;
            }
            const base = renderer._replayGarbageBase || 0;
            const q = data.garbageQueue.map(g => ({...g, readyAt:(g.readyAt!=null)?(g.readyAt-base):g.readyAt}));
            q.sort((a,b)=>(a.readyAt||0)-(b.readyAt||0));
            gameState.garbageQueue = q;
          }
        }
        renderer.drawBoard(); renderer.drawGhost(); renderer.drawCurrent();
        renderer.drawNextPieces(); renderer.drawHold(); renderer.updateScoreUI();
        // 傾き・シェイク再現（tickerで更新されるのでtargetだけ設定）
        if (data.tiltAngle !== undefined && settings.tilt === 'on') {
          renderer.tiltAngle = data.tiltAngle;
          renderer.tiltTarget = data.tiltAngle;
        }
        if (data.shakePower !== undefined) renderer.shakePower = Math.max(renderer.shakePower, data.shakePower);
        if (data.boardOffsetY !== undefined) renderer.boardOffsetY = Math.max(renderer.boardOffsetY, data.boardOffsetY);
        // カウンター更新
        _updateReplayFortyLineCounter(data.lines || 0, isBlitzReplay ? 'blitz' : isCheeseReplay ? 'cheese' : 'fortyline');
        // チーズモード: ハンド数表示
        if (isCheeseReplay && data.cheeseHandCount !== undefined) {
          if (renderer && renderer._modeOverlaySubText) {
            renderer._modeOverlaySubText.text = `HANDS: ${data.cheeseHandCount}`;
          }
          const handsEl = document.getElementById('replay-cheese-hands');
          if (handsEl) handsEl.textContent = `HANDS: ${data.cheeseHandCount}`;
        }
        // Blitzスコア・タイム更新
        const blitzScoreEl = document.getElementById('replay-blitz-score');
        if (blitzScoreEl) blitzScoreEl.textContent = (data.score || 0).toLocaleString();
        // Blitzリプレイ: 残り時間をオーバーレイに表示
        if (isBlitzReplay && renderer && renderer._modeOverlayText) {
          // 現在のリプレイ時刻はReplayPlayer経由で取得
          const curT = (typeof ReplayPlayer._getCurT === 'function') ? ReplayPlayer._getCurT() : 0;
          const remaining = Math.max(0, 120000 - curT);
          const rm = Math.floor(remaining / 60000);
          const rs2 = Math.floor((remaining % 60000) / 1000);
          renderer._modeOverlayText.text = `${rm}:${String(rs2).padStart(2,'0')}`;
          if (renderer._modeOverlaySubText) renderer._modeOverlaySubText.text = (data.score || 0).toLocaleString();
        }
        break;
      }
      case 'piece_update': {
        if (gameState && data.currentPiece) {
          gameState.current = { ...data.currentPiece };
          renderer.drawCurrent(); renderer.drawGhost();
        }
        break;
      }
      case 'hard_drop': {
        // ハードドロップ軌跡パーティクルをリプレイで再現
        if (renderer && renderer.onHardDrop && gameState && gameState.current) {
          renderer.onHardDrop(data.dropped || 0);
        }
        SFX.hardDrop && SFX.hardDrop();
        break;
      }
      case 'spin_effect': {
        if (gameState && gameState.current) {
          renderer.onSpinSparkle(gameState.current.x, gameState.current.y, gameState.current.type, data.spinType);
        }
        break;
      }
      case 'line_clear_effect': {
        // ライン消去エフェクト（リプレイ：完全版エフェクト）
        const { count, spinType, isB2B, ren, allClear, attack } = data;

        // B2B切れ検出（前回B2Bがあって今回ない場合）
        const wasB2B = replayState._lastWasB2B || false;
        const prevB2bCount = replayState._b2bCount || 0;
        if (wasB2B && !isB2B && count > 0) {
          // B2B切れ「脱力」エフェクト
          _replayB2bBreak(renderer, prevB2bCount);
        }

        if (count > 0) {
          // SFX
          if (count === 1) SFX.clear1();
          else if (count === 2) SFX.clear2();
          else if (count === 3) SFX.clear3();
          else if (count >= 4) SFX.tetris();
          if (spinType && spinType.includes('TSPIN')) SFX.tspin();
          if (isB2B) SFX.b2b();
          if (ren >= 2) SFX.ren(ren);
          if (allClear) SFX.allClear();

          // B2B更新
          if (isB2B) {
            replayState._b2bCount = (replayState._b2bCount || 0) + 1;
          } else {
            replayState._b2bCount = 0;
          }
          replayState._lastWasB2B = isB2B;

          // フルエフェクト（renderer.onLineClearを直接呼ぶ）
          if (renderer.onLineClear) {
            renderer._b2bCount = replayState._b2bCount;
            renderer.onLineClear([], count, spinType, isB2B, 0, ren, allClear, attack||0);
          }
        } else {
          // ライン消去なし → RENリセット
          replayState._lastWasB2B = false;
          // B2Bカウントはリセットしない（clearがないだけ）
        }

        // ── リプレイでも送信エフェクト（波紋・矢印）を再現 ──
        const atk = data.attack || 0;
        if (atk >= 6 && renderer.onBigAttackRipple && data.lockX != null && data.lockY != null) {
          renderer.onBigAttackRipple(atk, data.lockX, data.lockY, data.lockType || 0, data.lockRot || 0);
        }
        if (atk > 0 && renderer.onLinesSent && data.lockX != null && data.lockY != null) {
          renderer.onLinesSent(atk, data.lockX, data.lockY, data.lockType || 0, data.lockRot || 0);
        }
        break;
      }
      case 'lines_cleared': {
        // 攻撃送信エフェクト（プロジェクタイル等は相手がいる場合のみ）
        break;
      }
      case 'attack_sent': {
        const { fromId, toId, attack, clearRows, lockX, lockY, holes3 } = data;
        const d = renderer.opBoardData && renderer.opBoardData[fromId];
        let startX, startY;
        if (d && lockX != null && lockY != null) {
          startX = d.origX + (lockX + 2) * CELL;
          startY = d.origY + (lockY - HIDDEN + 2) * CELL;
        } else if (fromId === meta.myId) {
          const gs = renderer.gs;
          const lx = gs._lockX != null ? gs._lockX : 4;
          const ly = gs._lockY != null ? gs._lockY : HIDDEN + 5;
          startX = renderer.mainBX + (lx + 2) * CELL;
          startY = renderer.mainBY + (ly - HIDDEN + 2) * CELL;
        } else {
          startX = renderer.mainBX + BOARD_W / 2;
          startY = renderer.mainBY + BOARD_H * 0.3;
        }
        if (attack > 0 && startX != null && startY != null) {
          renderer.showOpponentAttackNumber && renderer.showOpponentAttackNumber(fromId, attack, startX, startY);
        }
        if (holes3 && holes3 > 0 && startX != null && startY != null) {
          renderer.showOpponentAttackNumber && renderer.showOpponentAttackNumber(fromId, holes3, startX, startY);
        }
        break;
      }
      case 'opponent_update': {
        const d = renderer.opBoardData && renderer.opBoardData[data.id];
        if (d) {
          d.board = data.board;
          if (data.currentPiece) d.currentPiece = data.currentPiece;
          if (data.nextPieces) d.nextPieces = data.nextPieces;
          if (data.holdPiece !== undefined) d.holdPiece = data.holdPiece;
          if (data.score !== undefined) d.score = data.score;
          renderer.updateVisibleOpponents && renderer.updateVisibleOpponents();
        }
        break;
      }
      case 'bot_update': {
        const d = renderer.opBoardData && renderer.opBoardData[data.id];
        if (d) {
          d.board = data.board;
          if (data.nextPieces) d.nextPieces = data.nextPieces;
          if (data.holdPiece !== undefined) d.holdPiece = data.holdPiece;
          if (data.score !== undefined) d.score = data.score;
          renderer.updateVisibleOpponents && renderer.updateVisibleOpponents();
        }
        break;
      }
      case 'opponent_spin': {
        renderer.triggerOpponentSpin && renderer.triggerOpponentSpin(data.id, data.spinType);
        break;
      }
      case 'opponent_line_clear': {
        renderer.triggerOpponentLineClear && renderer.triggerOpponentLineClear(data.id, data.count, data.spinType, data.isB2B, data.ren, data.allClear, data.attack||0, data.lockX, data.lockY, data.b2bCount);
        break;
      }
      case 'receive_garbage': {
        // 相手からの攻撃 → 自分の盤面へ矢印（リプレイ再現）
        if (renderer && renderer.onLinesReceived) renderer.onLinesReceived(data.lines || 0, data.fromId);
        break;
      }
      case 'player_dead': {
        renderer.opponentGameOver && renderer.opponentGameOver(data.id);
        break;
      }
    }
  }

  ReplayPlayer.load(replayData);

  function _startReplayPlayback() {
    ReplayPlayer.load(replayData);
    ReplayPlayer.play(
      applyEvent,
      () => {
        // 再生終了 → 最初から繰り返す
        const endEl = document.getElementById('replay-ctrl-status');
        if (endEl) endEl.textContent = 'リピート中...';
        const playBtn = document.getElementById('replay-play-btn');
        if (playBtn) { playBtn.textContent = '⏸'; playBtn.dataset.state = 'playing'; }
        setTimeout(() => { _startReplayPlayback(); }, 800);
      },
      (pct, replayT) => {
        // プログレス更新
        const bar = document.getElementById('replay-progress-bar');
        if (bar) bar.style.width = (pct * 100) + '%';
        const timeEl = document.getElementById('replay-time-display');
        if (timeEl) {
          const ms = Math.floor(replayT);
          const m = Math.floor(ms/60000);
          const s = Math.floor((ms%60000)/1000);
          const t = Math.floor((ms%1000)/100);
          timeEl.textContent = `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}.${t}`;
        }
      }
    );
  }

  _startReplayPlayback();
}

// B2B切れ「脱力」エフェクト: ボードがぐったり落下してから戻る
function _replayB2bBreak(rend, b2bCount) {
  if (!rend || settings.quality === 'minimum') return;
  // B2B解除時のみ: カウンターから矢印（4以上溜まっている時のライン送信再現）
  if (b2bCount>=4 && rend._spawnB2BBreakArrows) rend._spawnB2BBreakArrows(b2bCount);
  // バッジが少し大きくなり→小さくなり→消える
  if (rend._popB2bBadge) rend._popB2bBadge();
  // 「脱力」: ボードが一瞬下にドロップしてゆっくり戻る
  // + 白い放電ライン
  if (rend._breakB2bLightning) rend._breakB2bLightning(b2bCount);

  // ボード全体を下に「落とす」視覚効果
  if (rend.boardWrap) {
    const origY = rend.boardWrap.y;
    const dropAmt = 18 + Math.min(b2bCount * 3, 30);
    const duration = 600;
    let elapsed = 0;
    const droop = () => {
      elapsed += 16;
      const t = elapsed / duration;
      if (t < 0.25) {
        // 0→1: 急降下
        const p = t / 0.25;
        rend.boardWrap.y = origY + dropAmt * p;
      } else if (t < 0.55) {
        // 1→0: ぐったりゆっくり戻る（ダンピング）
        const p = (t - 0.25) / 0.30;
        rend.boardWrap.y = origY + dropAmt * (1 - p * p);
      } else if (t < 0.8) {
        // 小さいバウンス
        const p = (t - 0.55) / 0.25;
        rend.boardWrap.y = origY - Math.sin(p * Math.PI) * dropAmt * 0.12;
      } else {
        rend.boardWrap.y = origY;
        return;
      }
      requestAnimationFrame(droop);
    };
    requestAnimationFrame(droop);
  }

  // 「ため息」パーティクル: 上向きにフワっと出る灰色粒子
  if (rend.effectsLayer && settings.particles !== 'off') {
    const cx = rend.mainBX + BOARD_W / 2;
    const cy = rend.mainBY + BOARD_H * 0.3;
    const n = settings.particles === 'high' ? 20 : 10;
    for (let i = 0; i < n; i++) {
      setTimeout(() => {
        if (!rend.effectsLayer) return;
        const g = new PIXI.Graphics();
        const sz = Math.random() * 5 + 3;
        const alpha = 0.5 + Math.random() * 0.3;
        g.beginFill(0xaaaaaa, alpha);
        g.drawCircle(0, 0, sz);
        g.endFill();
        g.x = cx + (Math.random() - 0.5) * BOARD_W * 0.7;
        g.y = cy + (Math.random() - 0.5) * BOARD_H * 0.3;
        rend.effectsLayer.addChild(g);
        // ゆっくり上昇してフェード
        const vx = (Math.random() - 0.5) * 0.8;
        const vy = -(0.5 + Math.random() * 1.2);
        rend.particles.push({ gfx: g, vx, vy, life: 1, decay: 0.012 + Math.random() * 0.008 });
      }, i * 40);
    }
  }

  // SFX: 力が抜けるような低い音
  try {
    const ctx = getAudio();
    const osc = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc.connect(g2); g2.connect(ctx.destination);
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(55, ctx.currentTime + 0.6);
    g2.gain.setValueAtTime(0.35 * sfxVol, ctx.currentTime);
    g2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.start(); osc.stop(ctx.currentTime + 0.6);
  } catch(e) {}
}

function _updateReplayFortyLineCounter(lines, mode) {
  const isCheese = mode === 'cheese';
  const isBlitz = mode === 'blitz';
  // コントロールパネルのDOM要素（40ラインモード）
  const el = document.getElementById('replay-fortyliner-remaining');
  if (el) {
    const rem = Math.max(0, 40 - lines);
    el.textContent = rem;
    el.style.color = rem <= 10 ? '#ff006e' : rem <= 20 ? '#ffd700' : '#00f5ff';
  }
  // ボード後ろのオーバーレイテキスト
  if (renderer && renderer._modeOverlayText && renderer._modeOverlayText.visible) {
    if (!isBlitz && !isCheese) {
      const rem = Math.max(0, 40 - lines);
      renderer._modeOverlayText.text = String(rem).padStart(2,'0');
    } else if (isCheese) {
      const rem = Math.max(0, 40 - lines);
      renderer._modeOverlayText.text = String(rem).padStart(2,'0');
    }
  }
}

function _createReplayControlPanel(meta, mode) {
  // 既存のパネルを削除
  const old = document.getElementById('replay-ctrl-panel');
  if (old) old.remove();

  const elMs = meta && meta.elapsedMs ? meta.elapsedMs : 0;
  const isBlitz = mode === 'blitz' || (meta && meta.mode === 'blitz');
  const isCheese = mode === 'cheese' || (meta && meta.mode === 'cheese');
  const mins = String(Math.floor(elMs/60000)).padStart(2,'0');
  const secs = String(Math.floor((elMs%60000)/1000)).padStart(2,'0');
  const ms = String(Math.floor((elMs%1000)/10)).padStart(2,'0');
  const timeStr = `${mins}:${secs}.${ms}`;
  const totalLabel = isBlitz ? '2:00 BLITZ' : `/ ${timeStr}`;
  const barColor = isBlitz ? '#ff006e' : isCheese ? '#ffbe0b' : '#00f5ff';

  // モード別情報表示
  let modeInfo;
  if (isBlitz) {
    modeInfo = `<div style="display:flex;align-items:center;gap:4px"><span style="color:#ff006e;font-size:11px">⚡ BLITZ</span><span id="replay-blitz-score" style="color:#ffd700;font-weight:bold;font-size:14px">0</span></div>`;
  } else if (isCheese) {
    modeInfo = `<div style="display:flex;align-items:center;gap:4px"><span style="color:#ffbe0b;font-size:11px">🧀 CHEESE</span><span id="replay-fortyliner-remaining" style="color:#00f5ff;font-weight:bold;font-size:16px">40</span><span style="color:#aaa;font-size:11px">ライン</span></div>`;
  } else {
    modeInfo = `<div style="display:flex;align-items:center;gap:4px"><span style="color:#aaa;font-size:11px">残り</span><span id="replay-fortyliner-remaining" style="color:#00f5ff;font-weight:bold;font-size:16px">40</span><span style="color:#aaa;font-size:11px">ライン</span></div>`;
  }

  const panel = document.createElement('div');
  panel.id = 'replay-ctrl-panel';
  panel.style.cssText = `
    position:fixed;bottom:0;left:0;right:0;z-index:5000;
    background:rgba(3,7,18,0.95);border-top:1px solid ${barColor}44;
    padding:8px 16px;display:flex;flex-direction:column;gap:6px;
    font-family:monospace;
  `;

  panel.innerHTML = `
    <div style="display:flex;align-items:center;gap:8px">
      <div id="replay-progress-track" style="flex:1;height:6px;background:rgba(255,255,255,0.1);border-radius:3px;cursor:pointer;position:relative" onclick="ReplayUI.onSeek(event)">
        <div id="replay-progress-bar" style="height:100%;width:0%;background:${barColor};border-radius:3px;pointer-events:none;transition:width 0.1s"></div>
      </div>
      <div id="replay-time-display" style="color:#ffd700;font-size:12px;min-width:56px;text-align:right">00:00.0</div>
      <div style="color:#aaa;font-size:11px">${totalLabel}</div>
    </div>
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
      <button id="replay-play-btn" data-state="playing" onclick="ReplayUI.togglePlay()" style="background:rgba(0,245,255,0.15);border:1px solid ${barColor};color:${barColor};padding:4px 14px;border-radius:6px;font-size:14px;cursor:pointer">⏸</button>
      ${isCheese?'<span id="replay-cheese-hands" style="color:#ffbe0b;font-size:12px;margin-left:4px"></span>':''}
      <select id="replay-speed-sel" onchange="ReplayUI.setSpeed(this.value)" style="background:rgba(0,0,0,0.6);border:1px solid rgba(255,255,255,0.2);color:#fff;padding:3px 6px;border-radius:6px;font-size:12px">
        <option value="0.25">×0.25</option>
        <option value="0.5">×0.5</option>
        <option value="1" selected>×1.0</option>
        <option value="2">×2.0</option>
        <option value="4">×4.0</option>
        <option value="6">×6.0</option>
        <option value="10">×10</option>
      </select>
      <span id="replay-ctrl-status" style="color:#aaa;font-size:11px;flex:1">再生中</span>
      ${modeInfo}
      <button onclick="ReplayUI.saveReplayFromViewer()" style="background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.2);color:#fff;padding:4px 10px;border-radius:6px;font-size:11px;cursor:pointer">💾 保存</button>
      <label style="background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.2);color:#fff;padding:4px 10px;border-radius:6px;font-size:11px;cursor:pointer">
        📂 読込
        <input type="file" accept=".tetreplay,.json" style="display:none" onchange="ReplayUI.loadFromFile(this)">
      </label>
      <button onclick="ReplayUI.exitViewer()" style="background:rgba(255,0,110,0.15);border:1px solid #ff006e;color:#ff006e;padding:4px 10px;border-radius:6px;font-size:11px;cursor:pointer">✕ 終了</button>
    </div>
  `;

  return panel;
}

// ReplayUIに追加メソッド
Object.assign(ReplayUI, {
  onSeek(e) {
    const track = document.getElementById('replay-progress-track');
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    ReplayPlayer.seekTo(pct);
  },
  togglePlay() {
    const btn = document.getElementById('replay-play-btn');
    if (ReplayPlayer.paused) {
      ReplayPlayer.resume();
      if (btn) btn.textContent = '⏸';
      const st = document.getElementById('replay-ctrl-status');
      if (st) st.textContent = '再生中';
    } else {
      ReplayPlayer.pause();
      if (btn) btn.textContent = '▶';
      const st = document.getElementById('replay-ctrl-status');
      if (st) st.textContent = '一時停止中';
    }
  },
  setSpeed(v) { ReplayPlayer.setSpeed(parseFloat(v)); },
  saveReplayFromViewer() { this.saveReplay(); },
  exitViewer() {
    ReplayPlayer.stop();
    // リプレイ用のQP背景状態をリセット（通常のQP/対戦へ戻れるように）
    _qpReplayFlow = null; _qpDropMode = false; _qpDropRiseUntil = 0;
    _qpMyAlt = 0; _qpDropLastMs = null; qpMyLevel = 1; _qpStarFlow = 0; _qpDropSrvM = null;
    const p = document.getElementById('replay-ctrl-panel');
    if (p) p.remove();
    const fl = document.getElementById('fortyliner-overlay');
    if (fl) fl.style.display = 'none';
    returnToRoom();
  }
});




// ぷよテト「ビッグバンモード」と同じ仕様:
//   - 普通のテトリスとして対戦できる
//   - ラインを消すにはスピンが必須（スピンなしでは消えない）
//   - スピンに成功したラインだけ消える
//   - 相手からの攻撃も飛んでくる（通常対戦と同じ）
// =====================================================

// AllSpinゲームの状態
let asState = null;

function initAllSpinGame(players, bagSeed) {
  setupInput();

  asState = {
    totalSpins: 0,
    spinStreakCurrent: 0,
    spinStreakBest: 0,
    lastSpinType: null,
  };

  // オーバーレイを表示
  const overlay = document.getElementById('allspin-overlay');
  if(overlay) overlay.classList.add('active');

  updateAllSpinUI();

  // ゲームループ: 通常ゲームと同じ
  let lastTime = performance.now();
  let lastEmit = 0;
  const EMIT_INTERVAL = 50;
  const runLogic=makeLogicRunner((dt)=>{processDAS(dt);gameState.updateGravity(dt);});
  _addGameTicker(()=>{
    const now = performance.now();
    const rawDt = Math.min(now-lastTime, 100);
    lastTime = now;
    if(gameState && gameState.alive) {
      runLogic(rawDt);
      if(now-lastEmit >= EMIT_INTERVAL) {
        lastEmit = now;
        gameState._emitCurrentPiece();
      }
    }
    renderer && renderer.update(rawDt*ANIM_SPEED);
  });
}

function updateAllSpinUI() {
  if(!asState) return;

  const spinEl = document.getElementById('allspin-spin-target');
  if(spinEl) {
    spinEl.textContent = 'BIG BANG MODE';
    spinEl.style.color = '#ff006e';
  }

  const hintEl = document.getElementById('allspin-hint');
  if(hintEl) hintEl.textContent = 'スピンしないとラインが消えない！回転で攻めろ！';

  const progEl = document.getElementById('allspin-progress');
  if(progEl) progEl.textContent = `スピン ${asState.totalSpins}`;

  const solvedEl = document.getElementById('allspin-solved-count');
  if(solvedEl) solvedEl.textContent = asState.totalSpins;

  const streakEl = document.getElementById('allspin-streak');
  if(streakEl) streakEl.textContent = `🔥 ${asState.spinStreakCurrent} streak`;
}

// BigBang: スピン消去を記録してUI更新
function onBigBangSpinClear(spinType, linesCleared) {
  if(!asState) return;
  asState.totalSpins++;
  asState.spinStreakCurrent++;
  if(asState.spinStreakCurrent > asState.spinStreakBest) {
    asState.spinStreakBest = asState.spinStreakCurrent;
  }
  asState.lastSpinType = spinType;

  // フラッシュ演出
  const flash = document.getElementById('allspin-cleared-flash');
  const text = document.getElementById('allspin-flash-text');
  if(flash && text) {
    const spinColors = {TSPIN:'#cc00ff',MINI_TSPIN:'#aa66ff',ISPIN:'#00f5ff',SSPIN:'#8BC34A',ZSPIN:'#ff006e',LSPIN:'#ff8500',JSPIN:'#4361ee',SPIN180:'#ffffff'};
    const msgs = {TSPIN:'T-SPIN!',MINI_TSPIN:'MINI T-SPIN!',ISPIN:'I-SPIN!',SSPIN:'S-SPIN!',ZSPIN:'Z-SPIN!',LSPIN:'L-SPIN!',JSPIN:'J-SPIN!',SPIN180:'180° SPIN!'};
    text.textContent = msgs[spinType] || 'SPIN!';
    text.style.color = spinColors[spinType] || '#ffffff';
    flash.classList.add('show');
    clearTimeout(asState._flashTimer);
    asState._flashTimer = setTimeout(()=>flash.classList.remove('show'), 900);
  }

  updateAllSpinUI();
}

// AllSpinモード(BigBang): clearLinesをオーバーライド
// スピンなしでの消去をブロックする
const _origClearLines = TetrisGame.prototype.clearLines;
TetrisGame.prototype.clearLines = function() {
  if(!allspinMode) {
    _origClearLines.call(this);
    return;
  }

  // BigBangモード: スピンがなければラインを消去しない
  const spinType = this.lastSpinType;

  if(!spinType) {
    // スピンなし: ラインは消えない。ゴミ適用等はする
    const allspinPendingGO=this._pendingGameOver;
    this._pendingGameOver=false;
    const wouldClear = [];
    for(let r = Math.min(this.board.length-1, ROWS+HIDDEN-1); r >= 0; r--) {
      if(this.board[r].every(c=>c!==0)) wouldClear.push(r);
    }

    if(wouldClear.length > 0) {
      // ラインは消えないが、コンボリセット
      if(this.ren > 0) { SFX.renReset(); }
      this.combo = -1;
      this.ren = 0;
      renderer && renderer.endComboLabel();
      socket.emit('line_clear_effect',{count:0,spinType:null,isB2B:false,ren:0,allClear:false});

      // ゴミキューの処理
      const now = performance.now();
      const armed = this.garbageQueue.filter(g=>g.readyAt<=now);
      this.garbageQueue = this.garbageQueue.filter(g=>g.readyAt>now);
      if(armed.length && this.combo < 1) {
        const total = armed.reduce((a,b)=>a+b.lines,0);
        if(total > 0) this._applyGarbageAnimated(armed, total);
      }

      this.lastSpin = null; this.lastSpinType = null;
      this._lastLinesCleared = 0;
      this.spawnPiece();
    this._emitBoardUpdate();
    // 空行のみトリム、ロック済みセルは保持
    while(this.board.length>ROWS+HIDDEN&&this.board[0].every(c=>c===0))this.board.shift();
      if(shogiMode) socket.emit('shogi_human_placed');
      if(!this.alive || this._pendingGameOver || allspinPendingGO) {
        this.alive = false; this._pendingGameOver = false;
        if(!isOfflineSolo)socket.emit('game_over',{totalAttackSent:this.totalAttackSent,totalGarbageReceived:this.totalGarbageReceived,pieceCount:this.pieceCount,elapsedMs:performance.now()-this.startTime});_enterSpectateOnDeath();renderer && renderer.onGameOver();_offlineSoloGameOverAutoReturn();
      }
      return;
    }

    // 消去候補なし: 通常処理
    _origClearLines.call(this);
    return;
  }

  // スピンあり: 通常通り消去
  _origClearLines.call(this);

  // スピン消去UIを更新
  const cleared = this._lastLinesCleared || 0;
  if(cleared > 0) {
    onBigBangSpinClear(spinType, cleared);
  }
};

// NOTE: allspinModeでもゲームオーバーは普通に処理（ビッグバンは通常対戦ルール）
// clearLines末尾でgame_overが送られるのでoverrideは不要


// ---- Floating Label ----
class FloatLabel{
  constructor(app,x,y,text,color,persistent=false){
    this.app=app;this.alive=true;this.persistent=persistent;
    this._ended=false;this.baseX=x;this.baseY=y;
    this._timer=0;this._fadeDur=2000;
    const sz=persistent?20:17;
    const st=new PIXI.TextStyle({fontFamily:'Orbitron',fontSize:sz,fill:color,fontWeight:'400',letterSpacing:2,
      dropShadow:true,dropShadowColor:0x000000,dropShadowDistance:3,dropShadowBlur:4});
    this.txt=new PIXI.Text(text,st);
    this.txt.anchor.set(0,0.5);this.txt.x=x;this.txt.y=y;this.txt.alpha=0;this.txt.scale.set(1.5);
    app.stage.addChild(this.txt);
    this._popT=0;this._popping=true;
  }
  update(dt){
    if(!this.alive)return;
    if(this._popping){
      this._popT+=dt;const p=Math.min(1,this._popT/200);const ease=1-(1-p)*(1-p);
      this.txt.scale.set(1.5-0.5*ease);this.txt.alpha=ease;
      if(p>=1){this._popping=false;this.txt.scale.set(1);this.txt.alpha=1;this._timer=0;}
      return;
    }
    if(this.persistent&&!this._ended)return;
    this._timer+=dt;
    const a=Math.max(0,1-this._timer/this._fadeDur);
    this.txt.alpha=a;
    this.txt.scale.set(Math.max(0.1,1+this._timer*0.002),1);
    this.txt.x=this.baseX-(this._timer*0.08);
    if(a<=0){this.alive=false;try{this.txt.destroy();}catch(e){}}
  }
  updateText(t){
    if(!this.txt||!this.alive)return;
    const old=this.txt.text;this.txt.text=t;
    if(old!==t){this._popping=true;this._popT=0;this.txt.scale.set(1.4);}
  }
  end(){this._ended=true;this._timer=0;}
  destroy(){this.alive=false;try{this.txt.destroy();}catch(e){}}
}

// ─── 相手盤面レンズ波紋（相手が6ライン以上の攻撃を送った「瞬間」に相手自身の盤面で発火） ───
const _OP_RIPPLE_DURATION=1150;
const _RIPPLE_FRAG=`
  precision mediump float;
  varying vec2 vTextureCoord;
  uniform sampler2D uSampler;
  uniform vec2 uCenter;
  uniform float uTime;
  uniform float uDuration;
  uniform float uSpeed;
  uniform float uRadius;
  uniform float uAmp;
  uniform float uSpread;
  uniform float uMaxDist;
  void main(void){
    vec2 delta=vTextureCoord-uCenter;
    float dist=max(length(delta),0.0005);
    vec2 dir=delta/dist;
    float falloff=clamp(1.0-dist/uMaxDist,0.0,1.0);
    falloff=falloff*falloff*(3.0-2.0*falloff);
    float fade=1.0-smoothstep(0.0,uDuration,uTime);
    float travel=dist*uRadius-uTime*uSpeed;
    // 単一の波面（sinの多重リングを廃止 → 1回だけ広がる波紋）
    float band=exp(-travel*travel*uSpread);
    vec2 disp=dir*band*uAmp*falloff*fade;
    vec2 uv=clamp(vTextureCoord+disp,0.001,0.999);
    gl_FragColor=texture2D(uSampler,uv);
  }
`;

function _buildRippleFilter(quality,res){
  const f=new PIXI.Filter(undefined,_RIPPLE_FRAG,{
    uCenter:[0.5,0.5],uTime:_OP_RIPPLE_DURATION/1000+1,uDuration:_OP_RIPPLE_DURATION/1000,
    uSpeed:39,uRadius:16,uAmp:0.05,uSpread:0.12,uMaxDist:0.72
  });
  f.padding=24;
  // フィルタ解像度はレンダラに合わせる（低解像度FBのアップスケールが暗転の原因）
  f.resolution=res||1;
  return f;
}

// 相手盤面コンテナへ波紋フィルタを用意する（初回のみ構築・常時適用で黒フラッシュ防止）
// パーティクル全体の出力率（0〜2）。PARTICLE EFFECTS=OFFなら常に0
// windup警告UIの八角形ポリゴン（SVG準拠・外周）
// フィルム風カラー: 彩色を黒多めに混ぜたカラフルパレットからランダム選択
function _fxFilmColor(){
  const base=[0xff4081,0x00e5ff,0xffd600,0x69f0ae,0xff6d00,0xd500f9,0x448aff];
  const c=base[Math.floor(Math.random()*base.length)];
  const r=Math.round(((c>>16)&255)*0.55), g=Math.round(((c>>8)&255)*0.55), b=Math.round((c&255)*0.55);
  return (r<<16)|(g<<8)|b;
}
// 四芒星のパスを描く
function _fxDrawStar4(g,sz){
  g.moveTo(0,-sz);g.lineTo(sz*0.28,-sz*0.28);g.lineTo(sz,0);g.lineTo(sz*0.28,sz*0.28);
  g.lineTo(0,sz);g.lineTo(-sz*0.28,sz*0.28);g.lineTo(-sz,0);g.lineTo(-sz*0.28,-sz*0.28);
  g.closePath();
}
// ── FX用の基本形状テクスチャキャッシュ（起動後に1回だけ生成・以降は使い回し） ──
// 1粒ごとの new PIXI.Graphics() をやめ、tint/scale/alpha/rotation付きSpriteで表現することで
// バッチングを効かせ・GC負荷を下げる
const _fxTexCache={};
function fxTexture(kind){
  let tex=_fxTexCache[kind];
  if(tex)return tex;
  const S=48,cx=S/2,r=S*0.42;
  const cv=document.createElement('canvas');cv.width=S;cv.height=S;
  const ctx=cv.getContext('2d');
  ctx.fillStyle='#fff';
  if(kind==='circle'){ctx.beginPath();ctx.arc(cx,cx,r,0,Math.PI*2);ctx.fill();}
  else if(kind==='square'){const s=S*0.84;ctx.fillRect((S-s)/2,(S-s)/2,s,s);}
  else if(kind==='tri'){ctx.beginPath();ctx.moveTo(0,S*0.92);ctx.lineTo(S*0.92,S*0.92);ctx.lineTo(0,S*0.08);ctx.closePath();ctx.fill();}
  else if(kind==='glow'){
    const g=ctx.createRadialGradient(cx,cx,1,cx,cx,r);
    g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(0.4,'rgba(255,255,255,0.55)');g.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(cx,cx,r,0,Math.PI*2);ctx.fill();
  }
  else if(kind==='asteroid'){
    ctx.beginPath();
    for(let k=0;k<=16;k++){const t=(k/16)*Math.PI*2;
      const px=cx+r*Math.pow(Math.cos(t),3),py=cx+r*Math.pow(Math.sin(t),3);
      if(k===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);}
    ctx.closePath();ctx.fill();
  }
  else if(kind==='star4'){
    ctx.beginPath();
    for(let i=0;i<8;i++){const ang=-Math.PI/2+i*Math.PI/4;const rr=i%2===0?r:r*0.32;
      const px=cx+Math.cos(ang)*rr,py=cx+Math.sin(ang)*rr;
      if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);}
    ctx.closePath();ctx.fill();
  }
  else if(kind==='ring'){
    ctx.strokeStyle='#fff';ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(cx,cx,r,0,Math.PI*2);ctx.stroke();
  }
  else if(kind&&kind.indexOf('smoke')===0){
    // 煙の塊（白): 2〜3個の楕円ブロブ+薄い芯を焼き込み。色はtintで表現
    const variant=parseInt(kind.slice(5),10)||0;
    const rnd=[0.37,0.53,0.71];
    const numBlobs=2+(variant%2);
    for(let b=0;b<numBlobs;b++){
      const a2=(0.5+((variant*7+b*3)%10)/10)*Math.PI*2;
      const ox=cx+Math.cos(a2)*r*0.5, oy=cx+Math.sin(a2)*r*0.35;
      const rx=r*(0.45+((variant*5+b*7)%10)/18), ry=rx*(0.55+((variant*3+b*11)%10)/22);
      const gg=ctx.createRadialGradient(ox,oy,1,ox,oy,rx);
      gg.addColorStop(0,'rgba(255,255,255,0.85)');gg.addColorStop(0.6,'rgba(255,255,255,0.45)');gg.addColorStop(1,'rgba(255,255,255,0)');
      ctx.fillStyle=gg;
      ctx.save();ctx.translate(ox,oy);ctx.scale(1,ry/rx);ctx.translate(-ox,-oy);
      ctx.beginPath();ctx.arc(ox,oy,rx,0,Math.PI*2);ctx.fill();ctx.restore();
      void rnd;
    }
    const gg2=ctx.createRadialGradient(cx,cx,1,cx,cx,r*0.32);
    gg2.addColorStop(0,'rgba(255,255,255,0.35)');gg2.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=gg2;ctx.beginPath();ctx.arc(cx,cx,r*0.32,0,Math.PI*2);ctx.fill();
  }
  tex=PIXI.Texture.from(cv);
  _fxTexCache[kind]=tex;
  return tex;
}
// パーティクル同時数の上限（超過分は updateParticlesEtc 内で古い粒から解放）
const FX_PARTICLE_MAX=160;
// 汎用スプライトプール（モジュールレベル: どのレンダラでも共用）
// プールから破棄済みオブジェクトをスキップして取り出す（盤面破棄等で巻き込まれた欠陥エントリの排除）
function poolPopValid(pool,itemKey){
  while(pool&&pool.length){
    const it=pool.pop();
    if(!it)continue;
    if(itemKey){const o=it[itemKey];if(o&&!o.destroyed)return it;continue;}
    if(!it.destroyed)return it;
  }
  return null;
}
function fxPoolAcquire(pool,kind,parent,tint,blendMode){
  let sp=poolPopValid(pool);
  if(!sp)sp=new PIXI.Sprite(fxTexture('circle'));
  const tex=fxTexture(kind);
  if(sp.texture!==tex)sp.texture=tex;
  sp.anchor.set(0.5);
  sp.visible=true;sp.alpha=1;sp.scale.set(1);sp.rotation=0;
  sp.blendMode=blendMode!==undefined?blendMode:PIXI.BLEND_MODES.NORMAL;
  if(tint!==undefined)sp.tint=tint;
  (parent).addChild(sp);
  return sp;
}
function fxPoolRelease(pool,sp){
  if(!sp||sp.destroyed)return; // 破棄済みスプライトはプールに入れない
  try{if(sp.parent)sp.parent.removeChild(sp);}catch(e){}
  sp.visible=false;
  if(pool&&pool.length<400)pool.push(sp);
}

const _QP_WARN_OCT_P=[[0,-38],[11.1,-26.9],[26.9,-26.9],[26.9,-11.1],[38,0],[26.9,11.1],[26.9,26.9],[11.1,26.9],[0,38],[-11.1,26.9],[-26.9,26.9],[-26.9,11.1],[-38,0],[-26.9,-11.1],[-26.9,-26.9],[-11.1,-26.9]];

function fxRate(){
  if(settings.particles==='off')return 0;
  const a=(settings.particleAmount==null?100:+settings.particleAmount||0)/100;
  return Math.max(0,Math.min(2,a));
}

function _opRippleEnsure(d,cont,bw,bh){
  if(!cont)return false;
  if(d._opRippleFilter)return true;
  const res=(window.renderer&&window.renderer.app&&window.renderer.app.renderer)?(window.renderer.app.renderer.resolution||1):1;
  const f=_buildRippleFilter(settings.quality,res);
  const pad=48;
  // 盤面本体(0,0)-(bw,bh)のワールド座標でフィルタ領域を決める
  const tl=cont.toGlobal(new PIXI.Point(0,0));
  const br=cont.toGlobal(new PIXI.Point(bw,bh));
  d._opRippleArea=new PIXI.Rectangle(tl.x-pad,tl.y-pad,(br.x-tl.x)+pad*2,(br.y-tl.y)+pad*2);
  d._opRippleFilter=f;
  f.uniforms.uAmp=0; // 平常時は波紋なし
  cont.filterArea=d._opRippleArea;
  d._opRippleCont=cont; // アニメ中のみ有効化（アイドル時の毎フレームシェーダパス回避）
  return true;
}

// 相手盤面レンズ波紋を発火（中心: ロック位置があればそこ、なければ盤面中央）
function _opRippleLaunch(d,cont,bw,bh,cellLocal,lockX,lockY){
  if(!d||settings.quality==='minimum')return;
  if(!_opRippleEnsure(d,cont,bw,bh))return;
  const a=d._opRippleArea;
  let gx,gy;
  if(lockX!=null&&lockY!=null&&cellLocal){
    // ロック位置の割合からフィルタ領域内の盤面部分へマッピング
    const _pad=48;
    const cols=(typeof getGameCols==='function')?getGameCols():10;
    const rowsLocal=bh/(cellLocal||1);
    const bw2=a.width-_pad*2, bh2=a.height-_pad*2;
    gx=a.x+_pad+((lockX+0.5)/cols)*bw2;
    gy=a.y+_pad+((lockY-HIDDEN+0.5)/rowsLocal)*bh2;
  }else{
    gx=a.x+a.width/2;
    gy=a.y+a.height/2;
  }
  const uv=[Math.max(0.001,Math.min(0.999,(gx-a.x)/a.width)),Math.max(0.001,Math.min(0.999,(gy-a.y)/a.height))];
  const f=d._opRippleFilter;
  f.uniforms.uCenter=[uv[0],uv[1]];
  f.uniforms.uTime=0;
  f.uniforms.uAmp=0.05*((settings.rippleStrength??100)/100);
  f.uniforms.uSpeed=39*((settings.rippleSpeed??100)/100);
if(d._opRippleCont&&!d._opRippleCont.filters)d._opRippleCont.filters=[f]; // 発火時に有効化
  d._opRippleActive=true;d._opRippleT=0;
  // 魚眼位置から白リングを放出（自分の盤面と同じ演出）。
  // 注意: renderer は let 宣言のため window.renderer には存在しない（旧実装は常に undefined でリングが出ていなかった）
  try{ if(typeof renderer!=='undefined'&&renderer&&renderer._spawnFisheyeRings)renderer._spawnFisheyeRings(gx,gy); }catch(e){}
}

// 相手盤面波紋の進み更新（1フレームごとに全相手分）
function _opRippleUpdateAll(opData,dt){
  if(settings.quality==='minimum')return;
  for(const pid in opData){
    const d=opData[pid];
    if(!d||!d._opRippleFilter)continue;
    if(d._opRippleActive){
      d._opRippleT+=dt;
      d._opRippleFilter.uniforms.uTime=d._opRippleT/1000;
      if(d._opRippleT>=_OP_RIPPLE_DURATION){
        d._opRippleActive=false;
        d._opRippleFilter.uniforms.uAmp=0;
if(d._opRippleCont)d._opRippleCont.filters=null; // オフスクリーン描画停止
      }
    }
  }
}

class GameRenderer{
  constructor(app,players,gs,opts){
    this.app=app;this.players=players;this.gs=gs;
    // リプレイ等: quickPlayMode でなくても QP 背景（星・湯気）を有効化する
    this._qpBgForce=!!(opts&&opts.qpBg);
    this.W=app.screen.width;this.H=app.screen.height;
    this.myPlayer=players.find(p=>p.id===myId);
    this.opponentPlayers=players.filter(p=>p.id!==myId);
    // duo: 相方companionは右側に1v1レイアウトで表示し、他のプレイヤーは後ろに散らして表示する
    this._isDuo=!!(typeof quickPlayMode!=='undefined'&&quickPlayMode&&typeof roomSettings!=='undefined'&&roomSettings&&roomSettings.duoOn);
    this._duoPartnerId=(typeof qpDuoPartnerId!=='undefined'&&qpDuoPartnerId)||null;
    this._duoCompanion=this._isDuo?(this.opponentPlayers.find(p=>p.isCompanion||p._qpCompanion||(this._duoPartnerId&&p.id===this._duoPartnerId))||null):null;
    this._duoCompId=this._duoCompanion?this._duoCompanion.id:null;
    this.boardOffsetY=0;this.boardOffsetX=0;
    this.tiltAngle=0;this.tiltTarget=0;this.shakePower=0;
    // 壁バウンス: 押し込み中は繰り返さない
    this.wallBumpX=0;this._wallBumpActive=false;this._wallPressX=0;
    this.particles=[];this.floatLabels=[];this._customLabels=[];
    this.comboLabel=null;this.attackLabel=null;this._attackAccum=0;
    this.opBoardData={};this._flashAlpha=0;
    this._gameOverTick=null;
    this._incomingShakes=[];
    // B2B 雷エフェクト
    this._b2bCount=0;this._lightningBolts=[];this._lightningTimer=0;
    // 6ライン以上送信時の魚眼レンズ・波紋エフェクト
    this._rippleFilter=null;this._rippleActive=false;this._rippleT=0;this._rippleDuration=1150;this._rippleFilterArea=null;
    // 送信時の矢印（ベジェ軌道）エフェクト
    this._sendArrows=[];
    this._duoLightnings=[];
    // B2Bバッジ初期化 (buildSideUI後に呼ばれるので存在チェック)
    if(this.b2bBadgeCont)this.b2bBadgeCont.visible=false;
    // 煙エフェクト（危機状態）
this._smokeParticles=[];this._smokeTick=0;
    this._frameCounter=0; // optOpponentHalf/optBloomHalf用フレームカウンター
    this._oppHalfDt=0;
    this.root=new PIXI.Container();app.stage.addChild(this.root);
    this._boardHashLast=0;
    this._lastBoardAnim=false;
    this._ghostYCache=null;
    this.buildLayout();this.createBg();
    this.buildOpponentBoards();this.buildMainBoard();this.buildSideUI();
    this.effectsLayer=new PIXI.Container();app.stage.addChild(this.effectsLayer);
    // 操作遅延表示（小・半透明・盤面左上）
    if(!document.getElementById('qp-input-latency')){
      const il=document.createElement('div');il.id='qp-input-latency';
      il.style.cssText='position:absolute;font-family:\'Share Tech Mono\',monospace;font-size:0.6rem;color:rgba(0,245,255,0.55);letter-spacing:0.05em;white-space:nowrap;pointer-events:none;z-index:45;display:none;';
      document.body.appendChild(il);
    }
    // ブルーム（設定でON/OFF）: 盤面の明るい部分が滲んで光る
    if(!this._bloomInit){
      this._bloomInit=true;
      try{
        const rt=PIXI.RenderTexture.create({width:this.W,height:this.H,resolution:0.5});
        this._bloomRt=rt;
        this._bloomSpr=new PIXI.Sprite(rt);
        const blur=new PIXI.BlurFilter(10,4);
        this._bloomSpr.filters=[blur];
        this._bloomSpr.blendMode=PIXI.BLEND_MODES.ADD;
        this._bloomSpr.x=0;this._bloomSpr.y=0;
        this._bloomSpr.visible=false;
        app.stage.addChildAt(this._bloomSpr, app.stage.children.indexOf(this.root)+1);
      }catch(e){ this._bloomInit=false; }
    }
  }

  buildLayout(){
    const ui=settings.uiLayout||{};
    const offY=ui.boardOffsetY||0;
    const userScale=(ui.boardScale||100)/100;
    // duo: 相方がいればプレイヤー＋相方の2面レイアウト（1v1相当）
    this._is1v1=!!this._duoCompanion||(this.opponentPlayers&&this.opponentPlayers.length===1);
    // Auto-scale: shrink if board would overflow screen
    const margin=60;
    const vertFit=(this.H-margin)/BOARD_H;
    const hozFit=this._is1v1
      ?(this.W-margin)/(BOARD_W*2+120)
      :(this.W-margin)/BOARD_W;
    this._uiScale=Math.min(userScale,vertFit,hozFit)*0.9; // 基本90%
    const sc=this._uiScale;
    if(this._is1v1){
      const gap=120*sc;
      const totalW=BOARD_W*sc*2+gap;
      this.mainBX=(this.W-totalW)/2;
    }else{
      this.mainBX=this.W/2-BOARD_W*sc/2-30;
    }
    this.mainBY=(this.H-BOARD_H*sc)/2+offY-20; // 盤面とメーター全体の位置
  }

  createBg(){
    this.bgLayer=new PIXI.Container();this.root.addChild(this.bgLayer);
    if(settings.quality!=='low'&&settings.quality!=='minimum'){
      const g=new PIXI.Graphics();g.lineStyle(0.5,0x001133,0.18);
      for(let x=0;x<this.W;x+=40){g.moveTo(x,0);g.lineTo(x,this.H);}
      this.bgLayer.addChild(g);
    }
    // ULTRA: animated scan-line + ambient glow background
    if(settings.quality==='ultra'){
      this._bgScanline=new PIXI.Graphics();this.bgLayer.addChild(this._bgScanline);
      this._bgScanlineY=0;
      // subtle vignette
      const vg=new PIXI.Graphics();
      const cx=this.W/2,cy=this.H/2;
      for(let i=5;i>0;i--){
        vg.beginFill(0x000000,(i/5)*0.35);
        vg.drawEllipse(cx,cy,cx*(1+i*0.25),cy*(1+i*0.25));
        vg.endFill();
      }
      this.bgLayer.addChild(vg);
    }
    // QUICK PLAY: プレイ中の背景にも星を流す
    if((typeof quickPlayMode!=='undefined'&&quickPlayMode)||this._qpBgForce){
      qpBgImagesInit(this);
      this._qpBgStarsG=new PIXI.Graphics();this.bgLayer.addChild(this._qpBgStarsG);
      this._qpBgStars=[];
      const n=settings.quality==='minimum'?60:settings.quality==='low'?120:220;
      for(let i=0;i<n;i++){
        this._qpBgStars.push({
          x:Math.random()*this.W,y:Math.random()*this.H,
          z:0.15+Math.random()*0.85,s:Math.random()<0.12?3.4:1.6,
          tw:Math.random()*Math.PI*2,col:[0x00f5ff,0xffbe0b,0xff8ab4,0xffffff][i%4]
        });
      }
      // 盤面下から下方向へ流れる「登っている」湯気パーティクル（粒テクスチャを1スプライト=1粒群で扱う）
      this._qpSteamTex=this._qpMakeSteamTexture();
      this._qpRiseParticles=[];
      this._qpSteamPool=[];
      this._qpRiseAcc=0;
    }
  }

  // 湯気用テクスチャ: 粒を散らした小さめの1枚絵（縮小しても粒が見えるサイズに）
  // ※実体はモジュール関数 qpSteamTextureMake()（PuyoRenderer と共有）
  _qpMakeSteamTexture(){ return qpSteamTextureMake(); }
  // プレイ中の背景の星（クライム速度に応じて流れる）→ qpBgStarsUpdateFor() と共有
  _qpBgStarsUpdate(dt){ qpBgStarsUpdateFor(this,dt,this); }
  // 盤面下から流れる「湯気」→ qpRiseUpdateFor() と共有
  _qpRiseUpdate(dt){ qpRiseUpdateFor(this,dt); }
  _qpRecycleSteam(p){ qpRecycleSteamFor(this,p); }

  // 10行以上ゴミの警告: ノッチ付き八角星（正方形2つ重ね）の赤枠＋ブロック状の白「!!」
  _qpDrawWarning(dt){
    const active=(typeof qpWarnUntil!=='undefined')&&performance.now()<qpWarnUntil;
    const lines=(typeof qpWarnLines!=='undefined')?qpWarnLines||0:0;
    // 段階: 8以上=!白1ポップ / 15以上=!!白2ポップ / 20以上=!!白3ポップ（枠は真紅）
    const tier=lines>=20?3:lines>=15?2:1;
    const markCount=tier===1?1:2;
    const frameCol=tier===3?0xdc143c:0xe62e00;
    const pops=tier;
    if(!this._qpWarnCont){
      if(!active)return;
      const sc=this._uiScale||1;
      const c=new PIXI.Container();
      const frame=new PIXI.Container();
      // ノッチ付き八角星ポリゴン（ユーザー指定SVG準拠・外周のみ・赤・マイター結合）
      const S=50*sc; // 1.25倍
      const kw=S/76; // SVGの星外径38 → S/2
      const P=_QP_WARN_OCT_P;
      const oct=new PIXI.Graphics();
      oct.lineStyle({width:Math.max(2,2.6*sc),color:frameCol,alpha:0.95,join:PIXI.LINE_JOIN.MITER});
      const pts=[];
      for(const [px,py] of P)pts.push(px*kw,py*kw);
      oct.drawPolygon(pts);
      oct._octKw=kw;oct._octPts=P;oct._octFlashCol=frameCol;
      frame.addChild(oct);
      // 中央の白い「!」/「!!」（ブロック状: バー＋ドットの矩形）
      const markGfx=new PIXI.Graphics();
      markGfx.beginFill(0xffffff);
      const drawEx=(ex)=>{
        markGfx.drawRect(ex,-18*kw,10*kw,24*kw); // バー
        markGfx.drawRect(ex,10*kw,10*kw,9*kw);   // ドット
      };
      if(markCount===1)drawEx(-5*kw);
      else{ drawEx(-13*kw); drawEx(3*kw); }
      markGfx.endFill();
      c.addChild(frame);c.addChild(markGfx);
      // 盤面の真ん中より少し上
      c.x=this.mainBX+BOARD_W*sc/2;
      c.y=this.mainBY+BOARD_H*sc*0.28;
      c.scale.set(0);c.alpha=0; // 大きくなりながらフェードイン
      this.effectsLayer.addChild(c);
      this._qpWarnCont=c; c._oct=oct; c._frame=frame; c._mark=markGfx;
      c._bornAt=performance.now();
    }
    const c=this._qpWarnCont;
    c.visible=active;
    if(!active){ this._qpWarnWasActive=false; return; }
    const now=performance.now();
    // 新しい警告のたびに入出アニメを再生する（_bornAtをリセット）
    if(!this._qpWarnWasActive){ c._bornAt=now; this._qpWarnWasActive=true; }
    const age=now-c._bornAt;
    const life=Math.max(400,qpWarnUntil-c._bornAt);
    // 入出: 大きくなりながらフェードイン → 小さくなりながらフェードアウト
    const inT=Math.min(1,age/220);
    const outT=Math.max(0,Math.min(1,(age-(life-260))/260));
    const scl=(0.2+0.8*(1-Math.pow(1-inT,3)))*(1-outT*0.9);
    c.scale.set(scl);
    c.alpha=inT*(1-outT);
    // 枠: 0.5秒ごとに90度回転（アニメ付き）
    const rotT=Math.min(1,(age%500)/500);
    const step=Math.floor(age/500);
    const baseRot=step*Math.PI/2;
    const eased=1-Math.pow(1-rotT,3);
    c._oct.rotation=baseRot+eased*Math.PI/2;
    // ポップアニメーション: 段階の回数だけ「!!」が弾む
    // ポップ: 段階の回数（1/2/3回）だけ発動。間隔0.3秒（1.5倍遅く）
    const popWindow=300;
    const popIdx=Math.floor(age/popWindow);
    const popping=popIdx<pops;
    const popT=Math.min(1,(age%popWindow)/(popWindow*0.375));
    const popS=1+(popping?0.45*Math.sin(popT*Math.PI):0);
    c._mark.scale.set(popS);
    // 枠: ポップした瞬間は一瞬黄色に点滅してから赤（または赤紫）に戻る
    if(c._oct&&c._octPts&&c._octKw){
      const flash=Math.max(0,1-popT*5); // ポップ開始から約60ms
      const col=flash>0?0xffd400:frameCol;
      if(c._octFlashCol!==col){
        c._octFlashCol=col;
        try{
          c._oct.clear();
          c._oct.lineStyle({width:Math.max(2,2.6*(this._uiScale||1)),color:col,alpha:0.95,join:PIXI.LINE_JOIN.MITER});
          const pts=[];
          for(const [px,py] of c._octPts)pts.push(px*c._octKw,py*c._octKw);
          c._oct.drawPolygon(pts);
        }catch(e){}
      }
    }
  }

  buildOpponentBoards(){
    const sc=this._uiScale||1;
    // 1v1 / duo相方: フルサイズで右スロットに出す「主役」の相手
    const featuredId=this._duoCompanion?this._duoCompanion.id:(this.opponentPlayers.length===1?this.opponentPlayers[0].id:null);
    const gap=120*sc;
    const totalW=BOARD_W*sc*2+gap;
    const leftEdge=(this.W-totalW)/2;
    const featRX=leftEdge+BOARD_W*sc+gap;
    const featBY=this.mainBY;
    // 後ろに散らす小型盤面のジオメトリ
    const smallCell=12,smallBW=getGameCols()*smallCell,smallBH=(ROWS+2)*smallCell;
    const smallRX=this.mainBX+BOARD_W*sc+90;
    const smallLX=this.mainBX-smallBW-90;
    const smallBY=this.H/2-smallBH/2;
    this.opponentPlayers.forEach((p)=>{
      if(this.opBoardData[p.id])return; // 既存盤面は再構築しない
      const isFeatured=(p.id===featuredId);
      const oCell=isFeatured?CELL:smallCell;
      const oBW=isFeatured?BOARD_W:smallBW;
      const oBH=isFeatured?BOARD_H:smallBH;
      const showAbove=isFeatured?0:2;
      const RX=isFeatured?featRX:smallRX;
      const by=isFeatured?featBY:smallBY;
      // 1v1/duo相方: scale the opponent container so both boards match visually
      const contScale=isFeatured?sc:1;
      const cont=new PIXI.Container();cont.scale.set(contScale);cont.x=RX;cont.y=by;cont.visible=false;this.root.addChild(cont);
      const isBot=!!p.isBot;
      const borderCol=isBot?0xffbe0b:0x00f5ff;
      const bg=new PIXI.Graphics();
      bg.beginFill(0x000010,0.9);bg.drawRect(0,0,oBW,oBH);bg.endFill();
      bg.lineStyle(1,borderCol,isBot?0.45:0.2);bg.drawRect(0,0,oBW,oBH);
      cont.addChild(bg);      const nameCol=isBot?0xffbe0b:0x00f5ff;
      const fSz=isFeatured?Math.round(12*sc):10;
      const nst=new PIXI.TextStyle({fontFamily:'Share Tech Mono',fontSize:fSz,fill:nameCol,letterSpacing:2});
      const nameLabel=isBot?`${p.name.toUpperCase()} ${botTypeLabel(p.botType,p.botLevel||'?')}`:p.name.toUpperCase();
      const ntxt=new PIXI.Text(nameLabel,nst);ntxt.x=0;ntxt.y=-fSz-6;cont.addChild(ntxt);
      const boardGfx=new PIXI.Graphics();cont.addChild(boardGfx);
      const nextGfx=[];
      const nxtOff=isFeatured?oBW+8:oBW+4;
      for(let j=0;j<3;j++){const ng=new PIXI.Graphics();ng.x=nxtOff;ng.y=j*Math.round(oCell*1.1);cont.addChild(ng);nextGfx.push(ng);}
      const holdLbl=new PIXI.Text('HOLD',new PIXI.TextStyle({fontFamily:'Share Tech Mono',fontSize:Math.round(fSz*0.8),fill:0x888888,letterSpacing:2}));
      holdLbl.x=isFeatured?-oCell-4:-30;holdLbl.y=0;cont.addChild(holdLbl);
      const holdGfx=new PIXI.Graphics();holdGfx.x=isFeatured?-oCell-4:-30;holdGfx.y=oCell;cont.addChild(holdGfx);
      const sst=new PIXI.TextStyle({fontFamily:'Share Tech Mono',fontSize:Math.round(fSz*0.9),fill:0x666666});
      const stxt=new PIXI.Text('0000000',sst);stxt.x=0;stxt.y=oBH+4;cont.addChild(stxt);
      const ppsSz=Math.round(fSz*0.8);
      const ppsTxt=new PIXI.Text('0.00 PPS',new PIXI.TextStyle({fontFamily:'Share Tech Mono',fontSize:ppsSz,fill:0x00f5ff}));ppsTxt.x=0;ppsTxt.y=oBH+ppsSz;cont.addChild(ppsTxt);
      const apmTxt=new PIXI.Text('0 APM',new PIXI.TextStyle({fontFamily:'Share Tech Mono',fontSize:ppsSz,fill:0xff8500}));apmTxt.x=0;apmTxt.y=oBH+ppsSz*2;cont.addChild(apmTxt);
      const vsTxt=new PIXI.Text('0 VS',new PIXI.TextStyle({fontFamily:'Share Tech Mono',fontSize:ppsSz,fill:0xcc44ff}));vsTxt.x=0;vsTxt.y=oBH+ppsSz*3;cont.addChild(vsTxt);
      const renTxt=new PIXI.Text('',new PIXI.TextStyle({fontFamily:'Share Tech Mono',fontSize:ppsSz,fill:0xffbe0b}));renTxt.x=0;renTxt.y=oBH+ppsSz*4;cont.addChild(renTxt);
      // 相手B2Bバッジ（自画面（root上・半径28）と同じ見た目・大きさ・位置）
      // 1v1 は contScale(=uiScale) が掛かるので 28/contScale で表示ピクセルを揃える
      const obR=isFeatured
        ? Math.max(14,Math.round(28/contScale))
        : Math.max(11,Math.round(28*(oBH/BOARD_H)));
      const b2bBadge=new PIXI.Container();b2bBadge.visible=false;
      b2bBadge.x=-Math.round(obR*3.2);
      b2bBadge.y=Math.round(isFeatured ? 90/contScale : oBH*0.2);
      cont.addChild(b2bBadge);
      const b2bBadgeBg=new PIXI.Graphics();b2bBadge.addChild(b2bBadgeBg);
      const b2bBadgeDots=new PIXI.Graphics();b2bBadgeDots.x=obR;b2bBadgeDots.y=obR;b2bBadge.addChild(b2bBadgeDots);
      const b2bBadgeLbl=new PIXI.Text('B2B',new PIXI.TextStyle({fontFamily:'Share Tech Mono',fontSize:Math.round(obR*0.25),fill:0x888888,letterSpacing:2}));
      b2bBadgeLbl.anchor.set(0.5);b2bBadgeLbl.x=obR;b2bBadgeLbl.y=Math.round(obR*0.46);b2bBadge.addChild(b2bBadgeLbl);
      const b2bTxt=new PIXI.Text('',new PIXI.TextStyle({fontFamily:'Orbitron',fontSize:Math.round(obR*0.57),fill:0xffbe0b,fontWeight:'700'}));
      b2bTxt.anchor.set(0.5);b2bTxt.x=obR;b2bTxt.y=Math.round(obR*1.07);b2bBadge.addChild(b2bTxt);
      b2bBadge._R=obR;
      // 常時グリッチノイズ用スプライト（自画面バッジと同じ）
      let _gc=null,_gt=null,_gs=null;
      try{
        const _cv=document.createElement('canvas');_cv.width=60;_cv.height=60;
        _gc=_cv.getContext('2d');
        _gt=new PIXI.Texture(new PIXI.BaseTexture(_cv));
        _gs=new PIXI.Sprite(_gt);_gs.alpha=0;
        try{_gs.blendMode=PIXI.BLEND_MODES.ADD;}catch(e2){}
        b2bBadge.addChild(_gs);
      }catch(e){_gc=null;_gt=null;_gs=null;}
      // バッジ効果用の状態（自画面バッジと同一のパンチ/グリッチ/回転/解除ポップ）
      const _b2bState={_b2bBadgeDotRot:0,_b2bPunching:false,_b2bPunchTime:0,_b2bGlitchTime:0,_b2bBadgeColor:0xffbe0b,_b2bBreakPop:null,_b2bFxLast:0,b2bScale:1,
        _b2bGlitchCtx:_gc,_b2bGlitchTex:_gt,_b2bGlitchSpr:_gs,_b2bNoiseTimer:0};

      const flashGfx=new PIXI.Graphics();flashGfx.alpha=0;cont.addChild(flashGfx);
      const renGfx=new PIXI.Graphics();renGfx.alpha=0;cont.addChild(renGfx);
      // Lightning effect layer for opponent B2B
      const lightGfx=new PIXI.Graphics();lightGfx.alpha=0;cont.addChild(lightGfx);
      // 煙レイヤー（cont の外に出るため root に追加）
      const opSmokeLayer=new PIXI.Container();this.root.addChild(opSmokeLayer);
      // ゴミゲージ (ボード左側に縦棒)
      const gMeterGfx=new PIXI.Graphics();gMeterGfx.x=-8;gMeterGfx.y=0;cont.addChild(gMeterGfx);
      const gMeterTxt=new PIXI.Text('',new PIXI.TextStyle({fontFamily:'Share Tech Mono',fontSize:Math.round(fSz*0.8),fill:0xff006e,fontWeight:'700'}));
      gMeterTxt.anchor.set(1,0);gMeterTxt.x=-2;gMeterTxt.y=oBH+4;cont.addChild(gMeterTxt);
      // バッチコンボゲージ (ボード左側、ゴミゲージのさらに左)
      const batchGfx=new PIXI.Graphics();batchGfx.x=-18;batchGfx.y=0;cont.addChild(batchGfx);
      const batchTxt=new PIXI.Text('',new PIXI.TextStyle({fontFamily:'Share Tech Mono',fontSize:Math.round(fSz*0.8),fill:0x00f5ff,fontWeight:'700'}));
      batchTxt.anchor.set(0.5,0);batchTxt.x=-14;batchTxt.y=-fSz-2;cont.addChild(batchTxt);
      this.opBoardData[p.id]={
        cont,boardGfx,scoreTxt:stxt,ppsTxt,apmTxt,nextGfx,holdGfx,cell:oCell,origX:RX,origY:by,
        board:null,currentPiece:null,nextPieces:null,holdPiece:null,
        shakeX:0,shakeY:0,tilt:0,tiltTarget:0,dead:false,
        boardW:oBW,boardH:oBH,showAbove,isBot,isFeatured,
        gameOverTick:null,origXcenter:RX+oBW/2,origYcenter:by+oBH/2,
        score:0,pps:0,apm:0,garbageLines:0,gMeterGfx,gMeterTxt,
        garbageQueue:[],
        batchComboBuffer:0, // 相手のバッチコンボ蓄積量
        flashGfx,flashAlpha:0,
        batchGfx,batchTxt,
        renGfx,lightGfx,b2bCount:0,lightTimer:0,
        ren:0,renColor:0x00f5ff,renTxt,b2bTxt,b2bBadge,b2bBadgeBg,b2bBadgeDots,b2bBadgeLbl,
        smokeLayer:opSmokeLayer,smokeParticles:[],smokeTick:0,
        sinkOffset:0, // ハードドロップ時の沈み込みオフセット
        ..._b2bState,
      };
    });
    // スロット位置を保存（通常は小型盤面の左右スロット、duo相方は右のフルサイズ枠）
    this._opSlotRX=smallRX;this._opSlotLX=smallLX;this._opSlotY=smallBY;this._opBW=smallBW;
    this._featRX=featRX;this._featBY=featBY;
    // B2Bバッジを最前面へ（相手盤面に隠れないように）
    if(this.b2bBadgeCont&&this.b2bBadgeCont.parent===this.root)this.root.addChild(this.b2bBadgeCont);
    this.updateVisibleOpponents();
  }

  // 自分のスコアに近い2人を左右に表示する
  updateVisibleOpponents(){
    const myScore=gameState?gameState.score:0;
    let alive=this.opponentPlayers.filter(p=>{
      const d=this.opBoardData[p.id];return d&&!d.dead;
    });
    // 全員非表示にしてから表示対象を選ぶ
    this.opponentPlayers.forEach(p=>{
      const d=this.opBoardData[p.id];if(!d)return;
      d.cont.visible=false;
    });
    // duo: 相方companionは常に右のフルサイズ枠に固定表示
    if(this._isDuo&&this._duoCompId){
      const cd=this.opBoardData[this._duoCompId];
      if(cd){
        const sc=this._uiScale||1;
        cd.cont.pivot.set(0,0);cd.cont.rotation=0;
        cd.cont.alpha=1;
        cd.cont.x=this._featRX;cd.cont.y=this._featBY;
        cd.cont.scale.set(sc);
        cd.origX=this._featRX;cd.origXcenter=this._featRX+cd.boardW/2;
        cd.origY=this._featBY;cd.origYcenter=this._featBY+cd.boardH/2;
        cd.cont.visible=true;
      }
    }
    // クイックプレイ: 生きているボットを背景のランダムな位置に散らして表示（yはmから収める）
    // duoでは相方companionを除いた他のプレイヤーを後ろに散らす
    if(typeof quickPlayMode!=='undefined'&&quickPlayMode&&typeof qpPlayerMap!=='undefined'){
      const sc=this._uiScale||1;
      // 背景bot盤面の表示OFF: 自分・duo相方以外の盤面をすべて隠す
      if(settings.qpBgBots===false){
        alive.forEach(p=>{
          if(this._isDuo&&p.id===this._duoCompId)return;
          const dd=this.opBoardData[p.id];
          if(dd)dd.cont.visible=false;
        });
        return;
      }
      const mw=BOARD_W*sc;
      const mainCX=this.mainBX+mw/2;
      const myM=typeof qpMyDisplayM==='number'?qpMyDisplayM:(qpMyLastServerM||0);
      const bgAlive=alive.filter(p=>{
        if(this._isDuo&&p.id===this._duoCompId)return false;
        const st=qpPlayerMap[p.id];
        return Math.abs((st?st.m:0)-myM)<=300;
      });
      const visibleEnd=Math.min(bgAlive.length,16);
      // t(0..1)を画面全体（自分の盤面の裏側を含む）に配置する。
      // 決定的なので毎回同じ位置→ワープしない。端にはみ出さないよう盤面幅を引いて収める。
      const bgBoardW=this._opBW||120;
      const bgBoardH=(typeof ROWS==='number'?(ROWS+2):22)*12;
      const slotXFor=(t)=>{
        const max=Math.max(8,this.W-bgBoardW-8);
        return Math.min(max,Math.max(4,Math.round(t*max)));
      };
      const slotYFor=(t)=>{
        const min=Math.round(this.H*0.08);
        const maxY=Math.max(min+8,this.H-bgBoardH-Math.round(this.H*0.06));
        return Math.min(maxY,Math.max(min,Math.round(min+(t*0.999)*(maxY-min))));
      };
      // スピード(botPps)が遅いbotほど「遠い(Depth=1)」になるよう、速い→遅いの順に満遍なく割り当てる
      const _dl=bgAlive.slice(0,visibleEnd).map(p=>({p,pps:(qpPlayerMap[p.id]&&qpPlayerMap[p.id].botPps)||0}))
        .sort((a,b)=>b.pps-a.pps);
      const _dn=_dl.length;
      _dl.forEach((e,i)=>{
        const d=this.opBoardData[e.p.id];
        if(d)d._qpDepth=_dn>1?(i/(_dn-1)):0;   // 0=速い(手前) / 1=遅い(奥)
      });
      for(let i=0;i<visibleEnd;i++){
        const p=bgAlive[i];
        const d=this.opBoardData[p.id];if(!d)continue;
        // 位置はbot IDごとに一度だけ確定し、以降は再抽選しない（xは黄金比分散、yは独立した分散）
        if(d._qpBgX===undefined)d._qpBgX=slotXFor(_qpBotLane(p.id));
        if(d._qpBgY===undefined)d._qpBgY=slotYFor(_qpBotLane(p.id+'|y'));
        d.cont.rotation=0;
        d.origX=d._qpBgX;d.origXcenter=d._qpBgX+this._opBW/2;
        d.origY=d._qpBgY;d.origYcenter=d._qpBgY+((d.boardH||bgBoardH)/2);
        d.cont.x=d._qpBgX;d.cont.y=d._qpBgY;
        d.cont.alpha=0.72;
        d.cont.visible=true;
      }
      return;
    }
    // 通常ルーム: 参加人数が10人以下なら生存している敵(ボット含む)の盤面を
    // 自分の盤面の周囲（左右の列＋上下へ伸びるリング状）に並べて表示する
    if(!this._isDuo && this.opponentPlayers.length>=2 && this.players.length<=10){
      this._ringLayoutOpponents(alive);
      return;
    }
    // 非クイックプレイの1v1: 唯一の相手を右のフルサイズ枠に表示
    if(!this._isDuo&&this.opponentPlayers.length===1&&alive[0]){
      const d=this.opBoardData[alive[0].id];
      if(d){
        const sc=this._uiScale||1;
        d.cont.pivot.set(0,0);d.cont.rotation=0;
        d.cont.alpha=1;
        d.cont.x=this._featRX;d.cont.y=this._featBY;
        d.cont.scale.set(sc);
        d.origX=this._featRX;d.origXcenter=this._featRX+d.boardW/2;
        d.origY=this._featBY;d.origYcenter=this._featBY+d.boardH/2;
        d.cont.visible=true;
      }
      return;
    }
    // スコア差でソート
    const sorted=[...alive].sort((a,b)=>{
      const da=Math.abs((this.opBoardData[a.id].score||0)-myScore);
      const db=Math.abs((this.opBoardData[b.id].score||0)-myScore);
      return da-db;
    });
    // 近い順に最大2人選択（右・左）
    const picks=sorted.slice(0,2);
    picks.forEach((p,i)=>{
      const d=this.opBoardData[p.id];if(!d)return;
      const bx=i===0?this._opSlotRX:this._opSlotLX;
      d.cont.pivot.set(0,0);d.cont.rotation=0;
      d.cont.alpha=1;
      d.cont.x=bx;d.cont.y=this._opSlotY;
      d.origX=bx;d.origXcenter=bx+this._opBW/2;
      d.cont.visible=true;
    });
  }

  // 生存している敵を自盤面の周囲にリング状（左右の列、行数が増えれば上下へ伸びる）に配置。
  // 通常ルームの参加人数が10人以下のときのみ使用。収まるよう盤面を自動縮小する。
  _ringLayoutOpponents(alive){
    const n=alive.length;
    if(n===0)return;
    const sc=this._uiScale||1;
    const W=this.W,H=this.H,margin=12;
    const mainW=BOARD_W*sc,mainH=BOARD_H*sc;
    const ccx=this.mainBX+mainW/2;
    const ccy=this.mainBY+mainH/2;
    // 小盤面の元サイズは実データから取得（buildOpponentBoards の設定と必ず一致させる）
    const _rd=this.opBoardData[alive[0].id];
    const baseBW=(_rd&&_rd.boardW)||this._opBW||120;
    const baseBH=(_rd&&_rd.boardH)||((ROWS+2)*12);
    const perLeft=Math.ceil(n/2);
    const perRight=n-perLeft;
    const rows=Math.max(1,perLeft,perRight);
    // 縦: rows枚＋隙間が画面高に収まるスケール
    let s=Math.min(1,(H-2*margin-(rows-1)*6)/(rows*baseBH));
    // 横: 自盤面の左右の空きに収まるスケール（次のミノ等の余白ぶんを差し引く）
    const sideSpaceX=Math.max(24,(W-mainW)/2-margin*2-40);
    s=Math.min(s,sideSpaceX/baseBW);
    s=Math.max(0.16,s);
    const gap=8,bw=baseBW*s,bh=baseBH*s;
    const leftCX=ccx-mainW/2-gap-bw/2;
    const rightCX=ccx+mainW/2+gap+bw/2;
    const place=(p,i,count,cx)=>{
      const d=this.opBoardData[p.id];if(!d)return;
      const total=count*bh+(count-1)*gap;
      const topY=ccy-total/2+i*(bh+gap);
      d.cont.pivot.set(0,0);d.cont.rotation=0;d.cont.alpha=1;
      d.cont.scale.set(s);
      d.cont.x=cx-bw/2;d.cont.y=topY;
      d.origX=d.cont.x;d.origXcenter=cx;
      d.origY=topY;d.origYcenter=topY+bh/2;
      d.cont.visible=true;
    };
    alive.slice(0,perLeft).forEach((p,i)=>place(p,i,perLeft,leftCX));
    alive.slice(perLeft).forEach((p,i)=>place(p,i,perRight,rightCX));
  }

  buildMainBoard(){
    const sc=this._uiScale||1;
    this.boardWrap=new PIXI.Container();
    this.boardWrap.x=this.mainBX+BOARD_W*sc/2;
    this.boardWrap.y=this.mainBY+BOARD_H*sc/2;
    this.boardWrap.scale.set(sc);
    this.root.addChild(this.boardWrap);
    this.boardCont=new PIXI.Container();
    this.boardCont.pivot.set(BOARD_W/2,BOARD_H/2);
    this.boardWrap.addChild(this.boardCont);
    const aboveBg=new PIXI.Graphics();
    // 上部エリアは枠外なので背景・グリッドなし
    this.boardCont.addChild(aboveBg);
    const bg=new PIXI.Graphics();
    bg.beginFill(0x000010,0.95);bg.drawRect(0,0,BOARD_W,BOARD_H);bg.endFill();
    this.boardCont.addChild(bg);
    this.boardBorder=new PIXI.Graphics();
    this.boardBorder.lineStyle(2,0x00f5ff,0.8);
    this.boardBorder.drawRect(-2,0,BOARD_W+4,BOARD_H+4);
    this.boardBorder.lineStyle(0);
    this.boardCont.addChild(this.boardBorder);
    this.boardGfx=new PIXI.Graphics();this.boardCont.addChild(this.boardGfx);
    this._pulseGfx=new PIXI.Graphics();this.boardCont.addChild(this._pulseGfx);
    this.ghostGfx=new PIXI.Graphics();this.boardCont.addChild(this.ghostGfx);
    this.currentGfx=new PIXI.Graphics();this.boardCont.addChild(this.currentGfx);
    // Afterimage layer for T-spin residue (rendered above current piece)
    this.afterimageGfx=new PIXI.Graphics();this.afterimageGfx.alpha=0;this.boardCont.addChild(this.afterimageGfx);
    this._afterimageAlpha=0;
    this._afterimageData=null; // {shape, x, y, type}
    this.flashGfx=new PIXI.Graphics();this.flashGfx.alpha=0;this.boardCont.addChild(this.flashGfx);
    // 魚眼波紋フィルタは常時適用（パス開始/終了による黒フラッシュ防止、始めからコンパイル済み）。idle時はuTimeで歪み0
    // 注意: filterAreaはスクリーン座標系（FilterSystemがsourceFrameとしてそのまま使う）で指定する
    if(settings.quality!=='minimum'){
      this._rippleFilter=_buildRippleFilter(settings.quality,(this.app&&this.app.renderer)?(this.app.renderer.resolution||1):1);
      const sc=this._uiScale||1,pad=48;
      this._rippleFilterArea=new PIXI.Rectangle(this.mainBX-pad,this.mainBY-pad,BOARD_W*sc+pad*2,BOARD_H*sc+pad*2);
      this.boardCont.filterArea=this._rippleFilterArea;
      // アニメ中のみ有効化（フィルタの常時適用による毎フレームのオフスクリーン描画を廃止）
      this._rippleFilter.uniforms.uAmp=0;
      this.boardCont.filters=null;
    }
    // 耐久ゴミカウンターレイヤー
    this._durableLayer=new PIXI.Container();this.boardCont.addChild(this._durableLayer);
    this._durableTexts=[];
    // 雷エフェクト: root直下に追加して枠の外側に表示（boardContの外なのでピクセル座標で描画）
    this.lightningGfx=new PIXI.Graphics();this.lightningGfx.alpha=0;this.root.addChild(this.lightningGfx);
    // 煙エフェクトレイヤー（boardCont の外 = 枠の外に出る）
    this.smokeLayer=new PIXI.Container();this.root.addChild(this.smokeLayer);
    this.gMeterCont=new PIXI.Container();
    this.gMeterCont.x=-BOARD_W/2-16;this.gMeterCont.y=-BOARD_H/2;
    this.boardWrap.addChild(this.gMeterCont);
    this.gMeterGfx=new PIXI.Graphics();this.gMeterCont.addChild(this.gMeterGfx);
    this.gMeterTxt=new PIXI.Text('',new PIXI.TextStyle({
      fontFamily:'Share Tech Mono',fontSize:Math.round(10),fill:0xffffff,fontWeight:'700'
    }));
    this.gMeterTxt.anchor.set(0.5,0);
    this.gMeterTxt.x=5;
    this.gMeterCont.addChild(this.gMeterTxt);
    // バッチコンボメーター（ゴミゲージの隣）
    this.batchMeterCont=new PIXI.Container();
    this.batchMeterCont.x=-BOARD_W/2-32;this.batchMeterCont.y=-BOARD_H/2;
    this.batchMeterCont.visible=false;
    this.boardWrap.addChild(this.batchMeterCont);
    this.batchMeterGfx=new PIXI.Graphics();this.batchMeterCont.addChild(this.batchMeterGfx);
    this.batchMeterTxt=new PIXI.Text('',new PIXI.TextStyle({
      fontFamily:'Share Tech Mono',fontSize:Math.round(11),fill:0x00f5ff,fontWeight:'700'
    }));
    this.batchMeterTxt.anchor.set(0.5,0);
    this.batchMeterTxt.x=5;
    this.batchMeterCont.addChild(this.batchMeterTxt);
    this.batchMeterLabel=new PIXI.Text('BATCH',new PIXI.TextStyle({
      fontFamily:'Share Tech Mono',fontSize:Math.round(7),fill:0x00f5ff,letterSpacing:1
    }));
    this.batchMeterLabel.anchor.set(0.5,0);
    this.batchMeterLabel.x=5;
    this.batchMeterLabel.y=-12;
    this.batchMeterCont.addChild(this.batchMeterLabel);
  }

  buildSideUI(){
    const sc=this._uiScale||1;
    const ui=settings.uiLayout||{};
    const sOffY=ui.sideUiOffsetY||0;
    const fsc=(ui.sideUiFontScale||100)/100;
    const px=this.mainBX+BOARD_W*sc+12,py=this.mainBY+sOffY;
    const statBottom=196*fsc;
    this.uiCont=new PIXI.Container();this.uiCont.x=this.mainBX-90*fsc;this.uiCont.y=this.mainBY+BOARD_H*sc-statBottom+sOffY;this.root.addChild(this.uiCont);
    const lbl=(t,x,y,col=0x888888)=>Object.assign(new PIXI.Text(t,new PIXI.TextStyle({fontFamily:'Share Tech Mono',fontSize:Math.round(11*fsc),fill:col,letterSpacing:3})),{x,y});
    this.uiCont.addChild(lbl('LINES',0,0));
    this.linesTxt=Object.assign(new PIXI.Text('0',new PIXI.TextStyle({fontFamily:'Orbitron',fontSize:Math.round(14*fsc),fill:0xffbe0b})),{x:0,y:14*fsc});this.uiCont.addChild(this.linesTxt);
    this.uiCont.addChild(lbl('LEVEL',0,48*fsc));
    this.levelTxt=Object.assign(new PIXI.Text('1',new PIXI.TextStyle({fontFamily:'Orbitron',fontSize:Math.round(14*fsc),fill:0xffbe0b})),{x:0,y:62*fsc});this.uiCont.addChild(this.levelTxt);
    
    // PPS / APM / VS stats
    this.uiCont.addChild(lbl('PPS',0,93*fsc));
    this.ppsTxt=Object.assign(new PIXI.Text('0.00',new PIXI.TextStyle({fontFamily:'Orbitron',fontSize:Math.round(13*fsc),fill:0x00f5ff})),{x:0,y:106*fsc});
    this.uiCont.addChild(this.ppsTxt);
    
    this.uiCont.addChild(lbl('APM',0,133*fsc));
    this.apmTxt=Object.assign(new PIXI.Text('0.0',new PIXI.TextStyle({fontFamily:'Orbitron',fontSize:Math.round(13*fsc),fill:0xff8500})),{x:0,y:146*fsc});
    this.uiCont.addChild(this.apmTxt);

    this.uiCont.addChild(lbl('VS',0,173*fsc));
    this.vsTxt=Object.assign(new PIXI.Text('0.0',new PIXI.TextStyle({fontFamily:'Orbitron',fontSize:Math.round(13*fsc),fill:0xcc44ff})),{x:0,y:186*fsc});
    this.uiCont.addChild(this.vsTxt);

    // NEXT (1.5倍スケール)
    this.nextCont=new PIXI.Container();this.nextCont.x=px;this.nextCont.y=py;this.nextCont.scale.set(1.5);this.root.addChild(this.nextCont);
    this.nextCont.addChild(lbl('NEXT',0,0));
    this.nextGfx=[];for(let i=0;i<5;i++){const g=new PIXI.Graphics();g.y=18+i*50;this.nextCont.addChild(g);this.nextGfx.push(g);}
    // HOLD (1.5倍スケール)
    this.holdCont=new PIXI.Container();this.holdCont.x=this.mainBX-90;this.holdCont.y=this.mainBY+sOffY;this.holdCont.scale.set(1.5);this.root.addChild(this.holdCont);    this.holdCont.addChild(lbl('HOLD',0,0));
    this.holdGfx=new PIXI.Graphics();this.holdGfx.y=18;this.holdCont.addChild(this.holdGfx);
    // B2Bバッジ (holdの下)
    this.b2bBadgeCont=new PIXI.Container();
    this.b2bBadgeCont.x=this.mainBX-90;
    this.b2bBadgeCont.y=this.mainBY+sOffY+90;
    this.root.addChild(this.b2bBadgeCont);
    // 相手盤面より前面に表示する（buildOpponentBoards後に再度addChildされる）
    this.b2bBadgeBg=new PIXI.Graphics();this.b2bBadgeCont.addChild(this.b2bBadgeBg);
    // 12個の点で構成する星形の枠線（回転する）
    this.b2bBadgeDots=new PIXI.Graphics();
    this.b2bBadgeDots.x=28;this.b2bBadgeDots.y=28;
    this.b2bBadgeCont.addChild(this.b2bBadgeDots);
    this.b2bBadgeLbl=new PIXI.Text('B2B',new PIXI.TextStyle({fontFamily:'Share Tech Mono',fontSize:7,fill:0x888888,letterSpacing:2}));
    this.b2bBadgeLbl.anchor.set(0.5);this.b2bBadgeLbl.x=28;this.b2bBadgeLbl.y=7;
    this.b2bBadgeCont.addChild(this.b2bBadgeLbl);
    this.b2bBadgeNum=new PIXI.Text('',new PIXI.TextStyle({fontFamily:'Orbitron',fontSize:16,fill:0xffbe0b,fontWeight:'700'}));
    this.b2bBadgeNum.anchor.set(0.5);this.b2bBadgeNum.x=28;this.b2bBadgeNum.y=30;
    this.b2bBadgeCont.addChild(this.b2bBadgeNum);
    // Warlock: 7セグメント数字（光る・B2B貯まる毎に±10°傾く・一桁毎）
    this._b2b7segCont=new PIXI.Container();
    this._b2b7segCont.x=28;this._b2b7segCont.y=30;
    this.b2bBadgeCont.addChild(this._b2b7segCont);
    this._b2b7segCache='';
    // Warlock: バッジ周りの角丸正方形パーティクル
    this._b2bSparkCont=new PIXI.Container();
    this.b2bBadgeCont.addChild(this._b2bSparkCont);
    this._b2bSparks=[];
    this._b2bSparkAcc=0;
    // グリッチノイズ用PixiCanvasテクスチャ
    this._b2bGlitchCtx=null;this._b2bGlitchTex=null;this._b2bGlitchSpr=null;
    try{
      this._b2bGlitchCanvas=document.createElement('canvas');
      this._b2bGlitchCanvas.width=60;this._b2bGlitchCanvas.height=60;
      this._b2bGlitchCtx=this._b2bGlitchCanvas.getContext('2d');
      const base=new PIXI.BaseTexture(this._b2bGlitchCanvas);
      this._b2bGlitchTex=new PIXI.Texture(base);
      this._b2bGlitchSpr=new PIXI.Sprite(this._b2bGlitchTex);
      this._b2bGlitchSpr.alpha=0;
      try{this._b2bGlitchSpr.blendMode=PIXI.BLEND_MODES.ADD;}catch(e2){}
      this.b2bBadgeCont.addChild(this._b2bGlitchSpr);
    }catch(e){console.warn('[b2b glitch] canvas init failed:',e);this._b2bGlitchSpr=null;this._b2bGlitchTex=null;this._b2bGlitchCtx=null;}
    this._b2bPunching=false;this._b2bPunchTime=0;this._b2bGlitchTime=0;this._b2bBadgeColor=0xffbe0b;
    this._b2bNoiseTimer=0;
    this._b2bBadgeDotRot=0;
    this._b2bBreakPop=null;
    this.b2bBadgeCont.visible=false;
    // 前回消去ライン数 (AllSpin / Warlock MOD使用時のみ常時表示)
    this.lastClearCont=new PIXI.Container();
    this.lastClearCont.x=this.mainBX-90;
    this.lastClearCont.y=this.mainBY+sOffY+152;
    this.root.addChild(this.lastClearCont);
    this.lastClearLbl=new PIXI.Text('前回',new PIXI.TextStyle({fontFamily:'Share Tech Mono',fontSize:9,fill:0x8899aa,letterSpacing:2}));
    this.lastClearLbl.y=0;this.lastClearCont.addChild(this.lastClearLbl);
    this.lastClearNum=new PIXI.Text('-',new PIXI.TextStyle({fontFamily:'Orbitron',fontSize:22,fill:0xffffff,fontWeight:'700'}));
    this.lastClearNum.y=12;this.lastClearCont.addChild(this.lastClearNum);
    let _lcMod='none';
    try{ _lcMod=(typeof playerMods!=='undefined'&&playerMods[myId])||'none'; }catch(e){}
    this._lastClearMod=(_lcMod==='allspin'||_lcMod==='warlock');
    this.lastClearCont.visible=this._lastClearMod;
    const n=Object.assign(new PIXI.Text((this.myPlayer?this.myPlayer.name:'').toUpperCase(),new PIXI.TextStyle({fontFamily:'Share Tech Mono',fontSize:Math.round(12*fsc),fill:0x00f5ff,letterSpacing:3})),{x:this.mainBX,y:this.mainBY-22});
    this.root.addChild(n);
    this.elapsedText=Object.assign(new PIXI.Text('0:00',new PIXI.TextStyle({fontFamily:'Share Tech Mono',fontSize:Math.round(11*fsc),fill:0x888888,letterSpacing:2})),{x:this.mainBX+BOARD_W*sc+4,y:this.mainBY-22});
    this.root.addChild(this.elapsedText);

    // ★ モード別背景オーバーレイテキスト（40ライン残り数 / Blitz残り時間）
    // ボードの boardCont に乗せるので常に正面に出るが、alpha低くして目立たなくする
    const overlayFontSize = Math.round(BOARD_W * 0.55);
    this._modeOverlayText = new PIXI.Text('', new PIXI.TextStyle({
      fontFamily: 'Orbitron, sans-serif',
      fontSize: overlayFontSize,
      fill: '#ffffff44',
      fontWeight: '900',
      align: 'center',
    }));
    this._modeOverlayText.anchor.set(0.5);
    this._modeOverlayText.x = BOARD_W / 2;
    this._modeOverlayText.y = BOARD_H / 2;
    this._modeOverlayText.alpha = 1.0;
    this._modeOverlayText.visible = false;
    // boardGfxより手前、currentGfxより後ろに挿入（背景の次）
    this.boardCont.addChildAt(this._modeOverlayText, 2);

    this._modeOverlaySubText = new PIXI.Text('', new PIXI.TextStyle({
      fontFamily: 'Share Tech Mono, monospace',
      fontSize: Math.round(18 * sc),
      fill: '#ffffff33',
      align: 'center',
    }));
    this._modeOverlaySubText.anchor.set(0.5);
    this._modeOverlaySubText.x = BOARD_W / 2;
    this._modeOverlaySubText.y = BOARD_H / 2 + Math.round(BOARD_W * 0.55 * 0.6);
    this._modeOverlaySubText.visible = false;
    this.boardCont.addChildAt(this._modeOverlaySubText, 3);
  }

  _cellTexture(size,type,alpha){
    const key=size+'|'+type+'|'+alpha;
    if(!this._cellTexCache)this._cellTexCache=new Map();
    const cached=this._cellTexCache.get(key);
    if(cached)return cached;
    const s=size-1;
    const w=Math.max(1,s-1),h=w;
    const color=PIECE_COLORS[type]||0x334455;
    const cv=document.createElement('canvas');
    cv.width=w;cv.height=h;
    const ctx=cv.getContext('2d');
    const hex='#'+((color>>>0)&0xffffff).toString(16).padStart(6,'0');
    ctx.clearRect(0,0,w,h);
    ctx.globalAlpha=alpha;
    ctx.fillStyle=hex;ctx.fillRect(0,0,w,h);
    ctx.globalAlpha=alpha*0.35;ctx.fillStyle='#ffffff';
    ctx.fillRect(0,0,w,3);ctx.fillRect(0,0,3,h);
    ctx.globalAlpha=alpha*0.4;ctx.fillStyle='#000000';
    ctx.fillRect(0,h-2,w,2);ctx.fillRect(w-2,0,2,h);
    const tex=PIXI.Texture.from(cv);
    try{tex.baseTexture.scaleMode=PIXI.SCALE_MODES.NEAREST;}catch(e){}
    this._cellTexCache.set(key,tex);
    return tex;
  }

  drawCell(gfx,x,y,size,type,alpha=1,lockFlash=0){
    if(alpha>0){
      const color=PIECE_COLORS[type]||0x334455,s=size-1;
      let m=this._cellTexMatrix;
      if(!m)m=this._cellTexMatrix=new PIXI.Matrix();
      m.a=1;m.b=0;m.c=0;m.d=1;m.tx=x+1;m.ty=y+1;
      gfx.beginTextureFill({texture:this._cellTexture(size,type,alpha),matrix:m});
      gfx.drawRect(x+1,y+1,s-1,s-1);
      gfx.endFill();
      if(settings.quality!=='low'&&settings.quality!=='minimum'){gfx.lineStyle(1,color,alpha*0.45);gfx.drawRect(x+1,y+1,s-1,s-1);gfx.lineStyle(0);}
      if(lockFlash>0){gfx.beginFill(0xffffff,alpha*lockFlash*0.55);gfx.drawRect(x+1,y+1,s-1,s-1);gfx.endFill();}
    }
  }

  drawBombHole(gfx,x,y,size){
    const s=size-2;
    gfx.beginFill(0xff4400,0.4);
    gfx.drawRect(x+1,y+1,s-1,s-1);
    gfx.endFill();
    gfx.beginFill(0xffaa00,0.6);
    const ins=Math.floor(size*0.22);
    gfx.drawRect(x+ins,y+ins,size-2*ins-1,size-2*ins-1);
    gfx.endFill();
    gfx.beginFill(0xffffff,0.5);
    gfx.drawRect(x+size/2-1,y+size/2-1,3,3);
    gfx.endFill();
    gfx.lineStyle(1,0xff6600,0.5);
    gfx.drawRect(x+1,y+1,s-1,s-1);
    gfx.lineStyle(0);
  }

  drawBoard(force){
    // 軽量化: 盤面ハッシュが変わったときだけ再描画（update側で判定）。耐久ブロック脈動は別レイヤー(_pulseGfx)
    const g=this.boardGfx;g.clear();
    if(!this._pulseGfx){this._pulseGfx=new PIXI.Graphics();this.boardCont.addChildAt(this._pulseGfx,Math.max(0,this.boardCont.getChildIndex(this.boardGfx)+1));}
    const dg=this._pulseGfx;dg.clear();
    this._durableHad=undefined;
    const cols=getGameCols();
    const now=performance.now();
    const pulse=0.5+0.5*Math.sin(now*0.003);
    const durableColors1=[0xcc2266,0xbb2277,0xaa2288,0x992299,0x8822aa,0x772299,0x6633aa,0x5544bb,0x4433cc,0x3322dd];
    const durableColors2=[0xaa2288,0x992299,0x8822aa,0x772299,0xcc2266,0xbb2277,0x5544bb,0x4455cc,0x3344dd,0x2233ee];
    // リバウンドMOD時のみ、一番上のゴミ段より下のゴミを段階的に透明にする
    let _topGarbageRow=-1;
    let _topSolidRow=ROWS+HIDDEN;
    for(let r=0;r<ROWS+HIDDEN;r++){
      const rr=this.gs.board[r];
      if(!rr)continue;
      const _any=rr.some(c=>c);
      if(_any&&_topSolidRow===ROWS+HIDDEN)_topSolidRow=r;
      if(_topGarbageRow<0&&rr.some(c=>c==='G'||c==='R'))_topGarbageRow=r;
      if(_topSolidRow<ROWS+HIDDEN&&_topGarbageRow>=0)break;
    }
    this._cachedTopRow=_topSolidRow;
    const _gbRebound=myHasMod('rebound');
    const garbAlpha=(rr)=>{
      if(!_gbRebound) return 1;
      if(_topGarbageRow<0) return 1;
      const d=rr-_topGarbageRow;
      if(d<=0) return 1;
      if(d===1) return 0.75;
      if(d===2) return 0.5;
      if(d===3) return 0.25;
      return 0;
    };
    const _exile=myHasMod('exile');
    let _garbageRowsSeen=0; // exile: 上から数えたゴミ行
    for(let r=0;r<ROWS+HIDDEN;r++){
      const row=this.gs.board[r];
      const isGarbageRow=row&&row.some(c=>c==='G'||c==='R');
      const _garbVisible=isGarbageRow&&(!_exile||_garbageRowsSeen<_exileVisibleGarbageRows);
      if(isGarbageRow)_garbageRowsSeen++;
      for(let c=0;c<cols;c++){
        const v=row[c];
        if(!v){
          if(bombMode&&isGarbageRow)this.drawBombHole(g,c*CELL,(r-HIDDEN)*CELL,CELL);
          continue;
        }
        if(_exile&&(!isGarbageRow||!_garbVisible)){
          // exile: 設置ブロックと上3段以外のゴミは描画しない
          continue;
        }
        const dy=(r-HIDDEN)*CELL;
        if(typeof v==='number'&&v>=1&&v<=10){
          const c1=durableColors1[v-1],c2=durableColors2[v-1];
          const r1=(c1>>16)&0xff,g1=(c1>>8)&0xff,b1=c1&0xff;
          const r2=(c2>>16)&0xff,g2=(c2>>8)&0xff,b2=c2&0xff;
          const r3=Math.floor(r1+(r2-r1)*pulse);
          const g3=Math.floor(g1+(g2-g1)*pulse);
          const b3=Math.floor(b1+(b2-b1)*pulse);
          const col=(r3<<16)|(g3<<8)|b3;
          const sz=CELL-1;
          dg.beginFill(col,1);dg.drawRect(c*CELL+1,dy+1,sz-1,sz-1);dg.endFill();
          dg.beginFill(0xffffff,0.35);dg.drawRect(c*CELL+1,dy+1,sz-1,3);dg.drawRect(c*CELL+1,dy+1,3,sz-1);dg.endFill();
          dg.beginFill(0x000000,0.4);dg.drawRect(c*CELL+1,dy+sz-2,sz-1,2);dg.drawRect(c*CELL+sz-2,dy+1,2,sz-1);dg.endFill();
          if(settings.quality!=='low'&&settings.quality!=='minimum'){dg.lineStyle(1,col,0.45);dg.drawRect(c*CELL+1,dy+1,sz-1,sz-1);dg.lineStyle(0);}
        } else if(v==='G'){
          this.drawCell(g,c*CELL,dy,CELL,'G',garbAlpha(r));
        } else if(v==='R'){
          // Rock MOD: 藍(上)→紺(下) グラデーション
          const t=Math.max(0,Math.min(1,(r-HIDDEN)/(ROWS-1)));
          const topC=0x4f9fff,botC=0x0a1a4a;
          const rr=Math.floor(((topC>>16)&0xff)+(((botC>>16)&0xff)-((topC>>16)&0xff))*t);
          const gg=Math.floor(((topC>>8)&0xff)+(((botC>>8)&0xff)-((topC>>8)&0xff))*t);
          const bb=Math.floor((topC&0xff)+((botC&0xff)-(topC&0xff))*t);
          const col=(rr<<16)|(gg<<8)|bb;
          const ga=garbAlpha(r);
          const sz=CELL-1;
          g.beginFill(col,ga);g.drawRect(c*CELL+1,dy+1,sz-1,sz-1);g.endFill();
          g.beginFill(0xffffff,0.35*ga);g.drawRect(c*CELL+1,dy+1,sz-1,3);g.drawRect(c*CELL+1,dy+1,3,sz-1);g.endFill();
          g.beginFill(0x000000,0.4*ga);g.drawRect(c*CELL+1,dy+1,sz-1,2);g.drawRect(c*CELL+sz-2,dy+1,2,sz-1);g.endFill();
          if(settings.quality!=='low'&&settings.quality!=='minimum'){g.lineStyle(1,col,0.45*ga);g.drawRect(c*CELL+1,dy+1,sz-1,sz-1);g.lineStyle(0);}
        } else {
          this.drawCell(g,c*CELL,dy,CELL,v,1);
        }
      }
    }
    // ── MOD: サイコロ ── 消去されたブロックの残像（ランダムな透明度、左から順に飛び散りながら消去）
    if(this.gs._diceEffectBlocks && this.gs._diceEffectBlocks.length > 0){
      const startTime = this.gs._diceFreezeStart;
      const duration = DICE_FREEZE_MS;
      const now = performance.now();
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const cols = getGameCols();
      
      for(const b of this.gs._diceEffectBlocks){
        const colThreshold = b.c / cols;
        if(progress < colThreshold) {
          // 経過時間に応じた飛び散りオフセット
          const tFrac = progress / Math.max(0.01, colThreshold);
          const offsetX = (b.vx || 0) * (tFrac * 15);
          const offsetY = (b.vy || 0) * (tFrac * 15) + (tFrac * tFrac * 4); // 軽い重力落下
          const currentAlpha = (b.alpha !== undefined ? b.alpha : 0.4) * (1 - progress);
          
          const dx = b.c * CELL + offsetX;
          const dy = (b.r - HIDDEN) * CELL + offsetY;
          g.beginFill(0xffffff, Math.max(0, currentAlpha));
          g.drawRect(dx + 1, dy + 1, CELL - 2, CELL - 2);
          g.endFill();
        }
      }
      if(progress >= 1) this.gs._diceEffectBlocks = [];
    }

    // 耐久ゴミカウンター表示（各行の中央ブロックだけに表示）
    {
      const _dl=this._durableLayer;if(!_dl)return;
      const _dt=this._durableTexts;
      let _idx=0;
      for(let r=0;r<ROWS+HIDDEN;r++){
        const row=this.gs.board[r];if(!row)continue;
        // この行の耐久ゴミ範囲を検出
        let minC=-1,maxC=-1,durVal=0;
        for(let c=0;c<cols;c++){
          const v=row[c];
          if(typeof v==='number'&&v>=1&&v<=10){
            if(minC===-1)minC=c;
            maxC=c;
            durVal=v;
          }
        }
        if(minC===-1)continue;
        // 中央列にだけカウンター表示
        const centerC=Math.floor((minC+maxC)/2);
        const dy=(r-HIDDEN)*CELL;
        let t;
        if(_idx<_dt.length){
          t=_dt[_idx];t.text=durVal+'';t.visible=true;
        }else{
          t=new PIXI.Text(durVal+'',{fontFamily:'Arial Black',fontSize:10,fill:0xffffff,stroke:0x000000,strokeThickness:2,fontWeight:'900'});
          t.anchor.set(0.5,0.5);_dl.addChild(t);_dt.push(t);
        }
        t.x=centerC*CELL+CELL/2;t.y=dy+CELL/2;
        _idx++;
      }
      for(let i=_idx;i<_dt.length;i++)_dt[i].visible=false;
    }
    
    // Danger Warning: 10ライン以上でおじゃまが迫っている場合
    const totalLines = (this.gs.garbageQueue || []).reduce((s, g2) => s + g2.lines, 0);
    // Bad Hole MOD: blightモード（ゴミ消去後の次の攻撃2倍）→ 白枠で通知
    if(myHasMod('badhole')&&_badholeNextAtk2x){
      const wpulse=0.6+0.4*Math.abs(Math.sin(now*0.008));
      this.boardBorder.tint=0xffffff;
      this.boardBorder.alpha=wpulse;

    } else if(totalLines >= 10){
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.01);
      this.boardBorder.tint=0xff006e;
      this.boardBorder.alpha=0.4 + 0.6 * pulse;

    } else {
      this.boardBorder.tint=0x00f5ff;
      this.boardBorder.alpha=0.8;

    }
    // Last Stand MOD: ゴミの穴位置を常に矢印表示（windupとは無関係）。
    // 一番近いゴミの穴=濃い矢印 / その次に来るゴミの穴=薄い矢印（予測位置）
    if(myHasMod('laststand')){
      const gc=getGameCols();
      const by=ROWS*CELL;
      const nowT=performance.now();
      const drawArrow=(hc,alpha)=>{
        if(hc===null||hc===undefined||hc<0)return;
        const ax=Math.min(Math.max(hc,0),gc-1)*CELL+CELL/2;
        g.beginFill(0xffee00,alpha);
        g.moveTo(ax-8,by+20);g.lineTo(ax+8,by+20);g.lineTo(ax,by+3);
        g.closePath();g.endFill();
        g.lineStyle(1,0x000000,0.4*alpha);
        g.moveTo(ax-8,by+20);g.lineTo(ax,by+3);g.lineTo(ax+8,by+20);
        g.lineStyle(0);
      };
      const q=(this.gs.garbageQueue||[]).slice().sort((a,b)=>(a.readyAt||0)-(b.readyAt||0));
      let h1=null,h2=null;
      for(const x of q){
        if(x.holeCol!==undefined&&x.holeCol!==null&&x.holeCol>=0){
          if(h1===null)h1=x.holeCol;
          else if(h2===null){h2=x.holeCol;break;}
        }
      }
      // キューに無い場合はwindup警告の穴位置（まだキューに入っていないゴミ）
      if(h1===null&&(typeof qpWarnHoleCol!=='undefined')&&qpWarnHoleCol>=0&&(typeof qpWarnUntil!=='undefined')&&nowT<qpWarnUntil)h1=qpWarnHoleCol;
      const pulse=0.45+0.45*Math.abs(Math.sin(nowT*0.006));
      drawArrow(h1,pulse);
      drawArrow(h2,0.22);
    }
    // 危険時: 次のミノのスポーン位置に赤バツ（専用Graphics: boardBorderは静的rectのため）
    if(totalLines>=10&&this.gs.nextQueue&&this.gs.nextQueue.length>0){
if(!this._spawnXGfx){this._spawnXGfx=new PIXI.Graphics();this.boardCont.addChild(this._spawnXGfx);}
this._spawnXGfx.visible=true;
      const _ne=this.gs.nextQueue[0];const _nt=_ne.type||_ne;
      const _ns=PIECE_SHAPES[_nt]&&PIECE_SHAPES[_nt][0];
      if(_ns){
        const _sx=Math.floor((getGameCols()-_ns[0].length)/2);
        const _now2=performance.now();
        const _ig=(this.gs.garbageQueue||[]).filter(q=>q.readyAt<=_now2+200).reduce((s,q)=>s+q.lines,0);
        const _sy=SPAWN_Y-Math.min(_ig,8);
        const _pulse2=0.5+0.5*Math.sin(performance.now()*0.015);
        const _xg=this._spawnXGfx;_xg.clear();
_xg.lineStyle(1.5,0xff006e,0.5+0.4*_pulse2);
        for(let _r=0;_r<_ns.length;_r++)for(let _c=0;_c<_ns[_r].length;_c++){
          if(!_ns[_r][_c])continue;
          const _dr=_sy+_r-HIDDEN;if(_dr<0)continue;
          const _px=(_sx+_c)*CELL+4,_py=_dr*CELL+4,_m=CELL-8;
          _xg.moveTo(_px,_py);_xg.lineTo(_px+_m,_py+_m);
          _xg.moveTo(_px+_m,_py);_xg.lineTo(_px,_py+_m);
        }
        _xg.lineStyle(0);
      }
    } else if(this._spawnXGfx&&this._spawnXGfx.visible){this._spawnXGfx.visible=false;this._spawnXGfx.clear();}
  }

  drawGhost(){
    const g=this.ghostGfx;g.clear();const gs=this.gs;if(!gs.current)return;
    const gy=gs.ghostY();
    if(gy===gs.current.y)return;
    const shape=gs._getShapeForPiece(gs.current);
    let maxDr=-Infinity;
    for(let r=0;r<shape.length;r++)for(let c=0;c<shape[r].length;c++){
      if(!shape[r][c])continue;
      const dr=gy+r-HIDDEN;
      if(dr>maxDr)maxDr=dr;
    }
    const yOff=maxDr<0?-maxDr*CELL:0;
    const pieceColor=PIECE_COLORS[gs.current.type]||0xffffff;
    const fillAlpha=0.22;
    const lineAlpha=0.90;
    const lineWidth=2.5;
    for(let r=0;r<shape.length;r++)for(let c=0;c<shape[r].length;c++){
      if(!shape[r][c])continue;
      const dr=gy+r-HIDDEN;
      const cx=(gs.current.x+c)*CELL,cy=dr*CELL+yOff,s=CELL-1;
      // Fill with piece color (semi-transparent)
      g.lineStyle(0);
      g.beginFill(pieceColor,fillAlpha);
      g.drawRect(cx+1,cy+1,s-1,s-1);
      g.endFill();
      // Bright outline with piece color
      g.lineStyle(lineWidth,pieceColor,lineAlpha);
      g.drawRect(cx+1,cy+1,s-1,s-1);
      g.lineStyle(0);
      // Inner highlight line (top + left) for 3D feel
      g.lineStyle(1,0xffffff,0.45);
      g.moveTo(cx+2,cy+s);g.lineTo(cx+2,cy+2);g.lineTo(cx+s,cy+2);
      g.lineStyle(0);
    }
  }

  drawCurrent(lfPre){
    const g=this.currentGfx;g.clear();const gs=this.gs;if(!gs.current)return;
    let lockFlash=0;
    if(lfPre!==undefined)lockFlash=lfPre;
    else if(gs.lockTimer&&gs.lockStartTime!=null){
      const elapsed=performance.now()-gs.lockStartTime;
      const dd=gs._lockDelayActual||gs.lockDelay;
      lockFlash=Math.max(0,1-(elapsed/dd));
    }
    const shape=gs._getShapeForPiece(gs.current);
    let maxDr=-Infinity;
    for(let r=0;r<shape.length;r++)for(let c=0;c<shape[r].length;c++){
      if(!shape[r][c])continue;
      const dr=gs.current.y+r-HIDDEN;
      if(dr>maxDr)maxDr=dr;
    }
    const yOff=Math.max(0,-maxDr-2)*CELL;
    for(let r=0;r<shape.length;r++)for(let c=0;c<shape[r].length;c++){
      if(!shape[r][c])continue;const dr=gs.current.y+r-HIDDEN;
      this.drawCell(g,(gs.current.x+c)*CELL,dr*CELL+yOff,CELL,gs.current.type,dr<0?0.75:1,lockFlash);
    }
  }

  drawNextPieces(){
    const mc=14;
    this.nextGfx.forEach((gfx,i)=>{
      gfx.clear();
      const entry=this.gs.nextQueue[i];if(!entry)return;
      const type=entry.fakeType||entry.type||entry; // Helmet: 偽表示 / support old string format
      const customShape=entry.fakeType?null:(entry.customShape||null);
      const shape=customShape||PIECE_SHAPES[type][0];
      const a=i===0?1:Math.max(0.3,0.85-i*0.15);
      for(let r=0;r<shape.length;r++)for(let c=0;c<shape[r].length;c++)if(shape[r][c])this.drawCell(gfx,c*mc,r*mc,mc,type,a);
    });
  }

  drawHold(){
    const g=this.holdGfx;g.clear();
    const type=this.gs.holdPiece;if(!type)return;
    const customShape=this.gs.holdCustomShape||null;
    const mc=14,shape=customShape||PIECE_SHAPES[type][0],a=this.gs.holdUsed?0.3:1;
    for(let r=0;r<shape.length;r++)for(let c=0;c<shape[r].length;c++)if(shape[r][c])this.drawCell(g,c*mc,r*mc,mc,type,a);
  }

  drawOpponentBoard(pid){
    const d=this.opBoardData[pid];if(!d||d.dead)return;
    const g=d.boardGfx;const cell=d.cell;
    const {boardW:oBW,boardH:oBH,showAbove}=d;
    
    // Stats update (値が変わった時だけ再設定)
    if(d.ppsTxt){const _pv=(d.pps||0).toFixed(2)+' PPS';if(d.ppsTxt._c!==_pv){d.ppsTxt._c=_pv;d.ppsTxt.text=_pv;}}
    if(d.apmTxt){const _pv=Math.round(d.apm||0)+' APM';if(d.apmTxt._c!==_pv){d.apmTxt._c=_pv;d.apmTxt.text=_pv;}}
    if(d.vsTxt){const _pv=Math.round(d.vs||0)+' VS';if(d.vsTxt._c!==_pv){d.vsTxt._c=_pv;d.vsTxt.text=_pv;}}

    // Opponent Garbage Meter & Danger Warning (handled by drawOpponentGarbageMeter)
    const opTotalLines = d.garbageLines || 0;

    // ── 差分描画: 盤面/現在ピース/ゴミ量に変化があったフレームだけ盤面を再描画 ──
    // （毎フレーム clear+全セル再描画を廃止。badge/シェイク等の毎フレーム処理はこの外）
    const _cp=d.currentPiece;
    const _pieceSig=_cp?(Math.round(_cp.x)+'|'+Math.round(_cp.y)+'|'+((((_cp.rotation||0)%4)+4)%4)+'|'+_cp.type+'|'+(_cp.customShape?'c':'')):'';
    const _sigChg=!d._sigInit
      ||d.board!==d._sigB
      ||d._puyoBoard!==d._sigPB
      ||d._puyoCurrent!==d._sigPC
      ||_pieceSig!==d._sigP
      ||(d.garbageLines||0)!==(d._sigG||0);
    if(_sigChg){
      d._sigInit=true;d._sigB=d.board;d._sigPB=d._puyoBoard;d._sigPC=d._puyoCurrent;d._sigP=_pieceSig;d._sigG=d.garbageLines||0;
      g.clear();
    if(!d.board){g.beginFill(0x000010,0.5);g.drawRect(0,0,oBW,oBH);g.endFill();}
    else if(d._isPuyo && d._puyoBoard){
      // Puyo opponent: render as circles on the tetris opponent slot
      const pulse=0.4+0.6*(0.5+0.5*Math.sin(performance.now()*0.004));
      const borderCol=0xcc44ff;
      g.lineStyle(2,borderCol,0.3+0.4*pulse); g.drawRect(0,0,oBW,oBH); g.lineStyle(0);
      // Puyo label
      g.beginFill(0xcc44ff,0.15); g.drawRoundedRect(0,0,oBW,Math.floor(oBH*0.08),2); g.endFill();
      const pBoard=d._puyoBoard;
      // Scale puyo 6 cols into tetris oBW (fill width)
      const pCell=Math.min(oBW/6, oBH/12);
      const pOffX=(oBW-6*pCell)/2;
      const pOffY=(oBH-12*pCell)/2;
      for(let r=1;r<13;r++){
        const row=pBoard[r]; if(!row)continue;
        for(let c=0;c<6;c++){
          const v=row[c]; if(!v)continue;
          const px=pOffX+c*pCell+pCell/2;
          const py=pOffY+(r-1)*pCell+pCell/2;
          const col=PUYO_COLOR_HEX[v]||0x888888;
          const rad=pCell*0.42;
          // shadow
          g.beginFill(0x000000,0.18); g.drawCircle(px+1,py+1,rad); g.endFill();
          // body
          g.beginFill(col,0.95); g.drawCircle(px,py,rad); g.endFill();
          // dark bottom
          g.beginFill(PUYO_COLOR_DARK[v]||0x444444,0.45); g.drawCircle(px,py+rad*0.18,rad*0.85); g.endFill();
          // highlight
          g.beginFill(0xffffff,0.5); g.drawCircle(px-rad*0.3,py-rad*0.32,rad*0.36); g.endFill();
          g.lineStyle(1,0xffffff,0.5); g.drawCircle(px,py,rad); g.lineStyle(0);
        }
      }
      // カレントペア表示
      if(d._puyoCurrent){
        const cur=d._puyoCurrent;
        const[dr2,dc2]=PUYO_SAT[cur.rotation??0];
        const sr2=cur.pivotR+dr2, sc2=cur.pivotC+dc2;
        const drawCur=(r,c,col)=>{
          if(r<1||r>12)return;
          const px=pOffX+c*pCell+pCell/2, py=pOffY+(r-1)*pCell+pCell/2;
          const rad=pCell*0.42;
          g.beginFill(PUYO_COLOR_HEX[col]||0x888888,0.8); g.drawCircle(px,py,rad); g.endFill();
          g.beginFill(0xffffff,0.4); g.drawCircle(px-rad*0.3,py-rad*0.32,rad*0.35); g.endFill();
        };
        drawCur(cur.pivotR,cur.pivotC,cur.colors?.[0]??1);
        drawCur(sr2,sc2,cur.colors?.[1]??2);
      }
      // Puyo 連鎖・コンボ表示（boardGfxに描画）
      let puyoInfo='';
      if(d._puyoChain!==undefined&&d._puyoChain>=2) puyoInfo+=`${d._puyoChain}連鎖`;
      if(d._puyoCombo!==undefined&&d._puyoCombo>=2) puyoInfo+=(puyoInfo?' ':'')+`${d._puyoCombo}COMBO`;
      if(puyoInfo){
        g.lineStyle(0);
        g.beginFill(0x000000,0.6);
        g.drawRoundedRect(oBW/2-60,-2,120,18,4);
        g.endFill();
        // canvas は PIXI.Texture.from() のソースとしてのみ使い、DOM には append しない。
        // 旧実装は body に未登録の canvas を removeChild しており、例外で描画ループ全体が
        // 停止していた（puyo 相手が chain>=2 になった瞬間 = 着手した瞬間 に発生）。
        if(!d._puyoInfoSpr||puyoInfo!==d._prevPuyoInfo){
          const tCanvas=document.createElement('canvas');
          tCanvas.width=120; tCanvas.height=18;
          const tCtx=tCanvas.getContext('2d');
          tCtx.font='bold 14px Orbitron,sans-serif';
          tCtx.strokeStyle='#000'; tCtx.lineWidth=3; tCtx.textAlign='center'; tCtx.textBaseline='middle';
          tCtx.strokeText(puyoInfo,60,9);
          tCtx.fillStyle='#ff0';
          tCtx.fillText(puyoInfo,60,9);
          const tex=PIXI.Texture.from(tCanvas);
          if(d._puyoInfoTex){ try{d._puyoInfoTex.destroy(true);}catch(e){} }
          d._puyoInfoTex=tex;
          if(!d._puyoInfoSpr){ d._puyoInfoSpr=new PIXI.Sprite(tex); d._puyoInfoSpr.anchor.set(0.5,0); d.cont.addChild(d._puyoInfoSpr); }
          else d._puyoInfoSpr.texture=tex;
          d._prevPuyoInfo=puyoInfo;
          d._puyoInfoTimer=0;
          d._puyoInfoSpr.scale.set(0.3);
          d._puyoInfoSpr.alpha=1;
        }
        d._puyoInfoSpr.visible=true;
        d._puyoInfoSpr.x=oBW/2; d._puyoInfoSpr.y=-2;
        // スケールアニメーション
        if(d._puyoInfoTimer!==undefined){
          d._puyoInfoTimer++;
          const t=d._puyoInfoTimer;
          if(t<10) d._puyoInfoSpr.scale.set(0.3+t/10*0.8);
          else if(t<35) d._puyoInfoSpr.scale.set(1+Math.sin((t-10)/25*Math.PI)*0.15);
          else if(t<65) d._puyoInfoSpr.alpha=1-(t-35)/30;
          else{ d._puyoInfoSpr.alpha=1; d._puyoInfoSpr.scale.set(1); delete d._puyoInfoTimer; }
        }
      }else if(d._puyoInfoSpr){
        d._puyoInfoSpr.visible=false;
        d._prevPuyoInfo='';
        if(d._puyoInfoTimer!==undefined) delete d._puyoInfoTimer;
      }
      // お邪魔ゲージ（相手が受け取る予定のお邪魔）
      if(opTotalLines>0){
        const gaugeW=Math.floor(oBH*0.04);
        const gaugeH=Math.min(opTotalLines/20,1)*(oBH-Math.floor(oBH*0.08));
        const gx=oBW-gaugeW-2;
        const gy=oBH-gaugeH;
        g.beginFill(0x111122,0.7); g.drawRect(gx,Math.floor(oBH*0.08),gaugeW,oBH-Math.floor(oBH*0.08)); g.endFill();
        const gCol=opTotalLines>=10?0xff006e:(opTotalLines>=5?0xffbe0b:0xcccccc);
        g.beginFill(gCol,0.85); g.drawRect(gx,gy,gaugeW,gaugeH); g.endFill();
        if(opTotalLines>=10){
          const gp=0.4+0.6*(0.5+0.5*Math.sin(performance.now()*0.008));
          g.lineStyle(1,0xff006e,gp); g.drawRect(gx,gy,gaugeW,gaugeH); g.lineStyle(0);
        }
      }
    }
    else{
      const offset=d.board.length>ROWS?HIDDEN:0;
      // Border
      const isBot=!!d.isBot;
      const borderCol=opTotalLines >= 10 ? 0xff006e : (isBot?0xffbe0b:0x00f5ff);
      const borderAlpha=opTotalLines >= 10 ? (0.4 + 0.6 * (0.5 + 0.5 * Math.sin(performance.now() * 0.01))) : (isBot?0.45:0.2);
      g.lineStyle(1.5, borderCol, borderAlpha);
      g.drawRect(0,0,oBW,oBH);
      g.lineStyle(0);

      for(let r=-showAbove;r<ROWS;r++){
        const row=d.board[r+offset];if(!row)continue;
        for(let c=0;c<getGameCols();c++){
          const v=row[c];if(!v)continue;
          const dy=(r+showAbove)*cell;
          this.drawCell(g,c*cell,dy,cell,v,r<0?0.4:1);
        }
      }
      // 相手のゴースト（ハードドロップ予測位置）
      if(d.currentPiece){
        const cp=d.currentPiece;
        const gShape=cp.customShape||PIECE_SHAPES[cp.type]?.[((cp.rotation%4)+4)%4];
        if(gShape){
          let gy=cp.y;
          const totalRows=d.board.length;
          const cols=getGameCols();
          ghostLoop:
          while(true){
            for(let r=0;r<gShape.length;r++)for(let c=0;c<gShape[r].length;c++){
              if(!gShape[r][c])continue;
              const ny=gy+r+1;
              const nx=cp.x+c;
              if(nx<0||nx>=cols||ny>=totalRows)break ghostLoop;
              if(ny>=0&&d.board[ny]&&d.board[ny][nx])break ghostLoop;
            }
            gy++;
          }
          if(gy!==cp.y){
            const ghostColor=PIECE_COLORS[cp.type]||0xffffff;
            for(let r=0;r<gShape.length;r++)for(let c=0;c<gShape[r].length;c++){
              if(!gShape[r][c])continue;
              const dr=gy+r-HIDDEN;
              const dy=(dr+showAbove)*cell;
              if(dy<-(cell*4)||dy>=oBH)continue;
              const cx=(cp.x+c)*cell,cy=dy,s=cell-1;
              g.lineStyle(0);
              g.beginFill(ghostColor,0.22);
              g.drawRect(cx+1,cy+1,s-1,s-1);
              g.endFill();
              const lw=Math.max(1,cell*0.08);
              g.lineStyle(lw,ghostColor,0.90);
              g.drawRect(cx+1,cy+1,s-1,s-1);
              g.lineStyle(0);
              g.lineStyle(1,0xffffff,0.45);
              g.moveTo(cx+2,cy+s);g.lineTo(cx+2,cy+2);g.lineTo(cx+s,cy+2);
              g.lineStyle(0);
            }
          }
        }
      }
      // 相手の現在操作中のミノ
      if(d.currentPiece){
        const cp=d.currentPiece;
        const shape=cp.customShape||PIECE_SHAPES[cp.type]?.[((cp.rotation%4)+4)%4];
        if(shape){
          for(let r=0;r<shape.length;r++)for(let c=0;c<shape[r].length;c++){
            if(!shape[r][c])continue;
            const dr=cp.y+r-HIDDEN;
            const dy=(dr+showAbove)*cell;
            if(dy<-(cell*4)||dy>=oBH)continue;
            this.drawCell(g,(Math.round(cp.x)+c)*cell,dy,cell,cp.type,dr<0?0.5:1);
          }
        }
      }
    }
    } // 差分描画ゲート終端
    // 相手NEXT（配列が変わった時のみ再描画）
    if(d.nextPieces&&d.nextGfx&&d._sigNext!==d.nextPieces){
      d._sigNext=d.nextPieces;
      const mc=8;
      d.nextGfx.forEach((ng,i)=>{
        ng.clear();
        const entry=d.nextPieces[i];if(!entry)return;
        const type=entry.type||entry;
        const customShape=entry.customShape||null;
        const shape=customShape||PIECE_SHAPES[type][0];
        const a=i===0?0.9:0.5;
        for(let r=0;r<shape.length;r++)for(let c=0;c<shape[r].length;c++)if(shape[r][c])this.drawCell(ng,c*mc,r*mc,mc,type,a);
      });
    }
    // 相手HOLD（変わった時のみ再描画）
    if(d.holdGfx&&d._sigHold!==d.holdPiece){
      d._sigHold=d.holdPiece;
      d.holdGfx.clear();
      if(d.holdPiece){
        const mc=8;
        const shape=PIECE_SHAPES[d.holdPiece]?.[0];
        if(shape){for(let r=0;r<shape.length;r++)for(let c=0;c<shape[r].length;c++)if(shape[r][c])this.drawCell(d.holdGfx,c*mc,r*mc,mc,d.holdPiece,0.8);}
      }
    }
    // 相手ボードのフラッシュエフェクト
    if(d.flashGfx&&d.flashAlpha>0){
      d.flashAlpha-=0.06;d.flashGfx.alpha=Math.max(0,d.flashAlpha);
    }
    // 相手ボードのREN表示
    if(d.renGfx&&d.ren>=2&&settings.quality!=='minimum'){
      // Animated border glow based on REN level
      const renColors=[0x00f5ff,0x06d6a0,0xffbe0b,0xff8c00,0xff3366,0xff00ff,0xcc44ff,0xffffff,0x00f5ff];
      const rc=renColors[Math.min(d.ren-2,renColors.length-1)];
      const pulse=0.4+0.3*Math.abs(Math.sin(performance.now()*0.006));
      const g2=d.boardGfx.parent;
      // Just tint the border using cont's child graphics already drawn (bg)
      // Draw glowing border on renGfx
      d.renGfx.clear();
      const lw=1+Math.min(d.ren*0.4,3);
      d.renGfx.lineStyle(lw,rc,pulse*Math.min(1,0.3+(d.ren-2)*0.1));
      d.renGfx.drawRect(0,0,d.boardW,d.boardH);
      d.renGfx.alpha=1;
    } else if(d.renGfx&&d.ren<2){
      d.renGfx.clear();d.renGfx.alpha=0;
    }
    // 相手B2B雷エフェクト更新
    if(d.lightGfx&&d.lightTimer>0&&settings.quality!=='low'&&settings.quality!=='minimum'){
      d.lightTimer-=16;
      const b2b=d.b2bCount||1;
      const lCol=b2b>=8?0x0088ff:b2b>=3?0x00ff88:0xffbe0b;
      d.lightGfx.clear();
      d.lightGfx.alpha=(0.5+0.4*Math.random())*Math.min(1,(d.lightTimer/40));
      const segs=4+Math.floor(b2b*1.2),amp=2+b2b*0.8,lw2=0.8+Math.min(b2b*0.3,1.8);
      d.lightGfx.lineStyle(lw2,lCol,0.9);
      this._drawZigzag(d.lightGfx,0,0,d.boardW,0,segs,amp,'h');
      this._drawZigzag(d.lightGfx,0,d.boardH,d.boardW,d.boardH,segs,amp,'h');
      this._drawZigzag(d.lightGfx,0,0,0,d.boardH,segs,amp,'v');
      this._drawZigzag(d.lightGfx,d.boardW,0,d.boardW,d.boardH,segs,amp,'v');
      if(d.lightTimer<=0){d.lightGfx.clear();d.lightGfx.alpha=0;}
    }
    // 相手B2Bカウント表示（自画面と同じ「B2B」バッジ・12点星・パンチ/グリッチ/解除ポップ）
    if(d.b2bBadge){
      const bc=d.b2bCount||0;
      const R=d.b2bBadge._R||28;
      const _nw=performance.now();
      const _bf=(d._b2bFxLast||_nw);d._b2bFxLast=_nw;
      const _dt=Math.min(_nw-_bf,50);
      if(bc>=1){
        // 自画面バッジと同じカラースケール（_b2bBarColor）・B2B1から表示
        const col=this._b2bBarColor(bc);
        const badgeScale=(1+Math.min(bc*0.06,0.5))*Math.pow(1.2,Math.floor(bc/10));
        d.b2bScale=badgeScale;
        d._b2bBadgeColor=col;
        // 毎フレームの new PIXI.TextStyle / drawBadgeGfx を廃止（bc・色が変わった時のみ更新）
        if(d._sigBc!==bc||d._sigCol!==col){
          d._sigBc=bc;d._sigCol=col;
          d.b2bTxt.text=`x${bc}`;
          if(!d._b2bTxtStyle)d._b2bTxtStyle=new PIXI.TextStyle({fontFamily:'Orbitron',fontSize:Math.round(R*0.57),fill:col,fontWeight:'700'});
          else{d._b2bTxtStyle.fontSize=Math.round(R*0.57);d._b2bTxtStyle.fill=col;}
          d.b2bTxt.style=d._b2bTxtStyle;
          this._drawBadgeGfx(d.b2bBadgeBg,d.b2bBadgeDots,col,0,R);
        }
        // 解除ポップ: 少し大きくなり→小さくなり→消える
        if(d._b2bBreakPop){
          d._b2bBreakPop.t+=_dt;
          const t=d._b2bBreakPop.t/420;
          if(t>=1){
            d._b2bBreakPop=null;d.b2bBadge.visible=false;d.b2bBadge.scale.set(1);
            d.b2bTxt.scale.set(1);d.b2bBadge.alpha=1;
          }else{
            const e=t<0.35?t/0.35:1-(t-0.35)/0.65;
            d.b2bBadge.scale.set(badgeScale*(1+e*0.35));
            d.b2bBadge.alpha=Math.max(0,1-t*t);
          }
        }else{
          d.b2bBadge.scale.set(badgeScale);
          if(d.b2bBadgeDots){
            // 12個の点で構成する星（枠線）を回転
            d._b2bBadgeDotRot=(d._b2bBadgeDotRot||0)+_dt*0.0018;
            d.b2bBadgeDots.rotation=d._b2bBadgeDotRot;
          }
          // 常時グリッチノイズ（B2Bが高いほど強く、自画面バッジと同じ間隔）
          if(d._b2bGlitchTex&&d._b2bNoiseTimer!==undefined){
            d._b2bNoiseTimer+=_dt;
            const noiseInterval=Math.max(30,120-bc*10);
            if(d._b2bNoiseTimer>=noiseInterval){
              d._b2bNoiseTimer=0;
              this._updateBotB2bGlitchNoise(d,bc);
            }
          }
        }
        // パンチ: 数字がスケールアップ→戻る
        if(d._b2bPunching){
          d._b2bPunchTime=(d._b2bPunchTime||0)+_dt;
          const pt=Math.min(d._b2bPunchTime/120,1);
          const psc= pt<0.4 ? 1+1.5*pt : 1+1.5*(1-pt)*0.67;
          d.b2bTxt.scale.set(Math.max(1,psc));
          if(pt>=1){d._b2bPunching=false;d.b2bTxt.scale.set(1);}
        }
        // グリッチ（パンチ時）
        if(d._b2bGlitchTime>0){
          d._b2bGlitchTime-=_dt;
          const intensity=Math.min(1,d._b2bGlitchTime/180);
          const jx=(Math.random()-0.5)*4*intensity;
          d.b2bTxt.x=R+jx;
          if(Math.random()<0.4)this._drawBadgeGfx(d.b2bBadgeBg,d.b2bBadgeDots,col,intensity,R);
          if(d._b2bGlitchTime<=0){d.b2bTxt.x=R;this._drawBadgeGfx(d.b2bBadgeBg,d.b2bBadgeDots,col,0,R);}
        }
        if(d.b2bBadgeLbl)d.b2bBadgeLbl.style.fill=col;
        d.b2bBadge.visible=true;
        // B2Bバッジ周囲に棒を継続放出（約5個/秒・自バッジと同じ演出・B2Bカラー）
        const _fxOPB=fxVal('opB2b');
        if(!d._b2bBreakPop&&_fxOPB>0&&settings.particles!=='off'&&settings.quality!=='minimum'&&!(typeof quickPlayMode!=='undefined'&&quickPlayMode&&d.isBot&&!d.isFeatured)){
          d._badgeBarAcc=(d._badgeBarAcc||0)+_dt*_fxOPB;
          if(d._badgeBarAcc>=200){
            d._badgeBarAcc-=200;
            try{
              // getBounds()を使わず、バッジ中心をcontのx/y/scale/rotationから直接計算（高速化）
              const _bsx=d.b2bBadge.scale.x||1,_bsy=d.b2bBadge.scale.y||1;
              const _lx=d.b2bBadge.x+R*_bsx,_ly=d.b2bBadge.y+R*_bsy;
              const _csx=d.cont.scale.x||1,_csy=d.cont.scale.y||1;
              const _px=_lx-(d.cont.pivot.x||0),_py=_ly-(d.cont.pivot.y||0);
              const _rot=d.cont.rotation||0,_cos=Math.cos(_rot),_sin=Math.sin(_rot);
              this._spawnB2bBar(col,false,{
                x:d.cont.x+_px*_csx*_cos-_py*_csy*_sin,
                y:d.cont.y+_px*_csx*_sin+_py*_csy*_cos
              });
            }catch(e){}
          }
        }
      }else{
        // B2B切れ: 表示中ならポップアニメーションで消す
        if(d.b2bBadge.visible&&!d._b2bBreakPop)d._b2bBreakPop={t:0};
        if(!d._b2bBreakPop)d.b2bBadge.visible=false;
        if(d._b2bGlitchSpr)d._b2bGlitchSpr.alpha=0;
      }
    }
    if(d.shakeX!==0||d.shakeY!==0){
      const _ss=(settings.shakeSpeed||100)/100;
      d._shakeT=(d._shakeT||0)+0.32*_ss;
      const sx=Math.sin(d._shakeT*1.15)*Math.abs(d.shakeX)*Math.sign(d.shakeX||1);
      d.shakeX*=0.9;
      if(Math.abs(d.shakeX)<0.15){d.shakeX=0;d._shakeT=0;}
      if(!d.gameOverTick){
        if(d.tilt===undefined)d.tilt=0;
        if(d.tiltTarget===undefined)d.tiltTarget=0;
        const csx=d.cont.scale.x||1,csy=d.cont.scale.y||1;
         d.tilt+=(d.tiltTarget-d.tilt)*0.025;
         d.cont.rotation=d.tilt;
        d.cont.pivot.set(oBW/2,oBH/2);
        d.cont.x=d.origX+(oBW/2)*csx+sx+(d.bounceX||0);
        if(d.sinkOffset===undefined)d.sinkOffset=0;
        d.sinkOffset*=0.92; if(d.sinkOffset<0.3)d.sinkOffset=0;
        d.cont.y=d.origY+(oBH/2)*csy+d.shakeY+d.sinkOffset+(d.bounceY||0);
        if(d.bounceX!==undefined){d.bounceX*=0.92;if(Math.abs(d.bounceX)<0.05)d.bounceX=0;}
        if(d.bounceY!==undefined){d.bounceY*=0.92;if(Math.abs(d.bounceY)<0.05)d.bounceY=0;}
      }
    } else if(!d.gameOverTick){
      if(d.tilt===undefined)d.tilt=0;
      if(d.tiltTarget===undefined)d.tiltTarget=0;
      d.tilt+=(d.tiltTarget-d.tilt)*0.025;
      const csx=d.cont.scale.x||1,csy=d.cont.scale.y||1;
      d.cont.pivot.set(oBW/2,oBH/2);
      d.cont.x=d.origX+(oBW/2)*csx+(d.bounceX||0);
      d.cont.y=d.origY+(oBH/2)*csy+(d.bounceY||0);
      if(d.bounceX!==undefined){d.bounceX*=0.92;if(Math.abs(d.bounceX)<0.05)d.bounceX=0;}
      if(d.bounceY!==undefined){d.bounceY*=0.92;if(Math.abs(d.bounceY)<0.05)d.bounceY=0;}
      if(Math.abs(d.tilt)<0.0005&&Math.abs(d.tiltTarget)<0.0005){
        d.tilt=0;d.cont.rotation=0;d.cont.pivot.set(0,0);
        d.cont.x=d.origX;d.cont.y=d.origY;
        d.bounceX=0;d.bounceY=0;
      }
    }
  }

  _drawDangerWarning(){
    // ゲームオーバーになりうるゴミが来ている場合に警告を表示
    if(!this.gs||!this.gs.garbageQueue)return;
    const now=performance.now();
    // 積み上がりの最高行（drawBoard時に更新された共有キャッシュを使用）
    let topRow=this._cachedTopRow;
    if(topRow===undefined){
      topRow=this.gs.board.length;
      for(let r=0;r<this.gs.board.length;r++){
        const row=this.gs.board[r];
        if(row&&row.some(c=>c)){topRow=r;break;}
      }
    }
    const stackHeight=this.gs.board.length-topRow;
    const available=this.gs.board.length-stackHeight; // 空き行数（概算）
    // readyGarbageキャッシュ: キュー内容が変わった時、または次の閾値到達時のみ再計算
    const q=this.gs.garbageQueue;
    let qsig='';
    for(let i=0;i<q.length;i++){qsig+=q[i].readyAt+':'+q[i].lines+',';}
    if(this._readyGarbageCacheKey!==qsig||now>=(this._readyGarbageNextAt||Infinity)){
      this._readyGarbageCache=q.filter(g=>g.readyAt<=now+500).reduce((a,b)=>a+b.lines,0);
      this._readyGarbageCacheKey=qsig;
      let nextAt=Infinity;
      for(let i=0;i<q.length;i++){
        const t=q[i].readyAt-500;
        if(t>now&&t<nextAt)nextAt=t;
      }
      this._readyGarbageNextAt=nextAt;
    }
    const readyGarbage=this._readyGarbageCache;
    // visible rowsより多い => 確実に死ぬ
    const visibleRows=20; // ROWS
    const willKill=readyGarbage>0&&(stackHeight+readyGarbage>=visibleRows);
    if(!this._warnEl){
      this._warnEl=document.createElement('div');
      this._warnEl.style.cssText='position:absolute;pointer-events:none;z-index:500;display:none;';
      // 三角の！マーク
      this._warnEl.innerHTML='<svg width="28" height="26" viewBox="0 0 28 26"><polygon points="14,2 26,24 2,24" fill="rgba(255,60,0,0.85)" stroke="#ff3300" stroke-width="1.5"/><text x="14" y="21" text-anchor="middle" font-size="14" font-weight="900" fill="white" font-family="sans-serif">!</text></svg>';
      // B2BバッジコンテナのDOMを探してその下に配置
      // PixiJSのcanvas containerに追加
      const pc=document.getElementById('pixi-container');
      if(pc)pc.style.position='relative';
      if(pc)pc.appendChild(this._warnEl);
    }
    if(willKill){
      // b2bBadgeCont の位置を参照して配置
      const sc=this._uiScale||1;
      const wx=this.mainBX-90;
      // b2bBadgeCont.y に相当する位置 (holdの下、b2bの下あたり)
      const wy=this.mainBY+(settings.uiLayout?.sideUiOffsetY||0)+130;
      // 矩形はリサイズ・レイアウト変更時のみ再計算（毎フレームの強制リフロー防止）
      const _layoutKey=(this.app.screen.width)+'x'+(this.app.screen.height)+'x'+(window.innerWidth)+'x'+(window.innerHeight);
      if(!this._warnRectCache||this._warnRectKey!==_layoutKey){
        const canvas=this.app.view;
        const rect=canvas.getBoundingClientRect();
        const ratioX=rect.width/this.app.screen.width;
        const ratioY=rect.height/this.app.screen.height;
        const pc=document.getElementById('pixi-container');
        const pcRect=pc?pc.getBoundingClientRect():{left:0,top:0};
        this._warnRectCache={ratioX,ratioY,dl:rect.left-pcRect.left,dt:rect.top-pcRect.top};
        this._warnRectKey=_layoutKey;
      }
      const _rc=this._warnRectCache;
      const sx=_rc.dl+wx*_rc.ratioX;
      const sy=_rc.dt+wy*_rc.ratioY;
      this._warnEl.style.left=Math.round(sx)+'px';
      this._warnEl.style.top=Math.round(sy)+'px';
      this._warnEl.style.display='block';
      // 点滅
      const pulse=0.5+0.5*Math.abs(Math.sin(performance.now()*0.006));
      this._warnEl.style.opacity=String(0.6+0.4*pulse);
    } else {
      this._warnEl.style.display='none';
    }
  }


  // 相手・BotのゴミゲージをボードLeftに描画（自分と同じ投入/相殺エフェクト付き）
  drawOpponentGarbageMeter(pid){
    const d=this.opBoardData[pid];
    if(!d||!d.gMeterGfx)return;
    const g=d.gMeterGfx;
    const bh=d.boardH;
    const now=performance.now();
    const queue=Array.isArray(d.garbageQueue)?d.garbageQueue:[];
    const lines=queue.length?queue.reduce((s,x)=>s+(x.lines||0),0):(d.garbageLines||0);
const _hasCancelFx=!!(d._qpCancelFx&&d._qpCancelFx.length);
if(!queue.length&&lines===0&&!(d.batchComboBuffer>0)&&!_hasCancelFx){
if(d._gmEmpty){return;} // 空状態が続くフレームはclear/走査しない
d._gmEmpty=true;
}else{
d._gmEmpty=false;
}
g.clear();
    this._drawOpponentCancelFx(d,now);
    if(!queue.length&&lines>0){
      qpMatchGarbageTracks(d,[]);
      g.beginFill(0x111122,0.5);g.drawRect(0,0,6,bh);g.endFill();
      const h=Math.min(lines/20,1)*bh;
      const y=bh-h;
      g.beginFill(0xff006e,0.85);g.drawRect(0,y,6,h);g.endFill();
      const pulse=0.4+0.6*Math.abs(Math.sin(now*0.006));
      g.lineStyle(1,0xff006e,pulse);g.drawRect(0,y,6,h);g.lineStyle(0);
    } else if(queue.length){
      const tracks=qpMatchGarbageTracks(d,queue);
      let currentY=bh,drawn=0;
      for(let i=0;i<queue.length;i++){
        const item=queue[i],n=item.lines||0;if(n<=0)continue;
        const h=n*(d.cell||CELL);
        const t=Math.min(1,(now-tracks[i].start)/320);
        const ease=1-Math.pow(1-t,3);
        const y=currentY-h-(1-ease)*h;
        const left=item.readyAt?item.readyAt-now:Infinity;
        let col=0xcccccc;
        if(left<=200)col=0xff006e;else if(left<=600)col=0xffbe0b;
        g.beginFill(col,0.85*ease);g.drawRect(0,y,6,h);g.endFill();
        g.lineStyle(1,0xffffff,0.3*ease);g.drawRect(0,y,6,h);g.lineStyle(0);
        currentY-=h;drawn+=n;
        if(drawn>=20)break;
      }
    }
    if(d.gMeterTxt)d.gMeterTxt.text=lines>0?String(lines):'';
    // バッチコンボゲージ
    if(d.batchGfx && batchComboMode){
      const bg=d.batchGfx;bg.clear();
      const buf=d.batchComboBuffer||0;
      if(buf>0){
        const bh2=d.boardH;
        const h2=Math.min(buf/20,1)*bh2;
        const y2=bh2-h2;
        bg.beginFill(0x001133,0.5);bg.drawRect(0,0,6,bh2);bg.endFill();
        const bpulse=0.5+0.5*Math.abs(Math.sin(now*0.008));
        bg.beginFill(0x00f5ff,0.85);bg.drawRect(0,y2,6,h2);bg.endFill();
        bg.lineStyle(1,0x00f5ff,bpulse);bg.drawRect(0,y2,6,h2);bg.lineStyle(0);
        if(d.batchTxt){d.batchTxt.text='BATCH '+buf;d.batchTxt.visible=true;}
      } else {
        if(d.batchTxt){d.batchTxt.text='';d.batchTxt.visible=false;}
      }
    }
  }

  onOpponentGarbageCancelled(pid,lines){
    const d=this.opBoardData&&this.opBoardData[pid];
    if(!d||!(lines>0))return;
    if(!d._qpCancelFx)d._qpCancelFx=[];
    d._qpCancelFx.push({lines,start:performance.now()});
  }

  _drawOpponentCancelFx(d,now){
    const gfx=d&&d.gMeterGfx;
    if(!gfx||!d._qpCancelFx||!d._qpCancelFx.length)return;
    for(let i=d._qpCancelFx.length-1;i>=0;i--){
      const fx=d._qpCancelFx[i];
      const p=(now-fx.start)/200;
      if(p>=1){d._qpCancelFx.splice(i,1);continue;}
      const grow=1+0.22*p;
      const w=6*grow;
      const h=Math.min(fx.lines*(d.cell||CELL)*grow,d.boardH*1.25);
      const x=-(w-6)/2;
      const y=d.boardH-h;
      const a=1-p;
      gfx.beginFill(0xffffff,0.85*a);gfx.drawRect(x,y,w,h);gfx.endFill();
      gfx.lineStyle(1,0xff006e,0.8*a);gfx.drawRect(x,y,w,h);gfx.lineStyle(0);
    }
  }

  onGarbageCancelled(lines){
    if(!(lines>0))return;
    if(!this._qpCancelFx)this._qpCancelFx=[];
    this._qpCancelFx.push({lines,start:performance.now()});
  }

  _drawCancelFx(now){
    const gfx=this.gMeterGfx;
    if(!gfx||!this._qpCancelFx||!this._qpCancelFx.length)return;
    for(let i=this._qpCancelFx.length-1;i>=0;i--){
      const fx=this._qpCancelFx[i];
      const p=(now-fx.start)/200;
      if(p>=1){this._qpCancelFx.splice(i,1);continue;}
      const grow=1+0.22*p;
      const w=8*grow;
      const h=Math.min(fx.lines*CELL*grow,BOARD_H*1.25);
      const x=-(w-8)/2;
      const y=BOARD_H-h;
      const a=1-p;
      // 相殺FXもマテリアル付き（明るい左面→右シャドウ→白縁取り）
      gfx.beginFill(0xffffff,0.85*a);gfx.drawRect(x,y,w,h);gfx.endFill();
      gfx.beginFill(0xdff4ff,0.6*a);gfx.drawRect(x,y,w*0.35,h);gfx.endFill();
      gfx.beginFill(0x88b8d0,0.45*a);gfx.drawRect(x+w*0.7,y,w*0.3,h);gfx.endFill();
      gfx.lineStyle(1,0xff006e,0.8*a);gfx.drawRect(x,y,w,h);gfx.lineStyle(0);
    }
  }

  drawGarbageMeter(){
    if(!this.gMeterGfx)return;
    const queue = this.gs.garbageQueue || [];
    const now = performance.now();
    // 軽量化: キューの構成が変わり、かつアニメが完了していれば再描画しない（前の描画を維持）
    const sig=queue.map(g=>(g.lines||0)+':'+Math.round((g.readyAt||0)/100)).join(',');
    if(sig!==this._meterSig){this._meterSig=sig;this._meterActiveUntil=now+750;}
    const cancelActive=this._qpCancelFx&&this._qpCancelFx.length>0;
    // 投入待ち（readyAt未経過）のチャンクがある間は出現アニメのために毎フレーム再描画する
    const hasPending=queue.some(g=>(g.readyAt||0)>now);
    // ready済みゴミはパルス描画があるため、安定後も再描画を維持する
    const hasReady=queue.some(g=>(g.readyAt||0)<=now);
    if(now>(this._meterActiveUntil||0)&&!cancelActive&&!hasPending&&!hasReady){ this._drawCancelFx(now); return; }
    this.gMeterGfx.clear();
    this._drawCancelFx(now);
    let totalLines = 0;
    const MAX_VISIBLE = 20;
    for(const g of queue) totalLines += g.lines;
    
    if(!queue.length){
      if(this.gMeterTxt) this.gMeterTxt.text='';
      return;
    }
    
    if(!this._qpGarbageAnims)this._qpGarbageAnims=new WeakMap();
    const meterDt=Math.min(50, now-(this._meterLastDraw||now));
    this._meterLastDraw=now;
    let currentY = BOARD_H;
    let drawnLines = 0;
    for (const g of queue) {
      const lines = g.lines;
      const h = lines * CELL;
      let start=this._qpGarbageAnims.get(g);
      if(start===undefined){start=now;this._qpGarbageAnims.set(g,now);}
      const t=Math.min(1,(now-start)/320);
      const ease=1-Math.pow(1-t,3);
      // 相殺で消えた分: 上に残っているバーが落ちてくるアニメーション
      const targetY=currentY-h-(1-ease)*h;
      if(g._meterY===undefined)g._meterY=targetY;
      else g._meterY+=(targetY-g._meterY)*(1-Math.exp(-meterDt/70));
      const y=g._meterY;
      let col = 0xcccccc;
      const timeLeft = g.readyAt - now;
      if (timeLeft <= 200) col = 0xff006e;
      else if (timeLeft <= 600) col = 0xffbe0b;
      const mw=10; // さらに25%太く(8→10)
      // 立体感: ベース→明るい左面→右シャドウ→白枠
      this.gMeterGfx.beginFill(col, 0.85*ease);
      this.gMeterGfx.drawRect(0, y, mw, h);
      this.gMeterGfx.endFill();
      const _c=(col>>16)&255,_g=(col>>8)&255,_b=col&255;
      const lite=((Math.min(255,_c+90))<<16)|((Math.min(255,_g+90))<<8)|(Math.min(255,_b+90));
      const dark=((Math.max(0,_c-80))<<16)|((Math.max(0,_g-80))<<8)|(Math.max(0,_b-80));
      // 立体感強化: ハイライト帯→ベース→シャドウ帯→縁取り
      this.gMeterGfx.beginFill(lite, 0.65*ease);
      this.gMeterGfx.drawRect(0, y, mw*0.3, h);
      this.gMeterGfx.endFill();
      this.gMeterGfx.beginFill(col, 0.85*ease);
      this.gMeterGfx.drawRect(mw*0.3, y, mw*0.4, h);
      this.gMeterGfx.endFill();
      this.gMeterGfx.beginFill(dark, 0.6*ease);
      this.gMeterGfx.drawRect(mw*0.7, y, mw*0.3, h);
      this.gMeterGfx.endFill();
      this.gMeterGfx.lineStyle(1, 0xffffff, 0.45*ease);
      this.gMeterGfx.drawRect(0, y, mw, h);
      this.gMeterGfx.lineStyle(0);
      currentY -= h;
      drawnLines += lines;
      if (drawnLines >= MAX_VISIBLE) break;
    }
    
    // ゲージのライン数表示
    if(this.gMeterTxt) this.gMeterTxt.text=totalLines.toString();
  }

  // バッチコンボメーター描画
  drawBatchComboMeter(){
    if(!this.batchMeterCont || !batchComboMode) {
      if(this.batchMeterCont) this.batchMeterCont.visible = false;
      this._batchComboBufCache=-1;
      return;
    }
    const buf = this.gs.batchComboBuffer || 0;
    if(buf <= 0) {
      this.batchMeterCont.visible = false;
      this._batchComboBufCache=-1;
      return;
    }
    // buf値が変わった時のみテキスト更新（パルスは毎フレーム維持）
    this._batchComboBufCache=buf;
    this.batchMeterCont.visible = true;
    const g = this.batchMeterGfx;
    g.clear();
    const h = Math.min(buf * CELL, BOARD_H);
    const y = BOARD_H - h;
    // 背景
    g.beginFill(0x001133, 0.6);
    g.drawRect(0, 0, 8, BOARD_H);
    g.endFill();
    // 蓄積ゲージ（シアン色）
    const pulse = 0.6 + 0.4 * Math.abs(Math.sin(performance.now() * 0.006));
    g.beginFill(0x00f5ff, 0.85);
    g.drawRect(0, y, 8, h);
    g.endFill();
    g.lineStyle(1, 0x00f5ff, pulse);
    g.drawRect(0, y, 8, h);
    g.lineStyle(0);
    // テキスト
if(this._batchComboTxtCache!==buf.toString()){
        this._batchComboTxtCache=buf.toString();
        this.batchMeterTxt.text = buf.toString();
      }
  }

  updateScoreUI(){
    // スコアテキストのキャッシュ: 値が変わった時のみ更新
    const scoreStr=this.gs.score.toString().padStart(7,'0');
    if(this.scoreTxt && this._scoreTxtCache!==scoreStr){this._scoreTxtCache=scoreStr;this.scoreTxt.text=scoreStr;}
    if(!this._scoreTxtCache)this._scoreTxtCache=scoreStr;
    const linesStr=this.gs.lines.toString();
    if(this._linesTxtCache!==linesStr){this._linesTxtCache=linesStr;this.linesTxt.text=linesStr;}
    const levelStr=this.gs.level.toString();
    if(this._levelTxtCache!==levelStr){this._levelTxtCache=levelStr;this.levelTxt.text=levelStr;}
    if(this.ppsTxt){
      const ppsStr=this.gs.pps.toFixed(2);
      if(this._ppsTxtCache!==ppsStr){this._ppsTxtCache=ppsStr;this.ppsTxt.text=ppsStr;}
    }
    if(this.apmTxt){
      const apmStr=this.gs.apm.toFixed(1);
      if(this._apmTxtCache!==apmStr){this._apmTxtCache=apmStr;this.apmTxt.text=apmStr;}
    }
    if(this.vsTxt){
      const vsStr=this.gs.vs.toFixed(1);
      if(this._vsTxtCache!==vsStr){this._vsTxtCache=vsStr;this.vsTxt.text=vsStr;}
    }
    if(!this._uvoLast||performance.now()-this._uvoLast>=150){this._uvoLast=performance.now();this.updateVisibleOpponents();}
    this.drawBatchComboMeter();
  }

  updateB2bBadge(){
    if(!this.b2bBadgeCont){
      console.log('[B2B badge] b2bBadgeCont is NOT created!');
      return;
    }
    if(!this.b2bBadgeCont.parent){
      console.log('[B2B badge] no parent! re-adding to root');
      this.root.addChild(this.b2bBadgeCont);
    }
    const cnt=this._b2bCount||0;
    if(cnt<1){
      // 解除ポップアニメーション中は消さない（アニメーション側でフェードアウト）
      if(!this._b2bBreakPop)this.b2bBadgeCont.visible=false;
      return;
    }
    this.b2bBadgeCont.visible=true;
    this.b2bBadgeCont.alpha=1;
    if(this.b2bBadgeCont.parent===this.root)this.root.addChild(this.b2bBadgeCont); // 常に最前面
    console.log('[B2B badge] show cnt='+cnt+' x='+Math.round(this.b2bBadgeCont.x)+' y='+Math.round(this.b2bBadgeCont.y)+' scale='+this.b2bBadgeCont.scale.x.toFixed(2));
    const col=this._b2bBarColor(cnt);
    const _wl=(typeof myHasMod==='function')&&myHasMod('warlock');
    if(_wl){
      // Warlock: 7セグメント表示に切替
      this.b2bBadgeNum.visible=false;
      this.b2bBadgeNum.text='';
      this.b2bBadgeLbl.text='B2B';
      this._b2bSparkCont.visible=true;
      try{
        if(this._b2b7segCache!==String(cnt))this._drawB2b7seg(cnt);
      }catch(e){console.warn('[B2B 7seg]',e);this._b2b7segCache='';}
      this._b2b7segCont.visible=true;
    }else{
      this.b2bBadgeNum.visible=true;
      this.b2bBadgeNum.style.fill=col;
      this.b2bBadgeNum.text='x'+cnt;
      this._b2b7segCont.visible=false;
      this._b2bSparkCont.visible=false;
    }
    // B2Bが高いほどバッジも大きく、10・20…と10の倍数ごとに1.2倍。サイズ（スケール）は20で頭打ち
    const cEff=Math.min(cnt,20);
    const badgeScale=0.8*(1+Math.min(cEff*0.06,0.5))*Math.pow(1.2,Math.floor(cEff/10));
    this.b2bBadgeCont.scale.set(badgeScale);
    this._b2bBadgeColor=col;
    this._drawB2bBadgeBg(col,0);
    this.b2bBadgeLbl.style.fill=col;
  }

  // ── Warlock: 7セグメント数字（DSEG7フォント・グロー付き・一桁毎に±10°傾け） ──
  _drawB2b7seg(cnt){
    const cont=this._b2b7segCont;
    cont.visible=true;
    this._b2b7segCache=String(cnt);
    cont.removeChildren();
    this._b2b7segGlows=[];
    const col=this._b2bBadgeColor||0xffbe0b;
    // フォント未ロードならロードして再描画
    try{
      if(document.fonts&&!document.fonts.check("16px 'DSEG7'")){
        document.fonts.load("16px 'DSEG7'").then(()=>{
          this._b2b7segCache='';
          this._drawB2b7seg(this._b2bCount||cnt||1);
        }).catch(()=>{});
      }
    }catch(e){}
    const str=String(cnt);
    // B2Bが貯まる毎にデフォルトから±10°交互に傾ける（一桁毎）
    const tilt=((cnt%2)?-10:10)*Math.PI/180;
    const size=22.5;
    const gap=2;
    const charW=size*0.62;
    const totalW=str.length*charW+(str.length-1)*gap;
    str.split('').forEach((ch,i)=>{
      const dg=new PIXI.Container();
      // 発光層（B2B色のストローク+ADDブレンド・毎フレーム脈動。透明化しない）
      const glow=new PIXI.Text(ch,{fontFamily:'DSEG7',fontSize:size,fill:col,stroke:col,strokeThickness:2.5,fontWeight:'700',padding:8});
      glow.anchor.set(0.5);glow.blendMode=PIXI.BLEND_MODES.ADD;glow.alpha=0.45;
      // 本体（白文字+B2B色の枠線）
      const body=new PIXI.Text(ch,{fontFamily:'DSEG7',fontSize:size,fill:0xffffff,stroke:col,strokeThickness:1,fontWeight:'700',padding:8});
      body.anchor.set(0.5);
      dg.addChild(glow);dg.addChild(body);
      dg.rotation=tilt;
      dg.x=-totalW/2+charW/2+i*(charW+gap);
      cont.addChild(dg);
      (this._b2b7segGlows=this._b2b7segGlows||[]).push(glow);
    });
    this._b2b7segCont.visible=true;
  }

  // ── Warlock: バッジ周りの角丸正方形パーティクル（0.1秒間隔・寿命0.5秒） ──
  _spawnB2bSpark(){
    const col=this._b2bBadgeColor||0xffbe0b;
    const rr=Math.max(8,((col>>16)&255)*0.35), gg=Math.max(8,((col>>8)&255)*0.35), bb=Math.max(8,(col&255)*0.35);
    const ccol=((rr|0)<<16)|((gg|0)<<8)|(bb|0);
    const g=new PIXI.Graphics();
    const sz=3.5+Math.random()*3.5;
    // 丸みなしの正方形 + 黒い枠線（半分の太さ）
    g.lineStyle(1,0x000000,0.9);
    g.beginFill(ccol,0.95);
    g.drawRect(-sz/2,-sz/2,sz,sz);
    g.endFill();
    const a=Math.random()*Math.PI*2;
    const rad=30+Math.random()*16;
    g.x=28+Math.cos(a)*rad;
    g.y=28+Math.sin(a)*rad;
    this._b2bSparkCont.addChild(g);
    // バッジ内で常に最前面に表示する
    this.b2bBadgeCont.addChild(this._b2bSparkCont);
    this._b2bSparks.push({g,start:performance.now(),dur:500});
  }
  _updateB2bSparks(dt){
    if(!this._b2bSparkCont.visible)return;
    const now=performance.now();
    // 0.1秒間隔でスポーン
    this._b2bSparkAcc=(this._b2bSparkAcc||0)+dt;
    if(this._b2bSparkAcc>=100){this._b2bSparkAcc=0;this._spawnB2bSpark();}
    for(let i=this._b2bSparks.length-1;i>=0;i--){
      const sp=this._b2bSparks[i];
      const t=(now-sp.start)/sp.dur;
      if(t>=1){sp.g.destroy();this._b2bSparks.splice(i,1);continue;}
      // 滑らかに大きくなり→滑らかに小さくなる（透明化しない）
      const sc=0.35+0.9*Math.sin(t*Math.PI);
      sp.g.scale.set(Math.max(0.05,sc));
      sp.g.alpha=1;
    }
  }

  // 前回消去ライン数 (AllSpin / Warlock MOD時のみ)。count<0 は「まだ消していない」= '-'
  updateLastClear(count, pieceType){
    if(!this.lastClearCont)return;
    if(!this._lastClearMod){this.lastClearCont.visible=false;return;}
    this.lastClearCont.visible=true;
    if(count===null||count===undefined||count<0){this.lastClearNum.text='-';this.lastClearNum.style.fill=0x8899aa;return;}
    this.lastClearNum.text='×'+count;
    // 文字色はそのスピンで使ったミノの色にする（不明な場合は消去数に応じた色）
    const pc=(pieceType!==undefined&&pieceType!==null&&PIECE_COLORS[pieceType]!=null)?PIECE_COLORS[pieceType]:null;
    this.lastClearNum.style.fill=pc!=null?pc:(count>=4?0x00ff88:count===3?0x88ffcc:count===2?0xffdd88:0xffbe0b);
  }

  _drawB2bBadgeBg(col,glitchAmt){
    const _wl=(typeof myHasMod==='function')&&myHasMod('warlock');
    this._drawBadgeGfx(this.b2bBadgeBg,this.b2bBadgeDots,col,glitchAmt,28,_wl);
  }

  // バッジ枠・12点星・グリッチスキャンラインを描く共通ヘルパー（プレイヤー/ボット共用）
  // spiky=true: トゲトゲの鋭いスパイク枠（Warlock）
  _drawBadgeGfx(bg,dots,col,glitchAmt,R,spiky){
    if(!bg)return;
    bg.clear();
    // メイン丸
    bg.beginFill(0x000011,0.82);bg.lineStyle(2,col,0.85);
    bg.drawCircle(R,R,R);bg.endFill();
    // 内側リング
    bg.lineStyle(1,col,0.35);bg.drawCircle(R,R,R*0.75);
    // 枠線: 12個の点で構成する星 = 外周12/内周12のギザギザ（角は少し丸める）
    if(dots){
      const g=dots;g.clear();
      if(spiky){
        // トゲトゲ: 16本の鋭いスパイク（回転アニメでぐるぐる回る）
        const N=16,outer=R+7,inner=R-2;
        g.lineStyle(1.5,col,0.95);
        for(let i=0;i<N;i++){
          const a0=(i/N)*Math.PI*2-Math.PI/2;
          const a1=((i+0.5)/N)*Math.PI*2-Math.PI/2;
          const a2=((i+1)/N)*Math.PI*2-Math.PI/2;
          const x0=Math.cos(a0)*inner,y0=Math.sin(a0)*inner;
          const x1=Math.cos(a1)*outer,y1=Math.sin(a1)*outer;
          const x2=Math.cos(a2)*inner,y2=Math.sin(a2)*inner;
          g.moveTo(x0,y0);g.lineTo(x1,y1);g.lineTo(x2,y2);
        }
        g.lineStyle(0);
        return;
      }
      const N=24; // 12個の点の星 = 外側12 + 内側12 の頂点
      const outer=R+4, inner=R-2;
      const f=0.35; // 角の丸め（エッジ上の割合）
      const verts=[];
      for(let i=0;i<N;i++){
        const a=(i/N)*Math.PI*2-Math.PI/2; // 上向きに点を開始
        const rr=i%2===0?outer:inner;
        verts.push([Math.cos(a)*rr,Math.sin(a)*rr]);
      }
      const ps=i=>{const p=verts[(i-1+N)%N],v=verts[i%N];return [p[0]+(v[0]-p[0])*f,p[1]+(v[1]-p[1])*f];};
      const pe=i=>{const v=verts[i],n=verts[(i+1)%N];return [v[0]+(n[0]-v[0])*f,v[1]+(n[1]-v[1])*f];};
      const s=ps(0);
      g.lineStyle(2,col,0.95);
      g.moveTo(s[0],s[1]);
      for(let i=0;i<N;i++){
        const e=pe(i),n=ps(i+1);
        g.quadraticCurveTo(verts[i][0],verts[i][1],e[0],e[1]);
        g.lineTo(n[0],n[1]);
      }
      g.closePath();
    }
    // グリッチスキャンライン
    if(glitchAmt>0){
      const numLines=Math.floor(glitchAmt*4);
      for(let i=0;i<numLines;i++){
        const gy=Math.random()*R*2;
        const gw=(Math.random()*0.7+0.1)*R*2;
        const gx=(Math.random()-0.5)*(R*2-gw);
        bg.lineStyle(0);
        bg.beginFill(col,Math.random()*0.35);
        bg.drawRect(R-R+gx,gy,gw,1.5);
        bg.endFill();
      }
      // オフセットコピー（RGBずらし）
      bg.lineStyle(1,0xff0000,glitchAmt*0.4);
      bg.drawCircle(R+glitchAmt*2,R,R);
      bg.lineStyle(1,0x0000ff,glitchAmt*0.4);
      bg.drawCircle(R-glitchAmt*2,R,R);
    }
  }

  // 12点星のギザギザ枠を描画する共通ヘルパー（中心原点・上向き開始、角は少し丸める）
  _drawStarInto(g,col,R,lineW){
    if(!g)return;
    g.clear();
    const N=24; // 12個の点の星 = 外側12 + 内側12 の頂点
    const outer=R+4, inner=R-2;
    const f=0.35; // 角の丸め（エッジ上の割合）
    const verts=[];
    for(let i=0;i<N;i++){
      const a=(i/N)*Math.PI*2-Math.PI/2; // 上向きに点を開始
      const rr=i%2===0?outer:inner;
      verts.push([Math.cos(a)*rr,Math.sin(a)*rr]);
    }
    const ps=i=>{const p=verts[(i-1+N)%N],v=verts[i%N];return [p[0]+(v[0]-p[0])*f,p[1]+(v[1]-p[1])*f];};
    const pe=i=>{const v=verts[i],n=verts[(i+1)%N];return [v[0]+(n[0]-v[0])*f,v[1]+(n[1]-v[1])*f];};
    const s=ps(0);
    g.lineStyle(lineW,col,0.95);
    g.moveTo(s[0],s[1]);
    for(let i=0;i<N;i++){
      const e=pe(i),n=ps(i+1);
      g.quadraticCurveTo(verts[i][0],verts[i][1],e[0],e[1]);
      g.lineTo(n[0],n[1]);
    }
    g.closePath();
  }

  // B2Bカウント更新パンチエフェクト (数字がスケールアップして戻る)
  _punchB2bBadge(){
    if(!this.b2bBadgeNum)return;
    this._b2bPunchTime=0;
    this._b2bPunching=true;
    this._b2bGlitchTime=180; // 180ms グリッチ持続
  }

  // B2B解除時: バッジが少し大きくなり→小さくなり→消える（ポップ時に白い湯気・バッジは白・文字は黒）
  _popB2bBadge(){
    if(!this.b2bBadgeCont||this._b2bBreakPop)return;
    this.b2bBadgeCont.visible=true;
    this._b2bBreakPop={t:0};
    // バッジを白に・文字を黒に
    this._b2bBadgeColor=0x000000;
    this._drawB2bBadgeBg(0xffffff,0);
    if(this.b2bBadgeNum)this.b2bBadgeNum.style.fill=0x000000;
    if(this.b2bBadgeLbl)this.b2bBadgeLbl.style.fill=0x000000;
    // Warlockの7セグも白地に黒文字に（黒ストローク＝グローは消灯）
    if(this._b2b7segCont&&this._b2b7segCont.visible){
      this._b2b7segCache='';
      try{this._drawB2b7seg(this._b2bCount||0);}catch(e){}
    }
    // 白色の湯気をバッジから放出（個別FX倍率）
    const _fxS=Math.round(10*fxVal('badgeSteam'));
    for(let i=0;i<_fxS;i++)this._spawnBadgeSteam();
  }

  // B2Bカウンター常時グリッチノイズ更新
  _updateB2bGlitchNoise(b2bCount){
    if(!this._b2bGlitchCtx||!this._b2bGlitchTex)return;
    const ctx=this._b2bGlitchCtx;
    const W=60,H=60;
    ctx.clearRect(0,0,W,H);
    if(b2bCount<1)return;
    const intensity=Math.min(1,0.1+b2bCount*0.07);
    // スキャンライン
    const numLines=Math.floor(intensity*8)+2;
    for(let i=0;i<numLines;i++){
      const y=Math.random()*H;
      const h=Math.random()*3+1;
      const col=b2bCount>=8?'rgba(0,140,255,':b2bCount>=3?'rgba(0,255,140,':'rgba(255,200,0,';
      ctx.fillStyle=col+(Math.random()*0.5*intensity)+')';
      const xoff=(Math.random()-0.5)*12*intensity;
      ctx.fillRect(xoff,y,W,h);
    }
    // RGBずれブロック
    if(b2bCount>=3){
      const nb=Math.floor(intensity*4)+1;
      for(let i=0;i<nb;i++){
        const bx=Math.random()*W,by=Math.random()*H,bw=Math.random()*20+4,bh=Math.random()*4+1;
        ctx.fillStyle='rgba(255,0,0,'+(Math.random()*0.25*intensity)+')';ctx.fillRect(bx-2,by,bw,bh);
        ctx.fillStyle='rgba(0,0,255,'+(Math.random()*0.25*intensity)+')';ctx.fillRect(bx+2,by,bw,bh);
      }
    }
    // テクスチャ更新
    if(this._b2bGlitchTex&&this._b2bGlitchTex.baseTexture)this._b2bGlitchTex.baseTexture.update();
    if(this._b2bGlitchSpr)this._b2bGlitchSpr.alpha=Math.min(0.7,0.15+b2bCount*0.06);
  }

  // ボットB2Bバッジの常時グリッチノイズ（自画面バッジと同じ）
  _updateBotB2bGlitchNoise(d,b2bCount){
    if(!d._b2bGlitchCtx||!d._b2bGlitchTex)return;
    const ctx=d._b2bGlitchCtx;
    const W=60,H=60;
    ctx.clearRect(0,0,W,H);
    if(b2bCount<1)return;
    const intensity=Math.min(1,0.1+b2bCount*0.07);
    // スキャンライン
    const numLines=Math.floor(intensity*8)+2;
    for(let i=0;i<numLines;i++){
      const y=Math.random()*H;
      const h=Math.random()*3+1;
      const col=b2bCount>=8?'rgba(0,140,255,':b2bCount>=3?'rgba(0,255,140,':'rgba(255,200,0,';
      ctx.fillStyle=col+(Math.random()*0.5*intensity)+')';
      const xoff=(Math.random()-0.5)*12*intensity;
      ctx.fillRect(xoff,y,W,h);
    }
    // RGBずれブロック
    if(b2bCount>=3){
      const nb=Math.floor(intensity*4)+1;
      for(let i=0;i<nb;i++){
        const bx=Math.random()*W,by=Math.random()*H,bw=Math.random()*20+4,bh=Math.random()*4+1;
        ctx.fillStyle='rgba(255,0,0,'+(Math.random()*0.25*intensity)+')';ctx.fillRect(bx-2,by,bw,bh);
        ctx.fillStyle='rgba(0,0,255,'+(Math.random()*0.25*intensity)+')';ctx.fillRect(bx+2,by,bw,bh);
      }
    }
    if(d._b2bGlitchTex&&d._b2bGlitchTex.baseTexture)d._b2bGlitchTex.baseTexture.update();
    if(d._b2bGlitchSpr)d._b2bGlitchSpr.alpha=Math.min(0.7,0.15+b2bCount*0.06);
  }

  // B2B放出（途切れ）: 白い棒＋白い粒クラスタ（b2b5未満は出ない）
  _breakB2bLightning(b2bCount){
    if(settings.quality==='low'||settings.quality==='minimum')return;
    if(!b2bCount||b2bCount<5)return;
    const _fxB2=fxVal('b2bBurst');
    if(_fxB2<=0)return;
    for(let i=0;i<Math.round(160*Math.min(1,_fxB2));i++)this._spawnB2bBar(0xffffff,true);
    for(let i=0;i<Math.round(40*Math.min(1,_fxB2));i++)this._spawnB2bBlob(0xffffff,true);
  }

  // B2B切れ「脱力」エフェクト
  // B2Bが長く続いた後に途切れると、ボードがぐったり落下→戻る＋ため息パーティクル
  _triggerDatsuroku(b2bCount){
    if(settings.quality==='minimum') return;

    // ボードを下にドロップしてゆっくり戻す「ぐったり」アニメ
    if(this.boardWrap){
      const dropAmt=Math.min(14+b2bCount*2, 32);
      const duration=700;
      const startT=performance.now();
      const origY=this.boardWrap.y; // 現在のY座標を基準にする
      this._datsurokuActive=true;
      const animate=()=>{
        const elapsed=performance.now()-startT;
        const t=elapsed/duration;
        if(t>=1){
          this._datsurokuActive=false;
          return;
        }
        if(t<0.2){
          // 急降下 (0→dropAmt)
          const p=t/0.2;
          this.boardWrap.y=origY+dropAmt*p;
        } else if(t<0.65){
          // ぐったりゆっくり戻る（over-damped）
          const p=(t-0.2)/0.45;
          const ease=1-Math.pow(1-p,2.5);
          this.boardWrap.y=origY+dropAmt*(1-ease);
        } else if(t<0.85){
          // 小さいバウンス
          const p=(t-0.65)/0.2;
          this.boardWrap.y=origY-Math.sin(p*Math.PI)*dropAmt*0.08;
        } else {
          this.boardWrap.y=origY;
        }
        requestAnimationFrame(animate);
      };
      requestAnimationFrame(animate);
    }

    // 枠から白色粒子が上に飛び出る
    if(settings.particles!=='off'&&this.effectsLayer){
      const bx=this.mainBX,by=this.mainBY;
      const bw=BOARD_W*(this._uiScale||1),bh=BOARD_H*(this._uiScale||1);
      const n=12+Math.floor(Math.random()*8);
      for(let i=0;i<n;i++){
        setTimeout(()=>{
          if(!this.effectsLayer)return;
          const g=new PIXI.Graphics();
          const sz=Math.random()*3+2;
          const grayVal=0xe0+Math.floor(Math.random()*0x20);
          const col=(grayVal<<16)|(grayVal<<8)|grayVal;
          g.beginFill(col,0.7+Math.random()*0.3);
          g.drawRect(-sz/2,-sz/2,sz,sz);
          g.endFill();
          const side=Math.floor(Math.random()*4);
          if(side===0){g.x=bx+Math.random()*bw;g.y=by;}
          else if(side===1){g.x=bx+Math.random()*bw;g.y=by+bh;}
          else if(side===2){g.x=bx;g.y=by+Math.random()*bh;}
          else{g.x=bx+bw;g.y=by+Math.random()*bh;}
          g.rotation=Math.random()*Math.PI*2;
          this.effectsLayer.addChild(g);
          const angle=-Math.PI/2+(Math.random()-0.5)*1.2;
          const spd=1.0+Math.random()*2.5;
          this.particles.push({
            gfx:g,vx:Math.cos(angle)*spd,vy:Math.sin(angle)*spd,
            life:0.8+Math.random()*0.4,decay:0.018+Math.random()*0.012,
            rot:(Math.random()-0.5)*0.1
          });
        },i*15+Math.random()*20);
      }
    }

    // ラベル「B2B BREAK」をボード右に表示
    if(b2bCount>=2){
      const lx=this.mainBX+BOARD_W+18;
      const ly=this.mainBY+BOARD_H*0.5;
      const breakLabel=new FloatLabel(this.app,lx,ly,`B2B ×${b2bCount} BREAK`,0xaaaaaa,false);
      breakLabel._fadeDelay=1200;
      this.floatLabels.push(breakLabel);
    }

    // SFX: 力が抜けるような低い音
    try{
      const ctx=getAudio();
      const osc=ctx.createOscillator();
      const gn=ctx.createGain();
      osc.connect(gn);gn.connect(ctx.destination);
      osc.type='sawtooth';
      osc.frequency.setValueAtTime(200,ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(50,ctx.currentTime+0.55);
      gn.gain.setValueAtTime(0.3*sfxVol,ctx.currentTime);
      gn.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+0.55);
      osc.start();osc.stop(ctx.currentTime+0.55);
      // 短いシュっという音
      setTimeout(()=>{playNoise(0.18,0.18,300);},80);
    }catch(e){}
  }

  // スピン確定時: 回転方向に傾き＋少しバウンス
  onSpinTilt(dir){
    if(settings.tilt!=='on')return;
    // 回転方向に傾く（dir>0=右回転=右傾き, dir<0=左回転=左傾き）
    this.tiltTarget=dir>0?0.065:-0.065;
    // 回転方向の斜め下に少し枠ごと動いて戻るバウンス
    const bounceX=dir>0?-3.5:3.5;
    const bounceY=2.5;
    this._spinBounceX=bounceX;
    this._spinBounceY=bounceY;
    this._spinBounceTime=0;
    setTimeout(()=>{this.tiltTarget=0;},292);
  }

  // 回転した瞬間のスピンキラキラ（小さめ・控えめ）
  onSpinRotateSparkle(piece,spinType){
    if(settings.particles==='off'||settings.quality==='minimum')return;
    const color=PIECE_COLORS[piece.type]||0xffffff;
    const sc=this._uiScale||1;
    const cx=this.mainBX+(piece.x+1.5)*CELL*sc;
    const cy=this.mainBY+(piece.y-HIDDEN+1)*CELL*sc;
    const n=Math.max(1,Math.round(3*Math.min(1.5,fxRate())));
    for(let i=0;i<n;i++){
      const g=this._fxSpriteAcquire('star4',this.effectsLayer,color);
      const sz=(4+Math.random()*5)*sc;
      g.width=sz*2;g.height=sz*2;g.alpha=0.9;
      g.x=cx+(Math.random()-0.5)*CELL*sc*2;
      g.y=cy+(Math.random()-0.5)*CELL*sc;
      g.rotation=Math.random()*Math.PI*2;
      const ang=Math.random()*Math.PI*2;
      const spd=1.5+Math.random()*3;
      this._addFxParticle({gfx:g,_fxSp:true,vx:Math.cos(ang)*spd,vy:Math.sin(ang)*spd-2,life:1,decay:0.015+Math.random()*0.01,rot:(Math.random()-0.5)*0.3});
    }
  }

  // 壁バウンス: 押している間は沈み込み、単発タップだけ短いバウンス
  onWallBump(dx){
    const isHeld=dx>0?keyState[_kb('right')]:keyState[_kb('left')];
    if(isHeld){
      // 押しっぱなし: バウンスせず wallPressX に任せる
      return;
    }
    if(this._wallBumpActive)return;
    this._wallBumpActive=true;
    const bumpAmt=dx>0?6:-6;
    this.wallBumpX=bumpAmt;
    setTimeout(()=>{this.wallBumpX=0;setTimeout(()=>{this._wallBumpActive=false;},50);},130);
  }

  onHardDrop(dropped){
    const depth=Math.min(10,Math.floor(dropped*0.22)+3);
    this.boardOffsetY=Math.max(this.boardOffsetY,depth);
    if(settings.particles!=='off'){
      const gs=this.gs;const gy=gs.ghostY();
      const shape=gs._getShapeForPiece(gs.current);
      const col=PIECE_COLORS[gs.current.type]||0xffffff;
      const startY=gs.current.y; // ドロップ前のY

      // ★ ハードドロップ: 着地点にアステロイド粒子（白〜薄灰の正方形、3〜5個）
      const _fxH=fxVal('hardDrop');
      if(settings.particles!=='off'&&settings.quality!=='minimum'&&_fxH>0){
        // effectsLayerはunscaledのため盤面描画と同じ_uiScaleを掛ける
        const fsc=this._uiScale||1;
        // 着地したミノの各マスから3〜5個のアステロイドを散らす
        const asteroidCells=[];
        for(let r=0;r<shape.length;r++)for(let c=0;c<shape[r].length;c++){
          if(!shape[r][c])continue;
          const dr=gy+r-HIDDEN;if(dr<0)continue;
          asteroidCells.push({px:this.mainBX+(gs.current.x+c)*CELL*fsc,py:this.mainBY+dr*CELL*fsc});
        }
        // 全マス合わせて3〜5個のみ（まびき）
        const totalAst=Math.max(1,Math.round((3+Math.floor(Math.random()*3))*Math.min(1.5,_fxH)));
        for(let i=0;i<totalAst;i++){
          const cell2=asteroidCells[Math.floor(Math.random()*asteroidCells.length)];
          if(!cell2)continue;
          const sz=Math.random()*3+2.5;
          const grayVal=Math.floor(0xcc+Math.random()*0x33);
          const color=(grayVal<<16)|(grayVal<<8)|grayVal;
          const alpha=0.55+Math.random()*0.35;
          const g=this._fxSpriteAcquire('asteroid',this.effectsLayer,color);
          g.width=sz*2;g.height=sz*2;g.alpha=alpha;
          g.x=cell2.px+Math.random()*CELL*fsc;
          g.y=cell2.py+Math.random()*CELL*fsc;
          g.rotation=Math.random()*Math.PI*2;
          const angle=Math.random()*Math.PI*2;
          const speed=1.5+Math.random()*3.5;
          this._addFxParticle({gfx:g,_fxSp:true,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed-1.5,life:0.9+Math.random()*0.3,decay:0.04+Math.random()*0.025,rot:(Math.random()-0.5)*0.18});
        }

        // ★ ハードドロップ時: 盤面内ランダム位置から上へ消えていく白い粒子 3〜5個
        if(dropped>=2){
          const risingCount=Math.max(1,Math.round((3+Math.floor(Math.random()*3))*Math.min(1.5,_fxH)));
          for(let i=0;i<risingCount;i++){
            const sz=Math.random()*2+1.5;
            const grayVal2=Math.floor(0xcc+Math.random()*0x33);
            const col2=(grayVal2<<16)|(grayVal2<<8)|grayVal2;
            const g=this._fxSpriteAcquire('square',this.effectsLayer,col2);
            g.width=sz;g.height=sz;g.alpha=0.45+Math.random()*0.35;
            // ボード内のランダムなX・着地ミノ付近のY
            const landingY=this.mainBY+(gy-HIDDEN)*CELL*fsc;
            g.x=this.mainBX+Math.random()*BOARD_W*fsc;
            g.y=landingY-Math.random()*CELL*fsc*3;
            g.rotation=Math.random()*Math.PI*2;
            this._addFxParticle({gfx:g,_fxSp:true,vx:(Math.random()-0.5)*0.6,vy:-(0.8+Math.random()*1.8),life:0.7+Math.random()*0.5,decay:0.028+Math.random()*0.018,rot:(Math.random()-0.5)*0.08});
          }
        }
      }
      // 着地ミノがライン消去を起こすか判定
      const willClear=(()=>{
        for(let r=0;r<shape.length;r++){
          const rowY=gy+r;
          if(rowY<HIDDEN||rowY>=ROWS+HIDDEN)continue;
          let full=true;
          for(let c=0;c<getGameCols();c++){
            const hasBoard=gs.board[rowY][c]!==0;
            const pc=c-gs.current.x;
            const hasPiece=pc>=0&&pc<shape[r].length&&!!shape[r][pc];
            if(!hasBoard&&!hasPiece){full=false;break;}
          }
          if(full)return true;
        }
        return false;
      })();
      // ライン消去時はグラスグリント非表示
      if(!willClear&&settings.quality!=='minimum'){
        this._spawnGlassGlint(gs.current,shape,gy,col);
      }
    }
  }

  // ガラスのキラっ光: 固定マスクでセル内にクリップしながらスライド
  _spawnGlassGlint(piece,shape,ghostY,col){
    if(fxVal('glassGlint')<=0)return;
    const S=CELL*(this._uiScale||1); // effectsLayerはunscaledのため盤面描画と同じ_uiScaleを掛ける
    for(let r=0;r<shape.length;r++)for(let c=0;c<shape[r].length;c++){
      if(!shape[r][c])continue;
      const dr=ghostY+r-HIDDEN;if(dr<0)continue;
      const px=this.mainBX+(piece.x+c)*CELL*(this._uiScale||1);
      const py=this.mainBY+dr*CELL*(this._uiScale||1);
      // プール再利用（mask付きコンテナを使い回すことでstencil切替とGCを削減）
      if(!this._glintPool)this._glintPool=[];
      const it=poolPopValid(this._glintPool,'cont')||{};
      const cont=it.cont||(it.cont=new PIXI.Container());
      const streak=it.streak||(it.streak=new PIXI.Graphics());
      const mask=it.mask||(it.mask=new PIXI.Graphics());
      if(!cont.children.length)cont.addChild(streak);
      cont.x=px;cont.y=py;cont.alpha=1;cont.visible=true;
      const streak2=streak;
      streak2.clear();
      const numStripes=settings.particles==='high'?3:2;
      for(let i=0;i<numStripes;i++){
        const t=(i+0.5)/numStripes;
        const xCenter=S*t;
        const halfW=S*0.12;
        const skew=S*0.55;
        const alpha=i===Math.floor(numStripes/2)?0.65:0.35;
        streak2.beginFill(0xffffff,alpha);
        streak2.moveTo(xCenter-skew/2-halfW,0);
        streak2.lineTo(xCenter-skew/2+halfW,0);
        streak2.lineTo(xCenter+skew/2+halfW,S);
        streak2.lineTo(xCenter+skew/2-halfW,S);
        streak2.closePath();streak2.endFill();
      }
      streak2.beginFill(col,0.35);
      streak2.moveTo(2,2);streak2.lineTo(S*0.4,2);streak2.lineTo(2,S*0.4);
      streak2.closePath();streak2.endFill();
      // マスクはセル位置に固定（cont移動しても動かない）
      mask.clear();
      mask.beginFill(0xffffff,1);
      mask.drawRect(px+1,py+1,S-2,S-2);
      mask.endFill();
      this.effectsLayer.addChild(mask);
      cont.mask=mask;
      this.effectsLayer.addChild(cont);
      const vx=0.7+Math.random()*0.5;
      const vy=0.5+Math.random()*0.4;
      this._addFxParticle({gfx:cont,vx,vy,life:1.0,decay:0.09+Math.random()*0.03,_mask:mask,_glint:it});
    }
  }

  // spin確定時: 白いキラキラを表示 (T-spinは白)
  triggerAfterimage(piece, shape, spinType){
    if(settings.particles==='off') return;
    if(spinType==='SPIN180') return;
    this._afterimageData = {
      shape: shape.map(r=>[...r]),
      x: piece.x,
      y: piece.y,
      type: piece.type,
      spinType: spinType||null
    };
    this._afterimageAlpha = 0.78;
    this._afterimageLife = 350;
    this.afterimageGfx.alpha = this._afterimageAlpha;
    this._drawAfterimage();
  }

  _drawAfterimage(){
    const g = this.afterimageGfx;
    g.clear();
    const d = this._afterimageData;
    if(!d || this._afterimageAlpha <= 0.01) return;
    if(d.mode==='trail'){
      // ハードドロップ軌跡: ピースの各列を開始位置から設置位置まで色付きで描画（上ほど薄く）
      const shape=d.shape||[];
      const col=PIECE_COLORS[d.type]||0xffffff;
      for(let r=0;r<shape.length;r++)for(let c=0;c<shape[r].length;c++){
        if(!shape[r][c])continue;
        const px=(d.x+c)*CELL;
        const pyTop=(d.y-d.dist+r-HIDDEN)*CELL;
        const ph=d.dist*CELL;
        const top=Math.max(0,pyTop);
        const cut=top-pyTop;
        const h=ph-cut;
        if(h<=0)continue;
        // 設置位置に近いほど濃い（グラデーション2段）
        g.beginFill(col,0.28);g.drawRect(px+1,top+1,CELL-2,h-2);g.endFill();
        g.beginFill(col,0.45);g.drawRect(px+1,pyTop+h-Math.min(CELL,h),CELL-2,Math.min(CELL,h));g.endFill();
      }
      return;
    }
    const shape = d.shape;
    for(let r=0;r<shape.length;r++) for(let c=0;c<shape[r].length;c++){
      if(!shape[r][c]) continue;
      const dr = d.y + r - HIDDEN;
      if(dr < 0) continue;
      const px = d.x*CELL + c*CELL;
      const py = dr*CELL;
      const baseColor = PIECE_COLORS[d.type] || 0xffffff;
      const spinColors={'TSPIN':0xcc44ff,'MINI_TSPIN':0xcc88ff,'ISPIN':0x00f5ff,'SSPIN':0x00e000,'ZSPIN':0xff3300,'LSPIN':0xff8800,'JSPIN':0x0088ff,'SPIN180':0xffffff,'JSPIN':0x0055ff};
      const color = d.spinType ? (spinColors[d.spinType]||baseColor) : baseColor;
      g.beginFill(color, 0.22);
      g.lineStyle(2, color, 0.95);
      g.drawRect(px+1, py+1, CELL-2, CELL-2);
      g.endFill();
      // 内側の白グロー
      g.beginFill(0xffffff, 0.12);
      g.lineStyle(0);
      g.drawRect(px+2, py+2, CELL-4, CELL-4);
      g.endFill();
      g.lineStyle(0);
    }
  }

  // ── ハードドロップ軌跡: 開始位置から設置位置までの残像（ブロック色・ブラー） ──
  onHardDropAfterimage(piece, dist, shape){
    if(settings.particles==='off')return;
    if(!piece||!(dist>0))return;
    // ブラーフィルタの確実な適用（ぼかし）
    try{ if(!this.afterimageGfx.filters||!this.afterimageGfx.filters.length){ this.afterimageGfx.filters=[new PIXI.BlurFilter(8,4)]; } else { this.afterimageGfx.filters[0].strength=8; } }catch(e){}
    this._afterimageData={
      mode:'trail',
      x:piece.x, y:piece.y, type:piece.type, rot:piece.rotation||0, dist,
      shape:(shape||[]).map(r=>[...r])
    };
    this._afterimageAlpha=0.6;
    this._afterimageLife=320;
    this.afterimageGfx.visible=true;this.afterimageGfx.alpha=this._afterimageAlpha;
    this._drawAfterimage();
  }

  onSpinSparkle(lockX,lockY,pieceType,spinType){
    if(settings.particles==='off')return;
    // スピン時: 四芒星のカラフルな粒子が盤面上をランダムに彷徨う（10個・2秒・出現時速く徐々に減速）
    const n=Math.max(0,Math.round(10*fxVal('sparkle')));
    if(n<=0)return;
    for(let i2=0;i2<n;i2++){
      const sz=4+Math.random()*4;
      const g=this._fxSpriteAcquire('star4',this.effectsLayer,_fxFilmColor());
      g.width=sz*2;g.height=sz*2;g.alpha=0.8;
      // 盤面上のランダム位置（effectsLayerはunscaledのためスケールを掛ける）
      const fsc=this._uiScale||1;
      const px=this.mainBX+Math.random()*BOARD_W*fsc;
      const py=this.mainBY+Math.random()*BOARD_H*fsc;
      g.x=px;g.y=py;g.rotation=Math.random()*Math.PI*2;
      const ang=Math.random()*Math.PI*2;
      const spd=6+Math.random()*7; // 出現時は速い
      this._addFxParticle({gfx:g,_fxSp:true,vx:Math.cos(ang)*spd,vy:Math.sin(ang)*spd,life:1,decay:1/120,drag:0.95,nograv:true,rot:(Math.random()-0.5)*0.006});
    }
  }
  endComboLabel(){if(this.comboLabel){this.comboLabel.end();this.comboLabel=null;}}

  // CLUTCHエフェクト: 画面上部に横に伸びながら消えるテキスト
  onClutch(){
    if(this._clutchEl)try{this._clutchEl.remove();}catch(e){}
    const el=document.createElement('div');
    el.textContent='CLUTCH';
    el.style.cssText=`
      position:fixed;top:${Math.round(this.H*0.08)}px;left:50%;
      transform:translateX(-50%) scaleX(1);
      font-family:Orbitron,sans-serif;font-size:clamp(0.7rem,1.8vw,1.4rem);
      font-weight:300;color:#ffffff;
      text-shadow:0 0 8px rgba(255,255,255,0.4);
      letter-spacing:0.25em;
      pointer-events:none;z-index:9999;
      white-space:nowrap;
      transition:none;
      opacity:0.75;
    `;
    document.body.appendChild(el);
    this._clutchEl=el;
    SFX.allClear&&SFX.allClear();
    // アニメーション: 0.2秒で通常サイズ → 1秒間キープ → 0.4秒で横伸び＋消滅
    requestAnimationFrame(()=>{
      el.style.transition='transform 0.18s cubic-bezier(0.17,0.67,0.35,1.4), opacity 0.18s';
      el.style.transform='translateX(-50%) scaleX(1.05) scaleY(1.08)';
      el.style.opacity='1';
      setTimeout(()=>{
        el.style.transition='transform 0.7s cubic-bezier(0.4,0,1,1), opacity 0.5s ease-in 0.2s';
        el.style.transform='translateX(-50%) scaleX(4) scaleY(0.3)';
        el.style.opacity='0';
        setTimeout(()=>{try{el.remove();}catch(e){}if(this._clutchEl===el)this._clutchEl=null;},900);
      },900);
    });
    // シェイクもかける
    if(settings.shake==='on')this.shakePower=Math.max(this.shakePower,20);
  }

  // 爆弾爆発エフェクト: オレンジ/黄色の破裂パーティクル + 短いシェイク
  onBombExplode(cells){
    if(settings.particles==='off'||settings.quality==='minimum')return;
    const colors=[0xFF8800,0xFFCC00,0xFF4400,0xFFAA00,0xFFFF00,0xFF6600];
    for(const cell of cells){
      const cx=this.mainBX+cell.col*CELL+CELL/2;
      const cy=this.mainBY+(cell.row-HIDDEN)*CELL+CELL/2;
      const n=settings.particles==='high'?10:5;
      for(let i=0;i<n;i++){
        const g=new PIXI.Graphics();
        const sz=Math.random()*3+1.5;
        const color=colors[Math.floor(Math.random()*colors.length)];
        g.beginFill(color,0.9);
        g.drawCircle(0,0,sz);
        g.endFill();
        g.x=cx+(Math.random()-0.5)*CELL;
        g.y=cy+(Math.random()-0.5)*CELL;
        this.effectsLayer.addChild(g);
        const angle=Math.random()*Math.PI*2;
        const speed=Math.random()*7+3;
        this.particles.push({gfx:g,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed-2,life:1,decay:0.025+Math.random()*0.02,rot:(Math.random()-0.5)*0.2});
      }
      for(let i=0;i<3;i++){
        const g=new PIXI.Graphics();
        const sz=Math.random()*2+1;
        g.beginFill(0xFFFFFF,1);
        g.drawCircle(0,0,sz);
        g.endFill();
        g.x=cx+(Math.random()-0.5)*CELL*0.5;
        g.y=cy+(Math.random()-0.5)*CELL*0.5;
        this.effectsLayer.addChild(g);
        const angle=Math.random()*Math.PI*2;
        const speed=Math.random()*10+5;
        this.particles.push({gfx:g,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed-3,life:0.7,decay:0.04+Math.random()*0.03,rot:(Math.random()-0.5)*0.3});
      }
    }
    if(settings.shake==='on')this.shakePower=Math.max(this.shakePower,4);
  }

  _getClearRowsCenterY(cleared){
    if(!cleared||!cleared.length)return this.mainBY+BOARD_H*0.5;
    const avgRow=cleared.reduce((a,b)=>a+b,0)/cleared.length;
    return this.mainBY+(avgRow-HIDDEN)*CELL+CELL/2;
  }


  // 危険時: 次スポーンのミノが既存ブロックと重なるマスに赤×を描画
  _drawSpawnDangerX(danger){
    if(!this.gs||!this.gs.nextQueue||danger<=0){
      if(this._spawnXGfx){this._spawnXGfx.clear();}
      return;
    }
    if(!this._spawnXGfx){
      this._spawnXGfx=new PIXI.Graphics();
      this.boardCont.addChild(this._spawnXGfx);
    }
    const g=this._spawnXGfx;
    g.clear();

    const nextType=this.gs.nextQueue[0];
    if(!nextType)return;

    // 次のピースの形状（rot=0）
    const SHAPES_DEF={
      I:[[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],
      O:[[0,1,1,0],[0,1,1,0],[0,0,0,0],[0,0,0,0]],
      T:[[0,1,0],[1,1,1],[0,0,0]],
      S:[[0,1,1],[1,1,0],[0,0,0]],
      Z:[[1,1,0],[0,1,1],[0,0,0]],
      J:[[1,0,0],[1,1,1],[0,0,0]],
      L:[[0,0,1],[1,1,1],[0,0,0]]
    };
    const sh=SHAPES_DEF[nextType];
    if(!sh)return;

    const cols=getGameCols();
    const spX=Math.floor((cols-4)/2);
    const spY=SPAWN_Y; // board row index

    // 枠が赤くなる度合いに応じて透明度を変える
    const alpha=Math.min(0.9,danger*1.1)*0.8;
    const pulse=0.5+0.5*Math.abs(Math.sin(performance.now()*0.005));

    for(let dr=0;dr<sh.length;dr++){
      for(let dc=0;dc<sh[dr].length;dc++){
        if(!sh[dr][dc])continue;
        const br=spY+dr; // board row
        const bc=spX+dc; // board col
        // Check if this cell overlaps existing blocks (in visible board area)
        if(br>=0&&br<this.gs.board.length&&bc>=0&&bc<cols&&this.gs.board[br][bc]){
          // Draw red X on this cell
          const px=bc*CELL;
          const py=(br-HIDDEN)*CELL;
          if(py<0||py>=BOARD_H)continue;
          const m=CELL*0.15;
          const x1=px+m, y1=py+m, x2=px+CELL-m, y2=py+CELL-m;
          g.lineStyle(2.5,0xff2020,alpha*pulse);
          g.moveTo(x1,y1); g.lineTo(x2,y2);
          g.moveTo(x2,y1); g.lineTo(x1,y2);
          // Dim fill
          g.lineStyle(0);
          g.beginFill(0xff0000,alpha*0.18*pulse);
          g.drawRect(px+m,py+m,CELL-m*2,CELL-m*2);
          g.endFill();
        }
      }
    }
  }

  onLineClear(cleared,count,spinType,isB2B,combo,ren,allClear,attack,currentB2bCount,cancelledByGarbage){
    this.flashGfx.clear();this._flashAlpha=1;
    // 消したラインのブロック一つ一つが薄い白の正方形になって落下する＋直角三角形が飛び散る
    // (FXの例外でB2Bバッジ等の後続処理が止まらないよう個別に保護)
    if(settings.particles!=='off'&&Array.isArray(cleared)&&cleared.length){
      try{this._spawnClearDebris(cleared);}catch(e){console.error('[FX debris]',e);}
      try{this._spawnClearTriangles(cleared);}catch(e){console.error('[FX tri]',e);}
    }
    // 相殺ゴミに使われたラインは薄い青で表示
    if(cancelledByGarbage>0&&cleared.length>0){
      if(settings.particles!=='off'){
        cancelledByGarbage=Math.min(cancelledByGarbage,cleared.length);
        for(let i=0;i<cancelledByGarbage;i++){
          const r=cleared[i];if(r==null)continue;
          const dr=r-HIDDEN;if(dr<0)continue;
          const g=new PIXI.Graphics();
          g.beginFill(0x4fc3f7,0.35);
          g.drawRect(0,0,BOARD_W,CELL);
          g.endFill();
          g.x=this.mainBX;g.y=this.mainBY+dr*CELL;
          this.effectsLayer.addChild(g);
          this.particles.push({gfx:g,vx:0,vy:0,life:1,decay:0.015});
          for(let j=0;j<4;j++){
            const p=this._fxSpriteAcquire('square',this.effectsLayer,0x4fc3f7);
            p.width=4;p.height=4;p.alpha=0.6;
            p.x=this.mainBX+Math.random()*BOARD_W;
            p.y=this.mainBY+dr*CELL+Math.random()*CELL;
            const angle=Math.random()*Math.PI*2;
            const sp=0.5+Math.random()*2;
            this._addFxParticle({gfx:p,_fxSp:true,vx:Math.cos(angle)*sp,vy:Math.sin(angle)*sp-1.5,life:0.8,decay:0.02+Math.random()*0.01});
          }
        }
      }
    }
    const isTDouble=spinType==='TSPIN'&&count===2;
    const isTTriple=spinType==='TSPIN'&&count===3;
    const isAnySpin=!!spinType&&count>=1;
    // スピン色: ミノの色に合わせる
    const spinPieceMap={'TSPIN':'T','MINI_TSPIN':'T','ISPIN':'I','SSPIN':'S','ZSPIN':'Z','LSPIN':'L','JSPIN':'J','SPIN180':null};
    const spinPiece=spinType?spinPieceMap[spinType]:null;
    const spinChunkColor=spinPiece?PIECE_COLORS[spinPiece]:0xffffff;
    const flashColor=isAnySpin?spinChunkColor:allClear?0xffff00:0xffffff;
    if(settings.shake==='on')this.shakePower=Math.min(16,count*3+(spinType?5:0)+(allClear?12:0));
    const renScale=Math.min(ren||0,10)/10;
    if(count===1||count===2||count===3){
      if(spinType)this.boardOffsetY=Math.max(this.boardOffsetY,18+renScale*6);
      else this.boardOffsetY=Math.max(this.boardOffsetY,10+renScale*14);
    }
    if(count>=4||allClear)this.boardOffsetY=Math.max(this.boardOffsetY,24);
    if(settings.tilt==='on'&&spinType){
      this.tiltTarget=spinType==='TSPIN'?0.07:-0.055;
      setTimeout(()=>{this.tiltTarget=0;},292);
    }
    if(settings.particles!=='off'&&settings.quality!=='minimum'){
      // (旧)小さな四角い粒子のバーストは廃止。代わりに直角三角形エフェクト(_spawnClearTriangles)の量を2倍に
      // 消すきっかけのミノの位置から破片ポリゴンを放物線で飛ばす
      const gs=this.gs;
      const lockPieceCells=[];
      const _lfsc=this._uiScale||1; // effectsLayerはunscaledのため盤面描画と同じ_uiScaleを掛ける
      if(gs._lockX!=null&&gs._lockY!=null){
        const pRot=((gs._lockRot||0)%4+4)%4;
        const pShape=PIECE_SHAPES[gs._lockType]?.[pRot];
        if(pShape){
          for(let r=0;r<pShape.length;r++)for(let c=0;c<pShape[r].length;c++){
            if(!pShape[r][c])continue;
            const dr=gs._lockY+r-HIDDEN;
            if(dr<0)continue;
            lockPieceCells.push({px:this.mainBX+(gs._lockX+c)*CELL*_lfsc+CELL*_lfsc/2,py:this.mainBY+dr*CELL*_lfsc+CELL*_lfsc/2});
          }
        }
      }
      if(lockPieceCells.length>0){
        const pieceCol=PIECE_COLORS[gs._lockType]||0xffffff;
        const polyCount=count>=4?18:10;
        for(let i=0;i<polyCount;i++){
          const sz=Math.random()*(count>=4?8:5)+3;
          const grayVal=Math.floor(0xaa+Math.random()*0x55);
          const col=(grayVal<<16)|(grayVal<<8)|grayVal;
          const alpha=0.25+Math.random()*0.2;
          // プール済みスプライト（三角/四角をランダムに選択）
          const g=this._fxSpriteAcquire(Math.random()<0.5?'tri':'square',this.effectsLayer,col);
          g.width=sz*1.6;g.height=sz*1.6;g.alpha=alpha;
          const cell=lockPieceCells[Math.floor(Math.random()*lockPieceCells.length)];
          g.x=cell.px+(Math.random()-0.5)*CELL*0.6;
          g.y=cell.py+(Math.random()-0.5)*CELL*0.6;
          g.rotation=Math.random()*Math.PI*2;
          const a3=-Math.PI/2+(Math.random()-0.5)*Math.PI*0.6;
          const spd=1.0+Math.random()*3.0;
          this._addFxParticle({gfx:g,_fxSp:true,vx:Math.cos(a3)*spd,vy:Math.sin(a3)*spd,life:0.8+Math.random()*0.4,decay:0.016+Math.random()*0.012,rot:(Math.random()-0.5)*0.12});
        }
      }
      // スピン系: チャンクエフェクト（T以外も含む）
      if(isAnySpin&&settings.particles!=='off'){
        const chunkCount=isTTriple?3:isTDouble||count>=2?2:1;
        this._spawnTSpinChunks(cleared,chunkCount,spinChunkColor);
      }
    }

    // B2B 雷エフェクト
    let _b2bBreakCount=0;
    if(isB2B){
      this._b2bCount = currentB2bCount || (this._b2bCount||0)+1;
      this._triggerLightning(this._b2bCount);
      this._punchB2bBadge(); // カウント更新エフェクト
    } else {
      if(this._b2bCount>=1) {
        _b2bBreakCount=this._b2bCount;
        this._breakB2bLightning(this._b2bCount); // B2B途切れ（白）
        this._triggerDatsuroku(this._b2bCount); // B2B切れ「脱力」エフェクト
        this._popB2bBadge(); // バッジが少し大きくなり→小さくなり→消える
      }
      this._b2bCount=0;
    }
    this.updateB2bBadge();

    // === REN エスカレーティング・エフェクト ===
    if(ren>=2&&settings.quality!=='minimum'){
      this._triggerRenEffect(ren,cleared);
    }

    let lx=this.mainBX+BOARD_W+18;let ly=this.mainBY+BOARD_H*0.25;
    let lbl='';
    // B2Bバッジの下にテキストを表示（バッジ中央・その直下から縦に並ぶ）
    if(this.b2bBadgeCont){
      const bR=28;
      const bscale=(this.b2bBadgeCont.scale&&this.b2bBadgeCont.scale.x)||1;
      const bc=this.b2bBadgeCont.toGlobal(new PIXI.Point(bR,bR));
      lx=bc.x;ly=bc.y+bR*bscale+8;
    }
    if(spinType){
      if(spinType==='TSPIN')lbl={0:'T-SPIN',1:'T-SPIN SINGLE',2:'T-SPIN DOUBLE',3:'T-SPIN TRIPLE'}[count]||'T-SPIN';
      else if(spinType==='MINI_TSPIN')lbl='MINI T-SPIN';
      else lbl=spinType.replace('SPIN',' SPIN');
    }
    if(count===4&&!spinType)lbl='QUAD';
    if(count===1&&!spinType)lbl='Single';
    if(count===2&&!spinType)lbl='Double';
    if(count===3&&!spinType)lbl='Triple';
    if(allClear)lbl='★ ALL CLEAR ★';
    
    const b2bStr = (isB2B && this._b2bCount > 1) ? `B2B x${this._b2bCount} ` : (isB2B ? 'B2B ' : '');
    if(lbl) lbl = b2bStr + lbl;

    if(ren>1)lbl+=(lbl?' │ ':'')+`REN ${ren-1}`;
    if(lbl){
      const col=allClear?0xffff44:0xffffff;
      const fl=new FloatLabel(this.app,lx,ly,lbl,col,false);
      fl.txt.anchor.set(0.5,0.5);fl.txt.x=lx;
      this.floatLabels.push(fl);ly+=38;
    }
    if(combo>0){
      if(!this.comboLabel||!this.comboLabel.alive){
        this.comboLabel=new FloatLabel(this.app,lx,ly,`COMBO ×${combo}`,0x06d6a0,true);
        this.comboLabel.txt.anchor.set(0.5,0.5);this.comboLabel.txt.x=lx;
        this.floatLabels.push(this.comboLabel);
      } else {
        this.comboLabel.updateText(`COMBO ×${combo}`);
        this.comboLabel.baseY=ly;this.comboLabel.txt.y=ly;
      }
      ly+=38;
    } else {this.endComboLabel();}
    if(attack>0){
      const gs=this.gs;
      const lockX = gs._lockX != null ? gs._lockX : 4;
      const lockY = gs._lockY != null ? gs._lockY : HIDDEN+5;
      const startX = this.mainBX + (lockX + 2) * CELL;
      const startY = this.mainBY + (lockY - HIDDEN + 2) * CELL;
      // コンボ中の累積火力を追跡
      if(!this._opComboAtk)this._opComboAtk={};
      if(!this._opComboAtkTimer)this._opComboAtkTimer={};
      // クイックプレイでは実際に攻撃が飛ぶ相手1人だけに数字を出す（全員に出して散らかるのを防ぐ）
      let _opAtkList=this.opponentPlayers;
      if(typeof quickPlayMode!=='undefined'&&quickPlayMode){
        const _meSt=(typeof qpPlayerMap!=='undefined'&&qpPlayerMap)?qpPlayerMap[socket.id]:null;
        const _tid=_meSt&&_meSt.targetId;
        const _tgt=_opAtkList.find(o=>o.id===_tid&&this.opBoardData[o.id]&&!this.opBoardData[o.id].dead)
          ||_opAtkList.find(o=>this.opBoardData[o.id]&&!this.opBoardData[o.id].dead);
        _opAtkList=_tgt?[_tgt]:[];
      }
      _opAtkList.forEach(op=>{
        if(this.opBoardData[op.id]&&!this.opBoardData[op.id].dead){
          // 累積攻撃量を追跡（コンボ中は加算、リセットはタイマー）
          if(!this._opComboAtk[op.id])this._opComboAtk[op.id]=0;
          this._opComboAtk[op.id]+=attack;
          const displayAtk=this._opComboAtk[op.id];
          this.showOpponentAttackNumber(op.id,attack,startX,startY,displayAtk);
          // タイマーでリセット（1.5秒間攻撃がなければコンボ終了）
          clearTimeout(this._opComboAtkTimer[op.id]);
          this._opComboAtkTimer[op.id]=setTimeout(()=>{this._opComboAtk[op.id]=0;},1500);
        }
      });
      // 枠バッジ表示
      if(attack>=1)this.showAttackBadge(attack,'attack',gs._lockX,gs._lockY);
    }
    // ALL CLEAR spinning text (self-view)
    if(allClear&&this.effectsLayer){
      const sc=this._uiScale||1;
      const txt=new PIXI.Text('ALL CLEAR!',new PIXI.TextStyle({
        fontFamily:'Orbitron,sans-serif',fontSize:Math.floor(72*sc),fill:0xffff88,
        stroke:0x000000,strokeThickness:8,fontWeight:'900',
        dropShadow:true,dropShadowColor:0xffaa00,dropShadowBlur:20
      }));
      txt.anchor.set(0.5);
      txt.x=this.mainBX+BOARD_W*sc/2;
      txt.y=this.mainBY+BOARD_H*sc*0.28;
      txt.scale.set(0.3);
      const bg=new PIXI.Graphics();
      bg.beginFill(0x000000,0.6);
      bg.drawRoundedRect(-txt.width/2-20,-txt.height/2-12,txt.width+40,txt.height+24,12);
      bg.endFill();
      bg.scale.set(0.3);
      this.effectsLayer.addChild(bg);
      this.effectsLayer.addChild(txt);
      if(!this._allClearTexts)this._allClearTexts=[];
      this._allClearTexts.push({gfx:txt,timer:0,bg});
    }
  }

  // ===== REN エスカレーティング・エフェクト =====
  // RENが続くほどよりかっこよくなる
  _triggerRenEffect(ren, cleared){
    if(ren>=2){
      const gs=this.gs;
      this.showAttackBadge(ren,'ren',gs?gs._lockX:null,gs?gs._lockY:null);
    }
    if(settings.particles==='off') return;
    const cx=this.mainBX+BOARD_W/2;
    const cy=this._getClearRowsCenterY(cleared);

    // RENレベルに応じた色テーブル
    const renColors=[
      0x00f5ff, // 2: cyan
      0x06d6a0, // 3: green
      0xffbe0b, // 4: yellow
      0xff8c00, // 5: orange
      0xff3366, // 6: pink-red
      0xff00ff, // 7: magenta
      0xcc44ff, // 8: purple
      0xffffff, // 9: white flash
      0x00f5ff, // 10: back to cyan but intense
    ];
    const colorIdx=Math.min(ren-2, renColors.length-1);
    const renColor=renColors[colorIdx];
    const intensity=Math.min(1, 0.3+(ren-2)*0.1); // 0.3 ~ 1.0

    // Tier 1 (REN 2-3): 軽いリングバースト（旧rAFループを updateParticlesEtc の _ring 処理に統合）
    if(ren>=2){
      if(settings.quality!=='low'&&settings.quality!=='minimum'){
        const ring=new PIXI.Graphics();
        ring.lineStyle(2+ren*0.3,renColor,0.9);
        ring.drawCircle(0,0,8);
        ring.x=cx;ring.y=cy;
        this.effectsLayer.addChild(ring);
        this._addFxParticle({gfx:ring,vx:0,vy:0,life:1,decay:0,_ring:{rr:8,vr:(8+ren*0.8)/16.7,ra:0.9,va:(0.055+ren*0.005)/16.7,lw:2+ren*0.3,col:renColor}});
      }
    }

    // Tier 2 (REN 4+): 四方に光の柱
    if(ren>=4&&settings.particles==='high'){
      const dirs=[[0,-1],[0,1],[-1,0],[1,0]];
      const n=Math.max(1,Math.floor(Math.min(ren, 8)/2));
      dirs.forEach(([dx,dy])=>{
        for(let i=0;i<n;i++){
          const g=new PIXI.Graphics();
          const sz=3+Math.random()*3;
          g.beginFill(renColor, 0.9);
          g.moveTo(0,-sz*2);g.lineTo(sz*0.5,0);g.lineTo(0,sz*2);g.lineTo(-sz*0.5,0);
          g.closePath();g.endFill();
          g.x=cx+(Math.random()-0.5)*BOARD_W*0.5;
          g.y=cy+(Math.random()-0.5)*CELL*4;
          this.effectsLayer.addChild(g);
          const speed=4+Math.random()*ren*0.7;
          this.particles.push({gfx:g,vx:dx*speed+(Math.random()-0.5)*2,vy:dy*speed+(Math.random()-0.5)*2-2,life:0.9,decay:0.03+Math.random()*0.02});
        }
      });
    }

    // Tier 3 (REN 6+): ボード全体フラッシュ + 螺旋
    if(ren>=6&&settings.quality!=='low'&&settings.quality!=='minimum'){
      // Board edge glow flash
      if(this.boardBorder){
        this.boardBorder.tint=renColor;
        this.boardBorder.alpha=0.95;

        this._borderNormal=false;
        setTimeout(()=>{if(this.boardBorder){this._borderNormal=false;}},150);
      }
      // Screen flash overlay
      this._flashAlpha=Math.min(1.5, this._flashAlpha+0.4*intensity);
      this.flashGfx.beginFill(renColor, 0.25*intensity);
      this.flashGfx.drawRect(-BOARD_W*0.1, -BOARD_H*0.1, BOARD_W*1.2, BOARD_H*1.2);
      this.flashGfx.endFill();
      // 螺旋パーティクル
      if(settings.particles==='high'){
        const spiralN=Math.floor((8+ren*1.5)/2);
        for(let i=0;i<spiralN;i++){
          const angle=(i/spiralN)*Math.PI*2;
          const r2=30+ren*5;
          const g=new PIXI.Graphics();
          const sz=2+Math.random()*3;
          g.beginFill(renColor,0.95);g.drawCircle(0,0,sz);g.endFill();
          g.x=cx+Math.cos(angle)*r2;g.y=cy+Math.sin(angle)*r2;
          this.effectsLayer.addChild(g);
          const speed=3+ren*0.5+Math.random()*2;
          const outDir=angle+Math.PI*0.5; // tangential
          this.particles.push({gfx:g,vx:Math.cos(outDir)*speed+(Math.random()-0.5)*2,vy:Math.sin(outDir)*speed-3,life:1,decay:0.02+Math.random()*0.02});
        }
      }
    }

    // Tier 4 (REN 9+): ULTRA フルスクリーン雷 + 爆発
    if(ren>=9&&settings.quality==='ultra'){
      // Extra lightning bolts from board edges
      this._triggerLightning(10);
      this._b2bCount=Math.max(this._b2bCount||0, 5); // force intense lightning color
      // Massive burst from center
      if(settings.particles==='high'){
        const n=20;
        for(let i=0;i<n;i++){
          const sz=Math.random()*7+2;
          const g=this._fxSpriteAcquire(i%2===0?'circle':'glow',this.effectsLayer,i%3===0?0xffffff:renColor);
          g.width=sz*2;g.height=sz*2;g.alpha=0.95;
          g.x=cx+(Math.random()-0.5)*BOARD_W;
          g.y=cy+(Math.random()-0.5)*BOARD_H*0.6;
          const angle=Math.random()*Math.PI*2;
          const speed=4+Math.random()*8;
          this._addFxParticle({gfx:g,_fxSp:true,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed-4,life:1,decay:0.018+Math.random()*0.018});
        }
        // Shockwave rings（旧rAFループを統合）
        for(let k=0;k<3;k++){
          setTimeout(()=>{
            if(!this.effectsLayer)return;
            const sw=new PIXI.Graphics();sw.lineStyle(3+k,renColor,0.9);sw.drawCircle(0,0,6);
            sw.x=cx;sw.y=cy;this.effectsLayer.addChild(sw);
            this._addFxParticle({gfx:sw,vx:0,vy:0,life:1,decay:0,_ring:{rr:6,vr:(10+k*4)/16.7,ra:0.9,va:0.055/16.7,lw:3+k,col:renColor}});
          }, k*80);
        }
      }
    }

    // REN表示をかっこよく更新（ren数に応じてサイズ・色変化）
    this._showRenDisplay(ren, renColor, intensity);
  }

  // REN数をかっこよく画面左側に大きく表示
  _showRenDisplay(ren, color, intensity){
    if(settings.quality==='minimum') return;
    // 既存のRENラベルを削除
    if(this._renDisplayGfx){try{this._renDisplayGfx.destroy();}catch(e){}this._renDisplayGfx=null;}
    if(this._renLabelText){try{this._renLabelText.destroy();}catch(e){}this._renLabelText=null;}
    if(this._renNumText){try{this._renNumText.destroy();}catch(e){}this._renNumText=null;}

    const fontSize=Math.min(20+ren*4, 72); // 続くほど大きく
    const lx=this.mainBX-130;
    const ly=this.mainBY+BOARD_H*0.4;

    // 背景グロー
    if(settings.quality!=='low'){
      const bg=new PIXI.Graphics();
      const glowR=fontSize*1.5*intensity;
      bg.beginFill(color,0.12*intensity);bg.drawCircle(0,0,glowR);bg.endFill();
      bg.beginFill(color,0.06*intensity);bg.drawCircle(0,0,glowR*1.8);bg.endFill();
      bg.x=lx;bg.y=ly;
      this.effectsLayer.addChild(bg);
      this._renDisplayGfx=bg;
    }

    const numStyle=new PIXI.TextStyle({fontFamily:'Orbitron',fontSize,fill:color,fontWeight:'900',
      dropShadow:true,dropShadowColor:color,dropShadowDistance:0,dropShadowBlur:Math.min(30,8+ren*2),
      letterSpacing:2});
    const renNum=new PIXI.Text(ren.toString(),numStyle);
    renNum.anchor.set(0.5);renNum.x=lx;renNum.y=ly;
    renNum.alpha=0;renNum.scale.set(2);
    this.app.stage.addChild(renNum);
    this._renNumText=renNum;

    const lblStyle=new PIXI.TextStyle({fontFamily:'Orbitron',fontSize:Math.min(11+ren,18),fill:color,fontWeight:'700',letterSpacing:4,
      dropShadow:true,dropShadowColor:color,dropShadowDistance:0,dropShadowBlur:6});
    const renLbl=new PIXI.Text('REN',lblStyle);
    renLbl.anchor.set(0.5);renLbl.x=lx;renLbl.y=ly-fontSize*0.9;
    renLbl.alpha=0;
    this.app.stage.addChild(renLbl);
    this._renLabelText=renLbl;

    // ポップインアニメ
    let t=0;
    const pop=()=>{
      t+=16;const p=Math.min(1,t/200);const ease=1-(1-p)*(1-p);
      renNum.scale.set(2-ease);renNum.alpha=ease;
      renLbl.alpha=ease;
      if(p<1)requestAnimationFrame(pop);
    };
    requestAnimationFrame(pop);

    // 自動フェードアウト
    setTimeout(()=>{
      let ft=0;
      const fade=()=>{
        ft+=16;const p=Math.min(1,ft/600);
        renNum.alpha=1-p;renLbl.alpha=1-p;
        if(this._renDisplayGfx)this._renDisplayGfx.alpha=(1-p)*0.12*intensity;
        if(p<1)requestAnimationFrame(fade);
        else{
          try{renNum.destroy();}catch(e){}try{renLbl.destroy();}catch(e){}
          if(this._renDisplayGfx){try{this._renDisplayGfx.destroy();}catch(e){}this._renDisplayGfx=null;}
          this._renNumText=null;this._renLabelText=null;
        }
      };
      requestAnimationFrame(fade);
    }, 1200);
  }

  // T-SPIN DOUBLE/TRIPLE 専用塊エフェクト
  _spawnTSpinChunks(cleared,chunkCount,color){
    const centerY=this._getClearRowsCenterY(cleared);
    const cx=this.mainBX+BOARD_W/2;
    for(let k=0;k<chunkCount;k++){
      // 各塊：角度を均等に分散
      const angle=(k/chunkCount)*Math.PI*2 - Math.PI/2;
      const g=new PIXI.Graphics();
      const sz=10+Math.random()*6;
      g.beginFill(color,0.95);
      g.drawRoundedRect(-sz/2,-sz/2,sz,sz,3);
      g.endFill();
      g.beginFill(0xffffff,0.5);
      g.drawRect(-sz/2,-sz/2,sz,4);
      g.endFill();
      // ラインアウトライン
      g.lineStyle(1.5,0xffffff,0.8);
      g.drawRoundedRect(-sz/2,-sz/2,sz,sz,3);
      g.lineStyle(0);
      g.x=cx;g.y=centerY;
      this.effectsLayer.addChild(g);
      const speed=6+Math.random()*4;
      this._lightningBolts.push({
        gfx:g,
        vx:Math.cos(angle)*speed,
        vy:Math.sin(angle)*speed-2,
        life:1,
        decay:0.025+Math.random()*0.015,
        rot:Math.random()*0.3-0.15,
        isChunk:true
      });
    }
  }

  // テトリス消し: 枠の4辺から「くの字」の棒が重力で落下する演出
  _spawnBorderBreakEffect(lineCount){
    if(settings.quality==='minimum'||settings.quality==='low')return;
    const sc2=this._uiScale||1;
    const bx=this.mainBX, by=this.mainBY;
    const bw=BOARD_W*sc2, bh2=BOARD_H*sc2;
    const numRods=settings.particles==='high'?14:8;
    // 枠の4辺からランダムにスポーン
    for(let i=0;i<numRods;i++){
      const side=Math.floor(Math.random()*4);
      let px,py;
      if(side===0){px=bx+Math.random()*bw;py=by;} // 上辺
      else if(side===1){px=bx+Math.random()*bw;py=by+bh2;} // 下辺
      else if(side===2){px=bx;py=by+Math.random()*bh2;} // 左辺
      else{px=bx+bw;py=by+Math.random()*bh2;} // 右辺
      // くの字の棒を描画（2本のセグメントを中心で折り曲げ）
      const g=new PIXI.Graphics();
      const len=CELL*(0.5+Math.random()*0.6)*sc2;
      const bendAngle=(Math.random()-0.5)*1.2; // 折れ曲がり角度
      const col=0x00f5ff;
      const col2=0xffffff;
      g.lineStyle(2,col,0.95);
      // 第1セグメント (中心から)
      const seg1X=Math.cos(bendAngle)*len*0.5;
      const seg1Y=-Math.sin(bendAngle)*len*0.5;
      g.moveTo(0,0);g.lineTo(seg1X,seg1Y);
      // 第2セグメント (折れ曲がって)
      const seg2Angle=bendAngle+(Math.random()-0.5)*1.5;
      const seg2X=seg1X+Math.cos(seg2Angle)*len*0.5;
      const seg2Y=seg1Y-Math.sin(seg2Angle)*len*0.5;
      g.lineTo(seg2X,seg2Y);
      // 端点に小さい丸
      g.lineStyle(0);
      g.beginFill(col2,0.9);g.drawCircle(0,0,2);g.endFill();
      g.beginFill(col,0.8);g.drawCircle(seg2X,seg2Y,1.5);g.endFill();
      g.x=px;g.y=py;
      this.effectsLayer.addChild(g);
      // 初速: ランダム方向、重力で下に落ちる
      const vx=(Math.random()-0.5)*4+((side===2)?-1:(side===3)?1:0);
      const vy=(Math.random()-0.5)*2+((side===0)?-2:0.5); // 上辺からは上方向に
      const rot=(Math.random()-0.5)*0.18;
      this._lightningBolts.push({
        gfx:g,vx,vy,life:1,decay:0.016+Math.random()*0.01,
        rot,isChunk:true
      });
    }
  }

  // 稲妻ボルトを1本生成: 枠の辺上の点から分岐しながら広がる
  _spawnLightningBolt(startX,startY,dirAngle,color,intensity,branches){
    if(settings.particles==='off')return;
    const maxLen=CELL*(2.5+Math.random()*3)*intensity;
    const numSegs=5+Math.floor(Math.random()*5);
    // 再帰的にジグザグ線を生成してGraphicsに描画
    const drawBolt=(g,x,y,angle,len,depth)=>{
      if(depth<=0||len<4)return;
      const segLen=len/numSegs;
      let cx=x,cy=y;
      for(let i=0;i<numSegs;i++){
        const jitter=(Math.random()-0.5)*len*0.7;
        const nx=cx+Math.cos(angle)*segLen+(Math.random()-0.5)*jitter*0.5;
        const ny=cy+Math.sin(angle)*segLen+jitter;
        g.lineTo(nx,ny);
        // 分岐
        if(depth>1&&Math.random()<0.4){
          const branchAngle=angle+(Math.random()-0.5)*1.4;
          const bg2=new PIXI.Graphics();
          bg2.lineStyle(Math.max(0.5,(g._lineStyle?.width||1)*0.55),color,0.7);
          bg2.moveTo(cx,cy);
          drawBolt(bg2,cx,cy,branchAngle,len*0.45,depth-1);
          bg2.x=0;bg2.y=0;
          this.effectsLayer.addChild(bg2);
          this._lightningBolts.push({gfx:bg2,vx:0,vy:0,life:1,decay:0.04+Math.random()*0.03,rot:0,isChunk:false,isBolt:true});
        }
        cx=nx;cy=ny;
      }
    };
    const sc2=this._uiScale||1;
    const lw=1.2+intensity*1.2;
    const g=new PIXI.Graphics();
    g.lineStyle(lw,color,0.95);
    g.moveTo(startX,startY);
    drawBolt(g,startX,startY,dirAngle,maxLen,branches);
    // グロー (白い細線を重ねる)
    const glow=new PIXI.Graphics();
    glow.lineStyle(lw*0.4,0xffffff,0.5);
    glow.moveTo(startX,startY);
    drawBolt(glow,startX,startY,dirAngle,maxLen*0.9,branches-1);
    this.effectsLayer.addChild(g);
    this.effectsLayer.addChild(glow);
    this._lightningBolts.push({gfx:g,vx:0,vy:0,life:1,decay:0.055+Math.random()*0.03,rot:0,isChunk:false,isBolt:true});
    this._lightningBolts.push({gfx:glow,vx:0,vy:0,life:0.7,decay:0.08,rot:0,isChunk:false,isBolt:true});
  }

  // B2B 雷エフェクト: 枠の周囲をジグザグの雷が走る + 稲妻ボルトを発射
  // ── ブルーム: 盤面を半分解像度RTに描いてブラー+ADD合成 ──
  // ── 耐久ブロック脈動: 数字ブロックのみを毎フレーム軽量再描画 ──
  // 盤面の軽量ハッシュ（変化検出用・全セル走行は低コスト）
  _boardHash(){
    const gs=this.gs;
    if(gs&&typeof gs._boardHash==='function')return gs._boardHash();
    return 0;
  }
  _updateDurablePulse(){
    const dg=this._pulseGfx;if(!dg)return;
    const b=this.gs?this.gs.board:null;
    if(!b){if(this._durableHad){dg.clear();this._durableHad=false;}return;}
    const now=performance.now();
    const pulse=0.5+0.5*Math.sin(now*0.003);
    const d1=[0xcc2266,0xbb2277,0xaa2288,0x992299,0x8822aa,0x772299,0x6633aa,0x5544bb,0x4433cc,0x3322dd];
    const d2=[0xaa2288,0x992299,0x8822aa,0x772299,0xcc2266,0xbb2277,0x5544bb,0x4455cc,0x3344dd,0x2233ee];
    if(this._durableHad===false&&!this._hasDurable){return;} // 耐久ブロックが盤面に無い間は走査・clearをスキップ
    dg.clear();
    let any=false;
    for(let r=0;r<b.length;r++){
      const row=b[r];if(!row)continue;
      for(let c=0;c<row.length;c++){
        const v=row[c];
        if(typeof v!=='number'||v<1||v>10)continue;
        const c1=d1[v-1],c2=d2[v-1];
        const r1=(c1>>16)&0xff,g1=(c1>>8)&0xff,b1=c1&0xff;
        const r2=(c2>>16)&0xff,g2=(c2>>8)&0xff,b2=c2&0xff;
        const r3=Math.floor(r1+(r2-r1)*pulse);
        const g3=Math.floor(g1+(g2-g1)*pulse);
        const b3=Math.floor(b1+(b2-b1)*pulse);
        const col=(r3<<16)|(g3<<8)|b3;
        const sz=CELL-1,dy=(r-HIDDEN)*CELL;
        dg.beginFill(col,1);dg.drawRect(c*CELL+1,dy+1,sz-1,sz-1);dg.endFill();
        dg.beginFill(0xffffff,0.35);dg.drawRect(c*CELL+1,dy+1,sz-1,3);dg.drawRect(c*CELL+1,dy+1,3,sz-1);dg.endFill();
        dg.beginFill(0x000000,0.4);dg.drawRect(c*CELL+1,dy+sz-2,sz-1,2);dg.drawRect(c*CELL+sz-2,dy+1,2,sz-1);dg.endFill();
        if(settings.quality!=='low'&&settings.quality!=='minimum'){dg.lineStyle(1,col,0.45);dg.drawRect(c*CELL+1,dy+1,sz-1,sz-1);dg.lineStyle(0);}
        any=true;
      }
    }
    this._hasDurable=any;
    this._durableHad=any;
  }


  // ── ブルーム: 盤面を半分解像度RTに描いてブラー+ADD合成 ──
  _updateBloom(){
    const spr=this._bloomSpr;
    if(!spr)return;
    const mode=(settings&&settings.bloom)||'off';
    if(mode==='off'||settings.quality==='minimum'){ if(spr.visible)spr.visible=false; return; }
    spr.visible=true;
    spr.alpha=mode==='high'?0.95:0.6;
    // optBloomHalf: 2フレームに1回のみブルーム描画（visible/alphaは毎フレーム維持）
    if(settings.optBloomHalf&&this._frameCounter===0)return;
    try{
      const rt=this._bloomRt;
      this.app.renderer.render(this.boardWrap,{renderTexture:rt,clear:true});
      if(!this._bloomBlurSet){
        this._bloomBlurSet=true;
        const f=spr.filters&&spr.filters[0];
        if(f)f.blur=mode==='high'?18:12;
      }
    }catch(e){}
  }

  // ── ブロック設置: 四芒星の白マークが3〜4個フェードアウト ──
  _star4Texture(){
    if(this._star4Tex)return this._star4Tex;
    const S=64;
    const cv=document.createElement('canvas');cv.width=S;cv.height=S;
    const ctx=cv.getContext('2d');
    const cx=S/2,cy=S/2,R=S*0.46,r=S*0.13;
    const mk=(rad,alpha)=>{
      ctx.beginPath();
      for(let i=0;i<8;i++){
        const ang=-Math.PI/2+i*Math.PI/4;
        const rr=i%2===0?rad:r;
        const px=cx+Math.cos(ang)*rr,py=cy+Math.sin(ang)*rr;
        if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);
      }
      ctx.closePath();
      ctx.fillStyle='rgba(255,255,255,'+alpha+')';
      ctx.fill();
    };
    mk(R,0.35); // 外側の薄いグロー
    mk(R*0.72,0.9); // 明るいコア
    try{ this._star4Tex=PIXI.Texture.from(cv); }catch(e){ this._star4Tex=PIXI.Texture.WHITE; }
    return this._star4Tex;
  }
  onLockStar(cells){
    if(settings.particles==='off')return;
    if(!Array.isArray(cells)||!cells.length)return;
    if(!this._lockStarCont){
      this._lockStarCont=new PIXI.Container();
      this.root.addChild(this._lockStarCont);
      this._lockStars=[];
      this._lockStarPool=[];
    }
    const _fr=fxRate(); if(_fr<=0)return;
    const sc=this._uiScale||1;
    const cell=CELL*sc;
    const n=Math.max(1,Math.round(4*Math.min(1.5,_fr)));
    for(let i=0;i<n;i++){
      const c=cells[Math.floor(Math.random()*cells.length)];
      const ang=Math.random()*Math.PI*2; // 全方向に散らばる
      const spd=0.04+Math.random()*0.08;
      // プール済みstar4スプライト（旧Graphicsの毎フレームdrawPolygonを廃止）
      let sp=poolPopValid(this._lockStarPool);
      if(!sp){sp=new PIXI.Sprite(fxTexture('star4'));sp.anchor.set(0.5);sp.tint=0xffffff;}
      sp.visible=true;sp.alpha=1;sp.tint=0xffffff;
      sp.x=this.mainBX+c.x*cell+cell/2+(Math.random()*2-1)*cell*0.25;
      sp.y=this.mainBY+(c.y-HIDDEN)*cell+cell/2;
      const size=cell*(0.45+Math.random()*0.35)*(0.5+Math.random()*0.5); // 今の50%までランダム
      sp.width=size;sp.height=size;
      sp.rotation=(Math.random()*2-1)*0.3;
      this._lockStarCont.addChild(sp);
      this._lockStars.push({
        sp,
        life:1, decay:1/(300+Math.random()*150), // 早めに消える
        vx:Math.cos(ang)*spd, vy:Math.sin(ang)*spd
      });
    }
  }
  _updateLockStars(dt){
    if(!this._lockStars||!this._lockStars.length)return;
    for(let i=this._lockStars.length-1;i>=0;i--){
      const p=this._lockStars[i];
      p.life-=p.decay*dt;
      if(p.life<=0||p.sp.destroyed){
        p.sp.visible=false;
        if(!p.sp.destroyed){if(!this._lockStarPool)this._lockStarPool=[];this._lockStarPool.push(p.sp);}
        this._lockStars.splice(i,1);continue;
      }
      p.sp.y+=p.vy*dt;
      p.sp.alpha=p.life*0.45; // 薄め
    }
  }

  // ── ライン消去デブリ: 消したブロックが薄い白の正方形になって落下（少し傾く）。QPではm加速度の影響を受ける ──
  _spawnClearDebris(cleared){
    if(fxRate()<=0)return;
    const _fxD=fxVal('debris');
    if(_fxD<=0)return;
    if(!this._debrisCont){
      this._debrisCont=new PIXI.Container();
      this.root.addChild(this._debrisCont);
      this._debrisParticles=[];
      this._debrisPool=[];
    }
    const sc=this._uiScale||1;
    const cell=CELL*sc;
    const cols=getGameCols();
    for(const ry of cleared){
      const py=this.mainBY+(ry-HIDDEN)*cell; // 盤面描画と同じ(r-HIDDEN)マッピング
      const _frGate=Math.min(1,fxRate())*Math.min(1,_fxD);
      for(let cx=0;cx<cols;cx++){
        if(this._debrisParticles.length>140)break;
        if(Math.random()>_frGate)continue;
        // プール済みスプライト（白い四角・tintなし）。旧Graphicsの毎フレームdrawPolygonを廃止
        let sp=poolPopValid(this._debrisPool);
        if(!sp){sp=new PIXI.Sprite(fxTexture('square'));sp.anchor.set(0.5);}
        sp.visible=true;sp.alpha=1;sp.scale.set(1);sp.rotation=0;sp.tint=0xffffff;
        sp.x=this.mainBX+cx*cell+cell/2+(Math.random()*2-1)*cell*0.2;
        sp.y=py+cell/2;
        sp.width=cell;sp.height=cell;
        sp.rotation=(Math.random()*2-1)*(5*Math.PI/180); // 回転は±5°まで
        this._debrisCont.addChild(sp);
        // ランダムな方向にほんの少しだけ進みながら0.4秒ほどでフェードアウト
        const _da=Math.random()*Math.PI*2;
        const _ds=0.02+Math.random()*0.05;
        this._debrisParticles.push({
          sp,
          vx:Math.cos(_da)*_ds,
          vy:Math.sin(_da)*_ds,
          rotV:0,
          life:1,
          decay:1/(400+Math.random()*100), // 約0.4秒でフェードアウト
          a:0.15+Math.random()*0.13 // 薄め
        });
      }
    }
  }
  _spawnClearTriangles(cleared){
    if(fxRate()<=0)return;
    const _fxT=fxVal('triangles');
    if(_fxT<=0)return;
    const rows=Array.isArray(cleared)?cleared.filter(r=>r!=null):[];
    if(!rows.length)return;
    for(let i=0;i<Math.round(20*_fxT);i++){ // 個別FX倍率を適用
      const sz=3.5+Math.random()*4;
      // フィルム風カラーを白に強く寄せて可視性確保（×0.55の暗色は盤面上で見えなかった）
      const col=this._lighten(_fxFilmColor(),0.65);
      const g=this._fxSpriteAcquire('tri',this.effectsLayer,col);
      g.width=sz;g.height=sz;g.alpha=0.85;
      const r=rows[Math.floor(Math.random()*rows.length)];
      const dr=Math.max(0,r-HIDDEN);
      const fsc=this._uiScale||1;
      g.x=this.mainBX+Math.random()*BOARD_W*fsc;
      g.y=this.mainBY+dr*CELL*fsc+Math.random()*CELL*fsc;
      g.rotation=Math.random()*Math.PI*2;
      const ang=Math.random()*Math.PI*2;
      const spd=2+Math.random()*4;
      // decayはフレームベースのため高FPSで一瞬で消えていた → 寿命を大幅延長
      this._addFxParticle({gfx:g,_fxSp:true,vx:Math.cos(ang)*spd,vy:Math.sin(ang)*spd-1.2,life:1,decay:0.012+Math.random()*0.01,rot:(Math.random()-0.5)*0.35});
    }
  }
  _updateClearDebris(dt){
    if(!this._debrisParticles||!this._debrisParticles.length)return;
    const qp=typeof quickPlayMode!=='undefined'&&quickPlayMode;
    const cs=qp?(Math.max(0,qpStarSpeed||0)):0;
    const flow=qp?(10+cs*300)*0.5*(dt/1000):0; // QPではm加速度の影響で下へ流される（影響は1/2）
    for(let i=this._debrisParticles.length-1;i>=0;i--){
      const p=this._debrisParticles[i];
      p.life-=p.decay*dt;
      if(p.life<=0||p.sp.destroyed){
        p.sp.visible=false;
        if(!p.sp.destroyed){if(!this._debrisPool)this._debrisPool=[];this._debrisPool.push(p.sp);}
        this._debrisParticles.splice(i,1);continue;
      }
      p.sp.x+=p.vx*dt;
      p.sp.y+=p.vy*dt+flow;
      const a=p.a*p.life;
      p.sp.alpha=Math.max(0,Math.min(1,a));
    }
  }

  // B2B: 枠の稲妻の代わりに「90度に2〜3回折れた光る棒」を盤面より上に放出
  // 1-6b2b=黄緑 / 7-20b2b=黄 / 21-?=赤。放出（途切れ）時は白
  _b2bBarColor(b2bCount){
    if(typeof myHasMod==='function'&&myHasMod('warlock')){
      // 赤紫⇔濃いピンクを10ライン毎に入れ替え。各10の間はグラデーションで推移
      const idx=Math.max(0,b2bCount-1);
      const block=Math.floor(idx/10);
      const t=Math.min(1,(idx%10)/9);
      const A=0xc2185b, B=0xff1493; // 赤紫 / 濃いピンク
      const [c0,c1]=(block%2===0)?[A,B]:[B,A];
      const r=Math.round(((c0>>16)&255)+((((c1>>16)&255)-((c0>>16)&255))*t));
      const g=Math.round(((c0>>8)&255)+((((c1>>8)&255)-((c0>>8)&255))*t));
      const b=Math.round((c0&255)+(((c1&255)-(c0&255))*t));
      return (r<<16)|(g<<8)|b;
    }
    if(b2bCount>=100){
      // 100→200: 水色→金色
      const t=Math.min(1,(b2bCount-100)/100);
      const r=Math.round(80+175*t), g=Math.round(230-15*t), b=Math.round(255-255*t);
      return (r<<16)|(g<<8)|b;
    }
    if(b2bCount>=21){
      // 21→100: 赤→水色
      const t=Math.min(1,(b2bCount-21)/79);
      const r=Math.round(255-175*t), g=Math.round(60+170*t), b=Math.round(60+195*t);
      return (r<<16)|(g<<8)|b;
    }
    return b2bCount>=7?0xffd700:0x9dff2e;
  }
  // 相手盤面「本体」のワールド矩形。next/hold/ラベル等を含まない盤面描画領域そのもの。
  // （cont全体のgetBoundsはNEXT/HOLD/文字まで含むため、それを使うとデブリが大きく・上にずれる）
  _opBoardBounds(d){
    try{
      if(d&&d.cont&&d.cont.parent){
        const tl=d.cont.toGlobal(new PIXI.Point(0,0));
        const csx=d.cont.scale.x||1,csy=d.cont.scale.y||1;
        const w=(d.boardW||0)*csx,h=(d.boardH||0)*csy;
        if(w>1&&h>1)return {x:tl.x,y:tl.y,width:w,height:h};
      }
    }catch(e){}
    const csx=d&&d.cont?(d.cont.scale.x||1):1;
    const csy=d&&d.cont?(d.cont.scale.y||1):1;
    return {x:d?d.origX:0,y:d?d.origY:0,width:(d?d.boardW:0)*csx,height:(d?d.boardH:0)*csy};
  }
  // B2Bバッジ中心（root座標）。バッジ非表示時はバッジの定位置を返す
  _b2bBadgeOrigin(){
    const cont=this.b2bBadgeCont;
    if(cont&&cont.visible){
      const bsc=cont.scale.x||1;
      return {x:cont.x+28*bsc,y:cont.y+28*(cont.scale.y||1)};
    }
    const sOffY=this._b2bBadgeSOffY!=null?this._b2bBadgeSOffY:90;
    return {x:this.mainBX-90+28,y:this.mainBY+sOffY+28};
  }
  _spawnB2bBar(color,white,origin,rect){
    if(Math.random()>Math.min(1,fxRate()))return;
    if(!this._b2bBarCont){
      this._b2bBarCont=new PIXI.Container();
      this.root.addChild(this._b2bBarCont);
      this._b2bBars=[];
    }
    const sc=this._uiScale||1;
    const bw=BOARD_W*sc,bh=BOARD_H*sc;
    const bx=this.mainBX,by=this.mainBY;
    let pts;
    let ox,oy; // 放出基準点
    if(origin){
      // origin指定: バッジ等の「周囲」のランダム位置に出現し、90度に2〜3回折れた棒になる
      ox=origin.x;oy=origin.y;
      const ang0=Math.random()*Math.PI*2;
      const rad=(24+Math.random()*18)*sc;
      let x=ox+Math.cos(ang0)*rad,y=oy+Math.sin(ang0)*rad;
      const segLen=(6+Math.random()*9)*sc;
      const bends=2+Math.floor(Math.random()*2);
      let ang=ang0+(Math.random()-0.5)*1.2;
      const side=Math.random()<0.5?1:-1;
      pts=[[x,y]];
      for(let i=0;i<=bends;i++){
        const len=segLen*(0.7+Math.random()*0.6);
        x+=Math.cos(ang)*len;y+=Math.sin(ang)*len;
        pts.push([x,y]);
        ang+=side*Math.PI/2;
      }
    }else{
      // 左右の枠上に配置し、枠に沿ってジグザグに走る棒（散らばらない）。rect指定時はその盤面の枠
      const R=rect||{x:bx,y:by,width:bw,height:bh};
      const side=Math.floor(Math.random()*2);
      const edgeX=side===0?R.x:R.x+R.width;
      const inward=side===0?1:-1;
      const segLen=(7+Math.random()*11)*sc; // 大きさは半分
      const bends=2+Math.floor(Math.random()*2); // 90度に2〜3回折れる
      let sy=R.y+segLen*2+Math.random()*Math.max(1,R.height-segLen*4);
      let x=edgeX,y=sy;
      let alongVert=true; // 枠に沿って縦→折れで横→縦…
      let inDir=inward;
      pts=[[x,y]];
      for(let i=0;i<=bends;i++){
        const len=segLen*(0.7+Math.random()*0.6);
        if(alongVert){ y+=len; } else { x+=inDir*len; inDir=-inDir; }
        pts.push([x,y]);
        alongVert=!alongVert;
      }
    }
    // プール再利用（20倍の量でもGCが溜まらないように）
    let g=white?null:poolPopValid(this._b2bBarPool);
    if(!g){ g=new PIXI.Graphics(); g.blendMode=PIXI.BLEND_MODES.ADD; }
    g.visible=true;g.clear();
    g.x=0;g.y=0;g.rotation=0;g.alpha=1; // プール再利用時は位置・回転・透明度をリセット（旧ドリフトが残ると散らばる/画面外になる）
    // 光る色合い: 外側グロー→中間→明るいコアの3重ストローク
    const col=white?0xffffff:color;
    const core=white?0xffffff:this._lighten(col,0.55);
    g.lineStyle(5,col,0.16);
    g.moveTo(pts[0][0],pts[0][1]);
    for(const [px,py] of pts.slice(1))g.lineTo(px,py);
    g.lineStyle(2.4,col,0.5);
    g.moveTo(pts[0][0],pts[0][1]);
    for(const [px,py] of pts.slice(1))g.lineTo(px,py);
    g.lineStyle(1.1,core,0.95);
    g.moveTo(pts[0][0],pts[0][1]);
    for(const [px,py] of pts.slice(1))g.lineTo(px,py);
    this._b2bBarCont.addChild(g);
    // バッジ（不透明な円・毎フレーム最前面化される）の裏に隠れないよう棒コンテナを最前面へ
    if(this.b2bBadgeCont&&this.b2bBadgeCont.parent===this.root&&this._b2bBarCont.parent===this.root){
      this.root.addChild(this._b2bBarCont);
    }
    // m加速度が出た瞬間の下がる速度を決める（大きいほど即座に下がる）
    const cs=Math.max(0,qpStarSpeed||0);
    let vx0,vy0;
    if(origin){
      // origin指定: 出現位置からほぼ動かず、わずかにランダム漂ってその場でフェードアウト
      const drift=0.008+Math.random()*0.02;
      vx0=(Math.random()*2-1)*drift;
      vy0=(Math.random()*2-1)*drift;
    }else if(white){
      // 放出: 盤面中心から外へ飛び散る（棒の発生位置基準）
      const dx=pts[pts.length-1][0]-(bx+bw/2), dy=pts[pts.length-1][1]-(by+bh/2);
      const dd=Math.sqrt(dx*dx+dy*dy)||1;
      const burst=0.18+Math.random()*0.22;
      vx0=(dx/dd)*burst+(Math.random()*2-1)*0.05;
      vy0=(dy/dd)*burst+(Math.random()*2-1)*0.05;
    }else{
      vx0=(Math.random()*2-1)*0.02;
      vy0=cs*0.48+(Math.random()*2-1)*0.015; // 加速度の影響4倍
    }
    this._b2bBars.push({g,life:1,decay:1/700,ph:Math.random()*Math.PI*2,
      vx:vx0,vy:vy0,grav:false});
  }
  // ── 汎用スプライトプール（Graphicsの都度生成/破棄を排除しバッチングを効かせる） ──
  _fxSpriteAcquire(kind,parent,tint,blendMode){
    if(!this._fxSpritePool)this._fxSpritePool=[];
    return fxPoolAcquire(this._fxSpritePool,kind,parent||this.effectsLayer,tint,blendMode);
  }
  _fxSpriteRelease(sp){
    if(!this._fxSpritePool)this._fxSpritePool=[];
    fxPoolRelease(this._fxSpritePool,sp);
  }
  // this.particles への追加（上限超過時は追加済みの粒子を必ず解放して孤立を防ぐ）
  _addFxParticle(p){
    if(this.particles.length>=FX_PARTICLE_MAX){
      // スポーン側は addChild 済みで呼ぶため、ここで必ず親から除去/プール返却する
      this._releaseFxParticle(p);
      return false;
    }
    this.particles.push(p);return true;
  }
  // 粒子の解放（プール対象はプールへ、それ以外は破棄）
  _releaseFxParticle(p){
    if(!p)return;
    if(p._fxSp){this._fxSpriteRelease(p.gfx);}
    else if(p._glint){
      // mask+streak付きコンテナは再利用のためプールへ（cont・maskの両方を親から必ず除去）
      const it=p._glint;
      try{if(p.gfx.parent)p.gfx.parent.removeChild(p.gfx);}catch(e){}
      try{if(it.mask&&it.mask.parent)it.mask.parent.removeChild(it.mask);}catch(e){}
      p.gfx.mask=null;
      p.gfx.visible=false;
      if(!this._glintPool)this._glintPool=[];
      if(this._glintPool.length<64)this._glintPool.push(it);
    }
    else if(p._mask){try{if(p.gfx.parent)p.gfx.parent.removeChild(p.gfx);}catch(e){}try{p._mask.destroy();}catch(e){}try{p.gfx.destroy();}catch(e){}}
    else{try{if(p.gfx.parent)p.gfx.parent.removeChild(p.gfx);}catch(e){}try{p.gfx.destroy();}catch(e){}}
  }
  _lighten(col,t){
    const r=(col>>16)&255,g1=(col>>8)&255,b=col&255;
    const r2=Math.round(r+(255-r)*t), g2=Math.round(g1+(255-g1)*t), b2=Math.round(b+(255-b)*t);
    return (r2<<16)|(g2<<8)|b2;
  }
  // B2B解除ポップ時: バッジから出る白色の湯気
  _spawnBadgeSteam(){
    if(!this._b2bBarCont){
      this._b2bBarCont=new PIXI.Container();
      this.root.addChild(this._b2bBarCont);
      this._b2bBars=[];
    }
    if(!this._b2bBlobPool)this._b2bBlobPool=[];
    let sp=poolPopValid(this._b2bBlobPool);
    if(!sp){ sp=new PIXI.Sprite(this._qpSteamTex||qpSteamTextureMake()); sp.anchor.set(0.5); sp.blendMode=PIXI.BLEND_MODES.ADD; }
    sp.visible=true;sp.tint=0xffffff;
    const bsc=this.b2bBadgeCont?(this.b2bBadgeCont.scale.x||1):1;
    const bscY=this.b2bBadgeCont?(this.b2bBadgeCont.scale.y||1):1;
    const cx=this.b2bBadgeCont?this.b2bBadgeCont.x+28*bsc:this.mainBX;
    const cy=this.b2bBadgeCont?this.b2bBadgeCont.y+28*bscY:this.mainBY;
    sp.x=cx+(Math.random()*2-1)*14;
    sp.y=cy+(Math.random()*2-1)*14;
    sp.scale.set((10+Math.random()*16)/32);
    this._b2bBarCont.addChild(sp);
    const a=Math.random()*Math.PI*2;
    const spd=0.03+Math.random()*0.08;
    if(!this._b2bBlobParticles)this._b2bBlobParticles=[];
    this._b2bBlobParticles.push({sp,life:1,decay:1/700,ph:Math.random()*Math.PI*2,
      vx:Math.cos(a)*spd,vy:Math.sin(a)*spd-0.06,a:0.5+Math.random()*0.3});
  }
  _updateB2bBars(dt){
    if(!this._b2bBars||!this._b2bBars.length)return;
    for(let i=this._b2bBars.length-1;i>=0;i--){
      const b=this._b2bBars[i];
      b.life-=b.decay*dt;
      if(b.life<=0||b.g.destroyed){
        b.g.visible=false;
        if(!b.g.destroyed){if(!this._b2bBarPool)this._b2bBarPool=[];this._b2bBarPool.push(b.g);}
        this._b2bBars.splice(i,1); continue;
      }
      b.ph+=dt*0.02;
      b.g.x+=b.vx*dt;
      b.g.y+=b.vy*dt;
      b.g.alpha=(0.45+0.55*Math.abs(Math.sin(b.ph*6)))*b.life;
    }
  }
  _triggerLightning(b2bCount){
    if(settings.quality==='low'||settings.quality==='minimum')return;
    if(b2bCount<5)return; // B2B5以上から発動
    const _fxB=fxVal('b2bBurst');
    if(_fxB<=0)return;
    // B2Bカウント更新時: 棒＋粒クラスタを盤面の枠から放出（枠に沿って流れる）
    const color=this._b2bBarColor(b2bCount);
    const num=Math.floor((b2bCount>=21?106:b2bCount>=7?80:54)*2/3*Math.min(1,_fxB)); // 棒は現在の3分の2
    for(let i=0;i<num;i++)this._spawnB2bBar(color);
    // 棒に加えて粒子を集めたテクスチャ（湯気参考）も放出（1.5倍に増量）
    const nb=Math.floor((b2bCount>=21?40:b2bCount>=7?30:20)*1.5*Math.min(1,_fxB));
    for(let i=0;i<nb;i++)this._spawnB2bBlob(color);
  }
  // B2B演出用の粒クラスタ（湯気テクスチャを色付けしたもの）。origin指定時はその位置から、rect指定時はその盤面の枠から放出
  _spawnB2bBlob(color,white,origin,rect){
    if(!this._b2bBarCont){
      this._b2bBarCont=new PIXI.Container();
      this.root.addChild(this._b2bBarCont);
      this._b2bBars=[];
    }
    const sc=this._uiScale||1;
    const bw=BOARD_W*sc,bh=BOARD_H*sc;
    const bx=this.mainBX,by=this.mainBY;
    let sx,sy;
    if(origin){
      // バッジ等の「周囲」のランダム位置に出現
      const ang0=Math.random()*Math.PI*2;
      const rad=(20+Math.random()*24)*sc;
      sx=origin.x+Math.cos(ang0)*rad;
      sy=origin.y+Math.sin(ang0)*rad;
    }else if(rect){
      const side=Math.floor(Math.random()*2);
      if(side===0){sx=rect.x;sy=rect.y+Math.random()*rect.height;}
      else{sx=rect.x+rect.width;sy=rect.y+Math.random()*rect.height;}
    }else{
      const side=Math.floor(Math.random()*2);
      if(side===0){sx=bx;sy=by+Math.random()*bh;}
      else{sx=bx+bw;sy=by+Math.random()*bh;}
    }
    let sp;
    if(!this._b2bBlobPool)this._b2bBlobPool=[];
    sp=poolPopValid(this._b2bBlobPool);
    if(!sp){ sp=new PIXI.Sprite(this._qpSteamTex||qpSteamTextureMake()); sp.anchor.set(0.5); sp.blendMode=PIXI.BLEND_MODES.ADD; }
    sp.visible=true;
    sp.tint=white?0xffffff:color;
    sp.x=sx;sp.y=sy;
    sp.scale.set((14+Math.random()*22)/32);
    this._b2bBarCont.addChild(sp);
    // バッジの裏に隠れないよう最前面化
    if(this.b2bBadgeCont&&this.b2bBadgeCont.parent===this.root&&this._b2bBarCont.parent===this.root){
      this.root.addChild(this._b2bBarCont);
    }
    const cs=Math.max(0,qpStarSpeed||0);
    let vx0,vy0;
    if(origin){
      // origin指定: わずかにランダム漂ってその場でフェードアウト
      const drift=0.01+Math.random()*0.025;
      vx0=(Math.random()*2-1)*drift;
      vy0=(Math.random()*2-1)*drift-0.005;
    }else if(white){
      const dx=sx-(bx+bw/2), dy=sy-(by+bh/2);
      const dd=Math.sqrt(dx*dx+dy*dy)||1;
      const burst=0.16+Math.random()*0.2;
      vx0=(dx/dd)*burst+(Math.random()*2-1)*0.05;
      vy0=(dy/dd)*burst+(Math.random()*2-1)*0.05+cs*0.48; // 解除エフェクトも加速度の影響を受ける
    }else{
      vx0=(Math.random()*2-1)*0.03;
      vy0=cs*0.48+(Math.random()*2-1)*0.02;
    }
    if(!this._b2bBlobParticles)this._b2bBlobParticles=[];
    this._b2bBlobParticles.push({sp,life:1,decay:1/650,ph:Math.random()*Math.PI*2,vx:vx0,vy:vy0,a:0.5+Math.random()*0.3});
  }
  _updateB2bBlobs(dt){
    if(!this._b2bBlobParticles||!this._b2bBlobParticles.length)return;
    for(let i=this._b2bBlobParticles.length-1;i>=0;i--){
      const b=this._b2bBlobParticles[i];
      b.life-=b.decay*dt;
      if(b.life<=0||b.sp.destroyed){
        b.sp.visible=false;
        if(!b.sp.destroyed){if(!this._b2bBlobPool)this._b2bBlobPool=[];this._b2bBlobPool.push(b.sp);}
        this._b2bBlobParticles.splice(i,1); continue;
      }
      b.ph+=dt*0.01;
      b.sp.x+=b.vx*dt;
      b.sp.y+=b.vy*dt;
      b.sp.alpha=b.a*b.life*(0.7+0.3*Math.sin(b.ph*5));
    }
  }

  _drawLightning(dt){
    if(!this.lightningGfx)return;
    if(this._lightningTimer>0){
      this._lightningTimer-=dt;
      const g=this.lightningGfx;g.clear();
      const intensity=this._b2bIntensity||0.7;
      const b2b=this._b2bCount||1;
      // B2B3以上=緑, B2B8以上=青, breakFlash=白
      const lCol=this._lightningBreakFlash?0xffffff:b2b>=8?0x0088ff:b2b>=5?0x44ddff:b2b>=3?0x00ff88:0xffbe0b;
      g.alpha=intensity*(0.6+0.4*Math.random());
      // 枠の外側ワールド座標で描画
      const sc=this._uiScale||1;
      const ox=this.mainBX-2,oy=this.mainBY;
      const bw=BOARD_W*sc+4,bh=BOARD_H*sc+4;
      const segs=6+Math.floor(b2b*1.5);
      // B2Bが高いほど振れ幅大きく
      const amp=Math.min(3+b2b*1.5, 20);
      const lw=1.5+Math.min(b2b*0.5,4);
      // 外側枠ライン (枠border外3px)
      const pad=3+Math.min(b2b*0.5,6);
      g.lineStyle(lw,lCol,0.9);
      this._drawZigzag(g,ox-pad,oy-pad,ox+bw+pad,oy-pad,segs,amp,'h');
      this._drawZigzag(g,ox-pad,oy+bh+pad,ox+bw+pad,oy+bh+pad,segs,amp,'h');
      this._drawZigzag(g,ox-pad,oy-pad,ox-pad,oy+bh+pad,segs,amp,'v');
      this._drawZigzag(g,ox+bw+pad,oy-pad,ox+bw+pad,oy+bh+pad,segs,amp,'v');
      // B2B3以上: 内側にも薄い追加ライン
      if(b2b>=3){
        g.lineStyle(lw*0.6,lCol,0.4*Math.random());
        this._drawZigzag(g,ox,oy,ox+bw,oy,segs,amp*0.5,'h');
        this._drawZigzag(g,ox,oy+bh,ox+bw,oy+bh,segs,amp*0.5,'h');
        this._drawZigzag(g,ox,oy,ox,oy+bh,segs,amp*0.5,'v');
        this._drawZigzag(g,ox+bw,oy,ox+bw,oy+bh,segs,amp*0.5,'v');
      }
      // B2B5以上: コーナーグロー
      if(b2b>=5){
        const glowCol=b2b>=8?0x88eeff:0x44ffcc;
        g.lineStyle(lw*1.2,glowCol,0.55*Math.random());
        const cr=16+b2b*2;
        // 4コーナーにアーク
        for(const [cx,cy,sa] of [[ox-pad,oy-pad,-Math.PI/2],[ox+bw+pad,oy-pad,0],[ox+bw+pad,oy+bh+pad,Math.PI/2],[ox-pad,oy+bh+pad,Math.PI]]){
          g.arc(cx,cy,cr,sa,sa+Math.PI/2);
        }
      }
      // B2B8以上: 追加の外側ラインと放電エフェクト
      if(b2b>=8){
        g.lineStyle(lw*0.8,0x44bbff,0.45*Math.random());
        const pad2=pad+8;
        this._drawZigzag(g,ox-pad2,oy-pad2,ox+bw+pad2,oy-pad2,segs+4,amp*1.4,'h');
        this._drawZigzag(g,ox-pad2,oy+bh+pad2,ox+bw+pad2,oy+bh+pad2,segs+4,amp*1.4,'h');
        this._drawZigzag(g,ox-pad2,oy-pad2,ox-pad2,oy+bh+pad2,segs+4,amp*1.4,'v');
        this._drawZigzag(g,ox+bw+pad2,oy-pad2,ox+bw+pad2,oy+bh+pad2,segs+4,amp*1.4,'v');
      }
    } else {
      if(this.lightningGfx.alpha>0){
        this.lightningGfx.alpha*=0.75;
        if(this.lightningGfx.alpha<0.03)this.lightningGfx.clear();
      }
    }
  }

  _drawZigzag(g,x1,y1,x2,y2,segs,amp,dir){
    g.moveTo(x1,y1);
    for(let i=1;i<=segs;i++){
      const t=i/segs;
      const offset=(Math.random()-0.5)*2*amp;
      const px=x1+(x2-x1)*t + (dir==='h'?0:offset);
      const py=y1+(y2-y1)*t + (dir==='v'?0:offset);
      g.lineTo(px,py);
    }
    g.lineTo(x2,y2);
  }

  // おじゃまグループ追加時のシェイク（行数に応じた振動）
  onGarbageRowAdded(count=1){
    if(settings.shake==='on'){
      const power=Math.min(12,4.5+count*2.25); // 1.5倍強度
      this.shakePower=Math.max(this.shakePower,power);
      clearTimeout(this._garbageShakePulse);
      this._garbageShakePulse=setTimeout(()=>{
        this.shakePower=Math.max(this.shakePower,power*0.7);
      },40); // 1.5倍速（60ms→40ms）
    }
    // ガベージフラッシュ: 枠を赤く再描画
    if(this.boardBorder){
      this.boardBorder.tint=0xff3333;
      this.boardBorder.alpha=1.0;

    }
    this._garbageFlashing=true;
    this._borderNormal=false;
    setTimeout(()=>{if(this.boardBorder){
      this._garbageFlashing=false;
      this._borderNormal=false; // force redraw next frame
    }},133);
  }

  onGarbageApplied(lines){
    // シェイクはonGarbageRowAddedで行う
  }

  // 4ライン以上送った時、相手の盤面近くに赤い数字を表示
  // startX, startY: 画面座標での開始位置（ミノ設置位置など）。未指定時は相手ボード上部中央
  // totalAtk: コンボ中の累積火力。表示は累積値のみ
  showOpponentAttackNumber(pid, attack, startX, startY, totalAtk){
    const d=this.opBoardData[pid];
    if((!d||d.dead)&&(startX==null||startY==null))return;
    const displayVal = totalAtk > 1 ? totalAtk : attack;
    if(displayVal>=0)return; // 相殺表示専用（旧+X数字は廃止）
    // デフォルト位置も実際の描画矩形基準で算出
    const _def=(d&&this._opBoardBounds)?this._opBoardBounds(d):null;
    const defaultX = _def?_def.x+_def.width/2:(d?d.origX+d.boardW/2:(startX||0));
    const defaultY = _def?_def.y-12:(d?d.origY-10:(startY||0));
    const sx = startX !== undefined ? startX : defaultX;
    const sy = startY !== undefined ? startY : defaultY;
    this._spawnCancelTrapezoid(displayVal,sx,sy);
  }

  // 自分の相殺数字: バッジ（黒白数字）と同じくミノを置いた位置から出る
  showOwnCancelNumber(cancelled,lockX,lockY){
    if(!this.effectsLayer)return;
    const gs=this.gs;
    const sc=this._uiScale||1;
    const _lx=(lockX!=null)?lockX:(gs&&gs._lockX!=null?gs._lockX:4);
    const _ly=(lockY!=null)?lockY:(gs&&gs._lockY!=null?gs._lockY:HIDDEN+5);
    const bx=this.mainBX,by=this.mainBY;
    const px=bx+(_lx+3)*CELL*sc;
    const py=by+(_ly-HIDDEN+4.5)*CELL*sc;
    this._spawnCancelTrapezoid(-Math.abs(cancelled||0),px,py);
  }

  // 青い台形相殺数字（明るい青）を共通でスポーン
  _spawnCancelTrapezoid(val,startX,startY){
    const absVal=Math.abs(val);
    const sz=Math.min(20+absVal*3,52);
const cSt=new PIXI.TextStyle({
fontFamily:"'Bebas Neue',sans-serif",fontSize:sz*1.6,
fill:0x33bbff,stroke:0x000000,strokeThickness:3,letterSpacing:4,
lineJoin:'round',fontWeight:'900'
});
    const txt=new PIXI.Text(`${absVal}`,cSt);
    txt.anchor.set(0.5,0.5);
    txt.skew.set(0,0.15);
    txt.yStretch=1.15;
    txt.scale.set(0.2,0.2*1.15);
    const sx = startX, sy = startY;
    txt.x = sx;
    txt.y = sy;
    txt.alpha = 0;
    txt.scale.set(0.2);
    this.effectsLayer.addChild(txt);
    if(!this._customLabels)this._customLabels=[];

    // ランダムな8方向
    const dirs = [
      {x:0,y:-1}, {x:0.7,y:-0.7}, {x:1,y:0}, {x:0.7,y:0.7},
      {x:0,y:1}, {x:-0.7,y:0.7}, {x:-1,y:0}, {x:-0.7,y:-0.7}
    ];
    const dir = dirs[Math.floor(Math.random()*dirs.length)];
    const distance = 90 + Math.random() * 60; // 1.5倍
    const targetX = sx + dir.x * distance;
    const targetY = sy + dir.y * distance;

    const anim={txt,startX:sx,startY:sy,targetX,targetY,alive:true,popT:0,fadeDelay:1000,fadeT:0,fading:false};
    const ALPHA_MAX=0.70;
    this._customLabels.push(anim);
    const update=()=>{
      if(!anim.alive)return;
      if(anim.popT<1){
        anim.popT=Math.min(1,(anim.popT||0)+0.08);
        const e=1-(1-anim.popT)*(1-anim.popT);
        const curX = anim.startX + (anim.targetX - anim.startX) * e;
        const curY = anim.startY + (anim.targetY - anim.startY) * e;
        anim.txt.x = curX;
        anim.txt.y = curY;
        anim.txt.scale.set(0.2 + 0.8 * e,(0.2 + 0.8 * e)*(anim.txt.yStretch||1));
        anim.txt.alpha = e * ALPHA_MAX;
        if(anim.popT>=1){
          anim.txt.scale.set(1,anim.txt.yStretch||1);
          anim.txt.alpha = ALPHA_MAX;
          anim.fadeDelay = performance.now() + 1000;
        }
        requestAnimationFrame(update);
        return;
      }
      if(!anim.fading&&performance.now()<anim.fadeDelay){requestAnimationFrame(update);return;}
      if(!anim.fading){anim.fading=true;anim.fadeT=0;}
      anim.fadeT+=0.03;
      anim.txt.y -= 0.5;
      anim.txt.alpha=Math.max(0,ALPHA_MAX*(1-anim.fadeT));
      if(anim.txt.alpha<=0){anim.alive=false;try{anim.txt.destroy();}catch(e){}this._customLabels=this._customLabels.filter(l=>l!==anim);return;}
      requestAnimationFrame(update);
    };
    requestAnimationFrame(update);
  }

  // B2B break: 枠からスパークルが上に上がりながらフェードアウト
  onB2BBreak(b2bCount){
    // B2B解除時のライン送信は4以上溜まっている時のみ（矢印はB2Bカウンターから飛ばす）
    if(b2bCount>=4){
      this.showAttackBadge(b2bCount,'b2b_break',this._lockX,this._lockY);
      this._spawnMyB2BBreakMarkers(b2bCount);
      if(settings.quality!=='low'&&settings.quality!=='minimum')this._spawnB2BBreakArrows(b2bCount);
    }
    if(settings.quality==='low'||settings.quality==='minimum')return;
    const sc=this._uiScale||1;
    const bx=this.mainBX,by=this.mainBY;
    const bw=BOARD_W*sc,bh=BOARD_H*sc;
    const count=Math.min(12+b2bCount*4,40);
    const colors=[0xffbe0b,0xff8c00,0xffffff,0xffdd44];
    for(let i=0;i<count;i++){
      const side=Math.floor(Math.random()*4);
      let sx,sy,vx,vy;
      if(side===0){sx=bx+Math.random()*bw;sy=by;vx=(Math.random()-0.5)*2;vy=-(1+Math.random()*3);}
      else if(side===1){sx=bx+Math.random()*bw;sy=by+bh;vx=(Math.random()-0.5)*2;vy=-(2+Math.random()*4);}
      else if(side===2){sx=bx;sy=by+Math.random()*bh;vx=Math.random()*2;vy=-(1+Math.random()*3);}
      else{sx=bx+bw;sy=by+Math.random()*bh;vx=-Math.random()*2;vy=-(1+Math.random()*3);}
      const color=colors[Math.floor(Math.random()*colors.length)];
      const size=1.5+Math.random()*3;
      const g=this._fxSpriteAcquire(Math.random()>0.5?'circle':'square',this.effectsLayer,color);
      g.width=size*2;g.height=size*2;
      g.x=sx;g.y=sy;
      const life=0.6+Math.random()*0.8;
      this._addFxParticle({gfx:g,_fxSp:true,vx:vx+(Math.random()-0.5)*1.5,vy:vy-1,life:life,decay:0.025+Math.random()*0.025,rot:(Math.random()-0.5)*0.12});
    }
  }

  // ── 攻撃バッジ（枠上の数字表示） ──────────────────────────────
  // attack>=4, B2B break, REN 時に盤面近くに大きな数字
  // 背景無し、3D押し出しテキスト、次の手まで持続
showAttackBadge(value, type, lockX, lockY){
  // 累積ウィンドウ: 攻撃バッジ(黒白の数字)は「実際に送信した攻撃(net)」のみを加算。
  // 相殺で消えた分は攻撃値から既に減算済み。ren/b2b_breakは専用累積で攻撃累積を汚染しない
  const _own=(type==='ren')?'_renBadge':(type==='b2b_break')?'_b2bBadge':'_atkNum';
    // 1.5秒以内の累積ライン数
    const now=performance.now();
    if(!this[_own+'WindowStart']||now-this[_own+'WindowStart']>=1500){
    this[_own+'WindowStart']=now;
    this[_own+'Cumulative']=0;
  }
  this[_own+'WindowStart']=now;
  this[_own+'Cumulative']=(this[_own+'Cumulative']||0)+value;
  const cum=this[_own+'Cumulative'];

    // 累積6ライン以上なら魚眼+白リング（onBigAttackRippleと同じ演出）
  if(cum>=10&&_own==='_atkNum'&&renderer&&renderer.onBigAttackRipple){
      renderer.onBigAttackRipple(value,lockX,lockY,this._lockType,this._lockRot);
    }

    this._badgeValue=cum;
    this._badgeType=type;
    this._badgeActive=true;
    this._badgeFading=false;
    this._badgeFlashCount=0;
    // 位置: 消したきっかけミノの位置から少し下
    const gs=this.gs;
    const sc=this._uiScale||1;
    const _lx=(lockX!=null)?lockX:(gs&&gs._lockX!=null?gs._lockX:4);
    const _ly=(lockY!=null)?lockY:(gs&&gs._lockY!=null?gs._lockY:HIDDEN+5);
    const bx=this.mainBX,by=this.mainBY;
    const px=bx+(_lx+3)*CELL*sc;
    const py=by+(_ly-HIDDEN+4.5)*CELL*sc;
    if(!this._badgeCont){
      this._badgeCont=new PIXI.Container();
      this.effectsLayer.addChild(this._badgeCont);
      this._badgeLayers=[];
      // 台形3Dスタイル（Bebas Neue・80px相当・黒塗り・白枠線・影）— 100px×80%
const faceSt=new PIXI.TextStyle({
fontFamily:"'Bebas Neue',sans-serif",
fontSize:Math.round(80*sc),
fill:0x000000,
letterSpacing:4,
lineJoin:'round',
stroke:0xffffff,
strokeThickness:3*sc
});
      const face=new PIXI.Text('',faceSt);
      face.anchor.set(0.5,0.5);
      // 台形パース: 下辺を引き伸ばす（skew.y+で上を狭める）
      face.skew.set(0,0.15); // 縦skewで上窄まりの台形を近似
      face.scale.y=1.15; // 縦引き伸ばし
      this._badgeNumTxt=face;
      this._badgeCont.addChild(face);
      this._badgeLayers=[face];
    }
    const cont=this._badgeCont;
    cont.x=px;cont.y=py;
    this._badgeNumTxt.text=''+cum;
    // 回転アニメーション: スポーンした瞬間に下±30°で大きくなりながら出てくる（回転済み）
    const _rotDir=Math.random()<0.5?-1:1;
    const _rotAngle=_rotDir*(Math.PI/6); // ±30°
    this._badgeRotStart=_rotAngle;
    this._badgeRotProgress=0;
    this._badgeCont.rotation=_rotAngle;
    this._badgeSizeScale=(this._badgeValue>=10)?1:Math.max(0.75,this._badgeValue/10);this._badgeCont.scale.set(0.3);
    this._badgeCont.alpha=1;
    // 出現から1.5秒後にフェードアウト開始
    this._badgeLifeStart=now;
  }

  _updateBadgeText(value){
    const txt=''+value;
    for(const t of this._badgeLayers){
      if(t&&!t.destroyed)t.text=txt;
    }
    this._badgeValue=value;
  }

  // 次のロックでバッジを終了（onLineClear冒頭で呼ぶ）
  _endBadge(){
    this._badgeActive=false;
  }

  // バッジ更新（updateParticlesEtcから呼ばれる）
  _updateBadge(dt){
    const c=this._badgeCont;
    if(!c)return;
    if(!c.visible&&!this._badgeActive)return;
    const now=performance.now();
    const elapsed=now-(this._badgeLifeStart||now);
    // 出現アニメ: 大きくなりながら回転が0に戻る
    if(this._badgeRotProgress!==undefined&&this._badgeRotProgress<1){
      this._badgeRotProgress=Math.min(1,this._badgeRotProgress+dt/300);
      const e=1-Math.pow(1-this._badgeRotProgress,3);
      c.rotation=(this._badgeRotStart||0)*(1-e);
      const scl=0.3+0.7*e;
      c.scale.set(scl*(this._badgeSizeScale||1));
    }
    // 0.1秒おきに3回色反転点滅（黒↔白、0.6秒間）以降は黒で固定
    if(this._badgeNumTxt){
      const blinkIdx=Math.floor(elapsed/100);
      const st=this._badgeNumTxt.style;
      if(this._badgeValue>=10&&blinkIdx<6){
        const phase=blinkIdx%2;
        const wantFill=phase===0?0x000000:0xffffff;
        if(st.fill!==wantFill){st.fill=wantFill;this._badgeNumTxt.style=st;}
      } else if(st.fill!==0x000000){
        st.fill=0x000000;this._badgeNumTxt.style=st;
      }
    }
    // 1.5秒経ったらフェードアウト（回転しながら縮小）
    const fadeAt=(this._badgeValue>=10)?1500:1000;
    if(elapsed>=fadeAt){
      if(!this._badgeFading){
        this._badgeFading=true;
        this._badgeFadeT=0;
      }
    }
    if(this._badgeFading){
      this._badgeFadeT=(this._badgeFadeT||0)+dt;
      const a=Math.max(0,1-this._badgeFadeT/400);
      c.alpha=a;
      if(a<=0){
        try{c.destroy({children:true});}catch(e){}
        this._badgeCont=null;
        this._badgeLayers=null;
        this._badgeNumTxt=null;
        this._badgeActive=false;
        this._badgeFading=false;
      }
    }
  }

  // 自分のゲームオーバー: ミノ単位でバラバラに落下 + 枠も斜めに落下
  onGameOver(){
    // duo: 死亡しても試合は続行。相方がミッションを達成すると復活する
    if(this._isDuo){ qpShowReviveWait(10); return; }
    SFX.gameover();
    // ── Phase 1: 横揺れ 300ms ──
    const wrap=this.boardWrap;
    const shakeStartTime=performance.now();
    const shakeDuration=300;
    const origWrapX=wrap.x;
    const shakeAmp=9;
    this._gameOverShaking=true;
    const doShake=()=>{
      if(!this._gameOverShaking)return;
      const elapsed=performance.now()-shakeStartTime;
      if(elapsed<shakeDuration){
        wrap.x=origWrapX+Math.sin(elapsed*0.08*Math.PI*2)*shakeAmp*(1-elapsed/shakeDuration*0.5);
        requestAnimationFrame(doShake);
      } else {
        wrap.x=origWrapX;
        this._gameOverShaking=false;
        this._startGameOverCollapse();
      }
    };
    requestAnimationFrame(doShake);
  }

  _startGameOverCollapse(){
    this._b2bCount=0;this.updateB2bBadge();
    const wrap=this.boardWrap;
    wrap.visible=false;
    // 枠を独立したContainerとして斜め落下させる
    const sc2=this._uiScale||1;
    const frameGfx=new PIXI.Graphics();
    frameGfx.lineStyle(3,0x00f5ff,0.9);
    frameGfx.drawRect(-2,0,BOARD_W*sc2+4,BOARD_H*sc2+4);
    frameGfx.x=this.mainBX;
    frameGfx.y=this.mainBY;
    this.effectsLayer.addChild(frameGfx);
    // ランダムに傾いて落下
    const frameVX=(Math.random()>0.5?1:-1)*(1.5+Math.random()*2);
    const frameVY=0;
    const frameRot=0;
    const frameRotSpeed=(Math.random()-0.5)*0.04;
    this._fallingFrame={gfx:frameGfx,vx:frameVX,vy:frameVY,vy0:0,rot:frameRotSpeed,alpha:1,pivotX:this.mainBX+BOARD_W*sc2/2,pivotY:this.mainBY+BOARD_H*sc2/2};

    const gs=this.gs;
    const originX=this.mainBX;
    const originY=this.mainBY;

    // Group connected cells of same type using flood-fill (BFS)
    // to approximate "mino pieces" without needing original placement data
    const board=gs.board;
    const visited=Array.from({length:ROWS+HIDDEN},()=>Array(getGameCols()).fill(false));
    const groups=[];

    for(let r=0;r<ROWS+HIDDEN;r++){
      for(let c=0;c<getGameCols();c++){
        const v=board[r][c];
        if(!v||v===0||visited[r][c])continue;
        // BFS to find connected cells of same type (max 4 cells = one piece)
        const cells=[];
        const queue=[[r,c]];
        visited[r][c]=true;
        while(queue.length&&cells.length<4){
          const[cr,cc]=queue.shift();
          cells.push([cr,cc]);
          for(const[dr,dc]of[[-1,0],[1,0],[0,-1],[0,1]]){
            const nr=cr+dr,nc=cc+dc;
            if(nr>=0&&nr<ROWS+HIDDEN&&nc>=0&&nc<getGameCols()&&
               !visited[nr][nc]&&board[nr][nc]===v){
              visited[nr][nc]=true;
              queue.push([nr,nc]);
            }
          }
        }
        groups.push({type:v,cells});
      }
    }

    // Build a PIXI container per group
    const minoParticles=[];
    for(const grp of groups){
      const color=PIECE_COLORS[grp.type]||0x445566;
      // Compute centroid in screen space
      let cx=0,cy=0;
      for(const[r,c]of grp.cells){
        cx+=originX+c*CELL+CELL/2;
        cy+=originY+(r-HIDDEN)*CELL+CELL/2;
      }
      cx/=grp.cells.length;
      cy/=grp.cells.length;
      if(cy<originY-CELL*3)continue; // skip groups completely above visible area

      const cont=new PIXI.Container();
      cont.x=cx;cont.y=cy;
      this.effectsLayer.addChild(cont);

      for(const[r,c]of grp.cells){
        const px=originX+c*CELL+CELL/2-cx;
        const py=originY+(r-HIDDEN)*CELL+CELL/2-cy;
        const g=new PIXI.Graphics();
        const s=CELL-2;
        g.beginFill(color,1);g.drawRect(-s/2,-s/2,s,s);g.endFill();
        g.beginFill(0xffffff,0.35);g.drawRect(-s/2,-s/2,s,3);g.drawRect(-s/2,-s/2,3,s);g.endFill();
        g.beginFill(0x000000,0.4);g.drawRect(-s/2,s/2-2,s,2);g.drawRect(s/2-2,-s/2,2,s);g.endFill();
        g.x=px;g.y=py;
        cont.addChild(g);
      }

      // Each mino gets a gentle random velocity (no big upward kick)
      const angle=Math.random()*Math.PI*2;
      const speed=Math.random()*1.8+0.4;
      const vx=Math.cos(angle)*speed;
      const vy=Math.sin(angle)*speed*0.5-0.8; // slight upward bias
      const rotSpeed=(Math.random()-0.5)*0.06;
      minoParticles.push({cont,vx,vy,rotSpeed,alpha:1});
    }

    let t=0;
    this._gameOverTick=(dt)=>{
      t+=dt;
      for(const p of minoParticles){
        if(p.alpha<=0)continue;
        p.vy+=0.12; // gentle gravity
        p.vx*=0.992;
        p.cont.x+=p.vx;
        p.cont.y+=p.vy;
        p.cont.rotation+=p.rotSpeed;
        // Fade out once well below the board
        const distBelow=p.cont.y-(originY+BOARD_H+60);
        if(distBelow>0){
          p.alpha=Math.max(0,1-distBelow/400);
          p.cont.alpha=p.alpha;
        }
      }
      // 枠の落下アニメ
      if(this._fallingFrame&&this._fallingFrame.alpha>0){
        const ff=this._fallingFrame;
        ff.vy0+=0.4;
        ff.gfx.x+=ff.vx;
        ff.gfx.y+=ff.vy0;
        ff.gfx.rotation+=ff.rot;
        // ピボット中心で回転するようにtransformOriginを調整
        const distB2=ff.gfx.y-(originY+BOARD_H+200);
        if(distB2>0){
          ff.alpha=Math.max(0,1-distB2/500);
          ff.gfx.alpha=ff.alpha;
        }
        if(ff.alpha<=0){try{ff.gfx.destroy();}catch(e){}this._fallingFrame=null;}
      }
    };
  }

  // 相手のゲームオーバー: 横揺れ→斜め落下
  opponentGameOver(pid){
    const d=this.opBoardData[pid];if(!d||d.dead)return;
    d.dead=true;
    if(d.smokeParticles){d.smokeParticles.forEach(p=>{try{p.gfx.destroy();}catch(e){}});d.smokeParticles=[];}
    if(d.smokeLayer){try{d.smokeLayer.destroy({children:true});}catch(e){}d.smokeLayer=null;}
    // duo: 相方companionだけが1v1演出。他の後ろのプレイヤーは小型盤面のまま
    const is1v1=this._duoCompId?(pid===this._duoCompId):(this._is1v1||this.opponentPlayers.length===1);
    if(!is1v1)this.updateVisibleOpponents();
    const oBW=d.boardW,oBH=d.boardH;
    const scX=d.cont.scale.x||1,scY=d.cont.scale.y||1;
    const origX=d.origX+(oBW*scX)/2,origY=d.origY+(oBH*scY)/2;
    d.cont.pivot.set(oBW/2,oBH/2);
    d.cont.x=origX;
    d.cont.y=origY;
    // 1v1: 枠の落下用別グラフィック
    let frameGfx=null;
    if(is1v1){
      frameGfx=new PIXI.Graphics();
      frameGfx.lineStyle(3,0x00f5ff,0.9);
      frameGfx.drawRect(-2,0,oBW*scX+4,oBH*scY+4);
      frameGfx.x=origX-oBW*scX/2;
      frameGfx.y=origY-oBH*scY/2;
      this.effectsLayer.addChild(frameGfx);
      this._fallingOppFrames=this._fallingOppFrames||[];
      this._fallingOppFrames.push(frameGfx);
    }
    let phase='shake',t=0;
    const shakeDur=600,shakeAmp=14;
    const fallVX=(Math.random()>0.5?1:-1)*2.5;
    let vx=fallVX,vy=0,curX=origX,curY=origY,frameVY=0;
    d.gameOverTick=(dt)=>{
      t+=dt/ANIM_SPEED;
      if(phase==='shake'){
        const prog=t/shakeDur,decay=1-prog;
        d.cont.x=origX+Math.sin(prog*Math.PI*8)*shakeAmp*decay;
        d.cont.y=origY+Math.sin(prog*Math.PI*10)*shakeAmp*0.3*decay;
        if(frameGfx){
          frameGfx.x=origX-oBW*scX/2+Math.sin(prog*Math.PI*8)*shakeAmp*decay;
          frameGfx.y=origY-oBH*scY/2+Math.sin(prog*Math.PI*10)*shakeAmp*0.3*decay;
        }
        if(t>=shakeDur){phase='fall';t=0;vx=fallVX;vy=0;curX=d.cont.x;curY=d.cont.y;}
      } else {
        vx*=0.995;vy+=0.6;curX+=vx;curY+=vy;
        d.cont.x=curX;d.cont.y=curY;
        d.cont.rotation+=0.02;
        d.cont.alpha=Math.max(0,1-(curY-origY)/500);
        if(frameGfx){
          frameVY+=0.4;
          frameGfx.x+=vx;
          frameGfx.y+=frameVY;
          frameGfx.rotation+=0.015;
          const dist=frameGfx.y-(origY+oBH*scY+100);
          if(dist>0)frameGfx.alpha=Math.max(0,1-dist/400);
          if(frameGfx.alpha<=0){try{frameGfx.destroy();}catch(e){}frameGfx=null;if(this._fallingOppFrames)this._fallingOppFrames=this._fallingOppFrames.filter(f=>f!==null&&f!==frameGfx);}
        }
        if(d.cont.alpha<=0&&is1v1){
          d.cont.visible=false;
          this.updateVisibleOpponents();
        }
      }
    };
    // ELIMINATED overlay (1v1は大きめ)
    if(d.elimText){try{d.elimText.destroy();}catch(e){}d.elimText=null;}
    const elimSz=is1v1?Math.round(22*this._uiScale):11;
    const elim=new PIXI.Text('ELIMINATED',new PIXI.TextStyle({fontFamily:'Orbitron',fontSize:elimSz,fill:0xff006e,fontWeight:'900',letterSpacing:2}));
    elim.anchor.set(0.5);
    elim.x=origX;elim.y=origY;
    elim.alpha=0;
    this.root.addChild(elim);
    d.elimText=elim;
    let elimAlpha=0;
    const elimTick=()=>{
      if(d.elimText!==elim)return; // 復活済みなら増殖させない
      elimAlpha=Math.min(1,elimAlpha+0.03);
      elim.alpha=elimAlpha;
      elim.y=origY-10*elimAlpha;
      if(elimAlpha<1)requestAnimationFrame(elimTick);
    };
    setTimeout(elimTick,300);
  }

  // 復活: 死亡演出とELIMINATED表示を消して盤面表示を復帰させる
  opponentRevive(pid){
    const d=this.opBoardData[pid];if(!d)return;
    d.dead=false;
    d.gameOverTick=null;
    if(d.elimText){try{d.elimText.destroy();}catch(e){}d.elimText=null;}
    d.cont.pivot.set(0,0);
    d.cont.rotation=0;
    d.cont.alpha=1;
    d.cont.visible=true;
    d.cont.scale.set(1);
    d.cont.x=d.origX;d.cont.y=d.origY;
    if(this._duoCompId&&pid===this._duoCompId&&this._featRX!==undefined){
      const sc=this._uiScale||1;
      d.cont.x=this._featRX;d.cont.y=this._featBY;
      d.cont.scale.set(sc);
      d.origX=this._featRX;d.origY=this._featBY;
      d.origXcenter=this._featRX+d.boardW/2;d.origYcenter=this._featBY+d.boardH/2;
    }
    this.updateVisibleOpponents();
    this.drawOpponentBoard(pid);
  }

  // こちらが攻撃を与えた際: 相手の盤面を揺らす（settings.shakeIntensity で強さ可変）
  shakeOpponentBoard(d,attack){
    if(!d||d.dead||settings.shake==='off'||!settings.shakeIntensity)return;
    const amp=Math.min(26,3+attack*3)*(settings.shakeIntensity/100);
    if(amp<=0)return;
    d.shakeX=(Math.random()<0.5?-1:1)*amp;
  }

  triggerOpponentSpin(pid,spinType){
    const d=this.opBoardData[pid];if(!d||d.dead)return;
    const isTSpin=spinType&&spinType.startsWith('T');
    if(!isTSpin&&!spinType)return;
    if(spinType==='LOCK'){
      d.shakeX=(Math.random()-0.5)*3;
    }else{
      d.tiltTarget=isTSpin?0.065:-0.065;
      // 自分のonSpinTiltと同じ跳ね返り
      d.bounceX=(Math.random()>0.5?1:-1)*3.5;
      d.bounceY=2.5;
      setTimeout(()=>{if(d)d.tiltTarget=0;},500);
    }
  }

  triggerOpponentLineClear(pid,count,spinType,isB2B,ren,allClear,attack,lockX,lockY,b2bCount,clearRows){
    const d=this.opBoardData[pid];if(!d||d.dead)return;
    if(settings.quality==='minimum')return;
    // Quick Play: 画面外(非表示)の相手盤面には演出を生成しない（負荷のみ・見た目への影響なし）
    if(typeof quickPlayMode!=='undefined'&&quickPlayMode&&!d.cont.visible)return;
    // QPの背景bot（小型盤面のbot）: パーティクル等の演出は一切出さない
    if(typeof quickPlayMode!=='undefined'&&quickPlayMode&&d.isBot&&!d.isFeatured)return;

    // 6ライン以上の攻撃 → 相手自身の盤面でレンズ波紋。
    // 自盤面の onBigAttackRipple と同じ「2秒以内の累積攻撃>=6」窓方式（単発attack>=6は稀で発火しづらかった）
    if((attack||0)>0){
      const nowMs=performance.now();
      if(!d._opRippleWindowStart)d._opRippleWindowStart=nowMs;
      if(nowMs-d._opRippleWindowStart>=2000)d._opRippleWindowCount=0;
      d._opRippleWindowStart=nowMs;
      d._opRippleWindowCount=(d._opRippleWindowCount||0)+(attack||0);
      if(d._opRippleWindowCount>=10){
        d._opRippleWindowCount=0;
        const cellLocal=d.boardW/getGameCols();
        _opRippleLaunch(d,d.cont,d.boardW,d.boardH,cellLocal,lockX,lockY);
      }
    }

    // フラッシュはテトリス(4ライン)のときのみ
    const isTDouble=spinType==='TSPIN'&&count===2;
    const isTTriple=spinType==='TSPIN'&&count===3;
    const flashColor=isTTriple?0xff00ff:isTDouble?0xcc44ff:allClear?0xffff00:0xffffff;
    if(d.flashGfx && count>=4){
      d.flashGfx.clear();
      const oCell=d.cell,oBW=d.boardW,oBH=d.boardH;
      d.flashGfx.beginFill(flashColor,0.7);d.flashGfx.drawRect(0,0,oBW,oBH);d.flashGfx.endFill();
      d.flashAlpha=0.7;
    }

    // シェイク（自分と同じ計算式）
    if(settings.shake==='on'){
      const power=Math.min(16,count*3+(spinType?5:0)+(allClear?12:0));
      d.shakeX=power;
    }

    // REN更新
    d.ren=ren||0;
    const renColors=[0x00f5ff,0x06d6a0,0xffbe0b,0xff8c00,0xff3366,0xff00ff,0xcc44ff,0xffffff,0x00f5ff];
    d.renColor=renColors[Math.min(Math.max(0,ren-2),renColors.length-1)];
    if(d.renTxt){
      const _rt=d.ren>=1?`REN ${d.ren}`:'';
      // ren・色が変わったときだけ text/style を更新（毎フレームの new TextStyle を廃止）
      if(d._sigRenTxt!==_rt||d._sigRenCol!==d.renColor){
        d._sigRenTxt=_rt;d._sigRenCol=d.renColor;
        d.renTxt.text=_rt;
        if(!d._renTxtStyle)d._renTxtStyle=new PIXI.TextStyle({fontFamily:'Share Tech Mono',fontSize:Math.round(12),fill:d.renColor});
        else{d._renTxtStyle.fill=d.renColor;}
        d.renTxt.style=d._renTxtStyle;
      }
    }

    // スピン文字（相手盤面上の表示）は廃止
    if(false&&this.floatLabels){
      let ol='';
      if(spinType){
        if(spinType==='TSPIN')ol={0:'T-SPIN',1:'T-SPIN SINGLE',2:'T-SPIN DOUBLE',3:'T-SPIN TRIPLE'}[count]||'T-SPIN';
        else if(spinType==='MINI_TSPIN')ol='MINI T-SPIN';
        else ol=spinType.replace('SPIN',' SPIN');
      }
      if(count===4&&!spinType)ol='QUAD';
      if(count===1&&!spinType)ol='Single';
      if(count===2&&!spinType)ol='Double';
      if(count===3&&!spinType)ol='Triple';
      if(allClear)ol='★ ALL CLEAR ★';
      const b2bShow = b2bCount !== undefined ? b2bCount : (d.b2bCount||0);
      if(isB2B&&b2bShow>1)ol=`B2B x${b2bShow} ${ol}`;
      else if(isB2B)ol=`B2B ${ol}`;
      if(ol){
        // バッジの下にテキストを表示（プレイヤーと同様）
        let olx,oly;
        if(d.b2bBadge){
          const bR=d.b2bBadge._R||28;
          const bscale=(d.b2bBadge.scale&&d.b2bBadge.scale.x)||1;
          const _bc=d.b2bBadge.toGlobal(new PIXI.Point(bR,bR));
          olx=_bc.x;oly=_bc.y+bR*bscale+8;
        }else{
          const p0=d.cont.toGlobal(new PIXI.Point(0,0));
          const p1=d.cont.toGlobal(new PIXI.Point(d.boardW,d.boardH));
          olx=(p0.x+p1.x)/2;oly=p0.y+(p1.y-p0.y)*0.22;
        }
        const fl=new FloatLabel(this.app,olx,oly,ol,allClear?0xffff44:0xffffff,false);
        fl.txt.anchor.set(0.5,0.5);fl.txt.x=olx;
        this.floatLabels.push(fl);
      }
    }

    // B2B雷
    // サーバーから正確なb2bCountが来たらそれを使う（解除時は0）
    const prevB2b=d.b2bCount||0;
    if(b2bCount!==undefined) d.b2bCount=b2bCount;
    else if(isB2B) d.b2bCount=(d.b2bCount||0)+1;
    // ボットB2B解除: 4本の矢印をボット側から自分の盤面へ
    const _b2bNow=performance.now();
    if(prevB2b>=4&&(d.b2bCount||0)===0&&settings.quality!=='low'&&settings.quality!=='minimum'&&(_b2bNow-(d._b2bBreakArrowsAt||0))>900){
      this._spawnBotB2BBreakArrows(d,prevB2b);
      d._b2bBreakArrowsAt=_b2bNow;
    }
    if(isB2B&&settings.quality!=='low'){
      // 旧: 青い稲妻（lightTimer）は廃止。B2B演出はバッジ側の棒エフェクトに統一
      // カウント更新パンチ＆グリッチ（自画面バッジと同じ）
      d._b2bPunching=true;d._b2bPunchTime=0;d._b2bGlitchTime=180;
      // 相手盤面の枠からも棒＋粒クラスタを放出（自盤面の_triggerLightningと同じ演出）
      const _opCnt=d.b2bCount||1;
      const _fxOPB2=fxVal('opB2b');
      if(_opCnt>=5&&_fxOPB2>0&&settings.particles!=='off'){
        const bb=this._opBoardBounds(d);
        const rect={x:bb.x,y:bb.y,width:bb.width,height:bb.height};
        const col2=this._b2bBarColor(_opCnt);
        const num2=Math.floor((_opCnt>=21?106:_opCnt>=7?80:54)*2/3*Math.min(1,_fxOPB2));
        for(let i=0;i<num2;i++)this._spawnB2bBar(col2,false,null,rect);
        const nb2=Math.floor((_opCnt>=21?40:_opCnt>=7?30:20)*1.5*Math.min(1,_fxOPB2));
        for(let i=0;i<nb2;i++)this._spawnB2bBlob(col2,false,null,rect);
      }
    }
    if(prevB2b>=1&&(d.b2bCount||0)===0&&d.b2bBadge&&!d._b2bBreakPop){
      // B2B切れ: バッジを少し大きく→小さく→消える＋盤面枠から白い棒を放出
      d.b2bBadge.visible=true;
      d._b2bBreakPop={t:0};
      const _fxOPB3=fxVal('opB2b');
      if(prevB2b>=5&&_fxOPB3>0&&settings.particles!=='off'&&settings.quality!=='minimum'){
        const bb=this._opBoardBounds(d);
        const rect={x:bb.x,y:bb.y,width:bb.width,height:bb.height};
        for(let i=0;i<Math.round(80*Math.min(1,_fxOPB3));i++)this._spawnB2bBar(0xffffff,true,null,rect);
        for(let i=0;i<Math.round(20*Math.min(1,_fxOPB3));i++)this._spawnB2bBlob(0xffffff,true,null,rect);
      }
    }

    // テトリス/スピン: 傾き（自分と同じ値に）
    if(count>=4||allClear||(spinType&&spinType!=='MINI_TSPIN')){
      d.tiltTarget=(spinType&&spinType.startsWith('T'))?0.07:-0.055;
      setTimeout(()=>{if(d)d.tiltTarget=0;},292);
    }

    // ライン消去時の沈み込み（自分と同じ計算式）
    const renScale=Math.min((ren||0),10)/10;
    const prevSink=d.sinkOffset||0;
    if(count>=4||allClear){
      d.sinkOffset=Math.max(prevSink,24);
    } else if(count===1||count===2||count===3){
      if(spinType)d.sinkOffset=Math.max(prevSink,18+renScale*6);
      else d.sinkOffset=Math.max(prevSink,10+renScale*14);
    }

    // パーティクル: 相手ボードの中心から噴出
    const _fxOD=fxVal('opDebris');
    const _fxOT=fxVal('opTriangles');
    if(settings.particles!=='off'&&settings.quality!=='low'&&d.cont&&(_fxOD>0||_fxOT>0||fxVal('opClear')>0)){
      const oBW=d.boardW,oBH=d.boardH;
      // パーティクルは盤面コンテナ「内」のローカル座標で生成する。
      // これにより沈み込み・シェイク・傾き・遠近スケールに自動追従し、
      // 生成後に盤面が動いても位置がずれない
      const cont=d.cont;
      const cellL=d.cell||CELL;
      const showAbove=d.showAbove||0;
      const pcx=oBW/2;
      const pcy=oBH*0.4;
      const color=allClear?0xffff44:isTTriple?0xff00ff:isTDouble?0xcc44ff:spinType?0xff44ff:0x00f5ff;
      const _fxOC=fxVal('opClear');
      const n=_fxOC>0?(settings.particles==='high'?Math.min(12+count*3,24):6):0;
      for(let i=0;i<n;i++){
        const sz=Math.random()*3+1;
        const g=this._fxSpriteAcquire('circle',cont,color);
        g.width=sz*2;g.height=sz*2;g.alpha=0.9;
        g.x=pcx+(Math.random()-0.5)*oBW*0.6;
        g.y=pcy+(Math.random()-0.5)*oBH*0.3;
        const angle=Math.random()*Math.PI*2;
        const speed=2+Math.random()*4;
        this._addFxParticle({gfx:g,_fxSp:true,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed-3,life:0.9,decay:0.04+Math.random()*0.03});
      }
      // ── 自盤面と同じライン消去エフェクトを相手盤面にも（ミノサイズの白い四角＋直角三角形） ──
      const cols2=getGameCols();
      const fr=Math.min(1,fxRate());
      // 消された行: イベントに含まれる clearRows を優先。無い場合（旧クライアント/経由路で欠落）
      // はロック位置から推定する（ピースは lockY..lockY+3 に配置され、消えた行はその範囲）。
      // それも無い場合のみランダム行。
      const _cr=(Array.isArray(clearRows)&&clearRows.length)?clearRows:
        ((lockX!=null&&lockY!=null&&count>0)?Array.from({length:count},(_,i)=>lockY+i):null);
      const rowAt=(i)=>{
        if(_cr){
          const r0=(_cr[i%_cr.length]|0)-HIDDEN;
          return Math.max(0,Math.min(ROWS-1,r0));
        }
        return Math.floor(Math.random()*ROWS);
      };
      // デブリ: 消したラインの行から白い四角が落下（ローカル座標）
      // 自盤面のデブリと同じくm加速度（クライム速度）の流れの影響を受ける
      const _qpNow=(typeof quickPlayMode!=='undefined'&&quickPlayMode);
      const _cs=_qpNow?Math.max(0,qpStarSpeed||0):0;
      const _flowV=_qpNow?(10+_cs*300)*0.5:0; // m加速度の影響は1/2
      for(let ri=0;ri<count&&_fxOD>0;ri++){
        const ry=rowAt(ri);
        for(let cx2=0;cx2<cols2;cx2++){
          if(Math.random()>fr*Math.min(1,_fxOD))continue;
          const g2=this._fxSpriteAcquire('square',cont,0xffffff);
          g2.width=cellL;g2.height=cellL;g2.alpha=0.16+Math.random()*0.12;
          g2.x=(cx2+0.5)*cellL+(Math.random()*2-1)*cellL*0.15; // 少しばらける
          g2.y=(ry+showAbove+0.5)*cellL+(Math.random()*2-1)*cellL*0.1;
          g2.rotation=(Math.random()*2-1)*(5*Math.PI/180);
          // ランダムな方向にほんの少しだけ進みながら0.4秒ほどでフェードアウト。
          // 自盤面デブリと同じく重力なし・m加速度のflowのみ受ける（nogravでジェネリックループの重力を無効化）
          const _da2=Math.random()*Math.PI*2;
          const _ds2=0.02+Math.random()*0.05;
          this._addFxParticle({gfx:g2,_fxSp:true,vx:Math.cos(_da2)*_ds2,vy:Math.sin(_da2)*_ds2,life:1,decay:1/(400+Math.random()*100),flow:_flowV,a:0.16+Math.random()*0.12,nograv:true});
        }
      }
      // 直角三角形: 消した行の周囲（count×20）が飛び散る（ローカル座標）
      const triN=_fxOT>0?Math.round(count*20*Math.min(1,_fxOT)):0;
      for(let i=0;i<triN;i++){
        const sz=3.5+Math.random()*4;
        const g3=this._fxSpriteAcquire('tri',cont,this._lighten(_fxFilmColor(),0.65));
        g3.width=sz;g3.height=sz;g3.alpha=0.85;
        g3.x=Math.random()*oBW;
        g3.y=(rowAt(i)+showAbove+Math.random())*cellL;
        g3.rotation=Math.random()*Math.PI*2;
        const ang=Math.random()*Math.PI*2;
        const spd=2+Math.random()*4;
        this._addFxParticle({gfx:g3,_fxSp:true,vx:Math.cos(ang)*spd,vy:Math.sin(ang)*spd-1.2,life:1,decay:0.012+Math.random()*0.01,rot:(Math.random()-0.5)*0.35,flow:_flowV});
      }
      // REN2+: リングエフェクト（旧rAFループを updateParticlesEtc の _ring 処理に統合）
      if(ren>=2&&_fxOC>0&&settings.quality!=='low'&&settings.quality!=='minimum'){
        const rc=d.renColor;
        const ring=new PIXI.Graphics();
        ring.lineStyle(1.5+ren*0.2,rc,0.85);ring.drawCircle(0,0,5);
        ring.x=pcx;ring.y=pcy;
        cont.addChild(ring);
        this._addFxParticle({gfx:ring,vx:0,vy:0,life:1,decay:0,_ring:{rr:5,vr:(5+ren*0.5)/16.7,ra:0.85,va:0.07/16.7,lw:1.5+ren*0.2,col:rc}});
      }
    }
    if(allClear){
      const sc=this._uiScale||1;
      const txt=new PIXI.Text('ALL CLEAR!',new PIXI.TextStyle({
        fontFamily:'Orbitron,sans-serif',fontSize:Math.floor(72*sc),fill:0xffff88,
        stroke:0x000000,strokeThickness:8,fontWeight:'900',
        dropShadow:true,dropShadowColor:0xffaa00,dropShadowBlur:20
      }));
      txt.anchor.set(0.5);
      txt.x=this.mainBX+BOARD_W*sc/2;
      txt.y=this.mainBY+BOARD_H*sc*0.28;
      txt.scale.set(0.3);
      const bg=new PIXI.Graphics();
      bg.beginFill(0x000000,0.6);
      bg.drawRoundedRect(-txt.width/2-20,-txt.height/2-12,txt.width+40,txt.height+24,12);
      bg.endFill();
      bg.scale.set(0.3);
      this.effectsLayer.addChild(bg);
      this.effectsLayer.addChild(txt);
      if(!this._allClearTexts)this._allClearTexts=[];
      this._allClearTexts.push({gfx:txt,timer:0,bg});
    }
  }

  // 相手Botの爆弾爆発エフェクト: オレンジ/黄色の破裂パーティクル + 短いシェイク
  onOpponentBombExplode(pid,cells){
    const d=this.opBoardData[pid];if(!d||d.dead)return;
    if(settings.particles==='off'||settings.quality==='minimum')return;
    if(fxVal('opBomb')<=0)return;
    // QPの背景bot: 演出なし
    if(typeof quickPlayMode!=='undefined'&&quickPlayMode&&d.isBot&&!d.isFeatured)return;
    const cols3=getGameCols();
    const rowsV3=d.boardH/(d.cell||CELL);
    const colors=[0xFF8800,0xFFCC00,0xFF4400,0xFFAA00,0xFFFF00,0xFF6600];
    for(const cell of cells){
      // 実際の描画矩形へセル位置の割合でマッピング（セル中心）
      const bb=this._opBoardBounds(d);
      const _cw=bb.width/cols3,_ch=bb.height/rowsV3;
      const sx=bb.x+((cell.col+0.5)/cols3)*bb.width;
      const sy=bb.y+((cell.row+(d.showAbove||0)+0.5)/rowsV3)*bb.height;
      const n=settings.particles==='high'?8:4;
      for(let i=0;i<n;i++){
        const g=new PIXI.Graphics();
        const sz=Math.random()*3+1.5;
        const color=colors[Math.floor(Math.random()*colors.length)];
        g.beginFill(color,0.9);
        g.drawCircle(0,0,sz);
        g.endFill();
        g.x=sx+(Math.random()-0.5)*_cw;
        g.y=sy+(Math.random()-0.5)*_ch;
        this.effectsLayer.addChild(g);
        const angle=Math.random()*Math.PI*2;
        const speed=Math.random()*6+2;
        this.particles.push({gfx:g,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed-2,life:1,decay:0.025+Math.random()*0.02,rot:(Math.random()-0.5)*0.2});
      }
      for(let i=0;i<2;i++){
        const g=new PIXI.Graphics();
        const sz=Math.random()*2+1;
        g.beginFill(0xFFFFFF,1);
        g.drawCircle(0,0,sz);
        g.endFill();
        g.x=sx+(Math.random()-0.5)*_cw*0.5;
        g.y=sy+(Math.random()-0.5)*_ch*0.5;
        this.effectsLayer.addChild(g);
        const angle=Math.random()*Math.PI*2;
        const speed=Math.random()*8+3;
        this.particles.push({gfx:g,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed-3,life:0.7,decay:0.04+Math.random()*0.03,rot:(Math.random()-0.5)*0.3});
      }
    }
    if(settings.shake==='on'&&d.shakeX!==undefined){
      d.shakeX=Math.max(Math.abs(d.shakeX||0),4)*(d.shakeX<0?-1:1);
    }
  }

  updateBoardAnim(dt){
    // 相手からの攻撃着弾（矢印が自盤面に届くタイミング）: 揺れのみ（レンズ波紋は相手盤面側で発火）
    if(this._incomingShakes&&this._incomingShakes.length){
      this._incomingShakes=this._incomingShakes.filter(s=>{
        s.t+=dt;
        if(s.t>=s.dur){
          if(s.amp>0)this.shakePower=Math.max(this.shakePower||0,s.amp);
          return false;
        }
        return true;
      });
    }
    if(this.boardOffsetY>0){this.boardOffsetY*=Math.exp(-dt/4000);if(this.boardOffsetY<0.3&&this.boardOffsetY>0)this.boardOffsetY=0;}
    // afterimage fade
    if(this._afterimageAlpha>0.01){
      if(this._afterimageData&&this._afterimageData.mode==='trail'){
        // ハードドロップ軌跡: 表示開始から連続フェードアウト
        this._afterimageAlpha*=Math.exp(-dt/260);
        this.afterimageGfx.alpha=this._afterimageAlpha;
      }else if(this._afterimageLife!==undefined&&this._afterimageLife>0){
        this._afterimageLife-=dt;
        // Hold at full alpha for 300ms, then fade
        if(this._afterimageLife>0){
          this.afterimageGfx.alpha=this._afterimageAlpha;
        } else {
          this._afterimageAlpha*=0.78;
          this.afterimageGfx.alpha=Math.max(0,this._afterimageAlpha);
        }
      } else {
        this._afterimageAlpha*=0.78;
        this.afterimageGfx.alpha=Math.max(0,this._afterimageAlpha);
      }
      this._drawAfterimage();
      if(this._afterimageAlpha<=0.01){this._afterimageAlpha=0;this.afterimageGfx.clear();this.afterimageGfx.alpha=0;try{this.afterimageGfx.filters=null;this.afterimageGfx.visible=false;}catch(e){}}
    }
    this.tiltAngle+=(this.tiltTarget-this.tiltAngle)*0.045;
    if(Math.abs(this.tiltAngle)<0.0005&&Math.abs(this.tiltTarget)<0.0005)this.tiltAngle=0;
    if(settings.tilt==='on')this.boardCont.rotation=this.tiltAngle;else this.boardCont.rotation=0;
    if(this.shakePower>0){
      const _ss=(settings.shakeSpeed||100)/100;
      this._shakeT=(this._shakeT||0)+0.3*_ss;
      this.boardOffsetX=Math.sin(this._shakeT*1.1)*this.shakePower;
      this.shakePower*=0.6;
      if(this.shakePower<0.15){this.shakePower=0;this.boardOffsetX=0;this._shakeT=0;}
    }
    this.wallBumpX*=0.55;
    if(Math.abs(this.wallBumpX)<0.2)this.wallBumpX=0;
    this.boardOffsetY*=Math.exp(-dt/4000);if(this.boardOffsetY<0.3&&this.boardOffsetY>0)this.boardOffsetY=0;
    // 壁押し込み: 右キーを押しながら壁に触れているときに枠が沈む
    if(this.gs&&this.gs.current){
      const isRightHeld=keyState[_kb('right')];
      const isLeftHeld=keyState[_kb('left')];
      const atRightWall=!this.gs.isValid(this.gs.current,1,0);
      const atLeftWall=!this.gs.isValid(this.gs.current,-1,0);
      if(isRightHeld&&atRightWall){
        this._wallPressX=Math.min(this._wallPressX+dt*0.04,4);
      } else if(isLeftHeld&&atLeftWall){
        this._wallPressX=Math.max(this._wallPressX-dt*0.04,-4);
      } else {
        this._wallPressX*=0.85;
        if(Math.abs(this._wallPressX)<0.3)this._wallPressX=0;
      }
    } else {
      this._wallPressX*=0.85;
      if(Math.abs(this._wallPressX)<0.3)this._wallPressX=0;
    }
    // スピンバウンス更新
    if(this._spinBounceX!==undefined&&Math.abs(this._spinBounceX)>0.05){
      this._spinBounceTime=(this._spinBounceTime||0)+dt;
      const t=Math.min(this._spinBounceTime/220,1);
      this._spinBounceX*=0.85;
      if(t>=1){this._spinBounceX=0;this._spinBounceTime=0;}
    }

    if(this._gameOverTick){
      this._gameOverTick(dt);
    } else {
      const sc=this._uiScale||1;
      const spinBounce=this._spinBounceX||0;
      this.boardWrap.x=this.mainBX+BOARD_W*sc/2+this.boardOffsetX+this.wallBumpX+spinBounce+(this._wallPressX||0);
      const spinBounceY=this._spinBounceY||0;
      this.boardWrap.y=this.mainBY+BOARD_H*sc/2+this.boardOffsetY+spinBounceY;
    }
    for(const pid of Object.keys(this.opBoardData)){
      const d=this.opBoardData[pid];
      if(d.gameOverTick)d.gameOverTick(dt);
    }
    if(this._flashAlpha>0){this._flashAlpha-=0.06;this.flashGfx.alpha=Math.max(0,this._flashAlpha);}

    // B2Bバッジ パンチ＆グリッチアニメーション
    if(this.b2bBadgeCont&&this.b2bBadgeCont.visible){
      // 解除ポップ: 少し大きくなり→小さくなり→消える
      if(this._b2bBreakPop){
        this._b2bBreakPop.t+=dt;
        const t=this._b2bBreakPop.t/420;
        if(t>=1){
          this._b2bBreakPop=null;
          this.b2bBadgeCont.visible=false;
          this.b2bBadgeCont.scale.set(1);
          this.b2bBadgeNum.scale.set(1);
          this.b2bBadgeCont.alpha=1;
        }else{
          // 0→1→0 の山（約0.35で頂点）: 少し大きくなり→小さくなり→フェードアウト
          const e=t<0.35?t/0.35:1-(t-0.35)/0.65;
          this.b2bBadgeCont.scale.set(0.8*(1+e*0.35));
          this.b2bBadgeCont.alpha=Math.max(0,1-t*t);
        }
      }else if(this.b2bBadgeDots){
        // 12個の点で構成する星（枠線）を回転
        this._b2bBadgeDotRot=(this._b2bBadgeDotRot||0)+dt*0.0018;
        this.b2bBadgeDots.rotation=this._b2bBadgeDotRot;
        // B2Bバッジ: B2Bカラーの棒をバッジ周囲に継続放出（個別FXのレート倍率を適用）
        const _fxBB=fxVal('b2bBadgeBars');
        if(_fxBB>0){
          this._badgeBarAcc=(this._badgeBarAcc||0)+dt*_fxBB;
          if(this._badgeBarAcc>=200){this._badgeBarAcc-=200;this._spawnB2bBar(this._b2bBarColor(this._b2bCount||1),false,this._b2bBadgeOrigin());}
        }
      }
      // Warlock: 7セグのグローを脈動させて光らせる
      if(this._b2b7segGlows&&this._b2b7segGlows.length){
        const ga=0.45+0.15*Math.sin(performance.now()*0.008);
        for(const gl of this._b2b7segGlows){try{gl.alpha=ga;}catch(e){}}
      }
      // Warlock: バッジ周りの角丸正方形パーティクル（0.1秒間隔・寿命0.5秒）
      if(this._b2b7segCont&&this._b2b7segCont.visible)this._updateB2bSparks(dt);
      // パンチ: 数字がスケールアップ→戻る
      if(this._b2bPunching){
        this._b2bPunchTime=(this._b2bPunchTime||0)+dt;
        const t=Math.min(this._b2bPunchTime/120,1);
        // ease-out: 1→1.6→1
        const scale= t<0.4 ? 1+1.5*t : 1+1.5*(1-t)*0.67;
        this.b2bBadgeNum.scale.set(Math.max(1,scale));
        if(t>=1){this._b2bPunching=false;this.b2bBadgeNum.scale.set(1);}
      }
      // グリッチ (パンチ時)
      if(this._b2bGlitchTime>0){
        this._b2bGlitchTime-=dt;
        const intensity=Math.min(1,this._b2bGlitchTime/180);
        const jx=(Math.random()-0.5)*4*intensity;
        this.b2bBadgeNum.x=28+jx;
        if(Math.random()<0.4) this._drawB2bBadgeBg(this._b2bBadgeColor||0xffbe0b,intensity);
        if(this._b2bGlitchTime<=0){
          this.b2bBadgeNum.x=28;
          this._drawB2bBadgeBg(this._b2bBadgeColor||0xffbe0b,0);
        }
      }
      // 常時グリッチノイズ (B2Bが高いほど強く)
      if(this._b2bGlitchTex&&this._b2bNoiseTimer!==undefined){
        this._b2bNoiseTimer+=dt;
        const noiseInterval=Math.max(30,120-this._b2bCount*10);
        if(this._b2bNoiseTimer>=noiseInterval){
          this._b2bNoiseTimer=0;
          this._updateB2bGlitchNoise(this._b2bCount||0);
        }
      }
    } else if(this._b2bGlitchSpr){
      this._b2bGlitchSpr.alpha=0;
    }
    // B2B 雷エフェクト更新
    this._drawLightning(dt);
    this._updateB2bBars(dt);
    this._updateB2bBlobs(dt);
    this._updateClearDebris(dt);
    this._updateBloom();
    this._updateFisheyeRings(dt);
    this._updateLockStars(dt);

    // 塊チャンク（_lightningBolts にまとめて格納）
    this._lightningBolts=this._lightningBolts.filter(p=>{
      if(p.isBolt){p.life-=p.decay;p.gfx.alpha=Math.max(0,p.life);if(p.life<=0){try{p.gfx.destroy();}catch(e){}return false;}return true;}
      if(!p.isChunk)return false;
      p.life-=p.decay;p.gfx.alpha=p.life;
      p.gfx.x+=p.vx;p.gfx.y+=p.vy;p.vy+=0.35;p.gfx.rotation+=p.rot;
      if(p.life<=0){try{p.gfx.destroy();}catch(e){}return false;}
      return true;
    });

    // 危機煙エフェクト
    this._updateSmoke(dt);
  }

  // 危機状態の煙エフェクト（リアル煙）
  _updateSmoke(dt){
    if(!this.gs||settings.particles==='off'||settings.quality==='minimum')return;

    // topRowキャッシュ: drawBoard時に更新された共有値を使用
    if(this._cachedTopRow===undefined){
      let _tr=ROWS+HIDDEN;
      for(let r=0;r<ROWS+HIDDEN;r++){
        const row=this.gs.board[r];
        if(row&&row.some(c=>c)){_tr=r;break;}
      }
      this._cachedTopRow=_tr;
    }
    const topRow=this._cachedTopRow;

    // 上から6行目（visible top = HIDDEN行目）まで積まれたら危機
    const dangerStart=HIDDEN+6;
    const danger=Math.max(0,Math.min(1,(dangerStart-topRow)/4)); // 0~1

    // 枠の色を danger に応じてシアン→赤に変化
    if(this.boardBorder&&!this._garbageFlashing){
      if(danger>0){
        const pulse=0.6+0.4*Math.abs(Math.sin(performance.now()*0.004));
        const r2=Math.min(255,Math.floor(0xff*danger));
        const g2=Math.min(255,Math.floor(0xf5*(1-danger)));
        const b2=Math.min(255,Math.floor(0xff*(1-danger*0.8)));
        const borderCol=(r2<<16)|(g2<<8)|b2;
        this.boardBorder.tint=borderCol;
        this.boardBorder.alpha=0.6+0.4*pulse;

        
      } else {
        if(!this._borderNormal){
          this._borderNormal=true;
          this.boardBorder.tint=0x00f5ff;
          this.boardBorder.alpha=0.8;

        }
        
      }
    }
    if(danger>0)this._borderNormal=false;

    // ── 危険時: 次スポーンのミノが埋まるマスに赤いバツ ─────────────
    this._drawSpawnDangerX(danger);

    if(danger<=0){
      // 煙パーティクルをフェードアウト
      this._smokeParticles=this._smokeParticles.filter(p=>{
        p.life-=0.025;
        p.gfx.alpha=Math.max(0,p.life*p.maxAlpha);
        p.gfx.x+=p.vx;p.gfx.y+=p.vy;
        p.vx+=(Math.random()-0.5)*0.04; // 乱流
        p.gfx.scale.x*=p.expandX;p.gfx.scale.y*=p.expandY;
        p.gfx.rotation+=p.rot;
        if(p.life<=0){try{p.gfx.destroy();}catch(e){}return false;}return true;
      });
      return;
    }

    // 煙の生成: 危機度に応じて増加
    this._smokeTick=(this._smokeTick||0)+dt;
    const rate=Math.max(200,600-danger*400);
    if(this._smokeTick>=rate){
      this._smokeTick=0;
      const sc2=this._uiScale||1;
      const bx=this.mainBX, by=this.mainBY, bw=BOARD_W*sc2, bh2=BOARD_H*sc2;
      const corners=[
        {x:bx,      y:by,     dx:-0.6, dy:-0.6},
        {x:bx+bw,   y:by,     dx:0.6,  dy:-0.6},
        {x:bx,      y:by+bh2, dx:-0.6, dy:0.6},
        {x:bx+bw,   y:by+bh2, dx:0.6,  dy:0.6},
      ];
      for(let j=0;j<2;j++){
        const corner=corners[Math.floor(Math.random()*4)];
        this._spawnNoiseSmokePuff(corner.x,corner.y,corner.dx,corner.dy,danger,this.smokeLayer,this._smokeParticles);
      }
    }

    // 1秒ごとに枠のランダムな場所から火花をランダム方向へ
    this._sparkTick=(this._sparkTick||0)+dt;
    if(this._sparkTick>=1000){
      this._sparkTick=0;
      const sc2=this._uiScale||1;
      const bx=this.mainBX, by=this.mainBY, bw=BOARD_W*sc2, bh2=BOARD_H*sc2;
      for(let i=0;i<8;i++){
        // 枠の4辺のいずれかを選択
        const edge=Math.floor(Math.random()*4);
        let x,y;
        if(edge===0){x=bx+Math.random()*bw; y=by;}                               // 上辺
        else if(edge===1){x=bx+Math.random()*bw; y=by+bh2;}                      // 下辺
        else if(edge===2){x=bx; y=by+Math.random()*bh2;}                         // 左辺
        else {x=bx+bw; y=by+Math.random()*bh2;}                                  // 右辺
        const angle=Math.random()*Math.PI*2;
        const speed=0.5+Math.random()*1.5;
        const g=new PIXI.Graphics();
        g.lineStyle(1,0xffaa00,0.9);
        g.moveTo(0,0);
        g.lineTo(-12,0);
        g.beginFill(0xffdd44,1);
        g.drawRect(-1.5,-1.5,3,3);
        g.endFill();
        g.x=x; g.y=y;
        this.effectsLayer.addChild(g);
        this.particles.push({
          gfx:g,
          vx:Math.cos(angle)*speed,
          vy:Math.sin(angle)*speed,
          life:0.7+Math.random()*0.4,
          decay:0.03+Math.random()*0.02,
          _trackRot:Math.PI,
        });
      }
    }
    // 既存煙を更新
    this._smokeParticles=this._smokeParticles.filter(p=>{
      p.life-=p.decay;
      // フェーズ別アルファ: 立ち上がり→最大→フェードアウト
      const lifeRatio=p.life/p.maxLife;
      let alpha;
      if(lifeRatio>0.8){alpha=p.maxAlpha*(1-lifeRatio)*5;}
      else if(lifeRatio>0.3){alpha=p.maxAlpha;}
      else{alpha=p.maxAlpha*(lifeRatio/0.3);}
      p.gfx.alpha=Math.max(0,alpha);
      // ノイズベースの乱流（sin波を複数重ねてPerlin風に近似）
      if(p.noisePhase!==undefined){
        p.noisePhase+=p.noiseFreq;
        const turbX=Math.sin(p.noisePhase)*p.noiseAmp + Math.sin(p.noisePhase*2.3+1.2)*p.noiseAmp*0.5;
        p.vx+=turbX;
      } else {
        p.vx+=(Math.random()-0.5)*0.06;
      }
      p.vx*=0.97;
      p.gfx.x+=p.vx;p.gfx.y+=p.vy;
      // 上昇は徐々に遅くなる
      p.vy*=0.988;
      // 拡大（膨張）
      p.gfx.scale.x*=p.expandX;p.gfx.scale.y*=p.expandY;
      p.gfx.rotation+=p.rot;
      if(p.life<=0){if(p._smoke){if(!this._smokePool)this._smokePool=[];fxPoolRelease(this._smokePool,p.gfx);}else{try{p.gfx.destroy();}catch(e){}}return false;}return true;
    });
  }

  // リアルな煙パフを1つスポーン
  _spawnRealisticSmokePuff(sx, sy, dx, dy, danger, layer, list){
    this._spawnNoiseSmokePuff(sx, sy, dx||0, dy||0, danger, layer, list);
  }

  // ノイズベースの煙パフ（辺から外向きに噴き出す）
  _spawnNoiseSmokePuff(sx, sy, dx, dy, danger, layer, list){
    // 1パフ = 2レイヤー（軽量）
    const numLayers = settings.particles==='high' ? 2 : 1;
    const blowAngle = Math.atan2(dy, dx) + (Math.random()-0.5)*0.5;
    const blowStrength = 0.8+Math.random()*1.2+danger*0.8;
    const maxLife = 0.7+Math.random()*0.5;

    for(let L=0;L<numLayers;L++){
      const baseR=(5+Math.random()*7)*(0.5+danger*0.6); // 小さく

      let col, alpha;
      const t=Math.random();
      if(danger>0.75){
        col=t<0.5?0xcc3300:(t<0.8?0xff6600:0xff9900);
        alpha=0.4+danger*0.2;
      } else if(danger>0.45){
        col=t<0.5?0x666666:(t<0.8?0x999999:0xdd6600);
        alpha=0.3+danger*0.15;
      } else {
        col=t<0.5?0x999999:(t<0.8?0xbbbbbb:0xdddddd);
        alpha=0.22+danger*0.1;
      }

      // プール済みスプライト（焼き込みブロブテクスチャ+ tint）。旧Graphicsの多楕円描画を廃止
      if(!this._smokePool)this._smokePool=[];
      const variant='smoke'+Math.floor(Math.random()*3);
      const g=fxPoolAcquire(this._smokePool,variant,layer,col);
      const _texR=48*0.42;
      const scl=baseR/_texR;
      g.scale.set(scl,scl);
      g.x=sx+(Math.random()-0.5)*6;
      g.y=sy+(Math.random()-0.5)*6;
      g.alpha=0;
      g.rotation=Math.random()*Math.PI*2;

      list.push({
        gfx:g,_smoke:true,
        vx:Math.cos(blowAngle)*blowStrength+(Math.random()-0.5)*0.4,
        vy:Math.sin(blowAngle)*blowStrength-(0.3+Math.random()*0.5),
        noisePhase:Math.random()*Math.PI*2,
        noiseFreq:0.05+Math.random()*0.03,
        noiseAmp:0.06+Math.random()*0.04,
        life:maxLife,
        maxLife,
        decay:0.010+Math.random()*0.008,
        maxAlpha:alpha,
        expandX:1.010+Math.random()*0.008,
        expandY:1.008+Math.random()*0.006,
        rot:(Math.random()-0.5)*0.016,
      });
    }
  }

  spawnParticle(x,y,color,downward=false,burst=false){
    const sz=burst?(Math.random()*3+1.5):(Math.random()*5+2);
    const g=this._fxSpriteAcquire(burst?'circle':'square',this.effectsLayer,color);
    g.width=sz*2;g.height=sz*2;
    g.x=x+(Math.random()-0.5)*CELL;g.y=y+(Math.random()-0.5)*CELL;
    const a=downward?(Math.PI*0.8+Math.random()*Math.PI*0.4):(Math.random()*Math.PI*2);
    const sp=burst?(Math.random()*10+3):(Math.random()*8+2);
    this._addFxParticle({gfx:g,_fxSp:true,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-(downward?0:3),life:1,decay:0.022+Math.random()*0.028});
  }

  updateParticlesEtc(dt){
    // 同時数キャップ: 超過時は古い粒から解放（新規スポーンは _addFxParticle でもスキップされる）
    if(this.particles.length>FX_PARTICLE_MAX){
      const ex=this.particles.splice(0,this.particles.length-FX_PARTICLE_MAX);
      for(const p of ex)this._releaseFxParticle(p);
    }
    this.particles=this.particles.filter(p=>{
      try{
        // 破棄済みオブジェクト（盤面破棄等で巻き込まれた粒子）は静かに除去
        if(!p.gfx||p.gfx.destroyed)return false;
        // リング演出（旧requestAnimationFrameループをここに統合）。vx/vyを持たないため移動処理より先に処理する
        if(p._ring){
          const q=p._ring;
          q.rr+=q.vr*dt;q.ra-=q.va*dt;
          p.gfx.clear();p.gfx.lineStyle(q.lw,q.col,Math.max(0,q.ra));p.gfx.drawCircle(0,0,q.rr);
          if(q.ra<=0){try{p.gfx.destroy();}catch(e){}return false;}
          return true;
        }
        if(p.drag){p.vx*=p.drag;p.vy*=p.drag;}
        p.gfx.x+=p.vx;p.gfx.y+=p.vy;if(!p.nograv)p.vy+=0.28;
        // m加速度（クライム速度）による流れ（自盤面デブリと同じ影響量）
        if(p.flow)p.gfx.y+=p.flow*(dt/1000);
        p.life-=p.decay;p.gfx.alpha=Math.max(0,Math.min(1,p.life*(p.a!==undefined?p.a:1)));
        if(p._trackRot)p.gfx.rotation=Math.atan2(p.vy,p.vx)+p._trackRot;
        else if(p.rot)p.gfx.rotation+=p.rot;
        if(p.life<=0){this._releaseFxParticle(p);return false;}return true;
      }catch(e){
        // 1粒子の異常でループ全体（=画面上の全パーティクルの更新）が止まらないようにする
        try{this._releaseFxParticle(p);}catch(e2){}
        return false;
      }
    });
    this.floatLabels=this.floatLabels.filter(fl=>{fl.update(dt);return fl.alive;});
    // Custom labels (attack text with dynamic size)
    if(this._customLabels){
      this._customLabels=this._customLabels.filter(l=>{
        if(!l.alive&&!l._fading)return false;
        if(l._fading){
          l._fadeT=(l._fadeT||0)+dt;
          l.alpha=Math.max(0,1-l._fadeT/800);
          l.y-=0.12;
          if(l.alpha<=0){try{l.destroy();}catch(e){}return false;}
          return true;
        }
        if(l._popT!==undefined&&l._popT<1){
          l._popT=Math.min(1,(l._popT||0)+dt/150);
          const e=1-(1-l._popT)*(1-l._popT);
          l.scale.set(1.5-0.5*e);l.alpha=e;
          if(l._popT>=1){l.scale.set(1);l.alpha=1;}
        }
        return true;
      });
    }
    // ALL CLEAR spinning text update
    if(this._allClearTexts){
      this._allClearTexts=this._allClearTexts.filter(a=>{
        a.timer++;
        const t=a.timer;
        a.gfx.rotation+=0.06;
        if(t<20) a.gfx.scale.set(0.3+t/20*0.7);
        else a.gfx.scale.set(1-Math.min(1,(t-20)/60)*0.3);
        a.gfx.alpha=t<20?1:Math.max(0,1-(t-20)/60);
        if(a.bg){
          a.bg.scale.x=a.gfx.scale.x;
          a.bg.scale.y=a.gfx.scale.y;
          a.bg.alpha=a.gfx.alpha;
        }
        if(t>=80){try{this.effectsLayer.removeChild(a.gfx);a.gfx.destroy();if(a.bg){try{this.effectsLayer.removeChild(a.bg);a.bg.destroy();}catch(e){}}}catch(e){}return false;}
        return true;
      });
    }
    this._updateBadge(dt);
  }

  // 相手がB2Bを6以上貯めたら自分の盤面の中心より少し上に薄く「-N」を表示。
  // B2Bが解除されたら少し大きくなって→小さくなって消える。
  _updateOpponentThreats(dt){
    if(!this.opBoardData||!this.effectsLayer)return;
    if(!this._threats)this._threats={};
    const sc=this._uiScale||1;
    const bW=BOARD_W*sc,bH=BOARD_H*sc;
    const baseX=this.mainBX+bW/2,baseY=this.mainBY+bH*0.34;
    const threatened=[];
    for(const pid of Object.keys(this.opBoardData||{})){
      if(pid===myId)continue;
      const d=this.opBoardData[pid];
      if(d&&!d.dead&&(d.b2bCount||0)>=6)threatened.push({id:pid,d});
    }
    // 複数敵は横にずらして並べる
    const n=threatened.length;
    threatened.forEach((p,idx)=>{
      const d=p.d;
      const b2b=d.b2bCount||0;
      const x=baseX+(idx-(n-1)/2)*70;
      const y=baseY+(idx%2)*22;
      let th=this._threats[p.id];
      if(!th){
        const cont=new PIXI.Container();
        const star=new PIXI.Graphics();
        this._drawStarInto(star,0xff5555,Math.max(10,Math.floor(16*sc)),2);
        const txt=new PIXI.Text('',new PIXI.TextStyle({fontFamily:'Orbitron,sans-serif',fontSize:Math.floor(26*sc),fill:0xff5555,fontWeight:'700',stroke:0x000000,strokeThickness:4}));
        txt.anchor.set(0.5);
        cont.addChild(star);
        cont.addChild(txt);
        this.effectsLayer.addChild(cont);
        th={cont,star,txt,shown:false,pop:null,appear:0};
        this._threats[p.id]=th;
      }
      th.txt.text='-'+b2b;
      th.cont.x=x;th.cont.y=y;
      if(!th.shown){
        th.shown=true;
        th.pop=null;
        th.appear=0;
        th.cont.visible=true;
      }
    });
    for(const pid of Object.keys(this._threats)){
      const th=this._threats[pid];
      if(!th)continue;
      const active=threatened.some(p=>p.id===pid);
      if(active){
        // 表示中: 軽く出現アニメーション後、薄く固定表示
        th.appear+=dt;
        const a=Math.min(th.appear/180,1);
        th.cont.alpha=0.72*a;
        th.cont.scale.set(0.85+0.15*a);
        continue;
      }
      if(th.shown&&!th.pop){
        th.pop={t:0};
        th.appear=180;
        th.cont.alpha=0.72;
      }
      if(th.pop){
        th.pop.t+=dt;
        const t=th.pop.t/480;
        if(t>=1){
          th.pop=null;th.shown=false;
          th.cont.visible=false;th.cont.scale.set(1);th.cont.alpha=0.72;
        }else{
          // 少し大きくなり(→1.35)→小さくなり(→0)→フェードアウト
          const s=t<0.3?1+(t/0.3)*0.35:1.35-(t-0.3)/0.7*1.35;
          th.cont.scale.set(s);
          th.cont.alpha=Math.max(0,0.72*(1-t));
        }
      }
    }
  }

  // 自分がB2Bを貯めている間、相手ミニ盤面パネル上に「-N」を常時表示
  // B2B解除時は既存のポップ演出を重ねて一瞬大きくして消す
  _spawnMyB2BBreakMarkers(n){
    if(!this.opBoardData)return;
    if(!this._opB2bPops)this._opB2bPops=[];
    for(const pid of Object.keys(this.opBoardData)){
      const d=this.opBoardData[pid];
      if(!d||d.dead||!d.cont||d.cont._destroyed)continue;
      const txt=new PIXI.Text('-'+n,new PIXI.TextStyle({fontFamily:'Orbitron,sans-serif',fontSize:Math.max(9,Math.round(14*(d.cell||7)/7)),fill:0xff3333,fontWeight:'700',stroke:0x000000,strokeThickness:3}));
      txt.anchor.set(0.5);
      txt.x=d.boardW/2;txt.y=Math.round(d.boardH*0.4);
      const star=new PIXI.Graphics();
      this._drawStarInto(star,0xff3333,Math.max(10,Math.round(11*(d.cell||7)/7)),2);
      star.x=txt.x;star.y=txt.y;
      d.cont.addChild(star);
      d.cont.addChild(txt);
      this._opB2bPops.push({txt,star,d,t:0});
    }
  }

  // B2B常時表示の更新＋解除ポップのアニメーション進行（大きくなる→小さくなり→消える）
  _updateMyB2BBreakPops(dt){
    if(!this._myB2bMarkers)this._myB2bMarkers={};
    const count=(this.gs&&this.gs.b2bCount)||this._b2bCount||0;
    const active=count>=2;
    for(const pid of Object.keys(this.opBoardData||{})){
      const d=this.opBoardData[pid];
      let m=this._myB2bMarkers[pid];
      if(m&&m.d!==d){
        try{m.cont.parent&&m.cont.parent.removeChild(m.cont);m.cont.destroy({children:true});}catch(e){}
        m=null;delete this._myB2bMarkers[pid];
      }
      if(!active||!d||d.dead||!d.cont||d.cont._destroyed){
        if(m)m.cont.visible=false;
        continue;
      }
      if(!m){
        const cont=new PIXI.Container();
        const star=new PIXI.Graphics();
        this._drawStarInto(star,0xff3333,Math.max(10,Math.round(11*(d.cell||7)/7)),2);
        const txt=new PIXI.Text('-'+count,new PIXI.TextStyle({fontFamily:'Orbitron,sans-serif',fontSize:Math.max(9,Math.round(14*(d.cell||7)/7)),fill:0xff3333,fontWeight:'700',stroke:0x000000,strokeThickness:3}));
        txt.anchor.set(0.5);
        cont.addChild(star);cont.addChild(txt);
        cont.x=d.boardW/2;cont.y=Math.round(d.boardH*0.4);
        d.cont.addChild(cont);
        m={d,cont,star,txt,appear:0};
        this._myB2bMarkers[pid]=m;
      }
      m.txt.text='-'+count;
      m.cont.visible=true;
      m.appear=Math.min(180,m.appear+dt);
      const a=m.appear/180;
      m.cont.alpha=0.62*a;
      m.cont.scale.set(0.85+0.15*a);
    }
    if(!this._opB2bPops||this._opB2bPops.length===0)return;
    this._opB2bPops=this._opB2bPops.filter(p=>{
      p.t+=dt;
      const t=p.t/480;
      if(t>=1){
        try{p.d.cont.removeChild(p.txt);p.txt.destroy();if(p.star){p.d.cont.removeChild(p.star);p.star.destroy();}}catch(e){}
        return false;
      }
      // 大きくなる(→1.5)→小さくなり(→0)→フェードアウト
      const s=t<0.35?1+(t/0.35)*0.5:1.5-(t-0.35)/0.65*1.5;
      p.txt.scale.set(s);
      if(p.star)p.star.scale.set(s);
      p.txt.alpha=Math.max(0,1-t);
      if(p.star)p.star.alpha=Math.max(0,1-t);
      return true;
    });
  }

  // 描画セクションの例外を1セクション5秒に1回だけコンソールへ出す
  // （1セクションの例外でフレーム全体＝パーティクル更新が止まるのを防ぐ）
  _logUpdErr(sec,e){
    if(!this._updErrAt)this._updErrAt={};
    const now=performance.now();
    if(now-(this._updErrAt[sec]||0)<5000)return;
    this._updErrAt[sec]=now;
    console.error('[render:'+sec+']',e&&(e.stack||e.message||e));
  }
  update(dt){
    // フレームカウンターインクリメント（optOpponentHalf/optBloomHalf用）
    this._frameCounter=(this._frameCounter+1)&1;
    const isOddFrame=this._frameCounter===1;
    const skipOpponent=settings.optOpponentHalf&&isOddFrame;
    let oppDt=dt;
    if(skipOpponent)this._oppHalfDt+=dt;
    else{oppDt=this._oppHalfDt+dt;this._oppHalfDt=0;}
    // 軽量化(optBoardDraw): 盤面が変化したときだけ再描画。耐久ブロック脈動は毎フレーム軽量更新
    let _bh=this._boardHashLast;
    try{
      const gs=this.gs;
      if(gs){
        // 盤面内アニメ（dice/badhole/danger/laststand）は安定ハッシュでも再描画が必要
        const _q=gs.garbageQueue||[];
        let _totalLines=0;for(let i=0;i<_q.length;i++)_totalLines+=(_q[i].lines||0);
        const _forceBoardAnim=(gs._diceEffectBlocks&&gs._diceEffectBlocks.length>0)
          ||(typeof myHasMod==='function'&&myHasMod('badhole')&&typeof _badholeNextAtk2x!=='undefined'&&_badholeNextAtk2x)
          ||_totalLines>=10
          ||(typeof myHasMod==='function'&&myHasMod('laststand')&&((_q.some(g=>g.holeCol!=null))||(typeof qpWarnUntil!=='undefined'&&qpWarnUntil>performance.now())));
        if(settings.optBoardDraw){
          if(gs._boardDirty||_forceBoardAnim||this._lastBoardAnim){
            _bh=this._boardHash();
            this._boardHashLast=_bh;
            this.drawBoard();
            gs._boardDirty=false;
          }
          this._lastBoardAnim=_forceBoardAnim;
        }else{
          _bh=this._boardHash();
          this._boardHashLast=_bh;
          this.drawBoard();
          gs._boardDirty=false;
        }
      }
    }catch(e){this._logUpdErr('board',e);}
    try{this._updateDurablePulse();}catch(e){this._logUpdErr('durable',e);}
    // drawGhost/drawCurrent: 盤面ハッシュ+ピース状態+ロック点滅(0.05刻み)が変わった時のみ再描画
    {
      const gs=this.gs;
      if(gs&&gs.current){
        const c0=gs.current;
        let lf=0;
        if(gs.lockTimer&&gs.lockStartTime!=null){
          const el=performance.now()-gs.lockStartTime;
          const dd=gs._lockDelayActual||gs.lockDelay;
          lf=Math.max(0,1-(el/dd));
        }
        const lfq=Math.round(lf*20)/20;
        const curSig=c0.x+'|'+c0.y+'|'+c0.rotation+'|'+c0.type+'|'+(c0.customShape?'c':'')+'|'+lfq;
        if(curSig!==this._curSig){this._curSig=curSig;this.drawCurrent(lf);}
        const gy=gs.ghostY();
        const gSig=curSig+'|'+gy+'|'+_bh;
        if(gSig!==this._ghostSig){this._ghostSig=gSig;this.drawGhost();}
      }else if(this._curSig!==null){
        // ピースなし（ロック直後/ゲームオーバー等）: 残像を消す
        this._curSig=null;this._ghostSig=null;
        this.currentGfx&&this.currentGfx.clear();
        this.ghostGfx&&this.ghostGfx.clear();
      }
    }
    if(!settings.optNextHold){try{this.drawNextPieces();this.drawHold();}catch(e){this._logUpdErr('nexthold',e);}}
    else{
      // NEXT/HOLDのシグネチャが変わったときだけ再描画（取りこぼし防止）
      try{
      const nq=this.gs.nextQueue||[];
      let sig='';
      for(let i=0;i<nq.length;i++){const e=nq[i];sig+=e?((e.fakeType||e.type||e)+(e.customShape?'*':'')):'-';sig+=',';}
      sig+='|H:'+(this.gs.holdPiece||'-')+(this.gs.holdUsed?'u':'')+(this.gs.holdCustomShape?'*':'');
      if(sig!==this._nextHoldSig){this._nextHoldSig=sig;this.drawNextPieces();this.drawHold();}
      }catch(e){this._logUpdErr('nexthold',e);}
    }
    try{this.updateScoreUI();}catch(e){this._logUpdErr('score',e);}
    try{this.updateBoardAnim(dt);}catch(e){this._logUpdErr('boardanim',e);}
    this.opponentPlayers.forEach(p=>{
    if(skipOpponent)return; // optOpponentHalf: 2フレームに1回のみ更新
      try{
      const od=this.opBoardData[p.id];
      // ボットの操作中のミノ: 落下位置へ指数補間（なめらかに追従）
      if(od&&od.currentPiece&&od._pieceLerpTargetY!==undefined&&od._pieceLerpStep){
        od._pieceLerpY=Math.min(od._pieceLerpTargetY,od._pieceLerpY+(od._pieceLerpTargetY-od._pieceLerpY)*(1-Math.exp(-oppDt/90)));
        if(od._pieceLerpY>=od._pieceLerpTargetY-0.01){od._pieceLerpY=od._pieceLerpTargetY;od._pieceLerpStep=0;}
        od.currentPiece.y=Math.round(od._pieceLerpY);
      }
      // duo: 相方companionは右のフルサイズ枠に固定するので遠近マッピングを行わない
      const _isDuoComp=!!(this._duoCompId&&p.id===this._duoCompId);
      // QP背景bot表示OFFのときは、duo相方以外の再表示・描画を禁止する（残像防止）
      const _qpBgBotsOff=(typeof quickPlayMode!=='undefined'&&quickPlayMode&&settings.qpBgBots===false&&!_isDuoComp);
      // クイックプレイ: 相手盤面の y を「自分のmを中心にした遠近マッピング」で同期（m差が大きいと画面外へ）
      if(typeof quickPlayMode!=='undefined'&&quickPlayMode&&od&&od.cont&&!_isDuoComp&&!_qpBgBotsOff){
        const sc=this._uiScale||1;
        const center=(this.mainBY||0)+BOARD_H*sc/2;
        // 相手ごとに横位置(t)で縦スケールを少し変え、同じmでも重ならず固まらないようにする
        const laneT=(typeof _qpBotLane==='function')?_qpBotLane(p.id):0.5;
        const perM=Math.max(0.01,this.H*0.015)*(0.82+0.36*laneT);
        const st=qpPlayerMap&&qpPlayerMap[p.id];
        const mm=st?st.m:0;
        const meS=qpPlayerMap&&qpPlayerMap[socket.id];
        const meM=(meS&&meS.m)||0;
        // 奥行き: 遅いbotほど奥(1)。奥ほど上にずらす
        const depth=(od._qpDepth!==undefined)?od._qpDepth:0;
        // 自分を中心に、mの差を縦位置に写す（高いm=上、離れると帯の外=画面外へ）
        const stagger=(laneT*2-1)*this.H*0.035;
        const targetY=center-(mm-meM)*perM+stagger-depth*this.H*0.06;
        // 滑らかに追従（フレームレート非依存の指数補間。カクつき防止）
        if(od._qpYCur===undefined||Math.abs(od._qpYCur-targetY)>this.H){od._qpYCur=targetY;}
        else{od._qpYCur+=(targetY-od._qpYCur)*(1-Math.exp(-oppDt/120));}
        od.origY=od._qpYCur;
        // 遠近法: m差 + スピード由来の奥行きで小さく表示（遅いbotほど遠く）
        const dist=Math.abs(mm-meM);
        const fs=Math.max(0.25,Math.min(1.12,1.12*Math.pow(0.95,Math.min(16,dist))*(1-0.5*depth)));
        // サイズも滑らかに補間（m更新時のガクつきを吸収）
        if(od._qpScaleCur===undefined){od._qpScaleCur=fs;}
        else{od._qpScaleCur+=(fs-od._qpScaleCur)*(1-Math.exp(-oppDt/180));}
        od.cont.scale.set(od._qpScaleCur);
        od.cont.alpha=1-0.4*depth;
      }
      // 画面外に完全に出ている相手盤面は描画もしない（見た目は変わらない・負荷削減）
      let _qpOnScreen=true;
      if(typeof quickPlayMode!=='undefined'&&quickPlayMode&&od&&od.cont&&!_isDuoComp&&!_qpBgBotsOff){
        const _bwd=od.boardW||this._opBW||120,_bhd=od.boardH||140,_fsz=od.cont.scale.x||1;
        const _top=od.origY;
        const _marginY=this.H*0.25,_marginX=this.W*0.15;
        if(_top+_bhd*_fsz< -_marginY||_top>this.H+_marginY||od.origX+_bwd*_fsz< -_marginX||od.origX>this.W+_marginX){
          _qpOnScreen=false;
          if(od.cont.visible)od.cont.visible=false;
        }else if(!od.cont.visible){
          od.cont.visible=true;
        }
      }
      if(_qpOnScreen&&!_qpBgBotsOff){
        this.drawOpponentBoard(p.id);this.drawOpponentGarbageMeter(p.id);
        // QPの背景bot: 危機煙などの演出は一切出さない
        const _dd=this.opBoardData[p.id];
        if(!(_dd&&typeof quickPlayMode!=='undefined'&&quickPlayMode&&_dd.isBot&&!_dd.isFeatured))this._updateOpponentSmoke(p.id,oppDt);
        // 遠近法で縮むときも中心を保つ（drawOpponentBoardのアンカー書き換えを打ち消し）
        if(typeof quickPlayMode!=='undefined'&&quickPlayMode&&od&&od.cont&&od._qpBgX!==undefined){
          const bwd=od.boardW||this._opBW||120,bhd=od.boardH||140;
          const fsz=od.cont.scale.x||1;
          od.cont.pivot.set(bwd/2,bhd/2);
          od.cont.x=od.origX+(bwd/2)*fsz+(od.bounceX||0);
          od.cont.y=od.origY+(bhd/2)*fsz+(od.shakeY||0)+(od.sinkOffset||0)+(od.bounceY||0);
        }
      }
      }catch(e){this._logUpdErr('opponent:'+p.id,e);}
    });
    try{this.drawGarbageMeter();}catch(e){this._logUpdErr('garbagemeter',e);}
    try{this._drawDangerWarning();}catch(e){this._logUpdErr('danger',e);}
    try{this.updateParticlesEtc(dt);}catch(e){this._logUpdErr('particles',e);}
    try{this._updateRippleFx(dt);}catch(e){this._logUpdErr('ripple',e);}
    try{_opRippleUpdateAll(this.opBoardData,dt);}catch(e){this._logUpdErr('opripple',e);}
    try{this._updateSendArrows(dt);}catch(e){this._logUpdErr('arrows',e);}
    try{this._updateDuoLightnings(dt);}catch(e){this._logUpdErr('duobeam',e);}
    try{this._updateOpponentThreats(dt);}catch(e){this._logUpdErr('threats',e);}
    try{this._updateMyB2BBreakPops(dt);}catch(e){this._logUpdErr('b2bpops',e);}
    // ── Elapsed time ──
    try{
    if(this.elapsedText){
      const gs=this.gs||gameState||puyoGameState;
      if(gs&&gs.startTime){
        const base=(quickPlayMode&&_qpMatchStartMs&&!document.getElementById('replay-ctrl-panel'))?_qpMatchStartMs:gs.startTime;
        const sec=Math.floor((performance.now()-base)/1000);
        const m=Math.floor(sec/60);const s=sec%60;
        const tstr=m+':'+(s<10?'0':'')+s;
        if(this._elapsedStr!==tstr){this._elapsedStr=tstr;this.elapsedText.text=tstr;}
      }
    }
    // ULTRA: animated scanline
    if(settings.quality==='ultra'&&this._bgScanline){
      this._bgScanlineY=(this._bgScanlineY||0)+(dt*0.4);
      if(this._bgScanlineY>this.H)this._bgScanlineY=0;
      this._bgScanline.clear();
      this._bgScanline.beginFill(0x00f5ff,0.025);
      this._bgScanline.drawRect(0,this._bgScanlineY,this.W,2);
      this._bgScanline.endFill();
    }
    // QUICK PLAY: 背景の星・上昇パーティクル・ゴミ警告星
    if(typeof quickPlayMode!=='undefined'&&quickPlayMode){
      this._qpDrawWarning(dt);
    }
    if((typeof quickPlayMode!=='undefined'&&quickPlayMode)||this._qpBgForce){
      if(this._qpBgStarsG)this._qpBgStarsUpdate(dt);
      if(this._qpSteamTex)this._qpRiseUpdate(dt);
    }
    // QUICK PLAY: HUD（m上昇・XP・レベル・狙われ数）を1フレームごとに同期
    if(typeof quickPlayMode!=='undefined'&&quickPlayMode&&typeof qpMatchHudSync==='function')qpMatchHudSync();
    }catch(e){this._logUpdErr('qpbg',e);}
  }

  // ロックミノの重心を boardContローカル座標系（盤面0~BOARD_W, 0~BOARD_H。ピースはCELL単位）で返す
  _boardCenterLocal(lockX,lockY,type,rot){
    const shape=(PIECE_SHAPES[type]?PIECE_SHAPES[type][rot||0]||PIECE_SHAPES[type][0]:null);
    let cc=1,cr=1;
    if(shape){
      let minR=99,maxR=-99,minC=99,maxC=-99;
      for(let r=0;r<shape.length;r++){
        for(let c=0;c<shape[r].length;c++){
          if(shape[r][c]){if(r<minR)minR=r;if(r>maxR)maxR=r;if(c<minC)minC=c;if(c>maxC)maxC=c;}
        }
      }
      cc=(minC+maxC)/2;cr=(minR+maxR)/2;
    }
    return {x:(lockX+cc)*CELL,y:(lockY+cr-HIDDEN)*CELL};
  }

  // 6ライン以上送信時: 置いたミノの位置から魚眼レンズの波紋が全体に広がる
  onBigAttackRipple(attack,lockX,lockY,type,rot){
    if(!this.boardCont||settings.quality==='minimum')return;
    // 何回でも発火可能（累積6ライン到達のたびにリセットして再発動）
    // ロック位置をスクリーン座標に変換 → filterArea（スクリーン座標）内のUVとして中心指定
    const c=this._boardCenterLocal(lockX,lockY,type,rot);
    const sp=this.boardCont.toGlobal(new PIXI.Point(c.x,c.y));
    this._launchRippleAtUV(this._uvForGlobalPoint(sp.x,sp.y));
    this._spawnFisheyeRings(sp.x,sp.y);
  }

  // ── 白リング: 128分割ドーナツMesh+解析的フラグメントシェーダ（テクスチャ不要・帯のみ描画） ──
  // ピクセル単位でガウシアンコア+smoothstepエッジを計算するため4Kでも角ばり・バンディングなし
  _fisheyeRingShaderVert(){
    return [
      'attribute vec2 aVertexPosition;',
      'attribute float aRadial;',
      'varying float vRadial;',
      'uniform mat3 translationMatrix;',
      'uniform mat3 projectionMatrix;',
      'void main(void){',
        'vRadial = aRadial;',
        'gl_Position = vec4((projectionMatrix * translationMatrix * vec3(aVertexPosition, 1.0)).xy, 0.0, 1.0);',
      '}'
    ].join('\n');
  }
  _fisheyeRingShaderFrag(){
    return [
      'precision mediump float;',
      'varying float vRadial;',
      'uniform float uAlpha;',
      'void main(void){',
        'float d = (vRadial - 0.5) / 0.20;',
        'float core = exp(-d * d);',
        'float edge = smoothstep(0.0, 0.12, vRadial) * (1.0 - smoothstep(0.88, 1.0, vRadial));',
        'float a = clamp(core * edge * uAlpha, 0.0, 1.0);',
        'gl_FragColor = vec4(a, a, a, a);',
      '}'
    ].join('\n');
  }
  // ドーナツリングMesh（128分割・頂点258・三角ストリップ）: 毎フレームはrIn/rOutの頂点座標更新のみ
  _makeFisheyeRingMesh(){
    if(!this._fisheyeCos){
      const seg=128;
      this._fisheyeCos=new Float32Array(seg+1);
      this._fisheyeSin=new Float32Array(seg+1);
      for(let i=0;i<=seg;i++){const a=i/seg*Math.PI*2;this._fisheyeCos[i]=Math.cos(a);this._fisheyeSin[i]=Math.sin(a);}
    }
    const seg=128;
    const verts=new Float32Array((seg+1)*4);
    const radial=new Float32Array((seg+1)*2);
    const idx=new Uint16Array(seg*6);
    for(let i=0;i<=seg;i++){
      radial[i*2]=0.0;   // 内周
      radial[i*2+1]=1.0; // 外周
    }
    for(let i=0;i<seg;i++){
      const o=i*6,v=i*2;
      idx[o]=v;idx[o+1]=v+1;idx[o+2]=v+2;
      idx[o+3]=v+1;idx[o+4]=v+3;idx[o+5]=v+2;
    }
    const geom=new PIXI.Geometry();
    geom.addAttribute('aVertexPosition',verts,2);
    geom.addAttribute('aRadial',radial,1);
    geom.addIndex(idx);
    const shader=PIXI.Shader.from(this._fisheyeRingShaderVert(),this._fisheyeRingShaderFrag(),{uAlpha:1});
    const mesh=new PIXI.Mesh(geom,shader);
    mesh.blendMode=PIXI.BLEND_MODES.ADD;
    const cos=this._fisheyeCos,sin=this._fisheyeSin;
    mesh._setRingRadii=(rIn,rOut)=>{
      for(let i=0;i<=seg;i++){
        const cs=cos[i],sn=sin[i],o=i*4;
        verts[o]=cs*rIn;verts[o+1]=sn*rIn;
        verts[o+2]=cs*rOut;verts[o+3]=sn*rOut;
      }
      geom.getBuffer('aVertexPosition').update();
    };
    return mesh;
  }
  _spawnFisheyeRings(gx,gy){
    if(fxVal('fisheye')<=0)return;
    if(!this._fisheyeRingCont){
      this._fisheyeRingCont=new PIXI.Container();
      this.effectsLayer.addChild(this._fisheyeRingCont);
      this._fisheyeRings=[];
      this._fisheyeRingPool=[];
    }
    // 同時リング数を2に制限（重複発火時の過負荷防止）
    if(this._fisheyeRings.length>=2){
      const old=this._fisheyeRings.shift();
      if(old&&old.sp){old.sp.visible=false;this._fisheyeRingPool.push(old.sp);}
    }
    // ドーナツMeshで軽量かつ柔らかいリング（帯のみ描画→フィルレート約90%削減）
    const sp=this._fisheyeRingPool.pop()||this._makeFisheyeRingMesh();
    sp.position.set(gx,gy);
    sp.visible=false;
    sp.baseR=53.76; // 初期外周半径（旧96pxスプライトの見た目と一致: 48*1.12）
    this._fisheyeRingCont.addChild(sp);
    this._fisheyeRings.push({sp,start:performance.now(),dur:300}); // 1.5倍速
    // 白い薄い柔らかい円パーティクル10個（広がって消える）
    // 白い薄い柔らかい円パーティクル3個（広がって消える）
    const now=performance.now();
    for(let i=0;i<3;i++){
      const ang=(i/3)*Math.PI*2+Math.random()*0.5;
      const dist=20+Math.random()*50;
      const px=gx+Math.cos(ang)*dist, py=gy+Math.sin(ang)*dist;
      const sz=5+Math.random()*8; // サイズ1/3
      const g=this._fxSpriteAcquire('glow',this._fisheyeRingCont,0xffffff,PIXI.BLEND_MODES.ADD);
      g.width=sz*2;g.height=sz*2;g.alpha=0.3+Math.random()*0.2;
      g.x=px;g.y=py;
      const dur=200+Math.random()*100; // 生存時間半分
      const pspd=2.88+Math.random()*3.84; // 飛距離さらに2倍
      this.particles.push({gfx:g,_fxSp:true,vx:Math.cos(ang)*pspd,vy:Math.sin(ang)*pspd-0.01,life:1,decay:1/dur,nograv:true,drag:0.98});
    }
  }
  _updateFisheyeRings(dt){
    if(!this._fisheyeRings||!this._fisheyeRings.length)return;
    const now=performance.now();
    for(let i=this._fisheyeRings.length-1;i>=0;i--){
      const r=this._fisheyeRings[i];
      const t=(now-r.start)/r.dur;
      if(t<0){r.sp.visible=false;continue;}
      if(t>=1){r.sp.visible=false;this._fisheyeRingPool.push(r.sp);this._fisheyeRings.splice(i,1);continue;}
      r.sp.visible=true;
      const e=1-Math.pow(1-t,3);
      const k=1+e*26; // 画面端まで拡大（旧スプライトと同一の拡大カーブ）
      r.sp._setRingRadii(r.sp.baseR*0.225*k,r.sp.baseR*k);
      r.sp.shader.uniforms.uAlpha=(1-t)*0.36; // ピーク視認性を高めた薄め表示
    }
  }

  _ensureRippleFilter(){
    if(this._rippleFilter)return true;
    if(!this.boardCont)return false;
    this._rippleFilter=_buildRippleFilter(settings.quality,(this.app&&this.app.renderer)?(this.app.renderer.resolution||1):1);
    const sc=this._uiScale||1,pad=48;
    this._rippleFilterArea=new PIXI.Rectangle(this.mainBX-pad,this.mainBY-pad,BOARD_W*sc+pad*2,BOARD_H*sc+pad*2);
    this.boardCont.filterArea=this._rippleFilterArea;
    this.boardCont.filters=null; // アニメ開始時に有効化
    return true;
  }

  _uvForGlobalPoint(globalX,globalY){
    if(!this._ensureRippleFilter()||!this._rippleFilterArea)return null;
    const a=this._rippleFilterArea;
    return [Math.max(0.001,Math.min(0.999,(globalX-a.x)/a.width)),Math.max(0.001,Math.min(0.999,(globalY-a.y)/a.height))];
  }

  _launchRippleAtUV(uv){
    if(!uv||settings.quality==='low'||settings.quality==='minimum')return;
if(!this._ensureRippleFilter())return;
    // filterAreaを現在の盤面位置に合わせて更新（盤面移動時の暗転防止）
    if(this.boardCont){
      const sc=this._uiScale||1,pad=48;
      this._rippleFilterArea=new PIXI.Rectangle(this.mainBX-pad,this.mainBY-pad,BOARD_W*sc+pad*2,BOARD_H*sc+pad*2);
      this.boardCont.filterArea=this._rippleFilterArea;
    }
    // 何回でも発火可能: タイマーをリセットして新しい波紋を開始する
    this._rippleFilter.uniforms.uCenter=[uv[0],uv[1]];
    this._rippleFilter.uniforms.uTime=0;
    this._rippleFilter.uniforms.uAmp=0.05*((settings.rippleStrength??100)/100);
    this._rippleFilter.uniforms.uSpeed=39*((settings.rippleSpeed??100)/100);
    this.boardCont.filters=[this._rippleFilter]; // アニメ中のみ有効化
    this._rippleActive=true;this._rippleT=0;
  }

  _updateRippleFx(dt){
    if(!this._rippleFilter)return;
    if(this._rippleActive){
      this._rippleT+=dt;
      this._rippleFilter.uniforms.uTime=this._rippleT/1000;
      if(this._rippleT>=this._rippleDuration){
        this._rippleActive=false;
        if(this.boardCont&&this.boardCont.filters)this.boardCont.filters=null; // オフスクリーン描画停止
      }
    }
  }

  // ライン送信時: 置いたミノの位置から相手の盤面のどこかへ矢印（数に応じたサイズ・ランダム明色・ベジェ軌道）
  onLinesSent(attack,lockX,lockY,type,rot){
    if(!this.boardCont||settings.particles==='off'||settings.quality==='minimum')return;
    const startP=this._boardCenterLocal(lockX,lockY,type,rot);
    const start=this.boardCont.toGlobal(new PIXI.Point(startP.x,startP.y));
    const isQP=(typeof quickPlayMode!=='undefined'&&quickPlayMode);
    let targets=this.opponentPlayers.filter(p=>{
      const d=this.opBoardData[p.id];
      return d&&!d.dead&&d.cont.visible;
    });
    if(isQP){
      // QP: 実際の攻撃対象に1本だけ（盤面が非表示でも矢印を出す）
      const _meSt=(typeof qpPlayerMap!=='undefined'&&qpPlayerMap)?qpPlayerMap[socket.id]:null;
      const _tid=_meSt&&_meSt.targetId;
      let _one=_tid?targets.find(p=>p.id===_tid):null;
      if(!_one)_one=targets[0]||null;
      if(!_one){
        const _alive=this.opponentPlayers.filter(p=>{
          const d=this.opBoardData[p.id];
          return d&&!d.dead;
        });
        _one=(_tid?_alive.find(p=>p.id===_tid):null)||_alive[0]||null;
      }
      if(!_one)return;
      targets=[_one];
    } else if(targets.length===0){
      return;
    }
    const _as=(settings.arrowSpeed||100)/100;
    const color=this._arrowColor();
    // 通常ルーム: spreadモードでは「分散した分の量」で矢印サイズを決める
    // （サーバーの resolveAttackTargets と同じ計算: 送信火力を生存対象数で均等割り）
    let perTarget=null;
    if(!isQP){
      const _mode=(typeof roomSettings!=='undefined'&&roomSettings&&roomSettings.targetMode)||'random';
      if(_mode==='spread'&&targets.length>1){
        const _sent = attack; // ダブルガベージは受信側×2（サーバーで処理）
        const _per=Math.floor(_sent/targets.length);
        if(_per>1) perTarget=_per;
      }
    }
    for(const p of targets){
      const d=this.opBoardData[p.id];
      const amt=(perTarget!=null)?perTarget:attack;
      const dur=300*(1/_as); // サイズ(攻撃量)に依存しない一定速度
      const size=Math.min(52,16+amt*4)*((settings.arrowSize||100)/100);
      // ゴミゲージではなく相手の盤面内のランダムな位置へ
      this._spawnArrow(start,this._boardRandomPoint(d.cont,d.boardW,d.boardH),size,color,dur);
    }
  }

  // 相手から攻撃を受けた時: 相手の盤面から自分の盤面へ矢印
  onLinesReceived(lines,fromId){
    if(!this.boardCont)return;
    // バッチコンボフラッシュ直後は onBatchComboFlush が3本を出すため1本は省略
    let skipArrow=false;
    if(this._batchFlushArrows&&this._batchFlushArrows[fromId]&&(performance.now()-this._batchFlushArrows[fromId])<2000){
      delete this._batchFlushArrows[fromId];
      skipArrow=true;
    }
    const d=this.opBoardData[fromId];
    let start;
    if(d&&d.cont.visible){
      start=this._boardRandomPoint(d.cont,d.boardW,d.boardH);
    }else{
      // 盤面が見えない相手: 画面外の左右から飛んでくる
      const cx=Math.random()<0.5?0:this.W;
      start={x:cx,y:this.H*(0.15+Math.random()*0.7)};
    }
    const end=this._boardRandomPoint(this.boardCont,BOARD_W,BOARD_H);
    const _as=(settings.arrowSpeed||100)/100;
    const dur=300*(1/_as); // サイズ(攻撃量)に依存しない一定速度
    const size=Math.min(52,16+lines*4)*((settings.arrowSize||100)/100);
    // 矢印が自盤面に着弾するタイミングで揺れ（レンズ波紋は相手盤面側で発生させるため自盤面では発火しない）
    const amp=(lines>0&&settings.shake!=='off'&&settings.shakeIntensity>0)?Math.min(24,4+lines*4)*(settings.shakeIntensity/100):0;
    if(!this._incomingShakes)this._incomingShakes=[];
    this._incomingShakes.push({t:0,dur:Math.max(1,dur),amp});
    if(skipArrow)return;
    if(settings.particles==='off'||settings.quality==='minimum')return;
    this._spawnArrow(start,end,size,this._arrowColor(),dur);
  }

  // 盤面ローカル座標内のランダムな点をスクリーン座標で返す
  // ばらつきを少なくするため中央付近に集中させる（散らし: ±0.30、spread指定で拡大可能）
  _boardRandomPoint(cont,w,h,spread){
    // 盤面本体(0,0)-(w,h)のワールド座標からランダム点を取る
    // （contのgetBoundsはNEXT/HOLD/ラベルを含むため使わない）
    const tl=cont.toGlobal(new PIXI.Point(0,0));
    const br=cont.toGlobal(new PIXI.Point(w,h));
    const s=spread!==undefined?Math.max(0,Math.min(0.5,spread)):0.30;
    return {x:tl.x+(br.x-tl.x)*(0.5+(Math.random()-0.5)*s*2),y:tl.y+(br.y-tl.y)*(0.5+(Math.random()-0.5)*s*2)};
  }

  _arrowColor(){
    const palette=[0xff006e,0xffaa00,0x00ffaa,0x00f5ff,0xaa00ff,0xffe600,0xff4dd2,0x4dff50];
    return palette[Math.floor(Math.random()*palette.length)];
  }

  _spawnArrow(p0,p2,size,color,dur){
    if(!this.effectsLayer)return;
    if(fxVal('arrows')<=0)return;
    const p1={x:this.W*(0.15+Math.random()*0.7),y:this.H*(0.2+Math.random()*0.6)};
    const g=new PIXI.Graphics();
    this.effectsLayer.addChild(g);
    this._sendArrows.push({g,p0:{x:p0.x,y:p0.y},p1,p2:{x:p2.x,y:p2.y},t:0,dur,size,color,trail:[]});
  }

  // B2B解除時: B2Bカウンターからカウント分の矢印が相手の盤面へ飛ぶ
  // 出発位置をバッジ中心から扇状に、目的場所を盤面全体にばらけさせる
  _spawnB2BBreakArrows(b2bCount){
    if(!this.effectsLayer||settings.particles==='off'||settings.quality==='minimum')return;
    const N=4;
    // 出発基準点: B2Bカウンター（バッジ）中央
    let base;
    try{
      if(this.b2bBadgeCont)base=this.b2bBadgeCont.toGlobal(new PIXI.Point(28,28));
    }catch(e){}
    if(!base)base={x:this.mainBX-90,y:this.mainBY+90};
    const targets=this.opponentPlayers.filter(p=>{
      const d=this.opBoardData[p.id];
      return d&&!d.dead&&d.cont.visible;
    });
    const _as=(settings.arrowSpeed||100)/100;
    const dur=300*(1/_as); // 他の矢印と同一の一定速度（サイズには依存しない）
    // 太さ: b2b解除時に3分割した送信量(b2bCount/3)に比例
    const per=Math.max(1,Math.floor(b2bCount/3));
    const size=Math.min(96,14*per)*((settings.arrowSize||100)/100);
    const colors=[0xff006e,0xffbe0b,0x00f5ff,0x00ffcc,0xaa00ff];
    // 目的場所: 相手盤面全体にばらけさせる（中央集中しない・互いの近接を回避）
    let ends=[];
    if(targets.length>0){
      for(let i=0;i<N;i++){
        const t=targets[i%targets.length];
        const d=this.opBoardData[t.id];
        let p;
        for(let retry=0;retry<8;retry++){
          p=this._boardRandomPoint(d.cont,d.boardW,d.boardH,0.5);
          if(!ends.some(e=>Math.abs(e.x-p.x)<90&&Math.abs(e.y-p.y)<90))break;
        }
        ends.push(p);
      }
    }else{
      ends=[
        {x:this.W*0.08,y:this.H*0.45},
        {x:this.W*0.92,y:this.H*0.4},
        {x:this.W*0.8,y:this.H*0.75},
        {x:this.W*0.16,y:this.H*0.82}
      ];
    }
    // 出発位置: バッジ中心の周囲を90°ずつ扇状にずらして4方向から飛ばす
    const offR=(36*(this._uiScale||1))*(0.85+Math.random()*0.3);
    for(let i=0;i<N;i++){
      const ang=(i/N)*Math.PI*2+((Math.random()-0.5)*0.4);
      const start={x:base.x+Math.cos(ang)*offR,y:base.y+Math.sin(ang)*offR};
      this._spawnArrow(start,ends[i],size,colors[i%colors.length],dur);
    }
  }

  // ボットのB2B解除時: ボットの盤面(バッジ)から自分の盤面へ4本の矢印
  _spawnBotB2BBreakArrows(d,b2bCount){
    if(!this.effectsLayer||settings.particles==='off'||settings.quality==='minimum')return;
    if(!d||!d.cont||d.cont._destroyed)return;
    const N=4;
    // 出発基準点: 相手のB2Bバッジ中心（なければ盤面中央）
    let base;
    try{
      if(d.b2bBadge&&d.b2bBadge.visible)base=d.b2bBadge.toGlobal(new PIXI.Point(d.b2bBadge._R||12,d.b2bBadge._R||12));
    }catch(e){}
    if(!base)base=this._boardRandomPoint(d.cont,d.boardW,d.boardH);
    const _as=(settings.arrowSpeed||100)/100;
    const dur=300*(1/_as); // 他の矢印と同一の一定速度（サイズには依存しない）
    // 太さ: b2b解除時に3分割した送信量(b2bCount/3)に比例
    const per=Math.max(1,Math.floor(b2bCount/3));
    const size=Math.min(96,14*per)*((settings.arrowSize||100)/100);
    const colors=[0xff006e,0xffbe0b,0x00f5ff,0x00ffcc,0xaa00ff];
    // 目的場所: 自分の盤面全体にばらけさせる（近接回避）
    const ends=[];
    if(this.boardCont){
      for(let i=0;i<N;i++){
        let p;
        for(let retry=0;retry<8;retry++){
          p=this._boardRandomPoint(this.boardCont,BOARD_W,BOARD_H,0.5);
          if(!ends.some(e=>Math.abs(e.x-p.x)<90&&Math.abs(e.y-p.y)<90))break;
        }
        ends.push(p);
      }
    }else{
      ends=[
        {x:this.W*0.08,y:this.H*0.45},
        {x:this.W*0.92,y:this.H*0.4},
        {x:this.W*0.8,y:this.H*0.75},
        {x:this.W*0.16,y:this.H*0.82}
      ];
    }
    const offR=(36*(this._uiScale||1))*(0.85+Math.random()*0.3);
    for(let i=0;i<N;i++){
      const ang=(i/N)*Math.PI*2+((Math.random()-0.5)*0.4);
      const start={x:base.x+Math.cos(ang)*offR,y:base.y+Math.sin(ang)*offR};
      this._spawnArrow(start,ends[i],size,colors[i%colors.length],dur);
    }
  }

  // 矢印の進行を更新（ベジェ曲線に沿って描画＋軌跡）
  _updateSendArrows(dt){
    if(!this._sendArrows||this._sendArrows.length===0)return;
    this._sendArrows=this._sendArrows.filter(a=>{
      a.t+=dt;
      if(a.t>=a.dur){try{a.g.destroy();}catch(e){}return false;}
      const p=a.t/a.dur,inv=1-p;
      const cx=inv*inv*a.p0.x+2*inv*p*a.p1.x+p*p*a.p2.x;
      const cy=inv*inv*a.p0.y+2*inv*p*a.p1.y+p*p*a.p2.y;
      const tx=2*inv*(a.p1.x-a.p0.x)+2*p*(a.p2.x-a.p1.x);
      const ty=2*inv*(a.p1.y-a.p0.y)+2*p*(a.p2.y-a.p1.y);
      const ang=Math.atan2(ty,tx);
      a.trail.push({x:cx,y:cy});
      if(a.trail.length>18)a.trail.shift();
      const g=a.g;g.clear();
      const sz=a.size;
      // 軌跡: 後ろほど小さく薄く
      for(let i=0;i<a.trail.length;i++){
        const tr=a.trail[i];
        const k=(i+1)/a.trail.length;
        g.beginFill(a.color,(0.5*k));
        g.drawCircle(tr.x,tr.y,Math.max(1.5,sz*0.5*k));
        g.endFill();
      }
      // 矢印本体（接線方向に三角形）
      g.beginFill(a.color,0.9);
      g.moveTo(cx+Math.cos(ang)*sz,cy+Math.sin(ang)*sz);
      g.lineTo(cx+Math.cos(ang+2.5)*sz*0.5,cy+Math.sin(ang+2.5)*sz*0.5);
      g.lineTo(cx+Math.cos(ang-2.5)*sz*0.5,cy+Math.sin(ang-2.5)*sz*0.5);
      g.closePath();g.endFill();
      return true;
    });
  }

  _spawnDuoLightning(p0,p2,attack,dur){
    if(!this.effectsLayer)return;
    const g=new PIXI.Graphics();
    this.effectsLayer.addChild(g);
    const a=Math.max(1,attack||1);
    this._duoLightnings.push({g,p0:{x:p0.x,y:p0.y},p2:{x:p2.x,y:p2.y},t:0,dur:dur||300,seed:Math.random()*1000,width:Math.min(11,4+a*0.6)});
  }

  _duoLightningPath(g,a,b,amp,width,alpha,seed,wobble){
    const dx=b.x-a.x,dy=b.y-a.y;
    const len=Math.max(1,Math.hypot(dx,dy));
    const nx=-dy/len,ny=dx/len;
    const segs=Math.max(6,Math.min(18,Math.round(len/28)));
    let px=a.x,py=a.y;
    g.lineStyle(width,0xff2e63,alpha*0.35);
    g.moveTo(px,py);
    for(let i=1;i<=segs;i++){
      const t=i/segs;
      const noise=Math.sin(i*12.9898+seed)+Math.cos(i*7.233+wobble)*0.55;
      const off=noise*amp*Math.sin(Math.PI*t);
      const x=a.x+dx*t+nx*off,y=a.y+dy*t+ny*off;
      g.lineTo(x,y);
      if(i>1&&i<segs&&i%3===0){
        const bl=amp*(1.2+Math.abs(Math.sin(i*4.11+seed)));
        g.moveTo(x,y);
        g.lineTo(x+nx*bl+dx/len*bl*0.5,y+ny*bl+dy/len*bl*0.5);
        g.moveTo(x,y);
      }
      px=x;py=y;
    }
    g.lineStyle(Math.max(1,width*0.45),0xffffff,Math.min(1,alpha*1.25));
    g.moveTo(a.x,a.y);
    for(let i=1;i<=segs;i++){
      const t=i/segs;
      const noise=Math.sin(i*12.9898+seed)+Math.cos(i*7.233+wobble)*0.55;
      const off=noise*amp*Math.sin(Math.PI*t);
      g.lineTo(a.x+dx*t+nx*off,a.y+dy*t+ny*off);
    }
  }

  _updateDuoLightnings(dt){
    if(!this._duoLightnings||this._duoLightnings.length===0)return;
    this._duoLightnings=this._duoLightnings.filter(b=>{
      b.t+=dt;
      if(b.t>=b.dur){try{b.g.destroy();}catch(e){}return false;}
      const p=b.t/b.dur;
      const grow=Math.min(1,p*5);
      const alpha=p<0.65?1:Math.max(0,1-(p-0.65)/0.35);
      const end={x:b.p0.x+(b.p2.x-b.p0.x)*grow,y:b.p0.y+(b.p2.y-b.p0.y)*grow};
      const amp=7+6*Math.sin(p*Math.PI);
      const g=b.g;g.clear();
      this._duoLightningPath(g,b.p0,end,amp*1.7,b.width*1.8,alpha*0.4,b.seed,b.t*0.02);
      this._duoLightningPath(g,b.p0,end,amp,b.width,alpha,b.seed,b.t*0.02);
      if(p>0.45){
        g.beginFill(0xffffff,alpha*0.8);
        g.drawCircle(end.x,end.y,b.width*(p>0.85?(1-p)*4:1));
        g.endFill();
      }
      return true;
    });
  }

  // 敵ボードの煙エフェクト更新
  _updateOpponentSmoke(pid, dt){
    const d=this.opBoardData[pid];
    if(!d||d.dead||!d.smokeLayer||settings.particles==='off'||settings.quality==='minimum')return;
    if(fxVal('smoke')<=0)return;
    if(!d.cont.visible)return;
    if(!d.board){return;}
    // 積み上がり計算
    const boardArr=d.board;
    const offset=boardArr.length>ROWS?HIDDEN:0;
    let topRow=ROWS+HIDDEN;
    for(let r=0;r<boardArr.length;r++){
      if(boardArr[r]&&boardArr[r].some(v=>v)){topRow=r;break;}
    }
    // 敵は小さいボード（showAbove行付き）。可視上部6行以内で危機
    const dangerStart=offset+6;
    const danger=Math.max(0,Math.min(1,(dangerStart-topRow)/4));

    if(danger<=0){
      d.smokeParticles=d.smokeParticles.filter(p=>{
        p.life-=0.025;p.gfx.alpha=Math.max(0,p.life*p.maxAlpha);
        p.gfx.x+=p.vx;p.gfx.y+=p.vy;p.vx+=(Math.random()-0.5)*0.03;
        p.gfx.scale.x*=p.expandX;p.gfx.scale.y*=p.expandY;p.gfx.rotation+=p.rot;
        if(p.life<=0){try{p.gfx.destroy();}catch(e){}return false;}return true;
      });
      return;
    }

    // 煙レイヤー位置を実際の描画矩形に追従させる（getBounds基準）
    if(d.cont){
      const bb=this._opBoardBounds(d);
      d.smokeLayer.x=bb.x;d.smokeLayer.y=bb.y;
      d.smokeLayer.rotation=0;
      d.smokeLayer.scale.set(bb.width/(d.boardW||1),bb.height/(d.boardH||1));
    }

    d.smokeTick=(d.smokeTick||0)+dt;
    const rate=Math.max(200,380-danger*180);
    if(d.smokeTick>=rate){
      d.smokeTick=0;
      const bw=d.boardW,bh=d.boardH;
      const sides=[
        {x:bw/2,y:0,   dx:0, dy:-1},
        {x:bw/2,y:bh,  dx:0, dy:1},
        {x:0,   y:bh/2,dx:-1,dy:0},
        {x:bw,  y:bh/2,dx:1, dy:0},
      ];
      const side=sides[Math.floor(Math.random()*4)];
      this._spawnNoiseSmokePuff(side.x,side.y,side.dx,side.dy,danger,d.smokeLayer,d.smokeParticles);
    }
    d.smokeParticles=d.smokeParticles.filter(p=>{
      p.life-=p.decay;
      const lifeRatio=p.life/p.maxLife;
      let alpha;
      if(lifeRatio>0.8){alpha=p.maxAlpha*(1-lifeRatio)*5;}
      else if(lifeRatio>0.3){alpha=p.maxAlpha;}
      else{alpha=p.maxAlpha*(lifeRatio/0.3);}
      p.gfx.alpha=Math.max(0,alpha);
      p.gfx.x+=p.vx;p.gfx.y+=p.vy;
      if(p.noisePhase!==undefined){p.noisePhase+=p.noiseFreq;p.vx+=Math.sin(p.noisePhase)*p.noiseAmp;}
      else{p.vx+=(Math.random()-0.5)*0.04;}
      p.vx*=0.97;p.vy*=0.990;
      p.gfx.scale.x*=p.expandX;p.gfx.scale.y*=p.expandY;p.gfx.rotation+=p.rot;
      if(p.life<=0){try{p.gfx.destroy();}catch(e){}return false;}return true;
    });
  }

  // バッチコンボ: 一括送信エフェクト
  onBatchComboFlush(fromId, total) {
    if (!this.opBoardData) return;
    const d = this.opBoardData[fromId];
    if (!d) return;
    // バッチコンボ蓄積分の一括送信は既に onLinesReceived の1本を後続で受けるため、
    // 3本同時の矢印に置き換える（直後の receive_garbage では二重にならないよう抑制）
    if (!this._batchFlushArrows) this._batchFlushArrows = {};
    this._batchFlushArrows[fromId] = performance.now();
    // 相手ボードにフラッシュエフェクト
    if (d.flashGfx) {
      d.flashGfx.clear();
      d.flashGfx.beginFill(0xff006e, 0.6);
      d.flashGfx.drawRect(0, 0, d.boardW, d.boardH);
      d.flashGfx.endFill();
      d.flashGfx.alpha = 1;
      setTimeout(() => { d.flashGfx.alpha = 0; }, 300);
    }
    // 3本同時: 相手の盤面から自分の盤面のランダム位置へ
    if (!this.boardCont || settings.particles==='off' || settings.quality==='minimum') return;
    const start = this._boardRandomPoint(d.cont, d.boardW, d.boardH);
    const _as=(settings.arrowSpeed||100)/100;
    const dur=300*(1/_as); // サイズ(攻撃量)に依存しない一定速度
    const size=Math.min(52,16+total*4)*((settings.arrowSize||100)/100);
    const colors=[0xff006e,0xffbe0b,0x00f5ff];
    for(let i=0;i<3;i++){
      this._spawnArrow(start,this._boardRandomPoint(this.boardCont,BOARD_W,BOARD_H),size,colors[i],dur);
    }
  }
} // end class GameRenderer

// ---- Input ----
// ---- SpectatorRenderer ----
// 観戦モード専用レンダラー: 全プレイヤーのボードを画面に均等配置
class SpectatorRenderer{
  constructor(app,players){
    this.app=app;this.players=players;
    this.W=app.screen.width;this.H=app.screen.height;
    this.opBoardData={};
    this.root=new PIXI.Container();app.stage.addChild(this.root);
    this._buildBoards();
    // 誰が誰へ攻撃したかの矢印（盤面より前面に描画）
    this._arrows=[];
    this.arrowLayer=new PIXI.Container();this.root.addChild(this.arrowLayer);
  }
  _buildBoards(){
    const n=this.players.length;
    if(n===0)return;
    // 再構築時は既存盤面を破棄して全盤面を作り直す（途中参加対応）
    Object.values(this.opBoardData).forEach(d=>{try{d.cont.destroy({children:true});}catch(e){}});
    this.opBoardData={};
    // セルサイズをプレイヤー数と画面幅から自動計算
    const maxCell=Math.floor(Math.min(this.W/(n*getGameCols()+n+1), this.H/(ROWS+4)));
    const cell=Math.max(8,Math.min(22,maxCell));
    const bw=getGameCols()*cell,bh=ROWS*cell;
    const totalW=n*bw+(n+1)*Math.floor(cell*0.8);
    const startX=(this.W-totalW)/2;
    const startY=(this.H-bh)/2;
    this._startY=startY; // update()で使用
    this.players.forEach((p,i)=>{
      const x=startX+i*(bw+Math.floor(cell*0.8));
      const pivotX=bw/2,pivotY=bh/2;
      const boardWrap=new PIXI.Container();boardWrap.x=x+pivotX;boardWrap.y=startY+pivotY;this.root.addChild(boardWrap);
      const cont=new PIXI.Container();cont.pivot.set(pivotX,pivotY);boardWrap.addChild(cont);
      const isBot=!!p.isBot;
      const borderCol=isBot?0xffbe0b:0x00f5ff;
      const bg=new PIXI.Graphics();
      bg.beginFill(0x000010,0.9);bg.drawRect(0,0,bw,bh);bg.endFill();
      bg.lineStyle(1,borderCol,0.5);bg.drawRect(0,0,bw,bh);
      // グリッド
      bg.lineStyle(0.3,0x0a2a4a,0.6);
      for(let c=1;c<getGameCols();c++){bg.moveTo(c*cell,0);bg.lineTo(c*cell,bh);}
      for(let r=1;r<ROWS;r++){bg.moveTo(0,r*cell);bg.lineTo(bw,r*cell);}
      cont.addChild(bg);
      const nameCol=isBot?0xffbe0b:0x00f5ff;
      const ntxt=new PIXI.Text(p.name.toUpperCase(),new PIXI.TextStyle({fontFamily:'Share Tech Mono',fontSize:Math.max(8,cell*0.55),fill:nameCol,letterSpacing:1}));
      ntxt.x=0;ntxt.y=-cell*1.2;cont.addChild(ntxt);
      const boardGfx=new PIXI.Graphics();cont.addChild(boardGfx);
      const sst=new PIXI.TextStyle({fontFamily:'Share Tech Mono',fontSize:Math.max(7,cell*0.5),fill:0x888888});
      const stxt=new PIXI.Text('0000000',sst);stxt.x=0;stxt.y=bh+4;cont.addChild(stxt);

      const ppsTxt=new PIXI.Text('0.00 PPS',new PIXI.TextStyle({fontFamily:'Share Tech Mono',fontSize:Math.max(6,cell*0.45),fill:0x00f5ff}));ppsTxt.x=0;ppsTxt.y=bh+cell*1.2;cont.addChild(ppsTxt);
      const apmTxt=new PIXI.Text('0 APM',new PIXI.TextStyle({fontFamily:'Share Tech Mono',fontSize:Math.max(6,cell*0.45),fill:0xff8500}));apmTxt.x=0;apmTxt.y=bh+cell*1.2+10;cont.addChild(apmTxt);
      const vsTxt=new PIXI.Text('0 VS',new PIXI.TextStyle({fontFamily:'Share Tech Mono',fontSize:Math.max(6,cell*0.45),fill:0xcc44ff}));vsTxt.x=0;vsTxt.y=bh+cell*1.2+20;cont.addChild(vsTxt);
      const gMeterGfx=new PIXI.Graphics();gMeterGfx.x=-4;gMeterGfx.y=0;cont.addChild(gMeterGfx);

      // 死亡オーバーレイ
      const deadOverlay=new PIXI.Graphics();
      deadOverlay.beginFill(0x000000,0.55);deadOverlay.drawRect(0,0,bw,bh);deadOverlay.endFill();
      deadOverlay.visible=false;cont.addChild(deadOverlay);
      const deadTxt=new PIXI.Text('💀',new PIXI.TextStyle({fontSize:cell*1.8}));
      deadTxt.anchor.set(0.5);deadTxt.x=bw/2;deadTxt.y=bh/2;deadTxt.visible=false;cont.addChild(deadTxt);
      const effectsLayer=new PIXI.Container();cont.addChild(effectsLayer);
      this.opBoardData[p.id]={boardWrap,cont,boardGfx,scoreTxt:stxt,ppsTxt,apmTxt,vsTxt,gMeterGfx,effectsLayer,cell,bw,bh,board:null,currentPiece:null,dead:false,deadOverlay,deadTxt,score:0,pps:0,apm:0,vs:0,garbageQueue:[],sinkOffset:0,tilt:0,tiltTarget:0,particles:[]};

    });
    // B2Bバッジを最前面へ（相手盤面に隠れないように）
    if(this.b2bBadgeCont&&this.b2bBadgeCont.parent===this.root)this.root.addChild(this.b2bBadgeCont);
  }
  drawAll(){
    this.players.forEach(p=>this._drawBoard(p.id));
  }
  _drawBoard(pid){
    const d=this.opBoardData[pid];if(!d)return;
    const g=d.boardGfx;
    const {cell,bh}=d;
    
    // Stats update (値が変わった時だけ再設定)
    if(d.ppsTxt){const _pv=(d.pps||0).toFixed(2)+' PPS';if(d.ppsTxt.__c!==_pv){d.ppsTxt.__c=_pv;d.ppsTxt.text=_pv;}}
    if(d.apmTxt){const _pv=Math.round(d.apm||0)+' APM';if(d.apmTxt.__c!==_pv){d.apmTxt.__c=_pv;d.apmTxt.text=_pv;}}
    if(d.vsTxt){const _pv=Math.round(d.vs||0)+' VS';if(d.vsTxt.__c!==_pv){d.vsTxt.__c=_pv;d.vsTxt.text=_pv;}}

    // Garbage Meter（キュー変化+スライドアニメ中のみ再描画）
    const _qChg=d.garbageQueue!==d._sigQ;
    if(_qChg){d._sigQ=d.garbageQueue;d._meterUntil=performance.now()+420;}
    if(d.gMeterGfx&&(_qChg||performance.now()<(d._meterUntil||0))){
      d.gMeterGfx.clear();
      if(d.garbageQueue && d.garbageQueue.length > 0){
        const now = performance.now();
        let totalLines = 0;
        let currentY = bh;
        const gutterPerLine = bh / ROWS;
        const tracks=qpMatchGarbageTracks(d,d.garbageQueue);
        for (let i=0;i<d.garbageQueue.length;i++) {
          const queueItem=d.garbageQueue[i];
          const lines = queueItem.lines;
          const h = lines * gutterPerLine;
          const t=Math.min(1,(now-tracks[i].start)/320);
          const ease=1-Math.pow(1-t,3);
          const y=currentY-h-(1-ease)*h;
          let col = 0xcccccc;
          const timeLeft = queueItem.readyAt - now;
          if (timeLeft <= 200) col = 0xff006e;
          else if (timeLeft <= 600) col = 0xffbe0b;
          d.gMeterGfx.beginFill(col, 0.85*ease);
          d.gMeterGfx.drawRect(0, y, 2, h);
          d.gMeterGfx.endFill();
          currentY -= h;
          totalLines += lines;
          if (totalLines >= 20) break;
        }
      }else{
        qpMatchGarbageTracks(d,[]);
      }
    }

    const HIDDEN_ROWS=HIDDEN;
    // ── 差分描画: 盤面/現在ピース/危険度に変化があった時だけ盤面を再描画 ──
    const _cpS=d.currentPiece;
    const _pieceSig=_cpS?(_cpS.x+'|'+Math.round(_cpS.y)+'|'+(((_cpS.rotation||0)%4)+4)%4+'|'+_cpS.type):'';
    const totalQ = (d.garbageQueue||[]).reduce((s,g2)=>s+g2.lines,0);
    const _sigChg=!d._sigInit||d.board!==d._sigB||_pieceSig!==d._sigP||totalQ!==(d._sigTQ||0);
    if(!_sigChg)return;
    d._sigInit=true;d._sigB=d.board;d._sigP=_pieceSig;d._sigTQ=totalQ;
    g.clear();
    if(!d.board){g.beginFill(0x000010,0.3);g.drawRect(0,0,d.bw,bh);g.endFill();return;}
    
    // Danger Border
    const bg = d.cont.children[0];
    if (bg && bg.clear) {
      bg.clear();
      bg.beginFill(0x000010, 0.9); bg.drawRect(0,0,d.bw,bh); bg.endFill();
      const bCol = totalQ >= 10 ? 0xff006e : (!!d.isBot ? 0xffbe0b : 0x00f5ff);
      bg.lineStyle(1, bCol, totalQ >= 10 ? 0.9 : 0.5); bg.drawRect(0,0,d.bw,bh);
      bg.lineStyle(0.3, 0x0a2a4a, 0.6);
      for(let c=1;c<getGameCols();c++){bg.moveTo(c*cell,0);bg.lineTo(c*cell,bh);}
      for(let r=1;r<ROWS;r++){bg.moveTo(0,r*cell);bg.lineTo(d.bw,r*cell);}
    }

    // リバウンドMOD時のみ、一番上のゴミ段より下のゴミを段階的に透明にする
    let _topGarbageRow=-1;
    for(let r=HIDDEN_ROWS;r<ROWS+HIDDEN_ROWS;r++){
      const rr=d.board[r];
      if(rr&&rr.some(c=>c==='G'||c==='R')){_topGarbageRow=r;break;}
    }
    const _gbRebound=(playerMods[pid]||'none')==='rebound';
    const garbAlpha=(rr)=>{
      if(!_gbRebound) return 1;
      if(_topGarbageRow<0) return 1;
      const dep=rr-_topGarbageRow;
      if(dep<=0) return 1;
      if(dep===1) return 0.75;
      if(dep===2) return 0.5;
      if(dep===3) return 0.25;
      return 0;
    };
    for(let r=HIDDEN_ROWS;r<ROWS+HIDDEN_ROWS;r++){
      const row=d.board[r];
      const isGarbageRow=row&&row.some(c=>c==='G'||c==='R');
      for(let c=0;c<getGameCols();c++){
        const v=row&&row[c];
        if(!v){
          if(bombMode&&isGarbageRow){
            const dy=(r-HIDDEN_ROWS)*cell,dx=c*cell;
            g.beginFill(0xff4400,0.4);
            g.drawRect(dx+1,dy+1,cell-3,cell-3);
            g.endFill();
            g.beginFill(0xffaa00,0.6);
            const ins=Math.floor(cell*0.22);
            g.drawRect(dx+ins,dy+ins,cell-2*ins-1,cell-2*ins-1);
            g.endFill();
            g.beginFill(0xffffff,0.5);
            g.drawRect(dx+cell/2-1,dy+cell/2-1,3,3);
            g.endFill();
            g.lineStyle(1,0xff6600,0.5);
            g.drawRect(dx+1,dy+1,cell-3,cell-3);
            g.lineStyle(0);
          }
          continue;
        }
        let color;
        if(typeof v==='number'&&v>=1&&v<=10){color=[0xcc2266,0xbb2277,0xaa2288,0x992299,0x8822aa,0x772299,0x6633aa,0x5544bb,0x4433cc,0x3322dd][v-1];}
        else if(v==='R'){
          const t=Math.max(0,Math.min(1,(r-HIDDEN_ROWS)/(ROWS-1)));
          const topC=0x4f9fff,botC=0x0a1a4a;
          const rr=Math.floor(((topC>>16)&0xff)+(((botC>>16)&0xff)-((topC>>16)&0xff))*t);
          const gg=Math.floor(((topC>>8)&0xff)+(((botC>>8)&0xff)-((topC>>8)&0xff))*t);
          const bb=Math.floor((topC&0xff)+((botC&0xff)-(topC&0xff))*t);
          color=(rr<<16)|(gg<<8)|bb;
        } else { color=PIECE_COLORS[v]||0x334455; }
        const dy=(r-HIDDEN_ROWS)*cell,dx=c*cell,s=cell-1;
        const _ga=((v==='G'||v==='R')?garbAlpha(r):1);
        g.beginFill(color,_ga);g.drawRect(dx+1,dy+1,s-1,s-1);g.endFill();
        g.beginFill(0xffffff,0.3*_ga);g.drawRect(dx+1,dy+1,s-1,2);g.drawRect(dx+1,dy+1,2,s-1);g.endFill();
      }
    }
    // Hard Duo: 相手の永久ゴミ（R/固定行）を最下段に描画
    let _qpPermRows=d._qpPermanentRows||0;
    if(!_qpPermRows&&d.board){
      for(let r=ROWS+HIDDEN_ROWS-1;r>=0;r--){
        if(!(d.board[r]&&d.board[r].length&&d.board[r].every(c=>c==='R')))break;
        _qpPermRows++;
      }
    }
    for(let l=0;l<_qpPermRows;l++){
      const r=ROWS+HIDDEN_ROWS-1-l;
      const dy=(r-HIDDEN_ROWS)*cell,t=(ROWS-1-r+HIDDEN_ROWS)/(ROWS-1||1);
      const topC=0x4f9fff,botC=0x0a1a4a;
      const rr=Math.floor(((topC>>16)&0xff)+(((botC>>16)&0xff)-((topC>>16)&0xff))*t);
      const gg=Math.floor(((topC>>8)&0xff)+(((botC>>8)&0xff)-((topC>>8)&0xff))*t);
      const bb=Math.floor((topC&0xff)+((botC&0xff)-(topC&0xff))*t);
      const col=(rr<<16)|(gg<<8)|bb;
      const s=cell-1;
      for(let c=0;c<getGameCols();c++){
        const dx=c*cell;
        g.beginFill(col,0.9);g.drawRect(dx+1,dy+1,s-1,s-1);g.endFill();
        g.beginFill(0xffffff,0.35);g.drawRect(dx+1,dy+1,s-1,3);g.drawRect(dx+1,dy+1,3,s-1);g.endFill();
        g.beginFill(0x000000,0.4);g.drawRect(dx+1,dy+s-2,s-1,2);g.drawRect(dx+s-2,dy+1,2,s-1);g.endFill();
      }
    }
    // ゴースト（ハードドロップ予測位置）
    if(d.currentPiece&&!d.dead&&d.board){
      const {type,rotation,x,y}=d.currentPiece;
      const gShape=PIECE_SHAPES[type]&&PIECE_SHAPES[type][((rotation%4)+4)%4];
      if(gShape){
        let gy=y;
        const totalRows=d.board.length;
        const cols=getGameCols();
        ghostLoop:
        while(true){
          for(let r=0;r<gShape.length;r++)for(let c=0;c<gShape[r].length;c++){
            if(!gShape[r][c])continue;
            const ny=gy+r+1;
            const nx=x+c;
            if(nx<0||nx>=cols||ny>=totalRows)break ghostLoop;
            if(ny>=0&&d.board[ny]&&d.board[ny][nx])break ghostLoop;
          }
          gy++;
        }
        if(gy!==y){
          const ghostColor=PIECE_COLORS[type]||0xffffff;
          for(let r=0;r<gShape.length;r++)for(let c=0;c<gShape[r].length;c++){
            if(!gShape[r][c])continue;
            const dr=gy+r-HIDDEN_ROWS;if(dr<0)continue;
            const dx=(x+c)*cell,dy=dr*cell,s=cell-1;
            g.lineStyle(0);
            g.beginFill(ghostColor,0.22);
            g.drawRect(dx+1,dy+1,s-1,s-1);
            g.endFill();
            const lw=Math.max(1,cell*0.08);
            g.lineStyle(lw,ghostColor,0.90);
            g.drawRect(dx+1,dy+1,s-1,s-1);
            g.lineStyle(0);
          }
        }
      }
    }
    // 現在ミノ
    if(d.currentPiece&&!d.dead){
      const {type,rotation,x,y}=d.currentPiece;
      const shape=PIECE_SHAPES[type]&&PIECE_SHAPES[type][((rotation%4)+4)%4];
      if(shape){
        const color=PIECE_COLORS[type]||0xffffff;
        for(let r=0;r<shape.length;r++)for(let c=0;c<shape[r].length;c++){
          if(!shape[r][c])continue;
          const dr=y+r-HIDDEN_ROWS;if(dr<0)continue;
          const dx=(x+c)*cell,dy=dr*cell,s=cell-1;
          g.beginFill(color,0.9);g.drawRect(dx+1,dy+1,s-1,s-1);g.endFill();
          g.beginFill(0xffffff,0.35);g.drawRect(dx+1,dy+1,s-1,2);g.drawRect(dx+1,dy+1,2,s-1);g.endFill();
        }
      }
    }
  }
  update(dt){
    this.players.forEach(p=>{
      this._drawBoard(p.id);
      const d=this.opBoardData[p.id];if(!d)return;
      // 傾き
      d.tilt+=(d.tiltTarget-d.tilt)*0.025;
      if(Math.abs(d.tilt)<0.0005&&Math.abs(d.tiltTarget)<0.0005)d.tilt=0;
      if(d.boardWrap)d.boardWrap.rotation=d.tilt;
      // sinkOffsetアニメ（ライン消去・ハードドロップ時に盤面が沈み込む）
      if(d.sinkOffset){
        d.sinkOffset*=0.92;
        if(d.sinkOffset<0.3){d.sinkOffset=0; d.cont.y=0;}
        else d.cont.y=d.sinkOffset;
      }
      // パーティクル
      if(d.particles&&d.particles.length){
        d.particles=d.particles.filter(q=>{
          q.gfx.x+=q.vx;q.gfx.y+=q.vy;q.vy+=0.28;q.life-=q.decay;q.gfx.alpha=q.life;
          if(q.rot)q.gfx.rotation+=q.rot;
          if(q.life<=0){try{q.gfx.destroy();}catch(e){}return false;}return true;
        });
      }
    });
    _opRippleUpdateAll(this.opBoardData,dt);
    this._updateArrows(dt);
  }

  // 盤面のスクリーン座標での中心を返す
  _boardCenter(d){
    try{
      const tl=d.cont.toGlobal(new PIXI.Point(0,0));
      const br=d.cont.toGlobal(new PIXI.Point(d.bw,d.bh));
      return {x:(tl.x+br.x)/2,y:(tl.y+br.y)/2};
    }catch(e){return {x:this.W/2,y:this.H/2};}
  }

  // 誰が誰へ攻撃したかを示す矢印（fromId の盤面 → toId の盤面）を出す
  showAttackArrow(fromId,toId,attack){
    if(!fromId||!toId||fromId===toId)return;
    if(settings.particles==='off'||settings.quality==='minimum')return;
    const df=this.opBoardData[fromId],dt=this.opBoardData[toId];
    if(!df||!dt)return;
    const p0=this._boardCenter(df);
    const p2=this._boardCenter(dt);
    const _as=(settings.arrowSpeed||100)/100;
    const amt=attack||0;
    const dur=300*(1/_as); // サイズ(攻撃量)に依存しない一定速度
    const size=Math.min(52,16+amt*4)*((settings.arrowSize||100)/100);
    const palette=[0xff006e,0xffaa00,0x00ffaa,0x00f5ff,0xaa00ff,0xffe600,0xff4dd2,0x4dff50];
    const color=palette[Math.floor(Math.random()*palette.length)];
    const p1={x:this.W*(0.15+Math.random()*0.7),y:this.H*(0.2+Math.random()*0.6)};
    const g=new PIXI.Graphics();
    this.arrowLayer.addChild(g);
    this._arrows.push({g,p0,p1,p2,t:0,dur,size,color,trail:[]});
  }

  _updateArrows(dt){
    if(!this._arrows||this._arrows.length===0)return;
    this._arrows=this._arrows.filter(a=>{
      a.t+=dt;
      if(a.t>=a.dur){try{a.g.destroy();}catch(e){}return false;}
      const p=a.t/a.dur,inv=1-p;
      const cx=inv*inv*a.p0.x+2*inv*p*a.p1.x+p*p*a.p2.x;
      const cy=inv*inv*a.p0.y+2*inv*p*a.p1.y+p*p*a.p2.y;
      const tx=2*inv*(a.p1.x-a.p0.x)+2*p*(a.p2.x-a.p1.x);
      const ty=2*inv*(a.p1.y-a.p0.y)+2*p*(a.p2.y-a.p1.y);
      const ang=Math.atan2(ty,tx);
      a.trail.push({x:cx,y:cy});
      if(a.trail.length>18)a.trail.shift();
      const g=a.g;g.clear();
      const sz=a.size;
      for(let i=0;i<a.trail.length;i++){
        const tr=a.trail[i];
        const k=(i+1)/a.trail.length;
        g.beginFill(a.color,(0.5*k));
        g.drawCircle(tr.x,tr.y,Math.max(1.5,sz*0.5*k));
        g.endFill();
      }
      g.beginFill(a.color,0.9);
      g.moveTo(cx+Math.cos(ang)*sz,cy+Math.sin(ang)*sz);
      g.lineTo(cx+Math.cos(ang+2.5)*sz*0.5,cy+Math.sin(ang+2.5)*sz*0.5);
      g.lineTo(cx+Math.cos(ang-2.5)*sz*0.5,cy+Math.sin(ang-2.5)*sz*0.5);
      g.closePath();g.endFill();
      return true;
    });
  }
  markDead(pid){
    const d=this.opBoardData[pid];if(!d)return;
    d.dead=true;
    d.deadOverlay.visible=true;d.deadTxt.visible=true;
  }

  triggerOpponentSpin(pid,spinType){
    const d=this.opBoardData[pid];if(!d||d.dead)return;
    const isTSpin=spinType&&spinType.startsWith('T');
    if(!isTSpin&&!spinType)return;
    d.tiltTarget=isTSpin?0.065:-0.065;
    setTimeout(()=>{if(d)d.tiltTarget=0;},500);
  }

  triggerOpponentLineClear(pid,count,spinType,isB2B,ren,allClear,attack,lockX,lockY){
    const d=this.opBoardData[pid];if(!d||d.dead)return;
    // 6ライン以上の攻撃を送った「瞬間」→ 相手自身の盤面でレンズ波紋
    if((attack||0)>=10){
      const cellLocal=d.bw/getGameCols();
      _opRippleLaunch(d,d.cont,d.bw,d.bh,cellLocal,lockX,lockY);
    }
    // 傾き
    const isTDouble=spinType==='TSPIN'&&count===2;
    const isTTriple=spinType==='TSPIN'&&count===3;
    if(count>=4||allClear||(spinType&&spinType!=='MINI_TSPIN')){
      d.tiltTarget=(spinType&&spinType.startsWith('T'))?0.07:-0.055;
      setTimeout(()=>{if(d)d.tiltTarget=0;},500);
    }
    // ライン消去時の沈み込み
    const renScale=Math.min((ren||0),10)/10;
    const prevSink=d.sinkOffset||0;
    if(count>=4||allClear){
      d.sinkOffset=Math.max(prevSink,24);
    } else if(count===1||count===2||count===3){
      if(spinType)d.sinkOffset=Math.max(prevSink,18+renScale*6);
      else d.sinkOffset=Math.max(prevSink,10+renScale*14);
    }
    // ALL CLEAR spinning text
    if(allClear&&this.effectsLayer){
      const sc=this._uiScale||1;
      const txt=new PIXI.Text('ALL CLEAR!',new PIXI.TextStyle({
        fontFamily:'Orbitron,sans-serif',fontSize:Math.floor(72*sc),fill:0xffff88,
        stroke:0x000000,strokeThickness:8,fontWeight:'900',
        dropShadow:true,dropShadowColor:0xffaa00,dropShadowBlur:20
      }));
      txt.anchor.set(0.5);
      txt.x=this.mainBX+BOARD_W*sc/2;
      txt.y=this.mainBY+BOARD_H*sc*0.28;
      txt.scale.set(0.3);
      const bg=new PIXI.Graphics();
      bg.beginFill(0x000000,0.6);
      bg.drawRoundedRect(-txt.width/2-20,-txt.height/2-12,txt.width+40,txt.height+24,12);
      bg.endFill();
      bg.scale.set(0.3);
      this.effectsLayer.addChild(bg);
      this.effectsLayer.addChild(txt);
      if(!this._allClearTexts)this._allClearTexts=[];
      this._allClearTexts.push({gfx:txt,timer:0,bg});
    }
  }
}

// DAS/ARR/DCD frame-accurate state
let keyState = {};
const dasState = { dir: 0, dasStart: 0, arrAccum: 0, initialMove: false, source: null }; // source: 'keyboard' | 'dpad' | null
function setupInput(){
  document.addEventListener('keydown',handleKeyDown);
  document.addEventListener('keyup',handleKeyUp);
  document.addEventListener('visibilitychange',_onBlurReset);
  window.addEventListener('blur',_onBlurReset);
  document.addEventListener('mousemove',_onMouseMove);
  document.addEventListener('touchstart',_onTouchStart,{passive:true});
  document.addEventListener('touchmove',_onTouchMove,{passive:true});
}
function removeInput(){
  document.removeEventListener('keydown',handleKeyDown);
  document.removeEventListener('keyup',handleKeyUp);
  document.removeEventListener('visibilitychange',_onBlurReset);
  window.removeEventListener('blur',_onBlurReset);
  document.removeEventListener('mousemove',_onMouseMove);
  document.removeEventListener('touchstart',_onTouchStart);
  document.removeEventListener('touchmove',_onTouchMove);
}
function _onMouseMove(e){
  _qpMouseCenterX = e.clientX / window.innerWidth;
  _qpMouseCenterY = e.clientY / window.innerHeight;
}
function _onBlurReset(){
  keyState={}; dasState.dir = 0; dasState.arrAccum = 0; dasState.initialMove = false; dasState.source = null;
  stopSoftDrop();
  if(puyoGameState)Object.values(_puyoDasTimers).forEach(t=>{clearTimeout(t.das);clearInterval(t.arr);});
  _puyoDasTimers={};
  _dpadDasTimers={};
}
function handleKeyDown(e){
  window._inputEventAt=performance.now(); // 入力→反映レイテンシの計測起点
  const _ts=(typeof e.timeStamp==='number'&&e.timeStamp>0)?e.timeStamp:window._inputEventAt; // イベント発火基準（DAS計測のズレ排除）
  if(!gameState||!gameState.alive)return;
  // チャット・入力欄にフォーカスがある時はゲーム操作を全てブロック
  const ae=document.activeElement;
  if(ae&&(ae.tagName==='INPUT'||ae.tagName==='TEXTAREA'||ae.isContentEditable))return;
  if(keyState[e.code])return;
  keyState[e.code]=true;
  // O(1)ルックアップ: code→アクション逆引きマップ（設定変更時にのみ再構築）
  const _act=_getKeyActionMap()[e.code];
  // ゲーム用キーはブラウザのデフォルト動作を抑制
  if(_act)e.preventDefault();
  if(_act==='left'){
    const _it0=performance.now();gameState.move(-1);
    window._lastInputLatency=performance.now()-window._inputEventAt; window._inputEventAt=0;
    dasState.dir = -1; dasState.dasStart = _ts; dasState.arrAccum = 0; dasState.arrFrameAcc = 0; dasState.frame0 = _gameFrameCount; dasState.dasEngaged=false; dasState.initialMove = true; dasState.source = 'keyboard';
  } else if(_act==='right'){
    const _it0=performance.now();gameState.move(1);
    window._lastInputLatency=performance.now()-window._inputEventAt; window._inputEventAt=0;
    dasState.dir = 1; dasState.dasStart = _ts; dasState.arrAccum = 0; dasState.arrFrameAcc = 0; dasState.frame0 = _gameFrameCount; dasState.dasEngaged=false; dasState.initialMove = true; dasState.source = 'keyboard';
  } else if(_act==='rotateCW')gameState.rotate(1);
  else if(_act==='rotateCCW')gameState.rotate(-1);
  else if(_act==='rotate180')gameState.rotate180();
  else if(_act==='softDrop')startSoftDrop();
  else if(_act==='hardDrop')gameState.hardDrop();
  else if(_act==='hold')gameState.hold();
  else if(_act==='undo'){if(isOfflineSolo||isSoloGame)gameState.undo();}
  else if(_act==='reset'){if(isOfflineSolo||isSoloGame)gameState.resetBoard();}
  // 全ゲームアクション: 遅延計測（同期レンダは廃止: Tickerループに一本化）
  if(window._inputEventAt){
    window._lastInputLatency=performance.now()-window._inputEventAt;
    window._inputEventAt=0;
  }
}
function handleKeyUp(e){
  keyState[e.code]=false;
  if(e.code===_kb('left') || e.code===_kb('right')){
    if(dasState.source === 'keyboard' && dasState.dir === (e.code===_kb('left') ? -1 : 1)){
      dasState.dir = 0; dasState.arrAccum = 0; dasState.initialMove = false; dasState.source = null;
    }
    if(renderer)renderer._wallBumpActive=false;
  }
  if(e.code===_kb('softDrop'))stopSoftDrop();
}
let _gameFrameCount=0; // 遅延系フレーム数設定用のグローバルフレームカウンタ
function processDAS(dt){
  if(!gameState||!gameState.alive||dasState.dir === 0) return;
  // 遅延系設定はms/フレーム数の両方に対応（フレーム数は実際の描画フレームを数える）
  const dasFrames=settings.dasDelayUnit==='frames';
  const arrFramesU=settings.arrIntervalUnit==='frames';
  const dcdFrames=settings.dcdDelayUnit==='frames';
  const dasRaw=settings.dasDelay ?? 133;
  const arrRaw=settings.arrInterval ?? 20;
  const dcdRaw=settings.dcdDelay || 0;
  const now = performance.now();
  const elapsed = now - dasState.dasStart;
  // DCD: ミノ出現直後のDAS誤爆防止（出現からのフレーム/経過で判定）
  if(dcdFrames){
    if(gameState._spawnDasFrame!==undefined && _gameFrameCount-gameState._spawnDasFrame < dcdRaw) return;
  }else if(dcdRaw>0 && gameState._spawnAt && now-gameState._spawnAt < dcdRaw) return;
  // DAS delay
  if(dasFrames){
    if(_gameFrameCount - (dasState.frame0||0) < dasRaw) return;
  }else if(elapsed < dasRaw) return;
  // DAS delay passed, start ARR（遅延境界超過分をARRに繰り込み初回移動を即座に）
  if(arrRaw===0){
    // Instant ARR: move every frame
    while(gameState.alive && gameState.move(dasState.dir));
    return;
  }
  if(!dasState.dasEngaged){
    dasState.dasEngaged=true;
    if(!arrFramesU && dasState.dasStart!==undefined){
      dasState.arrAccum += Math.min(dt, Math.max(0, elapsed-dasRaw));
    }
  }
  if(arrFramesU){
    dasState.arrFrameAcc=(dasState.arrFrameAcc||0)+1;
    while(dasState.arrFrameAcc>=arrRaw){
      if(!gameState||!gameState.alive) return;
      if(!gameState.move(dasState.dir)){
        dasState.arrFrameAcc=0;
        break;
      }
      dasState.arrFrameAcc-=arrRaw;
    }
  }else{
    dasState.arrAccum += dt;
    while(dasState.arrAccum >= arrRaw){
      if(!gameState||!gameState.alive) return;
      if(!gameState.move(dasState.dir)){
        dasState.arrAccum = 0; // reset on wall hit
        break;
      }
      dasState.arrAccum -= arrRaw;
    }
  }
}
let _softDropping=false;
function startSoftDrop(){
  _softDropping=true;
  if(!gameState||!gameState.alive)return;
  gameState._softDropAccum=0;
  try{gameState.softDrop();}catch(e){}
}
function stopSoftDrop(){_softDropping=false;}
// フレーム精度DASの状態リセット（旧setTimeout DAS時代の同名関数の代替）
function stopDAS(){
  dasState.dir=0;dasState.dasStart=0;dasState.arrAccum=0;dasState.initialMove=false;dasState.source=null;
}

// ---- Multiplayer ----
socket.on('opponent_stats_update',(data)=>{
  const{id,pps,apm,vs}=data;if(!id)return;
  rankedLiveStats.opponent={pps:pps||0,apm:apm||0,vs:vs||0};
  if(renderer&&renderer.opBoardData&&renderer.opBoardData[id]){
    const d=renderer.opBoardData[id];
    if(pps!==undefined)d.pps=pps;
    if(apm!==undefined)d.apm=apm;
    if(vs!==undefined)d.vs=vs;
  }
  syncRankBadge();
});
socket.on('bot_stats_update',(data)=>{
  const{id,pps,apm,vs}=data;if(!id)return;
  rankedLiveStats.opponent={pps:pps||0,apm:apm||0,vs:vs||0};
  if(renderer&&renderer.opBoardData&&renderer.opBoardData[id]){
    const d=renderer.opBoardData[id];
    if(pps!==undefined)d.pps=pps;
    if(apm!==undefined)d.apm=apm;
    if(vs!==undefined)d.vs=vs;
  }
  syncRankBadge();
});
socket.on('opponent_update',(data)=>{
  const{id,board,score,lines,level,currentPiece,nextPieces,holdPiece,garbageLines,pps,apm,vs,garbageQueue,b2bCount,qpPermanentRows}=data;
  if(qpBoards!==undefined&&id){qpBoards[id]={board,score:score||0,lines:lines||0,level:level||1,currentPiece:currentPiece||null,nextPieces,holdPiece,alive:true};if(qpSelectedId===id)qpDrawPreview(id);}
  if(renderer&&renderer.onOpponentUpdate) renderer.onOpponentUpdate(id, data);
  if(!renderer||!renderer.opBoardData)return;
  ReplayRecorder.record('opponent_update',{id,board,score,lines,level,currentPiece,nextPieces,holdPiece,garbageLines,pps,apm,vs,garbageQueue});
  if(!renderer)return;
  const d=renderer.opBoardData[id];if(!d)return;
  // ハードドロップ検出: 前のcurrentPieceより新しいcurrentPieceのYが大幅に減少（スポーン）かつ前のboardが変化
  const prevPiece=d.currentPiece;
  const isHardDrop=prevPiece&&currentPiece&&
    currentPiece.y<prevPiece.y-2&& // 新ミノがスポーン位置（大幅に上）
    currentPiece.type!==prevPiece.type; // 種類が変わった
  if(isHardDrop){d.sinkOffset=Math.min(d.sinkOffset+7,12);}
  d.board=board;
  d.currentPiece=currentPiece;
  if(nextPieces)d.nextPieces=nextPieces;
  if(holdPiece!==undefined)d.holdPiece=holdPiece;
  if(score!==undefined)d.score=score;
  if(garbageLines!==undefined)d.garbageLines=garbageLines;
  if(pps!==undefined) d.pps=pps;
  if(apm!==undefined) d.apm=apm;
  if(vs!==undefined) d.vs=vs;
  if(garbageQueue!==undefined) d.garbageQueue=garbageQueue;
  if(b2bCount!==undefined) d.b2bCount=b2bCount;
  if(qpPermanentRows!==undefined) d._qpPermanentRows=qpPermanentRows;

  if(d.scoreTxt)d.scoreTxt.text=(score||0).toString().padStart(7,'0');
  
  if(isSpectator){
    // 観戦モード: SpectatorRendererのdrawBoard呼び出し
    renderer.drawAll&&renderer.drawAll();
    return;
  }
  const p=renderer.players.find(pl=>pl.id===id);
  if(p){p.score=score;p.lines=lines;p.level=level;}

  
});

// BOT board update (same structure as opponent_update)
socket.on('bot_update',(data)=>{
  const{id,board,score,lines,level,nextPieces,holdPiece,garbageLines,b2bCount,pps,apm,vs,garbageQueue,bombExplodedCells,qpPermanentRows}=data;
  if(qpBoards!==undefined&&id){qpBoards[id]={board,score:score||0,lines:lines||0,level:level||1,currentPiece:null,nextPieces,holdPiece,alive:true};if(qpSelectedId===id)qpDrawPreview(id);}
  if(renderer&&renderer.onOpponentUpdate) renderer.onOpponentUpdate(id, data);
  if(!renderer||!renderer.opBoardData)return;
  ReplayRecorder.record('bot_update',{id,board,score,lines,level,nextPieces,holdPiece,garbageLines,pps,apm,vs,garbageQueue,b2bCount});
  if(!renderer)return;
  const d=renderer.opBoardData[id];if(!d)return;
  // ボットB2B解除検出（line_clear経由との二重発火を防ぐためクールダウン付き）
  if(b2bCount!==undefined){
    const prevB2b=d.b2bCount||0;
    const now=performance.now();
    const lastFire=d._b2bBreakArrowsAt||0;
    if(prevB2b>=4&&b2bCount===0&&(now-lastFire)>900&&!d.dead){
      if(renderer._spawnBotB2BBreakArrows&&settings.quality!=='low'&&settings.quality!=='minimum'){
        renderer._spawnBotB2BBreakArrows(d,prevB2b);
        d._b2bBreakArrowsAt=now;
      }
    }
    d.b2bCount=b2bCount;
  }
  d.board=board;
  if(nextPieces)d.nextPieces=nextPieces;
  if(holdPiece!==undefined)d.holdPiece=holdPiece;
  if(score!==undefined)d.score=score;
  if(garbageLines!==undefined)d.garbageLines=garbageLines;
  if(pps!==undefined) d.pps=pps;
  if(apm!==undefined) d.apm=apm;
  if(vs!==undefined) d.vs=vs;
  if(garbageQueue!==undefined) d.garbageQueue=garbageQueue;
  if(bombExplodedCells!==undefined) d.bombExplodedCells=bombExplodedCells;
  if(qpPermanentRows!==undefined) d._qpPermanentRows=qpPermanentRows;

  if(d.scoreTxt)d.scoreTxt.text=(score||0).toString().padStart(7,'0');
  
  if(isSpectator)return;

  
  // Trigger bomb explosion effects on opponent board
  if(bombExplodedCells&&bombExplodedCells.length>0&&renderer.onOpponentBombExplode){
    renderer.onOpponentBombExplode(id,bombExplodedCells);
    delete d.bombExplodedCells;
  }
});

// BOT piece motion update
socket.on('bot_piece_update',({id,currentPiece})=>{
  if(!renderer)return;
  if(renderer.opPuyoData&&renderer.opPuyoData[id]){renderer.opPuyoData[id].currentPiece=currentPiece;_qpPreviewSetPiece(id,currentPiece);return;}
  const d=renderer.opBoardData&&renderer.opBoardData[id];
  if(d){
    const prevType=d.currentPiece&&d.currentPiece.type;
    d.currentPiece=currentPiece;
    if(currentPiece&&(!prevType||prevType!==currentPiece.type)&&currentPiece.y>=0){
      d._pieceLerpY=-2;
      d._pieceLerpTargetY=currentPiece.y;
      d._pieceLerpStep=Math.max(0,(currentPiece.y+2)/320);
    }
  }
  _qpPreviewSetPiece(id,currentPiece);
});

// CC2 ボットの操作列(回転→スライド→落下)をパスとして再生する。
// ミノがプレイヤーの操作通りに動いているように見せる。
let _botPathTimers = {}; // botId -> interval
function _qpPreviewSetPiece(id,piece){
  if(!qpBoards||!qpBoards[id])return;
  qpBoards[id].currentPiece=piece;
  if(qpSelectedId===id)qpDrawPreview(id);
}
function _startBotPiecePlayback(id, d, type, path, stepMs){
  if(_botPathTimers[id]){clearInterval(_botPathTimers[id]);delete _botPathTimers[id];}
  if(!path||path.length<2)return;
  if(d){d._pieceLerpTargetY=undefined;d._pieceLerpStep=0;}
  const setPiece=(piece)=>{
    if(d){
      d.currentPiece=piece;
      if(d.current!==undefined)d.current=piece;
    }
    _qpPreviewSetPiece(id,piece);
  };
  const w0=path[0];
  setPiece({type,rotation:w0.rotation,x:w0.x,y:w0.y});
  const N=path.length;
  let i=0,t=0;
  _botPathTimers[id]=setInterval(()=>{
    t+=16;
    while(t>=stepMs&&i<N-1){t-=stepMs;i++;}
    if(i>=N-1){
      clearInterval(_botPathTimers[id]);delete _botPathTimers[id];
      const last=path[N-1];
      const piece={type,rotation:last.rotation,x:last.x,y:Math.round(last.y)};
      setPiece(piece);
      if(d){d._pieceLerpTargetY=undefined;d._pieceLerpStep=0;}
      return;
    }
    const a=path[i],b=path[i+1];
    const k=Math.min(1,t/stepMs);
    let dr=((b.rotation-a.rotation+2)%4+4)%4-2;
    let rot=Math.round((a.rotation+dr*k)%4+4)%4;
    setPiece({type,rotation:rot,x:Math.round(a.x+(b.x-a.x)*k),y:Math.round(a.y+(b.y-a.y)*k)});
  },16);
}
socket.on('bot_piece_path',({id,type,path,stepMs})=>{
  if(!renderer||!type||!path||path.length<2)return;
  let d;
  if(renderer.opPuyoData&&renderer.opPuyoData[id])d=renderer.opPuyoData[id];
  else if(renderer.opBoardData&&renderer.opBoardData[id])d=renderer.opBoardData[id];
  _startBotPiecePlayback(id,d,type,path,stepMs||42);
});

// 現在ミノのリアルタイム位置更新
socket.on('opponent_piece_update',({id,currentPiece})=>{
  if(!renderer)return;
  if(renderer.opPuyoData&&renderer.opPuyoData[id]){renderer.opPuyoData[id].currentPiece=currentPiece;return;}
  if(!renderer.opBoardData)return;
  const d=renderer.opBoardData[id];if(!d)return;
  d.currentPiece=currentPiece;
  d.__qpPieceFreshUntil=performance.now()+250;
});

// QP: 盤面・ミノ・NEXT/HOLD の高頻度同期（100ms）。パス再生中は現在ミノを上書きしない。
socket.on('qp_live_update',({players})=>{
  // 軽量化(optLiveHalf): 適用を5Hzに間引き
  if(settings.optLiveHalf){ window._liveSkip=!(window._liveSkip); if(window._liveSkip)return; }
  if(!renderer||!Array.isArray(players))return;
  for(const p of players){
    const id=p.id;if(!id)continue;
    // テトリス側（QPの通常相手）
    const d=renderer.opBoardData&&renderer.opBoardData[id];
    if(d&&!d.dead){
      if(p.board) d.board=p.board;
      if(p.currentPiece && !_botPathTimers[id] && performance.now()>=(d.__qpPieceFreshUntil||0)) d.currentPiece=p.currentPiece;
      if(p.nextPieces) d.nextPieces=p.nextPieces;
      if(p.holdPiece!==undefined) d.holdPiece=p.holdPiece;
      if(p.garbageLines!==undefined) d.garbageLines=p.garbageLines;
      if(p.garbageQueue!==undefined) d.garbageQueue=p.garbageQueue;
      if(p.qpPermanentRows!==undefined) d._qpPermanentRows=p.qpPermanentRows;
      if(p.b2bCount!==undefined) d.b2bCount=p.b2bCount;
      if(p.combo!==undefined){ d.combo=p.combo; d.ren=p.combo; }
      // duo相方のミノをリアルタイムで描画
      if(renderer._duoCompId && id === renderer._duoCompId) renderer.drawOpponentBoard(id);
    }
    // ぷよ側（QPでぷよボットが混在する場合）
    const pd=renderer.opPuyoData&&renderer.opPuyoData[id];
    if(pd){
      if(p.board && (pd._isTetrisBoard||!pd._cont)) pd.board=p.board;
      if(p.currentPiece && !_botPathTimers[id]) pd.current=p.currentPiece;
      if(p.nextPieces && !pd._isTetrisBoard) pd.nextQueue=p.nextPieces;
      if(p.garbageLines!==undefined && !pd._isTetrisBoard) pd.ojamaQueue=p.garbageLines;
    }
    // プレビュー用 qpBoards も更新
    if(qpBoards!==undefined){
      const previewPiece=_botPathTimers[id] ? (qpBoards[id]&&qpBoards[id].currentPiece) : p.currentPiece;
      qpBoards[id]={board:p.board,score:0,lines:0,level:1,currentPiece:previewPiece,nextPieces:p.nextPieces,holdPiece:p.holdPiece,alive:true};
      if(qpSelectedId===id)qpDrawPreview(id);
    }
  }
});

socket.on('qp_duo_beam',({fromId,toId,attack,lockX,lockY})=>{
  if(!renderer||!renderer._spawnDuoLightning||settings.particles==='off'||settings.quality==='minimum')return;
  if(fxVal('duoBeam')<=0)return;
  const lx=Number.isFinite(lockX)?lockX:0;
  const ly=Number.isFinite(lockY)?lockY:HIDDEN+5;
  const opStart=(id)=>{
    const d=renderer.opBoardData&&renderer.opBoardData[id];
    if(!d||!d.cont||!d.cont.visible)return null;
    const cell=(d.cell||CELL);
    return d.cont.toGlobal(new PIXI.Point((lx+0.5)*cell,(ly-HIDDEN+0.5)*cell));
  };
  const myStart=()=>{
    if(!renderer.boardCont)return null;
    const c=renderer._boardCenterLocal(lx,ly,'I',1);
    return renderer.boardCont.toGlobal(new PIXI.Point(c.x,c.y));
  };
  const opEnd=(id)=>{
    const d=renderer.opBoardData&&renderer.opBoardData[id];
    return d&&d.cont?renderer._boardRandomPoint(d.cont,d.boardW,d.boardH):{x:renderer.W/2,y:renderer.H*0.35};
  };
  const myEnd=()=>renderer.boardCont?renderer.boardCont.toGlobal(new PIXI.Point(BOARD_W/2,BOARD_H*0.35)):{x:renderer.W/2,y:renderer.H*0.35};
  let start=null,end=null;
  if(fromId===socket.id&&toId===socket.id){start=myStart();end=myEnd();}
  else if(fromId===socket.id&&toId!==socket.id){start=myStart();end=opEnd(toId);}
  else if(toId===socket.id){start=opStart(fromId)||{x:0,y:renderer.H*0.35};end=myEnd();}
  else{start=opStart(fromId);end=opEnd(toId);}
  if(!start||!end)return;
  const n=Math.min(4,Math.max(2,Math.round((attack||0)/2)));
  const dur=300;
  for(let i=0;i<n;i++){
    const off=(i-(n-1)/2)*18;
    renderer._spawnDuoLightning({x:start.x+off*0.2,y:start.y+off},{x:end.x+off*1.4,y:end.y+off*0.7},attack,dur);
  }
});

socket.on('receive_garbage',({lines,fromId,holes3,targetMod,targetMods,holeCol,duoHard,duoHardDirect,seriality,fromPuyo,backfire,windupChunk})=>{
  const h3 = holes3 || 0;
  const dhrd = duoHardDirect || duoHard; // duo hard: サーバーは duoHardDirect=true で送る（旧duoHard互換）
  console.log(`[RCV GARBAGE] lines=${lines} fromId=${fromId} holes3=${h3} mod=${targetMod} hasPuyo=${!!puyoGameState} puyoAlive=${puyoGameState?.alive} hasTetris=${!!gameState} duoHard=${!!dhrd} holeCol=${holeCol} backfire=${!!backfire}`);
  ReplayRecorder.record('receive_garbage',{lines,fromId,holes3:h3});
  if(puyoGameState&&puyoGameState.alive){
    const mult=roomSettings.garbageMultiplier||5;
    console.log(`[RCV GARBAGE] -> puyo convert: ${lines}*${mult}=${lines*mult} ojama`);
    puyoGameState.queueOjama(lines * mult);
    return;
  }
  if(!gameState){console.log('[RCV GARBAGE] -> no gameState, drop');return;}
  // 受信攻撃: 相手の盤面→自分の盤面へ矢印
  if(renderer&&renderer.onLinesReceived)renderer.onLinesReceived(lines,fromId);
  // windupチャンク(4+4+4+残り): サーバーが0.5秒間隔で配信済みなので到着次第即適用する。
  // キューに入れると同じ穴のチャンクがマージされて一括出現になってしまう。
  if(windupChunk){
    // ロックmod: windup通過分も即時出現処理に通す（queueGarbage内のrock分岐で即時適用される）
    if(typeof myHasMod==='function'&&myHasMod('rock')){
      console.log(`[RCV GARBAGE] -> windup chunk rock queueGarbage(${lines})`);
      gameState.queueGarbage(lines,fromId,0,targetMod,holeCol,false,seriality,fromPuyo,targetMods);
      return;
    }
    // windupチャンク: 警告表示から1秒後・0.5秒おきのスケジュールどおりキューへ入れる。
    // 到着時刻をそのままreadyAtにするため、警告消滅後にまとめて出ることはない。
    const cols=getGameCols();
    const wser=(seriality===undefined||seriality===null)?0.3:Math.max(0,Math.min(1,seriality));
    const wbase=(holeCol!==undefined&&holeCol!==null)?holeCol:Math.floor(Math.random()*cols);
    const wready=performance.now()+150;
    const wlines=lines|0;
    console.log(`[RCV GARBAGE] -> windup chunk queue(${wlines}) holeCol=${wbase} readyAt=+150ms`);
    while(wlines>0){
      const chunk=Math.min(wlines,10);
      let col;
      if(gameState._lastGarbageHoleCol>=0&&Math.random()<wser)col=gameState._lastGarbageHoleCol;
      else col=wbase;
      col=Math.max(0,Math.min(cols-1,col|0));
      gameState.garbageQueue.push({lines:chunk,fromId,readyAt:wready,holeCol:col,holes3:0,seriality:wser});
      wlines-=chunk;
    }
    return;
  }
  // duo hard: 相方からの直列穴ゴミはキューせず即座に盤面へ出現
  if(duoHardDirect){
    console.log(`[RCV GARBAGE] -> applyGarbageDirect(${lines}) holeCol=${holeCol} seriality=${seriality}`);
    gameState.applyGarbageDirect(lines,fromId,holeCol,seriality);
    return;
  }
  console.log(`[RCV GARBAGE] -> queueGarbage(${lines}) holes3=${h3} duoHard=${!!duoHard} holeCol=${holeCol} fromPuyo=${!!fromPuyo}`);
  gameState.queueGarbage(lines,fromId,h3,targetMod,holeCol,dhrd,seriality,fromPuyo,targetMods);
});

// バッチコンボ: 相手の蓄積量を受信
let batchComboOpponentBuffers = {}; // { fromId: bufferedLines }
socket.on('batch_combo_update', ({fromId, buffered}) => {
  batchComboOpponentBuffers[fromId] = buffered;
  // 相手ボードデータにも反映
  if (renderer && renderer.opBoardData && renderer.opBoardData[fromId]) {
    renderer.opBoardData[fromId].batchComboBuffer = buffered;
  }
});

// バッチコンボ: 一括送信エフェクト受信
socket.on('batch_combo_flush', ({fromId, total}) => {
  batchComboOpponentBuffers[fromId] = 0;
  if (renderer && renderer.opBoardData && renderer.opBoardData[fromId]) {
    renderer.opBoardData[fromId].batchComboBuffer = 0;
  }
  if (renderer) renderer.onBatchComboFlush(fromId, total);
});

// Admin: Send 20 lines to all opponents
function send20Lines(){
  if(!gameState || !gameState.alive) return;
  gameState.totalGarbageSent += 20;
  socket.emit('send20lines');
}

// COUNTDOWN_RESTART: 5-second countdown for instant rematch
socket.on('COUNTDOWN_RESTART', ({seconds}) => {
  const overlay = document.getElementById('countdown-restart-overlay');
  const numEl = document.getElementById('countdown-restart-num');
  if(!overlay || !numEl) return;
  overlay.style.display = 'flex';
  let remaining = seconds || 5;
  numEl.textContent = remaining;
  const iv = setInterval(() => {
    remaining--;
    if(remaining <= 0){
      clearInterval(iv);
      overlay.style.display = 'none';
      // Force restart: show countdown then start game
      if(typeof showCountdown === 'function'){
        showCountdown(null, () => {});
      }
      return;
    }
    numEl.textContent = remaining;
  }, 1000);
});

// QP: 進行中の試合へ途中参加したプレイヤーを自分の画面に追加
socket.on('qp_player_joined_mid',({player})=>{
  if(!player||!player.id)return;
  if(!roomPlayers.find(p=>p.id===player.id))roomPlayers.push(player);
  if(typeof qpPlayers!=='undefined'&&Array.isArray(qpPlayers)&&!qpPlayers.find(p=>p.id===player.id)){qpPlayers.push({...player,alive:true,score:0,lines:0,level:1});qpPlayerMap[player.id]=qpPlayers[qpPlayers.length-1];}
  addChatSystem(`👋 ${player.name||'?'} が試合に参加しました`);
  if(renderer&&!renderer.opBoardData[player.id]){
    renderer.players.push(player);
    if(renderer.opponentPlayers&&!renderer.opponentPlayers.find(p=>p.id===player.id))renderer.opponentPlayers.push(player);
    try{ renderer.buildOpponentBoards&&renderer.buildOpponentBoards(); }catch(e){}
    try{ renderer._buildBoards&&renderer._buildBoards(); }catch(e){}
  }
});

socket.on('player_dead',({id,name})=>{
  ReplayRecorder.record('player_dead',{id,name});
  addChatSystem(`💀 ${name} eliminated!`);
  if(isSpectator&&renderer){renderer.markDead&&renderer.markDead(id);return;}
  if(renderer)renderer.opponentGameOver(id);
});

socket.on('opponent_spin',({id,spinType})=>{
  ReplayRecorder.record('opponent_spin',{id,spinType});
  if(renderer&&renderer.triggerOpponentSpin)renderer.triggerOpponentSpin(id,spinType);
});

socket.on('opponent_line_clear',({id,count,spinType,isB2B,ren,allClear,attack,lockX,lockY,b2bCount,clearRows})=>{
  ReplayRecorder.record('opponent_line_clear',{id,count,spinType,isB2B,ren,allClear,attack,lockX,lockY,b2bCount,clearRows});
  if(renderer&&renderer.triggerOpponentLineClear)renderer.triggerOpponentLineClear(id,count,spinType,isB2B,ren,allClear,attack,lockX,lockY,b2bCount,clearRows);
});

socket.on('attack_sent',({fromId,toId,attack,clearRows,cancelledByGarbage,lockX,lockY})=>{
  ReplayRecorder.record('attack_sent',{fromId,toId,attack,clearRows,cancelledByGarbage,lockX,lockY});
  if(!renderer)return;
  // 観戦中: 誰が誰へ送ったかを盤面間の矢印で表示
  if(isSpectator){
    if(renderer.showAttackArrow && fromId!==myId && toId!==myId) renderer.showAttackArrow(fromId,toId,attack);
    return;
  }
if(fromId===myId){
// My attack going to opponent — update gauge immediately
const opData=renderer.opPuyoData?.[toId]||renderer.opBoardData?.[toId];
if(opData) opData.ojamaQueue=(opData.ojamaQueue||0)+(attack&~1);
// こちらが攻撃 → 相手の盤面を揺らす（揺れの大きさは settings.shakeIntensity 可変）
try{
const targetD=renderer.opBoardData?.[toId];
if(renderer.shakeOpponentBoard && targetD && attack>0){
renderer.shakeOpponentBoard(targetD,attack);
}
}catch(e){}
} else {
// 他人（相方・相手・bot）の攻撃: 相殺分はその人の盤面のミノ位置から
if(cancelledByGarbage>0 && renderer.opBoardData && renderer.opBoardData[fromId]){
const d=renderer.opBoardData[fromId];
if(typeof renderer.onOpponentGarbageCancelled==='function')renderer.onOpponentGarbageCancelled(fromId,cancelledByGarbage);
let sx,sy;
if(lockX!=null&&lockY!=null){
const bb=renderer._opBoardBounds(d);
const rowsV=d.boardH/(d.cell||CELL);
sx=bb.x+((lockX+2)/getGameCols())*bb.width;
sy=bb.y+((lockY-HIDDEN+2)/rowsV)*bb.height;
}else{
const bb=renderer._opBoardBounds(d);
sx=bb.x+bb.width/2;
sy=bb.y+bb.height*0.5;
}
renderer.showOpponentAttackNumber(fromId,-cancelledByGarbage,sx,sy);
}
}
});

socket.on('round_end',(data)=>{
  stopDAS();stopSoftDrop();
  stopRankedStatsTicker();
  if(gameState)gameState.alive=false;
  if(puyoGameState){puyoGameState.alive=false;puyoGameState.dropping=false;}
  batchComboOpponentBuffers={};
  if(gameState)gameState.batchComboBuffer=0;
  if(ReplayRecorder.isRecording()){
    const elapsed=gameState?performance.now()-gameState.startTime:0;
    ReplayRecorder.stop(elapsed);
    window._lastReplayData=ReplayRecorder.export();
  }
  if(rankedMode){rankPoints=data.points||{};rankPointTarget=data.target||rankPointTarget;syncRankBadge();}
  showRoundCurtain(data);
  addChatSystem(`🏆 Round ${data.round}: ${data.roundWinnerName||'Draw'}`);
  if(isHost&&!isSpectator&&data.nextRoundInMs){
    setTimeout(()=>closeRoundCurtain(),Math.max(0,data.nextRoundInMs-450));
    setTimeout(()=>startGame(),data.nextRoundInMs);
  }else if(!isHost){
    addChatSystem('⏳ 次のラウンドを待っています...');
  }
});

function showRankResult(data){
  const rr=data.rankResult||{};
  const old=document.getElementById('rank-result-overlay');if(old)old.remove();
  const won=Number(rr.delta)>=0;
  const delta=Number(rr.delta)||0;
  const color=won?'#ffd700':'#4da3ff';
  const from=Math.round(Number(rr.before&&rr.before.tr)||0);
  const to=Math.round(Number(rr.after&&rr.after.tr)||0);
  const overlay=document.createElement('div');
  overlay.id='rank-result-overlay';
  overlay.style.cssText='position:fixed;inset:0;z-index:9500;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.86);font-family:Orbitron,sans-serif;color:#fff';
  overlay.innerHTML=`<div style="width:min(560px,92vw);padding:2.4rem 2rem;border:2px solid ${color};border-radius:16px;background:linear-gradient(160deg,rgba(10,15,30,0.98),rgba(20,10,40,0.98));text-align:center;box-shadow:0 0 80px ${color}55">
    <div style="font-size:0.7rem;letter-spacing:0.2em;color:rgba(255,255,255,0.55)">RANKED MATCH COMPLETE</div>
    <div class="rank-result-title ${won?'victory':'defeat'}" style="margin:1rem 0 0.2rem">${won?'VICTORY':'DEFEAT'}</div>
    <div class="rank-result-tr" id="rank-result-tr">${from} TR</div>
    <div id="rank-result-detail" style="opacity:0;font-size:0.72rem;color:rgba(255,255,255,0.55);margin-top:0.8rem;transition:opacity 0.5s ease">RANK ${rr.rank||myRankName} · INTERNAL RATE ${rr.after?Math.round(rr.after.internalRate):'—'}</div>
    <button id="rank-result-back" class="btn btn-primary" style="display:none;margin-top:1.4rem">RANKED ロビーへ戻る</button>
  </div>`;
  document.body.appendChild(overlay);
  const trEl=document.getElementById('rank-result-tr');
  const detail=document.getElementById('rank-result-detail');
  const btn=document.getElementById('rank-result-back');
  setTimeout(()=>{
    if(!document.body.contains(overlay))return;
    if(trEl)trEl.classList.add('show');
    const started=performance.now();const duration=1100;
    const tick=(now)=>{
      if(!document.body.contains(overlay))return;
      const p=Math.min(1,(now-started)/duration);
      const eased=1-Math.pow(1-p,3);
      const value=Math.round(from+(to-from)*eased);
      if(trEl)trEl.innerHTML=`${value} TR <span style="color:${color}">(${delta>=0?'+':''}${delta})</span>`;
      if(p<1)requestAnimationFrame(tick);
      else if(detail){detail.style.opacity='1';if(btn)btn.style.display='inline-block';}
    };
    requestAnimationFrame(tick);
  },950);
  if(btn)btn.onclick=()=>{overlay.remove();rankedReturnToLobby();};
}

socket.on('rank_end',(data)=>{
  stopDAS();stopSoftDrop();
  if(gameState)gameState.alive=false;
  if(puyoGameState){puyoGameState.alive=false;puyoGameState.dropping=false;}
  batchComboOpponentBuffers={};
  if(gameState)gameState.batchComboBuffer=0;
  if(ReplayRecorder.isRecording())ReplayRecorder.stop(performance.now()-(_qpMatchStartMs||performance.now()));
  rankPoints=data.points||{};rankPointTarget=data.target||rankPointTarget;syncRankBadge();
  showRoundCurtain({scores:data.scores||[],points:data.points||{},round:data.round,target:data.target,roundWinner:data.winner&&data.winner.id,roundWinnerName:data.winner&&data.winner.name});
  addChatSystem(`🏆 Ranked round ${data.round}: ${(data.winner&&data.winner.name)||'Draw'}`);
  if(isHost&&!isSpectator&&data.nextRoundInMs){
    setTimeout(()=>closeRoundCurtain(),Math.max(0,data.nextRoundInMs-450));
    setTimeout(()=>startGame(),data.nextRoundInMs);
  }
});

socket.on('rank_match_end',(data)=>{
  stopDAS();stopSoftDrop();
  if(gameState)gameState.alive=false;
  if(puyoGameState){puyoGameState.alive=false;puyoGameState.dropping=false;}
  batchComboOpponentBuffers={};
  qpMatchEnded=true;
  if(ReplayRecorder.isRecording())ReplayRecorder.stop(performance.now()-(_qpMatchStartMs||performance.now()));
  rankPoints=data.points||{};syncRankBadge();
  showRoundCurtain({scores:data.scores||[],points:data.points||{},round:data.round,target:data.target,roundWinner:data.winner&&data.winner.id,roundWinnerName:data.winner&&data.winner.name});
  const rr=data.rankResult||{};
  if(rr.after)applyRankState({tr:rr.after.tr,rank:rr.rank,internalRate:rr.after.internalRate,target:data.target,points:data.points});
  setTimeout(()=>{closeRoundCurtain();showRankResult(data);},1700);
});

let _curtainPointAnimToken=0,_curtainCloseTimer=null;
function closeRoundCurtain(){
  const overlay=document.getElementById('round-curtain-overlay');
  if(!overlay||!overlay.classList.contains('open'))return;
  _curtainPointAnimToken++;
  clearTimeout(_curtainCloseTimer);
  overlay.classList.add('closing');
  _curtainCloseTimer=setTimeout(()=>{overlay.classList.remove('open','closing');},450);
}

function showRoundCurtain(data){
  const overlay=document.getElementById('round-curtain-overlay');if(!overlay)return;
  clearTimeout(_curtainCloseTimer);
  _curtainPointAnimToken++;
  const token=_curtainPointAnimToken;
  const scores=data.scores||[];
  // 観戦時は自分がスコアにいない → 上位2名を左右に表示
  const _isSpec=!(scores.some(s=>s.id===myId));
  const leftScore=_isSpec?(scores[0]||null):(scores.find(s=>s.id===myId)||null);
  const opponent=(_isSpec?(scores[1]||null):(scores.find(s=>s.id!==myId)||null))||null;
  const leftId=leftScore?leftScore.id:myId;
  const rightId=opponent?opponent.id:null;
  const points=data.points||{};
  const setText=(id,text)=>{const el=document.getElementById(id);if(el)el.textContent=text;};
  setText('curtain-left-name',leftScore?leftScore.name:myName);
  if(_isSpec)setText('curtain-round-label',`ROUND ${data.round||1} / FIRST TO ${data.target||7} (観戦)`);
  setText('curtain-right-name',opponent?opponent.name:'OPPONENT');
  setText('curtain-left-points','0');
  setText('curtain-right-points','0');
  setText('curtain-round-label',`ROUND ${data.round||1} / FIRST TO ${data.target||7}`);
  setText('curtain-winner-label',data.roundWinner===myId?'YOU WIN THE ROUND':`${data.roundWinnerName||'DRAW'}`);
  [document.getElementById('curtain-left'),document.getElementById('curtain-right')].forEach(el=>{
    if(!el)return;
    el.classList.remove('curtain-win');
    void el.offsetWidth;
    el.classList.add('curtain-win');
  });
  overlay.classList.remove('open','closing');
  void overlay.offsetWidth;
  overlay.classList.add('open');
  const leftTarget=points[leftId]||0,rightTarget=rightId?(points[rightId]||0):0;
  setTimeout(()=>{
    if(token!==_curtainPointAnimToken||!overlay.classList.contains('open'))return;
    const start=performance.now();
    const tick=()=>{
      if(token!==_curtainPointAnimToken||!overlay.classList.contains('open'))return;
      const t=Math.min(1,(performance.now()-start)/650);
      const e=1-Math.pow(1-t,3);
      setText('curtain-left-points',Math.floor(leftTarget*e));
      setText('curtain-right-points',Math.floor(rightTarget*e));
      if(t<1)requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  },470);
  if(data.roundWinner===myId)SFX.allClear();else SFX.gameover();
}

socket.on('game_end',({winner,winnerName,scores,forceEnded,hostId,cheeseClear,handCount,quickPlay,ranked,matchEnd,round,target,roundWinnerName,points,averages,rankResult})=>{
  stopDAS();stopSoftDrop();
  if(gameState)gameState.alive=false;
  if(puyoGameState){ puyoGameState.alive=false; puyoGameState.dropping=false; }
  batchComboOpponentBuffers = {};
  if(gameState) gameState.batchComboBuffer = 0;
  // クイックプレイ: 人間全滅で終了 → リプレイ保存と達成mを確認してから試合前（QPロビー）へ
  if(quickPlay){
    isSpectator=false;
    qpMatchEnded=true;
    // 死亡後は自動で再開しない（PLAYを押すまで新しい試合は始まらない）
    qpAwaitingStart=true;
    qpStartRequested=false;
    const hud=document.getElementById('qp-hud');if(hud)hud.style.display='none';
    const elapsed=performance.now()-(_qpMatchStartMs||performance.now());
    if(ReplayRecorder.isRecording())ReplayRecorder.stop(elapsed);
    qpShowDeathChoice(ReplayRecorder.export(), elapsed);
    addChatSystem('🏔 Quick play — リプレイを保存できます。');
    return;
  }
  // リプレイ記録停止（チーズモードは既にcheese_clearで停止済み）
  const hadReplay = ReplayRecorder.isRecording();
  if(hadReplay){
    const elapsed = gameState ? performance.now() - gameState.startTime : 0;
    ReplayRecorder.stop(elapsed);
    window._lastReplayData = ReplayRecorder.export();
  }
  if(ranked && matchEnd){
    stopRankedStatsTicker();
    isSpectator=false;
    qpMatchEnded=true;
    lastRankResult={rankResult,scores,points,round,target,winner,winnerName};
    if(rankResult&&rankResult.after)applyRankState({tr:rankResult.after.tr,rank:rankResult.rank,internalRate:rankResult.after.internalRate,target:rankPointTarget,points});
    const rh=document.getElementById('ranked-hud');if(rh)rh.style.display='none';
    showRoundCurtain({scores,points,round,target,roundWinner:winner,roundWinnerName,averages});
    setTimeout(()=>{closeRoundCurtain();showRankResult(lastRankResult);},1800);
    return;
  }
  if(isSpectator){
    // 観戦者はゲーム終了後にwaitingルームへ戻る
    isSpectator=false;
    if(gameApp){try{gameApp.destroy(true);}catch(e){}gameApp=null;}
    gameState=null;renderer=null;
    setTimeout(()=>{
      // 試合終了後は通常参加者として部屋へ自動復帰
      socket.emit('rejoin_room',{roomId:roomId,name:myName});
    },2000);
    addChatSystem(forceEnded?'⚠ Game force-ended by host.':'🏁 Game ended. Returning to room...');
    return;
  }
  if(matchEnd)showRoundCurtain({scores,points,round,target,roundWinner:winner,roundWinnerName,averages});
  if(!cheeseClear) {
    setTimeout(()=>{
      closeRoundCurtain();
      showResult(winner,winnerName,scores,{matchEnd,points,averages,round,target});
      if(hadReplay && window._lastReplayData){
        const rb = document.getElementById('result-replay-btns');
        if(rb) rb.style.display = '';
      }
      // 非ホストはホストが戻るのを待つメッセージ表示
      if(!isHost){
        addChatSystem('⏳ ホストがルームに戻るまでお待ちください...');
      }
    },2000);
  }
});

// ホストがルームに戻ったら全員自動でルームへ戻る
socket.on('host_returned_to_room',({roomId:hRid})=>{
  // result-overlayが開いていたら閉じてルームへ戻る
  const o=document.getElementById('result-overlay');
  if(o.classList.contains('open')||document.getElementById('game').classList.contains('active')){
    returnToRoom();
  }
});

let _autoReturnTimer=null;

// ルームの非アクティブ警告
let _roomInactivityTimer=null;
let _roomInactivityWarningTimer=null;
let _inactivityExtendBtn=null;

function resetRoomInactivityTimer(){
  if(!roomId)return;
  if(!isHost)return; // ホストのみ
  // 待機室画面のみ動作
  if(document.getElementById('waiting').classList.contains('active')){
    _startInactivityTimer();
  }
}

function _startInactivityTimer(){
  if(_roomInactivityTimer)clearTimeout(_roomInactivityTimer);
  if(_roomInactivityWarningTimer)clearTimeout(_roomInactivityWarningTimer);
  _removeInactivityBtn();
  // 1分後に警告
  _roomInactivityTimer=setTimeout(()=>{
    _showInactivityWarning();
  },60000);
}

function _showInactivityWarning(){
  if(!roomId||!isHost)return;
  // 警告ボタン表示
  _removeInactivityBtn();
  const btn=document.createElement('div');
  btn.id='inactivity-warning-btn';
  btn.style.cssText='position:fixed;bottom:80px;left:50%;transform:translateX(-50%);z-index:9000;background:rgba(255,0,110,0.92);border:2px solid #ff006e;border-radius:12px;padding:1rem 2rem;font-family:Orbitron,sans-serif;color:#fff;text-align:center;cursor:pointer;box-shadow:0 0 30px rgba(255,0,110,0.5);animation:pulse-warn 0.8s ease-in-out infinite alternate;';
  btn.innerHTML='<div style="font-size:0.9rem;letter-spacing:0.1em;margin-bottom:0.4rem;">⚠ ルームが非アクティブです</div><div style="font-size:0.75rem;opacity:0.8;margin-bottom:0.6rem;">10秒以内に押さないとルームが削除されます</div><button style="background:rgba(255,255,255,0.2);border:1px solid #fff;color:#fff;font-family:Orbitron;font-size:0.75rem;padding:0.4rem 1.2rem;border-radius:6px;cursor:pointer;letter-spacing:0.05em;">延長する (+1分)</button>';
  _inactivityExtendBtn=btn;
  document.body.appendChild(btn);
  btn.querySelector('button').addEventListener('click',_extendRoomTime);
  // 10秒のカウントダウン
  let remaining=10;
  const countEl=document.createElement('div');
  countEl.style.cssText='font-size:2rem;font-weight:900;margin-top:0.3rem;color:#ffbe0b;';
  countEl.textContent=remaining;
  btn.appendChild(countEl);
  _roomInactivityWarningTimer=setInterval(()=>{
    remaining--;
    if(countEl)countEl.textContent=remaining;
    if(remaining<=0){
      clearInterval(_roomInactivityWarningTimer);
      _deleteRoomDueToInactivity();
    }
  },1000);
  // スタイル追加
  if(!document.getElementById('inactivity-style')){
    const st=document.createElement('style');
    st.id='inactivity-style';
    st.textContent='@keyframes pulse-warn{from{box-shadow:0 0 20px rgba(255,0,110,0.4);}to{box-shadow:0 0 40px rgba(255,0,110,0.9);}}';
    document.head.appendChild(st);
  }
}

function _extendRoomTime(){
  _removeInactivityBtn();
  _startInactivityTimer();
}

function _removeInactivityBtn(){
  if(_inactivityExtendBtn){_inactivityExtendBtn.remove();_inactivityExtendBtn=null;}
  if(_roomInactivityWarningTimer){clearInterval(_roomInactivityWarningTimer);_roomInactivityWarningTimer=null;}
  const b=document.getElementById('inactivity-warning-btn');
  if(b)b.remove();
}

function _deleteRoomDueToInactivity(){
  _removeInactivityBtn();
  if(roomId){
    socket.emit('leave_room');
    addChatSystem('⚠ ルームが非アクティブのため削除されました。');
  }
  roomId=null;roomPlayers=[];
  if(myName)showGameLobby(null);
  else showScreen('lobby');
}



function showResult(winner,winnerName,scores,extra={}){
  const o=document.getElementById('result-overlay');
  document.getElementById('result-title').textContent=winner===myId?'🏆 VICTORY!':'GAME OVER';
  document.getElementById('result-title').style.color=winner===myId?'#ffbe0b':'#ff006e';
  document.getElementById('result-winner').textContent=extra.matchEnd?`MATCH WINNER: ${winnerName}`:`Winner: ${winnerName}`;
  const pointRows=extra.matchEnd&&extra.points?`<div class="result-score-row"><span>🏆 MATCH POINTS</span><span style="color:var(--neon-yellow)">${Object.values(extra.points).join(' - ')}</span></div>`:'';
  document.getElementById('result-scores').innerHTML=pointRows+scores.sort((a,b)=>(extra.points?(extra.points[b.id]||0)-(extra.points[a.id]||0):b.score-a.score)).map(s=>{
    const avg=extra.averages&&extra.averages[s.id]?extra.averages[s.id]:null;
    const avgStr=avg?`<span>⚡ ${avg.pps.toFixed(2)} PPS</span><span>✦ ${avg.apm.toFixed(1)} APM</span>`:`<span>⚔ ${s.attackSent||0} sent</span><span>🗑 ${s.garbageReceived||0} received</span>`;
    const pts=extra.matchEnd&&extra.points?`<div style="font-size:0.75rem;color:var(--neon-yellow)">${extra.points[s.id]||0} pts</div>`:'';
    return `<div class="result-score-row"><span>${s.name}${s.id===myId?' (YOU)':''}</span><span style="color:var(--neon-cyan)">${pts}${s.score.toString().padStart(7,'0')}</span></div><div style="display:flex;justify-content:space-between;font-size:0.7rem;color:rgba(255,255,255,0.45);padding:0.15rem 0.3rem 0.5rem 0.3rem;border-bottom:1px solid rgba(255,255,255,0.06)">${avgStr}</div>`;
  }).join('');
  // ホストのみ「ルームに戻る」ボタンを表示
  const retBtn = document.getElementById('result-return-btn');
  if(retBtn) retBtn.style.display = isHost ? '' : 'none';
  o.classList.add('open');
  if(winner===myId)SFX.allClear();else SFX.gameover();
}

// ---- Chat ----
function addChatMessage(msg){
  const el=document.getElementById('chat-messages');
  const d=document.createElement('div');d.className='chat-msg';
  d.innerHTML=`<span class="chat-name">${esc(msg.name)}</span>: ${esc(msg.message)}`;
  el.appendChild(d);
  // 最大30件
  while(el.children.length>30)el.removeChild(el.firstChild);
  el.scrollTop=el.scrollHeight;
}
function addChatSystem(text){
  const el=document.getElementById('chat-messages');
  const d=document.createElement('div');d.className='chat-msg system';d.textContent=text;
  el.appendChild(d);
  while(el.children.length>30)el.removeChild(el.firstChild);
  el.scrollTop=el.scrollHeight;
}
function sendChat(){
  const i=document.getElementById('chat-input');const m=i.value.trim();if(!m)return;
  const name=myName||(document.getElementById('player-name').value.trim())||'Anonymous';
  socket.emit('chat_message',{message:m,name});i.value='';
}
socket.on('chat_message',addChatMessage);
function esc(t){return t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}

// ---- Mobile Controls ----

function toggleMobileControls() {
  mobileControlsEnabled = !mobileControlsEnabled;
  const btn = document.getElementById('mobile-toggle-btn');
  if (mobileControlsEnabled) {
    btn.innerHTML = '📱 MOBILE<br>ON';
    btn.classList.add('on');
    setupMobileControls();
  } else {
    btn.innerHTML = '📱 MOBILE<br>OFF';
    btn.classList.remove('on');
    removeMobileControls();
  }
  document.cookie='tetrix_mobile='+(mobileControlsEnabled?'1':'0')+'; max-age=31536000; path=/';
  const inGame = document.getElementById('game').classList.contains('active');
  const inLobby = document.getElementById('game-lobby').classList.contains('active');
  showDpad(inGame);
  const dpadBtnWrap=document.getElementById('dpad-layout-btn-wrap');
  if(dpadBtnWrap)dpadBtnWrap.style.display=(mobileControlsEnabled&&inLobby)?'block':'none';
  if(!mobileControlsEnabled)closeDpadEditor();
}

// ---- Display Keyboard (D-Pad) ----
let _dpadDasTimers = {}; // key -> {das, arr}

function applyDpadLayout() {
  const parts = ['cross','shift','z','harddrop'];
  parts.forEach(part => {
    const el = document.getElementById('dpad-' + part);
    if (!el) { console.warn('[dpad] element not found: dpad-'+part); return; }
    const d = settings.dpad[part];
    if (!d) { console.warn('[dpad] no settings for part: '+part); return; }
    el.style.left    = d.x + '%';
    el.style.top     = d.y + '%';
    el.style.opacity = d.opacity / 100;
    if (part === 'cross') {
      el.style.setProperty('--dpad-scale', d.size / 160);
      el.style.width  = d.size + 'px';
      el.style.height = d.size + 'px';
    } else {
      el.style.setProperty('--dpad-scale', d.size / 80);
      el.style.width  = d.size + 'px';
      el.style.height = Math.round(d.size * 0.72) + 'px';
    }
    console.log('[dpad]', part, 'display='+el.style.display, 'w='+el.style.width, 'x='+d.x, 'y='+d.y);
  });
  // swapCenterDown: センターと下ボタンのラベル更新
  const swap = settings.dpad.swapCenterDown;
  const centerEl = document.getElementById('dpad-btn-center');
  const downEl   = document.getElementById('dpad-btn-down');
  if (centerEl) centerEl.innerHTML = swap
    ? '▼'
    : '▲<br><span style="font-size:0.35em;letter-spacing:.03em">HARD</span>';
  if (downEl) downEl.innerHTML = swap
    ? '▲<br><span style="font-size:0.35em;letter-spacing:.03em">HARD</span>'
    : '▼';
}

function showDpad(visible) {
  ['cross','shift','z','harddrop'].forEach(part => {
    const el = document.getElementById('dpad-' + part);
    if (!el) return;
    el.style.display = (mobileControlsEnabled && visible) ? 'block' : 'none';
  });
  if (mobileControlsEnabled && visible) applyDpadLayout();
}

// Called on pointer-down for DAS keys (left/right/down) - uses unified frame-accurate DAS
function _dpadStartDAS(key, action, repeatMs) {
  _dpadStopKey(key);
  action(); // immediate first fire
  const dir = key === 'left' ? -1 : 1;
  // Only take over if keyboard isn't controlling this direction
  if (dasState.source !== 'keyboard' || dasState.dir === dir) {
    dasState.dir = dir;
    dasState.dasStart = performance.now();
    dasState.arrAccum = 0;
    dasState.arrFrameAcc = 0;
    dasState.frame0 = _gameFrameCount;
    dasState.dasEngaged=false;
    dasState.initialMove = true;
    dasState.source = 'dpad';
  }
  _dpadDasTimers[key] = { dir }; // just track for stop
}

function _dpadStopKey(key) {
  const t = _dpadDasTimers[key];
  if (!t) return;
  // Only clear if dpad was controlling this direction
  if (dasState.source === 'dpad' && dasState.dir === t.dir) {
    dasState.dir = 0;
    dasState.arrAccum = 0;
    dasState.initialMove = false;
    dasState.source = null;
  }
  delete _dpadDasTimers[key];
}

function _dpadStopAll() {
  Object.keys(_dpadDasTimers).forEach(_dpadStopKey);
  stopSoftDrop();
}

let _dpadButtonsBound = false; // 2重登録防止フラグ

function setupDpadButtons() {
  applyDpadLayout();
  if (_dpadButtonsBound) return; // 既にバインド済みならスキップ
  _dpadButtonsBound = true;

  function bind(id, onDown, onUp) {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      // ゲーム中のみ動作（エディター中・非ゲーム画面では何もしない）
      const inGame = document.getElementById('game').classList.contains('active');
      const inEditor = !!document.getElementById('dpad-editor-overlay');
      if (!inGame || inEditor) return;
      el.classList.add('dpad-active');
      if (gameState && gameState.alive) onDown();
    });
    const release = (e) => {
      e.preventDefault();
      el.classList.remove('dpad-active');
      if (onUp) onUp();
    };
    el.addEventListener('pointerup',     release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('pointerleave',  release);
  }

  bind('dpad-btn-left',
    () => _dpadStartDAS('left',  () => gameState && gameState.move(-1), settings.arrInterval??20),
    () => { _dpadStopKey('left');  if(renderer) renderer._wallBumpActive=false; }
  );
  bind('dpad-btn-right',
    () => _dpadStartDAS('right', () => gameState && gameState.move(1),  settings.arrInterval??20),
    () => { _dpadStopKey('right'); if(renderer) renderer._wallBumpActive=false; }  );
  bind('dpad-btn-up',
    () => { if(gameState && gameState.alive) gameState.rotate(1); }, null
  );
  bind('dpad-btn-center',
    () => {
      if (!(gameState && gameState.alive)) return;
      if (settings.dpad.swapCenterDown) startSoftDrop();
      else gameState.hardDrop();
    },
    () => { if (settings.dpad.swapCenterDown) stopSoftDrop(); }
  );
  bind('dpad-btn-down',
    () => {
      if (settings.dpad.swapCenterDown) { if(gameState && gameState.alive) gameState.hardDrop(); }
      else startSoftDrop();
    },
    () => { if (!settings.dpad.swapCenterDown) stopSoftDrop(); }
  );
  bind('dpad-btn-harddrop',
    () => { if(gameState && gameState.alive) gameState.hardDrop(); }, null
  );
  bind('dpad-btn-shift',
    () => { if(gameState && gameState.alive) gameState.hold(); }, null
  );
  bind('dpad-btn-z',
    () => { if(gameState && gameState.alive) gameState.rotate(-1); }, null
  );
}

// ---- D-Pad Layout Editor ----
// openDpadEditor(): ロビーから呼ぶ。dpadを画面に表示してドラッグ・スライダーで設定
function openDpadEditor() {
  if (document.getElementById('dpad-editor-overlay')) return; // already open

  // dpadパーツを表示（ロビー上に浮かせる）
  ['cross','shift','z','harddrop'].forEach(part => {
    const el = document.getElementById('dpad-' + part);
    if (!el) return;
    el.style.display = 'block';
    el.style.zIndex  = '9100';
    el.style.cursor  = 'grab';
  });
  applyDpadLayout();
  applyDpadLayout();

  const overlay = document.createElement('div');
  overlay.id = 'dpad-editor-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;z-index:9000;touch-action:none;background:rgba(0,0,0,0.45);';
  document.body.appendChild(overlay);

  const dpadSz  = settings.dpad.cross.size;
  const btnSz   = settings.dpad.shift.size;
  const opacity = settings.dpad.cross.opacity;

  const panel = document.createElement('div');
  panel.id = 'dpad-editor-panel';
  panel.style.cssText = [
    'position:fixed;top:0;left:0;right:0;z-index:9200;',
    'background:rgba(3,7,18,0.96);border-bottom:1px solid rgba(0,245,255,.3);',
    'padding:12px 16px 10px;font-family:Orbitron,sans-serif;',
    'display:flex;flex-direction:column;gap:8px;'
  ].join('');

  panel.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:2px;">
      <div style="color:#00f5ff;font-size:.9rem;letter-spacing:.2em;">🎮 ボタン配置</div>
      <button id="dpad-editor-done" style="font-family:Orbitron,sans-serif;font-size:.7rem;letter-spacing:.12em;padding:.4rem 1.2rem;background:transparent;border:2px solid #00f5ff;color:#00f5ff;border-radius:5px;cursor:pointer;box-shadow:0 0 10px rgba(0,245,255,.3);">✓ 完了</button>
    </div>
    <div style="color:rgba(255,255,255,.45);font-size:.6rem;letter-spacing:.08em;margin-bottom:2px;">各パーツをドラッグして移動できます</div>
    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
      <div style="flex:1;min-width:110px;">
        <label style="color:rgba(255,255,255,.55);font-size:.62rem;letter-spacing:.08em;display:block;margin-bottom:3px;">十字キーサイズ <span id="ed-cross-sz-val" style="color:#ffbe0b;">${dpadSz}px</span></label>
        <input type="range" id="ed-cross-sz" min="100" max="280" value="${dpadSz}" style="width:100%;accent-color:#00f5ff;">
      </div>
      <div style="flex:1;min-width:110px;">
        <label style="color:rgba(255,255,255,.55);font-size:.62rem;letter-spacing:.08em;display:block;margin-bottom:3px;">ボタンサイズ <span id="ed-btn-sz-val" style="color:#ffbe0b;">${btnSz}px</span></label>
        <input type="range" id="ed-btn-sz" min="50" max="280" value="${btnSz}" style="width:100%;accent-color:#00f5ff;">
      </div>
      <div style="flex:1;min-width:110px;">
        <label style="color:rgba(255,255,255,.55);font-size:.62rem;letter-spacing:.08em;display:block;margin-bottom:3px;">透明度 <span id="ed-opacity-val" style="color:#ffbe0b;">${opacity}%</span></label>
        <input type="range" id="ed-opacity" min="10" max="100" value="${opacity}" style="width:100%;accent-color:#00f5ff;">
      </div>
    </div>
    <div style="margin-top:8px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
      <label style="color:rgba(255,255,255,.6);font-size:.65rem;letter-spacing:.08em;display:flex;align-items:center;gap:8px;cursor:pointer;">
        <input type="checkbox" id="ed-swap-center-down" ${settings.dpad.swapCenterDown?'checked':''} style="width:16px;height:16px;accent-color:#ffbe0b;">
        <span>十字キー中央↔下を入れ替え<br><span style="color:rgba(255,255,255,.4);font-size:.58rem;">中央=ソフトドロップ / 下=ハードドロップ</span></span>
      </label>
    </div>
  `;
  document.body.appendChild(panel);

  // Sliders
  document.getElementById('ed-cross-sz').addEventListener('input', function() {
    const v = parseInt(this.value);
    document.getElementById('ed-cross-sz-val').textContent = v + 'px';
    settings.dpad.cross.size = v;
    applyDpadLayout(); saveSettings();
  });
  document.getElementById('ed-btn-sz').addEventListener('input', function() {
    const v = parseInt(this.value);
    document.getElementById('ed-btn-sz-val').textContent = v + 'px';
    settings.dpad.shift.size = v;
    settings.dpad.z.size = v;
    settings.dpad.harddrop.size = v;
    applyDpadLayout(); saveSettings();
  });
  document.getElementById('ed-opacity').addEventListener('input', function() {
    const v = parseInt(this.value);
    document.getElementById('ed-opacity-val').textContent = v + '%';
    settings.dpad.cross.opacity = v;
    settings.dpad.shift.opacity = v;
    settings.dpad.z.opacity = v;
    settings.dpad.harddrop.opacity = v;
    applyDpadLayout(); saveSettings();
  });
  document.getElementById('ed-swap-center-down').addEventListener('change', function() {
    settings.dpad.swapCenterDown = this.checked;
    applyDpadLayout(); saveSettings();
  });

  // Draggable parts — エディター開いている間だけドラッグ可。累積登録防止のため一度削除してから追加
  ['cross','shift','z','harddrop'].forEach(partName => {
    const el = document.getElementById('dpad-' + partName);
    if (!el) return;
    // 既存のドラッグハンドラを削除
    if (el._dpadDragHandler) {
      el.removeEventListener('pointerdown', el._dpadDragHandler);
    }
    const dragHandler = (e) => {
      // エディターが開いていない場合はドラッグ無効（試合中など）
      if (!document.getElementById('dpad-editor-overlay')) return;
      e.preventDefault(); e.stopPropagation();
      const rect = el.getBoundingClientRect();
      const offX = e.clientX - rect.left;
      const offY = e.clientY - rect.top;
      el.setPointerCapture(e.pointerId);
      el.style.outline = '2px dashed #ffbe0b';

      const onMove = (ev) => {
        const vw = window.innerWidth, vh = window.innerHeight;
        settings.dpad[partName].x = Math.max(0, Math.min(95, ((ev.clientX - offX) / vw) * 100));
        settings.dpad[partName].y = Math.max(0, Math.min(95, ((ev.clientY - offY) / vh) * 100));
        applyDpadLayout(); saveSettings();
      };
      const onUp = () => {
        el.style.outline = '';
        el.removeEventListener('pointermove', onMove);
        el.removeEventListener('pointerup', onUp);
      };
      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerup', onUp);
    };
    el._dpadDragHandler = dragHandler;
    el.addEventListener('pointerdown', dragHandler);
  });

  document.getElementById('dpad-editor-done').addEventListener('click', closeDpadEditor);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeDpadEditor(); });
}

function closeDpadEditor() {
  const ov = document.getElementById('dpad-editor-overlay');
  const pn = document.getElementById('dpad-editor-panel');
  if (ov) ov.remove();
  if (pn) pn.remove();
  // ゲーム画面以外ではdpadを非表示に戻す
  const inGame = document.getElementById('game').classList.contains('active');
  showDpad(inGame);
  ['cross','shift','z','harddrop'].forEach(part => {
    const el = document.getElementById('dpad-' + part);
    if (!el) return;
    el.style.zIndex = '';
    el.style.cursor = '';
  });
}

// ---- Mobile touch state ----
let _mobileTouchData = {};

// ── Mobile touch thresholds ───────────────────────────────────────
const M_SWIPE_DOWN  = 50;   // px total down → hard drop
const M_SWIPE_UP    = 35;   // px total up   → rotate
const M_TAP_MS      = 220;  // max ms for tap
const M_FLICK_PX    = 18;   // px total horizontal to count as a flick
const M_FLICK_MS    = 220;  // ms window: flick must finish within this time
const M_SWIPE_X     = 28;   // px per step for slow drag
const M_DAS_MS      = 150;  // ms before DAS kicks in during drag
const M_ARR_MS      = 45;   // ms per repeat during DAS drag

// Returns true when chat input has focus (game should not process touch/keys)
function _chatHasFocus() {
  const ci = document.getElementById('chat-input');
  return ci && ci === document.activeElement;
}

function setupMobileControls() {
  const gameEl = document.getElementById('game');
  gameEl.addEventListener('touchstart',  onMobileTouchStart,  { passive: false });
  gameEl.addEventListener('touchmove',   onMobileTouchMove,   { passive: false });
  gameEl.addEventListener('touchend',    onMobileTouchEnd,    { passive: false });
  gameEl.addEventListener('touchcancel', onMobileTouchCancel, { passive: false });

  // Soft drop button
  const sdBtn = document.getElementById('mobile-softdrop-btn');
  if(sdBtn){
    sdBtn.addEventListener('touchstart', onSoftDropStart, { passive: false });
    sdBtn.addEventListener('touchend',   onSoftDropEnd,   { passive: false });
    sdBtn.addEventListener('touchcancel',onSoftDropEnd,   { passive: false });
  }

  // Hold button
  const holdBtn = document.getElementById('mobile-hold-btn');
  if(holdBtn){
    holdBtn.addEventListener('touchstart', (e)=>{ e.preventDefault(); e.stopPropagation();
      holdBtn.classList.add('active-press');
      if(gameState&&gameState.alive) gameState.hold();
    }, { passive: false });
    holdBtn.addEventListener('touchend',   (e)=>{ e.preventDefault(); holdBtn.classList.remove('active-press'); }, { passive: false });
    holdBtn.addEventListener('touchcancel',(e)=>{ holdBtn.classList.remove('active-press'); }, { passive: false });
  }

  // Rotate left button
  const rotLBtn = document.getElementById('mobile-rotleft-btn');
  if(rotLBtn){
    rotLBtn.addEventListener('touchstart', (e)=>{ e.preventDefault(); e.stopPropagation();
      rotLBtn.classList.add('active-press');
      if(gameState&&gameState.alive) gameState.rotate(-1);
    }, { passive: false });
    rotLBtn.addEventListener('touchend',   (e)=>{ e.preventDefault(); rotLBtn.classList.remove('active-press'); }, { passive: false });
    rotLBtn.addEventListener('touchcancel',(e)=>{ rotLBtn.classList.remove('active-press'); }, { passive: false });
  }
}

function removeMobileControls() {
  const gameEl = document.getElementById('game');
  gameEl.removeEventListener('touchstart',  onMobileTouchStart);
  gameEl.removeEventListener('touchmove',   onMobileTouchMove);
  gameEl.removeEventListener('touchend',    onMobileTouchEnd);
  gameEl.removeEventListener('touchcancel', onMobileTouchCancel);
  Object.values(_mobileTouchData).forEach(d => _mobileClean(d));
  _mobileTouchData = {};
}

function _mobileClean(d) {
  if (!d) return;
  if (d.dasTimer) { clearTimeout(d.dasTimer);  d.dasTimer = null; }
  if (d.dasArr)   { clearInterval(d.dasArr);   d.dasArr   = null; }
}

// ---- Soft Drop Button ----
let _sdBtnTimer = null;
function onSoftDropStart(e) {
  e.preventDefault(); e.stopPropagation();
  if (!gameState || !gameState.alive) return;
  document.getElementById('mobile-softdrop-btn').classList.add('active-press');
  gameState.softDrop();
  _sdBtnTimer = setInterval(() => {
    if (!gameState || !gameState.alive) { clearInterval(_sdBtnTimer); _sdBtnTimer = null; return; }
    gameState.softDrop();
  }, 80);
}
function onSoftDropEnd(e) {
  e.preventDefault();
  document.getElementById('mobile-softdrop-btn').classList.remove('active-press');
  if (_sdBtnTimer) { clearInterval(_sdBtnTimer); _sdBtnTimer = null; }
}

// Returns whether a touch point is over the hold display area in the canvas
function _isTouchOverHold(clientX, clientY) {
  if (!renderer) return false;
  const canvas = document.querySelector('#pixi-container canvas');
  if (!canvas) return false;
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const cx = (clientX - rect.left) * scaleX;
  const cy = (clientY - rect.top)  * scaleY;
  const hx1 = renderer.mainBX - 95, hx2 = renderer.mainBX - 5;
  const hy1 = renderer.mainBY - 5,  hy2 = renderer.mainBY + 90;
  return cx >= hx1 && cx <= hx2 && cy >= hy1 && cy <= hy2;
}

function onMobileTouchStart(e) {
  e.preventDefault();
  if (!mobileControlsEnabled) return;
  // チャット入力中はゲーム操作を無視
  if (_chatHasFocus()) return;

  for (const t of e.changedTouches) {
    // アクションボタン上のタッチは除外
    const target = document.elementFromPoint(t.clientX, t.clientY);
    if (target && (target.closest('#mobile-softdrop-btn') ||
                   target.closest('#mobile-left-btns') ||
                   target.closest('#chat-input-row') ||
                   target.closest('#chat-panel'))) continue;

    _mobileTouchData[t.identifier] = {
      id:           t.identifier,
      startX:       t.clientX,
      startY:       t.clientY,
      startTime:    performance.now(),
      lastX:        t.clientX,
      lastTime:     performance.now(),
      velocityX:    0,          // px/ms — rolling velocity for flick detection
      swipeHandled: false,
      flickDone:    false,      // horizontal flick already fired this touch
      dasDir:       0,
      dasTimer:     null,
      dasArr:       null,
      swipeAccX:    0,
      dragDir:      0,          // direction of drag (set during move, used on touchend)
    };
  }
}

function onMobileTouchMove(e) {
  e.preventDefault();
  if (!mobileControlsEnabled) return;
  if (_chatHasFocus()) return;

  for (const t of e.changedTouches) {
    const d = _mobileTouchData[t.identifier];
    if (!d || d.swipeHandled) continue;

    const now       = performance.now();
    const totalDX   = t.clientX - d.startX;
    const totalDY   = t.clientY - d.startY;
    const absDX     = Math.abs(totalDX);
    const absDY     = Math.abs(totalDY);
    const dt        = Math.max(1, now - d.lastTime);

    // Rolling velocity (px/ms) — used for flick detection on touchend
    const incX = t.clientX - d.lastX;
    d.velocityX = incX / dt;   // last-frame velocity
    d.lastX     = t.clientX;
    d.lastTime  = now;

    // ── DOWN swipe → hard drop
    if (totalDY > M_SWIPE_DOWN && absDY > absDX * 1.2) {
      d.swipeHandled = true;
      _mobileClean(d);
      if (gameState && gameState.alive) gameState.hardDrop();
      continue;
    }

    // ── UP swipe → rotate right
    if (totalDY < -M_SWIPE_UP && absDY > absDX * 1.2) {
      d.swipeHandled = true;
      _mobileClean(d);
      if (gameState && gameState.alive) gameState.rotate(1);
      continue;
    }

    // ── Horizontal drag: record direction for flick detection on touchend only
    // (No continuous DAS movement during drag — 1 flick = 1 cell, triggered on touchend)
    if (absDX > 8 && absDX > absDY * 1.5) {
      d.dragDir = totalDX > 0 ? 1 : -1;
    }
  }
}

function onMobileTouchEnd(e) {
  e.preventDefault();
  if (!mobileControlsEnabled) return;
  if (_chatHasFocus()) {
    // タッチがチャット外で終わったらフォーカスを外す
    for (const t of e.changedTouches) {
      const target = document.elementFromPoint(t.clientX, t.clientY);
      if (!target || !target.closest('#chat-panel')) {
        document.getElementById('chat-input')?.blur();
      }
    }
    return;
  }

  for (const t of e.changedTouches) {
    const d = _mobileTouchData[t.identifier];
    if (!d) continue;
    _mobileClean(d);

    const now     = performance.now();
    const elapsed = now - d.startTime;
    const totalDX = t.clientX - d.startX;
    const totalDY = t.clientY - d.startY;
    const absDX   = Math.abs(totalDX);
    const absDY   = Math.abs(totalDY);

    // ── フリック判定: 素早く短く横に動かしたら1マス移動（指が離れた時に実行）
    // swipeHandledでない、かつ横方向優勢、かつ距離足りる（時間制限なし）
    if (!d.swipeHandled &&
        absDX >= M_FLICK_PX &&
        absDX > absDY * 0.8) {
      const dir = totalDX > 0 ? 1 : -1;
      if (gameState && gameState.alive) gameState.move(dir);
      delete _mobileTouchData[t.identifier];
      continue;
    }

    // ── タップ判定（小さな動き・短時間）
    const tapPx = settings.swipeThreshold || 20;
    const isQuickTap = elapsed < M_TAP_MS && absDX < tapPx && absDY < tapPx && !d.swipeHandled;
    if (isQuickTap && gameState && gameState.alive) {
      if (_isTouchOverHold(t.clientX, t.clientY)) {
        gameState.hold();
      } else {
        gameState.rotate(1);
      }
    }

    delete _mobileTouchData[t.identifier];
  }
}

function onMobileTouchCancel(e) {
  for (const t of e.changedTouches) {
    const d = _mobileTouchData[t.identifier];
    if (d) { _mobileClean(d); delete _mobileTouchData[t.identifier]; }
  }
}


// ===========================
// ===== PUYO PUYO ENGINE =====
// ===========================

const PUYO_COLS = 6;
const PUYO_ROWS = 14; // 公式準拠14段: row0=14段目(幽霊段・即消滅), row1=13段目(隠し), rows2-13=可視12段
const PUYO_CELL = 46; // cell size in pixels (base, scaled by renderer)
const PUYO_COLOR_COUNT = 4; // 4 colors for fairness
// color index: 0=empty, 1=red, 2=green, 3=blue, 4=yellow, 5=purple(unused by default), 6=ojama
const PUYO_COLOR_HEX  = [0x000000, 0xe63535, 0x35c93a, 0x3587e6, 0xf0d020, 0xc535e6, 0x888888];
const PUYO_COLOR_DARK = [0x000000, 0x991111, 0x118811, 0x114499, 0x998800, 0x881188, 0x444444];
// Satellite offset per rotation: [dRow, dCol]
// rotation 0=sub above(pivot=bottom), 1=sub right, 2=sub below, 3=sub left
const PUYO_SAT = [[-1,0],[0,1],[1,0],[0,-1]];

let puyoGameState = null;

// ─── seeded lcg (reuse seededRng from tetris) ───
function _puyoSeededRng(seed){
  let s = seed|0;
  return ()=>{ s=(1664525*s+1013904223)&0xffffffff; return (s>>>0)/0xffffffff; };
}

class PuyoGame {
  constructor(seed){
    this.board = Array.from({length:PUYO_ROWS},()=>Array(PUYO_COLS).fill(0));
    this.rng = typeof seededRng==='function' ? seededRng(seed||0) : _puyoSeededRng(seed||0);
    // おじゃまの配置など「ピース列に影響しない」乱数。
    // this.rng はピース色専用にする。ゴミの配置で消費すると、
    // 受け取ったゴミの量・タイミングが相手と違うだけで乱数列がずれてしまい、
    // ぷよvsぷよで next の順番が一致しなくなる（同じ seed なのに cation）。
    this.grng = Math.random;
    this.nextQueue = [this._makePair(), this._makePair(), this._makePair()];
    this.current = null;  // {pivotR, pivotC, rotation, colors:[pivot,sat]}
    this.alive = true;
    this.dropping = false;   // true during chain animation
    this.gravityMs = 0;
    this.gravitySpeed = 750; // ms per cell (slows with level)
    this.lockTimer = null;
    this.lockStartTime = 0;
    this.chain = 0;
    this._inChain = false;
    this.score = 0;
    this.startTime = performance.now();
    this.totalAttackSent = 0;
    this.ojamaQueue = [];    // array of numbers (amounts)
    this._pendingOjamaCancel = 0; // attack to cancel incoming
    this._chainAttack = 0;   // accumulated during chain
    this.comboCount = 0;     // 連続消し（参考コード準拠）
    this._chainSpawned = false;
    this._topOutPending = false; // 消え・落下アニメーション完了後に判定するゲームオーバー
    this._topOutTimer = null;
    this.lastPlacementCleared = false; // 前回の設置で消えたか
    this.garbageRate = 1.0;  // おじゃまレート（puyotetMode時はpuyoPowerMultと同期）
    this._scoreRemainder = 0;    // おじゃま計算の端数（得点×レート mod 70）
    this._allClearBonus = false; // 全消しボーナスフラグ
    this._pairCount = 0;         // ツモ配分用（最初の2手は3色制限）
    this._firstPairSame = false;
    this._firstPairColor = 0;
    this._spawnPair();
  }

  _randColor(){ return (Math.floor(this.rng() * PUYO_COLOR_COUNT) + 1); }
  // 公式準拠ツモ配分: 最初の2手（4ぷよ）は最大3色まで、かつ同色4ぷよは出現しない
  _makePair(){
    const hand=this._pairCount||0;
    this._pairCount=hand+1;
    const maxC=Math.min(3,PUYO_COLOR_COUNT);
    if(hand>=2) return [this._randColor(), this._randColor()];
    let a=Math.floor(this.rng()*maxC)+1;
    let b=Math.floor(this.rng()*maxC)+1;
    // 2手目: 初手が同色ペアだった場合、同色4ぷよ（同色ペアの重複）を禁止
    if(hand===1&&this._firstPairSame){
      let guard=0;
      while(a===b&&a===this._firstPairColor&&guard++<10){
        b=Math.floor(this.rng()*maxC)+1;
        if(b===this._firstPairColor&&a===this._firstPairColor) a=(a%maxC)+1;
      }
    }
    if(hand===0){ this._firstPairSame=(a===b); this._firstPairColor=a; }
    return [a,b];
  }

  _satPos(){
    if(!this.current) return [0,0];
    const[dr,dc]=PUYO_SAT[this.current.rotation];
    return[this.current.pivotR+dr, this.current.pivotC+dc];
  }

  _isValid(pr, pc, rot){
    const[dr,dc]=PUYO_SAT[rot];
    const sr=pr+dr, sc=pc+dc;
    const ok=(r,c)=>r>=0&&r<PUYO_ROWS&&c>=0&&c<PUYO_COLS&&this.board[r][c]===0;
    return ok(pr,pc)&&ok(sr,sc);
  }

  move(dx){
    if(!this.alive||!this.current||this._inChain||this.dropping)return false;
    const np=this.current.pivotC+dx;
    if(this._isValid(this.current.pivotR, np, this.current.rotation)){
      this.current.pivotC=np;
      return true;
    }
    return false;
  }

  rotate(dir){
    // dir: +1=CW, -1=CCW。連鎖中・落下中は受け付けない
    if(!this.alive||!this.current||this._inChain||this.dropping)return;
    const newRot=((this.current.rotation+(dir>0?1:3))%4+4)%4;
    const pr=this.current.pivotR, pc=this.current.pivotC;

    // クイックターン: 両脇が塞がっているとき、同方向を400ms以内に2回押すと180度回転
    const rotL=(this.current.rotation+3)%4, rotR=(this.current.rotation+1)%4;
    const[,dcL]=PUYO_SAT[rotL], [,dcR]=PUYO_SAT[rotR];
    const lBlk=!this._isValid(pr,pc+dcL,this.current.rotation);
    const rBlk=!this._isValid(pr,pc+dcR,this.current.rotation);
    if(lBlk&&rBlk){
      const now=performance.now();
      if(this._qtDir===dir&&(now-(this._qtTime||0))<400){
        this._qtDir=null;this._qtTime=0;
        const rot2=(this.current.rotation+2)%4;
        if(this._isValid(pr,pc,rot2)){
          this.current.rotation=rot2;
          this.current.colors=[this.current.colors[1],this.current.colors[0]];
          if(typeof _puyoOnRotate==='function') _puyoOnRotate(dir);
          return;
        }
      } else {
        this._qtDir=dir;this._qtTime=now;
      }
    } else {
      this._qtDir=null;this._qtTime=0;
    }

    if(this._isValid(pr,pc,newRot)){
      this.current.rotation=newRot;
      if(typeof _puyoOnRotate==='function') _puyoOnRotate(dir);
      return;
    }
    // 壁蹴り: 左右1マスのみ（2マス蹴りは公式に無い）
    for(const kc of[1,-1]){
      if(this._isValid(pr,pc+kc,newRot)){
        this.current.pivotC+=kc;
        this.current.rotation=newRot;
        if(typeof _puyoOnRotate==='function') _puyoOnRotate(dir);
        return;
      }
    }
    // 床蹴り: 壁蹴りでも回転できない場合、pivotを1段上へ持ち上げて回転できるか判定
    for(const kc of[0,1,-1]){
      if(this._isValid(pr-1,pc+kc,newRot)){
        this.current.pivotR=pr-1;
        this.current.pivotC=pc+kc;
        this.current.rotation=newRot;
        if(typeof _puyoOnRotate==='function') _puyoOnRotate(dir);
        return;
      }
    }
  }

  // 180度回転（Aキー）
  // 2個組の180度は「2つのセルを互いに入れ替える」操作になる。
  // 旧sat位置が新pivot になり、satはPUYO_SAT[rot+2] = -PUYO_SAT[rot] を向くので
  // ちょうど「旧pivot」を指す。色も入れ替える（入れ替えないと180度にならない）。
  rotate180(){
    if(!this.alive||!this.current||this._inChain||this.dropping)return;
    const rot=this.current.rotation;
    const[dr,dc]=PUYO_SAT[rot];
    const newRot=(rot+2)%4;
    const newPR=this.current.pivotR+dr;
    const newPC=this.current.pivotC+dc;
    // その_positions_ が塞がれている場合は左右1マスずらしてでも成立させる
    for(const[kc,kr]of[[0,0],[1,0],[-1,0],[0,1],[0,-1]]){
      const pr=newPR+kr, pc=newPC+kc;
      if(this._isValid(pr,pc,newRot)){
        this.current.pivotR=pr;
        this.current.pivotC=pc;
        this.current.rotation=newRot;
        this.current.colors=[this.current.colors[1],this.current.colors[0]];
        if(typeof _puyoOnRotate==='function') _puyoOnRotate(1);
        return;
      }
    }
  }

  softDrop(){
    if(!this.alive||this.dropping||this._inChain||!this.current)return;
    if(this._moveDown()){ this.score++; } // ソフトドロップ1マス1点
  }

  hardDrop(){
    if(!this.alive||this.dropping||this._inChain||!this.current)return;
    while(this._moveDown()){}
    this._lock();
  }

  _moveDown(){
    if(!this._isValid(this.current.pivotR+1,this.current.pivotC,this.current.rotation))return false;
    this.current.pivotR++;
    return true;
  }

  update(dt){
    if(!this.alive||!this.current)return;
    // dropping or _inChain の場合は重力停止
    if(this.dropping||this._inChain) return;
    this.gravityMs+=dt;
    if(this.gravityMs>=this.gravitySpeed){
      this.gravityMs=0;
      if(!this._moveDown()){
        if(!this.lockTimer) this._startLock();
      }
    }
  }

  _startLock(){
    this.lockStartTime=performance.now();
    if(typeof _puyoOnLockTimer==='function') _puyoOnLockTimer(true);
    this.lockTimer=setTimeout(()=>{
      this.lockTimer=null;
      if(typeof _puyoOnLockTimer==='function') _puyoOnLockTimer(false);
      if(this._inChain) return; // 連鎖中はロックしない
      if(this.current&&!this._isValid(this.current.pivotR+1,this.current.pivotC,this.current.rotation)){
        this._lock();
      }
    },120);
  }

  _cancelLock(){
    if(this.lockTimer){clearTimeout(this.lockTimer);this.lockTimer=null;this.lockStartTime=0;if(typeof _puyoOnLockTimer==='function') _puyoOnLockTimer(false);}
  }

  _lock(){
    if(!this.current)return;
    this._cancelLock();

    // おじゃまの降下は「その着手でぷよを消したか」で決めるため、ここでは適用しない。
    // 判定は _resolveChain() の「連鎖が発生しなかった」分岐（=消していない着手）で行う。
    // ここ（着手時点）で降らすと、消した着手でもゴミが落ちてしまう。

    // Ojamaは連鎖解決後に適用（連鎖中の割り込み防止）
    const{pivotR,pivotC,rotation,colors}=this.current;
    const[sr,sc]=this._satPos();

    // 落下先を求める
    const dropRow=(startR,c)=>{
      let r=Math.max(startR,0);
      while(r+1<PUYO_ROWS&&this.board[r+1][c]===0) r++;
      return r;
    };
    const set=(r,c,col)=>{ if(r>=0&&r<PUYO_ROWS&&this.board[r][c]===0) this.board[r][c]=col; };

    if(pivotC===sc){
      // 縦向き: 下にある方を先に置く（上の方の落下先に影響させるため）
      if(pivotR>=sr){
        set(dropRow(pivotR,pivotC),pivotC,colors[0]);
        set(dropRow(sr,sc),sc,colors[1]);
      } else {
        set(dropRow(sr,sc),sc,colors[1]);
        set(dropRow(pivotR,pivotC),pivotC,colors[0]);
      }
    } else {
      // 横向き: 順序不問
      set(dropRow(pivotR,pivotC),pivotC,colors[0]);
      set(dropRow(sr,sc),sc,colors[1]);
    }

    this.current=null;
    this.dropping=true;
    this._inChain=true;
    this.chain=0;
    this._chainAttack=0;

    // Emit lock flash for renderer
    const lockPositions=[];
    if(pivotR>=1) lockPositions.push([pivotR,pivotC]);
    if(sr>=1) lockPositions.push([sr,sc]);
    if(typeof _puyoOnLock==='function') _puyoOnLock(lockPositions);

    this._clearGhostRow();
    this._resolveChain();
  }

  _updateCombo(cleared){
    if(cleared && this.lastPlacementCleared){ this.comboCount++; }
    else if(cleared){ this.comboCount=1; }
    else { this.comboCount=0; }
    this.lastPlacementCleared=cleared;
  }

  // キューに積まれているおじゃまの合計
  _queuedOjama(){
    let s=0;
    for(const v of this.ojamaQueue) s+=(v&&v.amount)||0;
    return s;
  }

  // キューに積まれているおじゃまを amount ぶん相殺する（実際に消えた量を返す）
  _cancelQueuedOjama(amount){
    let remaining=Math.max(0,amount);
    if(remaining<=0)return 0;
    let cancelled=0;
    const newQueue=[];
    for(const v of this.ojamaQueue){
      if(remaining<=0){newQueue.push(v);continue;}
      const take=Math.min(v.amount,remaining);
      if(v.amount-take>0)newQueue.push({amount:v.amount-take,time:v.time,readyMs:v.readyMs});
      remaining-=take;
      cancelled+=take;
      if(typeof _puyoOnCancel==='function') _puyoOnCancel(take);
    }
    this.ojamaQueue=newQueue;
    return cancelled;
  }

  _applyOjama(){
    if(!this.ojamaQueue.length)return;
    // 「消していない着手」のみから呼ばれるため、その場合は必ず降らす。
    // 連鎖解決中に割り込ませないための保険（連鎖中は chain>0 なので呼ばれない）。
    if(this._inChain)return;
    // 消した着手ではおじゃまを降らさない。溜まっている分は消さずにキューに残し、
    // 次に「消さない着手」をしたときにまとめて降す。
    const now=performance.now();
    // 準備完了までの時間は「ゲージに積まれたおじゃまの量」に比例する（量/2 秒）。
    // 受信時に readyMs = そのときの合計×500ms を記録しておき、経過したものだけ降らす。
    // （v.readyMs が無い古い要素は従来どおり 1000ms を既定にする）
    const ready=[];
    const waiting=[];
    for(const v of this.ojamaQueue){
      if(now-(v.time||0)>=(v.readyMs||0)) ready.push(v.amount);
      else waiting.push(v);
    }
    this.ojamaQueue=waiting;
    let total=ready.reduce((s,v)=>s+v,0);
    if(total<=0)return;
    // 公式準拠: 1回の無消去着手で降すおじゃまは最大30個（5段分）。超過分はキューへ持ち越す
    total=Math.min(total,30);
    // 最上段から順に空きマスへ配置（重複なしランダム列に1個ずつ。端数列の偏りを防ぐ）
    for(let r=0; r<PUYO_ROWS && total>0; r++){
      const cols=[0,1,2,3,4,5].sort(()=>this.grng()-0.5);   // ピース列に影響させない別乱数を使う
      for(const c of cols){
        if(total<=0) break;
        if(this.board[r][c]!==0) continue;
        this.board[r][c]=6;
        total--;
      }
    }
    // 置いただけでは row0 に浮いたままなので、必ず重力を掛けて自列の上に落ち着かせる。
    // これをしないと、13個以上のおじゃまを受けた瞬間に spawn 位置(row0/row1 の col2)が
    // 埋まって _checkTopOut() が真になり、積み上がりが空でも即ゲームオーバーになる。
    this._gravity();
  }

  // 連鎖1ステップ分の得点（ぷよぷよキャンプ準拠）
  //   連鎖ボーナス: 1連鎖0 / 2〜5連鎖 2^(n+1) / 6連鎖以上 32×(n-3)
  //   連結ボーナス(1色あたり): 4個0 / 5〜10個 m-3 / 11個以上 10
  //   色数ボーナス: 1色0 / 2色3 / 3色6 / 4色12 / 5色24
  // 例外: 1連鎖で4個消しのみ（ボーナス合計0）はボーナス合計を1として計算する（得点40）
  // 注意: clearedPuyos は「消した通常ぷよの数」だけを渡す。おじゃまぷよは火力に換算しない。
  _puyoChainScore(chain, pops, clearedPuyos){
    let chainBonus=0;
    if(chain>=2) chainBonus=(chain<=5)?Math.pow(2,chain+1):32*(chain-3);
    let connectBonus=0;
    for(const g of pops){
      const m=g.cells.length;
      connectBonus+=(m<=4)?0:(m<=10?m-3:10);
    }
    const colorBonus=[0,0,3,6,12,24][Math.min(pops.length,5)]||0;
    let bonusTotal=chainBonus+connectBonus+colorBonus;
    if(chain===1&&clearedPuyos===4&&bonusTotal===0) bonusTotal=1;
    return 10*clearedPuyos*bonusTotal;
  }


  _resolveChain(){
    this._gravity();
    const groups=this._findGroups();
    const pops=groups.filter(g=>g.color!==6&&g.cells.length>=4);

    if(!pops.length){
      // 連鎖終了
      this._inChain=false;
      this.dropping=false;
      // QP限定: 連鎖なしの着手では火力を送らない（送るのは「消した時」のみ）。
      //   消した時（chain>0）は通常火力 + combo + 1 を加算する → 下の else if を参照。
      const qpNoChain=(typeof quickPlayMode!=='undefined'&&quickPlayMode);
      // 連鎖が発生しなかった場合のみコンボリセット
      if(this.chain===0){
        // この着手は「1つも消していない」。火力は送らず、溜まっているおじゃまだけ降る。
        this._updateCombo(false);
        this._applyOjama();
      } else if(qpNoChain){
        // QP: 通常火力+combo+1（既存の combo-1 ボーナスに代えて上乗せ）
        this._chainAttack+=(this.comboCount||0)+1;
      } else {
        // 通常ルーム: コンボボーナスを加算 (連続設置で消した回数-1)
        if(this.comboCount>=2) this._chainAttack+=this.comboCount-1;
      }
      // QPではぷよのマージン(時間経過の火力ブースト)は適用しない
      if(this._chainAttack>0&&!qpNoChain){
        const elapsed = (performance.now() - this.startTime) / 1000;
        // ?? を使う: 「開始時間0 / 増加量0」等の 0 指定を || が潰してしまうのを防ぐ
        const delaySec = (roomSettings.multiplierDelayMin ?? 1.6) * 60;
        const interval = roomSettings.multiplierIntervalSec ?? 1;
        const rate = roomSettings.multiplierRate ?? 0.03;
        if (elapsed > delaySec && interval > 0) {
          const steps = Math.floor((elapsed - delaySec) / interval);
          this._chainAttack = Math.floor(this._chainAttack * (1 + steps * rate));
        }
      }
      if(this._chainAttack>0&&!isOfflineSolo){
        this.totalAttackSent+=this._chainAttack;
        if(typeof quickPlayMode!=='undefined'&&quickPlayMode) qpSteamSendBoost(this._chainAttack);
        console.log(`[PUYO ATK SEND] chainAttack=${this._chainAttack} isOfflineSolo=${isOfflineSolo}`);
        socket.emit('puyo_attack',{ojama:this._chainAttack});
      } else {
        console.log(`[PUYO ATK SEND] SKIP: chainAttack=${this._chainAttack} isOfflineSolo=${isOfflineSolo}`);
      }
      this._chainAttack=0;
      this._emitBoard();
      this._chainSpawned=false;
      // ゲームオーバー判定はぷよが消え、落ちきってから行う
      if(this._checkTopOut()){ this._deferTopOut(); return; }
      // ロック済みなら次のツモを出す（current===null の間は操作不可のため必須）
      if(!this.current) this._spawnPair();
      return;
    }

    this.chain++;
    if(this.chain===1){
      this._updateCombo(true);
      // 公式準拠: 連鎖中の追加相殺ボーナス・先行スポーンは廃止。
      // 次のツモは連鎖アニメと落下が完全に終わってから（!pops.length 分岐で _spawnPair）
    }

    // 消えるセルを確定させる（通常色4個以上のグループ ＋ そのセルに直接隣接するおじゃま）。
    // ※火力計算より先に確定させる必要がある。連鎖で巻き込んで消えたおじゃまも
    //   火力に換算するので、「今回で何個消えるか」を先に知る必要がある。
    // おじゃまは「消えるぷよに直接隣接しているもの」だけを消す（1ホップ）。
    // ここを BFS にすると、おじゃま同士で繋がった塊がまとめて消えてしまい、
    // 1つ消しただけで爆出する。連鎖的な巻き込みは行わない。
    const popping=new Set();
    for(const g of pops) for(const[r,c]of g.cells) popping.add(r+','+c);
    for(const g of pops) for(const[r,c]of g.cells){
      for(const[dr,dc]of[[-1,0],[1,0],[0,-1],[0,1]]){
        const nr=r+dr,nc=c+dc;
        if(nr<0||nr>=PUYO_ROWS||nc<0||nc>=PUYO_COLS) continue;
        if(this.board[nr][nc]===6) popping.add(nr+','+nc);
      }
    }
    const poppingCells=[...popping].map(k=>k.split(',').map(Number));
    // 巻き込んで消えたおじゃまの個数（表示・演出用。火力には換算しない）
    let ojamaCleared=0;
    for(const[r,c]of poppingCells) if(this.board[r][c]===6) ojamaCleared++;

    // おじゃまぷよ計算（ぷよぷよキャンプ準拠）
    //   得点    = 10 × 消したぷよ数 × (連鎖ボーナス + 連結ボーナス合計 + 色数ボーナス)
    //   おじゃま = floor(得点 / 70)
    // 例外: 1連鎖で4個消しのみ（ボーナス合計0）のときはボーナス合計を1とし、得点40。
    // **消えたおじゃまぷよは「消したぷよ数」に含めない**（=火力に寄与しない）。
    const normalPuyos=pops.reduce((s,g)=>s+g.cells.length,0);
    const clearedPuyos=normalPuyos;
    const stepScore=this._puyoChainScore(this.chain,pops,clearedPuyos);
    this.score+=stepScore; // 得点を正式に加算
    // 端数繰り越し: おじゃま計算の切り捨て分（得点×レート mod 70）を次ステップへ持ち越す
    this._scoreRemainder=(this._scoreRemainder||0)+stepScore*this.garbageRate;
    let baseGarbage=Math.floor(this._scoreRemainder/70);
    this._scoreRemainder-=baseGarbage*70;
    let stepAttack=baseGarbage;
    // 全消しボーナス: 前回の着手で盤面が空になっていれば +30個（2100点相当）
    if(this._allClearBonus){ stepAttack+=30; this._allClearBonus=false; }

    if(stepAttack>0){
      // 通常モード(4wide以外): 最初の14ミノまでは相殺力2倍
      let cancelAmt=stepAttack;
      if(!fourWideMode&&(this.pieceCount||0)<14) cancelAmt=stepAttack*2;
      // 相殺処理: 受け取り予定のおじゃまをキャンセル（余りは攻撃として加算）
      const cancelled=this._cancelQueuedOjama(cancelAmt);
      this._chainAttack+=Math.max(0,stepAttack-Math.ceil(cancelled/(cancelAmt/stepAttack||1)));
    }

    // Pop cells
    for(const[r,c]of poppingCells) this.board[r][c]=0;
    this._gravity();
    // 全消し判定: 盤面の全ぷよ（おじゃま含む）がゼロなら次の連鎖で +30個
    if(this.board.every(row=>row.every(c=>c===0))) this._allClearBonus=true;

    // Emit pop event for renderer effects
    if(typeof _puyoOnPop==='function') _puyoOnPop(poppingCells, this.chain, this.comboCount||0);
    // クイックプレイ: 連鎖で星の流れ・湯気を一瞬加速（テトリスQPのライン消去と同じ演出）
    if(typeof quickPlayMode!=='undefined'&&quickPlayMode&&typeof qpLocalClearBoost==='function'){
      qpLocalClearBoost(Math.max(1,Math.min(6,this.chain)));
    }

    this._emitBoard();
    setTimeout(()=>this._resolveChain(), 400);
  }

  _gravity(){
    // Track what moved for fall animation
    const moved=[];
    for(let c=0;c<PUYO_COLS;c++){
      let w=PUYO_ROWS-1;
      for(let r=PUYO_ROWS-1;r>=0;r--){
        if(this.board[r][c]!==0){
          if(w!==r) moved.push({fromR:r,toR:w,c,color:this.board[r][c],isOjama:this.board[r][c]===6});
          this.board[w][c]=this.board[r][c];
          if(w!==r)this.board[r][c]=0;
          w--;
        }
      }
    }
    if(moved.length>0&&typeof _puyoOnFall==='function') _puyoOnFall(moved);
    this._clearGhostRow();
  }

  _findGroups(){
    const vis=Array.from({length:PUYO_ROWS},()=>Array(PUYO_COLS).fill(false));
    const groups=[];
    for(let r=0;r<PUYO_ROWS;r++){
      for(let c=0;c<PUYO_COLS;c++){
        if(this.board[r][c]&&!vis[r][c]){
          const color=this.board[r][c];
          const cells=[],q=[[r,c]];vis[r][c]=true;let qi=0;
          while(qi<q.length){
            const[cr,cc]=q[qi++];cells.push([cr,cc]);
            for(const[dr,dc]of[[-1,0],[1,0],[0,-1],[0,1]]){
              const nr=cr+dr,nc=cc+dc;
              if(nr>=0&&nr<PUYO_ROWS&&nc>=0&&nc<PUYO_COLS&&!vis[nr][nc]&&this.board[nr][nc]===color){
                vis[nr][nc]=true;q.push([nr,nc]);
              }
            }
          }
          groups.push({color,cells});
        }
      }
    }
    return groups;
  }

  queueOjama(ojama){
    const amt=Math.max(0,ojama|0);
    if(amt<=0)return;
    // 準備完了までの時間: puyotetMode のみゲージ量に比例（total×500ms）。
    // 通常のぷよ対戦では遅延なし（次の無消去着手で即座に降下）
    const total=this._queuedOjama()+amt;
    const readyMs=(typeof puyotetMode!=='undefined'&&puyotetMode)?total*500:0;
    this.ojamaQueue.push({amount:amt, time:performance.now(), readyMs});
    this._emitBoard();
  }

  _emitBoard(){
    const sat=this.current?this._satPos():null;
    socket.emit('puyo_board_update',{
      board:this.board.map(r=>[...r]),
      current:this.current?{
        pivotR:this.current.pivotR, pivotC:this.current.pivotC,
        rotation:this.current.rotation, colors:this.current.colors,
        satR:sat?sat[0]:null, satC:sat?sat[1]:null
      }:null,
      nextQueue:this.nextQueue.slice(0,3),
      ojamaQueue:this.ojamaQueue.reduce((s,v)=>s+v.amount,0),
      score:this.score, chain:this.chain, comboCount:this.comboCount, alive:this.alive
    });
  }

  _checkTopOut(){
    // 公式準拠: 窒息判定は可視最上段(3列目)のみ。13段目(row1)に乗っただけではゲームオーバーにならない
    return this.board[2]&&this.board[2][2]!==0;
  }
  // 幽霊段(14段目=row0)のぷよを消滅させる
  _clearGhostRow(){
    for(let c=0;c<PUYO_COLS;c++) this.board[0][c]=0;
  }

  _isSettlingAnims(){
    return typeof _puyoAnimsBusy==='function' ? !!_puyoAnimsBusy() : false;
  }

  // 消え・落下アニメーションが終わるまで待ってからゲームオーバー判定する
  _deferTopOut(){
    if(this._topOutPending) return;
    this._topOutPending=true;
    const wait=40;
    let waited=0;
    const check=()=>{
      this._topOutTimer=null;
      if(!this.alive){ this._topOutPending=false; return; }
      waited+=wait;
      if(this._checkTopOut()&&(waited>=1200||!this._isSettlingAnims())){
        this._topOutPending=false;
        this._triggerGameOver();
        return;
      }
      this._topOutTimer=setTimeout(check,wait);
    };
    this._topOutTimer=setTimeout(check,wait);
  }

  _spawnPair(){
    const pair=this.nextQueue.shift();
    this.nextQueue.push(this._makePair());
    // ゲームオーバー判定: スポーン位置(rows 0-1, col2)が埋まっている場合
    if(this._checkTopOut()){
      // 連鎖中はぷよが消え、落ちきるまで判定しない（連鎖終了時に判定する）
      if(this._inChain) return false;
      this._triggerGameOver();
      return false;
    }
    this.current={pivotR:1,pivotC:2,rotation:0,colors:pair};
    this.gravityMs=0;this.dropping=false;
    // スポーンアニメーション用にコールバック発火
    if(typeof _puyoOnSpawn==='function') _puyoOnSpawn(this.current);
    this._emitBoard();
    return true;
  }

  // ゲームオーバー処理
  _triggerGameOver(){
    if(!this.alive) return;
    this.alive=false;
    this.current=null;
    this.dropping=false;
    if(typeof _puyoOnGameOver==='function') _puyoOnGameOver(this.board);
    if(!isOfflineSolo){socket.emit('game_over',{totalAttackSent:this.totalAttackSent,totalGarbageReceived:0,pieceCount:this.pieceCount,elapsedMs:performance.now()-this.startTime});_enterSpectateOnDeath();}
  }

  // Ghost: lowest valid pivot row
  getGhostRow(){
    if(!this.current||this.dropping)return this.current?this.current.pivotR:0;
    let gr=this.current.pivotR;
    while(this._isValid(gr+1,this.current.pivotC,this.current.rotation)) gr++;
    return gr;
  }
}

// ─── Pop/Fall callback hooks (set by renderer) ───
let _puyoOnPop = null;
let _puyoOnFall = null;
let _puyoOnLock = null;
let _puyoOnSpawn = null;
let _puyoOnGameOver = null;
let _puyoAnimsBusy = null;
let _puyoOnHardDrop = null;
let _puyoOnLockTimer = null;

// ===========================
// ===== PUYO RENDERER (PIXI) =====
// ===========================
// 設計方針: スプライトをフレームごとに生成しない。
//   - _makePuyoGfx() で Graphics を1度だけ描画してRenderTextureにベイク
//   - テクスチャをキャッシュ (_texCache) して再利用
//   - PIXI.Sprite (軽量) でセルを配置し、表示/非表示を切り替え

class PuyoRenderer {
  constructor(app, players, game){
    this.app=app; this.game=game; this.players=players;
    this.W=app.renderer.width/(app.renderer.resolution||1);
    this.H=app.renderer.height/(app.renderer.resolution||1);
    this.isMobile=this.W<600;

    this.opPuyoData={};
    for(const p of players){
      if(p.id!==myId) {
        // playerModes（サーバーが game_start で必ず埋める）→ _gameMode → botType の順で判定する。
        // p.isBot だけで判定すると puyo bot を tetris と誤認し、
        // ぷよ側が puyo bot の盤面を 20x10 の tetris 盤として構築してしまう。
        const mode = (playerModes && playerModes[p.id]) || p._gameMode
          || ((p.botType === 'puyo' || p.botType === 'puyo_old') ? 'puyo' : 'tetris');
        console.log(`[PuyoRenderer] Player ${p.name} (${p.id}) mode: ${mode}`);
        this.opPuyoData[p.id]={
          board:null,current:null,nextQueue:[],ojamaQueue:0,name:p.name,chain:0,
          _isTetrisBoard: (mode==='tetris')
        };
      }
    }

    this.root=new PIXI.Container();
    app.stage.addChild(this.root);

    this._is1v1=Object.keys(this.opPuyoData).length===1;
    // クイックプレイでは自盤面を中央に置き、相手盤面は背景へ散らす（テトリスQPと同じ体験）
    const _qp=typeof quickPlayMode!=='undefined'&&!!quickPlayMode;
    this._qpWorld=_qp;
    if(_qp) this._is1v1=false;
    // 両盤面(自+相手)が収まるスケールを計算
    const targetW=this._is1v1?PUYO_COLS*PUYO_CELL*2+80:PUYO_COLS*PUYO_CELL*2+80;
    const scByW=this.W/(targetW+40);
    const scByH=this.H/(12*PUYO_CELL+60);
    const sc=Math.min(scByW,scByH,this.isMobile?1.2:1.4)*0.8;
    this._sc=sc;
    const cell=Math.floor(PUYO_CELL*sc);
    this._cell=cell;
    const bW=PUYO_COLS*cell, bH=12*cell;
    this._bW=bW; this._bH=bH;

    if(_qp){
      // QP: 自盤面を中央に。相手は後で背景へ散らすので仮位置のみ。
      this._myBX=Math.floor((this.W-bW)/2);
      this._opBX=Math.floor(this.W*0.72);
    } else if(this._is1v1){
      // 1v1: 両盤面を均等配置、より大きく
      const gap=Math.floor(80*sc);
      this._myBX=Math.floor((this.W-bW*2-gap)/2);
      this._opBX=this._myBX+bW+gap;
    } else {
      this._myBX=Math.floor(this.W*0.25-bW/2);
      this._opBX=this._myBX+bW+Math.floor(20*sc);
    }
    this._myBY=Math.floor((this.H-bH)/2);
    this._opBY=this._myBY;
    // HUD / 星・湯気が参照する共通エイリアス（GameRenderer と同じフィールド名）
    this.mainBX=this._myBX; this.mainBY=this._myBY;
    this.mainBW=bW; this.mainBH=bH; this._uiScale=sc;

    // ─── テクスチャキャッシュ: color(0-6) × size → PIXI.Texture ───
    this._texCache=new Map();

    this._buildBg();
    if(_qp) qpBgStarsInit(this);   // 背景の星・湯気レイヤ（背景塗りより上・盤面より下）
    this._buildMyBoardSprites();
    this._buildOpBoardSprites();
    this._buildParticleLayer();

    this._particles=[];
    this._fallAnims=[];
    this._shakePower=0;
    this._rotAnim=null; // 回転アニメ {angle, targetAngle, progress}
    this._hdTrails=[]; // ハードドロップ残像
    this._squashAnims=[]; // 着地スクワッシュ
    this._gameOverAnims=[]; // ゲームオーバーアニメ
    this._comboTxt=null; // コンボテキスト
    this._comboTimer=0;
    this._lockGlowActive=false;
    this._lockGlowStart=0;
    this._sinkOffset=0;

    _puyoOnPop=(cells,chain,comboCount)=>this._onPop(cells,chain,comboCount);
    _puyoOnFall=(moves)=>this._onFall(moves);
    _puyoOnLock=(positions)=>this._onLock(positions);
    _puyoOnSpawn=(cur)=>this._onSpawn(cur);
    _puyoOnGameOver=(board)=>this._onGameOver(board);
    _puyoAnimsBusy=()=>this._fallAnims.length>0;
    _puyoOnHardDrop=(pc,fr,tr,col,rot)=>this._onHardDrop(pc,fr,tr,col,rot);
    _puyoOnLockTimer=(active)=>{
      this._lockGlowActive=active;
      if(active) this._lockGlowStart=performance.now();
    };
  }

  // ─── テクスチャキャッシュ ───
  _getPuyoTex(color, size){
    const key=`${color}_${size}`;
    if(this._texCache.has(key)) return this._texCache.get(key);

    const g=new PIXI.Graphics();
    const r=size*0.42;
    // Shadow
    g.beginFill(0x000000,0.2); g.drawCircle(size*0.07,size*0.07,r); g.endFill();
    // Body
    g.beginFill(PUYO_COLOR_HEX[color]||0x888888); g.drawCircle(0,0,r); g.endFill();
    // Dark hemisphere
    g.beginFill(PUYO_COLOR_DARK[color]||0x444444,0.5); g.drawCircle(0,r*0.18,r*0.88); g.endFill();
    // Highlight
    g.beginFill(0xffffff,0.5); g.drawCircle(-r*0.3,-r*0.32,r*0.36); g.endFill();
    g.beginFill(0xffffff,0.22); g.drawCircle(r*0.2,-r*0.36,r*0.17); g.endFill();
    g.lineStyle(1.5,0xffffff,0.6); g.drawCircle(0,0,r); g.lineStyle(0);
    const tex=this.app.renderer.generateTexture(g, PIXI.SCALE_MODES.LINEAR, 1,
      new PIXI.Rectangle(-size/2,-size/2,size,size));
    g.destroy();
    this._texCache.set(key, tex);
    return tex;
  }

  _buildBg(){
    const bg=new PIXI.Graphics();
    bg.beginFill(0x030712,0.97); bg.drawRect(0,0,this.W,this.H); bg.endFill();
    this.root.addChild(bg);
  }

  // ─── 自盤面: Sprite配列を事前確保、毎フレームは texture/visible のみ更新 ───
  _buildMyBoardSprites(){
    const{_myBX:bx,_myBY:by,_cell:cell,_bW:bW,_bH:bH,_sc:sc}=this;
    this._myBoardCont=new PIXI.Container();
    this._myBoardCont.x=bx; this._myBoardCont.y=by;
    this.root.addChild(this._myBoardCont);

    // Board bg
    const bg=new PIXI.Graphics();
    bg.beginFill(0x030912,0.97); bg.drawRect(0,0,bW,bH); bg.endFill();
    bg.lineStyle(1,0x00f5ff,0.12);
    for(let r=1;r<12;r++){bg.moveTo(0,r*cell);bg.lineTo(bW,r*cell);}
    for(let c=1;c<PUYO_COLS;c++){bg.moveTo(c*cell,0);bg.lineTo(c*cell,bH);}
    bg.lineStyle(2,0x00f5ff,0.5); bg.drawRect(0,0,bW,bH);
    this._myBoardCont.addChild(bg);

    // ─ セルスプライト: 12行×6列 ─
    this._cellSp=[];
    for(let r=0;r<12;r++){
      this._cellSp[r]=[];
      for(let c=0;c<PUYO_COLS;c++){
        const sp=new PIXI.Sprite(PIXI.Texture.EMPTY);
        sp.anchor.set(0.5);
        sp.x=c*cell+cell/2; sp.y=r*cell+cell/2;
        sp.visible=false;
        this._myBoardCont.addChild(sp);
        this._cellSp[r][c]=sp;
      }
    }

    // ─ Ghost (Graphics, clear毎フレーム) ─
    this._ghostGfx=new PIXI.Graphics();
    this._myBoardCont.addChild(this._ghostGfx);

    // ─ カレントペア: Sprite×2 ─
    this._curSp=[new PIXI.Sprite(PIXI.Texture.EMPTY), new PIXI.Sprite(PIXI.Texture.EMPTY)];
    this._curSp.forEach(sp=>{sp.anchor.set(0.5);sp.visible=false;this._myBoardCont.addChild(sp);});

    // ─ ネクスト: Sprite×6 (3ペア×2) ─
    this._nextSp=[];
    const nqX=bW+8*sc;
    for(let i=0;i<3;i++){
      const nCell=Math.floor(cell*(i===0?0.7:0.52));
      const ox=nqX+nCell/2;
      const oy=i*(nCell*2.2+5*sc);
      for(let j=0;j<2;j++){
        const sp=new PIXI.Sprite(PIXI.Texture.EMPTY);
        sp.anchor.set(0.5);
        sp.x=ox; sp.y=oy+nCell*(j===0?0.6:1.55);
        sp.alpha=i===0?1:0.6;
        sp.visible=false;
        this._myBoardCont.addChild(sp);
        this._nextSp.push({sp,nCell,i,j});
      }
    }

    // ─ おじゃまGfx ─
    this._ojamaGfx=new PIXI.Graphics();
    this._ojamaGfx.y=-cell*0.55;
    this._myBoardCont.addChild(this._ojamaGfx);

    // ─ 連鎖テキスト ─
    this._chainTxt=new PIXI.Text('',new PIXI.TextStyle({
      fontFamily:'Orbitron,sans-serif',fontSize:Math.floor(22*sc),fill:0xffff00,
      stroke:0x000000,strokeThickness:4,dropShadow:true,dropShadowColor:0xff8800,dropShadowBlur:6
    }));
    this._chainTxt.anchor.set(0.5); this._chainTxt.x=bW/2; this._chainTxt.y=bH/2; this._chainTxt.alpha=0;
    this._myBoardCont.addChild(this._chainTxt);
    this._chainTxtShow=false; this._chainTxtTimer=0;

    // ─ おじゃまカウントテキスト ─
    this._ojamaCountTxt=new PIXI.Text('',new PIXI.TextStyle({
      fontFamily:'Orbitron,sans-serif',fontSize:Math.floor(11*sc),fill:0xff6b6b,fontStyle:'bold'
    }));
    this._ojamaCountTxt.anchor.set(0.5); this._ojamaCountTxt.x=bW/2; this._ojamaCountTxt.y=-Math.floor(14*sc);
    this._myBoardCont.addChild(this._ojamaCountTxt);

    // ─ ゴミゲージ用Gfx ─
    this._myGarbageGfx = new PIXI.Graphics();
    this._myGarbageGfx.x = bW + Math.floor(2 * sc);
    this._myBoardCont.addChild(this._myGarbageGfx);

    // ─ ピンチ炎演出用Gfx ─
    this._fireGfx = new PIXI.Graphics();
    this._myBoardCont.addChild(this._fireGfx);

    // ─ 火花レイヤー ─
    this._sparkLayer = new PIXI.Container();
    this._myBoardCont.addChild(this._sparkLayer);
    this._sparks = [];

    // ─ YOUラベル ─
    const youTxt=new PIXI.Text('YOU',new PIXI.TextStyle({
      fontFamily:'Orbitron,sans-serif',fontSize:Math.floor(11*sc),fill:0x00f5ff,letterSpacing:2
    }));
    youTxt.y=-Math.floor(26*sc);
    this._myBoardCont.addChild(youTxt);

    // ─ コンボテキスト ─
    this._comboTxt=new PIXI.Text('',new PIXI.TextStyle({
      fontFamily:'Orbitron,sans-serif',fontSize:Math.floor(28*sc),fill:0xff9900,
      stroke:0x000000,strokeThickness:5,dropShadow:true,dropShadowColor:0xff4400,dropShadowBlur:8,fontWeight:'900'
    }));
    this._comboTxt.anchor.set(0.5); this._comboTxt.x=bW/2; this._comboTxt.y=bH*0.3; this._comboTxt.alpha=0;
    this._myBoardCont.addChild(this._comboTxt);

    // ─ スコアテキスト ─
    this._scoreTxt=new PIXI.Text('0',new PIXI.TextStyle({
      fontFamily:'Orbitron,sans-serif',fontSize:Math.floor(16*sc),fill:0xffffff,
      stroke:0x000000,strokeThickness:3
    }));
    this._scoreTxt.anchor.set(0.5,0);
    this._scoreTxt.x=bW/2; this._scoreTxt.y=bH+Math.floor(6*sc);
    this._myBoardCont.addChild(this._scoreTxt);

    // ─ 経過時間 ─
    this._elapsedTxt=new PIXI.Text('0:00',new PIXI.TextStyle({
      fontFamily:'Share Tech Mono',fontSize:Math.floor(11*sc),fill:0x888888,letterSpacing:2
    }));
    this._elapsedTxt.x=bW+4; this._elapsedTxt.y=-Math.floor(26*sc);
    this._myBoardCont.addChild(this._elapsedTxt);

    // ─ ゴミゲージ (テトリスと同じ) ─
    this._myGarbageGfx=new PIXI.Graphics();
    this._myGarbageGfx.x=bW+Math.floor(4*sc);
    this._myBoardCont.addChild(this._myGarbageGfx);

    // ─ ゲームオーバーライン表示(row1,col2に×マーク) ─
    const goMark=new PIXI.Graphics();
    const goX=2*cell+cell/2, goY=0*cell+cell/2; // row1(index0表示)のcol2
    goMark.lineStyle(2,0xff0000,0.7);
    const mm=cell*0.3;
    goMark.moveTo(goX-mm,goY-mm);goMark.lineTo(goX+mm,goY+mm);
    goMark.moveTo(goX+mm,goY-mm);goMark.lineTo(goX-mm,goY+mm);
    goMark.lineStyle(1.5,0xff0000,0.3); goMark.drawCircle(goX,goY,cell*0.38);
    this._myBoardCont.addChild(goMark);
  }

  // ─── 相手盤面: Spriteプール ───
  _buildOpBoardSprites(){
    const{_sc:sc,_cell:cell}=this;
    const baseCell=Math.floor(cell*(this._is1v1?1:0.48));
    let ox=this._opBX;

    for(const pid in this.opPuyoData){
      const d=this.opPuyoData[pid];
      // Tetris board (10 cols) gets smaller cells to fit same slot width as Puyo (6 cols)
      const opCell=d._isTetrisBoard?Math.floor(6*baseCell/10):baseCell;
      const cont=new PIXI.Container(); cont.x=ox; cont.y=this._opBY;
      this.root.addChild(cont);

      // 背景
      const bg=new PIXI.Graphics();
      const actualCols = d._isTetrisBoard ? 10 : PUYO_COLS;
      // Tetris board: 20 visible rows with smaller cells to fit the same height as 12 Puyo rows
      const boardRows = d._isTetrisBoard ? 20 : 12;
      const opBW_actual = actualCols * opCell;
      const opBH = boardRows * opCell;

      bg.beginFill(0x030912,0.95); bg.drawRect(0,0,opBW_actual,opBH); bg.endFill();
      bg.lineStyle(this._is1v1?2:1,0x00f5ff,this._is1v1?0.5:0.3);
      bg.drawRect(0,0,opBW_actual,opBH);
      if(this._is1v1){
        bg.lineStyle(0.5,0x00f5ff,0.1);
        for(let r2=1;r2<boardRows;r2++){bg.moveTo(0,r2*opCell);bg.lineTo(opBW_actual,r2*opCell);}
        for(let c2=1;c2<actualCols;c2++){bg.moveTo(c2*opCell,0);bg.lineTo(c2*opCell,opBH);}
      }
      cont.addChild(bg);

      // セルスプライトプール
      const cellRows=boardRows;
      const cellSp=[];
      for(let r=0;r<cellRows;r++){
        cellSp[r]=[];
        for(let c=0;c<actualCols;c++){
          const sp=new PIXI.Sprite(PIXI.Texture.EMPTY);
          sp.anchor.set(0.5); sp.visible=false;
          sp.x=c*opCell+opCell/2; sp.y=r*opCell+opCell/2;
          cont.addChild(sp);
          cellSp[r][c]=sp;
        }
      }
      // テトリス描画用Graphics (テトリス相手のみ)
      let tetrisGfx=null;
      if(d._isTetrisBoard){
        tetrisGfx=new PIXI.Graphics();
        cont.addChild(tetrisGfx);
      }

      // カレントペアスプライト×2
      const curSp=[new PIXI.Sprite(PIXI.Texture.EMPTY),new PIXI.Sprite(PIXI.Texture.EMPTY)];
      curSp.forEach(sp=>{sp.anchor.set(0.5);sp.visible=false;cont.addChild(sp);});

      // 名前テキスト
      const nameTxt=new PIXI.Text((d.name||'').toUpperCase().substring(0,8),new PIXI.TextStyle({
        fontFamily:'Orbitron,sans-serif',fontSize:Math.floor(10*sc*(this._is1v1?1:0.75)),fill:0x00f5ff
      }));
      nameTxt.anchor.set(0.5); nameTxt.x=opBW_actual/2; nameTxt.y=-Math.floor(14*sc);
      cont.addChild(nameTxt);

      // 連鎖テキスト
      const chainTxt=new PIXI.Text('',new PIXI.TextStyle({
        fontFamily:'Orbitron,sans-serif',fontSize:Math.floor(16*sc*(this._is1v1?1:0.6)),fill:0xffff00,
        stroke:0x000000,strokeThickness:3
      }));
    chainTxt.anchor.set(0.5); chainTxt.x=opBW_actual/2; chainTxt.y=opBH/2+Math.floor(4*sc); chainTxt.alpha=0;
      cont.addChild(chainTxt);

      // コンボテキスト
      const comboTxt=new PIXI.Text('',new PIXI.TextStyle({
        fontFamily:'Orbitron,sans-serif',fontSize:Math.floor(14*sc*(this._is1v1?1:0.6)),fill:0xff8800,
        stroke:0x000000,strokeThickness:3
      }));
      comboTxt.anchor.set(0.5); comboTxt.x=opBW_actual/2; comboTxt.y=opBH/2-Math.floor(6*sc); comboTxt.alpha=0;
      cont.addChild(comboTxt);

      // おじゃまゲージ (Graphics)
      const gaugeGfx=new PIXI.Graphics(); gaugeGfx.x=-Math.floor(8*sc);
      cont.addChild(gaugeGfx);

      d._cont=cont; d._cellSp=cellSp; d._curSp=curSp;
      d._tetrisGfx=tetrisGfx; d._chainTxt=chainTxt; d._comboTxt=comboTxt; d._gaugeGfx=gaugeGfx;
      d._cell=opCell; d._bW=opBW_actual; d._bH=opBH;
      ox+=opBW_actual+Math.floor(this._is1v1?0:10*sc);
    }
  }

  _buildParticleLayer(){
    this._particleLayer=new PIXI.Container();
    this.root.addChild(this._particleLayer);
    this._opFallAnims=[];
  }

  // ─── 毎フレーム描画: テクスチャ差し替えのみ、生成なし ───
  drawAll(){
    this._drawMyBoard();
    this._drawOpBoards();
  }

  _drawMyBoard(){
    const{_cell:cell}=this;
    const game=this.game; if(!game)return;

    // ─ ピンチ炎演出 (noise-based: 枠外から勢いよく噴射) — プール済みADDスプライト ─
    let highest=PUYO_ROWS;
    for(let r=2;r<PUYO_ROWS;r++){
      if(game.board[r].some(c=>c!==0)){ highest=r; break; }
    }
    if(highest<=5){
      if(!this._fireSpPool)this._fireSpPool=[];
      if(!this._fireSps)this._fireSps=[];
      if(!this._fireTex)this._fireTex=fxTexture('glow');
      const now=performance.now();
      const p=this._sc;
      const bW=this._bW, bH=this._bH;
      const intensity=Math.max(0,1-((highest-1)/4));
      const edgePoints=[
        {x:0,y:0,dx:1,dy:1},{x:bW,y:0,dx:-1,dy:1},
        {x:0,y:bH,dx:1,dy:-1},{x:bW,y:bH,dx:-1,dy:-1}
      ];
      let _fi=0;
      const _put=(x,y,sz,col,a)=>{
        let sp;
        if(_fi<this._fireSps.length)sp=this._fireSps[_fi];
        else{sp=this._fireSpPool.pop()||new PIXI.Sprite(this._fireTex);sp.anchor.set(0.5);sp.blendMode=PIXI.BLEND_MODES.ADD;this._myBoardCont.addChild(sp);this._fireSps.push(sp);}
        _fi++;
        sp.x=x;sp.y=y;sp.width=sz*2;sp.height=sz*2;sp.tint=col;sp.alpha=Math.max(0,Math.min(1,a));sp.visible=true;
      };
      // 四隅からの噴射 (large, shooting outward)
      for(const ep of edgePoints){
        for(let i=0;i<8;i++){
          const noise=Math.sin(now*0.009+i*1.9+ep.x)*0.4+Math.sin(now*0.015+i*2.7+ep.y)*0.3;
          const spread=30+noise*35;
          const outward=20+spread*0.5*intensity;
          const ox=ep.dx*outward+(Math.random()-0.5)*16*p;
          const oy=ep.dy*outward+(Math.random()-0.5)*16*p;
          const sz=(10+Math.sin(now*0.018+i*3.7)*6+noise*10)*p*Math.min(1,intensity+0.3);
          const alpha=0.3+noise*0.25+intensity*0.3;
          _put(ep.x+ox,ep.y+oy,sz*2.0,0xff3300,alpha*0.55);
          _put(ep.x+ox*0.6,ep.y+oy*0.6,sz*1.1,0xffaa00,alpha*0.9);
        }
      }
      // 側面からの炎 (left/right)
      for(let side=0;side<2;side++){
        const sx=side===0?-10:bW+10;
        for(let i=0;i<6;i++){
          const t=now*0.014+i*2.3;
          const sy=bH*(0.15+Math.sin(t)*0.35+Math.sin(t*1.9)*0.2);
          const noise=Math.sin(t+i*0.7)*0.5+0.5;
          const sz=(8+noise*14)*p*intensity;
          const dx=(side===0?-1:1)*(8+noise*25)*p*intensity;
          const dy=(Math.random()-0.5)*14*p;
          _put(sx+dx,sy+dy,sz*1.6,0xff8800,0.45*intensity);
        }
      }
      for(let i=_fi;i<this._fireSps.length;i++)this._fireSps[i].visible=false;
    } else if(this._fireSps){
      for(const _fsp of this._fireSps)_fsp.visible=false;
    }

    // ─ セルスプライト更新（テクスチャ差分のみ反映） ─
    for(let r=0;r<12;r++){
      for(let c=0;c<PUYO_COLS;c++){
        const color=game.board[r+2]?.[c]??0;
        const sp=this._cellSp[r][c];
        if(color===0||(this._fallAnimCells&&this._fallAnimCells.has(`${r+2},${c}`))){
          if(sp.visible)sp.visible=false;
        } else {
          const tex=this._getPuyoTex(color,cell);
          if(sp.texture!==tex)sp.texture=tex;
          if(!sp.visible)sp.visible=true;
          sp.scale.set(1);
        }
      }
    }

    // ─ ゴースト（シグネチャ差分ゲート） ─
    const _gSig=game.current&&!game.dropping?`${game.current.pivotC}|${game.current.pivotR}|${game.current.rotation}|${game.current.colors.join('')}|${game.getGhostRow()}`:'';
    if(_gSig!==this._ghostSig){
    this._ghostSig=_gSig;
    this._ghostGfx.clear();
    if(game.current&&!game.dropping){
      const ghostR=game.getGhostRow();
      if(ghostR>game.current.pivotR){
        const[drs,dcs]=PUYO_SAT[game.current.rotation];
        const gsr=ghostR+drs, gsc=game.current.pivotC+dcs;
        const c0=PUYO_COLOR_HEX[game.current.colors[0]];
        const c1=PUYO_COLOR_HEX[game.current.colors[1]];
        this._ghostGfx.lineStyle(2.5,c0,0.7);
        this._ghostGfx.beginFill(c0,0.25);
        this._ghostGfx.drawCircle(game.current.pivotC*cell+cell/2,(ghostR-2)*cell+cell/2,cell*0.4);
        this._ghostGfx.endFill();
        if(gsr>=2){
          this._ghostGfx.lineStyle(2.5,c1,0.7);
          this._ghostGfx.beginFill(c1,0.25);
          this._ghostGfx.drawCircle(gsc*cell+cell/2,(gsr-2)*cell+cell/2,cell*0.4);
          this._ghostGfx.endFill();
        }
        this._ghostGfx.lineStyle(0);
      }
    }
    }

    // ─ カレントペア ─
    if(game.current&&!game.dropping){
      const cur=game.current;
      const[sr,sc2]=game._satPos();
      const s0=this._curSp[0];
      const s1=this._curSp[1];

      // 回転アニメーション計算
      let rotDeg = cur.rotation * 90;
      if(this._rotAnim){
        this._rotAnim.progress = Math.min(this._rotAnim.progress + 0.2, 1);
        rotDeg = this._rotAnim.start + (this._rotAnim.target - this._rotAnim.start) * (1 - Math.pow(1-this._rotAnim.progress, 3));
        if(this._rotAnim.progress >= 1) this._rotAnim = null;
      }
      const rad = rotDeg * Math.PI / 180;

      if(cur.pivotR>=2){
        s0.texture=this._getPuyoTex(cur.colors[0],cell);
        s0.x=cur.pivotC*cell+cell/2; s0.y=(cur.pivotR-2)*cell+cell/2;
        s0.visible=true; s0.scale.set(1);
      } else { s0.visible=false; }

      if(sr>=1){
        s1.texture=this._getPuyoTex(cur.colors[1],cell);
        // Pivot中心の相対座標で回転を表現
        const dist = cell;
        s1.x = s0.x + Math.sin(rad) * dist;
        s1.y = s0.y - Math.cos(rad) * dist;
        s1.visible=true; s1.scale.set(1);
      } else { s1.visible=false; }
    } else {
      this._curSp.forEach(s=>s.visible=false);
    }

    // ─ ロックタイマー発光: 単にぷよの色を明るく ─
    if(this._lockGlowActive&&game.current&&!game.dropping){
      const now=performance.now();
      const elapsed=now-(this._lockGlowStart||now);
      const progress=Math.min(elapsed/500,1);
      this._curSp.forEach(sp=>{
        if(sp.visible){ sp.scale.set(1); sp.alpha=0.6+0.4*(1-progress); }
      });
    }

    // ─ ネキスト ─
    if(game.nextQueue){
      let idx=0;
      for(let i=0;i<3;i++){
        const pair=game.nextQueue[i];
        for(let j=0;j<2;j++){
          const{sp,nCell}=this._nextSp[idx++];
          if(pair){
            sp.texture=this._getPuyoTex(pair[1-j],nCell);
            sp.visible=true;
          } else { sp.visible=false; }
        }
      }
    }

    // ─ おじゃまインジケーター ─
    this._ojamaGfx.clear();
    const now2=performance.now();
    let oWaiting=0, oReady=0;
    for(const v of game.ojamaQueue){
      if(now2-(v.time||0)>=1000) oReady+=v.amount;
      else oWaiting+=v.amount;
    }
    const oTotal=oWaiting+oReady;
    this._ojamaCountTxt.text=oTotal>0?`▼${oTotal}`:'';
    if(oTotal>0){
      const oCell=cell*0.38;
      for(let i=0;i<Math.min(oTotal,PUYO_COLS*2);i++){
        const ox3=(i%PUYO_COLS)*cell+cell/2;
        const oy3=Math.floor(i/PUYO_COLS)*(-oCell*1.15)-oCell/2;
        this._ojamaGfx.beginFill(0x888888,0.85);
        this._ojamaGfx.drawCircle(ox3,oy3,oCell/2);
        this._ojamaGfx.endFill();
      }
    }

    // ─ ゴミゲージ（上から溜まり、1秒で黄色→赤）─
    if(this._myGarbageGfx){
      this._myGarbageGfx.clear();
      const gW=Math.floor(6*this._sc);
      const gH=this._bH;
      // ゲージ背景
      this._myGarbageGfx.lineStyle(1,0x444444,0.4);
      this._myGarbageGfx.drawRect(0,0,gW,gH);
      this._myGarbageGfx.lineStyle(0);
      if(oTotal>0){
        const ratio=Math.min(oTotal/30,1);
        const gh=gH*ratio;
        // Total gauge bar from top (y=0) downward
        this._myGarbageGfx.beginFill(0x444466,0.4);
        this._myGarbageGfx.drawRect(0,0,gW,gh);
        this._myGarbageGfx.endFill();
        // Waiting portion (yellow, top part)
        if(oWaiting>0){
          const wH=gH*Math.min(oWaiting/30,1);
          const blink2=oWaiting>=10?(0.5+0.5*Math.sin(now2*0.015)):1;
          this._myGarbageGfx.beginFill(0xffbe0b,0.85*blink2);
          this._myGarbageGfx.drawRect(0,0,gW,wH);
          this._myGarbageGfx.endFill();
        }
        // Ready portion (red, bottom part)
        if(oReady>0){
          const rH=gH*Math.min(oReady/30,1);
          this._myGarbageGfx.beginFill(0xff006e,0.9);
          this._myGarbageGfx.drawRect(0,gh-rH,gW,rH);
          this._myGarbageGfx.endFill();
        }
      }
    }
  }

  _drawOpBoards(){
    for(const pid in this.opPuyoData){
      const d=this.opPuyoData[pid];
      if(!d._cellSp)continue;
      const cell=d._cell;
      const board=d.board;

      if(d._isTetrisBoard){
        if(d.dead){ d._tetrisGfx&&d._tetrisGfx.clear(); continue; }
        // ── 差分描画: 盤面/現在ピースが変わったフレームのみ再描画 ──
        const _cpT=d.currentPiece;
        const _psT=_cpT?(_cpT.x+'|'+Math.round(_cpT.y)+'|'+(((_cpT.rotation||0)%4)+4)%4+'|'+_cpT.type):'';
        const _chgT=!d._sigInitT||board!==d._sigBT||_psT!==d._sigPT;
        if(_chgT){
        d._sigInitT=true;d._sigBT=board;d._sigPT=_psT;
        // テトリス盤面の描画 (全可視行 20行、10列)
        const displayRows=20;
        for(let r2=0;r2<displayRows;r2++)for(let c2=0;c2<10;c2++){const sp2=d._cellSp[r2]&&d._cellSp[r2][c2];if(sp2)sp2.visible=false;}
        d._curSp.forEach(s=>s.visible=false);
        if(d._tetrisGfx){
          d._tetrisGfx.clear();
          const totalRows=board?board.length:0;
          // Show visible rows (skip hidden rows = 3)
          const HIDDEN_R=3;
          const boardStart=totalRows>HIDDEN_R?HIDDEN_R:0;
          // ブロック描画
          for(let r=0;r<displayRows&&boardStart+r<totalRows;r++){
            for(let c=0;c<10;c++){
              const tetR=boardStart+r;
              const block=(board&&board[tetR])?board[tetR][c]:0;
              if(!block){
                if(bombMode&&board&&board[tetR]&&board[tetR].some(cell=>cell==='G')){
                  const x=c*cell,y=r*cell;
                  d._tetrisGfx.beginFill(0xff4400,0.4);
                  d._tetrisGfx.drawRect(x+1,y+1,cell-3,cell-3);
                  d._tetrisGfx.endFill();
                  d._tetrisGfx.beginFill(0xffaa00,0.6);
                  const ins=Math.floor(cell*0.22);
                  d._tetrisGfx.drawRect(x+ins,y+ins,cell-2*ins-1,cell-2*ins-1);
                  d._tetrisGfx.endFill();
                  d._tetrisGfx.beginFill(0xffffff,0.5);
                  d._tetrisGfx.drawRect(x+cell/2-1,y+cell/2-1,3,3);
                  d._tetrisGfx.endFill();
                  d._tetrisGfx.lineStyle(1,0xff6600,0.5);
                  d._tetrisGfx.drawRect(x+1,y+1,cell-3,cell-3);
                  d._tetrisGfx.lineStyle(0);
                }
                continue;
              }
              const x=c*cell, y=r*cell, s=cell-1;
              const color=(typeof block==='number'&&block>=1&&block<=10)?([0xcc2266,0xbb2277,0xaa2288,0x992299,0x8822aa,0x772299,0x6633aa,0x5544bb,0x4433cc,0x3322dd][block-1]):(block==='G'?0x445566:(PIECE_COLORS[block]||0x334455));
              d._tetrisGfx.beginFill(color,1);
              d._tetrisGfx.drawRect(x+1,y+1,s-1,s-1);
              d._tetrisGfx.endFill();
              d._tetrisGfx.beginFill(0xffffff,0.35);
              d._tetrisGfx.drawRect(x+1,y+1,s-1,3);
              d._tetrisGfx.drawRect(x+1,y+1,3,s-1);
              d._tetrisGfx.endFill();
              d._tetrisGfx.beginFill(0x000000,0.4);
              d._tetrisGfx.drawRect(x+1,y+s-2,s-1,2);
              d._tetrisGfx.drawRect(x+s-2,y+1,2,s-1);
              d._tetrisGfx.endFill();
            }
          }
          // ゴースト + 現在ミノ
          const cp=d.currentPiece;
          if(cp&&cp.type&&PIECE_SHAPES[cp.type]){
            const shape=PIECE_SHAPES[cp.type][((cp.rotation%4)+4)%4];
            if(shape){
              // ゴースト
              let gy=cp.y;
              ghostLoop:
              while(true){
                for(let gr=0;gr<shape.length;gr++)for(let gc=0;gc<shape[gr].length;gc++){
                  if(!shape[gr][gc])continue;
                  const ny=gy+gr+1, nx=cp.x+gc;
                  if(nx<0||nx>=10||ny>=totalRows)break ghostLoop;
                  if(ny>=0&&board&&board[ny]&&board[ny][nx])break ghostLoop;
                }
                gy++;
              }
              if(gy!==cp.y){
                const gColor=PIECE_COLORS[cp.type]||0xffffff;
                for(let gr=0;gr<shape.length;gr++)for(let gc=0;gc<shape[gr].length;gc++){
                  if(!shape[gr][gc])continue;
                  const visR=gy+gr-boardStart;
                  if(visR<0||visR>=displayRows)continue;
                  const gx=(cp.x+gc)*cell, gy2=visR*cell, s2=cell-1;
                  d._tetrisGfx.lineStyle(0);
                  d._tetrisGfx.beginFill(gColor,0.22);
                  d._tetrisGfx.drawRect(gx+1,gy2+1,s2-1,s2-1);
                  d._tetrisGfx.endFill();
                  d._tetrisGfx.lineStyle(Math.max(1,cell*0.08),gColor,0.90);
                  d._tetrisGfx.drawRect(gx+1,gy2+1,s2-1,s2-1);
                  d._tetrisGfx.lineStyle(0);
                }
              }
              // 現在ミノ
              const color=PIECE_COLORS[cp.type]||0x334455;
              for(let gr=0;gr<shape.length;gr++)for(let gc=0;gc<shape[gr].length;gc++){
                if(!shape[gr][gc])continue;
                const visR=cp.y+gr-boardStart;
                if(visR<0||visR>=displayRows)continue;
                const px=(Math.round(cp.x)+gc)*cell, py=visR*cell, s=cell-1;
                const alpha=(cp.y+gr)<0?0.5:1;
                d._tetrisGfx.beginFill(color,alpha);
                d._tetrisGfx.drawRect(px+1,py+1,s-1,s-1);
                d._tetrisGfx.endFill();
                d._tetrisGfx.beginFill(0xffffff,alpha*0.35);
                d._tetrisGfx.drawRect(px+1,py+1,s-1,3);
                d._tetrisGfx.drawRect(px+1,py+1,3,s-1);
                d._tetrisGfx.endFill();
                d._tetrisGfx.beginFill(0x000000,alpha*0.4);
                d._tetrisGfx.drawRect(px+1,py+s-2,s-1,2);
                d._tetrisGfx.drawRect(px+s-2,py+1,2,s-1);
                d._tetrisGfx.endFill();
              }
            }
          }
        }
        } // 差分ゲート終端
        // Puyo opponent chain/combo display
      if(d._isPuyo){
        if(!d._puyoInfoTxt){
          d._puyoInfoTxt=new PIXI.Text('',{fontFamily:'Orbitron,sans-serif',fontSize:Math.floor(11*cell),fill:0xffff00,stroke:0x000000,strokeThickness:3,fontWeight:'900'});
          d._puyoInfoTxt.anchor.set(0.5,1);
          d._puyoInfoTxt.x=d._bW/2; d._puyoInfoTxt.y=-Math.floor(6*cell);
          d.cont.addChild(d._puyoInfoTxt);
        }
        let info='';
        if(d._puyoChain&&d._puyoChain>=2) info+=`${d._puyoChain}連鎖`;
        if(d._puyoCombo&&d._puyoCombo>=1) info+=(info?' ':'')+`${d._puyoCombo}COMBO`;
        d._puyoInfoTxt.text=info;
      }
      // テトリス対戦相手のゴミゲージ（差分ゲート）
      if(d._gaugeGfx){
        const _gSig=(d.ojamaQueue||0)+'|'+(d._bH||0);
        if(d._gaugeSig!==_gSig){
        d._gaugeSig=_gSig;
        d._gaugeGfx.clear();
        const oq=d.ojamaQueue||0;
        const gW=Math.floor(6*this._sc);
        const gH=d._bH;
        d._gaugeGfx.lineStyle(1,0x444444,0.3);
        d._gaugeGfx.drawRect(0,0,gW,gH);
        d._gaugeGfx.lineStyle(0);
        if(oq>0){
          const ratio=Math.min(oq/30,1);
          const gh=gH*ratio;
          d._gaugeGfx.beginFill(0x444466,0.4);
          d._gaugeGfx.drawRect(0,0,gW,gh);
          d._gaugeGfx.endFill();
          const col=oq>=20?0xff006e:(oq>=10?0xffbe0b:0xff6b6b);
          d._gaugeGfx.beginFill(col,0.8);
          d._gaugeGfx.drawRect(0,0,gW,gh);
          d._gaugeGfx.endFill();
        }
        }
      }
    } else {
      // ぷよぷよ盤面の描画（シグネチャ差分ゲート）
        const _curSig=d.current?`${d.current.pivotC}|${d.current.pivotR}|${d.current.satC}|${d.current.satR}|${d.current.colors.join('')}`:'';
        const _chgP=!d._sigInitP||board!==d._sigBP||_curSig!==d._sigPP;
        if(_chgP){
        d._sigInitP=true;d._sigBP=board;d._sigPP=_curSig;
        for(let r=0;r<12;r++){
          for(let c=0;c<PUYO_COLS;c++){
            const color=board?board[r+2]?.[c]??0:0;
            const sp=d._cellSp[r][c];
            if(color===0){ if(sp.visible)sp.visible=false; }
            else if(d._fallAnimCells&&d._fallAnimCells.has(r+2+','+c)){ if(sp.visible)sp.visible=false; }
            else { const tex=this._getPuyoTex(color,cell); if(sp.texture!==tex)sp.texture=tex; if(!sp.visible)sp.visible=true; sp.scale.set(1); }
          }
        }
        // カレントペア
        const cur=d.current;
        const cs=d._curSp;
        if(cur){
          if(cur.pivotR>=2){
            cs[0].texture=this._getPuyoTex(cur.colors[0],cell);
            cs[0].x=cur.pivotC*cell+cell/2; cs[0].y=(cur.pivotR-2)*cell+cell/2;
            cs[0].visible=true;
          } else cs[0].visible=false;
          if(cur.satR>=2){
            cs[1].texture=this._getPuyoTex(cur.colors[1],cell);
            cs[1].x=cur.satC*cell+cell/2; cs[1].y=(cur.satR-2)*cell+cell/2;
            cs[1].visible=true;
          } else cs[1].visible=false;
        } else { cs.forEach(s=>s.visible=false); }
        } // 差分ゲート終端
      }

      // おじゃまゲージ (上から降りる)（差分ゲート）
      if(d._gaugeGfx){
        const _gSig=(d.ojamaQueue||0)+'|'+(d._bH||0);
        if(d._gaugeSig!==_gSig){
        d._gaugeSig=_gSig;
        d._gaugeGfx.clear();
        const oq=d.ojamaQueue||0;
        const gW=Math.floor(6*this._sc);
        const gH=d._bH;
        d._gaugeGfx.lineStyle(1,0x444444,0.3);
        d._gaugeGfx.drawRect(0,0,gW,gH);
        d._gaugeGfx.lineStyle(0);
        if(oq>0){
          const ratio=Math.min(oq/30,1);
          const gh=gH*ratio;
          d._gaugeGfx.beginFill(0x444466,0.4);
          d._gaugeGfx.drawRect(0,0,gW,gh);
          d._gaugeGfx.endFill();
          const col=oq>=20?0xff006e:(oq>=10?0xffbe0b:0xff6b6b);
          d._gaugeGfx.beginFill(col,0.8);
          d._gaugeGfx.drawRect(0,0,gW,gh);
          d._gaugeGfx.endFill();
        }
        }
      }
      // 連鎖テキストフェード
      if(d._chainTxt&&d._chainTxt.alpha>0) d._chainTxt.alpha*=0.93;
      // コンボテキストフェード
      if(d._comboTxt&&d._comboTxt.alpha>0) d._comboTxt.alpha*=0.93;
    }
  }

  // 注: onOpponentPuyoUpdate の実体は下쪽(13878付近)にのみ定義しています。
  // 同名のメソッドを2つ定義すると後者が優先され前者は死にコードになるため、ここでは定義しません。

  // 注: onOpponentUpdate の実体も下쪽(14265付近)にのみ定義しています。

  // ─── エフェクト ───
  _onHardDrop(pivotC, fromR, toR, colors, rotation){
    const{_myBX:bx,_myBY:by,_cell:cell}=this;
    const[dr,dc]=PUYO_SAT[rotation??0];
    // 残像を3つ生成
    for(let i=1;i<=3;i++){
      const trailR=toR-i*1.5;
      if(trailR<fromR) break;
      const alpha=0.25-i*0.07;
      const sc=1-i*0.06;
      const t0=new PIXI.Sprite(this._getPuyoTex(colors[0],cell));
      t0.anchor.set(0.5); t0.alpha=alpha; t0.scale.set(sc);
      t0.x=bx+pivotC*cell+cell/2; t0.y=by+Math.max(0,trailR-1)*cell+cell/2;
      this._particleLayer.addChild(t0);
      this._particles.push({gfx:t0,vx:0,vy:0,life:12,maxLife:12,isTrail:true});
      const satR=trailR+dr, satC=pivotC+dc;
      if(satR>=1&&satC>=0&&satC<PUYO_COLS){
        const t1=new PIXI.Sprite(this._getPuyoTex(colors[1],cell));
        t1.anchor.set(0.5); t1.alpha=alpha; t1.scale.set(sc);
        t1.x=bx+satC*cell+cell/2; t1.y=by+Math.max(0,satR-1)*cell+cell/2;
        this._particleLayer.addChild(t1);
        this._particles.push({gfx:t1,vx:0,vy:0,life:12,maxLife:12,isTrail:true});
      }
    }
  }

  _onSpawn(cur){
    // スポーンアニメーションは無し（即座に表示）
  }

  // 落下アニメが終わったセルを盤面スプライトの非表示状態から戻す。
  // 同じセルに別の落下アニメが残っているなら、まだ戻さない（=二重描画・宙浮き防止）。
  _releaseFallCell(a){
    if(!a||a.animCell==null||!this._fallAnimCells)return;
    const stillFalling=this._fallAnims.some(o=>o!==a&&o.animCell===a.animCell);
    if(!stillFalling)this._fallAnimCells.delete(a.animCell);
  }

  _onFall(moves){
    const{_myBX:bx,_myBY:by,_cell:cell}=this;
    const hasOjama=moves.some(m=>m.isOjama||m.color===6);
    if(hasOjama){
      this._sinkOffset=Math.max(this._sinkOffset||0,6*this._sc);
    }
    if(!this._fallAnimCells) this._fallAnimCells=new Set();
    for(const{fromR,toR,c,color,isOjama}of moves){
      if(toR<2)continue;
      const toY=by+(toR-2)*cell+cell/2;
      const x=bx+c*cell+cell/2;
      // 先に「要不要」的 bail を受けてからキー登録する。
      // 先に add すると anim を作れなかったセルが永久に非表示になる。
      const oj=isOjama||color===6;
      const fromY=Math.min(by+(fromR-2)*cell+cell/2, toY-cell*0.5);
      if(fromY>=toY)continue;
      // 落ち先は盤面スプライトを隠し、落下スプライトだけを見せる（二重描画防止）
      this._fallAnimCells.add(`${toR},${c}`);
      if(oj){
        const tex=this._getPuyoTex(color,cell);
        const sp=new PIXI.Sprite(tex);
        sp.anchor.set(0.5); sp.x=x; sp.y=fromY;
        const shadow=new PIXI.Graphics();
        shadow.beginFill(0x000000,0.25);
        shadow.drawEllipse(0,0,cell*0.3,cell*0.1);
        shadow.endFill();
        shadow.x=x; shadow.y=fromY;
        this._particleLayer.addChild(shadow);
        this._particleLayer.addChild(sp);
        this._fallAnims.push({
          sp,fromY,toY,progress:0,
          isOjama:true,shadow,
          startDelay:Math.random()*0.15,
          animCell:`${toR},${c}`
        });
      } else {
        const tex=this._getPuyoTex(color,cell);
        const sp=new PIXI.Sprite(tex);
        sp.anchor.set(0.5); sp.x=x; sp.y=fromY;
        this._particleLayer.addChild(sp);
        this._fallAnims.push({sp,fromY,toY,progress:0,isOjama:false,animCell:`${toR},${c}`});
      }
    }
  }

  _onGameOver(board){
    const{_myBX:bx,_myBY:by,_cell:cell}=this;
    // 盤面のぷよをバラバラに飛ばす
    for(let r=2;r<PUYO_ROWS;r++){
      for(let c=0;c<PUYO_COLS;c++){
        const color=board[r]?.[c]; if(!color)continue;
        const px=bx+c*cell+cell/2, py=by+(r-2)*cell+cell/2;
        const sp=new PIXI.Sprite(this._getPuyoTex(color,cell));
        sp.anchor.set(0.5); sp.x=px; sp.y=py;
        const angle=Math.random()*Math.PI*2;
        const speed=2+Math.random()*5;
        this._particleLayer.addChild(sp);
        const delay=Math.floor(Math.random()*20);
        this._gameOverAnims.push({
          sp, vx:Math.cos(angle)*speed, vy:Math.sin(angle)*speed-3,
          life:90, maxLife:90, delay,
          rot:(Math.random()-0.5)*0.25
        });
      }
    }
    // 枠のシェイク→崩壊
    this._shakePower=15;
    // ボードを崩落させる
    this._gameOverAnims.push({
      gfx:this._myBoardCont,isBoardFall:true,
      origY:this._myBoardCont.y,
      vy:0,life:120
    });
    // ゲームオーバーテキスト
    const goTxt=new PIXI.Text('GAME OVER',new PIXI.TextStyle({
      fontFamily:'Orbitron,sans-serif',fontSize:Math.floor(28*this._sc),fill:0xff006e,
      stroke:0x000000,strokeThickness:6,dropShadow:true,dropShadowColor:0xff0000,dropShadowBlur:12,fontWeight:'900'
    }));
    goTxt.anchor.set(0.5);
    goTxt.x=this.W/2; goTxt.y=this.H/2;
    goTxt.alpha=0; goTxt.scale.set(0.2);
    this._particleLayer.addChild(goTxt);
    this._gameOverAnims.push({gfx:goTxt,isText:true,timer:0,maxTimer:80});
  }

  // 相手盤面のfall animation（bot / 人間どちらの盤面にも使う）
  // 到着先のセルは描画側 (_drawOpBoards) で隠し、落下スプライトだけを見せる
  onOpponentPuyoFall(pid, moves){
    this._onOpFall(pid, moves);
  }

  _onOpFall(pid, moves){
    const d=this.opPuyoData[pid]; if(!d||!d._cont)return;
    if(!Array.isArray(moves))return;
    const cell=d._cell;
    if(!d._fallAnimCells)d._fallAnimCells=new Set();
    for(const{fromR,toR,c,color}of moves){
      if(toR<1)continue;
      const fromY=(Math.max(fromR,1)-1)*cell+cell/2;
      const toY=(toR-1)*cell+cell/2;
      const x=c*cell+cell/2;
      if(fromY>=toY)continue;
      const tex=this._getPuyoTex(color,cell);
      const sp=new PIXI.Sprite(tex);
      sp.anchor.set(0.5); sp.x=x; sp.y=fromY;
      d._cont.addChild(sp);
      const key=toR+','+c;
      d._fallAnimCells.add(key);
      this._opFallAnims.push({sp,fromY,toY,progress:0,cont:d._cont,pid,key});
    }
  }

  // 相手盤面のpop animation
  _onOpPop(pid, cells, chain){
    const d=this.opPuyoData[pid]; if(!d||!d._cont)return;
    const cell=d._cell;
    for(const[r,c]of cells){
      if(r<2)continue;
      const px=c*cell+cell/2, py=(r-2)*cell+cell/2;
      const color=d.board?.[r]?.[c];
      const col=PUYO_COLOR_HEX[color??0]??0xffffff;
      for(let i=0;i<5;i++){
        const angle=(i/5)*Math.PI*2;
        const speed=18+Math.random()*10;
        const g=new PIXI.Graphics();
        g.beginFill(col,0.8); g.drawCircle(0,0,3+Math.random()*2); g.endFill();
        g.x=px; g.y=py;
        d._cont.addChild(g);
        this._particles.push({gfx:g,vx:Math.cos(angle)*speed/60,vy:Math.sin(angle)*speed/60,life:30,maxLife:30,cont:d._cont});
      }
    }
    if(chain>=2&&d._chainTxt){
      d._chainTxt.text=`${chain}連鎖!`; d._chainTxt.alpha=1;
      d._chainTxt.scale.set(0.5);
      if(!d._chainAnim) d._chainAnim={timer:0,show:true};
      else { d._chainAnim.timer=0; d._chainAnim.show=true; }
    }
  }

  _onLock(positions){
    const{_cell:cell}=this;
    // 設置時に盤面を少し沈める
    this._sinkOffset=Math.max(this._sinkOffset||0,4*this._sc);
    // 着地した行の列をスクワッシュアニメに登録
    for(const[r,c]of positions){
      if(r<2)continue;
      // セルスプライトにスクワッシュを適用
      const sp=this._cellSp[r-2]?.[c];
      if(sp) this._squashAnims.push({sp,timer:0,maxTime:20,col:c,row:r-2});
      // 白フラッシュ
      const flash=new PIXI.Graphics();
      const{_myBX:bx,_myBY:by}=this;
      flash.beginFill(0xffffff,0.6); flash.drawCircle(0,0,cell*0.46); flash.endFill();
      flash.x=bx+c*cell+cell/2; flash.y=by+(r-2)*cell+cell/2;
      this._particleLayer.addChild(flash);
      this._particles.push({gfx:flash,vx:0,vy:0,life:10,maxLife:10});
    }
  }

  _onPop(cells, chain, comboCount){
    const{_myBX:bx,_myBY:by,_cell:cell}=this;
    // 消えるセルへ飛んできている落下アニメはここで打ち切る。
    // 残しておくと「もう存在しないセルにぷよが着地して宙に浮く」症状になる。
    {
      const dead=new Set(cells.map(([r,c])=>`${r},${c}`));
      if(dead.size){
        this._fallAnims=this._fallAnims.filter(a=>{
          if(a.animCell==null||!dead.has(a.animCell))return true;
          try{a.shadow&&a.shadow.parent&&a.shadow.parent.removeChild(a.shadow);a.shadow&&a.shadow.destroy();}catch(e){}
          try{a.sp&&a.sp.parent&&a.sp.parent.removeChild(a.sp);a.sp&&a.sp.destroy({texture:false});}catch(e){}
          if(this._fallAnimCells){
            // 同じセルに他のアニメが残っていれば保持，否则このキーはここで解放
            if(!this._fallAnims.some(o=>o!==a&&o.animCell===a.animCell))this._fallAnimCells.delete(a.animCell);
          }
          return false;
        });
      }
    }
    // ─ パーティクル: 膨らんで消えるぷよ ─
    for(const[r,c]of cells){
      if(r<2)continue;
      const px=bx+c*cell+cell/2, py=by+(r-2)*cell+cell/2;
      const color=PUYO_COLOR_HEX[this.game?.board?.[r]?.[c]??0]??0xffffff;
      const darkColor=PUYO_COLOR_DARK[this.game?.board?.[r]?.[c]??0]??0x444444;
      // メインぷよ(膨らんで消える) — プール済みグロースプライト
      if(!this._fxPool)this._fxPool=[];
      const puyoGfx=fxPoolAcquire(this._fxPool,'glow',this._particleLayer,color);
      puyoGfx.x=px; puyoGfx.y=py;
      const _popBase=(cell*0.84)/40; // テクスチャ直径40px基準
      puyoGfx.scale.set(_popBase);
      this._particles.push({gfx:puyoGfx,_fxSp:true,_baseScale:_popBase,vx:0,vy:0,life:16,maxLife:16,isPuyoPop:true,popPhase:0});
      // 飛び散る小粒
      for(let i=0;i<8;i++){
        const angle=(i/8)*Math.PI*2+Math.random()*0.4;
        const speed=20+Math.random()*22;
        const g=fxPoolAcquire(this._fxPool,'circle',this._particleLayer,color);
        const _shBase=(2*(3+Math.random()*3))/40;
        g.width=40*_shBase;g.height=40*_shBase;g.alpha=0.9;
        g.x=px; g.y=py;
        this._particles.push({gfx:g,_fxSp:true,_baseScale:_shBase,vx:Math.cos(angle)*speed/60,vy:Math.sin(angle)*speed/60-0.8,life:45,maxLife:45,isShard:true});
      }
      // リング — プール済みリングテクスチャスプライト
      const ring=fxPoolAcquire(this._fxPool,'ring',this._particleLayer,0xffffff);
      ring.x=px; ring.y=py;
      const _ringBase=8/40;
      ring.scale.set(_ringBase);
      this._particles.push({gfx:ring,_fxSp:true,_baseScale:_ringBase,vx:0,vy:0,life:22,maxLife:22,isRing:true});
    }
    // ─ 連鎖テキスト (2連鎖目から) ─
    if(chain>=2){
      this._chainTxt.text=`${chain} 連鎖!!`;
      this._chainTxt.alpha=1; this._chainTxt.scale.set(0.4); this._chainTxtTimer=0; this._chainTxtShow=true;
    }
    // ─ コンボテキスト（連続消去回数）─
    if(this._comboTxt&&comboCount>=2){
      this._comboTxt.text=`${comboCount} COMBO!`;
      this._comboTxt.alpha=1; this._comboTxt.scale.set(0.3);
      this._comboTimer=0;
    }
    // ─ 画面揺れ ─
    this._shakePower=Math.min(chain*1.5,10)*this._sc;
  }

  onOpponentPuyoUpdate(id, data){
    if(!this.opPuyoData[id]){
      this.opPuyoData[id]={board:null,current:null,nextQueue:[],ojamaQueue:0,name:id,_chainAnim:null,_isTetrisBoard:false};
    }
    const d=this.opPuyoData[id];
    // Fix wrong initialization — rebuild as Puyo if needed
    if(d._isTetrisBoard){
      d._isTetrisBoard=false;
      if(d._cont){ try{this.root.removeChild(d._cont); d._cont.destroy({children:true});}catch(e){} }
      delete d._cont; delete d._cellSp; delete d._curSp; delete d._tetrisGfx; delete d._chainTxt; delete d._gaugeGfx;
      this._buildSingleOpBoard(id, d);
    }
    const prevBoard=d.board;
    if(data.board!==undefined) d.board=data.board;
    if(data.current!==undefined) d.current=data.current;
    if(data.nextQueue!==undefined) d.nextQueue=data.nextQueue;
    if(data.ojamaQueue!==undefined) d.ojamaQueue=data.ojamaQueue;
    // 相手のfall animation (ボード変化から推定)
    if(prevBoard&&data.board&&d._cont){
      const cell=d._cell;
      for(let c=0;c<6;c++){
        // 列ごとに上から下にスキャンしてfallを検出
        for(let r=2;r<14;r++){
          if(prevBoard[r]&&prevBoard[r][c]!==0&&data.board[r]&&data.board[r][c]===0){
            // 消えた: pop effect
            const px=c*cell+cell/2, py=(r-2)*cell+cell/2;
            const col=PUYO_COLOR_HEX[prevBoard[r][c]]??0xffffff;
            const g=new PIXI.Graphics();
            g.beginFill(col,0.9); g.drawCircle(0,0,cell*0.35); g.endFill();
            g.x=px; g.y=py;
            d._cont.addChild(g);
            this._particles.push({gfx:g,vx:0,vy:0,life:12,maxLife:12,isRing:true,cont:d._cont});
          }
        }
      }
    }
    if(data.chain!==undefined&&data.chain>1&&d._chainTxt){
      d._chainTxt.text=`${data.chain}連鎖!`; d._chainTxt.alpha=1;
      d._chainTxt.scale.set(0.5);
      if(!d._chainAnim) d._chainAnim={timer:0,show:true};
      else { d._chainAnim.timer=0; d._chainAnim.show=true; }
    }
    if(data.comboCount!==undefined&&data.comboCount>=2&&d._comboTxt){
      d._comboTxt.text=`${data.comboCount}COMBO`; d._comboTxt.alpha=1;
      d._comboTxt.scale.set(0.5);
      if(!d._comboAnim) d._comboAnim={timer:0,show:true};
      else { d._comboAnim.timer=0; d._comboAnim.show=true; }
    }
  }

  update(dt){
    // 自分の落下アニメーション (ojama: linear fast fall, normal: cubic)
    const _cell=this._cell;
    const _layer=this._particleLayer;
    this._fallAnims=this._fallAnims.filter(a=>{
      if(a.isOjama&&a.startDelay!==undefined){
        a.startDelay-=1/60;
        if(a.startDelay>0)return true;
      }
      if(a.isOjama){
        a.progress=Math.min(a.progress+0.028,1);
        const t=a.progress;
        // Linear fall — speed constant, immediately visible
        a.sp.y=a.fromY+(a.toY-a.fromY)*t;
        if(a.shadow){
          const shadowDist=(a.toY-a.sp.y)/(a.toY-a.fromY);
          const shadowAlpha=Math.max(0,(1-shadowDist)*0.3);
          a.shadow.alpha=shadowAlpha;
          a.shadow.scale.set(0.5+(1-shadowDist)*0.8);
          a.shadow.y=a.sp.y+_cell*0.5;
        }
        if(t>0.93){
          const sq=(t-0.93)/0.07;
          a.sp.scale.x=1+sq*0.35;
          a.sp.scale.y=1-sq*0.28;
        }
        if(t>=1){
          try{a.shadow&&_layer.removeChild(a.shadow)&&a.shadow.destroy();}catch(e){}
          try{_layer.removeChild(a.sp); a.sp.destroy({texture:false});}catch(e){}
          this._releaseFallCell(a);
          return false;
        }
      } else {
        const speed=a.isSpawn?0.10:0.14;
        a.progress=Math.min(a.progress+speed,1);
        const t=a.progress;
        const eased=1-Math.pow(1-t,3);
        a.sp.y=a.fromY+(a.toY-a.fromY)*eased;
        if(!a.isSpawn&&t>0.88){
          const sq=(t-0.88)/0.12;
          a.sp.scale.x=1+sq*0.25;
          a.sp.scale.y=1-sq*0.2;
        }
        if(t>=1){
          try{_layer.removeChild(a.sp); a.sp.destroy({texture:false});}catch(e){}
          this._releaseFallCell(a);
          return false;
        }
      }
      return true;
    });

    // 相手の落下アニメーション
    this._opFallAnims=this._opFallAnims.filter(a=>{
      a.progress=Math.min(a.progress+0.12,1);
      const t=a.progress;
      const eased=1-Math.pow(1-t,3);
      a.sp.y=a.fromY+(a.toY-a.fromY)*eased;
      if(t>0.88){
        const sq=(t-0.88)/0.12;
        a.sp.scale.x=1+sq*0.22;
        a.sp.scale.y=1-sq*0.18;
      }
      if(t>=1){
        try{a.cont.removeChild(a.sp); a.sp.destroy({texture:false});}catch(e){}
        if(a.pid!=null&&a.key!=null){
          const dd=this.opPuyoData[a.pid];
          if(dd&&dd._fallAnimCells){
            // 同じセルが別の落下アニメでまだ飛っている場合は隠したままにする。
            // 自分自身も配列に残っているので o!==a で除外しないと永久に非表示になる。
            if(!this._opFallAnims.some(o=>o!==a&&o.pid===a.pid&&o.key===a.key)) dd._fallAnimCells.delete(a.key);
          }
        }
        return false;
      }
      return true;
    });

    // パーティクル
    // 同時数キャップ（超過時は古い粒から解放）
    if(this._particles.length>240){
      const ex=this._particles.splice(0,this._particles.length-240);
      for(const p of ex){
        if(p._fxSp&&this._fxPool){fxPoolRelease(this._fxPool,p.gfx);}
        else{try{p.gfx.destroy();}catch(e){}}
      }
    }
    this._particles=this._particles.filter(p=>{
      p.life--;
      const ratio=p.life/p.maxLife;
      const _bs=p._baseScale||1; // スプライト化した粒はテクスチャ基準サイズをbaseScaleで合わせる
      if(p.isRing){
        p.gfx.scale.set(_bs*(1+(1-ratio)*4.5));
        p.gfx.alpha=ratio*0.8;
      } else if(p.isPuyoPop){
        // ぷよが膨らんで消える
        const sc=1+Math.sin((1-ratio)*Math.PI)*0.5;
        p.gfx.scale.set(_bs*sc);
        p.gfx.alpha=ratio*ratio;
      } else if(p.isShard){
        p.gfx.x+=p.vx; p.gfx.y+=p.vy; p.vy+=0.22;
        p.gfx.alpha=ratio*0.9;
        p.gfx.rotation+=0.15;
        p.gfx.scale.set(_bs*(0.4+ratio*0.6));
      } else if(p.isTrail){
        p.gfx.alpha*=0.82;
      } else {
        p.gfx.x+=p.vx; p.gfx.y+=p.vy; p.vy+=0.28;
        p.gfx.alpha=ratio*0.85;
        p.gfx.scale.set(_bs*(0.3+ratio*0.7));
      }
      if(p.life<=0||p.gfx.alpha<0.01){
        const cont=p.cont||this._particleLayer;
        if(p._fxSp&&this._fxPool){if(!this._fxPool)this._fxPool=[];fxPoolRelease(this._fxPool,p.gfx);}
        else{try{cont.removeChild(p.gfx); p.gfx.destroy();}catch(e){}}
        return false;
      }
      return true;
    });

    // 自分の連鎖テキストアニメ
    if(this._chainTxtShow){
      this._chainTxtTimer++;
      const t=this._chainTxtTimer;
      if(t<8)       this._chainTxt.scale.set(0.5+t*0.09);
      else if(t<25) this._chainTxt.scale.set(Math.max(1,1.3-t*0.012));
      else if(t<55) this._chainTxt.alpha=1-(t-25)/30;
      else          { this._chainTxt.alpha=0; this._chainTxtShow=false; }
    }

    // スクワッシュアニメ（着地後のぷよっとした変形）
    this._squashAnims=this._squashAnims.filter(a=>{
      a.timer++;
      const t=a.timer/a.maxTime;
      if(t<0.45){
        // 潰れ: 横に広がり縦に縮む
        const sq=Math.sin(t/0.45*Math.PI)*0.45;
        a.sp.scale.x=1+sq; a.sp.scale.y=1-sq*0.6;
      } else {
        // 戻り (overdamped spring)
        const r=(t-0.45)/0.55;
        const os=Math.sin(r*Math.PI)*0.12*(1-r);
        a.sp.scale.x=1+os; a.sp.scale.y=1-os*0.5;
      }
      if(a.timer>=a.maxTime){ a.sp.scale.set(1); return false; }
      return true;
    });

    // ゲームオーバーアニメ
    this._gameOverAnims=this._gameOverAnims.filter(a=>{
      if(a.isText){
        a.timer++;
        const t=a.timer;
        if(t<15){ a.gfx.scale.set(0.2+t/15*0.8); a.gfx.alpha=t/15; }
        else if(t<50){ a.gfx.scale.set(1+Math.sin((t-15)/35*Math.PI)*0.1); a.gfx.alpha=1; }
        else { a.gfx.alpha=1-(t-50)/30; }
        return a.timer<a.maxTimer;
      }
      if(a.isTetrisBoard){
        a.gfx.rotation=a.tilt;
        a.vy+=0.1;
        a.gfx.y+=a.vy;
        a.gfx.alpha=Math.max(0,1-a.life/120);
        return --a.life>0;
      }
      if(a.isBoardFall){
        a.vy+=0.08;
        a.gfx.y=a.origY+a.vy;
        a.gfx.alpha=Math.max(0,1-a.life/120);
        return --a.life>0;
      }
      if(a.isAllClear){
        a.timer++;
        const t=a.timer;
        // Spin
        a.gfx.rotation+=0.06;
        // Scale: grow then shrink
        if(t<20) a.gfx.scale.set(0.3+t/20*0.7);
        else a.gfx.scale.set(1-Math.min(1,(t-20)/60)*0.3);
        // Fade out
        a.gfx.alpha=t<20?1:Math.max(0,1-(t-20)/60);
        if(a.bg){
          a.bg.scale.x=a.gfx.scale.x;
          a.bg.scale.y=a.gfx.scale.y;
          a.bg.alpha=a.gfx.alpha;
        }
        if(t>=80){
          try{this._particleLayer.removeChild(a.gfx);a.gfx.destroy();if(a.bg){try{this._particleLayer.removeChild(a.bg);a.bg.destroy();}catch(e){}}}catch(e){}
          return false;
        }
        return true;
      }
      if(a.delay>0){ a.delay--; return true; }
      a.life--;
      const ratio=a.life/a.maxLife;
      a.sp.x+=a.vx; a.sp.y+=a.vy; a.vy+=0.25;
      a.sp.rotation+=a.rot;
      a.sp.alpha=ratio*0.9;
      a.sp.scale.set(0.3+ratio*0.7);
      if(a.life<=0){
        try{this._particleLayer.removeChild(a.sp); a.sp.destroy({texture:false});}catch(e){}
        return false;
      }
      return true;
    });

    // Tetris相手のSink + Piece補間
    for(const pid in this.opPuyoData){
      const d=this.opPuyoData[pid];
      if(!d._isTetrisBoard||!d._cont||d.dead)continue;
      if(d.sinkOffset){
        d.sinkOffset*=0.92;
        if(d.sinkOffset<0.3)d.sinkOffset=0;
        d._cont.y=(this._opBY||0)+d.sinkOffset;
      }
      // Piece Y position smooth interpolation
      if(d.currentPiece&&d._pieceLerpTargetY!==undefined){
        d._pieceLerpY+=(d._pieceLerpTargetY-d._pieceLerpY)*0.25;
        if(Math.abs(d._pieceLerpTargetY-d._pieceLerpY)<0.1)d._pieceLerpY=d._pieceLerpTargetY;
        d.currentPiece.y=Math.round(d._pieceLerpY);
      }
    }

    // コンボテキストアニメ
    if(this._comboTxt&&this._comboTxt.alpha>0){
      this._comboTimer++;
      const t=this._comboTimer;
      if(t<10)      { this._comboTxt.scale.set(0.3+t/10*0.8); this._comboTxt.y=this._bH*0.3-t*1.5; }
      else if(t<35) { this._comboTxt.scale.set(1+Math.sin((t-10)/25*Math.PI)*0.15); }
      else if(t<65) { this._comboTxt.alpha=1-(t-35)/30; }
      else          { this._comboTxt.alpha=0; }
    }
    // スコア更新
    if(this._scoreTxt&&this.game) this._scoreTxt.text=this.game.score.toLocaleString();
    // 経過時間
    if(this._elapsedTxt&&this.game){
      const sec=Math.floor((performance.now()-this.game.startTime)/1000);
      const m=Math.floor(sec/60);const s=sec%60;
      this._elapsedTxt.text=m+':'+(s<10?'0':'')+s;
    }
    // コンボ表示（chain=0時に_comboTxtが消えていたらgameから再表示）
    if(this._comboTxt&&this.game&&this.game.comboCount>=2&&this._comboTxt.alpha===0){
      this._comboTxt.text=`${this.game.comboCount} COMBO!`;
      this._comboTxt.alpha=1;
      this._comboTxt.scale.set(0.3);
      this._comboTxt.y=this._bH*0.3;
      this._comboTimer=0;
    }

    // 相手の連鎖テキストアニメ
    for(const pid in this.opPuyoData){
      const d=this.opPuyoData[pid];
      if(d._chainAnim&&d._chainAnim.show&&d._chainTxt){
        d._chainAnim.timer++;
        const t=d._chainAnim.timer;
        if(t<8)       d._chainTxt.scale.set(0.5+t*0.09);
        else if(t<25) d._chainTxt.scale.set(Math.max(1,1.3-t*0.012));
        else if(t<55) d._chainTxt.alpha=1-(t-25)/30;
        else          { d._chainTxt.alpha=0; d._chainAnim.show=false; }
      }
      if(d._comboAnim&&d._comboAnim.show&&d._comboTxt){
        d._comboAnim.timer++;
        const t=d._comboAnim.timer;
        if(t<8)       d._comboTxt.scale.set(0.5+t*0.09);
        else if(t<25) d._comboTxt.scale.set(Math.max(1,1.3-t*0.012));
        else if(t<55) d._comboTxt.alpha=1-(t-25)/30;
        else          { d._comboTxt.alpha=0; d._comboAnim.show=false; }
      }
    }

    // 盤面沈み込み (設置/おじゃま落下時)
    if(this._sinkOffset>0.3){
      this._sinkOffset*=0.88;
      this._myBoardCont.y=(this._myBY||0)+this._sinkOffset;
    } else if(this._sinkOffset>0){
      this._sinkOffset=0;
      this._myBoardCont.y=this._myBY||0;
    }

    // 画面揺れ
    if(this._shakePower>0.1){
      this._shakePower*=0.82;
      const angle=Math.random()*Math.PI*2;
      this.root.x=Math.cos(angle)*this._shakePower;
      this.root.y=Math.sin(angle)*this._shakePower;
    } else {
      this.root.x=0; this.root.y=0; this._shakePower=0;
    }

    _opRippleUpdateAll(this.opPuyoData,dt);

    // クイックプレイ: 相手盤面を背景へ散らし、星・湯気・HUDを描画する
    if(this._qpWorld){
      if(typeof qpMatchHudSync==='function')qpMatchHudSync();
      this._qpLayoutOpponents(dt);
      if(this._qpBgStarsG)qpBgStarsUpdateFor(this,dt,this);
      if(this._qpSteamTex)qpRiseUpdateFor(this,dt);
    }

    this.drawAll();
  }

  // QP: 生きている相手盤面を「自分のm中心の遠近マッピング」で背景に散らす（GameRenderer流）
  _qpLayoutOpponents(dt){
    if(typeof quickPlayMode==='undefined'||!quickPlayMode)return;
    const _allIds=Object.keys(this.opPuyoData);
    if(!_allIds.length)return;
    const meS=qpPlayerMap&&qpPlayerMap[socket.id];
    const meM=(meS&&meS.m)||0;
    const dispM=typeof qpMyDisplayM==='number'?qpMyDisplayM:meM;
    const ids=_allIds.filter(id=>{
      const st=qpPlayerMap&&qpPlayerMap[id];
      return Math.abs((st?st.m:0)-dispM)<=300;
    });
    const _idSet=new Set(ids);
    for(const id of _allIds){
      if(_idSet.has(id))continue;
      const dd=this.opPuyoData[id];
      if(dd&&dd._cont&&dd._cont.visible)dd._cont.visible=false;
    }
    if(!ids.length)return;
    const bw=this._bW;
    const mainCX=this._myBX+bw/2;
    const center=this._myBY+this._bH/2;
    const laneXFor=(t,opW)=>{
      const leftMax=Math.max(8,mainCX-opW-8);
      const rightMin=Math.min(this.W-8,mainCX+bw+8);
      if(t<0.5){const u=Math.min(1,Math.max(0,t/0.5));return u*Math.max(4,leftMax-4);}
      const u=Math.min(1,Math.max(0,(t-0.5)/0.5));
      const rr=Math.max(4,this.W-8-rightMin);
      return Math.min(this.W-4,rightMin+u*rr);
    };
    // 深さ: ppsが速い相手ほど手前、遅い相手ほど奥（位置が固まらないよう黄金比で分散）
    const depthList=ids.map(id=>({id,pps:(qpPlayerMap&&qpPlayerMap[id]&&qpPlayerMap[id].botPps)||0}))
      .sort((a,b)=>b.pps-a.pps);
    const dn=depthList.length;
    depthList.forEach((e,i)=>{const dd=this.opPuyoData[e.id];if(dd)dd._qpDepth=dn>1?i/(dn-1):0;});

    const visibleEnd=Math.min(ids.length,10);
    ids.forEach((id,i)=>{
      const d=this.opPuyoData[id];
      if(!d||!d._cont)return;
      if(i>=visibleEnd){ if(d._cont.visible)d._cont.visible=false; return; }
      const opW=d._bW||bw, opH=d._bH||this._bH;
      const laneT=(typeof _qpBotLane==='function')?_qpBotLane(id):0.5;
      const st=qpPlayerMap&&qpPlayerMap[id];
      const mm=st?st.m:0;
      const depth=d._qpDepth||0;
      const perM=Math.max(0.01,this.H*0.014)*(0.82+0.36*laneT);
      const stagger=(laneT*2-1)*this.H*0.05;
      let targetY=center-(mm-meM)*perM+stagger-depth*this.H*0.05;
      let targetX=laneXFor(laneT,opW);
      // 画面内に収める（m差で大きく外れてもクリップ）
      targetY=Math.max(8,Math.min(this.H-opH-8,targetY));
      targetX=Math.max(4,Math.min(Math.max(4,this.W-opW-4),targetX));
      // 位置・スケールをフレームレート非依存の指数補間で滑らかに追従
      if(d._qpXCur===undefined||Math.abs(d._qpXCur-targetX)>this.W) d._qpXCur=targetX;
      else d._qpXCur+=(targetX-d._qpXCur)*(1-Math.exp(-dt/120));
      if(d._qpYCur===undefined||Math.abs(d._qpYCur-targetY)>this.H) d._qpYCur=targetY;
      else d._qpYCur+=(targetY-d._qpYCur)*(1-Math.exp(-dt/120));
      const dist=Math.abs(mm-meM);
      const fs=Math.max(0.25,Math.min(1.0,Math.pow(0.95,Math.min(16,dist))*(1-0.45*depth)));
      if(d._qpScaleCur===undefined) d._qpScaleCur=fs;
      else d._qpScaleCur+=(fs-d._qpScaleCur)*(1-Math.exp(-dt/180));
      d._cont.pivot.set(opW/2,opH/2);
      d._cont.x=d._qpXCur+opW/2;
      d._cont.y=d._qpYCur+opH/2+(d.sinkOffset||0);
      d._cont.scale.set(d._qpScaleCur);
      d._cont.alpha=1-0.4*depth;
      d._cont.visible=true;
    });
  }

  onGameOver(){}

  // ─── Tetris opponent updates (cross-mode: Tetris player viewed in Puyo mode) ───
  _buildSingleOpBoard(pid, d){
    const{_sc:sc,_cell:cell}=this;
    // Tetris board (10 cols) gets smaller cells to fit same slot width as Puyo (6 cols)
    const baseCell=Math.floor(cell*(this._is1v1?1:0.48));
    const opCell=d._isTetrisBoard?Math.floor(6*baseCell/10):baseCell;
    // Find next x position
    let ox=this._opBX;
    for(const pid2 in this.opPuyoData){
      const d2=this.opPuyoData[pid2];
      if(d2._cont) ox+=d2._bW+Math.floor(this._is1v1?0:10*sc);
    }
    const cont=new PIXI.Container(); cont.x=ox; cont.y=this._opBY;
    this.root.addChild(cont);
    const actualCols = d._isTetrisBoard ? 10 : PUYO_COLS;
    // Tetris board: show all 20 visible rows by using smaller cells to fit the same height as 12 Puyo rows
    const tetrisDisplayRows = d._isTetrisBoard ? 20 : 12;
    const opBW_actual = actualCols * opCell;
    const opBH = tetrisDisplayRows * opCell;
    // 背景
    const bg=new PIXI.Graphics();
    bg.beginFill(0x030912,0.95); bg.drawRect(0,0,opBW_actual,opBH); bg.endFill();
    bg.lineStyle(this._is1v1?2:1,0x00f5ff,this._is1v1?0.5:0.3);
    bg.drawRect(0,0,opBW_actual,opBH);
    if(this._is1v1){
      bg.lineStyle(0.5,0x00f5ff,0.1);
      for(let r2=1;r2<tetrisDisplayRows;r2++){bg.moveTo(0,r2*opCell);bg.lineTo(opBW_actual,r2*opCell);}
      for(let c2=1;c2<actualCols;c2++){bg.moveTo(c2*opCell,0);bg.lineTo(c2*opCell,opBH);}
    }
    cont.addChild(bg);
    // セルスプライト
    const cellSp=[];
    for(let r=0;r<tetrisDisplayRows;r++){
      cellSp[r]=[];
      for(let c=0;c<actualCols;c++){
        const sp=new PIXI.Sprite(PIXI.Texture.EMPTY);
        sp.anchor.set(0.5); sp.visible=false;
        sp.x=c*opCell+opCell/2; sp.y=r*opCell+opCell/2;
        cont.addChild(sp);
        cellSp[r][c]=sp;
      }
    }
    let tetrisGfx=null;
    if(d._isTetrisBoard){
      tetrisGfx=new PIXI.Graphics();
      cont.addChild(tetrisGfx);
    }
    const curSp=[new PIXI.Sprite(PIXI.Texture.EMPTY),new PIXI.Sprite(PIXI.Texture.EMPTY)];
    curSp.forEach(sp=>{sp.anchor.set(0.5);sp.visible=false;cont.addChild(sp);});
    const nameTxt=new PIXI.Text((d.name||'').toUpperCase().substring(0,8),new PIXI.TextStyle({
      fontFamily:'Orbitron,sans-serif',fontSize:Math.floor(10*sc*(this._is1v1?1:0.75)),fill:0x00f5ff
    }));
    nameTxt.anchor.set(0.5); nameTxt.x=opBW_actual/2; nameTxt.y=-Math.floor(16*sc);
    cont.addChild(nameTxt);
    const chainTxt=new PIXI.Text('',new PIXI.TextStyle({
      fontFamily:'Orbitron,sans-serif',fontSize:Math.floor(16*sc*(this._is1v1?1:0.6)),fill:0xffff00,
      stroke:0x000000,strokeThickness:3
    }));
    chainTxt.anchor.set(0.5); chainTxt.x=opBW_actual/2; chainTxt.y=opBH/2; chainTxt.alpha=0;
    cont.addChild(chainTxt);
    const gaugeGfx=new PIXI.Graphics(); gaugeGfx.x=-Math.floor(8*sc);
    cont.addChild(gaugeGfx);
    d._cont=cont; d._cellSp=cellSp; d._curSp=curSp;
    d._tetrisGfx=tetrisGfx; d._chainTxt=chainTxt; d._gaugeGfx=gaugeGfx;
    d._cell=opCell; d._bW=opBW_actual; d._bH=opBH;
  }

  onOpponentUpdate(id, data){
    let d=this.opPuyoData[id];
    if(!d){
      // New opponent: create as Tetris
      this.opPuyoData[id]={
        board:null,current:null,currentPiece:null,nextQueue:[],ojamaQueue:0,name:id,chain:0,
        _isTetrisBoard:true
      };
      d=this.opPuyoData[id];
      this._buildSingleOpBoard(id, d);
    } else if(!d._isTetrisBoard){
      // Was wrongly initialized as Puyo — rebuild as Tetris
      d._isTetrisBoard=true;
      // Destroy old container
      if(d._cont){ try{this.root.removeChild(d._cont); d._cont.destroy({children:true});}catch(e){} }
      delete d._cont; delete d._cellSp; delete d._curSp; delete d._tetrisGfx; delete d._chainTxt; delete d._gaugeGfx;
      this._buildSingleOpBoard(id, d);
    }
    if(data.board!==undefined) d.board=data.board;
    if(data.currentPiece!==undefined){
      if(!d._pieceLerpY)d._pieceLerpY=data.currentPiece.y;
      else d._pieceLerpTargetY=data.currentPiece.y;
      d.currentPiece=data.currentPiece;
    }
    if(data.garbageLines!==undefined){
      d.garbageLines=data.garbageLines;
      d.ojamaQueue=data.garbageLines*2; // テトリスライン→おじゃま個数換算
    }
    if(data.garbageQueue!==undefined){
      d.garbageQueue=data.garbageQueue;
      const totalLines=data.garbageQueue.reduce((s,item)=>s+item.lines,0);
      d.ojamaQueue=totalLines*2;
    }
    // Sink animation on line clear or hard drop
    if(d._isTetrisBoard&&!d.dead){
      const prevPiece=d.currentPiece;
      if(prevPiece&&data.currentPiece&&
         data.currentPiece.y<prevPiece.y-2&&
         data.currentPiece.type!==prevPiece.type){
        if(!d.sinkOffset)d.sinkOffset=0;
        d.sinkOffset=Math.min(d.sinkOffset+7,12);
      }
      if(data.garbageLines&&data.garbageLines>0){
        if(!d.sinkOffset)d.sinkOffset=0;
        d.sinkOffset=Math.max(d.sinkOffset,8);
      }
      if(d.sinkOffset){
        d.sinkOffset*=0.92;
        if(d.sinkOffset<0.3)d.sinkOffset=0;
      }
      if(d._cont) d._cont.y=(this._opBY||0)+(d.sinkOffset||0);
    }
  }

  _getClearRowsCenterY(cleared){
    return this._myBY+this._bH/2;
  }

  // ─── Tetris opponent effects (cross-mode) ───
  triggerOpponentLineClear(id, count, spinType, isB2B, ren, allClear, attack, lockX, lockY){
    const d=this.opPuyoData[id];
    if(!d||!d._cont||!d._isTetrisBoard)return;
    // 6ライン以上の攻撃を送った「瞬間」→ 相手自身の盤面でレンズ波紋
    if((attack||0)>=10){
      const cellLocal=d._bW/getGameCols();
      _opRippleLaunch(d,d._cont,d._bW,d._bH,cellLocal,lockX,lockY);
    }
    if(!d.sinkOffset)d.sinkOffset=0;
    const renScale=Math.min(ren||0,10)/10;
    if(count===1||count===2||count===3){
      d.sinkOffset=Math.max(d.sinkOffset,spinType?12+renScale*4:8+renScale*10);
    }
    if(count>=4||allClear)d.sinkOffset=Math.max(d.sinkOffset,18);
    if(allClear){
      const sc=this._sc||1;
      const txt=new PIXI.Text('ALL CLEAR!',new PIXI.TextStyle({
        fontFamily:'Orbitron,sans-serif',fontSize:Math.floor(64*sc),fill:0xffff88,
        stroke:0x000000,strokeThickness:8,fontWeight:'900',
        dropShadow:true,dropShadowColor:0xffaa00,dropShadowBlur:20
      }));
      txt.anchor.set(0.5);
      txt.x=d._cont.x+d._bW/2;
      txt.y=d._cont.y+d._bH*0.28;
      txt.scale.set(0.3);
      const bg=new PIXI.Graphics();
      bg.beginFill(0x000000,0.6);
      bg.drawRoundedRect(-txt.width/2-20,-txt.height/2-12,txt.width+40,txt.height+24,12);
      bg.endFill();
      bg.scale.set(0.3);
      this._particleLayer.addChild(bg);
      this._particleLayer.addChild(txt);
      this._gameOverAnims.push({gfx:txt,isAllClear:true,timer:0,life:80,bg});
    }
  }

  triggerOpponentSpin(id, spinType){
    // No tilt in Puyo view
  }

  opponentGameOver(id){
    const d=this.opPuyoData[id];
    if(!d||!d._cont)return;
    d.dead=true;

    const goTxt=new PIXI.Text('GAME OVER',new PIXI.TextStyle({
      fontFamily:'Orbitron,sans-serif',fontSize:Math.floor(14*this._sc),fill:0xff006e,
      stroke:0x000000,strokeThickness:4,fontWeight:'900'
    }));
    goTxt.anchor.set(0.5);
    goTxt.x=d._bW/2; goTxt.y=d._bH/2;
    goTxt.alpha=0;
    d._cont.addChild(goTxt);
    if(!this._gameOverAnims)this._gameOverAnims=[];
    this._gameOverAnims.push({gfx:goTxt,isText:true,timer:0,maxTimer:60});

    if(d._isTetrisBoard){
      // Tetris board: tilt slightly and fall straight down
      this._gameOverAnims.push({
        gfx:d._cont,isTetrisBoard:true,
        origX:d._cont.x,origY:d._cont.y,
        tilt:0.08*(Math.random()>0.5?1:-1),
        vy:0,life:120
      });
    } else {
      // Puyo board: scatter effect
      const cell=d._cell;
      const overlay=new PIXI.Graphics();
      overlay.beginFill(0x000000,0.7);
      overlay.drawRect(0,0,d._bW,d._bH);
      overlay.endFill();
      d._cont.addChild(overlay);
      d._cont.addChild(goTxt);
      if(d.board){
        for(let r=1;r<12;r++){
          for(let c=0;c<6;c++){
            const color=d.board[r]?.[c];if(!color)continue;
            const px=c*cell+cell/2, py=(r-1)*cell+cell/2;
            const sp=new PIXI.Sprite(this._getPuyoTex(color,cell));
            sp.anchor.set(0.5); sp.x=px; sp.y=py;
            const angle=Math.random()*Math.PI*2;
            const speed=2+Math.random()*5;
            d._cont.addChild(sp);
            const delay=Math.floor(Math.random()*20);
            this._gameOverAnims.push({
              sp,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed-3,
              life:90,maxLife:90,delay,
              rot:(Math.random()-0.5)*0.25
            });
          }
        }
        setTimeout(()=>{ if(d._cont) d._cont.alpha=0; },500);
      }
    }
  }

  destroy(){
    // テクスチャキャッシュ解放
    for(const tex of this._texCache.values()) tex.destroy(true);
    this._texCache.clear();
    _puyoOnPop=null; _puyoOnFall=null; _puyoOnLock=null; _puyoOnSpawn=null; _puyoOnGameOver=null; _puyoOnHardDrop=null; _puyoOnLockTimer=null;
    try{this.app.stage.removeChild(this.root); this.root.destroy({children:true});}catch(e){}
  }
}

// ─── Fatal error surface ───
// PIXI の ticker リスナ内で例外が投げられると描画ループごと停止し、画面が完全停止になる。
// console を見られない状況でも原因が分かるよう、捕捉した例外を画面overlayへ出す。
(function installErrorSurface(){
  if(window.__puyoErrTrap) return;
  window.__puyoErrTrap=true;
  const seen=new Map();
  const show=(msg,src,line)=>{
    try{
      if(typeof settings!=='undefined'&&(settings.errorBanner==='off'||settings.errorBanner===false)) return;
      const key=msg+'@'+src+':'+line;
      if(seen.has(key)){ (seen.get(key).n)++; return; }
      const el=document.createElement('div');
      el.style.cssText='position:fixed;left:0;right:0;top:0;z-index:99999;background:rgba(120,0,0,.94);'+
        'color:#fff;font:12px/1.35 monospace;padding:6px 8px;border-bottom:2px solid #ff5555;'+
        'white-space:pre-wrap;word-break:break-all;max-height:42vh;overflow:auto';
      el.textContent='RENDERER ERROR ×1  '+msg+'\n  at '+String(src).split('/').pop()+':'+line;
      document.body.appendChild(el);
      seen.set(key,{n:1,el});
    }catch(e){}
  };
  window.addEventListener('error',ev=>{
    const e=ev.error;
    show((e&&(e.stack||e.message))||ev.message||'unknown error',ev.filename,ev.lineno);
  });
  window.addEventListener('unhandledrejection',ev=>{
    const r=ev.reason;
    show('Unhandled rejection: '+((r&&(r.stack||r.message))||r),'promise',0);
  });
})();

// ─── Socket handlers for puyo ───
socket.on('opponent_puyo_fall',(data)=>{
  if(!data)return;
  const{id,moves}=data;
  // Puyo renderer（相手の盤面が落下するアニメーション）
  if(renderer&&renderer.onOpponentPuyoFall) renderer.onOpponentPuyoFall(id, moves);
});

socket.on('opponent_puyo_update',(data)=>{
  const{id,...rest}=data;
  // Puyo renderer
  if(renderer&&renderer.onOpponentPuyoUpdate) renderer.onOpponentPuyoUpdate(id, rest);

  // Tetris renderer: show puyo board in opponent slot
  if(renderer&&renderer.opBoardData&&renderer.opBoardData[id]){
    const d=renderer.opBoardData[id];
    d._isPuyo=true;
    if(rest.board){
      // Convert puyo board (row 0 hidden, rows 1-12) to tetris format
      const puyoVisible=rest.board.slice(1); // 12 rows
      const padRows=Math.max(0,ROWS-12);
      d.board=[
        ...Array.from({length:padRows},()=>Array(PUYO_COLS).fill(0)),
        ...puyoVisible.map(row=>row.map(c=>c===0?0:c===6?'G':['I','O','T','S','Z','J'][c-1]||'I'))
      ];
      d._puyoBoard=rest.board;
    }
    if(rest.current!==undefined){
      d.currentPiece=null; // hide tetris ghost for puyo opponent
      d._puyoCurrent=rest.current; // store puyo current pair for display
    }
    if(rest.ojamaQueue!==undefined){
      const totalOjama=rest.ojamaQueue;
      const lines=Math.ceil(totalOjama/6);
      d.garbageLines=lines;
      d.garbageQueue=[{lines,readyAt:performance.now()+1000}];
    }
    // Store chain/combo for display
    if(rest.chain!==undefined) d._puyoChain=rest.chain;
    if(rest.comboCount!==undefined) d._puyoCombo=rest.comboCount;
  }
});

socket.on('receive_puyo_ojama',({ojama})=>{
  if(puyoGameState&&puyoGameState.alive) puyoGameState.queueOjama(ojama);
});

// ─── initPuyoGame ───
function initPuyoGame(players, bagSeed){
  // Clear stale callbacks from previous renderer to avoid null renderer access
  _puyoOnPop=null; _puyoOnFall=null; _puyoOnLock=null; _puyoOnSpawn=null; _puyoOnGameOver=null; _puyoOnHardDrop=null; _puyoOnLockTimer=null;
  puyoGameState=new PuyoGame(bagSeed);
  // puyotetMode: 火力レートをpuyoPowerMultと同期（クライアントの相殺計算と送信量を一致させる）
  puyoGameState.garbageRate=(roomSettings&&roomSettings.puyoPowerMult!==undefined)?parseFloat(roomSettings.puyoPowerMult)||1.0:1.0;
  const puyoRenderer=new PuyoRenderer(gameApp, players, puyoGameState);
  renderer=puyoRenderer;
  showDpad(false); // Puyo uses swipe, hide dpad
  setupPuyoInput();
  // モバイルON/OFFに関係なくタッチ操作を有効化
  _setupPuyoMobileOnContainer();

  let lastTime=performance.now();
  let lastEmit=0;
  _addGameTicker(()=>{
    const now=performance.now();
    const dt=Math.min(now-lastTime,100); lastTime=now;
    if(puyoGameState&&puyoGameState.alive&&!puyoGameState.dropping) puyoGameState.update(dt);
    if(now-lastEmit>=80){ lastEmit=now; if(puyoGameState) puyoGameState._emitBoard(); }
    puyoRenderer.update(dt);
  });
}

// ─── Puyo mobile touch controls (Swipe based) ───
const _puyoTouchState = {
  active: false,
  startX: 0, startY: 0,
  lastX: 0, lastY: 0,
  moved: false, swipeHandled: false
};

function _setupPuyoMobileOnContainer(){
  const el=document.getElementById('pixi-container');
  if(!el)return;
  el.addEventListener('touchstart',_onPuyoTS,{passive:false});
  el.addEventListener('touchmove',_onPuyoTM,{passive:false});
  el.addEventListener('touchend',_onPuyoTE,{passive:false});
  el.addEventListener('touchcancel',_onPuyoTE,{passive:false});
}

function _onPuyoTS(e){
  if(!puyoGameState || !puyoGameState.alive) return;
  e.preventDefault();
  const t = e.touches[0];
  _puyoTouchState.active = true;
  _puyoTouchState.startX = t.clientX;
  _puyoTouchState.startY = t.clientY;
  _puyoTouchState.lastX = t.clientX;
  _puyoTouchState.lastY = t.clientY;
  _puyoTouchState.moved = false;
  _puyoTouchState.horizHandled = false;
  _puyoTouchState.vertHandled = false;
}

function _onPuyoTM(e){
  if(!_puyoTouchState.active || !puyoGameState || !puyoGameState.alive) return;
  e.preventDefault();
  const t = e.touches[0];
  const totalDX = t.clientX - _puyoTouchState.startX;
  const totalDY = t.clientY - _puyoTouchState.startY;
  const threshold = settings.swipeThreshold || 20;

  // 斜め入力を防ぐため、移動量の大きい軸のみ処理する
  if(Math.abs(totalDX) > Math.abs(totalDY)){
    // 左右スワイプ: 1ジェスチャーにつき1マスだけ
    if(Math.abs(totalDX) > threshold && !_puyoTouchState.horizHandled){
      const dir = totalDX > 0 ? 1 : -1;
      if(puyoGameState.move(dir)){
        _puyoTouchState.horizHandled = true;
        _puyoTouchState.moved = true;
      }
    }
  } else {
    // 下スワイプ (ハードドロップ)
    if(totalDY > threshold * 1.5 && !_puyoTouchState.vertHandled){
      _puyoTouchState.vertHandled = true;
      puyoGameState.hardDrop();
      _puyoTouchState.moved = true;
    }
    // 上スワイプ (回転)
    if(totalDY < -threshold * 1.5 && !_puyoTouchState.vertHandled){
      _puyoTouchState.vertHandled = true;
      puyoGameState.rotate(1);
      _puyoTouchState.moved = true;
    }
  }
}

function _onPuyoTE(e){
  if(!_puyoTouchState.active) return;
  if(!_puyoTouchState.moved && puyoGameState && puyoGameState.alive){
    puyoGameState.rotate(1);
  }
  _puyoTouchState.active = false;
}


function setupPuyoInput(){
  document.addEventListener('keydown',_puyoKey);
  document.addEventListener('keyup',_puyoKeyUp);
  document.addEventListener('visibilitychange',_onBlurReset);
  window.addEventListener('blur',_onBlurReset);
  _puyoDasTimers={};
}
function removePuyoInput(){
  document.removeEventListener('keydown',_puyoKey);
  document.removeEventListener('keyup',_puyoKeyUp);
  document.removeEventListener('visibilitychange',_onBlurReset);
  window.removeEventListener('blur',_onBlurReset);
  Object.values(_puyoDasTimers).forEach(t=>{clearTimeout(t.das);clearInterval(t.arr);});
  _puyoDasTimers={};
}
let _puyoDasTimers={};
function _puyoStartDas(key,action,interval){
  if(_puyoDasTimers[key]){_puyoDasTimers[key].active=false;clearTimeout(_puyoDasTimers[key].das);clearInterval(_puyoDasTimers[key].arr);}
  const dasDelay=settings.dasDelay??170;
  const arrInterval=interval??settings.arrInterval??50;
  // DCD: 直前のDASからの経過時間が短ければ待つ
  const dcdMs=settings.dcdDelay||0;
  const elapsed=performance.now()-(_puyoDasStartAt||0);
  const dcdWait=Math.max(0,dcdMs-elapsed);
  action();
  const entry={active:true,das:null,arr:null};
  entry.das=setTimeout(()=>{
    if(!entry.active)return;
    if(arrInterval===0){
      while(entry.active&&action());
      entry.arr=setInterval(()=>{
        if(!entry.active)return;
        while(entry.active&&action());
      },16);
      return;
    }
    entry.arr=setInterval(()=>{
      if(!entry.active)return;
      action();
    },arrInterval);
  },dasDelay+dcdWait);
  _puyoDasTimers[key]=entry;
  _puyoDasStartAt=performance.now();
}
let _puyoDasStartAt=0;
function _puyoStopDas(key){
  const t=_puyoDasTimers[key];
  if(t){t.active=false;clearTimeout(t.das);clearInterval(t.arr);delete _puyoDasTimers[key];}
}
function _puyoKeyUp(e){
  if(e.code===_kb('left')||e.code===_kb('right'))_puyoStopDas(e.code);
  if(e.code===_kb('rotateCW'))_puyoStopDas('rot');
}
function _puyoKey(e){
  if(!puyoGameState||!puyoGameState.alive)return;
  if(e.repeat)return;
  const ae=document.activeElement;
  if(ae&&(ae.tagName==='INPUT'||ae.tagName==='TEXTAREA'||ae.isContentEditable))return;
  if(_keyCodes().includes(e.code))e.preventDefault();
  if(e.code===_kb('left'))_puyoStartDas(e.code,()=>puyoGameState.move(-1));
  else if(e.code===_kb('right'))_puyoStartDas(e.code,()=>puyoGameState.move(1));
  else if(e.code===_kb('hardDrop'))puyoGameState.hardDrop();
  else if(e.code===_kb('softDrop'))puyoGameState.hardDrop();
  else if(e.code===_kb('rotateCW'))_puyoStartDas('rot',()=>puyoGameState.rotate(1));
  else if(e.code===_kb('rotateCCW'))puyoGameState.rotate(-1);
  else if(e.code===_kb('rotate180'))puyoGameState.rotate180();
}


// ===== ズーム全対策 =====
(function(){
  let lastTap = 0;
  document.addEventListener('touchstart', function(e){
    const now = Date.now();
    if (now - lastTap < 300) e.preventDefault();
    lastTap = now;
  }, { passive: false });

  // ② ピンチズーム防止（2本指touchmove）
  document.addEventListener('touchmove', function(e){
    if (e.touches.length > 1) e.preventDefault();
  }, { passive: false });

  // ③ Safari gestureイベント防止
  document.addEventListener('gesturestart',  function(e){ e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturechange', function(e){ e.preventDefault(); }, { passive: false });
  document.addEventListener('gestureend',    function(e){ e.preventDefault(); }, { passive: false });
})();

function applySettingsToUI(){
  const gi=id=>document.getElementById(id);
  const qge=(id,v)=>{const el=gi(id);if(el)el.value=v;};
  const qgt=(id,v)=>{const el=gi(id);if(el)el.textContent=v;};
  qge('ghost-opacity',settings.ghostOpacity);
  qgt('ghost-val',settings.ghostOpacity+'%');
  const oo=settings.overlayOpacity!==undefined?settings.overlayOpacity:33;
  qge('overlay-opacity',oo);qgt('overlay-opacity-val',oo+'%');
  qge('quality-select',settings.quality);
  qgt('quality-val',settings.quality==='minimum'?'MINIMUM':settings.quality==='ultra'?'ULTRA':settings.quality.toUpperCase());
  qge('particles-select',settings.particles);
  {
    const pa=settings.particleAmount??100;
    const pe=gi('particle-amount');if(pe)pe.value=pa;
    qgt('particle-amount-val',pa+'%');
  }
  qge('shake-select',settings.shake);
  qge('error-banner-select',settings.errorBanner!==undefined?settings.errorBanner:'on');
  qge('qp-depth-bg-select',settings.qpDepthBg?'on':'off');
  qge('bloom-select',settings.bloom||'off');
  qge('opt-board-draw',settings.optBoardDraw?'on':'off');
  qge('opt-next-hold',settings.optNextHold?'on':'off');
  qge('opt-opponent-half',settings.optOpponentHalf?'on':'off');
  qge('opt-live-half',settings.optLiveHalf?'on':'off');
  qge('opt-bloom-half',settings.optBloomHalf?'on':'off');
  qge('opt-star-sprites',settings.optStarSprites?'on':'off');
  syncFxSettings();
  qge('qp-bg-bots',settings.qpBgBots!==false?'on':'off');
  const si=settings.shakeIntensity??100;
  qge('shake-intensity',si);qgt('shake-intensity-val',si+'%');
  const shs=settings.shakeSpeed??100;
  qge('shake-speed',shs);qgt('shake-speed-val',shs+'%');
  const ars=settings.arrowSpeed??100;
  qge('arrow-speed',ars);qgt('arrow-speed-val',ars+'%');
  const arz=settings.arrowSize??100;
  qge('arrow-size',arz);qgt('arrow-size-val',arz+'%');
  const rps=settings.rippleStrength??100;
  qge('ripple-strength',rps);qgt('ripple-strength-val',rps+'%');
  const rpt=settings.rippleSpeed??100;
  qge('ripple-speed',rpt);qgt('ripple-speed-val',rpt+'%');
  qge('sfx-volume',settings.sfxVolume);
  qgt('sfx-val',settings.sfxVolume+'%');
  qge('tilt-select',settings.tilt);
  const sdi=settings.softDropInterval??50;
  qge('soft-drop-interval',sdi);qgt('soft-drop-val',sdi===0?'INSTANT':sdi+'ms');
  const das=settings.dasDelay??133;
  qge('das-delay-input',das);qgt('das-delay-val',das+((settings.dasDelayUnit==='frames')?'f':'ms'));
  qge('das-delay-num',das);
  qge('das-delay-unit',settings.dasDelayUnit||'ms');
  const arr=settings.arrInterval??20;
  qge('arr-interval-input',arr);qgt('arr-interval-val',arr+((settings.arrIntervalUnit==='frames')?'f':'ms'));
  qge('arr-interval-num',arr);
  qge('arr-interval-unit',settings.arrIntervalUnit||'ms');
  const dcd=settings.dcdDelay||0;
  qge('dcd-delay-input',dcd);qgt('dcd-delay-val',dcd+((settings.dcdDelayUnit==='frames')?'f':'ms'));
  qge('dcd-delay-num',dcd);
  qge('dcd-delay-unit',settings.dcdDelayUnit||'ms');
  sfxVol=settings.sfxVolume/100;
  if(typeof applyDpadLayout==='function')applyDpadLayout();
  if(typeof applyUiLayout==='function')applyUiLayout();
  const ul=settings.uiLayout||{};
  qge('board-offset-y',ul.boardOffsetY||0);qgt('board-offset-y-val',(ul.boardOffsetY||0)+'px');
  qge('board-scale',ul.boardScale||100);qgt('board-scale-val',(ul.boardScale||100)+'%');
  qge('side-ui-offset-y',ul.sideUiOffsetY||0);qgt('side-ui-offset-y-val',(ul.sideUiOffsetY||0)+'px');
  qge('side-ui-font-scale',ul.sideUiFontScale||100);qgt('side-ui-font-scale-val',(ul.sideUiFontScale||100)+'%');
  for(const a of KEY_BINDING_ACTIONS)qgt('key-'+a.id+'-btn',keyCodeLabel(_kb(a.id)));
}

document.addEventListener('DOMContentLoaded',()=>{
  loadSettings(getSavedName());
  applySettingsToUI();
  document.getElementById('chat-input').addEventListener('keydown',e=>{if(e.key==='Enter')sendChat();});
  document.getElementById('gl-join-id-input').addEventListener('keydown',e=>{if(e.key==='Enter')glJoinRoom();});
  document.getElementById('gl-room-id-input').addEventListener('keydown',e=>{if(e.key==='Enter')glCreateRoom();});

  const saved=getSavedName();
  const inp=document.getElementById('name-modal-input');
  if(saved)inp.value=saved;
  inp.focus();
  inp.addEventListener('keydown',e=>{if(e.key==='Enter')submitNameModal();});

  // Restore mobile controls preference
  try{
    const mc=document.cookie.split(';').find(c=>c.trim().startsWith('tetrix_mobile='));
    if(mc&&mc.split('=')[1].trim()==='1'){
      mobileControlsEnabled=true;
      const btn=document.getElementById('mobile-toggle-btn');
      btn.innerHTML='📱 MOBILE<br>ON';btn.classList.add('on');
      setupMobileControls();
    }
  }catch(e){}

  // ダブルタップ拡大・ピンチ拡大を完全ブロック
  let _lastTap = 0;
  document.addEventListener('touchend', (e) => {
    const now = Date.now();
    if (now - _lastTap < 300) e.preventDefault();
    _lastTap = now;
  }, { passive: false });
  document.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1) e.preventDefault();
  }, { passive: false });
  document.addEventListener('gesturestart',  (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gestureend',    (e) => e.preventDefault(), { passive: false });
});