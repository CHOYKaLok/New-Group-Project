// --- 1. Firebase 初始化 ---
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getFirestore, collection, addDoc, query, where, onSnapshot, getDocs } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "YOUR_FIREBASE_API_KEY",
  authDomain: "your-project.firebaseapp.com",
  projectId: "your-project-id",
  storageBucket: "your-project.appspot.com",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:000000000000"
};


const appFirebase = initializeApp(firebaseConfig);
const db = getFirestore(appFirebase);

const app = document.querySelector("#app");
const toast = document.querySelector("#toast");

let activities = [];
let allBookingsMap = {};    // 記錄每個活動目前的預約總數 (ActivityID -> count)
let myBookings = [];        // 當前使用者的所有預約紀錄
let currentHistoryFilter = "all"; // 預設歷史篩選：7天內

let currentPage = "dashboard";
let selectedActivityId = null;
let menuOpen = false;
let toastTimer;
const favoriteIds = new Set(); // 收藏功能狀態

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}

function brand(extraClass = "") {
  return `<div class="brand ${extraClass}"><span class="brand-mark">B</span><span class="brand-name">Booking</span></div>`;
}

// --- 2. 啟動 Firebase 即時監聽與動態人數計算 ---
function initRealtimeSync() {
  const currentUser = sessionStorage.getItem("booking-user");
  if (!currentUser) return;

  // 1. 即時監聽所有預約資料
  onSnapshot(collection(db, "bookings"), (snapshot) => {
    allBookingsMap = {};
    myBookings = [];

    snapshot.forEach((docSnap) => {
      const bData = docSnap.data();
      const actId = bData.ActivityID;

      if (actId) {
        allBookingsMap[actId] = (allBookingsMap[actId] || 0) + 1;
      }

      if (bData.CustomerID === currentUser) {
        myBookings.push({ id: docSnap.id, ...bData });
      }
    });

    updateActivitiesQuota();
    refreshCurrentView();
  });

  // 2. 即時監聽活動資料
  onSnapshot(collection(db, "activities"), (snapshot) => {
    activities = [];
    snapshot.forEach((docSnap) => {
      const data = docSnap.data();
      const actId = docSnap.id;

      const initialQuota = Number(data.BookingQuota ?? data.bookingQuota) || 20;
      const bookedCount = allBookingsMap[actId] || 0;
      const remainingQuota = Math.max(0, initialQuota - bookedCount);

      activities.push({
        id: actId,
        title: data.Name || data.title,
        description: data.Desc || data.description,
        date: data.date || "2026-11-01",
        time: data.timeSlot || "14:00 - 16:00",
        place: data.location || data.place,
        category: data.category || "生活體驗",
        icon: data.img || "☕",
        initialQuota: initialQuota,
        bookingQuota: remainingQuota,
        walkinQuota: Number(data.WalkinQuota ?? data.walkinQuota) || 0,
        deadline: data.Deadline || "—",
        status: data.status || "開放報名"
      });
    });
    updateActivitiesQuota();
    refreshCurrentView();
  });
}

function updateActivitiesQuota() {
  activities.forEach(act => {
    const bookedCount = allBookingsMap[act.id] || 0;
    act.bookingQuota = Math.max(0, act.initialQuota - bookedCount);
  });
}

function refreshCurrentView() {
  if (currentPage === "dashboard") renderDashboard();
  else if (currentPage === "activities") renderTable("activities", activities);
  else if (currentPage === "history") renderHistoryTable();
  else if (currentPage === "favorites") renderTable("favorites", activities.filter(a => favoriteIds.has(a.id)));
  else if (currentPage === "detail" && selectedActivityId) {
    const act = activities.find(a => a.id === selectedActivityId);
    if (act) renderDetail(act);
  }
}

// --- 3. 身分選擇首頁 ---
function renderRoleSelection() {
  currentPage = "roleSelect";
  app.innerHTML = `
    <section class="login-page">
      <aside class="login-art">
        ${brand()}
        <div class="art-copy">
          <div class="eyebrow">Make time for what you love</div>
          <h1>選擇你的身分，<br>開啟專屬體驗。</h1>
          <p>無論是探索活動或管理預約，我們隨時準備為你提供最好的服務。</p>
        </div>
        <div class="art-footer">© 2026 Booking. 用心安排每一場體驗。</div>
      </aside>
      <section class="login-side">
        <div class="login-card">
          ${brand("mobile-brand")}
          <h2>請選擇登入身分</h2>
          <p class="login-subtitle">請選擇要以顧客或員工身分進入系統。</p>
          
          <div class="role-select-box" style="display:flex; flex-direction:column; gap:16px; margin: 24px 0;">
            <button class="primary-button" type="button" id="btn-customer-login" style="background:#4268e8;">
              👤 顧客登入 (Customer)
            </button>
            <button class="primary-button" type="button" id="btn-staff-login" style="background:#314fa9;">
              🛡️ 員工登入 (Staff)
            </button>
          </div>
        </div>
      </section>
    </section>`;

  document.querySelector("#btn-customer-login").addEventListener("click", renderLogin);
  document.querySelector("#btn-staff-login").addEventListener("click", () => {
    window.location.href = "../staff/index.html";
  });
}

