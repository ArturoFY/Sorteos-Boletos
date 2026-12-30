/**
 * Ultra-compatible Smart TV broadcast HTML page (Samsung Tizen Internet, LG WebOS,
 * Android TV, older Chromium 56–110 browsers).
 * Uses 100% ES5 JavaScript, classic CSS (hex/rgba, flexbox, vh), zero modern syntax
 * (no ?., ??, oklch, color-mix, ES modules), WebSocket + automatic HTTP polling fallback.
 */

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isSmartTvOrLegacyBrowser(userAgent: string): boolean {
  if (!userAgent) return false;
  const ua = userAgent;
  if (
    /Tizen|SMART-TV|SmartTV|Web0S|WebOS|NetCast|HbbTV|BRAVIA|Viera|Roku|AFT[A-Z]|CrKey|AppleTV|Xbox|PlayStation|Opera TV|Bada|Maple/i.test(
      ua
    )
  ) {
    return true;
  }
  // Older Chromium engines (< 111) lack oklch() / color-mix() / modern Tailwind v4 CSS
  const chromeMatch = ua.match(/Chrome\/(\d+)/i);
  if (chromeMatch) {
    const major = parseInt(chromeMatch[1], 10);
    if (!Number.isNaN(major) && major < 111) {
      return true;
    }
  }
  return false;
}

