// 관람 칸 화면 도우미 파일, server.js가 칸마다 PC 화면 index.html 맨 앞에 끼워 넣음 (앱 코드는 안 고침)
// 하는 일: 단축키 넘김 · 화면 주소·닉네임 알림 · 소리 끄기·켜기 · 클릭 자리 금색 파동+꼬리표 표시
(function () {
  'use strict';

  var CLICK_STYLE_ID = '__theater-click-style';

  // 파동 애니메이션 스타일 한 번만 끼우기 — 반복 클릭마다 style 태그가 쌓이지 않게 함
  function ensureClickStyle() {
    if (document.getElementById(CLICK_STYLE_ID)) return;
    var style = document.createElement('style');
    style.id = CLICK_STYLE_ID;
    style.textContent =
      '@keyframes __theaterRippleOuter{0%{transform:translate(-50%,-50%) scale(.35);opacity:.95}100%{transform:translate(-50%,-50%) scale(2.1);opacity:0}}' +
      '@keyframes __theaterRippleInner{0%{transform:translate(-50%,-50%) scale(.25);opacity:1}100%{transform:translate(-50%,-50%) scale(1.35);opacity:0}}' +
      '@keyframes __theaterLabelFade{0%{opacity:0;transform:translate(-50%,4px)}18%{opacity:1;transform:translate(-50%,0)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-4px)}}' +
      '.__theater-click-wrap{position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:2147483647}' +
      '.__theater-click-outer{position:absolute;left:0;top:0;width:44px;height:44px;border-radius:50%;border:2.5px solid #fbbf24;box-shadow:0 0 12px rgba(251,191,36,.65);animation:__theaterRippleOuter var(--dur,650ms) ease-out forwards}' +
      '.__theater-click-inner{position:absolute;left:0;top:0;width:24px;height:24px;border-radius:50%;border:2px solid #fde68a;background:rgba(251,191,36,.22);animation:__theaterRippleInner var(--dur,650ms) ease-out forwards}' +
      '.__theater-click-dot{position:absolute;left:0;top:0;width:8px;height:8px;border-radius:50%;background:#f59e0b;transform:translate(-50%,-50%);box-shadow:0 0 6px #fbbf24}' +
      '.__theater-click-label{position:absolute;left:0;padding:3px 8px;border-radius:999px;background:rgba(17,24,39,.92);color:#fde68a;border:1px solid #f59e0b;font:600 12px/1.3 "Malgun Gothic","Apple SD Gothic Neo",system-ui,sans-serif;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.45);animation:__theaterLabelFade var(--dur,650ms) ease-out forwards}';
    (document.head || document.documentElement).appendChild(style);
  }

  // 자동 클릭 자리를 사람 눈으로 보게 금색 이중 파동 + 꼬리표를 띄웠다가 지움
  window.__theaterShowClick = function (x, y, label, durationMs) {
    ensureClickStyle();
    var dur = Number(durationMs) > 0 ? Number(durationMs) : 650;
    var wrap = document.createElement('div');
    wrap.className = '__theater-click-wrap';
    wrap.setAttribute('data-theater-click', '1');
    wrap.style.left = Number(x) + 'px';
    wrap.style.top = Number(y) + 'px';
    wrap.style.setProperty('--dur', dur + 'ms');

    var outer = document.createElement('div');
    outer.className = '__theater-click-outer';
    var inner = document.createElement('div');
    inner.className = '__theater-click-inner';
    var dot = document.createElement('div');
    dot.className = '__theater-click-dot';
    wrap.appendChild(outer);
    wrap.appendChild(inner);
    wrap.appendChild(dot);

    if (typeof label === 'string' && label.trim()) {
      var tag = document.createElement('div');
      tag.className = '__theater-click-label';
      // 위쪽 화면 끝에 바짝 붙은 클릭은 꼬리표를 아래로 내려 잘림 막기
      tag.style.top = Number(y) < 42 ? '20px' : '-34px';
      tag.textContent = label.trim();
      wrap.appendChild(tag);
    }

    var host = document.body || document.documentElement;
    if (!host) return;
    host.appendChild(wrap);
    setTimeout(function () {
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
    }, dur);
  };

  // 칸 주소를 단독으로 열었으면 겉 화면 연동은 건너뜀
  if (window.top === window) return;

  var m = /^p(\d+)\./.exec(location.hostname);
  var slot = m ? Number(m[1]) : 0;
  var send = function (msg) {
    msg.__multi = true;
    msg.slot = slot;
    try { window.parent.postMessage(msg, '*'); } catch (e) { /* 겉 화면 없음 */ }
  };

  // 단축키 넘김: Alt+숫자·Alt+G는 항상 겉 화면으로, 입력칸 밖 Space는 일시정지 토글로 넘김
  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey) return;
    if (e.code === 'Space' && !e.altKey) {
      var t = e.target;
      var tag = t && t.tagName ? t.tagName.toUpperCase() : '';
      var editable = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A' || (t && t.isContentEditable);
      if (editable) return;
      e.preventDefault();
      send({ type: 'key', key: 'space' });
      return;
    }
    if (!e.altKey) return;
    var d = /^Digit([0-9])$/.exec(e.code);
    var key = d ? d[1] : (e.code === 'KeyG' ? 'grid' : null);
    if (!key) return;
    e.preventDefault();
    e.stopPropagation();
    send({ type: 'key', key: key });
  }, true);

  // 지금 화면 주소·로그인 닉네임 (앱 auth-storage에서 읽기만 함)
  var info = function () {
    var name = null;
    var loggedIn = false;
    try {
      var saved = JSON.parse(localStorage.getItem('auth-storage') || 'null');
      var user = saved && saved.state && saved.state.user;
      loggedIn = Boolean(saved && saved.state && saved.state.isLoggedIn && user);
      name = user ? (user.nickname || user.name || null) : null;
    } catch (e) { /* 못 읽으면 비움 */ }
    send({ type: 'info', path: location.pathname + location.search, name: name, loggedIn: loggedIn });
  };
  setInterval(info, 1500);
  window.addEventListener('load', info);

  // 소리 끄기: 재생 요소 원래 muted 값을 기억해 두고 켤 때 되돌림
  var muted = false;
  var known = [];
  var original = new WeakMap();
  var apply = function (el) {
    if (muted) {
      if (!original.has(el)) original.set(el, el.muted);
      el.muted = true;
    } else if (original.has(el)) {
      el.muted = original.get(el);
      original.delete(el);
    }
  };
  var remember = function (el) {
    if (known.indexOf(el) === -1) known.push(el);
    if (known.length > 300) known = known.slice(-200);
  };
  var play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    remember(this);
    apply(this);
    return play.apply(this, arguments);
  };
  var setMuted = function (value) {
    muted = Boolean(value);
    document.querySelectorAll('audio,video').forEach(remember);
    known.forEach(apply);
  };

  // 겉 화면에서 온 명령 처리 (multi.localhost 출처만 믿음)
  window.addEventListener('message', function (e) {
    if (e.source !== window.parent || !e.data || e.data.__multi !== true) return;
    if (!/^http:\/\/multi\.localhost(:\d+)?$/.test(e.origin)) return;
    if (e.data.type === 'mute') setMuted(e.data.muted);
    else if (e.data.type === 'reload') location.reload();
    else if (e.data.type === 'focus') window.focus();
    else if (e.data.type === 'ping') info();
    else if (e.data.type === 'showClick') window.__theaterShowClick(e.data.x, e.data.y, e.data.label, e.data.durationMs);
  });

  send({ type: 'hello' });
})();