// --- 4. 顧客登入頁面 ---
function renderLogin() {
  currentPage = "login";
  app.innerHTML = `
    <section class="login-page">
      <aside class="login-art">
        ${brand()}
        <div class="art-copy">
          <div class="eyebrow">Customer Portal</div>
          <h1>把喜歡的生活，<br>安排進日常。</h1>
        </div>
        <div class="art-footer">© 2026 Booking.</div>
      </aside>
      <section class="login-side">
        <div class="login-card">
          <button class="text-button" type="button" id="back-to-roles" style="margin-bottom:20px;">← 返回選擇身分</button>
          <h2>歡迎回來</h2>
          <form id="login-form" novalidate>
            <label class="form-field">
              <span>帳號 (Username)</span>
              <input id="username" name="username" placeholder="請輸入帳號" required />
            </label>
            <label class="form-field">
              <span>密碼 (Password)</span>
              <input id="password" name="password" type="password" placeholder="請輸入密碼" required />
            </label>
            <div id="form-error" class="form-error" role="alert"></div>
            <button class="primary-button" type="submit">登入 →</button>
          </form>
        </div>
      </section>
    </section>`;

  document.querySelector("#back-to-roles").addEventListener("click", renderRoleSelection);
  document.querySelector("#login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const username = document.querySelector("#username").value.trim();
    const password = document.querySelector("#password").value.trim();
    const error = document.querySelector("#form-error");

    try {
      const q = query(collection(db, "customers"), where("Username", "==", username), where("Password", "==", password));
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        sessionStorage.setItem("booking-user", username);
        showToast("登入成功！");
        initRealtimeSync();
        renderDashboard();
      } else {
        error.textContent = "帳號或密碼不正確。";
      }
    } catch (e) {
      error.textContent = "連線資料庫發生錯誤。";
    }
  });
}

function header() {
  const user = sessionStorage.getItem("booking-user") || "使用者";
  return `<header class="topbar">
    ${brand()}
    <div class="topbar-spacer"></div>
    <span class="welcome">Hello，<strong>${user}</strong></span>
    <div class="profile-wrap">
      <button class="avatar-button" type="button" data-action="menu" aria-label="開啟個人選單" aria-expanded="${menuOpen}">U</button>
      ${menuOpen ? `<div class="profile-menu">
        <button type="button" data-action="profile">個人資料</button>
        <button class="logout" type="button" data-action="logout">登出</button>
      </div>` : ""}
    </div>
  </header>`;
}

function frame(content, title, subtitle = "") {
  app.innerHTML = `<div class="app-shell">${header()}<section class="page-content">
    <div class="page-heading"><div><h1>${title}</h1>${subtitle ? `<p>${subtitle}</p>` : ""}</div></div>${content}
  </section></div>`;
}

function dashboardCard(icon, color, title, description, count, page, isHero = false) {
  const heroStyle = isHero ? "grid-column: 1 / -1; background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%); border: 2px solid #3b82f6;" : "";
  return `<button class="dashboard-card" type="button" data-page="${page}" style="${heroStyle}">
    <span class="card-icon ${color}">${icon}</span>
    <span class="card-text">
      <h3 style="${isHero ? 'font-size: 1.25rem; color: #1e40af;' : ''}">${title}</h3>
      <p>${description}</p>
      <span class="card-count" style="${isHero ? 'color: #2563eb; font-weight: bold;' : ''}">${count}</span>
    </span>
    <span class="card-arrow" aria-hidden="true">›</span>
  </button>`;
}

