/* EverBank FAR · People Ops (web)
   Runs before the app. Signs the person in with an e-mail code, loads the
   files that hold people data from the database (they are never part of the
   public site), and gives the tracker a "data file" that reads and saves the
   shared document in the database instead of OneDrive.

   window.__poSupa = {
     ready      Promise, resolves when signed in and the data is reachable
     dataHandle looks like a FileSystemFileHandle to the tracker
     member     { email, emp_id, name, role, tracker }
     testMode   true until the Director switches the web version live: the
                team's OneDrive folders are not touched while testing
     signOut()
   } */
(function () {
  "use strict";
  var SB_URL = "https://qsawzayfrbimcdmxfqnh.supabase.co";
  var SB_KEY = "sb_publishable_CCygZAVGepB4G0BFVP9sbg_d2AcfaDv";
  var DOC = "main";
  var FILE_NAME = "EverBank-People-Ops-data.json";
  var DOMAIN = "@protivitiglobal.in";

  /* Stage 1 is the tracker only; the team keeps the check-in file for now
     (index.html opens the tracker half whenever this script is present). */
  try { localStorage.setItem("everbank-po-mode-v1", "tracker"); } catch (e) {}

  var resolveReady;
  var po = window.__poSupa = {
    ready: new Promise(function (r) { resolveReady = r; }),
    dataHandle: null, member: null, email: "", testMode: true, client: null,
    signOut: signOut
  };

  /* The data file never comes from a picker on the web: it lives in the database. */
  var abort = function () { return Promise.reject(new DOMException("Not used in the web version", "AbortError")); };
  try { window.showOpenFilePicker = abort; window.showSaveFilePicker = abort; } catch (e) {}

  /* ── Screen ──────────────────────────────────────────────────────────── */
  var css = "" +
    "#swd-gate{position:fixed;inset:0;z-index:2147483000;background:#000E24;display:flex;align-items:center;justify-content:center;padding:24px;font-family:'Segoe UI',Calibri,Arial,sans-serif;color:#fff;transition:opacity .35s}" +
    "#swd-gate .card{width:100%;max-width:420px;background:#0B2341;border-radius:16px;padding:32px 30px;box-shadow:0 30px 80px rgba(0,0,0,.45)}" +
    "#swd-gate .brand{font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:#7FB2E5;font-weight:700}" +
    "#swd-gate h1{margin:8px 0 6px;font-size:24px;line-height:30px;font-weight:700}" +
    "#swd-gate p{margin:0 0 18px;font-size:14px;line-height:21px;color:#b9c8d8}" +
    "#swd-gate input{width:100%;box-sizing:border-box;height:46px;border-radius:10px;border:1px solid #2c4a6e;background:#071a33;color:#fff;font-size:16px;padding:0 14px;outline:none}" +
    "#swd-gate input:focus{border-color:#0072CE}" +
    "#swd-gate input.code{letter-spacing:.4em;font-size:22px;text-align:center;font-family:Consolas,monospace}" +
    "#swd-gate button{width:100%;height:46px;margin-top:12px;border:0;border-radius:10px;background:#0072CE;color:#fff;font-size:15px;font-weight:700;cursor:pointer}" +
    "#swd-gate button:disabled{opacity:.55;cursor:default}" +
    "#swd-gate button.link{background:transparent;color:#7FB2E5;font-weight:600;height:34px}" +
    "#swd-gate .err{min-height:20px;margin-top:10px;font-size:13px;color:#ff9aa6}" +
    "#swd-gate .ok{margin-top:10px;font-size:13px;color:#7fd0b8}" +
    "#swd-gate .spin{width:34px;height:34px;border:3px solid rgba(255,255,255,.18);border-top-color:#7FB2E5;border-radius:50%;animation:swdspin .9s linear infinite;margin:6px 0 16px}" +
    "#swd-gate .file{display:block;margin-top:12px;padding:14px;border:1px dashed #2c4a6e;border-radius:10px;font-size:13px;color:#b9c8d8}" +
    "#swd-gate ul{margin:0 0 16px;padding-left:18px;font-size:13px;line-height:20px;color:#b9c8d8}" +
    "#swd-gate .foot{margin-top:18px;font-size:11.5px;color:#6f8aa6}" +
    "#swd-test{position:fixed;left:12px;bottom:12px;z-index:2147482000;background:#C77700;color:#fff;font:600 12px 'Segoe UI',Arial,sans-serif;padding:6px 12px;border-radius:14px;box-shadow:0 2px 8px rgba(0,0,0,.2)}" +
    "@keyframes swdspin{to{transform:rotate(360deg)}}";
  var gate, card;
  function mount() {
    if (gate) return;
    var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    gate = document.createElement("div"); gate.id = "swd-gate";
    card = document.createElement("div"); card.className = "card";
    gate.appendChild(card);
    (document.body || document.documentElement).appendChild(gate);
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function show(html) { mount(); card.innerHTML = '<div class="brand">EverBank FAR &middot; People Ops</div>' + html; }
  function busy(msg) { show('<div class="spin"></div><h1 style="font-size:19px">' + esc(msg) + '</h1>'); }
  function hide() {
    if (!gate) return;
    gate.style.opacity = "0";
    setTimeout(function () { if (gate && gate.parentNode) gate.parentNode.removeChild(gate); gate = null; }, 400);
  }
  function $(id) { return document.getElementById(id); }

  /* ── Supabase ────────────────────────────────────────────────────────── */
  if (!window.supabase || !window.supabase.createClient) {
    document.addEventListener("DOMContentLoaded", function () {
      show('<h1>Could not start</h1><p>The sign-in service did not load. Check the internet connection and refresh the page.</p>');
    });
    return;
  }
  var sb = po.client = window.supabase.createClient(SB_URL, SB_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: "swd-everbank-auth" }
  });

  function askEmail(msg) {
    show('<h1>Sign in</h1><p>Use your Protiviti e-mail. We send you a sign-in link — no password needed.</p>' +
      '<input id="swd-email" type="email" autocomplete="email" placeholder="name' + DOMAIN + '">' +
      '<button id="swd-send">Send me the sign-in link</button><div class="err" id="swd-err">' + esc(msg || "") + '</div>' +
      '<div class="foot">You stay signed in on this device until you sign out.</div>');
    var inp = $("swd-email"), btn = $("swd-send");
    try { inp.value = localStorage.getItem("swd-last-email") || ""; } catch (e) {}
    inp.focus();
    var go = function () {
      var email = String(inp.value || "").trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { $("swd-err").textContent = "Type your full e-mail address."; return; }
      if (email.slice(-DOMAIN.length) !== DOMAIN) { $("swd-err").textContent = "Use your " + DOMAIN + " address."; return; }
      btn.disabled = true; btn.textContent = "Sending…";
      sb.auth.signInWithOtp({ email: email, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } })
        .then(function (r) {
          if (r.error) {
            btn.disabled = false; btn.textContent = "Send me the sign-in link";
            $("swd-err").textContent = /rate|limit|seconds/i.test(r.error.message)
              ? "Too many sign-in e-mails sent just now. Wait a few minutes, or use the link in the last e-mail you received."
              : r.error.message;
            return;
          }
          try { localStorage.setItem("swd-last-email", email); } catch (e) {}
          askCode(email);
        });
    };
    btn.onclick = go;
    inp.onkeydown = function (e) { if (e.key === "Enter") go(); };
  }

  function askCode(email, msg) {
    show('<h1>Check your e-mail</h1><p>We sent a sign-in e-mail to <b>' + esc(email) + '</b> (from Supabase Auth). It can take a minute; look in Junk too.</p>' +
      '<p><b>Click the link in that e-mail.</b> If it opens in another tab, this page signs you in by itself.</p>' +
      '<p style="margin-bottom:8px">If the e-mail shows a 6-digit code instead, type it here:</p>' +
      '<input id="swd-code" class="code" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="••••••">' +
      '<button id="swd-verify">Sign in with the code</button><button class="link" id="swd-back">Use a different e-mail or send again</button>' +
      '<div class="err" id="swd-err">' + esc(msg || "") + '</div>');
    var inp = $("swd-code"), btn = $("swd-verify");
    var go = function () {
      var code = String(inp.value || "").replace(/\D/g, "");
      if (code.length < 6) { $("swd-err").textContent = "Type the code from the e-mail, or click the link in it."; return; }
      btn.disabled = true; btn.textContent = "Checking…";
      sb.auth.verifyOtp({ email: email, token: code, type: "email" }).then(function (r) {
        if (r.error) { btn.disabled = false; btn.textContent = "Sign in with the code"; $("swd-err").textContent = "That code did not work. Click the link in the e-mail, or go back and send a new one."; return; }
        afterSignIn(r.data.session);
      });
    };
    btn.onclick = go;
    inp.onkeydown = function (e) { if (e.key === "Enter") go(); };
    $("swd-back").onclick = function () { askEmail(); };
  }

  function signOut() {
    try { localStorage.removeItem("everbank-po-session-v1"); } catch (e) {}
    return sb.auth.signOut().then(function () { location.reload(); });
  }

  /* ── Gzip, so each save and read moves ~250 KB instead of ~2.4 MB ─────── */
  function b64(buf) {
    var a = new Uint8Array(buf), s = "";
    for (var i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function gz(text) {
    var cs = new CompressionStream("gzip");
    return new Response(new Blob([text]).stream().pipeThrough(cs)).arrayBuffer().then(b64);
  }
  function gunz(s) {
    var bin = atob(s), a = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  }

  /* ── The "file" the tracker reads and writes ──────────────────────────── */
  var cache = { version: -1, text: "" };
  var meta = { version: 0, saved_at: null, size: 0 };
  function readMeta() {
    return sb.from("app_state").select("version,saved_at,size_bytes").eq("id", DOC).maybeSingle().then(function (r) {
      if (r.error) throw new Error(r.error.message);
      meta = r.data ? { version: r.data.version, saved_at: r.data.saved_at, size: r.data.size_bytes || 0 } : { version: 0, saved_at: null, size: 0 };
      return meta;
    });
  }
  function readText() {
    if (meta.version === cache.version) return Promise.resolve(cache.text);
    return sb.from("app_state").select("version,saved_at,data_gz").eq("id", DOC).maybeSingle().then(function (r) {
      if (r.error) throw new Error(r.error.message);
      if (!r.data || !r.data.data_gz) { cache = { version: 0, text: "" }; return ""; }
      return gunz(r.data.data_gz).then(function (t) {
        cache = { version: r.data.version, text: t };
        meta.version = r.data.version; meta.saved_at = r.data.saved_at;
        return t;
      });
    });
  }
  function saveText(txt) {
    return gz(txt).then(function (g) {
      return sb.rpc("save_state", { p_id: DOC, p_expected: Math.max(0, cache.version), p_data_gz: g, p_size: txt.length });
    }).then(function (r) {
      if (r.error) throw new Error(r.error.message);
      var d = r.data || {};
      if (!d.ok) {
        var e = new Error("Someone else saved first" + (d.saved_by ? " (" + d.saved_by + ")" : "") + " — reading their copy and saving again.");
        e.conflict = true; cache.version = -1; throw e;
      }
      cache = { version: d.version, text: txt };
      meta = { version: d.version, saved_at: d.saved_at, size: txt.length };
      return d;
    });
  }
  var handle = {
    kind: "file", name: FILE_NAME, __supa: true,
    queryPermission: function () { return Promise.resolve("granted"); },
    requestPermission: function () { return Promise.resolve("granted"); },
    isSameEntry: function (o) { return Promise.resolve(o === handle); },
    getFile: function () {
      return readMeta().then(function (m) {
        return {
          name: FILE_NAME, type: "application/json", size: m.size,
          lastModified: m.saved_at ? Date.parse(m.saved_at) : 0,
          text: readText
        };
      });
    },
    createWritable: function () {
      var buf = "";
      return Promise.resolve({
        write: function (x) {
          if (typeof x === "string") { buf += x; return Promise.resolve(); }
          if (x && x.type === "write") {
            if (!x.position) buf = "";
            if (typeof x.data === "string") { buf += x.data; return Promise.resolve(); }
            return new Blob([x.data]).text().then(function (t) { buf += t; });
          }
          if (x instanceof Blob) return x.text().then(function (t) { buf += t; });
          return Promise.resolve();
        },
        truncate: function () { return Promise.resolve(); },
        abort: function () { buf = ""; return Promise.resolve(); },
        close: function () { return saveText(buf); }
      });
    }
  };
  po.dataHandle = handle;
  po.readMeta = readMeta;

  /* ── After sign-in ───────────────────────────────────────────────────── */
  function runScript(name, content) {
    try { (0, eval)(content + "\n//# sourceURL=db/" + name); } catch (e) { console.error("[web] asset " + name + " failed", e); }
  }

  function afterSignIn(session) {
    if (!session) { askEmail(); return; }
    var email = String(session.user.email || "").toLowerCase();
    if (po.email === email && (po.member || po.opening)) return;
    po.email = email; po.opening = true;
    if (/access_token|refresh_token|type=magiclink|type=signup/.test(location.hash)) {
      try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    }
    busy("Opening the tracker…");
    sb.from("members").select("email,emp_id,name,role,tracker").eq("email", email).maybeSingle().then(function (r) {
      var m = r.data;
      if (r.error || !m || !m.tracker) {
        show('<h1>No access yet</h1><p><b>' + esc(email) + '</b> is signed in, but is not on the tracker list. Ask the Project Director to add you.</p>' +
          '<p>Team check-ins still use the tracker file for now.</p><button id="swd-out">Sign out</button>');
        $("swd-out").onclick = signOut;
        return;
      }
      po.member = m;
      var director = m.role === "Project Director" || m.role === "Project MD";
      return Promise.all([
        sb.from("assets").select("name,content"),
        readMeta()
      ]).then(function (res) {
        var assets = (res[0].data || []);
        var byName = {};
        assets.forEach(function (a) { byName[a.name] = a.content; });
        po.testMode = String(byName["mode"] || "test").trim() !== "live";
        var empty = !res[1].version;
        var missing = !byName["production-data.js"];
        if (/#setup/i.test(location.hash) && director) return setup(byName, empty);
        if ((empty || missing) && director) return setup(byName, empty);
        if (empty || missing) {
          show('<h1>Being set up</h1><p>The web tracker has no data yet. The Project Director brings it in once; try again later.</p><button id="swd-out">Sign out</button>');
          $("swd-out").onclick = signOut;
          return;
        }
        ["email-seed.js", "tracker-data.js", "production-data.js"].forEach(function (n) { if (byName[n]) runScript(n, byName[n]); });
        if (po.testMode) {
          /* While testing, the web copy never touches the team's OneDrive
             folders: picking Submissions would make it take check-ins the
             file version still needs. */
          try { window.showDirectoryPicker = abort; } catch (e) {}
          var tag = document.createElement("div"); tag.id = "swd-test";
          tag.textContent = "Web version · test copy (data brought in " + new Date(res[1].saved_at || Date.now()).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) + ")";
          tag.title = "Changes here do not reach the tracker file or the team. Real work still happens in the file until the Director switches this live.";
          document.body.appendChild(tag);
        }
        resolveReady(po);
        setTimeout(hide, 600);
      });
    }).catch(function (e) {
      show('<h1>Could not open</h1><p>' + esc(e && e.message) + '</p><button id="swd-retry">Try again</button>');
      $("swd-retry").onclick = function () { location.reload(); };
    });
  }

  /* ── One-time setup by the Director: bring in the current file ─────────── */
  function readFile(f) { return f.text(); }
  function bundleAssets(html) {
    /* The tracker file is a bundle: its parts sit gzip-compressed in a JSON
       manifest. Pull out the alert history, the attendance seed and the e-mail list. */
    var m = html.match(/<script type="__bundler\/manifest">([\s\S]*?)<\/script>/);
    if (!m) return Promise.reject(new Error("That is not the tracker file."));
    var man = JSON.parse(m[1]);
    var jobs = Object.keys(man).map(function (k) {
      var v = man[k];
      var p = v.compressed ? gunz(v.data) : Promise.resolve(decodeURIComponent(escape(atob(v.data))));
      return p.then(function (t) { return t; }, function () { return ""; });
    });
    return Promise.all(jobs).then(function (parts) {
      var out = {};
      parts.forEach(function (t) {
        if (/^\s*window\.__TRACKER_REAL\s*=/.test(t)) out["tracker-data.js"] = t;
        else if (/^(\s*\/\/[^\n]*\n)*\s*window\.__PROD_REAL\s*=/.test(t)) out["production-data.js"] = t;
        else { var e = t.match(/const EMAIL_SEED = (\{[\s\S]*?\});/); if (e) out["email-seed.js"] = "window.__EMAIL_SEED = " + e[1] + ";"; }
      });
      if (!out["production-data.js"] || !out["tracker-data.js"]) throw new Error("The alert history was not found inside that tracker file.");
      return out;
    });
  }
  function setup(byName, empty) {
    show('<h1>' + (empty ? "Bring in the data" : "Bring in the latest data") + '</h1>' +
      '<p>' + (empty ? "One time only. " : "This replaces what the web version holds with the file version’s latest data. ") +
      'Pick the two files one after the other \u2014 they can be in different folders.</p>' +
      '<label class="file"><b style="color:#fff">1. The data file</b> \u00b7 EverBank-People-Ops-data.json (in the People Ops folder)<br><input id="swd-fj" type="file" accept=".json" style="margin-top:8px;width:100%;height:auto;border:0;background:transparent;padding:0;font-size:13px"></label>' +
      '<label class="file"><b style="color:#fff">2. The tracker file</b> \u00b7 Protiviti - EverBank FAR - People Ops Tracker.html (in Submissions)<br><input id="swd-fh" type="file" accept=".html,.htm" style="margin-top:8px;width:100%;height:auto;border:0;background:transparent;padding:0;font-size:13px"></label>' +
      '<button id="swd-load" disabled>Bring it in</button>' +
      (empty ? '' : '<button class="link" id="swd-skip">Not now, open the tracker</button>') +
      '<div class="err" id="swd-err"></div>');
    var fj = $("swd-fj"), fh = $("swd-fh"), btn = $("swd-load");
    fj.onchange = fh.onchange = function () { btn.disabled = !((fj.files || []).length || (fh.files || []).length); };
    if ($("swd-skip")) $("swd-skip").onclick = function () { history.replaceState(null, "", location.pathname); location.reload(); };
    btn.onclick = function () {
      var jf = (fj.files || [])[0], hf = (fh.files || [])[0];
      if (!jf && empty) { $("swd-err").textContent = "Pick the data file (1) as well."; return; }
      if (!hf && (empty || !byName["production-data.js"])) { $("swd-err").textContent = "Pick the tracker file (2) as well."; return; }
      btn.disabled = true; btn.textContent = "Bringing it in…";
      var step = Promise.resolve();
      if (hf) step = step.then(function () { return readFile(hf); }).then(bundleAssets).then(function (out) {
        var rows = Object.keys(out).map(function (n) { return { name: n, content: out[n], updated_at: new Date().toISOString() }; });
        return sb.from("assets").upsert(rows).then(function (r) { if (r.error) throw new Error(r.error.message); });
      });
      if (jf) step = step.then(function () { return readFile(jf); }).then(function (t) {
        var d = JSON.parse(t);
        if (!d || typeof d !== "object" || (!d.team && !d.users && !d.subs)) throw new Error("That .json is not the People Ops data file.");
        return readMeta().then(function () { cache.version = meta.version; return saveText(JSON.stringify(d, null, 2)); });
      });
      step.then(function () {
        show('<h1>Done</h1><p class="ok">The data is in. Opening the tracker…</p>');
        setTimeout(function () { history.replaceState(null, "", location.pathname); location.reload(); }, 900);
      }).catch(function (e) {
        btn.disabled = false; btn.textContent = "Bring it in";
        $("swd-err").textContent = (e && e.message) || "That did not work.";
      });
    };
  }

  /* ── Start ───────────────────────────────────────────────────────────── */
  var started = false;
  sb.auth.onAuthStateChange(function (ev, session) {
    if (ev === "SIGNED_IN" && session && !po.member && started) afterSignIn(session);
  });
  function start() {
    started = true;
    busy("Opening…");
    sb.auth.getSession().then(function (r) {
      var s = r.data && r.data.session;
      if (s) afterSignIn(s); else askEmail();
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
