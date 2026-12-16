const ROSTER = [
  { klass: "4A", no: "2", name: "張希臣" },
  { klass: "4A", no: "3", name: "周子樂" },
  { klass: "4A", no: "6", name: "洪子軒" },
  { klass: "4A", no: "10", name: "林舒漫" },
  { klass: "4A", no: "11", name: "劉祖盛" },
  { klass: "4A", no: "12", name: "吳馨悦" },
  { klass: "4A", no: "13", name: "蘇凱楓" },
  { klass: "4B", no: "1", name: "蔡尚芝" },
  { klass: "4B", no: "4", name: "鄭雅渟" },
  { klass: "4B", no: "12", name: "梁凱銘" },
  { klass: "4B", no: "13", name: "石傑丞" },
  { klass: "4C", no: "6", name: "鄭愷桐" },
  { klass: "4C", no: "9", name: "甘子墨" },
  { klass: "4C", no: "20", name: "陳卓豐" },
].map((student) => ({ ...student, id: student.klass + "|" + student.no }));

const TEACHER = {
  klass: "老師",
  no: "",
  name: "張老師",
  id: "teacher|cheung",
  example: true,
  shopName: "老師示範檔",
  intro: "這是老師的例子。攤檔要有名稱、介紹和橫額。貨品要有相片和價錢。",
  banner: "assets/example-stall-banner.jpg?v=2",
};
const EXAMPLE_ID = "example-xiaozhi";

function exampleItem() {
  return {
    id: EXAMPLE_ID,
    studentId: TEACHER.id,
    title: "3D列印小志",
    price: "30",
    blurb: "全新校服小志，約高9厘米",
    detail: "小志穿志蓮校服，雙手叉腰，站在圓形底座上。這件用3D列印造成，約高9厘米。全新，可以擺在枱面。課堂用積分換。",
    condition: "全新",
    photo: "assets/example-xiaozhi.jpg?v=2",
    pretty: "",
    poster: "assets/example-xiaozhi-poster.jpg?v=2",
    posterKind: "made",
    example: true,
    updated: 1,
    created: 1,
  };
}

function findStudent(id) {
  if (id === TEACHER.id) return TEACHER;
  return ROSTER.find((row) => row.id === id) || null;
}

function classLine(me) {
  if (!me || !me.no) return "老師示範";
  return me.klass + "　" + me.no + " 號";
}

function sellerLine(me) {
  if (!me) return "";
  if (!me.no) return me.name;
  return classLine(me) + "　" + me.name;
}

const DB_NAME = "flea-term2";
const DB_VER = 1;

const state = {
  view: "home",
  me: null,
  items: [],
  counts: {},
  draft: blankDraft(),
  busy: "",
  note: "",
  error: "",
  confirmId: "",
  editing: false,
  stallEditing: false,
  productId: "",
  shot: 0,
  shopBackup: null,
  banners: {},
};

const app = document.querySelector("#app");
let paintKey = "";

function blankDraft() {
  return {
    title: "",
    price: "",
    blurb: "",
    detail: "",
    condition: "",
    photo: "",
    pretty: "",
    poster: "",
    posterKind: "",
  };
}

function draftFromItem(item) {
  return {
    title: item.title || "",
    price: item.price || "",
    blurb: item.blurb || "",
    detail: item.detail || "",
    condition: item.condition || "",
    photo: item.photo || "",
    pretty: item.pretty || "",
    poster: item.poster || "",
    posterKind: item.posterKind || "",
  };
}

function uid() {
  return crypto.randomUUID();
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("students")) {
        db.createObjectStore("students", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("items")) {
        const store = db.createObjectStore("items", { keyPath: "id" });
        store.createIndex("studentId", "studentId", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("aborted"));
  });
}