// --- 5. 主頁面：模塊顯示 1 個星期內（7天內）的預約 ---
function renderDashboard() {
  currentPage = "dashboard";

  const now = new Date();
  const oneWeekLater = new Date();
  oneWeekLater.setDate(now.getDate() + 7);

  // 篩選出 1 個星期內的預約
  const weekBookings = myBookings.filter(booking => {
    if (!booking.date) return false;
    const bDate = new Date(`${booking.date}T00:00:00`);
    return bDate >= new Date(now.toDateString()) && bDate <= oneWeekLater;
  });

  const quickRows = weekBookings.map((booking) => {
    const date = new Date(`${booking.date}T12:00:00`);
    return `<div class="mini-booking">
      <div class="date-tile"><strong>${date.getDate()}</strong><span>${date.toLocaleDateString("zh-TW", { month: "short" })}</span></div>
      <div class="booking-info"><strong>${booking.activityName}</strong><span>${booking.date || '—'}・${booking.timeSlot || ''}</span></div>
      <span class="status-pill">${booking.Status || "預約成功"}</span>
    </div>`;
  }).join("");

  frame(`<p class="section-label">快速導覽</p>
    <div class="dashboard-grid">
      ${dashboardCard("✦", "brand-hero", "🔥 探索與查看活動", "尋找最新上架的精選體驗課程，立即預約你的專屬質感生活", `${activities.length} 場精彩活動上架中`, "activities", true)}
      ${dashboardCard("▤", "orange", "預約歷史", "查看與篩選所有預約與歷史紀錄", `${myBookings.length} 筆總紀錄`, "history")}
      ${dashboardCard("♥", "pink", "我的最愛", "快速找到你收藏的活動", `${favoriteIds.size} 個收藏`, "favorites")}
    </div>
    <section class="quick-panel">
      <div class="quick-panel-head"><h2>📅 一星期內即將參加的活動</h2><button class="text-button" type="button" data-page="history">查看全部預約歷史 →</button></div>
      ${quickRows || '<p style="color:#888; font-size:14px; padding:10px 0;">未來一星期內沒有預約行程</p>'}
    </section>`, "Hello，" + (sessionStorage.getItem("booking-user") || "使用者"), "準備好安排一場新的體驗了嗎？");
}

function dateLabel(date) {
  return date ? new Date(`${date}T12:00:00`).toLocaleDateString("zh-TW", { year: "numeric", month: "2-digit", day: "2-digit" }) : "—";
}

// --- 6. 一般通用表格 (活動與最愛) ---
function renderTable(page, list) {
  currentPage = page;
  const isActivity = page === "activities" || page === "favorites";
  const title = page === "activities" ? "探索活動" : "我的最愛";
  let rows;

  if (!list.length) {
    rows = `<tr><td colspan="6"><div class="empty-state"><strong>目前還沒有內容</strong></div></td></tr>`;
  } else {
    rows = list.map((activity) => `<tr>
      <td>${dateLabel(activity.date)}</td>
      <td class="event-name" style="display:flex; align-items:center; gap:10px;">
        <span style="font-size:24px; width:36px; height:36px; display:flex; align-items:center; justify-content:center; background:#f1f5f9; border-radius:8px;">${activity.icon}</span>
        <div>
          <strong>${activity.title}</strong>
          <div style="font-size:12px; color:#64748b;">剩餘預約名額：${activity.bookingQuota} 人</div>
        </div>
      </td>
      <td>${activity.time}</td>
      <td>${activity.place}</td>
      <td><button class="small-button" type="button" data-detail="${activity.id}">查看詳情</button></td>
      <td><button class="small-button fav ${favoriteIds.has(activity.id) ? "active" : ""}" type="button" data-favorite="${activity.id}">♥</button></td>
    </tr>`).join("");
  }

  frame(`<section class="content-panel">
    <div class="panel-toolbar">
      <button class="back-button" type="button" data-page="dashboard">← 返回</button>
      <input class="search-input" id="table-search" placeholder="搜尋名稱..." />
    </div>
    <div class="table-scroll"><table class="data-table"><thead><tr><th>日期</th><th>活動名稱與剩餘名額</th><th>時間</th><th>地點</th><th>詳情</th><th>收藏</th></tr></thead><tbody>${rows}</tbody></table></div>
  </section>`, title);
}

