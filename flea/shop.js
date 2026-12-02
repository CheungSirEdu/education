const WALLET = 30;
const VOTER_KEY = "flea-voter-id";
const EXAMPLE_ID = "example-xiaozhi";
const TEACHER = {
  id: "teacher|cheung",
  klass: "老師",
  no: "",
  name: "張老師",
  shopName: "老師示範檔",
  intro: "先看橫額，再按「查看貨品」。",
  banner: "assets/example-stall-banner.jpg?v=2",
  example: true,
};
const EXAMPLE_ITEM = {
  id: EXAMPLE_ID,
  studentId: TEACHER.id,
  title: "3D列印小志",
  price: "30",
  blurb: "全新校服小志，約高9厘米",
  detail: "小志穿志蓮校服，雙手叉腰，站在圓形底座上。這件用3D列印造成，約高9厘米。全新，可以擺在枱面。",
  condition: "全新",
  photo: "assets/example-xiaozhi.jpg?v=2",
  poster: "assets/example-xiaozhi-poster.jpg?v=2",
  example: true,
};

// 前台最上面的廣告橫額。而家只有老師例子，之後先加入同學的貨。
const SIDE_ADS = [
  {
    sellerId: TEACHER.id,
    kicker: "例子",
    title: "3D列印小蓮",
    line: "老師示範檔",
    photo: "assets/example-xiaolian.jpg?v=1",
  },
];

const ADS = [
  {
    sellerId: TEACHER.id,
    kicker: "例子",
    title: EXAMPLE_ITEM.title,
    line: TEACHER.shopName,
    price: EXAMPLE_ITEM.price,
    photo: EXAMPLE_ITEM.photo,
  },
];

const state = {
  view: "gate",
  classes: [],
  students: [],
  sellers: [],
  klass: "",
  no: "",
  voter: null,
  sellerId: "",
  cover: null,
  items: [],
  votes: [],
  left: WALLET,
  income: null,
  productId: "",
  note: "",
  error: "",
  confirmReset: false,
  busy: false,
  adIndex: 0,
};

const app = document.querySelector("#app");
let paintKey = "";
let timer = 0;
let adTimer = 0;
let adSwipe = false;