async function dbAll(storeName) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function dbGet(storeName, id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function dbPut(storeName, value) {
  const db = await openDb();
  const tx = db.transaction(storeName, "readwrite");
  tx.objectStore(storeName).put(value);
  await txDone(tx);
}

async function dbDelete(storeName, id) {
  const db = await openDb();
  const tx = db.transaction(storeName, "readwrite");
  tx.objectStore(storeName).delete(id);
  await txDone(tx);
}

async function loadCounts() {
  const rows = await dbAll("items");
  const counts = {};
  for (const row of rows) counts[row.studentId] = (counts[row.studentId] || 0) + 1;
  state.counts = counts;
}

async function loadItems() {
  if (!state.me) {
    state.items = [];
    return;
  }
  const rows = await dbAll("items");
  state.items = rows
    .filter((row) => row.studentId === state.me.id)
    .sort((a, b) => b.updated - a.updated);
  if (state.me.id === TEACHER.id && !state.items.some((row) => row.id === EXAMPLE_ID)) {
    state.items.push(exampleItem());
    state.items.sort((a, b) => b.updated - a.updated);
  }
}

function esc(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function priceLabel(raw) {
  const text = String(raw || "").trim();
  if (/^\d+(\.\d+)?$/.test(text)) return text + " 積分";
  return text;
}

function readPrice(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "";
  const number = Number(digits);
  if (number > 30) return null;
  return String(number);
}

function priceParts(raw) {
  const text = String(raw || "").trim();
  if (/^\d+(\.\d+)?$/.test(text)) return { num: text, unit: "積分" };
  return { num: text || "未標價", unit: "" };
}

function shopTitle(me) {
  const custom = (me && me.shopName || "").trim();
  return custom || (me ? me.name + "的攤檔" : "攤檔");
}

function stallReady(me) {
  if (!me || me.id === TEACHER.id) return true;
  return !!(String(me.shopName || "").trim() && String(me.intro || "").trim() && me.banner);
}

function publicItem(item) {
  return {
    id: item.id,
    title: item.title || "",
    price: String(item.price || "").trim(),
    blurb: item.blurb || "",
    detail: item.detail || "",
    condition: item.condition || "",
    photo: item.photo || "",
    pretty: item.pretty || "",
    poster: item.poster || "",
  };
}

let apiBase = "";

async function loadApiBase() {
  try {
    const res = await fetch("api-base.json", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    apiBase = String(data.api || "").replace(/\/$/, "");
  } catch (err) {
    apiBase = "";
  }
}

function apiUrl(path) {
  return apiBase + path;
}

async function publishStall() {
  if (!state.me || state.me.id === TEACHER.id) return "synced";
  const items = state.items
    .filter((row) => row.studentId === state.me.id && row.id !== EXAMPLE_ID)
    .map(publicItem);
  try {
    const res = await fetch(apiUrl("/api/catalog"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: state.me.id,
        shopName: state.me.shopName || "",
        intro: state.me.intro || "",
        banner: state.me.banner || "",
        items,
      }),
    });
    if (res.ok) return "synced";
    if (res.status === 404) return "local";
    return "failed";
  } catch (err) {
    return "failed";
  }
}

function syncNote(result, whenSynced) {
  if (result === "synced") return whenSynced;
  if (result === "local") return "已儲存在這部電腦。";
  return "已儲存在這部電腦。前台尚未更新。";
}

function render() {
  const key = [state.view, state.productId, state.editing, state.stallEditing].join("|");
  if (state.view === "stall") app.innerHTML = stallHtml();
  else if (state.view === "product") app.innerHTML = productHtml();
  else app.innerHTML = homeHtml();
  bind();
  if (state.view === "home") loadBanners();
  if (key !== paintKey) {
    paintKey = key;
    window.scrollTo(0, 0);
  }
}

function bannerSlot(id) {
  const banner = state.banners[id] || "";
  if (!banner) return `<span class="who-banner empty" aria-hidden="true"></span>`;
  return `<img class="who-banner" alt="" src="${esc(banner)}">`;
}

let bannerToken = 0;

async function loadBanners() {
  const token = ++bannerToken;
  const local = {};
  try {
    const rows = await dbAll("students");
    for (const row of rows) {
      if (row && row.id) local[row.id] = row.banner || "";
    }
  } catch (err) {
    /* 這部電腦沒有已存橫額時，改看雲端。 */
  }
  await Promise.all(ROSTER.map(async (student) => {
    let remote = "";
    try {
      const res = await fetch(apiUrl("/api/shop?seller=" + encodeURIComponent(student.id)), { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        remote = typeof data.banner === "string" ? data.banner : "";
      }
    } catch (err) {
      remote = "";
    }
    if (token !== bannerToken || state.view !== "home") return;
    const banner = remote || local[student.id] || "";
    if ((state.banners[student.id] || "") === banner) return;
    state.banners[student.id] = banner;
    const card = app.querySelector('.who[data-open="' + CSS.escape(student.id) + '"]');
    const slot = card && card.querySelector(".who-banner");
    if (!slot) return;
    if (banner) {
      const img = document.createElement("img");
      img.className = "who-banner";
      img.alt = "";
      img.src = banner;
      slot.replaceWith(img);
    } else if (slot.tagName !== "SPAN") {
      const blank = document.createElement("span");
      blank.className = "who-banner empty";
      blank.setAttribute("aria-hidden", "true");
      slot.replaceWith(blank);
    }
  }));
}

function homeHtml() {
  const cards = ROSTER.map((student) => {
    const count = state.counts[student.id] || 0;
    return `
    <button class="who" type="button" data-open="${esc(student.id)}">
      <span class="who-name">${esc(student.name)}</span>
      <span class="who-class">${esc(student.klass)}　${esc(student.no)} 號</span>
      ${bannerSlot(student.id)}
      <span class="who-no">${count ? "已上架 " + count + " 件" : "按此上架"}</span>
    </button>`;
  }).join("");
  return `
    <main class="wrap">
      <header class="top">
        <img class="mark" src="assets/logo-mark.png" alt="佛教志蓮小學標誌">
        <div>
          <p class="eyebrow">佛教志蓮小學</p>
          <h1>第二學段跳蚤市場<span class="keep">後台</span></h1>
          <a class="btn-ghost logo-download" href="assets/logo-full.png" download="佛教志蓮小學標誌.png" target="_blank" rel="noopener">下載學校標誌</a>
        </div>
      </header>
      <section class="panel">
        <button class="who example" type="button" data-open="${esc(TEACHER.id)}">
          <span class="who-tag">例子</span>
          <span class="who-copy">
            <span class="who-name">張老師</span>
            <span class="who-no">按此查看如何出售一件貨品</span>
          </span>
        </button>
        <div class="who-grid">${cards}</div>
      </section>
    </main>`;
}

function tileHtml(item, editing) {
  const src = item.pretty || item.photo || item.poster || "";
  const pic = src
    ? `<img alt="${esc(item.title)}" src="${src}">`
    : `<span class="hint">尚未有相片</span>`;
  return `
    <article class="tile">
      <button class="tile-hit" type="button" data-item="${esc(item.id)}" data-go="${editing ? "edit" : "view"}">
        <span class="tile-pic">${pic}</span>
        <span class="tile-name">${esc(item.title)}</span>
        <span class="tile-price">${esc(priceLabel(item.price))}</span>
      </button>
      ${editing ? `
        <div class="tile-tools">
          ${state.confirmId === item.id
            ? `<button class="btn-danger" type="button" data-del="${esc(item.id)}">確定刪除</button>`
            : `<button class="btn-danger" type="button" data-ask="${esc(item.id)}">刪除</button>`}
        </div>` : ""}
    </article>`;
}

function stallHtml() {
  const me = state.me;
  const editing = state.stallEditing;
  const tiles = state.items.map((item) => tileHtml(item, editing)).join("");
  const ready = stallReady(me);
  const add = ready ? `<button class="tile add" type="button" id="add">新增一件貨品</button>` : "";
  const need = ready ? "" : `<p class="fine">請填寫攤檔名稱、攤檔介紹並上載橫額。完成後才可新增貨品。</p>`;
  const shownBanner = me.banner
    ? `<img class="stall-banner" alt="橫額" src="${esc(me.banner)}">`
    : "";
  const banner = editing ? "" : `
    <section class="shop-banner">
      <img class="mark" src="assets/logo-mark.png" alt="">
      <div>
        <p class="eyebrow">佛教志蓮小學 · 跳蚤市場</p>
        <h1>${esc(shopTitle(me))}</h1>
        <p class="shop-who">${esc(sellerLine(me))}</p>
        ${me.intro ? `<p class="lead">${esc(me.intro)}</p>` : ""}
      </div>
    </section>
    ${shownBanner}`;
  const form = editing ? `
    <section class="panel">
      <h2>編輯攤檔</h2>
      <label for="shopName">攤檔名稱 <span class="hint">買家會看到</span></label>
      <input id="shopName" type="text" maxlength="16" enterkeyhint="done" autocomplete="off" placeholder="例如 故事小店" value="${esc(me.shopName || "")}">
      <label for="shopIntro">攤檔介紹</label>
      <textarea id="shopIntro" maxlength="80" enterkeyhint="done" placeholder="例如 歡迎用積分換故事書">${esc(me.intro || "")}</textarea>
      <label>橫額</label>
      <p class="fine">請用人工智能製作一張海報，然後上載到此處。買家進入攤檔時會先看到這張橫額，再按入去才看到貨品。</p>
      ${me.banner ? `<img class="banner-preview" alt="橫額預覽" src="${esc(me.banner)}">` : `<p class="hint">尚未上載橫額</p>`}
      ${me.banner ? `<button class="btn-danger banner-delete" type="button" id="delete-banner">刪除橫額</button>` : ""}
      <label class="file banner-upload">上載橫額<input id="banner-file" type="file" accept="image/*"></label>
      <div class="actions stall-save">
        <button class="btn" type="button" id="save-shop">儲存</button>
        <button class="btn-ghost" type="button" id="cancel-shop">取消</button>
      </div>
      ${msg()}
    </section>` : msg();
  return `
    <main class="wrap">
      <div class="bar">
        <div class="me">
          <span class="pill">${esc(classLine(me))}</span>
          <strong>${esc(me.name)}</strong>
        </div>
        <div class="actions" style="margin-top:0">
          <button class="btn-ghost" type="button" id="back">返回</button>
          ${editing ? "" : `<button class="btn" type="button" id="edit-stall">編輯這個攤檔</button>`}
        </div>
      </div>
      ${banner}
      ${form}
      <section class="panel">
        <h2>貨品${state.items.length ? "（" + state.items.length + "）" : ""}</h2>
        ${need}
        ${state.items.length && !editing ? `<p class="fine">按一件貨品，即可查看詳情。</p>` : ""}
        ${tiles || add ? `<div class="shelf">${tiles}${add}</div>` : (ready ? `<p class="empty">這個攤檔尚未有貨品。請按「新增一件貨品」。</p>` : "")}
      </section>
    </main>`;
}

function shotsOf(record) {
  const shots = [];
  const main = record.pretty || record.photo;
  if (main) shots.push({ src: main, label: "貨品" });
  if (record.poster) shots.push({ src: record.poster, label: "海報" });
  if (record.photo && record.pretty) shots.push({ src: record.photo, label: "原相" });
  return shots;
}

function productHtml() {
  const me = state.me;
  const editing = state.editing;
  const item = state.items.find((row) => row.id === state.productId);
  if (!editing && !item) {
    return `
      <main class="wrap">
        <section class="panel">
          <h2>找不到這件貨品</h2>
          <button class="btn" type="button" id="back-stall">返回攤檔</button>
        </section>
      </main>`;
  }
  const record = editing ? state.draft : item;
  const shots = shotsOf(record);
  if (state.shot >= shots.length) state.shot = 0;
  const current = shots[state.shot];
  const parts = priceParts(record.price);
  const thumbs = shots.map((shot, index) => `
    <button class="thumb${index === state.shot ? " on" : ""}" type="button" data-shot="${index}" aria-label="${esc(shot.label)}">
      <img alt="" src="${shot.src}">
    </button>`).join("");
  const stage = current
    ? `<div class="stage"><img alt="${esc(record.title || "貨品")}" src="${current.src}"></div>`
    : `<div class="stage empty-stage"><span class="hint">尚未有相片</span></div>`;
  const tools = editing ? `
    <div class="photo-actions">
      <label class="file">從相簿選擇<input id="photo" type="file" accept="image/*"></label>
    </div>
    <p class="fine">請從相簿選擇已有相片。</p>
    ${shots.length ? `<button class="btn-danger photo-delete" type="button" id="delete-photo">刪除相片</button>` : ""}` : "";
  const titleBlock = editing ? `
    <label for="title">物品名稱</label>
    <input id="title" type="text" maxlength="24" enterkeyhint="done" autocomplete="off" placeholder="例如 故事書" value="${esc(record.title)}">
    <label for="price">價錢 <span class="hint">最多 30 積分</span></label>
    <input id="price" type="text" inputmode="numeric" maxlength="2" enterkeyhint="done" autocomplete="off" placeholder="例如 15" value="${esc(record.price)}">
    <label for="blurb">一句介紹</label>
    <input id="blurb" type="text" maxlength="40" enterkeyhint="done" autocomplete="off" placeholder="例如 九成新，頁面齊全" value="${esc(record.blurb)}">
    <label for="condition">狀況</label>
    <select id="condition">
      <option value=""${record.condition ? "" : " selected"}>尚未選擇</option>
      <option value="全新"${record.condition === "全新" ? " selected" : ""}>全新</option>
      <option value="九成新"${record.condition === "九成新" ? " selected" : ""}>九成新</option>
      <option value="有使用痕跡"${record.condition === "有使用痕跡" ? " selected" : ""}>有使用痕跡</option>
    </select>` : `
    <p class="sku">跳蚤市場貨品</p>
    <h1>${esc(record.title || "未命名")}</h1>
    <p class="mall-price"><b>${esc(parts.num)}</b>${parts.unit ? `<span>${esc(parts.unit)}</span>` : ""}</p>
    ${record.blurb ? `<p class="blurb">${esc(record.blurb)}</p>` : ""}
    <dl class="specs">
      <div><dt>賣家</dt><dd>${esc(me.name)}</dd></div>
      <div><dt>班別</dt><dd>${esc(classLine(me))}</dd></div>
      ${record.condition ? `<div><dt>狀況</dt><dd>${esc(record.condition)}</dd></div>` : ""}
    </dl>
    <ul class="bullets">
      <li>由 ${esc(me.name)} 出售</li>
      <li>課堂用積分卡</li>
      <li>${esc(shopTitle(me))}</li>
    </ul>`;
  const detailBlock = editing ? `
    <h2 class="form-h">商品簡介</h2>
    <textarea id="detail" maxlength="300" enterkeyhint="done" placeholder="寫清楚這件貨的樣子、新舊、有什麼配件" aria-label="商品簡介">${esc(record.detail)}</textarea>` : (
    record.detail && record.detail.trim()
      ? `<p class="prose">${esc(record.detail)}</p>`
      : `<p class="empty">尚未填寫介紹。</p>`
  );
  const buyerActions = editing ? `
    <div class="actions">
      <button class="btn" type="button" id="save" ${state.busy ? "disabled" : ""}>儲存這件貨品</button>
      <button class="btn-ghost" type="button" id="cancel-edit">取消</button>
      ${state.productId
        ? (state.confirmId === state.productId
          ? `<button class="btn-danger" type="button" data-del="${esc(state.productId)}">確定刪除</button>`
          : `<button class="btn-danger" type="button" data-ask="${esc(state.productId)}">刪除這件貨品</button>`)
        : ""}
    </div>` : `
    <div class="actions">
      <button class="btn" type="button" id="edit-product">編輯這件貨品</button>
    </div>`;
  const others = !editing
    ? state.items.filter((row) => row.id !== state.productId)
    : [];
  const more = others.length ? `
    <section class="panel">
      <h2>同一攤檔的其他貨品</h2>
      <div class="shelf">${others.map((row) => tileHtml(row, false)).join("")}</div>
    </section>` : "";
  return `
    <main class="wrap">
      <nav class="crumb">
        <button type="button" id="crumb-home">跳蚤市場</button>
        <span>/</span>
        <button type="button" id="crumb-stall">${esc(shopTitle(me))}</button>
        <span>/</span>
        <span class="crumb-now">${esc(record.title || (editing ? "新的一件貨品" : "貨品"))}</span>
      </nav>
      <section class="sheet">
        ${editing ? "" : `<div class="sheet-back"><button class="btn-ghost" type="button" id="back-stall">返回攤檔</button></div>`}
        <div class="product-top">
          <div class="gallery">
            ${stage}
            ${thumbs ? `<div class="thumbs">${thumbs}</div>` : ""}
            ${tools}
          </div>
          <div class="buy">
            ${titleBlock}
            ${editing ? detailBlock : ""}
            ${msg()}
            ${buyerActions}
          </div>
        </div>
        ${editing ? "" : `<div class="product-detail"><h2>商品簡介</h2>${detailBlock}</div>`}
      </section>
      ${editing ? "" : more}
    </main>`;
}

function msg() {
  return `${state.error ? `<div class="error">${esc(state.error)}</div>` : ""}${state.note ? `<div class="note">${esc(state.note)}</div>` : ""}`;
}

function bind() {
  app.querySelectorAll("[data-open]").forEach((button) => {
    button.addEventListener("click", () => openStudent(button.dataset.open));
  });
  app.querySelectorAll("[data-item]").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.dataset.go === "edit") {
        rememberShop().then(() => startEditProduct(button.dataset.item));
      } else {
        openProduct(button.dataset.item);
      }
    });
  });
  app.querySelectorAll("[data-shot]").forEach((button) => {
    button.addEventListener("click", () => {
      state.shot = Number(button.dataset.shot) || 0;
      render();
    });
  });
  app.querySelectorAll("[data-down]").forEach((button) => {
    button.addEventListener("click", () => downloadItem(button.dataset.down));
  });
  app.querySelectorAll("[data-ask]").forEach((button) => {
    button.addEventListener("click", () => {
      captureDraft();
      captureShop();
      state.confirmId = button.dataset.ask;
      render();
    });
  });
  app.querySelectorAll("[data-del]").forEach((button) => {
    button.addEventListener("click", () => removeItem(button.dataset.del));
  });

  const back = app.querySelector("#back");
  if (back) back.addEventListener("click", goHome);
  const editStall = app.querySelector("#edit-stall");
  if (editStall) editStall.addEventListener("click", beginStallEdit);
  const saveShopBtn = app.querySelector("#save-shop");
  if (saveShopBtn) saveShopBtn.addEventListener("click", saveShop);
  const deleteBanner = app.querySelector("#delete-banner");
  if (deleteBanner) deleteBanner.addEventListener("click", () => {
    captureShop();
    state.me.banner = "";
    state.error = "";
    state.note = "橫額已刪除。請再上載，然後按「儲存」。";
    render();
  });
  const cancelShop = app.querySelector("#cancel-shop");
  if (cancelShop) cancelShop.addEventListener("click", cancelStallEdit);
  const add = app.querySelector("#add");
  if (add) add.addEventListener("click", () => {
    captureShop();
    if (!stallReady(state.me)) {
      state.error = "請先填寫攤檔名稱、攤檔介紹並上載橫額。";
      render();
      return;
    }
    rememberShop().then(() => publishStall()).then(addProduct);
  });

  const shopName = app.querySelector("#shopName");
  const shopIntro = app.querySelector("#shopIntro");
  if (shopName) shopName.addEventListener("input", () => { state.me.shopName = shopName.value; });
  if (shopIntro) shopIntro.addEventListener("input", () => { state.me.intro = shopIntro.value; });

  for (const id of ["title", "blurb", "detail", "condition"]) {
    const el = app.querySelector("#" + id);
    if (el) el.addEventListener("input", () => { state.draft[id] = el.value; });
  }
  const price = app.querySelector("#price");
  if (price) price.addEventListener("input", () => {
    const next = readPrice(price.value);
    if (next === null) {
      price.value = state.draft.price;
      return;
    }
    price.value = next;
    state.draft.price = next;
  });
  const photo = app.querySelector("#photo");
  if (photo) photo.addEventListener("change", () => onPhoto(photo.files && photo.files[0]));
  const deletePhoto = app.querySelector("#delete-photo");
  if (deletePhoto) deletePhoto.addEventListener("click", () => {
    captureDraft();
    state.draft.photo = "";
    state.draft.pretty = "";
    state.draft.poster = "";
    state.draft.posterKind = "";
    state.shot = 0;
    state.error = "";
    state.note = "相片已刪除。請再上載，然後按「儲存」。";
    render();
  });
  for (const id of ["banner-file"]) {
    const input = app.querySelector("#" + id);
    if (input) input.addEventListener("change", () => onBanner(input.files && input.files[0]));
  }
  app.querySelectorAll("input[type=text], textarea").forEach((el) => {
    el.addEventListener("focus", () => {
      window.setTimeout(() => el.scrollIntoView({ block: "center", inline: "nearest" }), 280);
    });
  });
  const save = app.querySelector("#save");
  if (save) save.addEventListener("click", () => { captureDraft(); saveItem(); });
  const cancelEdit = app.querySelector("#cancel-edit");
  if (cancelEdit) cancelEdit.addEventListener("click", cancelProductEdit);
  const editProduct = app.querySelector("#edit-product");
  if (editProduct) editProduct.addEventListener("click", () => startEditProduct(state.productId));
  for (const id of ["back-stall", "crumb-stall"]) {
    const button = app.querySelector("#" + id);
    if (button) button.addEventListener("click", backToStall);
  }
  const crumbHome = app.querySelector("#crumb-home");
  if (crumbHome) crumbHome.addEventListener("click", goHome);
}