// --- 7. 預約歷史頁面 (含時間範圍篩選器) ---
function renderHistoryTable() {
  currentPage = "history";

  const now = new Date();

  // 根據選擇的篩選條件過濾資料
  const filteredList = myBookings.filter(booking => {
    if (!booking.date) return false;
    const bDate = new Date(`${booking.date}T00:00:00`);

    if (currentHistoryFilter === "7days") {
      const limitDate = new Date();
      limitDate.setDate(now.getDate() + 7);
      return bDate >= new Date(now.toDateString()) && bDate <= limitDate;
    } else if (currentHistoryFilter === "1month") {
      const limitDate = new Date();
      limitDate.setMonth(now.getMonth() + 1);
      return bDate >= new Date(now.toDateString()) && bDate <= limitDate;
    } else if (currentHistoryFilter === "all") {
      return true; // 全部預約
    }
    return true;
  });

  const rows = filteredList.length === 0
    ? `<tr><td colspan="5"><div class="empty-state"><strong>此時間範圍內沒有預約紀錄</strong></div></td></tr>`
    : filteredList.map((booking) => `<tr>
        <td>${dateLabel(booking.date)}</td>
        <td class="event-name"><strong>${booking.activityName}</strong></td>
        <td>${booking.timeSlot || '—'}</td>
        <td><span class="status-pill">${booking.Status || "預約成功"}</span></td>
        <td><button class="small-button" type="button" data-detail="${booking.ActivityID}">查看活動</button></td>
      </tr>`).join("");

  const content = `
    <section class="content-panel">
      <div class="panel-toolbar" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <button class="back-button" type="button" data-page="dashboard">← 返回</button>
        
        <!-- 時間篩選按鈕群組 -->
        <div style="display:flex; gap:8px;">
        <button type="button" data-filter="all" class="small-button ${currentHistoryFilter === 'all' ? 'primary-button' : ''}" style="padding:6px 12px; ${currentHistoryFilter === 'all' ? 'background:#3b82f6; color:#fff;' : 'background:#f1f5f9; color:#334155;'}">全部預約</button>
          <button type="button" data-filter="7days" class="small-button ${currentHistoryFilter === '7days' ? 'primary-button' : ''}" style="padding:6px 12px; ${currentHistoryFilter === '7days' ? 'background:#3b82f6; color:#fff;' : 'background:#f1f5f9; color:#334155;'}">7天內</button>
          <button type="button" data-filter="1month" class="small-button ${currentHistoryFilter === '1month' ? 'primary-button' : ''}" style="padding:6px 12px; ${currentHistoryFilter === '1month' ? 'background:#3b82f6; color:#fff;' : 'background:#f1f5f9; color:#334155;'}">1個月內</button>
          
        </div>
      </div>
      
      <div class="table-scroll" style="margin-top:16px;">
        <table class="data-table">
          <thead>
            <tr><th>日期</th><th>活動名稱</th><th>時間</th><th>狀態</th><th>活動詳情</th></tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>
  `;

  frame(content, "預約歷史紀錄");
}

function renderDetail(activity) {
  selectedActivityId = activity.id;
  currentPage = "detail";

  const isBooked = myBookings.some((b) => b.ActivityID === activity.id);
  const isSoldOut = activity.bookingQuota <= 0;

  frame(`<section class="content-panel">
    <div class="panel-toolbar">
      <button class="back-button" type="button" data-page="activities">← 返回列表</button>
      <span class="status-pill" style="margin-left:auto; background:#eff6ff; color:#2563eb; border:1px solid #dbeafe;">${activity.status}</span>
    </div>
    <div class="activity-detail" style="display:flex; flex-direction:column; gap:24px; padding:10px 0;">
      
      <div style="display:flex; align-items:center; gap:20px; border-bottom:1px solid #f1f5f9; padding-bottom:20px;">
        <div style="font-size:48px; width:80px; height:80px; display:flex; align-items:center; justify-content:center; background:#f8fafc; border-radius:16px; border:1px solid #e2e8f0;" aria-hidden="true">${activity.icon}</div>
        <div>
          <span style="font-size:12px; font-weight:600; color:#3b82f6; text-transform:uppercase; letter-spacing:0.05em;">${activity.category}</span>
          <h2 style="font-size:24px; font-weight:bold; color:#0f172a; margin:4px 0 0 0;">${activity.title}</h2>
        </div>
      </div>

      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap:16px; background:#f8fafc; padding:20px; border-radius:16px; border:1px solid #f1f5f9;">
        <div class="detail-row" style="display:flex; flex-direction:column; gap:4px;">
          <span style="font-size:12px; color:#64748b; font-weight:500;">📅 活動日期</span>
          <strong style="font-size:15px; color:#1e293b;">${dateLabel(activity.date)}</strong>
        </div>
        <div class="detail-row" style="display:flex; flex-direction:column; gap:4px;">
          <span style="font-size:12px; color:#64748b; font-weight:500;">⏰ 活動時段</span>
          <strong style="font-size:15px; color:#1e293b;">${activity.time}</strong>
        </div>
        <div class="detail-row" style="display:flex; flex-direction:column; gap:4px;">
          <span style="font-size:12px; color:#64748b; font-weight:500;">📍 活動地點</span>
          <strong style="font-size:15px; color:#1e293b;">${activity.place}</strong>
        </div>
        <div class="detail-row" style="display:flex; flex-direction:column; gap:4px;">
          <span style="font-size:12px; color:#64748b; font-weight:500;">👥 剩餘預約名額</span>
          <strong style="font-size:15px; color:${activity.bookingQuota > 0 ? '#10b981' : '#ef4444'};">${activity.bookingQuota} 人</strong>
        </div>
        <div class="detail-row" style="display:flex; flex-direction:column; gap:4px;">
          <span style="font-size:12px; color:#64748b; font-weight:500;">⏳ 報名截止時間</span>
          <strong style="font-size:15px; color:#1e293b;">${activity.deadline.replace('T', ' ')}</strong>
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:8px;">
        <h3 style="font-size:16px; font-weight:bold; color:#0f172a;">活動詳細介紹</h3>
        <p style="font-size:14px; line-height:1.6; color:#475569; background:#ffffff; padding:16px; border-radius:12px; border:1px solid #e2e8f0;">${activity.description}</p>
      </div>

      <button class="primary-button" type="button" data-action="book" data-id="${activity.id}" 
        ${isBooked || isSoldOut ? 'disabled style="background:#94a3b8; cursor:not-allowed;"' : ''} 
        style="margin-top:10px; padding:14px; font-size:16px; font-weight:bold;">
        ${isBooked ? "✓ 已預約此活動" : isSoldOut ? "名額已滿 (Sold Out)" : "立即預約報名 →"}
      </button>

    </div>
  </section>`, "活動詳情");
}