export function renderSmartTvHtml(roomCode: string): string {
  const safeRoom = escapeHtml(roomCode);
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Sorteo en Vivo — Sala ${safeRoom}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%;
      height: 100%;
      min-height: 100vh;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      background-color: #FDF8F5;
      color: #2D241E;
      overflow: hidden;
    }
    .app {
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-box-orient: vertical;
      -webkit-flex-direction: column;
      flex-direction: column;
      width: 100%;
      height: 100vh;
      position: relative;
    }
    .header {
      height: 74px;
      padding: 0 28px;
      background-color: #FFFFFF;
      border-bottom: 1px solid #EFE4DC;
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-box-align: center;
      -webkit-align-items: center;
      align-items: center;
      -webkit-box-pack: justify;
      -webkit-justify-content: space-between;
      justify-content: space-between;
      z-index: 10;
    }
    .brand {
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-box-align: center;
      -webkit-align-items: center;
      align-items: center;
      min-width: 0;
    }
    .logo-img {
      height: 46px;
      width: auto;
      max-width: 120px;
      object-fit: contain;
      border-radius: 10px;
      margin-right: 14px;
      background: #FAF6F3;
      padding: 4px;
      border: 1px solid #EFE4DC;
      display: none;
    }
    .logo-fallback {
      width: 46px;
      height: 46px;
      border-radius: 14px;
      margin-right: 14px;
      background-color: #F26522;
      color: #FFFFFF;
      font-size: 22px;
      font-weight: 800;
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-box-align: center;
      -webkit-align-items: center;
      align-items: center;
      -webkit-box-pack: center;
      -webkit-justify-content: center;
      justify-content: center;
      -webkit-flex-shrink: 0;
      flex-shrink: 0;
    }
    .title-wrap { min-width: 0; }
    .title-row {
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-box-align: center;
      -webkit-align-items: center;
      align-items: center;
    }
    .session-title {
      font-size: 22px;
      font-weight: 800;
      color: #2D241E;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 46vw;
    }
    .live-pill {
      margin-left: 12px;
      padding: 4px 12px;
      border-radius: 999px;
      background-color: #FEE2E2;
      color: #DC2626;
      border: 1px solid #FECACA;
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 1px;
      text-transform: uppercase;
      -webkit-flex-shrink: 0;
      flex-shrink: 0;
    }
    .subtitle {
      font-size: 12px;
      color: #7C6E65;
      margin-top: 2px;
      font-weight: 600;
    }
    .controls {
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-box-align: center;
      -webkit-align-items: center;
      align-items: center;
    }
    .btn {
      margin-left: 10px;
      padding: 9px 16px;
      border-radius: 12px;
      border: 1px solid #EFE4DC;
      background-color: #FFFFFF;
      color: #2D241E;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }
    .btn-primary {
      background-color: #F26522;
      color: #FFFFFF;
      border-color: transparent;
    }
    .status-dot {
      display: inline-block;
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background-color: #F59E0B;
      margin-right: 6px;
    }
    .status-dot.ok { background-color: #10B981; }

    .stage {
      -webkit-box-flex: 1;
      -webkit-flex: 1;
      flex: 1;
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-box-align: center;
      -webkit-align-items: center;
      align-items: center;
      -webkit-box-pack: center;
      -webkit-justify-content: center;
      justify-content: center;
      padding: 24px 36px;
      position: relative;
      overflow: hidden;
    }
    .card {
      width: 100%;
      max-width: 1120px;
      background-color: #FFFFFF;
      border-radius: 28px;
      border: 1px solid #EFE4DC;
      box-shadow: 0 18px 46px rgba(45, 36, 30, 0.10);
      padding: 44px 48px;
      text-align: center;
      position: relative;
      overflow: hidden;
    }
    .top-bar {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 10px;
      background-color: #F26522;
    }
    .badge {
      display: inline-block;
      padding: 7px 20px;
      border-radius: 999px;
      font-size: 14px;
      font-weight: 800;
      letter-spacing: 1px;
      text-transform: uppercase;
      background-color: #FFF1E8;
      color: #F26522;
      margin-bottom: 18px;
    }
    .badge-winner {
      background-color: #F26522;
      color: #FFFFFF;
    }
    .badge-danger {
      background-color: #FEE2E2;
      color: #DC2626;
    }
    .prize-box {
      display: -webkit-inline-box;
      display: -webkit-inline-flex;
      display: inline-flex;
      -webkit-box-align: center;
      -webkit-align-items: center;
      align-items: center;
      -webkit-box-pack: center;
      -webkit-justify-content: center;
      justify-content: center;
      background-color: #FAF6F3;
      border: 1px solid #EFE4DC;
      border-radius: 20px;
      padding: 14px 26px;
      margin: 14px auto 24px auto;
      max-width: 92%;
    }
    .prize-thumb {
      width: 78px;
      height: 78px;
      border-radius: 14px;
      object-fit: cover;
      margin-right: 18px;
      border: 2px solid #FFFFFF;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12);
      background-color: #FFFFFF;
    }
    .prize-thumb-lg {
      width: 140px;
      height: 140px;
      border-radius: 22px;
      object-fit: cover;
      margin: 0 auto 18px auto;
      display: block;
      border: 4px solid #FFFFFF;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.14);
      background-color: #FAF6F3;
    }
    .prize-label {
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 1.5px;
      color: #7C6E65;
      font-weight: 700;
      text-align: left;
    }
    .prize-name {
      font-size: 32px;
      font-weight: 900;
      color: #2D241E;
      text-align: left;
      word-wrap: break-word;
    }
    .prize-stock {
      font-size: 13px;
      color: #059669;
      font-weight: 700;
      text-align: left;
      margin-top: 2px;
    }
    .hero-title {
      font-size: 56px;
      font-weight: 900;
      color: #2D241E;
      line-height: 1.1;
      margin-bottom: 12px;
      word-wrap: break-word;
    }
    .countdown-num {
      font-size: 210px;
      font-weight: 900;
      line-height: 1;
      color: #F26522;
      margin: 24px 0;
    }
    .field-block { margin-bottom: 20px; }
    .field-label {
      font-size: 14px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 2px;
      color: #9A8C82;
      margin-bottom: 6px;
    }
    .field-primary {
      font-size: 68px;
      font-weight: 900;
      color: #2D241E;
      line-height: 1.1;
      word-wrap: break-word;
      overflow-wrap: break-word;
    }
    .field-secondary {
      font-size: 34px;
      font-weight: 800;
      color: #5C4F47;
      line-height: 1.2;
      word-wrap: break-word;
    }
    .al-agua-dim { opacity: 0.4; }
    .kpi-row {
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-box-pack: center;
      -webkit-justify-content: center;
      justify-content: center;
      margin-top: 24px;
    }
    .kpi {
      width: 210px;
      margin: 0 10px;
      padding: 18px 14px;
      background-color: #FAF6F3;
      border: 1px solid #EFE4DC;
      border-radius: 18px;
    }
    .kpi-val {
      font-size: 36px;
      font-weight: 900;
      color: #2D241E;
    }
    .kpi-lbl {
      font-size: 12px;
      font-weight: 700;
      color: #7C6E65;
      text-transform: uppercase;
      margin-top: 4px;
    }

    /* Collapsible Winners Drawer */
    .drawer-backdrop {
      display: none;
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
      background-color: rgba(45, 36, 30, 0.45);
      z-index: 30;
    }
    .drawer-backdrop.open { display: block; }
    .drawer {
      position: fixed;
      top: 0;
      right: 0;
      bottom: 0;
      width: 420px;
      max-width: 90vw;
      background-color: #FFFFFF;
      border-left: 1px solid #EFE4DC;
      box-shadow: -12px 0 36px rgba(0, 0, 0, 0.16);
      z-index: 40;
      display: none;
      -webkit-box-orient: vertical;
      -webkit-flex-direction: column;
      flex-direction: column;
    }
    .drawer.open {
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
    }
    .drawer-head {
      padding: 20px 22px;
      border-bottom: 1px solid #EFE4DC;
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-box-align: center;
      -webkit-align-items: center;
      align-items: center;
      -webkit-box-pack: justify;
      -webkit-justify-content: space-between;
      justify-content: space-between;
    }
    .drawer-title { font-size: 18px; font-weight: 800; color: #2D241E; }
    .drawer-list {
      -webkit-box-flex: 1;
      -webkit-flex: 1;
      flex: 1;
      overflow-y: auto;
      padding: 16px;
    }
    .winner-item {
      padding: 14px 16px;
      border-radius: 16px;
      background-color: #FAF6F3;
      border: 1px solid #EFE4DC;
      margin-bottom: 10px;
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-box-align: center;
      -webkit-align-items: center;
      align-items: center;
      -webkit-box-pack: justify;
      -webkit-justify-content: space-between;
      justify-content: space-between;
    }
    .winner-num {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      background-color: #F26522;
      color: #FFFFFF;
      font-size: 12px;
      font-weight: 800;
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-box-align: center;
      -webkit-align-items: center;
      align-items: center;
      -webkit-box-pack: center;
      -webkit-justify-content: center;
      justify-content: center;
      margin-right: 12px;
      -webkit-flex-shrink: 0;
      flex-shrink: 0;
    }
    .winner-name { font-size: 15px; font-weight: 800; color: #2D241E; word-wrap: break-word; }
    .winner-prize { font-size: 13px; font-weight: 700; color: #F26522; margin-top: 2px; }
    .winner-time { font-size: 12px; color: #7C6E65; font-weight: 600; margin-left: 8px; -webkit-flex-shrink: 0; flex-shrink: 0; }

    #confetti-canvas {
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 50;
    }

    @media (max-width: 768px) {
      .header { padding: 0 14px; height: 64px; }
      .session-title { font-size: 16px; }
      .stage { padding: 14px; }
      .card { padding: 26px 18px; }
      .hero-title { font-size: 32px; }
      .field-primary { font-size: 36px; }
      .field-secondary { font-size: 20px; }
      .prize-name { font-size: 20px; }
      .countdown-num { font-size: 120px; }
      .kpi { width: 30%; margin: 0 4px; padding: 12px 6px; }
      .kpi-val { font-size: 24px; }
    }
  </style>
</head>
<body>
  <canvas id="confetti-canvas"></canvas>
  <div class="app" id="app-root">
    <header class="header">
      <div class="brand">
        <img id="brand-logo" class="logo-img" alt="Logo" />
        <div id="brand-fallback" class="logo-fallback">★</div>
        <div class="title-wrap">
          <div class="title-row">
            <div id="session-title" class="session-title">Sorteo Oficial en Vivo</div>
            <span class="live-pill">EN VIVO</span>
          </div>
          <div class="subtitle">Modo Smart TV · Sala <strong id="room-label">${safeRoom}</strong></div>
        </div>
      </div>
      <div class="controls">
        <span class="btn" style="cursor:default;"><span id="status-dot" class="status-dot"></span><span id="status-text">Conectando...</span></span>
        <button type="button" id="btn-winners" class="btn btn-primary" style="display:none;">Ganadores (<span id="winners-count">0</span>)</button>
        <button type="button" id="btn-sound" class="btn">Sonido: ON</button>
        <button type="button" id="btn-fs" class="btn">Pantalla Completa</button>
      </div>
    </header>

    <main class="stage" id="stage"></main>
  </div>

  <div id="drawer-backdrop" class="drawer-backdrop"></div>
  <aside id="winners-drawer" class="drawer" aria-label="Lista de ganadores">
    <div class="drawer-head">
      <div class="drawer-title">Ganadores del Sorteo (<span id="drawer-count">0</span>)</div>
      <button type="button" id="btn-close-drawer" class="btn">Cerrar</button>
    </div>
    <div id="drawer-list" class="drawer-list"></div>
  </aside>

  <script>
  (function () {
    var ROOM_CODE = ${JSON.stringify(roomCode)};
    var state = null;
    var soundEnabled = true;
    var drawerOpen = false;
    var prevPhase = '';
    var prevWinnerKey = '';
    var ws = null;
    var audioCtx = null;

    var elApp = document.getElementById('app-root');
    var elStage = document.getElementById('stage');
    var elLogo = document.getElementById('brand-logo');
    var elFallback = document.getElementById('brand-fallback');
    var elTitle = document.getElementById('session-title');
    var elStatusDot = document.getElementById('status-dot');
    var elStatusText = document.getElementById('status-text');
    var elBtnWinners = document.getElementById('btn-winners');
    var elWinnersCount = document.getElementById('winners-count');
    var elDrawerCount = document.getElementById('drawer-count');
    var elDrawer = document.getElementById('winners-drawer');
    var elBackdrop = document.getElementById('drawer-backdrop');
    var elDrawerList = document.getElementById('drawer-list');
    var elBtnSound = document.getElementById('btn-sound');
    var elBtnFs = document.getElementById('btn-fs');
    var elBtnCloseDrawer = document.getElementById('btn-close-drawer');

    function esc(s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function playTone(freq, dur, vol) {
      if (!soundEnabled) return;
      try {
        var Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        if (!audioCtx) audioCtx = new Ctx();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        var osc = audioCtx.createOscillator();
        var gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(vol || 0.12, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + dur);
      } catch (e) {}
    }

    function playWinnerFanfare() {
      playTone(523.25, 0.18, 0.16);
      setTimeout(function () { playTone(659.25, 0.18, 0.16); }, 140);
      setTimeout(function () { playTone(783.99, 0.22, 0.16); }, 280);
      setTimeout(function () { playTone(1046.5, 0.45, 0.18); }, 440);
    }

    // Lightweight Canvas Confetti (zero external dependencies)
    var confettiParticles = [];
    var confettiRunning = false;
    function launchConfetti(primary, secondary) {
      var canvas = document.getElementById('confetti-canvas');
      if (!canvas || !canvas.getContext) return;
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      var colors = [primary || '#F26522', secondary || '#FFD6B8', '#10B981', '#F59E0B', '#FFFFFF'];
      for (var i = 0; i < 90; i++) {
        confettiParticles.push({
          x: Math.random() * canvas.width,
          y: -20 - Math.random() * 200,
          vx: (Math.random() - 0.5) * 4,
          vy: 2.5 + Math.random() * 4.5,
          size: 7 + Math.random() * 7,
          color: colors[i % colors.length],
          rot: Math.random() * 360,
          vrot: (Math.random() - 0.5) * 10
        });
      }
      if (!confettiRunning) {
        confettiRunning = true;
        animateConfetti();
      }
    }

    function animateConfetti() {
      var canvas = document.getElementById('confetti-canvas');
      var ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      var alive = [];
      for (var i = 0; i < confettiParticles.length; i++) {
        var p = confettiParticles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;
        if (p.y < canvas.height + 30) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot * Math.PI / 180);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
          ctx.restore();
          alive.push(p);
        }
      }
      confettiParticles = alive;
      if (confettiParticles.length > 0) {
        window.requestAnimationFrame(animateConfetti);
      } else {
        confettiRunning = false;
      }
    }

    function toggleDrawer(force) {
      drawerOpen = typeof force === 'boolean' ? force : !drawerOpen;
      elDrawer.className = drawerOpen ? 'drawer open' : 'drawer';
      elBackdrop.className = drawerOpen ? 'drawer-backdrop open' : 'drawer-backdrop';
    }

    elBtnWinners.onclick = function () { toggleDrawer(); };
    elBtnCloseDrawer.onclick = function () { toggleDrawer(false); };
    elBackdrop.onclick = function () { toggleDrawer(false); };
    elBtnSound.onclick = function () {
      soundEnabled = !soundEnabled;
      elBtnSound.innerHTML = soundEnabled ? 'Sonido: ON' : 'Sonido: OFF';
    };
    elBtnFs.onclick = function () {
      try {
        var docEl = document.documentElement;
        if (!document.fullscreenElement && !document.webkitFullscreenElement) {
          if (docEl.requestFullscreen) docEl.requestFullscreen();
          else if (docEl.webkitRequestFullscreen) docEl.webkitRequestFullscreen();
        } else {
          if (document.exitFullscreen) document.exitFullscreen();
          else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
        }
      } catch (e) {}
    };

    function renderWaiting() {
      elStage.innerHTML =
        '<div class="card">' +
          '<div class="top-bar"></div>' +
          '<div class="badge">Pantalla Vinculada</div>' +
          '<div class="hero-title">Listo para el Sorteo</div>' +
          '<p style="font-size:20px;color:#7C6E65;margin-top:8px;">Conectado a la sala <strong>' + esc(ROOM_CODE) + '</strong>. Esperando señal del administrador...</p>' +
        '</div>';
    }

    var lastAppliedTs = 0;
    var lastLogoUrl = '';
    var lastWinnersKey = '';

    function mergeTvState(prev, incoming) {
      if (!incoming || !incoming._slim || !prev) {
        return incoming;
      }
      var mergedCust = {};
      var prevCust = prev.customization || {};
      var incCust = incoming.customization || {};
      for (var k in prevCust) { if (prevCust.hasOwnProperty(k)) mergedCust[k] = prevCust[k]; }
      for (var k2 in incCust) { if (incCust.hasOwnProperty(k2)) mergedCust[k2] = incCust[k2]; }
      if (!incCust.logoUrl && prevCust.logoUrl) {
        mergedCust.logoUrl = prevCust.logoUrl;
      }
      var mergedPrize = incoming.selectedPrize || prev.selectedPrize || null;
      if (mergedPrize && !mergedPrize.imageUrl && prev.selectedPrize && prev.selectedPrize.id === mergedPrize.id) {
        mergedPrize = {
          id: mergedPrize.id,
          name: mergedPrize.name,
          remaining: mergedPrize.remaining,
          total: mergedPrize.total,
          imageUrl: prev.selectedPrize.imageUrl || null
        };
      }
      return {
        roomCode: incoming.roomCode || prev.roomCode,
        sessionName: incoming.sessionName || prev.sessionName,
        phase: incoming.phase,
        countdown: incoming.countdown,
        attemptCount: incoming.attemptCount,
        winningAttempt: incoming.winningAttempt,
        selectedPrize: mergedPrize,
        totalRemainingPrizes: incoming.totalRemainingPrizes,
        availablePoolCount: incoming.availablePoolCount,
        totalParticipantsCount: incoming.totalParticipantsCount,
        activeParticipant: incoming.activeParticipant,
        latestWinner: incoming.latestWinner || null,
        recentWinners: (incoming.recentWinners && incoming.recentWinners.length > 0) ? incoming.recentWinners : (prev.recentWinners || []),
        customization: mergedCust,
        updatedAt: incoming.updatedAt
      };
    }

    function buildFieldsHtml(s) {
      var fields = (s.phase === 'winner' && s.latestWinner && s.latestWinner.fields && s.latestWinner.fields.length)
        ? s.latestWinner.fields
        : (s.activeParticipant && s.activeParticipant.fields ? s.activeParticipant.fields : []);
      var dimClass = s.phase === 'al-agua' ? ' al-agua-dim' : '';
      if (fields.length === 0) {
        var fallbackName = (s.phase === 'winner' && s.latestWinner)
          ? s.latestWinner.participantName
          : (s.activeParticipant ? s.activeParticipant.primaryName : 'Participante');
        return '<div class="field-block' + dimClass + '"><div class="field-label">Participante</div><div class="field-primary">' + esc(fallbackName) + '</div></div>';
      }
      var fieldsHtml = '';
      for (var f = 0; f < fields.length; f++) {
        fieldsHtml +=
          '<div class="field-block' + dimClass + '">' +
            '<div class="field-label">' + esc(f === 0 ? 'Participante' : fields[f].label) + '</div>' +
            '<div class="' + (f === 0 ? 'field-primary' : 'field-secondary') + '">' + esc(fields[f].value || '-') + '</div>' +
          '</div>';
      }
      return fieldsHtml;
    }

    function renderState(s) {
      var cust = s.customization || {};
      var primary = cust.primaryColor || '#F26522';
      var secondary = cust.secondaryColor || '#FFD6B8';
      var bg = cust.backgroundColor || '#FDF8F5';
      var txt = cust.textColor || '#2D241E';

      // Fast path during raffling: update ONLY the participant text container (no image/card rebuild)
      if (prevPhase === 'raffling' && s.phase === 'raffling') {
        var fastFields = document.getElementById('tv-fields-container');
        if (fastFields) {
          fastFields.innerHTML = buildFieldsHtml(s);
          playTone(440, 0.035, 0.05);
          return;
        }
      }

      document.body.style.backgroundColor = bg;
      document.body.style.color = txt;
      elApp.style.backgroundColor = bg;
      elTitle.innerHTML = esc(s.sessionName || 'Sorteo Oficial en Vivo');
      elFallback.style.backgroundColor = primary;
      elBtnWinners.style.backgroundColor = primary;

      var nextLogo = cust.logoUrl || '';
      if (nextLogo !== lastLogoUrl) {
        lastLogoUrl = nextLogo;
        if (nextLogo) {
          elLogo.src = nextLogo;
          elLogo.style.display = 'block';
          elFallback.style.display = 'none';
        } else {
          elLogo.style.display = 'none';
          elFallback.style.display = 'flex';
        }
      }

      var winners = s.recentWinners || [];
      var wKeySig = winners.length + ':' + (winners[0] ? winners[0].date : '');
      if (wKeySig !== lastWinnersKey) {
        lastWinnersKey = wKeySig;
        elWinnersCount.innerHTML = String(winners.length);
        elDrawerCount.innerHTML = String(winners.length);
        elBtnWinners.style.display = winners.length > 0 ? 'inline-block' : 'none';

        var wHtml = '';
        for (var i = 0; i < winners.length; i++) {
          var w = winners[i];
          var tStr = '';
          try {
            var d = new Date(w.date);
            tStr = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
          } catch (e) {}
          wHtml +=
            '<div class="winner-item">' +
              '<div style="display:flex;align-items:center;min-width:0;">' +
                '<div class="winner-num" style="background-color:' + esc(primary) + ';">' + (winners.length - i) + '</div>' +
                '<div style="min-width:0;">' +
                  '<div class="winner-name">' + esc(w.participantName) + '</div>' +
                  '<div class="winner-prize" style="color:' + esc(primary) + ';">' + esc(w.prizeName) + '</div>' +
                '</div>' +
              '</div>' +
              '<div class="winner-time">' + esc(tStr) + '</div>' +
            '</div>';
        }
        elDrawerList.innerHTML = wHtml || '<p style="color:#7C6E65;text-align:center;padding:24px;">Aún no hay ganadores.</p>';
      }

      // Sound & confetti cues
      if (s.phase === 'countdown') {
        playTone(660, 0.12, 0.12);
      } else if (s.phase === 'raffling') {
        playTone(440, 0.035, 0.05);
      } else if (s.phase === 'al-agua' && prevPhase !== 'al-agua') {
        playTone(220, 0.35, 0.14);
      } else if (s.phase === 'winner') {
        var wKey = (s.latestWinner && s.latestWinner.date) || 'w';
        if (prevPhase !== 'winner' || prevWinnerKey !== wKey) {
          prevWinnerKey = wKey;
          playWinnerFanfare();
          launchConfetti(primary, secondary);
        }
      }
      prevPhase = s.phase;

      // Render main stage (full screen!)
      var html = '';
      if (s.phase === 'idle') {
        var prizeHtml = '';
        if (s.selectedPrize) {
          var imgHtml = s.selectedPrize.imageUrl
            ? '<img class="prize-thumb-lg" src="' + esc(s.selectedPrize.imageUrl) + '" alt="Premio" />'
            : '';
          prizeHtml =
            imgHtml +
            '<div class="prize-box">' +
              '<div>' +
                '<div class="prize-label" style="text-align:center;">Próximo Premio a Sortear</div>' +
                '<div class="prize-name" style="text-align:center;">' + esc(s.selectedPrize.name) + '</div>' +
                '<div class="prize-stock" style="text-align:center;">' + esc(s.selectedPrize.remaining) + ' de ' + esc(s.selectedPrize.total) + ' disponibles</div>' +
              '</div>' +
            '</div>';
        }
        html =
          '<div class="card">' +
            '<div class="top-bar" style="background-color:' + esc(primary) + ';"></div>' +
            '<div class="badge" style="color:' + esc(primary) + ';">Sorteo Oficial en Vivo</div>' +
            '<div class="hero-title">¡Sorteo Preparado!</div>' +
            prizeHtml +
            '<div class="kpi-row">' +
              '<div class="kpi"><div class="kpi-val">' + esc(s.availablePoolCount) + '</div><div class="kpi-lbl">Participantes</div></div>' +
              '<div class="kpi"><div class="kpi-val">' + esc(s.totalRemainingPrizes) + '</div><div class="kpi-lbl">Premios Disp.</div></div>' +
              '<div class="kpi"><div class="kpi-val">' + esc(winners.length) + '</div><div class="kpi-lbl">Premiados</div></div>' +
            '</div>' +
          '</div>';
      } else if (s.phase === 'countdown') {
        var pName = s.selectedPrize ? s.selectedPrize.name : '';
        html =
          '<div class="card">' +
            '<div class="top-bar" style="background-color:' + esc(primary) + ';"></div>' +
            (pName ? '<div class="badge" style="color:' + esc(primary) + ';">Sorteando: ' + esc(pName) + '</div>' : '') +
            '<div class="countdown-num" style="color:' + esc(primary) + ';">' + esc(s.countdown) + '</div>' +
          '</div>';
      } else {
        var prizeTitle = (s.phase === 'winner' && s.latestWinner) ? s.latestWinner.prizeName : (s.selectedPrize ? s.selectedPrize.name : 'Premio');
        var prizeImg = (s.phase === 'winner' && s.latestWinner && s.latestWinner.prizeImageUrl)
          ? s.latestWinner.prizeImageUrl
          : (s.selectedPrize ? s.selectedPrize.imageUrl : null);

        var statusBadge = '';
        if (s.phase === 'winner') {
          statusBadge = '<div class="badge badge-winner" style="background-color:' + esc(primary) + ';">★ ¡FELICIDADES AL GANADOR! ★</div>';
        } else if (s.phase === 'al-agua') {
          statusBadge = '<div class="badge badge-danger">¡AL AGUA!</div>';
        } else if (s.phase === 'raffling') {
          statusBadge = '<div class="badge" style="color:' + esc(primary) + ';">Seleccionando Ganador...</div>';
        }

        var fieldsHtml = buildFieldsHtml(s);

        var prizeHeaderHtml =
          '<div class="prize-box">' +
            (prizeImg ? '<img class="prize-thumb" src="' + esc(prizeImg) + '" alt="Premio" />' : '') +
            '<div>' +
              '<div class="prize-label">Premio en Juego</div>' +
              '<div class="prize-name">' + esc(prizeTitle) + '</div>' +
            '</div>' +
          '</div>';

        html =
          '<div class="card">' +
            '<div class="top-bar" style="background-color:' + esc(primary) + ';"></div>' +
            statusBadge +
            '<div>' + prizeHeaderHtml + '</div>' +
            '<div id="tv-fields-container">' + fieldsHtml + '</div>' +
          '</div>';
      }

      elStage.innerHTML = html;
    }

    function applyState(nextState) {
      if (!nextState) return;
      var ts = Number(nextState.updatedAt) || 0;
      if (ts > 0 && ts < lastAppliedTs) return;
      if (ts > 0) lastAppliedTs = ts;
      state = mergeTvState(state, nextState);
      elStatusDot.className = 'status-dot ok';
      elStatusText.innerHTML = (ws && ws.readyState === 1) ? 'En Vivo' : 'Sincronizado';
      renderState(state);
    }

    function fetchPoll() {
      try {
        var xhr = new XMLHttpRequest();
        xhr.open('GET', '/api/screen/' + encodeURIComponent(ROOM_CODE) + '?t=' + new Date().getTime(), true);
        xhr.onreadystatechange = function () {
          if (xhr.readyState === 4 && xhr.status === 200) {
            try {
              var data = JSON.parse(xhr.responseText);
              if (data && data.state) {
                applyState(data.state);
              }
            } catch (e) {}
          }
        };
        xhr.send();
      } catch (e) {}
    }

    function connectWs() {
      if (typeof WebSocket === 'undefined') return;
      try {
        var proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        var url = proto + '//' + window.location.host + '/ws-screen?room=' + encodeURIComponent(ROOM_CODE) + '&role=viewer';
        ws = new WebSocket(url);
        ws.onopen = function () {
          elStatusDot.className = 'status-dot ok';
          elStatusText.innerHTML = 'En Vivo';
        };
        ws.onmessage = function (ev) {
          try {
            var msg = JSON.parse(ev.data);
            if (msg && msg.type === 'state:sync' && msg.state) {
              applyState(msg.state);
            }
          } catch (e) {}
        };
        ws.onclose = function () {
          elStatusDot.className = 'status-dot';
          elStatusText.innerHTML = 'Reconectando...';
          setTimeout(connectWs, 3000);
        };
        ws.onerror = function () {
          try { ws.close(); } catch (e) {}
        };
      } catch (e) {}
    }

    renderWaiting();
    fetchPoll();
    connectWs();
    setInterval(function () {
      if (!ws || ws.readyState !== 1) {
        fetchPoll();
      }
    }, 1500);
  })();
  </script>
</body>
</html>`;
}