function captureDraft() {
  for (const id of ["title", "blurb", "detail", "condition"]) {
    const el = document.querySelector("#" + id);
    if (el) state.draft[id] = el.value;
  }
  const price = document.querySelector("#price");
  if (price) {
    const next = readPrice(price.value);
    if (next === null) price.value = state.draft.price;
    else state.draft.price = next;
  }
}

function captureShop() {
  if (!state.me) return;
  const name = document.querySelector("#shopName");
  const intro = document.querySelector("#shopIntro");
  if (name) state.me.shopName = name.value.trim();
  if (intro) state.me.intro = intro.value.trim();
}

function studentRecord() {
  return {
    id: state.me.id,
    klass: state.me.klass,
    no: state.me.no,
    name: state.me.name,
    shopName: state.me.shopName || "",
    intro: state.me.intro || "",
    banner: state.me.banner || "",
    updated: Date.now(),
  };
}

async function rememberShop() {
  if (!state.stallEditing || !state.me) return;
  captureShop();
  await dbPut("students", studentRecord());
  state.shopBackup = {
    shopName: state.me.shopName || "",
    intro: state.me.intro || "",
    banner: state.me.banner || "",
  };
}

async function goHome() {
  state.view = "home";
  state.me = null;
  state.editing = false;
  state.stallEditing = false;
  state.productId = "";
  state.draft = blankDraft();
  state.error = "";
  state.note = "";
  state.confirmId = "";
  await loadCounts();
  render();
}

