(function () {
  "use strict";
  if (window.__cwaEmbed) return;
  window.__cwaEmbed = true;

  var ID = /^[a-z0-9_-]{1,64}$/i;
  var PATH = /^\/embed\/([a-z0-9]{8,64})(?:\/rides\/[^/]+)?\/?$/i;
  var MIN_HEIGHT = 80;
  var MAX_HEIGHT = 100000;
  var states = new WeakMap();

  function frames() {
    return Array.prototype.slice.call(
      document.querySelectorAll("iframe[data-cwa-embed]"),
    );
  }

  function readHash() {
    var params = new URLSearchParams(window.location.hash.slice(1));
    var ride = params.get("cwa-ride");
    var embed = params.get("cwa-embed");
    return ride && ID.test(ride)
      ? { ride: ride, embed: embed && ID.test(embed) ? embed : null }
      : null;
  }

  function stateOf(frame) {
    var known = states.get(frame);
    if (known) return known;
    var url;
    try {
      url = new URL(frame.src);
    } catch {
      return null;
    }
    var match = PATH.exec(url.pathname);
    if (!match || !/^https?:$/.test(url.protocol)) return null;
    var state = {
      origin: url.origin,
      embed: match[1],
      search: url.search,
      ride: null,
      target: null,
    };
    states.set(frame, state);
    return state;
  }

  function open(frame, state, ride) {
    if (state.ride === ride || !frame.contentWindow) return;
    state.target = ride;
    frame.contentWindow.location.replace(
      state.origin +
        "/embed/" +
        state.embed +
        "/rides/" +
        encodeURIComponent(ride) +
        state.search,
    );
  }

  function followHash() {
    var wanted = readHash();
    if (!wanted) return;
    var all = frames();
    for (var i = 0; i < all.length; i++) {
      var state = stateOf(all[i]);
      if (!state || (wanted.embed && wanted.embed !== state.embed)) continue;
      open(all[i], state, wanted.ride);
      return;
    }
  }

  function writeHash(state) {
    var current = readHash();
    if (!state.ride) {
      if (!current || (current.embed && current.embed !== state.embed)) return;
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname + window.location.search,
      );
      return;
    }
    var hash = "#cwa-ride=" + encodeURIComponent(state.ride);
    if (frames().length > 1) hash += "&cwa-embed=" + state.embed;
    if (window.location.hash !== hash)
      window.history.replaceState(window.history.state, "", hash);
  }

  function onRide(frame, state, message) {
    var ride = message.ride === null ? null : String(message.ride);
    if (ride !== null && !ID.test(ride)) return;
    if (state.target !== null) {
      if (state.target !== ride) return;
      state.target = null;
    }
    var changed = state.ride !== ride;
    state.ride = ride;
    if (changed) writeHash(state);
    if (message.moved === true && frame.getBoundingClientRect().top < 0)
      frame.scrollIntoView({ block: "start" });
  }

  function onMessage(event) {
    var message = event.data;
    if (!message || message.source !== "cwa-embed") return;
    var frame = frames().find(function (candidate) {
      return candidate.contentWindow === event.source;
    });
    var state = frame && stateOf(frame);
    if (!state || event.origin !== state.origin) return;

    if (message.type === "height") {
      var height = Number(message.height);
      if (!isFinite(height)) return;
      frame.style.height =
        Math.ceil(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, height))) + "px";
      return;
    }
    if (message.type === "ride") onRide(frame, state, message);
    if (message.type === "ready") greet(frame);
  }

  function greet(frame) {
    var state = stateOf(frame);
    if (!state || !frame.contentWindow) return;
    frame.contentWindow.postMessage(
      { source: "cwa-embed-host", type: "hello" },
      state.origin,
    );
  }

  function start() {
    followHash();
    frames().forEach(greet);
  }

  window.addEventListener("message", onMessage);
  window.addEventListener("hashchange", followHash);
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", start);
  else start();
})();
