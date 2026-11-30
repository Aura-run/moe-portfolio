(function () {
  "use strict";

  var root = document.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ── Theme ────────────────────────────────────────────────────────── */
  function applyTheme(theme) {
    root.setAttribute("data-theme", theme);
    document.querySelectorAll("[data-theme-set]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-theme-set") === theme));
    });
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "light" ? "#ffffff" : "#000000");
    try { localStorage.setItem("theme", theme); } catch (e) { /* storage unavailable: theme still applies for this visit */ }
    scene.refreshInk();
  }
  document.querySelectorAll("[data-theme-set]").forEach(function (b) {
    b.addEventListener("click", function () { applyTheme(b.getAttribute("data-theme-set")); });
  });

  /* ── Header: condenses over the first 120px of scroll ─────────────── */
  var header = document.getElementById("header");
  function onScroll() {
    var p = Math.min(window.scrollY / 120, 1);
    header.style.setProperty("--condense", p.toFixed(3));
    header.style.setProperty("--backdrop", p.toFixed(3));
    header.setAttribute("data-scrolled", String(p > 0));
    if (window.scrollY < window.innerHeight * 0.4) {
      document.querySelectorAll("[data-nav]").forEach(function (a) { a.setAttribute("data-active", "false"); });
    }
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ── Active nav link ──────────────────────────────────────────────── */
  var links = {};
  document.querySelectorAll("[data-nav]").forEach(function (a) { links[a.getAttribute("data-nav")] = a; });
  if ("IntersectionObserver" in window) {
    var navIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        Object.keys(links).forEach(function (k) { links[k].setAttribute("data-active", String(k === en.target.id)); });
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    Object.keys(links).forEach(function (k) { var s = document.getElementById(k); if (s) navIO.observe(s); });
  }

  /* ── Reveal on scroll ─────────────────────────────────────────────── */
  var revealEls = document.querySelectorAll("[data-reveal]");
  if (reduceMotion || !("IntersectionObserver" in window)) {
    revealEls.forEach(function (el) { el.classList.add("in"); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.05 });
    revealEls.forEach(function (el) { io.observe(el); });
  }

  /* ── Hero scene: a pixelated ribbon of light, drawn on a coarse grid ─
     Greyscale only, takes its colour from --ink-1 so it follows the theme.
     Pauses when off-screen or when the tab is hidden; one static frame under
     reduced motion. */
  var scene = (function () {
    var canvas = document.getElementById("scene");
    var noop = { refreshInk: function () {} };
    if (!canvas || !canvas.getContext) return noop;
    var ctx = canvas.getContext("2d");
    var W = 0, H = 0, dpr = 1, cell = 9, ink = "255,255,255", visible = true, raf = 0, last = 0, t = 0;

    function readInk() {
      var v = getComputedStyle(root).getPropertyValue("--ink-1").trim().toLowerCase();
      ink = (v === "#000" || v === "#000000") ? "0,0,0" : "255,255,255";
    }
    function resize() {
      var r = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(1, Math.floor(r.width)); H = Math.max(1, Math.floor(r.height));
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cell = W < 700 ? 7 : 9;
      draw(t);
    }
    function draw(time) {
      ctx.clearRect(0, 0, W, H);
      var cols = Math.ceil(W / cell), rows = Math.ceil(H / cell);
      var startCol = Math.floor(cols * (W < 900 ? 0.05 : 0.35));
      for (var c = startCol; c < cols; c++) {
        var x = c * cell;
        var u = (c - startCol) / Math.max(1, cols - startCol); // 0 → 1 across the ribbon
        var centre = H * 0.52
          + Math.sin(u * 5.2 + time * 0.55) * H * 0.13
          + Math.sin(u * 2.1 - time * 0.33) * H * 0.09;
        var width = H * (0.035 + 0.05 * (0.5 + 0.5 * Math.sin(u * 3.4 + time * 0.4)));
        var edge = Math.min(1, u * 4) * Math.min(1, (1 - u) * 5);
        var r0 = Math.max(0, Math.floor((centre - width * 3.2) / cell));
        var r1 = Math.min(rows, Math.ceil((centre + width * 3.2) / cell));
        for (var r = r0; r < r1; r++) {
          var dy = (r * cell + cell / 2 - centre) / width;
          var a = Math.exp(-dy * dy * 0.5) * edge;
          // a little coarse flicker so the blocks read as rendered, not drawn
          a *= 0.82 + 0.18 * Math.sin(c * 12.9898 + r * 78.233 + time * 1.7);
          if (a < 0.03) continue;
          ctx.fillStyle = "rgba(" + ink + "," + (a * 0.85).toFixed(3) + ")";
          ctx.fillRect(x, r * cell, cell - 1, cell - 1);
        }
      }
    }
    function loop(now) {
      raf = 0;
      if (!visible || document.hidden) return;
      if (now - last > 33) { t += (now - last) / 1000; last = now; draw(t); }
      else if (!last) { last = now; }
      raf = requestAnimationFrame(loop);
    }
    function start() { if (!reduceMotion && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); } }

    readInk(); resize();
    window.addEventListener("resize", resize);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible) start(); }).observe(canvas);
    }
    document.addEventListener("visibilitychange", function () { if (!document.hidden) start(); });
    start();
    return { refreshInk: function () { readInk(); draw(t); } };
  })();

  // Sync the toggle with the theme set before first paint.
  applyTheme(root.getAttribute("data-theme") === "light" ? "light" : "dark");
})();
