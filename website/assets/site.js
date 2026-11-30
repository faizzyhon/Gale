// Gale website: theme toggle, mobile menu, donate links, guide contents highlight, connection strip.

// Your PayPal donation link. Every "Donate" / "Buy me a coffee" button on the site uses this one value.
// Example: "https://www.paypal.com/paypalme/yourname". While it is empty the buttons open the Support page.
const PAYPAL_URL = "https://www.paypal.com/paypalme/faizzyhon";

(function () {
  const root = document.documentElement;
  root.classList.add("js");
  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage blocked: theme just isn't remembered */ } },
  };
  const saved = store.get("gale-theme");
  if (saved === "dark" || saved === "light") root.dataset.theme = saved;

  document.addEventListener("DOMContentLoaded", () => {
    const themeBtn = document.getElementById("theme");
    if (themeBtn) {
      themeBtn.addEventListener("click", () => {
        const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
        root.dataset.theme = dark ? "light" : "dark";
        store.set("gale-theme", root.dataset.theme);
      });
    }

    const menuBtn = document.getElementById("menu");
    const nav = document.getElementById("nav");
    if (menuBtn && nav) {
      menuBtn.addEventListener("click", () => {
        const open = nav.classList.toggle("open");
        menuBtn.setAttribute("aria-expanded", String(open));
      });
    }

    if (PAYPAL_URL) {
      document.querySelectorAll("[data-donate]").forEach((a) => {
        a.href = PAYPAL_URL;
        a.target = "_blank";
        a.rel = "noopener";
      });
    }

    // Guide: highlight the section being read.
    const tocLinks = [...document.querySelectorAll(".toc a[href^='#']")];
    if (tocLinks.length && "IntersectionObserver" in window) {
      const byId = new Map(tocLinks.map((a) => [a.getAttribute("href").slice(1), a]));
      const io = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          tocLinks.forEach((a) => a.classList.remove("active"));
          byId.get(e.target.id)?.classList.add("active");
        });
      }, { rootMargin: "-20% 0px -70% 0px" });
      byId.forEach((_, id) => { const el = document.getElementById(id); if (el) io.observe(el); });
    }

    // Downloads: mark the visitor's system and point the main button at its recommended file.
    const ua = navigator.userAgent;
    const os = /Windows/i.test(ua) ? "windows" : /Mac OS X|Macintosh/i.test(ua) && !/iPhone|iPad/i.test(ua) ? "mac" : /Linux|X11/i.test(ua) && !/Android/i.test(ua) ? "linux" : null;
    if (os) {
      const card = document.querySelector(`[data-os-card="${os}"]`);
      card?.classList.add("mine");
      const first = card?.querySelector(".file-row");
      const main = document.getElementById("dl-main");
      if (first && main) {
        main.href = first.href;
        main.querySelector("span").textContent = "Download for " + { windows: "Windows", mac: "macOS", linux: "Linux" }[os];
        const meta = document.getElementById("dl-meta");
        const small = first.querySelector("small");
        if (meta && small) meta.innerHTML = `${small.textContent} · <a href="#download">Other systems</a>`;
      }
      if (first) {
        document.querySelectorAll("[data-dl-app]").forEach((a) => (a.href = first.href));
      }
      document.querySelectorAll("[data-tabs]").forEach((t) => t.querySelector(`[data-tab="${os}"]`)?.click());
    }

    // Tabs (install guide).
    document.querySelectorAll("[data-tabs]").forEach((box) => {
      const tabs = [...box.querySelectorAll("[data-tab]")];
      tabs.forEach((tab) => tab.addEventListener("click", () => {
        tabs.forEach((t) => t.setAttribute("aria-selected", String(t === tab)));
        box.querySelectorAll("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== tab.dataset.tab));
      }));
    });

    // Copy buttons next to commands.
    document.querySelectorAll("[data-copy]").forEach((btn) => btn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
        btn.textContent = "Copied";
      } catch {
        btn.textContent = "Select and copy";
      }
      setTimeout(() => (btn.textContent = "Copy"), 1600);
    }));

    // Home: eight connections filling at their own pace, like Gale's per-connection view.
    const bars = [...document.querySelectorAll(".strip-bars i")];
    const read = document.getElementById("strip-read");
    if (bars.length && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const rate = bars.map(() => 0.06 + Math.random() * 0.05);
      const done = bars.map((b) => parseFloat(getComputedStyle(b).getPropertyValue("--p")) / 100 || 0.3);
      let last = performance.now();
      const tick = (now) => {
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        let all = 0;
        bars.forEach((b, i) => {
          done[i] = Math.min(1, done[i] + rate[i] * dt);
          b.style.setProperty("--p", (done[i] * 100).toFixed(1) + "%");
          all += done[i];
        });
        const pct = Math.floor((all / bars.length) * 100);
        if (read) read.textContent = pct >= 100 ? "Complete · file verified" : `8 connections · ${pct}%`;
        if (pct >= 100) {
          setTimeout(() => { done.fill(0); rate.forEach((_, i) => (rate[i] = 0.06 + Math.random() * 0.05)); last = performance.now(); requestAnimationFrame(tick); }, 2200);
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }

    // Pro 3D scroll depth (lerped continuous tilt on product shots + staggered 3D card reveals).
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const revealEls = [...document.querySelectorAll(".stats, .cards3 .card, .bench-card, .os-card, .cards2 .card, .dl-card")];
      if (revealEls.length && "IntersectionObserver" in window) {
        revealEls.forEach((el, i) => {
          el.setAttribute("data-3d", "");
          el.style.setProperty("--d", `${(i % 3) * 65}ms`);
        });
        const io3d = new IntersectionObserver((entries) => {
          entries.forEach((e) => {
            if (!e.isIntersecting) return;
            e.target.setAttribute("data-3d", "in");
            io3d.unobserve(e.target);
          });
        }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
        revealEls.forEach((el) => io3d.observe(el));
      }

      const scrollEls = [...document.querySelectorAll(".hero-shot img, .feature figure img.shot, .feature .sim")];
      if (scrollEls.length) {
        const state = scrollEls.map((el) => {
          el.setAttribute("data-scroll-3d", "");
          return { el, rx: 0, ty: 0, s: 1 };
        });
        let rafId = 0;
        const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
        const render = () => {
          rafId = 0;
          const vh = window.innerHeight || 800;
          const rects = state.map((item) => item.el.getBoundingClientRect());
          let moving = false;
          state.forEach((item, idx) => {
            const r = rects[idx];
            const center = r.top + r.height * 0.5;
            const norm = clamp((center - vh * 0.5) / (vh * 0.7), -1, 1);
            const targetRx = norm > 0 ? norm * 7.5 : norm * 4;
            const targetTy = norm > 0 ? norm * 14 : norm * 8;
            const targetS = 1 - Math.abs(norm) * 0.032;
            item.rx += (targetRx - item.rx) * 0.15;
            item.ty += (targetTy - item.ty) * 0.15;
            item.s += (targetS - item.s) * 0.15;
            if (Math.abs(targetRx - item.rx) > 0.02 || Math.abs(targetTy - item.ty) > 0.05 || Math.abs(targetS - item.s) > 0.0004) {
              moving = true;
            } else {
              item.rx = targetRx;
              item.ty = targetTy;
              item.s = targetS;
            }
            item.el.style.setProperty("--rx", `${item.rx.toFixed(2)}deg`);
            item.el.style.setProperty("--ty", `${item.ty.toFixed(2)}px`);
            item.el.style.setProperty("--s", item.s.toFixed(4));
          });
          if (moving) rafId = requestAnimationFrame(render);
        };
        const schedule = () => { if (!rafId) rafId = requestAnimationFrame(render); };
        window.addEventListener("scroll", schedule, { passive: true });
        window.addEventListener("resize", schedule, { passive: true });
        schedule();
      }
    }
  });
})();
