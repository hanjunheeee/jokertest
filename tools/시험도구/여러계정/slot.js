// 칸 화면 도우미 파일, 도구 서버가 칸마다 게임 화면 index.html 맨 앞에 끼워 넣음 (앱 코드는 안 고침)
// 하는 일: Alt+숫자 단축키를 겉 화면에 넘김 · 지금 화면 주소·닉네임 알림 · 겉 화면 말에 따라 소리 끄기·켜기
(function () {
  'use strict';
  if (window.top === window) return; // 칸 주소를 따로 열었으면 아무것도 안 함
  var m = /^p(\d+)\./.exec(location.hostname);
  var slot = m ? Number(m[1]) : 0;
  var send = function (msg) {
    msg.__multi = true;
    msg.slot = slot;
    try { window.parent.postMessage(msg, '*'); } catch (e) { /* 겉 화면 없음 */ }
  };

  // 단축키: Alt+1~9·0 → 그 칸, Alt+G → 모두 보기 (게임 입력칸 글자는 안 가로챔 — Alt 같이 누른 것만)
  window.addEventListener('keydown', function (e) {
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    var d = /^Digit([0-9])$/.exec(e.code);
    var key = d ? d[1] : (e.code === 'KeyG' ? 'grid' : null);
    if (!key) return;
    e.preventDefault();
    e.stopPropagation();
    send({ type: 'key', key: key });
  }, true);

  // 겉 화면에서만 강제 음소거 — React가 muted/volume을 다시 켜도 막음
  var shellMute = false;
  var shellForced = new WeakSet();
  var known = [];
  var remember = function (el) {
    if (known.indexOf(el) === -1) known.push(el);
    if (known.length > 300) known = known.slice(-200);
  };
  var forceElSilent = function (el) {
    remember(el);
    shellForced.add(el);
    try {
      if (el.volume > 0) el.volume = 0;
      if (!el.muted) el.muted = true;
    } catch (e) { /* 무시 */ }
  };
  var applyShellMute = function (el) {
    if (shellMute) forceElSilent(el);
    else if (shellForced.has(el)) shellForced.delete(el);
  };
  var scanMedia = function (root) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('audio,video').forEach(applyShellMute);
  };
  var sweepShellMute = function () {
    if (!shellMute) return;
    scanMedia(document);
    known.forEach(applyShellMute);
  };

  (function patchMediaProps() {
    var proto = HTMLMediaElement.prototype;
    var mutedDesc = Object.getOwnPropertyDescriptor(proto, 'muted');
    var volumeDesc = Object.getOwnPropertyDescriptor(proto, 'volume');
    if (!mutedDesc || !mutedDesc.set) return;
    var setMuted = mutedDesc.set;
    var getMuted = mutedDesc.get;
    Object.defineProperty(proto, 'muted', {
      configurable: true,
      enumerable: mutedDesc.enumerable,
      get: function () { return getMuted.call(this); },
      set: function (v) {
        if (shellMute) {
          forceElSilent(this);
          setMuted.call(this, true);
          return;
        }
        setMuted.call(this, v);
      },
    });
    if (volumeDesc && volumeDesc.set) {
      var setVolume = volumeDesc.set;
      var getVolume = volumeDesc.get;
      Object.defineProperty(proto, 'volume', {
        configurable: true,
        enumerable: volumeDesc.enumerable,
        get: function () { return getVolume.call(this); },
        set: function (v) {
          if (shellMute) {
            forceElSilent(this);
            setVolume.call(this, 0);
            return;
          }
          setVolume.call(this, v);
        },
      });
    }
    var play = proto.play;
    proto.play = function () {
      applyShellMute(this);
      return play.apply(this, arguments);
    };
  })();

  if (typeof MutationObserver === 'function') {
    var mediaMo = new MutationObserver(function (mutations) {
      if (!shellMute) return;
      for (var i = 0; i < mutations.length; i += 1) {
        var added = mutations[i].addedNodes;
        for (var j = 0; j < added.length; j += 1) {
          var node = added[j];
          if (node.nodeType !== 1) continue;
          if (node.tagName === 'AUDIO' || node.tagName === 'VIDEO') applyShellMute(node);
          else scanMedia(node);
        }
      }
    });
    mediaMo.observe(document.documentElement, { childList: true, subtree: true });
  }

  var setShellMute = function (value) {
    shellMute = Boolean(value);
    sweepShellMute();
  };

  // 지금 화면 주소·로그인 닉네임 (앱 로그인 저장 칸 auth-storage에서 읽기만 함)
  var infoPath = location.pathname + location.search;
  var emitNavigated = function () {
    var path = location.pathname + location.search;
    if (path === infoPath) return;
    infoPath = path;
    send({ type: 'navigated', path: path });
  };
  var info = function () {
    var name = null;
    var loggedIn = false;
    try {
      var saved = JSON.parse(localStorage.getItem('auth-storage') || 'null');
      var user = saved && saved.state && saved.state.user;
      loggedIn = Boolean(saved && saved.state && saved.state.isLoggedIn && user);
      name = user ? (user.nickname || user.name || null) : null;
    } catch (e) { /* 못 읽으면 비움 */ }
    emitNavigated();
    send({ type: 'info', path: infoPath, name: name, loggedIn: loggedIn });
    if (shellMute) sweepShellMute();
  };
  setInterval(info, 1500);
  window.addEventListener('load', info);

  (function patchHistory() {
    var ps = history.pushState;
    var rs = history.replaceState;
    history.pushState = function () {
      var out = ps.apply(history, arguments);
      emitNavigated();
      if (shellMute) sweepShellMute();
      return out;
    };
    history.replaceState = function () {
      var out = rs.apply(history, arguments);
      emitNavigated();
      if (shellMute) sweepShellMute();
      return out;
    };
    window.addEventListener('popstate', function () {
      emitNavigated();
      if (shellMute) sweepShellMute();
    });
  })();

  // 겉 화면이 보내는 말 (겉 화면 주소에서 온 것만)
  window.addEventListener('message', function (e) {
    if (e.source !== window.parent || !e.data || e.data.__multi !== true) return;
    if (!/^http:\/\/multi\.localhost(:\d+)?$/.test(e.origin)) return;
    if (e.data.type === 'mute') setShellMute(e.data.muted);
    else if (e.data.type === 'reload') location.reload();
    else if (e.data.type === 'focus') window.focus();
    else if (e.data.type === 'ping') info();
  });
  send({ type: 'hello' });
})();