function esc(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function priceNumber(raw) {
  const text = String(raw || "").trim();
  if (/^\d+$/.test(text)) {
    const number = Number(text);
    if (number >= 1 && number <= WALLET) return number;
  }
  return null;
}

function priceLabel(raw) {
  const number = priceNumber(raw);
  if (number) return number + " 積分";
  const text = String(raw || "").trim();
  return text || "未標價";
}

function votedRow(itemId) {
  return state.votes.find((row) => row.itemId === itemId) || null;
}

function sellerById(id) {
  if (id === TEACHER.id) return TEACHER;
  return state.sellers.find((row) => row.id === id) || null;
}

function isExample(item) {
  return !!(item && (item.example || item.id === EXAMPLE_ID || item.studentId === TEACHER.id));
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

async function api(path, body) {
  const res = await fetch(apiBase + path, body ? {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  } : { cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "未能完成。");
  return data;
}

function render() {
  const key = [state.view, state.sellerId, state.voter && state.voter.id].join("|");
  if (state.view === "sellers") app.innerHTML = sellersHtml();
  else if (state.view === "cover") app.innerHTML = coverHtml();
  else if (state.view === "stall") app.innerHTML = stallHtml();
  else if (state.view === "income") app.innerHTML = incomeHtml();
  else app.innerHTML = gateHtml();
  bind();
  if (key !== paintKey) {
    paintKey = key;
    window.scrollTo(0, 0);
  }
}

function banner() {
  if (state.error) return `<p class="error">${esc(state.error)}</p>`;
  if (state.note) return `<p class="note">${esc(state.note)}</p>`;
  return "";
}

function mallHeader() {
  return `
    <header class="top">
      <img class="mark" src="assets/logo-mark.png" alt="佛教志蓮小學標誌">
      <div>
        <p class="eyebrow">佛教志蓮小學 · 第二學段</p>
        <h1 class="mall-word">CLBPS<span>MALL</span></h1>
      </div>
    </header>`;
}

function header(title, lead) {
  return `
    <header class="top">
      <img class="mark" src="assets/logo-mark.png" alt="佛教志蓮小學標誌">
      <div>
        <p class="eyebrow">佛教志蓮小學 · 第二學段</p>
        <h1>${esc(title)}</h1>
        <p class="lead">${lead}</p>
      </div>
    </header>`;
}

function gateHtml() {
  const options = ['<option value="">請選擇班別</option>']
    .concat(state.classes.map((klass) => `
      <option value="${esc(klass)}"${klass === state.klass ? " selected" : ""}>${esc(klass)}</option>
    `)).join("");
  return `
    <main class="wrap">
      ${header("跳蚤市場投票", "請選擇班別，填寫學號，然後確認。每人有 30 積分。")}
      ${banner()}
      <section class="panel">
        <form class="login-form" id="login">
          <label for="klass">班別</label>
          <select id="klass">${options}</select>
          <label for="no">學號</label>
          <input id="no" type="text" inputmode="numeric" maxlength="2" placeholder="例如 12" value="${esc(state.no)}" autocomplete="off">
          <button class="btn" type="submit">確認</button>
        </form>
      </section>
      <p class="foot-links"><button class="text-btn" type="button" id="open-income">查看收入</button></p>
    </main>`;
}

function walletHtml() {
  const me = state.voter;
  if (!me) return "";
  return `
    <section class="wallet">
      <div>
        <div class="wallet-label">剩餘積分</div>
        <b>${esc(state.left)}</b>
        <p class="wallet-used">已使用 ${esc(WALLET - state.left)}／30</p>
      </div>
      <div class="wallet-who">
        <p>${esc(me.klass)}　${esc(me.no)} 號<br>${esc(me.name)}</p>
      </div>
    </section>`;
}

function adsHtml() {
  if (!ADS.length) return "";
  const total = ADS.length;
  const index = ((state.adIndex || 0) % total + total) % total;
  state.adIndex = index;
  const slides = ADS.map((ad) => `
    <button class="hero-slide" type="button" data-seller="${esc(ad.sellerId)}">
      <span class="hero-copy">
        <span class="hero-kicker">${esc(ad.kicker)}</span>
        <span class="hero-title">${esc(ad.title)}</span>
        <span class="hero-line">${esc(ad.line)}</span>
        <span class="hero-price"><b>${esc(ad.price)}</b><span>積分</span></span>
        <span class="hero-cta">立即查看</span>
      </span>
      <span class="hero-photo"><img alt="" src="${esc(ad.photo)}"></span>
      <span class="hero-tag">廣告</span>
    </button>`).join("");
  const pages = ADS.map((_, i) => `
    <button class="hero-page${i === index ? " is-on" : ""}" type="button" data-ad="${i}" aria-label="第 ${i + 1} 則廣告"${i === index ? ' aria-current="true"' : ""}>${i + 1}</button>`).join("");
  const arrows = total > 1 ? `
    <button class="hero-arrow prev" type="button" aria-label="上一則廣告"></button>
    <button class="hero-arrow next" type="button" aria-label="下一則廣告"></button>` : "";
  return `
    <section class="hero-ads" aria-label="廣告">
      <div class="hero-viewport">
        <div class="hero-track" style="transform:translateX(-${index * 100}%)">${slides}</div>
        ${arrows}
      </div>
      <div class="hero-pages">${pages}</div>
    </section>`;
}

function sideAdsHtml() {
  if (!SIDE_ADS.length) return "";
  const cards = SIDE_ADS.map((ad) => `
    <button class="side-ad" type="button" data-seller="${esc(ad.sellerId)}">
      <span class="side-tag">廣告</span>
      <span class="side-photo"><img alt="" src="${esc(ad.photo)}"></span>
      <span class="side-copy">
        <span class="side-kicker">${esc(ad.kicker)}</span>
        <span class="side-title">${esc(ad.title)}</span>
        <span class="side-line">${esc(ad.line)}</span>
        <span class="side-cta">立即查看</span>
      </span>
    </button>`).join("");
  return `<aside class="side-ads" aria-label="側邊廣告">${cards}</aside>`;
}

function sellersHtml() {
  const cards = state.sellers.map((seller) => `
    <button class="who" type="button" data-seller="${esc(seller.id)}">
      <span class="who-name">${esc(seller.name)}</span>
      <span class="who-class">${esc(seller.klass)}　${esc(seller.no)} 號</span>
      <span class="who-no">${seller.count ? "已上架 " + seller.count + " 件" : "尚未上架"}</span>
    </button>`).join("");
  return `
    <main class="wrap">
      ${mallHeader()}
      ${adsHtml()}
      ${walletHtml()}
      ${banner()}
      <section class="panel">
        <button class="who example" type="button" data-seller="${esc(TEACHER.id)}">
          <span class="who-tag">例子</span>
          <span class="who-copy">
            <span class="who-name">張老師</span>
            <span class="who-no">只供查看，不能投票</span>
          </span>
        </button>
        <div class="stall-row">
          ${sideAdsHtml()}
          <div class="who-grid">${cards}</div>
        </div>
      </section>
    </main>`;
}

function voteButton(item) {
  if (isExample(item)) {
    return `<p class="look-only">只供查看，不能投票</p>`;
  }
  if (state.voter && item.studentId === state.voter.id) {
    return `<button class="btn vote-tile" type="button" disabled>不能投票給自己</button>`;
  }
  const mine = votedRow(item.id);
  if (mine) {
    return `<button class="btn vote-tile" type="button" data-refund="${esc(item.id)}" ${state.busy ? "disabled" : ""}>已投票，退回 ${esc(mine.price)} 積分</button>`;
  }
  const price = priceNumber(item.price);
  if (!price) {
    return `<button class="btn vote-tile" type="button" disabled>暫時不能投票</button>`;
  }
  if (state.left < price) {
    return `<button class="btn vote-tile" type="button" disabled>積分不足</button>`;
  }
  return `<button class="btn vote-tile" type="button" data-buy="${esc(item.id)}" ${state.busy ? "disabled" : ""}>投票 · 扣 ${price} 積分</button>`;
}

function productCard(item) {
  const src = item.pretty || item.photo || item.poster || "";
  const pic = src
    ? `<img alt="${esc(item.title)}" src="${src}">`
    : `<span class="hint">尚未有相片</span>`;
  return `
    <article class="tile">
      <div class="tile-pic">${pic}</div>
      <span class="tile-name">${esc(item.title)}</span>
      <span class="tile-price">${esc(priceLabel(item.price))}</span>
      ${isExample(item) ? voteButton(item) : ""}
      ${item.blurb ? `<span class="tile-blurb">${esc(item.blurb)}</span>` : ""}
      ${item.example && item.detail ? `<p class="tile-detail">${esc(item.detail)}</p>` : ""}
      ${item.example && item.poster ? `<img class="example-poster" alt="海報" src="${esc(item.poster)}">` : ""}
      ${isExample(item) ? "" : voteButton(item)}
    </article>`;
}

function coverHtml() {
  const seller = sellerById(state.sellerId);
  const cover = state.cover || {};
  const title = seller ? seller.name : "攤檔";
  const line = !seller ? "" : seller.example ? "例子 · 不能投票" : `${seller.klass}　${seller.no} 號`;
  const shop = cover.shopName ? `　${cover.shopName}` : "";
  const image = cover.banner
    ? `<img class="stall-banner" alt="攤檔橫額" src="${esc(cover.banner)}">`
    : `<p class="lead">此攤檔尚未上載橫額。</p>`;
  return `
    <main class="wrap">
      ${walletHtml()}
      ${banner()}
      <div class="actions shop-nav">
        <button class="btn-ghost" type="button" id="back-sellers">返回</button>
      </div>
      <section class="panel">
        <div class="stall-head">
          <h2>${esc(title)}</h2>
          <p>${esc(line)}${esc(shop)}</p>
          ${cover.intro ? `<p class="lead">${esc(cover.intro)}</p>` : ""}
        </div>
        ${state.cover ? image : `<p class="lead">正在讀取橫額。</p>`}
        <div class="actions">
          <button class="btn" type="button" id="enter-goods">查看貨品</button>
        </div>
      </section>
    </main>`;
}

function stallHtml() {
  const seller = sellerById(state.sellerId);
  const rows = seller && seller.example
    ? [EXAMPLE_ITEM]
    : state.items.filter((item) => item.studentId === state.sellerId);
  const title = seller ? seller.name : "攤檔";
  const line = !seller ? "" : seller.example ? "例子 · 不能投票" : `${seller.klass}　${seller.no} 號`;
  const shelfClass = seller && seller.example ? "shelf buyer-shelf look-shelf" : "shelf buyer-shelf";
  const goods = rows.length
    ? `<div class="${shelfClass}">${rows.map(productCard).join("")}</div>`
    : `<p class="lead">這位同學尚未上架貨品。</p>`;
  return `
    <main class="wrap">
      ${walletHtml()}
      ${banner()}
      <div class="actions shop-nav">
        <button class="btn-ghost" type="button" id="back-sellers">返回</button>
        <button class="btn-ghost" type="button" id="back-cover">返回橫額</button>
      </div>
      <section class="panel">
        <div class="stall-head">
          <h2>${esc(title)}</h2>
          <p>${esc(line)}${seller && seller.shopName ? "　" + esc(seller.shopName) : ""}</p>
        </div>
        ${goods}
      </section>
    </main>`;
}

function incomeHtml() {
  const pack = state.income || { rows: [], points: 0, votes: 0 };
  const rows = pack.rows.map((row) => `
    <div class="income-row">
      <div>
        <div class="who-name">${esc(row.name)}</div>
        <div class="who-no">${esc(row.klass)}　${esc(row.no)} 號</div>
      </div>
      <div class="income-points">${esc(row.points)}<span>${esc(row.votes)} 票</span></div>
    </div>`).join("");
  const reset = state.confirmReset
    ? `<button class="btn-danger" type="button" id="reset-yes">確定清除全部投票</button>
       <button class="btn-ghost" type="button" id="reset-no">取消</button>`
    : `<button class="btn-danger" type="button" id="reset-ask">清除全部投票</button>`;
  return `
    <main class="wrap">
      ${header("攤檔收入", "此數目即為派發積分卡的數目。此處只顯示每個攤檔的收入，不顯示投票者。")}
      ${banner()}
      <section class="panel">
        <p class="total-line">合計 ${esc(pack.points)} 積分　${esc(pack.votes)} 票</p>
        ${rows || `<p class="lead">尚未有投票。</p>`}
        <div class="actions">${reset}</div>
      </section>
      <p class="foot-links">
        <button class="text-btn" type="button" id="back-gate">返回投票</button>
        <a class="text-btn" href="index.html">賣家後台</a>
      </p>
    </main>`;
}

function bind() {
  const form = document.querySelector("#login");
  if (form) form.addEventListener("submit", (event) => {
    event.preventDefault();
    confirmLogin();
  });
  app.querySelectorAll("[data-seller]").forEach((button) => {
    button.addEventListener("click", () => {
      if (adSwipe) {
        adSwipe = false;
        return;
      }
      openSeller(button.dataset.seller);
    });
  });
  bindAds();
  app.querySelectorAll("[data-buy]").forEach((button) => {
    button.addEventListener("click", () => {
      state.productId = button.dataset.buy;
      castVote("buy");
    });
  });
  app.querySelectorAll("[data-refund]").forEach((button) => {
    button.addEventListener("click", () => {
      state.productId = button.dataset.refund;
      castVote("refund");
    });
  });
  const backSellers = document.querySelector("#back-sellers");
  if (backSellers) backSellers.addEventListener("click", () => {
    state.view = "sellers";
    state.sellerId = "";
    state.cover = null;
    state.error = "";
    state.note = "";
    render();
  });
  const backCover = document.querySelector("#back-cover");
  if (backCover) backCover.addEventListener("click", () => {
    state.error = "";
    state.note = "";
    state.view = "cover";
    render();
  });
  const enterGoods = document.querySelector("#enter-goods");
  if (enterGoods) enterGoods.addEventListener("click", () => {
    state.view = "stall";
    state.error = "";
    state.note = "";
    render();
  });
  const backGate = document.querySelector("#back-gate");
  if (backGate) backGate.addEventListener("click", () => leaveVoter(false));
  const openIncome = document.querySelector("#open-income");
  if (openIncome) openIncome.addEventListener("click", () => openIncomeView());
  const ask = document.querySelector("#reset-ask");
  if (ask) ask.addEventListener("click", () => {
    state.confirmReset = true;
    render();
  });
  const no = document.querySelector("#reset-no");
  if (no) no.addEventListener("click", () => {
    state.confirmReset = false;
    render();
  });
  const yes = document.querySelector("#reset-yes");
  if (yes) yes.addEventListener("click", () => resetVotes());
}

function bindAds() {
  clearInterval(adTimer);
  const root = document.querySelector(".hero-ads");
  if (!root || ADS.length < 2) return;
  const total = ADS.length;
  const go = (next) => {
    state.adIndex = (next + total) % total;
    const track = root.querySelector(".hero-track");
    if (track) track.style.transform = `translateX(-${state.adIndex * 100}%)`;
    root.querySelectorAll(".hero-page").forEach((button, i) => {
      const on = i === state.adIndex;
      button.classList.toggle("is-on", on);
      if (on) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
    });
  };
  const prev = root.querySelector(".hero-arrow.prev");
  const next = root.querySelector(".hero-arrow.next");
  if (prev) prev.addEventListener("click", () => go(state.adIndex - 1));
  if (next) next.addEventListener("click", () => go(state.adIndex + 1));
  root.querySelectorAll("[data-ad]").forEach((button) => {
    button.addEventListener("click", () => go(Number(button.dataset.ad)));
  });
  let startX = 0;
  let moved = false;
  root.addEventListener("pointerdown", (event) => {
    startX = event.clientX;
    moved = false;
  });
  root.addEventListener("pointermove", (event) => {
    if (Math.abs(event.clientX - startX) > 12) moved = true;
  });
  root.addEventListener("pointerup", (event) => {
    if (!moved) return;
    const dx = event.clientX - startX;
    if (Math.abs(dx) < 40) return;
    adSwipe = true;
    go(state.adIndex + (dx < 0 ? 1 : -1));
  });
  const play = () => {
    clearInterval(adTimer);
    adTimer = setInterval(() => go(state.adIndex + 1), 5000);
  };
  play();
  root.addEventListener("pointerenter", () => clearInterval(adTimer));
  root.addEventListener("pointerleave", play);
  root.addEventListener("focusin", () => clearInterval(adTimer));
  root.addEventListener("focusout", play);
}

function confirmLogin() {
  const klass = document.querySelector("#klass").value;
  const raw = document.querySelector("#no").value.trim();
  state.klass = klass;
  state.no = raw;
  state.error = "";
  state.note = "";
  if (!klass) {
    state.error = "請選擇班別。";
    render();
    return;
  }
  if (!/^\d+$/.test(raw)) {
    state.error = "請填寫學號。";
    render();
    return;
  }
  const number = String(parseInt(raw, 10));
  const voter = state.students.find((row) => row.klass === klass && String(parseInt(row.no, 10)) === number);
  if (!voter) {
    state.error = "這個學號不在名單。";
    render();
    return;
  }
  chooseVoter(voter.id);
}

function leaveVoter(clear) {
  if (clear) localStorage.removeItem(VOTER_KEY);
  state.voter = null;
  state.view = "gate";
  state.sellerId = "";
  state.cover = null;
  state.productId = "";
  state.votes = [];
  state.left = WALLET;
  state.error = "";
  state.note = "";
  state.confirmReset = false;
  render();
}

async function openSeller(id) {
  const seller = sellerById(id);
  if (!seller) return;
  state.sellerId = id;
  state.error = "";
  state.note = "";
  if (seller.example) {
    state.view = "cover";
    state.cover = {
      shopName: seller.shopName || "",
      intro: seller.intro || "",
      banner: seller.banner || "",
    };
    render();
    return;
  }
  state.view = "cover";
  state.cover = null;
  render();
  try {
    state.cover = await api("/api/shop?seller=" + encodeURIComponent(id));
  } catch (err) {
    state.error = "未能讀取攤檔橫額。";
    state.cover = {};
  }
  if (state.view === "cover" && state.sellerId === id) render();
}

async function chooseVoter(id) {
  const voter = state.students.find((row) => row.id === id);
  if (!voter) return;
  state.voter = voter;
  state.klass = voter.klass;
  state.no = voter.no;
  state.error = "";
  state.note = "";
  localStorage.setItem(VOTER_KEY, id);
  state.view = "sellers";
  await refreshMarket();
}

async function refreshMarket(quiet) {
  if (!state.voter) return;
  try {
    const data = await api("/api/market?voter=" + encodeURIComponent(state.voter.id));
    state.items = data.items || [];
    state.sellers = data.sellers || [];
    state.votes = data.votes || [];
    state.left = Number.isFinite(data.left) ? data.left : WALLET;
    if (!quiet) state.error = "";
    if ((state.view === "stall" || state.view === "cover") && state.sellerId && !sellerById(state.sellerId)) {
      state.view = "sellers";
      state.sellerId = "";
      state.cover = null;
    }
  } catch (err) {
    state.error = "未能連接投票。請老師確認網站是否已經開啟。";
  }
  if (state.view === "sellers" || state.view === "stall" || state.view === "cover") render();
}

async function castVote(action) {
  if (!state.voter || state.busy || !state.productId) return;
  if (state.productId === EXAMPLE_ID) {
    state.error = "老師的例子只供查看，不能投票。";
    render();
    return;
  }
  state.busy = true;
  state.error = "";
  state.note = "";
  render();
  try {
    await api("/api/vote", {
      voterId: state.voter.id,
      itemId: state.productId,
      action,
    });
    await refreshMarket(true);
    const row = votedRow(state.productId);
    if (action === "buy") {
      state.note = row
        ? `已使用 ${row.price} 積分，剩餘 ${state.left} 積分。`
        : "已投票。";
    } else {
      state.note = `已退回積分，剩餘 ${state.left} 積分。`;
    }
  } catch (err) {
    state.error = err.message || "未能完成。";
  } finally {
    state.busy = false;
    render();
  }
}

async function openIncomeView() {
  state.view = "income";
  state.error = "";
  state.note = "";
  state.confirmReset = false;
  render();
  try {
    state.income = await api("/api/income");
  } catch (err) {
    state.error = "未能讀取收入。";
  }
  render();
}

async function resetVotes() {
  state.error = "";
  try {
    await api("/api/reset", { confirm: "清除" });
    state.confirmReset = false;
    state.note = "已清除全部投票。";
    state.income = await api("/api/income");
    state.votes = [];
    state.left = WALLET;
  } catch (err) {
    state.error = err.message || "未能清除。";
  }
  render();
}

async function main() {
  await loadApiBase();
  try {
    const roster = await api("/api/roster");
    state.classes = roster.classes || [];
    state.students = roster.students || [];
  } catch (err) {
    state.error = "未能載入班別。請重新開啟。";
  }
  const saved = localStorage.getItem(VOTER_KEY);
  const voter = state.students.find((row) => row.id === saved);
  if (voter) {
    state.voter = voter;
    state.view = "sellers";
    await refreshMarket(true);
  }
  render();
  timer = setInterval(() => {
    if ((state.view === "sellers" || state.view === "stall" || state.view === "cover") && state.voter && !state.busy) {
      refreshMarket(true);
    }
  }, 20000);
}

main();
