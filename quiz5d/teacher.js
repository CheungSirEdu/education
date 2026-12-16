(function () {
  var SESSION = "ai-photo-teacher";
  var filter = "all";
  var questions = [];
  var pin = "";
  var teacherToken = "";
  var apiBase = "";
  var lockedKlass = "";

  function byId(id) {
    return ROSTER.find(function (row) { return row.klass + "|" + row.no === id; });
  }

  function label(row) {
    return row.klass + "　" + row.no + "號　" + row.name;
  }

  function shortLabel(id) {
    if (id === "teacher|cheung") return "張老師";
    var row = byId(id);
    return row ? label(row) : id;
  }

  function safeImage(src) {
    return src === "assets/teacher-digest.jpg" || /^img\/[a-f0-9]{32}\.jpg$/.test(src || "");
  }

  function imageUrl(src) {
    if (src && src.indexOf("img/") === 0 && apiBase) return apiBase + "/" + src;
    return src || "";
  }

  function applyLock() {
    if (!lockedKlass) return;
    filter = lockedKlass;
    var eyebrow = document.querySelector("header .eyebrow");
    if (eyebrow) eyebrow.textContent = "五年級資訊科技 · " + lockedKlass;
    var heading = document.querySelector("header h1");
    if (heading) heading.textContent = lockedKlass + " 老師後台";
    document.title = lockedKlass + " 學生出題　老師後台";
    var lead = document.querySelector("header .lead");
    if (lead) lead.textContent = "查看 " + lockedKlass + " 每位同學的題目、答案和答題成績。";
    var filters = document.getElementById("filters");
    if (filters) filters.hidden = true;
  }

  function setLock(message) {
    document.getElementById("lockMsg").textContent = message || "";
  }

  function showDesk(on) {
    document.getElementById("lock").hidden = on;
    document.getElementById("desk").hidden = !on;
  }

  function authHeaders() {
    var headers = { "Content-Type": "application/json" };
    if (teacherToken) headers.Authorization = "Bearer " + teacherToken;
    return headers;
  }

  async function load() {
    var status = document.getElementById("deskStatus");
    status.textContent = "正在讀取…";
    status.className = "status";
    var response = await fetch((apiBase || "") + "/api/teacher", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ pin: teacherToken ? "" : pin, klass: lockedKlass || "" })
    });
    var data = {};
    try { data = await response.json(); } catch (err) { data = {}; }
    if (!response.ok) throw new Error(data.error || "未能讀取。");
    questions = data.questions || [];
    render();
    status.textContent = "";
  }

  function people() {
    return ROSTER.filter(function (row) { return filter === "all" || row.klass === filter; });
  }

  function ofOwner(id) {
    return questions.filter(function (q) { return q.owner === id; })
      .sort(function (a, b) { return b.created - a.created; });
  }

  function tally() {
    var map = {};
    ROSTER.forEach(function (row) {
      map[row.klass + "|" + row.no] = { posted: 0, answered: 0, correct: 0 };
    });
    questions.forEach(function (q) {
      if (map[q.owner]) map[q.owner].posted += 1;
      (q.responses || []).forEach(function (row) {
        if (!map[row.who]) return;
        map[row.who].answered += 1;
        if (row.correct) map[row.who].correct += 1;
      });
    });
    return map;
  }

  function questionArticle(q) {
    var article = document.createElement("article");
    article.className = "q";
    article.style.marginTop = "12px";
    if (safeImage(q.image)) {
      var img = document.createElement("img");
      img.className = "photo";
      img.src = imageUrl(q.image);
      img.alt = "題目相片";
      article.appendChild(img);
    }
    var pad = document.createElement("div");
    pad.className = "pad";
    var prompt = document.createElement("h3");
    prompt.className = "prompt";
    prompt.textContent = q.prompt;
    var key = document.createElement("p");
    key.className = "keyline";
    key.textContent = "正確答案：" + q.answer;
    pad.appendChild(prompt);
    pad.appendChild(key);
    var responses = q.responses || [];
    if (!responses.length) {
      var none = document.createElement("p");
      none.className = "hint";
      none.textContent = "還沒有同學作答。";
      pad.appendChild(none);
    }
    responses.forEach(function (rowAnswer) {
      var line = document.createElement("p");
      line.className = "resp";
      var whoName = document.createElement("span");
      whoName.textContent = shortLabel(rowAnswer.who) + "： " + rowAnswer.text + "　";
      var mark = document.createElement("span");
      mark.className = rowAnswer.correct ? "ok" : "bad";
      mark.textContent = rowAnswer.correct ? "答對" : "答錯";
      line.appendChild(whoName);
      line.appendChild(mark);
      pad.appendChild(line);
    });
    if (!q.example) {
      var del = document.createElement("button");
      del.type = "button";
      del.className = "danger";
      del.style.marginTop = "10px";
      del.dataset.del = q.id;
      del.textContent = "刪除這題";
      pad.appendChild(del);
    }
    article.appendChild(pad);
    return article;
  }

  function render() {
    var counts = tally();
    var list = document.getElementById("scoreList");
    list.innerHTML = "";
    people().forEach(function (row) {
      var id = row.klass + "|" + row.no;
      var item = counts[id];
      var button = document.createElement("button");
      button.type = "button";
      button.className = "t-score";
      if (item.posted) button.dataset.jump = "box-" + row.klass + "-" + row.no;
      var name = document.createElement("strong");
      name.textContent = label(row);
      var meta = document.createElement("span");
      meta.textContent = "出了 " + item.posted + " 題　答了 " + item.answered + " 題　答對 " + item.correct + " 題";
      button.appendChild(name);
      button.appendChild(meta);
      list.appendChild(button);
    });

    var boxes = document.getElementById("boxes");
    boxes.innerHTML = "";
    var samples = questions.filter(function (q) { return q.example || q.owner === "teacher|cheung"; });
    if ((filter === "all" || lockedKlass) && samples.length) {
      var sampleBox = document.createElement("section");
      sampleBox.className = "panel box";
      sampleBox.style.marginTop = "14px";
      var sampleHeading = document.createElement("h2");
      sampleHeading.textContent = "張老師　例子";
      sampleBox.appendChild(sampleHeading);
      samples.forEach(function (q) { sampleBox.appendChild(questionArticle(q)); });
      boxes.appendChild(sampleBox);
    }
    var any = false;
    people().forEach(function (row) {
      var id = row.klass + "|" + row.no;
      var listQ = ofOwner(id);
      if (!listQ.length) return;
      any = true;
      var section = document.createElement("section");
      section.className = "panel box";
      section.id = "box-" + row.klass + "-" + row.no;
      section.style.marginTop = "14px";
      var heading = document.createElement("h2");
      heading.textContent = label(row);
      section.appendChild(heading);
      listQ.forEach(function (q) {
        section.appendChild(questionArticle(q));
      });
      boxes.appendChild(section);
    });
    if (!any) {
      var empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = "這部分還沒有同學出題。";
      boxes.appendChild(empty);
    }
  }

  document.getElementById("filters").addEventListener("click", function (ev) {
    var button = ev.target.closest("button");
    if (!button) return;
    filter = button.dataset.filter || "all";
    document.querySelectorAll("#filters button").forEach(function (node) {
      node.setAttribute("aria-pressed", node === button ? "true" : "false");
    });
    render();
  });

  document.getElementById("scoreList").addEventListener("click", function (ev) {
    var button = ev.target.closest("button");
    if (!button || !button.dataset.jump) return;
    var node = document.getElementById(button.dataset.jump);
    if (node) node.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  document.getElementById("boxes").addEventListener("click", function (ev) {
    var node = ev.target;
    if (node && node.nodeType !== 1) node = node.parentElement;
    var button = node && node.closest ? node.closest("button") : null;
    if (!button || !button.dataset.del || button.dataset.del === "teacher-digest") return;
    if (!window.confirm("刪除這題？相片和同學的答案會一併刪去。")) return;
    fetch((apiBase || "") + "/api/delete", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ pin: teacherToken ? "" : pin, id: button.dataset.del })
    }).then(function (response) {
      if (!response.ok) throw new Error("未能刪除。");
      return load();
    }).catch(function (err) {
      document.getElementById("deskStatus").textContent = err.message;
      document.getElementById("deskStatus").className = "status bad";
    });
  });

  function unlock() {
    pin = String(document.getElementById("pin").value || "").replace(/\s+/g, "");
    setLock("");
    load().then(function () {
      try { sessionStorage.setItem(SESSION, pin); } catch (err) {}
      showDesk(true);
    }).catch(function (err) {
      pin = "";
      setLock(err.message);
    });
  }

  document.getElementById("unlock").addEventListener("click", unlock);
  document.getElementById("pin").addEventListener("keydown", function (ev) {
    if (ev.key === "Enter") unlock();
  });
  document.getElementById("refresh").addEventListener("click", function () {
    load().catch(function (err) {
      document.getElementById("deskStatus").textContent = err.message;
      document.getElementById("deskStatus").className = "status bad";
    });
  });
  document.getElementById("leave").addEventListener("click", function () {
    pin = "";
    teacherToken = "";
    try { sessionStorage.removeItem(SESSION); } catch (err) {}
    try { sessionStorage.removeItem("ai-photo-teacher-token"); } catch (err) {}
    document.getElementById("pin").value = "";
    showDesk(false);
  });

  function start() {
    applyLock();
    try { teacherToken = sessionStorage.getItem("ai-photo-teacher-token") || ""; } catch (err) { teacherToken = ""; }
    try { pin = sessionStorage.getItem(SESSION) || ""; } catch (err) { pin = ""; }
    if (teacherToken || pin) {
      load().then(function () { showDesk(true); }).catch(function () {
        pin = "";
        teacherToken = "";
        try { sessionStorage.removeItem(SESSION); } catch (err) {}
        try { sessionStorage.removeItem("ai-photo-teacher-token"); } catch (err) {}
        showDesk(false);
      });
    }
  }

  Promise.all([
    fetch("api-base.json").then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }),
    fetch("class.json").then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; })
  ]).then(function (pair) {
    apiBase = String((pair[0] && pair[0].api) || "").replace(/\/$/, "");
    var klass = pair[1] && pair[1].klass;
    if (klass === "5B" || klass === "5D") lockedKlass = klass;
    start();
  });
})();
