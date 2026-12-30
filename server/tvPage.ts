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
      background-color: #0A0F1E;
      color: #FFFFFF;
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
      background-color: #0A0F1E;
      background-image: radial-gradient(circle at 50% 18%, rgba(242, 101, 34, 0.28) 0%, rgba(10, 15, 30, 0) 58%), linear-gradient(180deg, #0E152B 0%, #070B16 100%);
    }
    .app.winner-mode {
      background-image: radial-gradient(circle at 50% 22%, rgba(255, 215, 0, 0.34) 0%, rgba(10, 15, 30, 0) 58%), radial-gradient(circle at 18% 85%, rgba(242, 101, 34, 0.32) 0%, rgba(10, 15, 30, 0) 50%), linear-gradient(180deg, #121A34 0%, #070B16 100%);
    }
    .header {
      height: 76px;
      padding: 0 28px;
      background-color: rgba(7, 11, 22, 0.9);
      border-bottom: 1px solid rgba(255, 255, 255, 0.12);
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
      max-width: 130px;
      object-fit: contain;
      border-radius: 10px;
      margin-right: 14px;
      background: #FFFFFF;
      padding: 4px 8px;
      border: 1px solid rgba(255, 255, 255, 0.25);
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
      color: #FFFFFF;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 46vw;
    }
    .live-pill {
      margin-left: 12px;
      padding: 4px 12px;
      border-radius: 999px;
      background-color: rgba(239, 68, 68, 0.22);
      color: #FCA5A5;
      border: 1px solid rgba(248, 113, 113, 0.45);
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 1px;
      text-transform: uppercase;
      -webkit-flex-shrink: 0;
      flex-shrink: 0;
    }
    .subtitle {
      font-size: 12px;
      color: #94A3B8;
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
      border: 1px solid rgba(255, 255, 255, 0.18);
      background-color: rgba(255, 255, 255, 0.1);
      color: #FFFFFF;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }
    .btn-primary {
      background-color: #F26522;
      color: #FFFFFF;
      border-color: rgba(255, 255, 255, 0.28);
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
      padding: 22px 36px;
      position: relative;
      overflow: hidden;
    }
    .card {
      width: 100%;
      max-width: 1160px;
      background-color: rgba(15, 23, 42, 0.88);
      border-radius: 30px;
      border: 1px solid rgba(255, 255, 255, 0.16);
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55);
      padding: 40px 48px;
      text-align: center;
      position: relative;
      overflow: hidden;
    }
    .card-winner {
      border: 3px solid #FFD700;
      box-shadow: 0 0 70px rgba(255, 215, 0, 0.35), 0 24px 64px rgba(0, 0, 0, 0.65);
      background-color: rgba(15, 23, 42, 0.94);
    }
    .top-bar {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 10px;
      background-color: #F26522;
    }
    .top-bar-winner {
      background-image: linear-gradient(90deg, #FFD700, #F26522, #FFE066, #F26522, #FFD700);
    }
    .badge {
      display: inline-block;
      padding: 8px 22px;
      border-radius: 999px;
      font-size: 14px;
      font-weight: 800;
      letter-spacing: 1.5px;
      text-transform: uppercase;
      background-color: rgba(255, 255, 255, 0.1);
      color: #FCD34D;
      border: 1px solid rgba(252, 211, 77, 0.35);
      margin-bottom: 18px;
    }
    .badge-winner {
      background-color: #FFD700;
      background-image: linear-gradient(90deg, #FCD34D, #F59E0B, #FCD34D);
      color: #0F172A;
      border-color: #FEF08A;
      font-size: 17px;
      padding: 10px 28px;
      letter-spacing: 2px;
      box-shadow: 0 0 32px rgba(255, 215, 0, 0.55);
    }
    .badge-danger {
      background-color: rgba(239, 68, 68, 0.22);
      color: #FCA5A5;
      border-color: rgba(248, 113, 113, 0.45);
    }
    .winner-trophy-row {
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-box-align: center;
      -webkit-align-items: center;
      align-items: center;
      -webkit-box-pack: center;
      -webkit-justify-content: center;
      justify-content: center;
      margin-bottom: 18px;
    }
    .winner-trophy-badge {
      width: 96px;
      height: 96px;
      border-radius: 26px;
      background-color: #F59E0B;
      background-image: linear-gradient(135deg, #FDE047, #F59E0B, #D97706);
      color: #0F172A;
      font-size: 48px;
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-box-align: center;
      -webkit-align-items: center;
      align-items: center;
      -webkit-box-pack: center;
      -webkit-justify-content: center;
      justify-content: center;
      border: 3px solid #FEF08A;
      box-shadow: 0 0 42px rgba(255, 215, 0, 0.55);
      margin: 0 10px;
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
      background-color: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 20px;
      padding: 14px 26px;
      margin: 10px auto 22px auto;
      max-width: 92%;
    }
    .prize-thumb {
      width: 78px;
      height: 78px;
      border-radius: 14px;
      object-fit: contain;
      margin-right: 18px;
      border: 2px solid #FCD34D;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
      background-color: #FFFFFF;
      padding: 3px;
    }
    .prize-thumb-lg {
      width: 150px;
      height: 150px;
      border-radius: 24px;
      object-fit: contain;
      margin: 0 auto 18px auto;
      display: block;
      border: 3px solid #FCD34D;
      box-shadow: 0 0 40px rgba(255, 215, 0, 0.25);
      background-color: #FFFFFF;
      padding: 8px;
    }
    .prize-label {
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 1.5px;
      color: #FCD34D;
      font-weight: 700;
      text-align: left;
    }
    .prize-name {
      font-size: 32px;
      font-weight: 900;
      color: #FFFFFF;
      text-align: left;
      word-wrap: break-word;
    }
    .prize-stock {
      font-size: 13px;
      color: #6EE7B7;
      font-weight: 700;
      text-align: left;
      margin-top: 2px;
    }
    .hero-title {
      font-size: 54px;
      font-weight: 900;
      color: #FFFFFF;
      line-height: 1.1;
      margin-bottom: 12px;
      word-wrap: break-word;
    }
    .countdown-ring {
      width: 260px;
      height: 260px;
      border-radius: 50%;
      margin: 18px auto;
      border: 5px solid #FCD34D;
      background-color: rgba(242, 101, 34, 0.25);
      box-shadow: 0 0 70px rgba(255, 215, 0, 0.35);
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-box-align: center;
      -webkit-align-items: center;
      align-items: center;
      -webkit-box-pack: center;
      -webkit-justify-content: center;
      justify-content: center;
    }
    .countdown-num {
      font-size: 170px;
      font-weight: 900;
      line-height: 1;
      color: #FFFFFF;
      text-shadow: 0 6px 24px rgba(0, 0, 0, 0.6);
    }
    .field-block { margin-bottom: 18px; }
    .field-label {
      font-size: 14px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 2.2px;
      color: #FCD34D;
      margin-bottom: 6px;
    }
    .field-primary {
      font-size: 72px;
      font-weight: 900;
      color: #FFFFFF;
      line-height: 1.08;
      word-wrap: break-word;
      overflow-wrap: break-word;
      text-shadow: 0 4px 24px rgba(0, 0, 0, 0.45);
    }
    .field-secondary {
      font-size: 34px;
      font-weight: 800;
      color: #CBD5E1;
      line-height: 1.2;
      word-wrap: break-word;
    }
    .al-agua-dim { opacity: 0.4; }
    .winner-underline {
      width: 180px;
      height: 6px;
      border-radius: 999px;
      margin: 22px auto 0 auto;
      background-color: #FFD700;
    }
    .kpi-row {
      display: -webkit-box;
      display: -webkit-flex;
      display: flex;
      -webkit-box-pack: center;
      -webkit-justify-content: center;
      justify-content: center;
      margin-top: 22px;
    }
    .kpi {
      width: 210px;
      margin: 0 10px;
      padding: 18px 14px;
      background-color: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 18px;
    }
    .kpi-val {
      font-size: 36px;
      font-weight: 900;
      color: #FFFFFF;
    }
    .kpi-lbl {
      font-size: 12px;
      font-weight: 700;
      color: #94A3B8;
      text-transform: uppercase;
      margin-top: 4px;
    }

    /* Collapsible Winners Drawer */
    .drawer-backdrop {
      display: none;
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
      background-color: rgba(0, 0, 0, 0.65);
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
      background-color: #0B1120;
      border-left: 1px solid rgba(255, 255, 255, 0.15);
      box-shadow: -12px 0 36px rgba(0, 0, 0, 0.55);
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
      border-bottom: 1px solid rgba(255, 255, 255, 0.12);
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
    .drawer-title { font-size: 18px; font-weight: 800; color: #FFFFFF; }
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
      background-color: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.12);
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
    .winner-name { font-size: 15px; font-weight: 800; color: #FFFFFF; word-wrap: break-word; }
    .winner-prize { font-size: 13px; font-weight: 700; color: #FCD34D; margin-top: 2px; }
    .winner-time { font-size: 12px; color: #94A3B8; font-weight: 600; margin-left: 8px; -webkit-flex-shrink: 0; flex-shrink: 0; }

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
      .countdown-ring { width: 180px; height: 180px; }
      .field-secondary { font-size: 20px; }
      .prize-name { font-size: 20px; }
      .countdown-num { font-size: 120px; }
      .kpi { width: 30%; margin: 0 4px; padding: 12px 6px; }
      .kpi-val { font-size: 24px; }
    }

    /* Daytime Brand Stage (Default — vibrant, high-contrast for daylight/bright rooms) */
    body.day-body { background-color: #FFF9F4; color: #2D241E; }
    .app.day-mode {
      background-color: #FFF9F4;
      color: #2D241E;
    }
    .app.day-mode .header {
      background-color: rgba(255, 255, 255, 0.96);
      border-bottom: 1px solid #EFE4DC;
      box-shadow: 0 4px 16px rgba(45, 36, 30, 0.06);
    }
    .app.day-mode .logo-img {
      background: #FAF6F3;
      border-color: #EFE4DC;
    }
    .app.day-mode .session-title { color: #1E293B; }
    .app.day-mode .live-pill {
      background-color: #FEE2E2;
      color: #DC2626;
      border-color: #FECACA;
    }
    .app.day-mode .subtitle { color: #64748B; }
    .app.day-mode .btn {
      background-color: #FFFFFF;
      color: #1E293B;
      border-color: #E2E8F0;
    }
    .app.day-mode .btn-primary {
      color: #FFFFFF;
      border-color: transparent;
    }
    .app.day-mode .card {
      background-color: rgba(255, 255, 255, 0.96);
      border: 2px solid #EFE4DC;
      box-shadow: 0 24px 64px rgba(45, 36, 30, 0.14);
      color: #1E293B;
    }
    .app.day-mode .card-winner {
      background-color: #FFFFFF;
      border: 4px solid #F26522;
      box-shadow: 0 24px 70px rgba(242, 101, 34, 0.28), 0 0 0 6px rgba(255, 215, 0, 0.32);
    }
    .app.day-mode .badge {
      background-color: #FFF1E8;
      color: #F26522;
      border-color: rgba(242, 101, 34, 0.3);
    }
    .app.day-mode .badge-winner {
      background-color: #F26522;
      background-image: linear-gradient(90deg, #F26522, #F59E0B, #F26522);
      color: #FFFFFF;
      border-color: #FEF08A;
      box-shadow: 0 10px 30px rgba(242, 101, 34, 0.4);
    }
    .app.day-mode .badge-danger {
      background-color: #FEE2E2;
      color: #DC2626;
      border-color: #FECACA;
    }
    .app.day-mode .prize-box {
      background-color: #FAF6F3;
      border: 1px solid #EFE4DC;
    }
    .app.day-mode .prize-label { color: #F26522; }
    .app.day-mode .prize-name { color: #1E293B; }
    .app.day-mode .prize-stock { color: #059669; }
    .app.day-mode .hero-title { color: #0F172A; }
    .app.day-mode .field-label { color: #64748B; }
    .app.day-mode .field-primary {
      color: #0F172A;
      text-shadow: none;
    }
    .app.day-mode .field-secondary { color: #475569; }
    .app.day-mode .kpi {
      background-color: #FAF6F3;
      border-color: #EFE4DC;
    }
    .app.day-mode .kpi-val { color: #0F172A; }
    .app.day-mode .kpi-lbl { color: #64748B; }
    .app.day-mode .countdown-ring {
      border: 6px solid #FFFFFF;
      background-color: #F26522;
      box-shadow: 0 22px 60px rgba(242, 101, 34, 0.45);
    }
    .drawer.day-drawer {
      background-color: #FFFFFF;
      border-left: 1px solid #EFE4DC;
    }
    .drawer.day-drawer .drawer-head { border-bottom-color: #EFE4DC; }
    .drawer.day-drawer .drawer-title { color: #0F172A; }
    .drawer.day-drawer .btn {
      background-color: #F8FAFC;
      color: #1E293B;
      border-color: #E2E8F0;
    }
    .drawer.day-drawer .winner-item {
      background-color: #FAF6F3;
      border-color: #EFE4DC;
    }
    .drawer.day-drawer .winner-name { color: #0F172A; }
    .drawer.day-drawer .winner-prize { color: #F26522; }
    .drawer.day-drawer .winner-time { color: #64748B; }
  </style>
</head>
<body class="day-body">
  <canvas id="confetti-canvas"></canvas>
  <div class="app day-mode" id="app-root">
    <header class="header">
      <div class="brand">
        <img id="brand-logo" class="logo-img" alt="Logo" />
        <div id="brand-fallback" class="logo-fallback">★</div>
        <div class="title-wrap">
          <div class="title-row">
            <div id="session-title" class="session-title">Gran Sorteo en Vivo</div>
            <span class="live-pill">EN VIVO</span>
          </div>
          <div class="subtitle">Modo Smart TV · Sala <strong id="room-label">${safeRoom}</strong></div>
        </div>
      </div>
      <div class="controls">
        <span class="btn" style="cursor:default;"><span id="status-dot" class="status-dot"></span><span id="status-text">Conectando...</span></span>
        <button type="button" id="btn-winners" class="btn btn-primary" style="display:none;">Ganadores (<span id="winners-count">0</span>)</button>
        <button type="button" id="btn-theme" class="btn">Modo Noche</button>
        <button type="button" id="btn-sound" class="btn">Sonido: ON</button>
        <button type="button" id="btn-fs" class="btn">Pantalla Completa</button>
      </div>
    </header>

    <main class="stage" id="stage"></main>
  </div>

  <div id="drawer-backdrop" class="drawer-backdrop"></div>
  <aside id="winners-drawer" class="drawer day-drawer" aria-label="Lista de ganadores">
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
    var stageTheme = 'day';
    try {
      if (window.localStorage && localStorage.getItem('sorteoflow_tv_stage_theme') === 'night') {
        stageTheme = 'night';
      }
    } catch (e) {}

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
    var elBtnTheme = document.getElementById('btn-theme');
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
      playTone(523.25, 0.22, 0.16);
      setTimeout(function () { playTone(659.25, 0.22, 0.16); }, 110);
      setTimeout(function () { playTone(783.99, 0.26, 0.17); }, 220);
      setTimeout(function () { playTone(1046.5, 0.65, 0.19); }, 340);
      setTimeout(function () { playTone(1318.5, 0.80, 0.15); }, 480);
      setTimeout(function () { playTone(1567.9, 0.85, 0.12); }, 480);
    }

    // Festive Multi-Wave Fireworks & Confetti (Pure ES5 Canvas 2D)
    var confettiParticles = [];
    var confettiRunning = false;
    function spawnBurst(cx, cy, count, colors, speedMul) {
      for (var i = 0; i < count; i++) {
        var angle = Math.random() * Math.PI * 2;
        var speed = (2.5 + Math.random() * 6.5) * (speedMul || 1);
        confettiParticles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 2.2,
          g: 0.11,
          size: 7 + Math.random() * 8,
          color: colors[i % colors.length],
          rot: Math.random() * 360,
          vrot: (Math.random() - 0.5) * 14,
          life: 160 + Math.floor(Math.random() * 90)
        });
      }
    }

    function launchConfetti(primary, secondary) {
      var canvas = document.getElementById('confetti-canvas');
      if (!canvas || !canvas.getContext) return;
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      var colors = ['#FFD700', '#FFA500', primary || '#F26522', secondary || '#FCD34D', '#34D399', '#FFFFFF'];

      spawnBurst(canvas.width * 0.5, canvas.height * 0.38, 85, colors, 1.15);
      setTimeout(function () {
        spawnBurst(canvas.width * 0.22, canvas.height * 0.45, 55, colors, 1.0);
        spawnBurst(canvas.width * 0.78, canvas.height * 0.45, 55, colors, 1.0);
      }, 380);
      setTimeout(function () {
        spawnBurst(canvas.width * 0.5, canvas.height * 0.28, 70, colors, 1.1);
      }, 850);

      for (var i = 0; i < 95; i++) {
        confettiParticles.push({
          x: Math.random() * canvas.width,
          y: -20 - Math.random() * 260,
          vx: (Math.random() - 0.5) * 3.5,
          vy: 2.2 + Math.random() * 4.2,
          g: 0.03,
          size: 8 + Math.random() * 7,
          color: colors[i % colors.length],
          rot: Math.random() * 360,
          vrot: (Math.random() - 0.5) * 12,
          life: 240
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
        p.vy += p.g || 0.04;
        p.rot += p.vrot;
        p.life -= 1;
        if (p.y < canvas.height + 40 && p.life > 0) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot * Math.PI / 180);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.55);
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

    function applyStageTheme(primary, secondary, brandBg, isWin) {
      var isDay = stageTheme === 'day';
      document.body.className = isDay ? 'day-body' : '';
      elDrawer.className = (drawerOpen ? 'drawer open' : 'drawer') + (isDay ? ' day-drawer' : '');
      elBtnTheme.innerHTML = isDay ? 'Modo Noche' : 'Modo D&iacute;a';
      var p = primary || '#F26522';
      var sec = secondary || '#FFC23D';
      var bg = brandBg || '#FFF9F4';
      if (isDay) {
        elApp.className = isWin ? 'app day-mode winner-mode' : 'app day-mode';
        elApp.style.backgroundColor = bg;
        if (isWin) {
          elApp.style.backgroundImage = 'radial-gradient(circle at 50% 18%, rgba(255, 215, 0, 0.42) 0%, rgba(255,255,255,0) 56%), linear-gradient(155deg, #FFFFFF 0%, ' + bg + ' 55%, ' + sec + ' 135%)';
        } else {
          elApp.style.backgroundImage = 'radial-gradient(circle at 14% 18%, ' + p + '33 0%, rgba(255,255,255,0) 46%), radial-gradient(circle at 86% 20%, ' + sec + '66 0%, rgba(255,255,255,0) 48%), linear-gradient(160deg, #FFFFFF 0%, ' + bg + ' 62%, ' + sec + '33 100%)';
        }
      } else {
        elApp.className = isWin ? 'app winner-mode' : 'app';
        elApp.style.backgroundColor = '#0A0F1E';
        elApp.style.backgroundImage = '';
      }
    }

    function toggleDrawer(force) {
      drawerOpen = typeof force === 'boolean' ? force : !drawerOpen;
      elDrawer.className = (drawerOpen ? 'drawer open' : 'drawer') + (stageTheme === 'day' ? ' day-drawer' : '');
      elBackdrop.className = drawerOpen ? 'drawer-backdrop open' : 'drawer-backdrop';
    }

    elBtnWinners.onclick = function () { toggleDrawer(); };
    elBtnCloseDrawer.onclick = function () { toggleDrawer(false); };
    elBackdrop.onclick = function () { toggleDrawer(false); };
    elBtnTheme.onclick = function () {
      stageTheme = stageTheme === 'day' ? 'night' : 'day';
      try {
        if (window.localStorage) localStorage.setItem('sorteoflow_tv_stage_theme', stageTheme);
      } catch (e) {}
      if (state) {
        prevPhase = '';
        renderState(state);
      } else {
        applyStageTheme('#F26522', '#FFC23D', '#FFF9F4', false);
        renderWaiting();
      }
    };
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
      applyStageTheme('#F26522', '#FFC23D', '#FFF9F4', false);
      var subColor = stageTheme === 'day' ? '#475569' : '#CBD5E1';
      var codeColor = stageTheme === 'day' ? '#F26522' : '#FCD34D';
      elStage.innerHTML =
        '<div class="card">' +
          '<div class="top-bar"></div>' +
          '<div class="badge">Pantalla Vinculada</div>' +
          '<div class="hero-title">Listo para el Show</div>' +
          '<p style="font-size:20px;color:' + subColor + ';margin-top:8px;">Conectado a la sala <strong style="color:' + codeColor + ';">' + esc(ROOM_CODE) + '</strong>. Esperando se&ntilde;al del organizador...</p>' +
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
      var secondary = cust.secondaryColor || '#FCD34D';
      var brandBg = cust.backgroundColor || '#FFF9F4';
      var isDay = stageTheme === 'day';

      // Fast path during raffling: update ONLY the participant text container (no image/card rebuild)
      if (prevPhase === 'raffling' && s.phase === 'raffling') {
        var fastFields = document.getElementById('tv-fields-container');
        if (fastFields) {
          fastFields.innerHTML = buildFieldsHtml(s);
          playTone(440, 0.035, 0.05);
          return;
        }
      }

      applyStageTheme(primary, secondary, brandBg, s.phase === 'winner');
      elTitle.innerHTML = esc(s.sessionName || 'Gran Sorteo en Vivo');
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
      var wKeySig = winners.length + ':' + (winners[0] ? winners[0].date : '') + ':' + stageTheme;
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
                  '<div class="winner-prize" style="' + (isDay ? 'color:' + esc(primary) + ';' : '') + '">' + esc(w.prizeName) + '</div>' +
                '</div>' +
              '</div>' +
              '<div class="winner-time">' + esc(tStr) + '</div>' +
            '</div>';
        }
        elDrawerList.innerHTML = wHtml || '<p style="color:#94A3B8;text-align:center;padding:24px;">A&uacute;n no hay ganadores.</p>';
      }

      // Sound & festive fireworks cues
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

      var accentColor = isDay ? primary : '#FCD34D';
      var emeraldColor = isDay ? '#059669' : '#6EE7B7';

      // Render main broadcast show stage (full screen!)
      var html = '';
      if (s.phase === 'idle') {
        var prizeHtml = '';
        if (s.selectedPrize) {
          var imgHtml = s.selectedPrize.imageUrl
            ? '<img class="prize-thumb-lg" style="border-color:' + esc(primary) + ';" src="' + esc(s.selectedPrize.imageUrl) + '" alt="Premio" />'
            : '';
          prizeHtml =
            imgHtml +
            '<div class="prize-box">' +
              '<div>' +
                '<div class="prize-label" style="text-align:center;color:' + esc(accentColor) + ';">Pr&oacute;ximo Premio a Sortear</div>' +
                '<div class="prize-name" style="text-align:center;">' + esc(s.selectedPrize.name) + '</div>' +
                '<div class="prize-stock" style="text-align:center;">' + esc(s.selectedPrize.remaining) + ' de ' + esc(s.selectedPrize.total) + ' disponibles</div>' +
              '</div>' +
            '</div>';
        }
        html =
          '<div class="card">' +
            '<div class="top-bar" style="background-image:linear-gradient(90deg,' + esc(primary) + ',#FFD700,' + esc(secondary) + ');"></div>' +
            '<div class="badge" style="' + (isDay ? 'color:' + esc(primary) + ';border-color:' + esc(primary) + ';' : '') + '">&#10024; Sorteo Oficial en Vivo &#10024;</div>' +
            '<div class="hero-title">&iexcl;Prep&aacute;rate para Ganar!</div>' +
            prizeHtml +
            '<div class="kpi-row">' +
              '<div class="kpi"><div class="kpi-val">' + esc(s.availablePoolCount) + '</div><div class="kpi-lbl">Participantes</div></div>' +
              '<div class="kpi"><div class="kpi-val" style="color:' + esc(accentColor) + ';">' + esc(s.totalRemainingPrizes) + '</div><div class="kpi-lbl">Premios Disp.</div></div>' +
              '<div class="kpi"><div class="kpi-val" style="color:' + esc(emeraldColor) + ';">' + esc(winners.length) + '</div><div class="kpi-lbl">Ganadores</div></div>' +
            '</div>' +
          '</div>';
      } else if (s.phase === 'countdown') {
        var pName = s.selectedPrize ? s.selectedPrize.name : '';
        var ringStyle = isDay
          ? 'background-image:linear-gradient(135deg,' + esc(primary) + ',' + esc(secondary) + ');border-color:#FFFFFF;'
          : 'border-color:' + esc(secondary) + ';';
        html =
          '<div class="card">' +
            '<div class="top-bar" style="background-image:linear-gradient(90deg,' + esc(primary) + ',' + esc(secondary) + ');"></div>' +
            (pName ? '<div class="badge" style="' + (isDay ? 'color:' + esc(primary) + ';' : '') + '">Sorteando: ' + esc(pName) + '</div>' : '') +
            '<div class="countdown-ring" style="' + ringStyle + '"><div class="countdown-num">' + esc(s.countdown) + '</div></div>' +
          '</div>';
      } else {
        var prizeTitle = (s.phase === 'winner' && s.latestWinner) ? s.latestWinner.prizeName : (s.selectedPrize ? s.selectedPrize.name : 'Premio');
        var prizeImg = (s.phase === 'winner' && s.latestWinner && s.latestWinner.prizeImageUrl)
          ? s.latestWinner.prizeImageUrl
          : (s.selectedPrize ? s.selectedPrize.imageUrl : null);

        var isWin = s.phase === 'winner';
        var statusBadge = '';
        var trophyBlock = '';
        if (isWin) {
          var winBadgeStyle = isDay
            ? 'background-image:linear-gradient(135deg,' + esc(primary) + ',#F59E0B);color:#FFFFFF;'
            : '';
          statusBadge = '<div class="badge badge-winner" style="' + winBadgeStyle + '">&#9733; &iexcl;FELICIDADES AL GANADOR! &#9733;</div>';
          trophyBlock =
            '<div class="winner-trophy-row">' +
              '<div class="winner-trophy-badge">&#127942;</div>' +
              (prizeImg ? '<img class="prize-thumb" style="width:96px;height:96px;margin:0 10px;border-width:3px;border-color:' + esc(primary) + ';" src="' + esc(prizeImg) + '" alt="Premio" />' : '') +
            '</div>';
        } else if (s.phase === 'al-agua') {
          statusBadge = '<div class="badge badge-danger">&iexcl;AL AGUA!</div>';
        } else if (s.phase === 'raffling') {
          statusBadge = '<div class="badge" style="' + (isDay ? 'color:' + esc(primary) + ';' : '') + '">Girando Ruleta en Vivo...</div>';
        }

        var fieldsHtml = buildFieldsHtml(s);

        var prizeHeaderHtml =
          '<div class="prize-box">' +
            (!isWin && prizeImg ? '<img class="prize-thumb" style="border-color:' + esc(primary) + ';" src="' + esc(prizeImg) + '" alt="Premio" />' : '') +
            '<div>' +
              '<div class="prize-label" style="color:' + esc(accentColor) + ';">' + (isWin ? 'Premio Ganado' : 'Premio en Juego') + '</div>' +
              '<div class="prize-name">' + esc(prizeTitle) + '</div>' +
            '</div>' +
          '</div>';

        var cardBorderStyle = (isWin && isDay) ? 'border-color:' + esc(primary) + ';' : '';
        var topBarStyle = isWin
          ? 'background-image:linear-gradient(90deg,' + esc(primary) + ',#FFD700,' + esc(secondary) + ',#FFD700,' + esc(primary) + ');'
          : 'background-image:linear-gradient(90deg,' + esc(primary) + ',' + esc(secondary) + ');';

        html =
          '<div class="card' + (isWin ? ' card-winner' : '') + '" style="' + cardBorderStyle + '">' +
            '<div class="top-bar' + (isWin ? ' top-bar-winner' : '') + '" style="' + topBarStyle + '"></div>' +
            trophyBlock +
            statusBadge +
            '<div>' + prizeHeaderHtml + '</div>' +
            '<div id="tv-fields-container">' + fieldsHtml + '</div>' +
            (isWin ? '<div class="winner-underline" style="background-image:linear-gradient(90deg,' + esc(primary) + ',#FFD700,' + esc(primary) + ');"></div>' : '') +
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
