(function () {

  var pending = "";
  var busy = false;
  var board = { questions: [], results: [] };
  var mine = { owned: [], mine: [] };
  var who = null;
  var token = "";
  var lastSig = "";
  var adding = false;
  var editing = false;
  var editImages = {};
  var apiBase = "";
  var lockedKlass = "";

  var gate = document.getElementById("gate");
  var hall = document.getElementById("hall");
  var person = document.getElementById("person");
  var lead = document.getElementById("lead");
  var statusEl = document.getElementById("status");

  function byId(id) {
    return ROSTER.find(function (row) { return row.klass + "|" + row.no === id; });
  }

  function digits(raw) {
    return String(raw || "").replace(/[０-９]/g, function (ch) {
      return String.fromCharCode(ch.charCodeAt(0) - 0xFEE0);
    }).replace(/\D/g, "");
  }

  function findStudent(klass, raw) {
    var n = digits(raw);
    if (!n) return null;
    n = String(parseInt(n, 10));
    return ROSTER.find(function (row) { return row.klass === klass && row.no === n; }) || null;
  }

  function label(row) {
    return row.klass + "　" + row.no + "號　" + row.name;
  }

  function shortLabel(id) {
    if (id === "teacher|cheung") return "張老師";
    var row = byId(id);
    return row ? row.klass + " " + row.no + "號 " + row.name : id;
  }

  function safeImage(src) {
    return src === "assets/teacher-digest.jpg" || /^img\/[a-f0-9]{32}\.jpg(\?v=\d+)?$/.test(src || "");
  }

  function classes() {
    return lockedKlass ? [lockedKlass] : ["5B", "5D"];
  }

  function imageUrl(src) {
    if (src && src.indexOf("img/") === 0 && apiBase) return apiBase + "/" + src;
    return src || "";
  }

  function applyLock() {
    if (!lockedKlass) return;
    var eyebrow = document.querySelector("header .eyebrow");
    if (eyebrow) eyebrow.textContent = "五年級資訊科技 · " + lockedKlass;
    var heading = document.querySelector("header h1");
    if (heading) heading.textContent = lockedKlass + " 學生出題";
    document.title = lockedKlass + " 學生出題";
  }

  function setStatus(text, bad) {
    statusEl.textContent = text || "";
    statusEl.className = "status" + (bad ? " bad" : "");
  }

  function show(name) {
    gate.hidden = name !== "gate";
    hall.hidden = name !== "hall";
    person.hidden = name !== "person";
    if (name === "gate") {
      lead.textContent = lockedKlass
        ? "請輸入 " + lockedKlass + " 的學校帳戶和密碼。進入後只可以在自己的頁面出題。"
        : "請輸入學校帳戶和密碼。進入後只可以在自己的頁面出題，其他頁面可以作答。";
    } else if (name === "hall") {
      lead.textContent = "最上面是張老師的例子。按自己的名字出題，按同學的名字作答。答題成績在頁面最下面。";
    }
  }

  function typing() {
    var el = document.activeElement;
    if (!el) return false;
    var tag = el.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  }

  async function api(path, options) {
    var opts = options || {};
    var headers = Object.assign({}, opts.headers || {});
    if (token) headers.Authorization = "Bearer " + token;
    opts.headers = headers;
    var response = await fetch((apiBase || "") + path, opts);
    var data = {};
    try { data = await response.json(); } catch (err) { data = {}; }
    if (!response.ok) throw new Error(data.error || "未能連接。");
    return data;
  }

  function boardPath() {
    return lockedKlass ? "/api/board?klass=" + encodeURIComponent(lockedKlass) : "/api/board";
  }

  async function reload(keepStatus) {
    var nextBoard = await api(boardPath());
    var nextMine = who ? await api("/api/mine") : mine;
    var sig = JSON.stringify(nextBoard) + JSON.stringify(nextMine) + (location.hash || "") + (who ? who.id : "");
    board = nextBoard;
    mine = nextMine;
    if (sig === lastSig) return;
    lastSig = sig;
    render();
    if (!keepStatus) setStatus("");
  }

  function controlFrom(ev, selector) {
    var node = ev.target;
    if (!node) return null;
    if (node.nodeType !== 1) node = node.parentElement;
    if (!node || !node.closest) return null;
    return node.closest(selector);
  }

  function questionsOf(owner) {
    return board.questions.filter(function (q) { return q.owner === owner; })
      .sort(function (a, b) { return b.created - a.created; });
  }

  function resultsOf(qid) {
    return board.results.filter(function (row) { return row.questionId === qid; });
  }

  function scoreRows() {
    var map = {};
    ROSTER.forEach(function (row) {
      if (lockedKlass && row.klass !== lockedKlass) return;
      map[row.klass + "|" + row.no] = { row: row, answered: 0, correct: 0 };
    });
    board.results.forEach(function (row) {
      var item = map[row.who];
      if (!item) return;
      item.answered += 1;
      if (row.correct) item.correct += 1;
    });
    return Object.keys(map).map(function (id) { return map[id]; })
      .filter(function (item) { return item.answered > 0; })
      .sort(function (a, b) {
        if (b.correct !== a.correct) return b.correct - a.correct;
        if (b.answered !== a.answered) return b.answered - a.answered;
        if (a.row.klass !== b.row.klass) return a.row.klass < b.row.klass ? -1 : 1;
        return Number(a.row.no) - Number(b.row.no);
      });
  }

  function fillScores(node) {
    node.innerHTML = "";
    var title = document.createElement("h2");
    title.textContent = "答題成績";
    node.appendChild(title);
    var note = document.createElement("p");
    note.className = "hint";
    note.textContent = "這裡列出答過其他同學題目的人，以及答對的題數。大小寫和空格不算。";
    node.appendChild(note);
    var rows = scoreRows();
    if (!rows.length) {
      var empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = "還沒有同學作答。";
      node.appendChild(empty);
      return;
    }
    rows.forEach(function (item, index) {
      var line = document.createElement("div");
      line.className = "rank";
      var place = document.createElement("b");
      place.textContent = String(index + 1);
      var name = document.createElement("span");
      name.textContent = label(item.row);
      var nums = document.createElement("span");
      nums.className = "nums";
      nums.appendChild(document.createTextNode("答了 " + item.answered + " 題　"));
      var ok = document.createElement("span");
      ok.className = "ok";
      ok.textContent = "答對 " + item.correct + " 題";
      nums.appendChild(ok);
      line.appendChild(place);
      line.appendChild(name);
      line.appendChild(nums);
      node.appendChild(line);
    });
  }

  function nameList(ids) {
    if (!ids.length) return "還沒有";
    return ids.map(shortLabel).join("、");
  }

  function fillPageAnswers(node, ownerId) {
    node.innerHTML = "";
    var title = document.createElement("h2");
    title.textContent = "這頁的作答";
    node.appendChild(title);
    var note = document.createElement("p");
    note.className = "hint";
    note.textContent = "這裡只列出答過這頁題目的人，以及答對或答錯。";
    node.appendChild(note);
    var any = false;
    questionsOf(ownerId).forEach(function (q) {
      var names = resultsOf(q.id).slice().sort(function (a, b) {
        var left = byId(a.who);
        var right = byId(b.who);
        if (!left || !right) return 0;
        if (left.klass !== right.klass) return left.klass < right.klass ? -1 : 1;
        return Number(left.no) - Number(right.no);
      });
      if (!names.length) return;
      any = true;
      var block = document.createElement("div");
      block.className = "page-answers";
      var heading = document.createElement("h3");
      heading.textContent = q.prompt;
      block.appendChild(heading);
      names.forEach(function (row) {
        var line = document.createElement("p");
        line.className = "resp";
        var whoName = document.createElement("span");
        whoName.textContent = shortLabel(row.who) + "　";
        var mark = document.createElement("span");
        mark.className = row.correct ? "ok" : "bad";
        mark.textContent = row.correct ? "答對" : "答錯";
        line.appendChild(whoName);
        line.appendChild(mark);
        block.appendChild(line);
      });
      node.appendChild(block);
    });
    if (!any) {
      var empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = "還沒有同學作答。";
      node.appendChild(empty);
    }
  }

  function renderHall() {
    document.getElementById("meLine").textContent = who
      ? "我是 " + (who.id === "teacher|cheung" ? "張老師" : label(who))
      : "";
    var groups = document.getElementById("groups");
    groups.innerHTML = "";
    var sample = board.questions.find(function (q) { return q.example || q.owner === "teacher|cheung"; });
    if (sample) {
      var feature = document.createElement("button");
      feature.type = "button";
      feature.className = "example";
      feature.dataset.id = "teacher|cheung";
      if (safeImage(sample.image)) {
        var photo = document.createElement("img");
        photo.src = imageUrl(sample.image);
        photo.alt = "張老師例子：消化系統";
        feature.appendChild(photo);
      }
      var copy = document.createElement("span");
      var whoName = document.createElement("span");
      whoName.className = "name";
      whoName.textContent = "張老師";
      var meta = document.createElement("span");
      meta.className = "meta";
      meta.textContent = "老師例子　消化系統卡";
      var blurb = document.createElement("span");
      blurb.className = "blurb";
      blurb.textContent = sample.prompt;
      copy.appendChild(whoName);
      copy.appendChild(meta);
      copy.appendChild(blurb);
      feature.appendChild(copy);
      groups.appendChild(feature);
    }
    classes().forEach(function (klass) {
      var people = ROSTER.filter(function (row) { return row.klass === klass; });
      var block = document.createElement("section");
      block.className = "class-block";
      var heading = document.createElement("h2");
      heading.textContent = klass + "　" + people.length + " 人";
      block.appendChild(heading);
      var grid = document.createElement("div");
      grid.className = "cards";
      people.forEach(function (row) {
        var id = row.klass + "|" + row.no;
        var list = questionsOf(id);
        var card = document.createElement("button");
        card.type = "button";
        card.className = "card" + (who && who.id === id ? " mine" : "");
        card.dataset.id = id;
        var shot = document.createElement("div");
        shot.className = "shot";
        if (list.length && safeImage(list[0].image)) {
          var img = document.createElement("img");
          img.src = imageUrl(list[0].image);
          img.alt = "";
          shot.appendChild(img);
        } else {
          shot.textContent = "未出題";
        }
        var body = document.createElement("div");
        body.className = "body";
        var name = document.createElement("div");
        name.className = "name";
        name.textContent = row.name;
        var meta = document.createElement("div");
        meta.className = "meta";
        meta.textContent = row.klass + "　" + row.no + "號　" + list.length + " 題";
        body.appendChild(name);
        body.appendChild(meta);
        if (who && who.id === id) {
          var tag = document.createElement("span");
          tag.className = "tag";
          tag.textContent = "我的頁面";
          body.appendChild(tag);
        }
        card.appendChild(shot);
        card.appendChild(body);
        grid.appendChild(card);
      });
      block.appendChild(grid);
      groups.appendChild(block);
    });
    fillScores(document.getElementById("scores"));
  }

  function ownedInfo(qid) {
    return mine.owned.find(function (row) { return row.id === qid; }) || null;
  }

  function myAnswer(qid) {
    return mine.mine.find(function (row) { return row.questionId === qid; }) || null;
  }

  function renderQuestions(ownerId) {
    var box = document.getElementById("questions");
    box.innerHTML = "";
    var list = questionsOf(ownerId);
    var own = who && who.id === ownerId;
    if (!list.length) {
      var empty = document.createElement("p");
      empty.className = "empty";
      empty.textContent = own ? "你還沒有出題。按「加多一題」。" : "這位同學還沒有出題。";
      box.appendChild(empty);
      return;
    }
    list.forEach(function (q) {
      var article = document.createElement("article");
      article.className = "panel q";
      var layout = document.createElement("div");
      layout.className = "q-layout";
      if (safeImage(q.image)) {
        var img = document.createElement("img");
        img.className = "photo";
        img.src = imageUrl(q.image);
        img.alt = "題目相片";
        layout.appendChild(img);
      }
      var pad = document.createElement("div");
      pad.className = "pad";
      var prompt = document.createElement("h3");
      prompt.className = "prompt";
      prompt.textContent = q.prompt;
      pad.appendChild(prompt);
      var names = resultsOf(q.id);
      var right = names.filter(function (row) { return row.correct; }).map(function (row) { return row.who; });
      var all = names.map(function (row) { return row.who; });
      if (own && !q.example) {
        var info = ownedInfo(q.id);
        var key = document.createElement("p");
        key.className = "keyline";
        key.textContent = "正確答案：" + (info ? info.answer : "");
        pad.appendChild(key);
        var actions = document.createElement("div");
        actions.className = "row";
        var edit = document.createElement("button");
        edit.type = "button";
        edit.className = "ghost";
        edit.dataset.act = "edit";
        edit.dataset.id = q.id;
        edit.textContent = "修改這題";
        var del = document.createElement("button");
        del.type = "button";
        del.className = "danger";
        del.dataset.act = "delete";
        del.dataset.id = q.id;
        del.textContent = "刪除這題";
        actions.appendChild(edit);
        actions.appendChild(del);
        pad.appendChild(actions);
        pad.appendChild(editForm(q, info));
      } else if (who) {
        var answered = myAnswer(q.id);
        var form = document.createElement("form");
        form.className = "answer-box";
        form.dataset.act = "answer";
        form.dataset.id = q.id;
        var lab = document.createElement("label");
        lab.textContent = "你的答案";
        var input = document.createElement("input");
        input.name = "text";
        input.maxLength = 40;
        input.required = true;
        input.autocomplete = "off";
        input.setAttribute("aria-label", "你的答案");
        if (q.example) input.placeholder = "由口腔寫到肛門";
        if (answered) input.value = answered.text;
        lab.appendChild(input);
        var button = document.createElement("button");
        button.type = "submit";
        button.className = "primary";
        button.style.marginTop = "10px";
        button.textContent = answered ? "修改答案" : "提交答案";
        form.appendChild(lab);
        form.appendChild(button);
        if (answered) {
          var note = document.createElement("p");
          note.className = "mine-note " + (answered.correct ? "ok" : "bad");
          note.textContent = answered.correct ? "你答對了。" : "未答對。可以修改再提交。";
          form.appendChild(note);
        }
        pad.appendChild(form);
      }
      var rightLine = document.createElement("p");
      rightLine.className = "who-line";
      var rightStrong = document.createElement("strong");
      rightStrong.textContent = "答對：" + nameList(right);
      rightLine.appendChild(rightStrong);
      var allLine = document.createElement("p");
      allLine.className = "who-line";
      allLine.textContent = "已答：" + nameList(all);
      pad.appendChild(rightLine);
      pad.appendChild(allLine);
      layout.appendChild(pad);
      article.appendChild(layout);
      box.appendChild(article);
    });
  }

  function editForm(q, info) {
    var form = document.createElement("form");
    form.className = "fields";
    form.dataset.act = "edit-form";
    form.dataset.id = q.id;
    form.hidden = true;
    form.style.marginTop = "12px";
    var promptLab = document.createElement("label");
    promptLab.textContent = "題目";
    var prompt = document.createElement("input");
    prompt.name = "prompt";
    prompt.maxLength = 80;
    prompt.required = true;
    prompt.autocomplete = "off";
    prompt.setAttribute("aria-label", "題目");
    prompt.value = q.prompt;
    promptLab.appendChild(prompt);
    var keyLab = document.createElement("label");
    keyLab.textContent = "正確答案";
    var key = document.createElement("input");
    key.name = "answer";
    key.maxLength = 8;
    key.required = true;
    key.autocomplete = "off";
    key.setAttribute("aria-label", "正確答案");
    key.value = info && info.answer ? info.answer : "";
    keyLab.appendChild(key);
    var note = document.createElement("p");
    note.className = "hint";
    note.textContent = "只可輸入簡單答案。改正確答案後，同學的對錯會重新計算。";
    var fileLab = document.createElement("label");
    fileLab.className = "file";
    fileLab.textContent = "更換相片";
    var file = document.createElement("input");
    file.type = "file";
    file.accept = "image/jpeg,image/png,image/webp,image/gif";
    file.setAttribute("aria-label", "更換相片");
    fileLab.appendChild(file);
    var photoNote = document.createElement("p");
    photoNote.className = "hint edit-photo";
    photoNote.textContent = "不選新相片就保留原來的。";
    var buttons = document.createElement("div");
    buttons.className = "row";
    var save = document.createElement("button");
    save.type = "submit";
    save.className = "primary";
    save.textContent = "儲存修改";
    var cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "ghost";
    cancel.dataset.act = "cancel-edit";
    cancel.textContent = "取消";
    buttons.appendChild(save);
    buttons.appendChild(cancel);
    form.appendChild(promptLab);
    form.appendChild(keyLab);
    form.appendChild(note);
    form.appendChild(fileLab);
    form.appendChild(photoNote);
    form.appendChild(buttons);
    return form;
  }

  function renderPerson(row) {
    var ownerId = row.example ? "teacher|cheung" : row.klass + "|" + row.no;
    var own = !row.example && who && who.id === ownerId;
    lead.textContent = row.example
      ? "這是老師的例子。看看卡片上的順序，再回答問題。"
      : own
        ? "按「加多一題」寫題目、正確答案，並上載相片。可以出很多題。"
        : "看看同學的題目，在下面作答。不可以在這裡出題。";
    document.getElementById("personTitle").textContent = row.example ? "張老師　例子" : label(row);
    var composer = document.getElementById("composer");
    var addMore = document.getElementById("addMore");
    var addNote = document.getElementById("addNote");
    if (!own) {
      adding = false;
      composer.hidden = true;
      addMore.hidden = true;
      addNote.hidden = true;
    } else {
      var count = questionsOf(who.id).length;
      var full = count >= 20;
      if (full) adding = false;
      composer.hidden = !adding;
      addMore.hidden = adding;
      addMore.disabled = full || busy;
      addNote.hidden = !full;
      addNote.textContent = full ? "每人最多 20 題。" : "";
      document.getElementById("publish").disabled = full || busy;
    }
    renderQuestions(ownerId);
    fillPageAnswers(document.getElementById("personScores"), ownerId);
  }

  function currentPerson() {
    if ((location.hash || "") === "#/teacher") {
      return { klass: "老師", no: "", name: "張老師", id: "teacher|cheung", example: true };
    }
    var match = /^#\/(5[BD])\/(\d+)$/.exec(location.hash || "");
    if (!match) return null;
    if (lockedKlass && match[1] !== lockedKlass) return null;
    return findStudent(match[1], match[2]);
  }

  function render() {
    editing = false;
    if (!who) {
      adding = false;
      show("gate");
      return;
    }
    var row = currentPerson();
    if (row) {
      show("person");
      renderPerson(row);
      return;
    }
    adding = false;
    show("hall");
    renderHall();
  }

  function setForm(text, bad) {
    var node = document.getElementById("formMsg");
    node.textContent = text || "";
    node.className = "form-msg" + (bad ? " bad" : text ? " ok" : "");
  }

  function draw(img, edge, quality) {
    var scale = Math.min(1, edge / Math.max(img.naturalWidth, img.naturalHeight));
    var canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", quality);
  }

  function compress(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var steps = [[1280, 0.82], [1280, 0.7], [1024, 0.7], [800, 0.66]];
        var data = "";
        for (var i = 0; i < steps.length; i += 1) {
          data = draw(img, steps[i][0], steps[i][1]);
          if (data.length < 1500000) break;
        }
        if (!data || data.length >= 1500000) {
          reject(new Error("相片太大，請再選一張。"));
          return;
        }
        resolve(data);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("這張相片讀不到，請改存為 JPEG 或 PNG。"));
      };
      img.src = url;
    });
  }

  function refreshGate() {
    document.getElementById("go").disabled = busy;
  }

  function loginFailed(err) {
    token = "";
    who = null;
    busy = false;
    var found = document.getElementById("found");
    found.textContent = (err && err.message) || "帳戶或密碼不正確。";
    found.className = "found bad";
    refreshGate();
  }

  function resetComposer() {
    pending = "";
    document.getElementById("composer").reset();
    var preview = document.getElementById("preview");
    preview.hidden = true;
    preview.removeAttribute("src");
    setForm("");
  }

  function enter() {
    var account = document.getElementById("account").value.trim();
    var password = document.getElementById("password").value;
    if (busy) return;
    if (!account || !password) {
      var found = document.getElementById("found");
      found.textContent = "請輸入帳戶和密碼。";
      found.className = "found bad";
      return;
    }
    busy = true;
    refreshGate();
    var found = document.getElementById("found");
    found.textContent = "正在核對…";
    found.className = "found";
    var payload = { account: account, password: password };
    if (lockedKlass) payload.klass = lockedKlass;
    api("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then(function (row) {
      document.getElementById("account").value = "";
      document.getElementById("password").value = "";
      found.textContent = "";
      found.className = "found";
      resetComposer();
      lastSig = "";
      if (row.role === "teacher" || row.id === "teacher|cheung") {
        token = row.token;
        who = { klass: "老師", no: "", name: "張老師", id: "teacher|cheung" };
        try { sessionStorage.setItem("ai-photo-teacher-token", row.token); } catch (err) {}
      } else {
        var student = byId(row.id);
        if (!student || student.klass + "|" + student.no !== row.id) {
          throw new Error("帳戶或密碼不正確。");
        }
        if (lockedKlass && student.klass !== lockedKlass) {
          throw new Error("請使用 " + lockedKlass + " 的帳戶。");
        }
        token = row.token;
        who = { klass: student.klass, no: student.no, name: student.name, id: row.id };
        try { sessionStorage.removeItem("ai-photo-teacher-token"); } catch (err) {}
      }
      var active = document.activeElement;
      if (active && active.blur) active.blur();
      busy = false;
      refreshGate();
      if (location.hash !== "#/") location.hash = "#/";
      else return reload().catch(noteLogin);
    }).catch(loginFailed);
  }

  function noteLogin(err) {
    if (err && err.message === "請先登入。") {
      showGate();
      var found = document.getElementById("found");
      found.textContent = "請先登入。";
      found.className = "found bad";
      return;
    }
    setStatus(err.message, true);
  }

  var passwordBox = document.getElementById("password");
  passwordBox.addEventListener("focus", function () {
    passwordBox.removeAttribute("readonly");
  });
  passwordBox.addEventListener("blur", function () {
    if (!passwordBox.value) passwordBox.setAttribute("readonly", "readonly");
  });

  document.getElementById("account").addEventListener("input", function () {
    document.getElementById("found").textContent = "";
    document.getElementById("found").className = "found";
    refreshGate();
  });
  document.getElementById("password").addEventListener("input", refreshGate);
  document.getElementById("account").addEventListener("keydown", function (ev) {
    if (ev.key === "Enter") enter();
  });
  document.getElementById("password").addEventListener("keydown", function (ev) {
    if (ev.key === "Enter") enter();
  });
  document.getElementById("go").addEventListener("click", enter);
  document.getElementById("backBtn").addEventListener("click", function () {
    location.hash = "#/";
  });
  document.getElementById("addMore").addEventListener("click", function () {
    if (!who || busy) return;
    if (questionsOf(who.id).length >= 20) return;
    adding = true;
    document.getElementById("composer").hidden = false;
    document.getElementById("addMore").hidden = true;
    document.getElementById("prompt").focus();
  });

  document.getElementById("groups").addEventListener("click", function (ev) {
    var card = ev.target.closest(".card, .example");
    if (!card) return;
    if (card.dataset.id === "teacher|cheung") {
      location.hash = "#/teacher";
      return;
    }
    var row = byId(card.dataset.id);
    if (!row) return;
    location.hash = "#/" + row.klass + "/" + row.no;
  });

  document.getElementById("photo").addEventListener("change", function () {
    var file = this.files && this.files[0];
    pending = "";
    var preview = document.getElementById("preview");
    preview.hidden = true;
    preview.removeAttribute("src");
    setForm("");
    if (!file) return;
    compress(file).then(function (data) {
      pending = data;
      preview.src = data;
      preview.hidden = false;
    }).catch(function (err) {
      setForm(err.message, true);
    });
  });

  document.getElementById("composer").addEventListener("submit", function (ev) {
    ev.preventDefault();
    if (!who || busy) return;
    var prompt = document.getElementById("prompt").value.trim();
    var answer = document.getElementById("key").value.trim();
    if (!prompt) return setForm("請寫下題目。", true);
    if (!answer) return setForm("請寫下正確答案。", true);
    if ([...answer].length > 8) return setForm("正確答案只可輸入一個簡單詞語。", true);
    if (!pending) return setForm("請先上載相片。", true);
    busy = true;
    document.getElementById("publish").disabled = true;
    setForm("正在發佈…");
    api("/api/question", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: prompt, answer: answer, image: pending })
    }).then(function () {
      pending = "";
      adding = false;
      document.getElementById("composer").reset();
      var preview = document.getElementById("preview");
      preview.hidden = true;
      preview.removeAttribute("src");
      setForm("");
      busy = false;
      return reload();
    }).catch(function (err) {
      busy = false;
      setForm(err.message, true);
    }).then(function () {
      var count = who ? questionsOf(who.id).length : 0;
      document.getElementById("publish").disabled = count >= 20;
    });
  });

  document.getElementById("questions").addEventListener("submit", function (ev) {
    var form = controlFrom(ev, "form");
    if (!form) return;
    if (form.dataset.act === "edit-form") {
      ev.preventDefault();
      saveEdit(form);
      return;
    }
    if (form.dataset.act !== "answer") return;
    ev.preventDefault();
    if (!who || busy) return;
    var text = new FormData(form).get("text");
    text = String(text || "").trim();
    if (!text) return;
    busy = true;
    api("/api/answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId: form.dataset.id, text: text })
    }).then(function () { return reload(); })
      .catch(function (err) { setStatus(err.message, true); })
      .then(function () { busy = false; });
  });

  document.getElementById("questions").addEventListener("change", function (ev) {
    var input = ev.target;
    if (!input || input.type !== "file") return;
    var form = input.closest("form");
    if (!form || form.dataset.act !== "edit-form") return;
    var note = form.querySelector(".edit-photo");
    var file = input.files && input.files[0];
    delete editImages[form.dataset.id];
    if (!file) {
      if (note) note.textContent = "不選新相片就保留原來的。";
      return;
    }
    if (note) note.textContent = "正在讀取相片…";
    compress(file).then(function (data) {
      editImages[form.dataset.id] = data;
      if (note) note.textContent = "已選新相片，儲存後會換上。";
    }).catch(function (err) {
      input.value = "";
      if (note) note.textContent = err.message || "這張相片讀不到。";
    });
  });

  function closeEditors(except) {
    var forms = document.querySelectorAll("#questions form[data-act='edit-form']");
    for (var i = 0; i < forms.length; i += 1) {
      if (forms[i] !== except) forms[i].hidden = true;
    }
    editing = !!except && !except.hidden;
  }

  function saveEdit(form) {
    if (!who || busy) return;
    var qid = form.dataset.id || "";
    var prompt = form.querySelector("input[name='prompt']").value.trim();
    var answer = form.querySelector("input[name='answer']").value.trim();
    var file = form.querySelector("input[type='file']");
    var note = form.querySelector(".edit-photo");
    if (!prompt) return setStatus("請寫下題目。", true);
    if (!answer) return setStatus("請寫下正確答案。", true);
    if ([...answer].length > 8) return setStatus("正確答案只可輸入一個簡單詞語。", true);
    if (file.files && file.files[0] && !editImages[qid]) {
      if (note) note.textContent = "相片還在處理，請再按儲存修改。";
      return;
    }
    var save = form.querySelector("button[type='submit']");
    busy = true;
    save.disabled = true;
    save.textContent = "正在儲存…";
    var payload = { id: qid, prompt: prompt, answer: answer };
    if (editImages[qid]) payload.image = editImages[qid];
    api("/api/edit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then(function () {
      delete editImages[qid];
      editing = false;
      lastSig = "";
      setStatus("已修改這題。");
      return reload(true).catch(function () { return null; });
    }).catch(function (err) {
      if (save.isConnected) {
        save.disabled = false;
        save.textContent = "儲存修改";
      }
      setStatus(err.message || "未能修改。", true);
    }).then(function () { busy = false; });
  }

  document.getElementById("questions").addEventListener("click", function (ev) {
    var button = controlFrom(ev, "button");
    if (!button || !who || busy) return;
    if (button.dataset.act === "edit") {
      var article = button.closest("article");
      var form = article ? article.querySelector("form[data-act='edit-form']") : null;
      if (!form) return;
      var open = form.hidden;
      closeEditors(null);
      if (open) {
        form.hidden = false;
        editing = true;
        var field = form.querySelector("input[name='prompt']");
        if (field) field.focus();
      }
      return;
    }
    if (button.dataset.act === "cancel-edit") {
      var editor = button.closest("form");
      if (editor) {
        editor.hidden = true;
        delete editImages[editor.dataset.id];
      }
      editing = false;
      return;
    }
    if (button.dataset.act !== "delete") return;
    var qid = button.dataset.id || "";
    if (!qid || qid === "teacher-digest") return;
    ev.preventDefault();
    busy = true;
    button.disabled = true;
    button.textContent = "正在刪除…";
    api("/api/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: qid })
    }).then(function () {
      var article = button.closest("article");
      if (article) article.remove();
      lastSig = "";
      setStatus("已刪除這題。");
      return reload(true).catch(function () { return null; });
    }).catch(function (err) {
      if (button.isConnected) {
        button.disabled = false;
        button.textContent = "刪除這題";
        var note = document.createElement("p");
        note.className = "status bad";
        note.textContent = err.message || "未能刪除。";
        button.insertAdjacentElement("afterend", note);
      }
      setStatus(err.message || "未能刪除。", true);
    }).then(function () { busy = false; });
  });

  window.addEventListener("hashchange", function () {
    if (!who || busy || typing()) return;
    editing = false;
    lastSig = "";
    reload().catch(noteLogin);
  });

  setInterval(function () {
    if (!who || busy || typing() || editing || document.hidden) return;
    reload().catch(noteLogin);
  }, 8000);

  function showGate() {
    who = null;
    token = "";
    lastSig = "";
    adding = false;
    busy = false;
    try { sessionStorage.removeItem("ai-photo-who"); } catch (err) {}
    try { sessionStorage.removeItem("ai-photo-teacher-token"); } catch (err) {}
    var account = document.getElementById("account");
    var password = document.getElementById("password");
    if (account) account.value = "";
    if (password) password.value = "";
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    show("gate");
    refreshGate();
  }

  function start() {
    applyLock();
    showGate();
  }

  window.addEventListener("pageshow", function (ev) {
    if (ev.persisted) showGate();
  });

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