function beginStallEdit() {
  state.shopBackup = {
    shopName: state.me.shopName || "",
    intro: state.me.intro || "",
    banner: state.me.banner || "",
  };
  state.stallEditing = true;
  state.note = "";
  state.error = "";
  state.confirmId = "";
  render();
}

function cancelStallEdit() {
  if (state.shopBackup && state.me) {
    state.me.shopName = state.shopBackup.shopName;
    state.me.intro = state.shopBackup.intro;
    state.me.banner = state.shopBackup.banner || "";
  }
  state.stallEditing = false;
  state.confirmId = "";
  state.note = "";
  state.error = "";
  render();
}

async function saveShop() {
  captureShop();
  state.error = "";
  if (state.me.id !== TEACHER.id && !stallReady(state.me)) {
    state.error = "請填寫攤檔名稱、攤檔介紹，並上載橫額。";
    render();
    return;
  }
  try {
    await dbPut("students", studentRecord());
    if (state.me.id !== TEACHER.id) state.banners[state.me.id] = state.me.banner || "";
    state.stallEditing = false;
    state.note = syncNote(await publishStall(), "攤檔已儲存。買家前台會看到。");
  } catch (err) {
    state.error = "攤檔尚未儲存。";
  }
  render();
}

function backToStall() {
  captureDraft();
  state.view = "stall";
  state.editing = false;
  state.productId = "";
  state.confirmId = "";
  state.error = "";
  state.note = "";
  state.shot = 0;
  render();
}