function navigate(page) {
  menuOpen = false;
  if (page === "dashboard") return renderDashboard();
  if (page === "activities") return renderTable(page, activities);
  if (page === "history") return renderHistoryTable();
  if (page === "favorites") return renderTable("favorites", activities.filter((activity) => favoriteIds.has(activity.id)));
}

// 點擊事件與動作處理
document.addEventListener("click", async (event) => {
  // 處理歷史頁面的篩選切換按鈕
  const filterBtn = event.target.closest("[data-filter]");
  if (filterBtn) {
    currentHistoryFilter = filterBtn.dataset.filter;
    renderHistoryTable();
    return;
  }

  const pageButton = event.target.closest("[data-page]");
  if (pageButton) return navigate(pageButton.dataset.page);

  const detailButton = event.target.closest("[data-detail]");
  if (detailButton) {
    const activity = activities.find((item) => item.id === detailButton.dataset.detail);
    if (activity) renderDetail(activity);
    return;
  }

  const favoriteButton = event.target.closest("[data-favorite]");
  if (favoriteButton) {
    const id = favoriteButton.dataset.favorite;
    if (favoriteIds.has(id)) favoriteIds.delete(id);
    else favoriteIds.add(id);
    showToast(favoriteIds.has(id) ? "已加入最愛" : "已從最愛移除");
    return refreshCurrentView();
  }

  const actionButton = event.target.closest("[data-action]");
  if (!actionButton) return;
  const action = actionButton.dataset.action;

  if (action === "menu") {
    menuOpen = !menuOpen;
    refreshCurrentView();
  }
  if (action === "logout") {
    sessionStorage.removeItem("booking-user");
    renderRoleSelection();
  }
  if (action === "back") navigate("activities");

  // 點擊預約報名
  if (action === "book") {
    const id = actionButton.dataset.id;
    const activity = activities.find((item) => item.id === id);
    const user = sessionStorage.getItem("booking-user");

    if (!activity) {
      showToast("找不到該活動資訊");
      return;
    }

    try {
      const checkQuery = query(
        collection(db, "bookings"),
        where("CustomerID", "==", user),
        where("ActivityID", "==", id)
      );
      const existingBookings = await getDocs(checkQuery);

      if (!existingBookings.empty) {
        showToast("您已經預約過此活動了！");
        return;
      }

      if (activity.bookingQuota <= 0) {
        showToast("此活動名額已滿！");
        return;
      }

      await addDoc(collection(db, "bookings"), {
        ActivityID: id,
        activityName: activity.title,
        date: activity.date,
        timeSlot: activity.time,
        CustomerID: user,
        Status: "預約成功",
        createdAt: new Date()
      });

      showToast("預約成功！已加入預約清單。");
      navigate("history"); // 預約成功後跳轉至預約歷史
    } catch (e) {
      console.error("預約失敗錯誤細節：", e);
      showToast("預約寫入失敗，請稍後再試。");
    }
  }
});

// 初始化檢查
if (sessionStorage.getItem("booking-user")) {
  initRealtimeSync();
  renderDashboard();
} else {
  renderRoleSelection();
}