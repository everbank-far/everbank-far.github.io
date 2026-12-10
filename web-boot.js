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
  var BOOT_V = (function () { try { var s = document.querySelector('script[src*="web-boot.js"]'); return (s && (s.src.split("v=")[1] || "")) || "1"; } catch (e) { return "1"; } })();
  "use strict";
  var SB_URL = "https://qsawzayfrbimcdmxfqnh.supabase.co";
  var SB_KEY = "sb_publishable_CCygZAVGepB4G0BFVP9sbg_d2AcfaDv";
  var DOC = "main";
  var FILE_NAME = "EverBank-People-Ops-data.json";
  var DOMAIN = "@protivitiglobal.in";

  /* Stage 1 is the tracker only; the team keeps the check-in file for now
     (index.html opens the tracker half whenever this script is present). */

  /* Check-in look: B+ for everyone (8 Dec); ?look=a brings back the previous screen on this device, ?look=b returns to the new one. */
  try {
    var lk = (location.search.match(/[?&]look=([ab])/) || [])[1];
    if (lk) localStorage.setItem("swd-look", lk);
    window.__poLookB = (localStorage.getItem("swd-look") || "b") === "b";
  } catch (e) {}

  var resolveReady;
  var po = window.__poSupa = {
    ready: new Promise(function (r) { resolveReady = r; }),
    dataHandle: null, member: null, email: "", testMode: true, client: null,
    signOut: signOut
  };

  /* The data file never comes from a picker on the web: it lives in the database. */
  var realDirPicker = window.showDirectoryPicker ? window.showDirectoryPicker.bind(window) : null;
  var abort = function () { return Promise.reject(new DOMException("Not used in the web version", "AbortError")); };
  try { window.showOpenFilePicker = abort; window.showSaveFilePicker = abort; } catch (e) {}

  /* ── Screen ──────────────────────────────────────────────────────────── */
  var css = "" +
    "#swd-gate{position:fixed;inset:0;z-index:2147483000;background:#F6F8FB;display:flex;align-items:center;justify-content:center;padding:24px;font-family:'Segoe UI',Calibri,Arial,sans-serif;color:#0B1B2E;transition:opacity .35s}" +
    "#swd-gate .card{width:100%;max-width:440px;background:#fff;border:1px solid #DCE3EB;border-radius:14px;overflow:hidden;box-shadow:0 2px 6px rgba(11,27,46,.06),0 24px 48px -24px rgba(11,27,46,.25)}#swd-gate .body{padding:28px 30px 26px}" +
    "#swd-gate .brand{display:flex;justify-content:space-between;align-items:center;background:#000E24;color:#fff;padding:16px 30px;border-bottom:4px solid #0072CE;font-size:20px;font-weight:700}#swd-gate .brand small{font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:#9fb3c8;font-weight:600}#swd-gate .brand small b{color:#fff}" +
    "#swd-gate h1{margin:0 0 6px;font-size:24px;line-height:30px;font-weight:700;color:#0B1B2E}" +
    "#swd-gate p{margin:0 0 18px;font-size:14.5px;line-height:21px;color:#4A5B70}" +
    "#swd-gate input{width:100%;box-sizing:border-box;height:48px;border-radius:10px;border:1px solid #C9D4E0;background:#fff;color:#0B1B2E;font-size:16px;padding:0 14px;outline:none}" +
    "#swd-gate input:focus{border-color:#0072CE;box-shadow:0 0 0 3px rgba(0,114,206,.14)}" +
    "#swd-gate input.code{letter-spacing:.4em;font-size:22px;text-align:center;font-family:Consolas,monospace}" +
    "#swd-gate button{width:100%;height:48px;margin-top:14px;border:0;border-radius:10px;background:#0072CE;color:#fff;font-size:15.5px;font-weight:700;cursor:pointer}#swd-gate button:hover{background:#005EA8}" +
    "#swd-gate button:disabled{opacity:.55;cursor:default}" +
    "#swd-gate button.link{background:transparent;color:#0072CE;font-weight:600;height:34px}" +
    "#swd-gate .err{min-height:20px;margin-top:10px;font-size:13px;color:#C8102E}" +
    "#swd-gate .ok{margin-top:10px;font-size:13px;color:#1f7a4d}" +
    "#swd-gate .spin{width:34px;height:34px;border:3px solid #DCE3EB;border-top-color:#0072CE;border-radius:50%;animation:swdspin .9s linear infinite;margin:6px 0 16px}" +
    "#swd-gate .file{display:block;margin-top:12px;padding:14px;border:1px dashed #C9D4E0;border-radius:10px;font-size:13px;color:#4A5B70}" +
    "#swd-gate ul{margin:0 0 16px;padding-left:18px;font-size:13px;line-height:20px;color:#4A5B70}" +
    "#swd-gate .foot{margin-top:16px;padding-top:14px;border-top:1px solid #EEF2F6;font-size:12px;color:#7A8A9C}" +
    "#swd-test{position:fixed;left:12px;bottom:12px;z-index:2147482000;background:#C77700;color:#fff;font:600 12px 'Segoe UI',Arial,sans-serif;padding:6px 12px;border-radius:14px;box-shadow:0 2px 8px rgba(0,0,0,.2)}" +
    "#swd-mailbar{position:fixed;left:12px;bottom:12px;z-index:2147482000;display:flex;gap:8px;align-items:center;background:#0B2341;color:#fff;font:600 12.5px 'Segoe UI',Arial,sans-serif;padding:8px 10px 8px 14px;border-radius:12px;box-shadow:0 4px 14px rgba(0,0,0,.25)}" +
    "#swd-mailbar button{border:0;border-radius:8px;background:#0072CE;color:#fff;font:700 12.5px 'Segoe UI',Arial,sans-serif;padding:6px 12px;cursor:pointer}" +
    "#swd-mailbar button.x{background:transparent;color:#7FB2E5;padding:6px 6px}" +
    "#swd-gate input.code::placeholder{letter-spacing:normal;font-size:15px;font-family:'Segoe UI',Arial,sans-serif}" + "#swd-gate.plain{background:#fff}#swd-gate.plain .card{max-width:320px;border:0;box-shadow:none}#swd-gate.plain .spin{margin:6px auto}" + "@keyframes swdspin{to{transform:rotate(360deg)}}";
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
  /* Nothing that names the client or the firm is shown until the device has passed the access code (or someone is already signed in). */
  var DOOR = "c1e7ce57c5b5ce525de6fa6c16f5382f5c50630fe5befdc75f962879a05d6231";
  function doorOpen() { try { return localStorage.getItem("swd-door") === "1"; } catch (e) { return false; } }
  po.brandOn = doorOpen();
  function show(html) { mount(); gate.classList.toggle("plain", !po.brandOn); card.innerHTML = (po.brandOn ? '<div class="brand"><span>protiviti</span><small>EverBank FAR &middot; <b>People Ops</b></small></div>' : '') + '<div class="body">' + html + '</div>'; }
  function busy(msg) { show('<div class="spin"></div>' + (po.brandOn ? '<h1 style="font-size:19px">' + esc(msg) + '</h1>' : '')); }
  function sha(t) { return crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); }); }
  function door() {
    show('<input id="swd-door" class="code" type="password" inputmode="numeric" autocomplete="off" maxlength="12" placeholder="Access code" aria-label="Access code">' +
      '<button id="swd-dgo">Continue</button><div class="err" id="swd-err"></div>');
    var inp = $("swd-door"), btn = $("swd-dgo"); inp.focus();
    var go = function () {
      var v = String(inp.value || "").replace(/\s/g, "");
      if (!v) return;
      btn.disabled = true;
      sha("everbank-door:" + v).then(function (x) {
        btn.disabled = false;
        if (x !== DOOR) { inp.value = ""; $("swd-err").textContent = "Not recognised."; inp.focus(); return; }
        try { localStorage.setItem("swd-door", "1"); } catch (e) {}
        po.brandOn = true; askId();
      });
    };
    btn.onclick = go; inp.onkeydown = function (e) { if (e.key === "Enter") go(); };
  }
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

  /* Everyone signs in with employee ID + code. The browser holds an
     anonymous session; code_sign_in binds it to the employee. */
  function ensureAnon() {
    return sb.auth.getSession().then(function (r) {
      if (r.data && r.data.session) return r.data.session;
      return sb.auth.signInAnonymously().then(function (a) {
        if (a.error) throw new Error(a.error.message);
        return a.data.session;
      });
    });
  }

  /* One screen: employee ID + code together. A first-time team member is
     asked to type the new code a second time on the same screen. */
  function askId(msg) {
    var first = false, tracker = false;
    show('<h1>Sign in</h1><p>Your employee ID and code.</p>' +
      '<input id="swd-id" inputmode="numeric" autocomplete="username" placeholder="Employee ID">' +
      '<input id="swd-code" class="code" type="password" inputmode="numeric" autocomplete="current-password" maxlength="6" placeholder="Code" style="margin-top:10px">' +
      '<div id="swd-again" style="display:none"><p style="margin:12px 0 8px">First time here: pick a 4-digit code and type it again.</p>' +
      '<input id="swd-code2" class="code" type="password" inputmode="numeric" autocomplete="new-password" maxlength="6" placeholder="Again"></div>' +
      '<button id="swd-go">Sign in</button>' +
      '<div class="err" id="swd-err">' + esc(msg || "") + '</div>' +
      '<button class="link" id="swd-mail" style="display:none">No PIN on the web yet? Sign in by e-mail</button>' +
      '<div class="foot">You stay signed in on this device until you sign out. Forgot your code? Ask the Pod Lead.</div>');
    var idI = $("swd-id"), c1 = $("swd-code"), c2 = $("swd-code2"), btn = $("swd-go"), err = $("swd-err");
    try { idI.value = localStorage.getItem("swd-last-id") || ""; } catch (e) {}
    (idI.value ? c1 : idI).focus();
    $("swd-mail").onclick = function () { askEmail(); };
    idI.oninput = function () { first = false; $("swd-again").style.display = "none"; $("swd-mail").style.display = "none"; };
    var fail = function (t) { btn.disabled = false; btn.textContent = "Sign in"; err.textContent = t; };
    var go = function () {
      var id = String(idI.value || "").replace(/\D/g, ""), a = String(c1.value || "").replace(/\D/g, ""), b2 = String(c2.value || "").replace(/\D/g, "");
      if (id.length < 4) { err.textContent = "Type your employee ID."; idI.focus(); return; }
      if (a.length < 4) { err.textContent = "Type your code."; c1.focus(); return; }
      if (first) {
        if (!/^[0-9]{4}$/.test(a)) { err.textContent = "Pick a 4-digit code."; return; }
        if (a !== b2) { err.textContent = "The two codes do not match."; c2.focus(); return; }
      }
      err.textContent = ""; btn.disabled = true; btn.textContent = "Signing in…";
      ensureAnon().then(function () { return sb.rpc("code_status", { p_emp: id }); }).then(function (r) {
        if (r.error) return fail(r.error.message);
        var d = r.data || {};
        if (!d.known) return fail("This employee ID is not on the team list. Check it with your Pod Lead.");
        try { localStorage.setItem("swd-last-id", id); } catch (e) {}
        tracker = !!d.tracker;
        if (!d.has_code && !tracker && !first) {
          first = true; $("swd-again").style.display = ""; c2.focus();
          btn.disabled = false; btn.textContent = "Sign in"; return;
        }
        return sb.rpc("code_sign_in", { p_emp: id, p_code: a, p_code2: first ? b2 : null }).then(function (r2) {
          if (r2.error) return fail(r2.error.message);
          var x = r2.data || {};
          if (!x.ok) {
            if (x.why === "no_pin") $("swd-mail").style.display = "";
            c1.value = ""; if (c2) c2.value = "";
            return fail(x.why === "wrong" ? "That code is not right." :
              x.why === "no_pin" ? "Your tracker PIN has not reached the web version yet. Sign in by e-mail once." :
              x.why === "locked" ? "Too many wrong codes. Try again in 15 minutes, or ask the Pod Lead." :
              x.why === "set" ? "Pick a 4-digit code and type it twice." : "That did not work.");
          }
          try { localStorage.setItem("swd-code-" + x.emp_id, a); } catch (e) {}
          afterSignIn();
        });
      }).catch(function (e) { fail((e && e.message) || "Could not reach the server."); });
    };
    btn.onclick = go;
    idI.onkeydown = function (e) { if (e.key === "Enter") c1.focus(); };
    c1.onkeydown = function (e) { if (e.key === "Enter") { if (first) c2.focus(); else go(); } };
    c2.onkeydown = function (e) { if (e.key === "Enter") go(); };
  }

  /* Way in for the Director / Pod Lead before their tracker PIN has
     reached the web version (the members table holds their work e-mail). */
  function askEmail(msg) {
    show('<h1>Sign in by e-mail</h1><p>Your work e-mail. A sign-in mail comes to it; open its link on this device.</p>' +
      '<input id="swd-em" type="email" autocomplete="email" placeholder="name@company.com">' +
      '<button id="swd-send">Send the mail</button><button class="link" id="swd-back">Back to employee ID</button>' +
      '<div class="err" id="swd-err">' + esc(msg || "") + '</div>');
    var inp = $("swd-em"), btn = $("swd-send");
    inp.focus();
    $("swd-back").onclick = function () { askId(); };
    var go = function () {
      var em = String(inp.value || "").trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { $("swd-err").textContent = "Type your work e-mail."; return; }
      btn.disabled = true; btn.textContent = "Sending…";
      sb.auth.signInWithOtp({ email: em, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } }).then(function (r) {
        btn.disabled = false; btn.textContent = "Send the mail";
        if (r.error) { $("swd-err").textContent = /rate/i.test(r.error.message) ? "Too many mails just now. Try again in an hour." : r.error.message; return; }
        show('<h1>Check your mail</h1><p>A sign-in mail went to ' + esc(em) + '. Open its link in this browser. If the mail shows a code instead, type it here.</p>' +
          '<input id="swd-otp" class="code" inputmode="numeric" maxlength="8" placeholder="Code from the mail">' +
          '<button id="swd-vfy">Sign in</button><button class="link" id="swd-back">Back</button><div class="err" id="swd-err"></div>');
        $("swd-back").onclick = function () { askEmail(); };
        $("swd-vfy").onclick = function () {
          var t = String($("swd-otp").value || "").replace(/\D/g, "");
          if (t.length < 6) { $("swd-err").textContent = "Type the code from the mail."; return; }
          sb.auth.verifyOtp({ email: em, token: t, type: "email" }).then(function (v) {
            if (v.error) { $("swd-err").textContent = "That code did not work."; return; }
            afterSignIn();
          });
        };
      });
    };
    btn.onclick = go;
    inp.onkeydown = function (e) { if (e.key === "Enter") go(); };
  }

  /* The mail robot (a scheduled headless browser) signs in with its key. */
  po.robotSignIn = function (key) {
    return ensureAnon().then(function () { return sb.rpc("robot_sign_in", { p_key: key }); }).then(function (r) {
      if (r.error || !r.data || !r.data.ok) { po.robotState = "denied"; return false; }
      afterSignIn(); return true;
    });
  };

  /* The code a check-in carries. Identity is already proven by the sign-in
     (the database stamps every slip with the signed-in person), so nobody is
     asked again. A tracker user's PIN is never passed on as a check-in code. */
  po.teamCode = function () {
    var m = po.member || {};
    return Promise.resolve(m.tracker ? "" : (po.code || ""));
  };

  function signOut() {
    if (po.signingOut) return po.signingOut;
    /* Drop the stored session at once: the app may reload the page right
       after asking to sign out, before the server calls below finish. */
    try { localStorage.removeItem("swd-everbank-auth"); if (po.member) localStorage.removeItem("swd-tcode-" + po.member.emp_id); } catch (e) {}
    try { window.__poSwitch = function () {}; } catch (e) {}
    try {
      ["everbank-po-session-v1", "everbank-checkin-session-v1", "everbank-po-staff-v1", "everbank-po-mode-v1"].forEach(function (k) { localStorage.removeItem(k); });
      if (po.member) localStorage.removeItem("swd-code-" + po.member.emp_id);
    } catch (e) {}
    var done = function () { location.href = location.pathname; };
    po.signingOut = sb.rpc("code_sign_out").then(function () { return sb.auth.signOut(); }, function () { return sb.auth.signOut(); })
      .then(done, done);
    return po.signingOut;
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

  function afterSignIn() {
    if (po.opening) return;
    po.opening = true;
    if (/access_token|refresh_token|type=magiclink|type=signup/.test(location.hash)) {
      try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    }
    po.brandOn = true; busy("Opening…");
    sb.rpc("whoami").then(function (r) {
      var m = r.data;
      if (r.error || !m || !m.emp_id) { po.opening = false; askId(); return; }
      po.member = m;
      po.email = m.via === "email" ? "e-mail" : "";
      try { po.code = localStorage.getItem("swd-code-" + m.emp_id) || ""; } catch (e) { po.code = ""; }
      var director = m.role === "Project Director" || m.role === "Project MD";
      po.subsDir = makeDir("", "Submissions");
      po.robot = m.role === "Robot";
      if (!m.tracker) { po.startMode = "team"; return start2(); }
      var stored = ""; try { stored = localStorage.getItem("everbank-po-mode-v1") || ""; } catch (e) {}
      po.startMode = stored === "team" ? "team" : "tracker";
      return Promise.all([sb.from("assets").select("name,content"), readMeta()]).then(function (res) {
        var byName = {};
        (res[0].data || []).forEach(function (a) { byName[a.name] = a.content; });
        po.testMode = String(byName["mode"] || "test").trim() !== "live";
        if (po.robot && po.testMode) { po.robotState = "test"; busy("Mail robot: the web version is a test copy, nothing to send."); return; }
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
        start2(res[1]);
      });
    }).catch(function (e) {
      po.opening = false;
      show('<h1>Could not open</h1><p>' + esc(e && e.message) + '</p><button id="swd-retry">Try again</button>');
      $("swd-retry").onclick = function () { location.reload(); };
    });
  }

  /* Starts the app itself (the runtime is loaded only now, so it never
     renders for someone who is not signed in). */
  function start2(metaNow) {
    try { localStorage.setItem("everbank-po-mode-v1", po.startMode); } catch (e) {}
    if (po.testMode && po.member && po.member.tracker) {
      /* Test copy: the web tracker never touches the team's OneDrive folders. */
      try { window.showDirectoryPicker = abort; } catch (e) {}
      var tag = document.createElement("div"); tag.id = "swd-test";
      tag.textContent = "Web version · test copy" + (metaNow && metaNow.saved_at ? " (data brought in " + new Date(metaNow.saved_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) + ")" : "");
      tag.title = "The Director switches this live when the team moves over.";
      document.body.appendChild(tag);
    }
    resolveReady(po);
    var sc = document.createElement("script");
    sc.src = "./support.js" + ((document.currentScript && 0) || (location.search.indexOf("nocache") >= 0 ? "?" + Date.now() : "?v=" + BOOT_V));
    document.head.appendChild(sc);
    setTimeout(hide, 900);
  }

  /* The tracker hands its people list and codes over after each load and
     save, so the server can check IDs and codes. Only sent when changed. */
  var lastAccess = "";
  po.syncAccess = function (users, people, codes, logins) {
    try {
      var list = {}, today = new Date().toISOString().slice(0, 10);
      (people || []).forEach(function (p) {
        if (!p || !p.empId) return;
        var gone = p.status === "Resigned" && (!p.exit || String(p.exit) < today);
        list[String(p.empId)] = { emp_id: String(p.empId), name: p.short || String(p.name || "").split(" ")[0], role: "Analyst", tracker: false, active: !gone };
      });
      (users || []).forEach(function (u) {
        if (!u || !u.empId) return;
        var k = String(u.empId), was = list[k];
        list[k] = { emp_id: k, name: (was && was.name) || u.short || String(u.name || "").split(" ")[0], role: u.role || "Analyst", tracker: true, active: true };
      });
      var cl = [];
      Object.keys(codes || {}).forEach(function (k) { if (codes[k]) cl.push({ emp_id: k, kind: "team", code: String(codes[k]) }); });
      Object.keys(logins || {}).forEach(function (k) { if (logins[k]) cl.push({ emp_id: k, kind: "tracker", code: String(logins[k]) }); });
      var people2 = Object.keys(list).map(function (k) { return list[k]; });
      var key = JSON.stringify([people2, cl]);
      if (key === lastAccess) return;
      lastAccess = key;
      sb.rpc("sync_access", { p_people: people2, p_codes: cl }).then(function (r) { if (r.error) { lastAccess = ""; console.warn("[web] access sync", r.error.message); } });
    } catch (e) { console.warn("[web] access sync", e); }
  };

  /* ── The shared "Submissions" folder, kept in the drop_files table ──────
     Looks like a FileSystemDirectoryHandle to the tracker and the check-in.
     Sub-folders are name prefixes ("Outbox/Ready/x.json"). The listing is
     read once every 1.5 s at most; a file's text is fetched only when it
     changed, and a write that would not change anything is skipped. */
  var dmeta = null, dmetaAt = 0, dmetaP = null, dtext = {}, dlast = {};
  /* Writes and deletes made from this page while a listing was on its way
     are laid over that listing, so a file just written is never "missing"
     when it is read straight back (Log in reads its slip back at once). */
  var dlocal = {}, dgone = {};
  function listMeta(force) {
    if (!force && dmeta && Date.now() - dmetaAt < 1500) return Promise.resolve(dmeta);
    if (dmetaP) return force ? dmetaP.then(function () { return listMeta(true); }) : dmetaP;
    var started = Date.now();
    dmetaP = sb.from("drop_files").select("name,size_bytes,updated_at").then(function (r) {
      dmetaP = null;
      if (r.error) throw new Error(r.error.message);
      var m = {};
      (r.data || []).forEach(function (x) { m[x.name] = x; });
      Object.keys(dlocal).forEach(function (k) { if (dlocal[k].at >= started - 2000 && !m[k]) m[k] = dlocal[k].meta; });
      Object.keys(dgone).forEach(function (k) { if (dgone[k] >= started - 2000) delete m[k]; });
      dmeta = m; dmetaAt = Date.now();
      return m;
    }, function (e) { dmetaP = null; throw e; });
    return dmetaP;
  }
  function notFound(n) { return new DOMException("A requested file or directory could not be found: " + n, "NotFoundError"); }
  function readDrop(full, at) {
    var c = dtext[full];
    if (c && c.at === at) return Promise.resolve(c.text);
    return sb.from("drop_files").select("content_gz,updated_at").eq("name", full).maybeSingle().then(function (r) {
      if (r.error) throw new Error(r.error.message);
      if (!r.data) throw notFound(full);
      return gunz(r.data.content_gz).then(function (t) { dtext[full] = { at: r.data.updated_at, text: t }; return t; });
    });
  }
  function writeDrop(full, text) {
    if (dlast[full] === text) return Promise.resolve();
    return gz(text).then(function (g) {
      return sb.from("drop_files").upsert({ name: full, content_gz: g, size_bytes: text.length }).select("updated_at").maybeSingle();
    }).then(function (r) {
      if (r.error) throw new Error(r.error.message);
      dlast[full] = text;
      var at = (r.data && r.data.updated_at) || new Date().toISOString();
      var mm = { name: full, size_bytes: text.length, updated_at: at };
      dtext[full] = { at: at, text: text };
      dlocal[full] = { meta: mm, at: Date.now() }; delete dgone[full];
      if (dmeta) dmeta[full] = mm;
    });
  }
  function dropFile(full, short) {
    var fh = {
      kind: "file", name: short,
      queryPermission: function () { return Promise.resolve("granted"); },
      requestPermission: function () { return Promise.resolve("granted"); },
      isSameEntry: function (o) { return Promise.resolve(!!o && o.name === short && o.__full === full); },
      __full: full,
      getFile: function () {
        return listMeta().then(function (m) {
          var x = m[full];
          if (!x) return listMeta(true).then(function (m2) { if (!m2[full]) throw notFound(short); return m2[full]; });
          return x;
        }).then(function (x) {
          return { name: short, size: x.size_bytes || 0, type: "application/json", lastModified: Date.parse(x.updated_at),
            text: function () { return readDrop(full, x.updated_at); },
            arrayBuffer: function () { return readDrop(full, x.updated_at).then(function (t) { return new TextEncoder().encode(t).buffer; }); } };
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
            if (x instanceof ArrayBuffer || ArrayBuffer.isView(x)) { buf += new TextDecoder().decode(x); return Promise.resolve(); }
            return Promise.resolve();
          },
          truncate: function () { return Promise.resolve(); },
          abort: function () { buf = ""; return Promise.resolve(); },
          close: function () { return writeDrop(full, buf); }
        });
      }
    };
    return fh;
  }
  function makeDir(prefix, name) {
    var dir = {
      kind: "directory", name: name, __supa: true,
      queryPermission: function () { return Promise.resolve("granted"); },
      requestPermission: function () { return Promise.resolve("granted"); },
      isSameEntry: function (o) { return Promise.resolve(!!o && o.__prefix === prefix); },
      __prefix: prefix,
      getFileHandle: function (n, opts) {
        var full = prefix + n;
        if (opts && opts.create) return Promise.resolve(dropFile(full, n));
        return listMeta().then(function (m) {
          if (m[full]) return dropFile(full, n);
          return listMeta(true).then(function (m2) { if (!m2[full]) throw notFound(n); return dropFile(full, n); });
        });
      },
      getDirectoryHandle: function (n) {
        return Promise.resolve(makeDir(prefix + n + "/", n));
      },
      removeEntry: function (n) {
        var full = prefix + n;
        return sb.from("drop_files").delete().eq("name", full).then(function (r) {
          if (r.error) throw new Error(r.error.message);
          if (dmeta) delete dmeta[full];
          delete dtext[full]; delete dlast[full]; delete dlocal[full]; dgone[full] = Date.now();
        });
      },
      entries: function () {
        var items = null, i = 0;
        return {
          next: function () {
            var step = items ? Promise.resolve(items) : listMeta(true).then(function (m) {
              var seen = {};
              items = [];
              Object.keys(m).sort().forEach(function (full) {
                if (full.indexOf(prefix) !== 0) return;
                var rest = full.slice(prefix.length), cut = rest.indexOf("/");
                if (cut >= 0) { var sub = rest.slice(0, cut); if (!seen[sub]) { seen[sub] = 1; items.push([sub, makeDir(prefix + sub + "/", sub)]); } }
                else items.push([rest, dropFile(full, rest)]);
              });
              return items;
            });
            return step.then(function (arr) { return i < arr.length ? { value: arr[i++], done: false } : { value: undefined, done: true }; });
          },
          return: function () { return Promise.resolve({ value: undefined, done: true }); },
          [Symbol.asyncIterator]: function () { return this; }
        };
      }
    };
    dir.values = function () { var it = dir.entries(); return { next: function () { return it.next().then(function (r) { return r.done ? r : { value: r.value[1], done: false }; }); }, [Symbol.asyncIterator]: function () { return this; } }; };
    dir.keys = function () { var it = dir.entries(); return { next: function () { return it.next().then(function (r) { return r.done ? r : { value: r.value[0], done: false }; }); }, [Symbol.asyncIterator]: function () { return this; } }; };
    dir[Symbol.asyncIterator] = function () { return dir.entries(); };
    return dir;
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
  function start() {
    busy("Opening…");
    sb.auth.getSession().then(function (r) {
      var sess = r.data && r.data.session;
      if (sess) { po.brandOn = true; afterSignIn(); } else if (po.brandOn) askId(); else door();
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