function addProduct() {
  if (!stallReady(state.me)) {
    state.error = "請先填寫攤檔名稱、攤檔介紹並上載橫額。";
    render();
    return;
  }
  state.productId = "";
  state.view = "product";
  state.editing = true;
  state.draft = blankDraft();
  state.shot = 0;
  state.error = "";
  state.note = "";
  state.confirmId = "";
  render();
}

function openProduct(id) {
  if (!state.items.some((row) => row.id === id)) return;
  state.productId = id;
  state.view = "product";
  state.editing = false;
  state.shot = 0;
  state.error = "";
  state.note = "";
  state.confirmId = "";
  render();
}

function startEditProduct(id) {
  const item = state.items.find((row) => row.id === id);
  if (!item) return;
  state.productId = id;
  state.view = "product";
  state.editing = true;
  state.draft = draftFromItem(item);
  state.shot = 0;
  state.error = "";
  state.note = "";
  state.confirmId = "";
  render();
}

function cancelProductEdit() {
  state.editing = false;
  state.error = "";
  state.note = "";
  state.confirmId = "";
  if (!state.productId) {
    state.view = "stall";
    state.draft = blankDraft();
  }
  render();
}

async function openStudent(id) {
  const student = findStudent(id);
  if (!student) return;
  const saved = await dbGet("students", id);
  state.me = {
    ...student,
    shopName: saved?.shopName || student.shopName || "",
    intro: saved?.intro || student.intro || "",
    banner: saved?.banner || student.banner || "",
  };
  state.view = "stall";
  state.editing = false;
  state.stallEditing = false;
  state.productId = "";
  state.draft = blankDraft();
  state.error = "";
  state.note = "";
  state.confirmId = "";
  state.shot = 0;
  await loadItems();
  if (state.me.id !== TEACHER.id) {
    let remoteOk = false;
    try {
      const res = await fetch(apiUrl("/api/shop?seller=" + encodeURIComponent(state.me.id)), { cache: "no-store" });
      if (res.ok) {
        remoteOk = true;
        const remote = await res.json();
        if (!state.me.shopName && remote.shopName) state.me.shopName = remote.shopName;
        if (!state.me.intro && remote.intro) state.me.intro = remote.intro;
        if (!state.me.banner && remote.banner) state.me.banner = remote.banner;
      }
    } catch (err) {
      remoteOk = false;
    }
    if (remoteOk && state.items.some((row) => row.id !== EXAMPLE_ID)) {
      if (await publishStall() === "failed") state.note = "這部電腦已有貨品，但前台尚未更新。";
    }
  }
  render();
}

function imageFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("decode"));
    };
    image.src = url;
  });
}

async function decodeFile(file) {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch (err) {
    try {
      return await createImageBitmap(file);
    } catch (again) {
      return imageFromFile(file);
    }
  }
}

function photoReadError(file) {
  const kind = ((file && file.type) || "").toLowerCase();
  const name = ((file && file.name) || "").toLowerCase();
  if (kind.includes("heic") || kind.includes("heif") || name.endsWith(".heic") || name.endsWith(".heif")) {
    return "這張是 HEIC。請在相簿轉成 JPEG 再上載。";
  }
  return "這張相片無法讀取。請從相簿再選擇一張 JPEG。";
}

async function fileToDataUrl(file, edge, quality) {
  if (!file) throw new Error("沒有相片");
  if (file.size > 20 * 1024 * 1024) throw new Error("這張相片太大。請拍攝近一點，或選擇較小的一張。");
  const bitmap = await decodeFile(file);
  try {
    const width = bitmap.width;
    const height = bitmap.height;
    if (!width || !height) throw new Error("empty");
    const scale = Math.min(1, edge / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", quality);
  } finally {
    if (bitmap.close) bitmap.close();
  }
}

async function onPhoto(file) {
  if (!file) return;
  captureDraft();
  state.error = "";
  state.note = "";
  try {
    state.draft.photo = await fileToDataUrl(file, 1280, 0.86);
    state.draft.pretty = "";
    state.shot = 0;
    state.note = "相片已放好。";
  } catch (err) {
    state.error = err && err.message && err.message.indexOf("太大") >= 0
      ? err.message
      : photoReadError(file);
  }
  render();
}

async function onOwnPoster(file) {
  if (!file) return;
  captureDraft();
  state.error = "";
  try {
    state.draft.poster = await fileToDataUrl(file, 1600, 0.88);
    state.draft.posterKind = "upload";
    state.shot = 1;
    state.note = "已使用自行製作的海報。按「儲存」後會放到這件貨品。";
  } catch (err) {
    state.error = err && err.message && err.message.indexOf("太大") >= 0
      ? err.message
      : photoReadError(file);
  }
  render();
}

async function beautify() {
  const source = state.draft.photo;
  if (!source) {
    state.error = "請先上載物品相片。";
    render();
    return;
  }
  state.busy = "ai";
  state.error = "";
  state.note = "AI 正在整理這張相片的背景和光線。";
  render();
  try {
    const res = await fetch("/api/beautify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: source }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "AI 美化暫時用不到。");
    state.draft.pretty = data.image;
    state.shot = 0;
    state.note = "美化完成。貨品仍是原來那一件。可以製作海報。";
    if (state.draft.posterKind === "made") await makePoster("made", true);
  } catch (err) {
    state.error = err.message || "AI 美化暫時無法使用。可以先用原相製作海報。";
    state.note = "";
  } finally {
    state.busy = "";
    render();
  }
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("圖片載入失敗"));
    image.src = src;
  });
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapText(ctx, text, maxWidth) {
  const chars = [...text];
  const lines = [];
  let line = "";
  for (const ch of chars) {
    const next = line + ch;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = ch;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 2);
}

async function drawPoster() {
  const draft = state.draft;
  const photo = draft.pretty || draft.photo;
  if (!photo) throw new Error("請先上載物品相片。");
  if (!draft.title.trim()) throw new Error("請填寫物品名稱。");
  if (!String(draft.price).trim()) throw new Error("請填寫價錢。");
  const [item, mark] = await Promise.all([
    loadImage(photo),
    loadImage("assets/logo-mark.png"),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1440;
  const ctx = canvas.getContext("2d");
  const cream = ctx.createLinearGradient(0, 0, 0, 1440);
  cream.addColorStop(0, "#f7f1e6");
  cream.addColorStop(1, "#efe4d0");
  ctx.fillStyle = cream;
  ctx.fillRect(0, 0, 1080, 1440);

  ctx.fillStyle = "#246246";
  ctx.fillRect(0, 0, 1080, 250);
  ctx.fillStyle = "#b8893d";
  ctx.fillRect(0, 250, 1080, 8);
  ctx.drawImage(mark, 56, 36, 176, 176);
  ctx.fillStyle = "#fffaf3";
  ctx.font = "700 64px PingFang HK, PingFang TC, sans-serif";
  ctx.fillText("佛教志蓮小學", 260, 118);
  ctx.font = "500 32px PingFang HK, PingFang TC, sans-serif";
  ctx.fillStyle = "#d7eccf";
  ctx.fillText("第二學段 · 實戰跳蚤市場", 264, 176);

  const frame = { x: 150, y: 286, w: 780, h: 700 };
  ctx.save();
  ctx.shadowColor = "rgba(40, 60, 30, 0.18)";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 16;
  roundRect(ctx, frame.x, frame.y, frame.w, frame.h, 28);
  ctx.fillStyle = "#fffaf3";
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, frame.x + 18, frame.y + 18, frame.w - 36, frame.h - 36, 20);
  ctx.clip();
  const boxW = frame.w - 36;
  const boxH = frame.h - 36;
  const scale = Math.min(boxW / item.width, boxH / item.height);
  const dw = item.width * scale;
  const dh = item.height * scale;
  ctx.drawImage(item, frame.x + 18 + (boxW - dw) / 2, frame.y + 18 + (boxH - dh) / 2, dw, dh);
  ctx.restore();

  ctx.fillStyle = "#1c2b22";
  ctx.font = "700 54px PingFang HK, PingFang TC, sans-serif";
  const titleLines = wrapText(ctx, draft.title.trim(), 920);
  titleLines.forEach((line, index) => ctx.fillText(line, 78, 1076 + index * 62));

  const price = priceLabel(draft.price);
  ctx.font = "800 48px PingFang HK, PingFang TC, sans-serif";
  const priceW = Math.min(924, Math.max(280, ctx.measureText(price).width + 72));
  const priceY = 1188;
  roundRect(ctx, 78, priceY, priceW, 96, 48);
  ctx.fillStyle = "#246246";
  ctx.fill();
  ctx.fillStyle = "#fffaf3";
  ctx.fillText(price, 78 + 36, priceY + 64);

  ctx.fillStyle = "#184832";
  ctx.fillRect(0, 1328, 1080, 112);
  ctx.fillStyle = "#fffaf3";
  ctx.font = "600 34px PingFang HK, PingFang TC, sans-serif";
  const who = state.me.no
    ? `${state.me.klass}　${state.me.no} 號　${state.me.name}`
    : `${state.me.name}　示範`;
  ctx.fillText(who, 78, 1396);

  return canvas.toDataURL("image/jpeg", 0.9);
}

async function makePoster(kind, silent) {
  state.error = "";
  try {
    state.draft.poster = await drawPoster();
    state.draft.posterKind = kind;
    state.shot = 1;
    if (!silent) state.note = "海報已製作完成。如合適，請按儲存。";
  } catch (err) {
    state.error = err.message || "海報尚未製作完成。";
    if (silent) throw err;
  }
  if (!silent) render();
}

async function onBanner(file) {
  const input = document.querySelector("#banner-file");
  if (input) input.value = "";
  if (!file || !state.me) return;
  captureShop();
  state.error = "";
  state.note = "";
  try {
    let edge = 1600;
    let quality = 0.82;
    let url = await fileToDataUrl(file, edge, quality);
    while (url.length > 1700000 && quality > 0.5) {
      quality -= 0.12;
      edge = Math.round(edge * 0.85);
      url = await fileToDataUrl(file, edge, quality);
    }
    if (url.length > 1800000) throw new Error("橫額太大，請再上載一次。");
    state.me.banner = url;
    state.note = "橫額已放好。請按「儲存」。";
  } catch (err) {
    state.error = err && err.message && (err.message.indexOf("太大") >= 0 || err.message.indexOf("橫額") >= 0)
      ? err.message
      : photoReadError(file);
  }
  render();
}

async function saveItem() {
  state.error = "";
  const price = readPrice(state.draft.price);
  if (price === null) {
    state.error = "價錢最多是 30 積分。";
    render();
    return;
  }
  try {
    const existing = state.items.find((row) => row.id === state.productId);
    const item = {
      id: existing ? existing.id : uid(),
      studentId: state.me.id,
      title: state.draft.title.trim(),
      price,
      blurb: state.draft.blurb.trim(),
      detail: state.draft.detail.trim(),
      condition: state.draft.condition,
      photo: state.draft.photo,
      pretty: state.draft.pretty,
      poster: state.draft.poster,
      posterKind: state.draft.posterKind || "made",
      created: existing?.created || Date.now(),
      updated: Date.now(),
    };
    await dbPut("items", item);
    state.productId = item.id;
    state.editing = false;
    state.shot = 0;
    await loadItems();
    state.note = syncNote(await publishStall(), "已儲存。買家前台會看到。");
  } catch (err) {
    state.error = err.message || "尚未儲存。";
  }
  render();
}

function dataUrlToBlob(dataUrl) {
  const comma = dataUrl.indexOf(",");
  const meta = dataUrl.slice(0, comma);
  const body = dataUrl.slice(comma + 1);
  const mime = (meta.match(/data:([^;]+)/) || [])[1] || "image/jpeg";
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function fallbackDownload(href, filename) {
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function savePicture(href, filename) {
  if (!href) return;
  const name = filename.endsWith(".jpg") || filename.endsWith(".png") ? filename : filename + ".jpg";
  if (href.startsWith("data:") && navigator.share && navigator.canShare) {
    try {
      const blob = dataUrlToBlob(href);
      const file = new File([blob], name, { type: blob.type || "image/jpeg" });
      if (navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: name }).catch((err) => {
          if (!err || err.name !== "AbortError") fallbackDownload(href, name);
        });
        return;
      }
    } catch (err) {
      /* 這部裝置無法分享，改為下載。 */
    }
  }
  fallbackDownload(href, name);
}

function downloadItem(id) {
  const item = state.items.find((row) => row.id === id);
  if (!item || !item.poster || !state.me) return;
  savePicture(item.poster, `${state.me.klass}${state.me.no}-${item.title}-海報.jpg`);
}

function downloadDraftPoster() {
  if (!state.draft.poster || !state.me) return;
  savePicture(state.draft.poster, `${state.me.klass}${state.me.no}-${state.draft.title || "海報"}-海報.jpg`);
}

async function removeItem(id) {
  if (id === EXAMPLE_ID) {
    const rows = await dbAll("items");
    const saved = rows.some((row) => row.id === EXAMPLE_ID);
    if (saved) await dbDelete("items", id);
    state.confirmId = "";
    state.note = saved ? "已還原老師的例子。" : "這件是老師的例子，保留給同學查看。";
    if (state.productId === id) {
      state.productId = "";
      state.view = "stall";
      state.editing = false;
      state.draft = blankDraft();
    }
    await loadItems();
    render();
    return;
  }
  await dbDelete("items", id);
  state.confirmId = "";
  if (state.productId === id) {
    state.productId = "";
    state.view = "stall";
    state.editing = false;
    state.draft = blankDraft();
  }
  await loadItems();
  state.note = syncNote(await publishStall(), "已刪除這件貨品。");
  render();
}

async function main() {
  await loadApiBase();
  await loadCounts();
  render();
}

main();
