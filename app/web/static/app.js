console.log("app.js v6");

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g,
  (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function api(path, method = "GET", body) {
  const opts = { method, headers: {} };
  if (body !== undefined) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(path, opts);
  if (res.status === 401 && document.body.dataset.page !== "login") {
    location.href = "/login";
    throw new Error("Сессия истекла");
  }
  if (!res.ok) {
    let msg = "Ошибка " + res.status;
    try { msg = (await res.json()).detail || msg; } catch {}
    throw new Error(msg);
  }
  return res.status === 204 ? null : res.json();
}

const guard = (fn) => async (...args) => {
  try { await fn(...args); } catch (e) { toast(e.message, "error"); }
};

/* ---------- Тосты ---------- */
function toast(message, type = "info") {
  let wrap = $(".toasts");
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.className = "toasts";
    document.body.appendChild(wrap);
  }
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  wrap.appendChild(el);
  setTimeout(() => {
    el.classList.add("out");
    setTimeout(() => el.remove(), 220);
  }, 3500);
}

/* ---------- Модалки ---------- */
function openModal({ title, subtitle = "", body, okText = "Сохранить", cancelText = "Отменить", danger = false, onSubmit, onMount }) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "modal-overlay";
    overlay.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <h3>${esc(title)}</h3>
        ${subtitle ? `<p class="modal-sub">${esc(subtitle)}</p>` : ""}
        <form>
          <div class="modal-body">${body}</div>
          <p class="modal-error" hidden></p>
          <div class="modal-actions">
            <button type="button" class="btn ghost" data-cancel>${esc(cancelText)}</button>
            <button type="submit" class="btn ${danger ? "danger" : "primary"}" data-ok>${esc(okText)}</button>
          </div>
        </form>
      </div>`;
    document.body.appendChild(overlay);
    document.body.classList.add("modal-open");

    const form = overlay.querySelector("form");
    const err = overlay.querySelector(".modal-error");
    const okBtn = overlay.querySelector("[data-ok]");
    let closed = false;

    const close = (result) => {
      if (closed) return;
      closed = true;
      document.removeEventListener("keydown", onKey);
      overlay.classList.add("closing");
      setTimeout(() => {
        overlay.remove();
        if (!$(".modal-overlay")) document.body.classList.remove("modal-open");
      }, 170);
      resolve(result);
    };
    const onKey = (e) => { if (e.key === "Escape") close(false); };
    document.addEventListener("keydown", onKey);
    overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(false); });
    overlay.querySelector("[data-cancel]").onclick = () => close(false);

    form.onsubmit = async (e) => {
      e.preventDefault();
      err.hidden = true;
      okBtn.disabled = true;
      okBtn.classList.add("loading");
      try {
        const result = await onSubmit(new FormData(form), form);
        close(result === undefined ? true : result);
      } catch (ex) {
        err.textContent = ex.message;
        err.hidden = false;
        okBtn.disabled = false;
        okBtn.classList.remove("loading");
      }
    };

    requestAnimationFrame(() => {
      overlay.classList.add("open");
      if (onMount) onMount(form, overlay);
      const first = overlay.querySelector("input, select") || okBtn;
      first.focus();
    });
  });
}

function confirmAction({ title, text, okText = "Да", cancelText = "Нет" }) {
  return openModal({
    title,
    body: `<p class="confirm-text">${esc(text)}</p>`,
    okText, cancelText, danger: true,
    onSubmit: () => true,
  });
}

/* ---------- Общее для страниц ---------- */
let currentUser = null;

function bindCommon(me) {
  currentUser = me;

  const who = $("#whoami");
  if (who) who.textContent = me.username;

  const adminLink = $("#admin-link");
  if (adminLink) adminLink.hidden = me.role !== "admin";

  const scanBtn = $("#scan");
  if (scanBtn) scanBtn.hidden = me.role !== "admin";

  const profileBtn = $("#profile-btn");
  if (profileBtn) profileBtn.onclick = () => openProfileModal();

  const logoutBtn = $("#logout");
  if (logoutBtn) logoutBtn.onclick = guard(async () => {
    await api("/api/auth/logout", "POST");
    location.href = "/login";
  });
}

async function openProfileModal() {
  const me = currentUser;
  await openModal({
    title: "Мой профиль",
    subtitle: "Смена логина и пароля",
    okText: "Сохранить",
    body: `
      <label class="field"><span>Логин</span>
        <input name="username" value="${esc(me.username)}" minlength="3" maxlength="64" required autocomplete="username">
      </label>
      <label class="field"><span>Текущий пароль</span>
        <input name="current_password" type="password" required autocomplete="current-password" placeholder="Обязательно для любых изменений">
      </label>
      <label class="field"><span>Новый пароль</span>
        <input name="new_password" type="password" minlength="6" maxlength="72" autocomplete="new-password" placeholder="Оставьте пустым, чтобы не менять">
      </label>
      <label class="field"><span>Повторите новый пароль</span>
        <input name="new_password2" type="password" minlength="6" maxlength="72" autocomplete="new-password" placeholder="Повтор нового пароля">
      </label>`,
    onSubmit: async (fd) => {
      const username = fd.get("username").trim();
      const current_password = fd.get("current_password");
      const new_password = fd.get("new_password");
      const new_password2 = fd.get("new_password2");
      if (new_password && new_password !== new_password2) throw new Error("Новые пароли не совпадают");
      if (!new_password && new_password2) throw new Error("Введите новый пароль");

      const payload = { current_password };
      let changed = false;
      if (username !== me.username) { payload.username = username; changed = true; }
      if (new_password) { payload.new_password = new_password; changed = true; }
      if (!changed) throw new Error("Измените логин или задайте новый пароль");

      const updated = await api("/api/auth/me", "PATCH", payload);
      currentUser = updated;
      const who = $("#whoami");
      if (who) who.textContent = updated.username;
      toast("Профиль обновлён", "success");
      return true;
    },
  });
}

/* ---------- Логин ---------- */
function initLogin() {
  const form = $("#login-form");
  const error = $("#error");
  const password = $("#password");
  const toggle = $("#toggle-password");

  if (toggle && password) {
    toggle.onclick = () => {
      const show = password.type === "password";
      password.type = show ? "text" : "password";
      toggle.textContent = show ? "🙈" : "👁";
      toggle.setAttribute("aria-label", show ? "Скрыть пароль" : "Показать пароль");
      password.focus();
    };
  }

  form.addEventListener("input", () => { error.textContent = ""; });

  form.onsubmit = async (e) => {
    e.preventDefault();
    const submitBtn = form.querySelector('button[type="submit"]');
    const f = new FormData(form);
    submitBtn.disabled = true;
    submitBtn.classList.add("loading");
    try {
      await api("/api/auth/login", "POST", {
        username: f.get("username"),
        password: f.get("password"),
      });
      location.href = "/";
    } catch (err) {
      error.textContent = err.message;
      submitBtn.disabled = false;
      submitBtn.classList.remove("loading");
    }
  };
}

/* ---------- Настройки контроллера ---------- */

const TZ_OPTIONS = [
  [-480, "UTC−8 — Лос-Анджелес (зима)"],
  [-420, "UTC−7 — Денвер (зима)"],
  [-360, "UTC−6 — Чикаго (зима)"],
  [-300, "UTC−5 — Нью-Йорк (зима)"],
  [-180, "UTC−3 — Сан-Паулу"],
  [0, "UTC±0 — Лондон (зима)"],
  [60, "UTC+1 — Берлин, Париж (зима)"],
  [120, "UTC+2 — Калининград, Афины"],
  [180, "UTC+3 — Москва, Минск, Стамбул"],
  [210, "UTC+3:30 — Тегеран"],
  [240, "UTC+4 — Самара, Дубай, Тбилиси"],
  [270, "UTC+4:30 — Кабул"],
  [300, "UTC+5 — Екатеринбург, Алматы"],
  [330, "UTC+5:30 — Индия"],
  [345, "UTC+5:45 — Непал"],
  [360, "UTC+6 — Омск"],
  [390, "UTC+6:30 — Янгон"],
  [420, "UTC+7 — Красноярск, Бангкок"],
  [480, "UTC+8 — Иркутск, Пекин"],
  [540, "UTC+9 — Якутск, Токио"],
  [600, "UTC+10 — Владивосток, Сидней"],
  [660, "UTC+11 — Магадан"],
  [720, "UTC+12 — Камчатка"],
];

const NTP_INTERVALS = [
  [3600, "Каждый час"],
  [10800, "Каждые 3 часа"],
  [21600, "Каждые 6 часов"],
  [43200, "Каждые 12 часов"],
  [86400, "Раз в сутки"],
];

function tzLabel(minutes) {
  const sign = minutes < 0 ? "-" : "+";
  const abs = Math.abs(minutes);
  const h = String(Math.floor(abs / 60)).padStart(2, "0");
  const m = String(abs % 60).padStart(2, "0");
  return `UTC${sign}${h}:${m}`;
}

function minutesOf(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function hhmmOf(minutes) {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/* Та же нормализация, что в прошивке: сортировка, склейка повторов,
   склейка через полночь. Показываем результат до сохранения. */
function normalizeSchedule(events) {
  const map = new Map();
  for (const e of events) {
    if (!/^\d{2}:\d{2}$/.test(e.time)) return { error: "Некорректное время" };
    const minute = minutesOf(e.time);
    if (minute > 1439) return { error: `Время вне диапазона: ${e.time}` };
    if (map.has(minute) && map.get(minute) !== e.state) {
      return { error: `Два разных действия в ${e.time}` };
    }
    map.set(minute, e.state);
  }
  const out = [];
  for (const minute of [...map.keys()].sort((a, b) => a - b)) {
    const state = map.get(minute);
    if (out.length && out[out.length - 1].state === state) continue;
    out.push({ time: hhmmOf(minute), state });
  }
  if (out.length > 1 && out[0].state === out[out.length - 1].state) out.shift();
  return { events: out, dropped: events.length - out.length };
}

function scheduleRowHtml(event) {
  return `
    <div class="sched-row">
      <input type="time" class="sched-time" value="${esc(event.time || "08:00")}" step="60">
      <select class="sched-state">
        <option value="on" ${event.state ? "selected" : ""}>Включить</option>
        <option value="off" ${event.state ? "" : "selected"}>Выключить</option>
      </select>
      <button type="button" class="icon-btn danger sched-del" title="Удалить событие" aria-label="Удалить событие">🗑</button>
    </div>`;
}

function readScheduleRows(block) {
  return [...block.querySelectorAll(".sched-row")].map((row) => ({
    time: row.querySelector(".sched-time").value,
    state: row.querySelector(".sched-state").value === "on",
  }));
}

function updateSchedulePreview(block) {
  const preview = block.querySelector(".sched-preview");
  const rows = readScheduleRows(block);
  const filled = rows.filter((e) => e.time);
  if (filled.length !== rows.length) {
    preview.className = "sched-preview error";
    preview.textContent = "⚠ Заполните время во всех событиях";
    return;
  }
  const result = normalizeSchedule(filled);
  if (result.error) {
    preview.className = "sched-preview error";
    preview.textContent = "⚠ " + result.error;
    return;
  }
  if (!result.events.length) {
    preview.className = "sched-preview muted";
    preview.textContent = "Событий нет — расписание ничего не делает";
    return;
  }
  preview.className = "sched-preview";
  const chain = result.events.map((e) => `${e.time} ${e.state ? "ВКЛ" : "ВЫКЛ"}`).join(" → ");
  preview.textContent = chain + (result.dropped > 0 ? `  (убрано повторов: ${result.dropped})` : "");
}

function wireScheduleBlock(block) {
  const enabled = block.querySelector(".sched-enabled");
  const wrap = block.querySelector(".sched-wrap");
  const list = block.querySelector(".sched-list");

  const wireRows = () => {
    block.querySelectorAll(".sched-row").forEach((row) => {
      row.querySelector(".sched-del").onclick = () => { row.remove(); updateSchedulePreview(block); };
      row.querySelector(".sched-time").oninput = () => updateSchedulePreview(block);
      row.querySelector(".sched-state").onchange = () => updateSchedulePreview(block);
    });
  };

  block.querySelector(".sched-add").onclick = () => {
    const rows = readScheduleRows(block);
    const last = rows[rows.length - 1];
    const next = last
      ? { time: hhmmOf(Math.min(1439, minutesOf(last.time || "08:00") + 60)), state: !last.state }
      : { time: "08:00", state: true };
    list.insertAdjacentHTML("beforeend", scheduleRowHtml(next));
    wireRows();
    updateSchedulePreview(block);
  };

  enabled.onchange = () => {
    wrap.hidden = !enabled.checked;
    updateSchedulePreview(block);
  };

  wireRows();
  wrap.hidden = !enabled.checked;
  updateSchedulePreview(block);
}

function timeStatusHtml(status) {
  if (!status) return '<span class="muted">Статус времени недоступен</span>';
  if (!status.synced) {
    return `<span class="chip red">время не синхронизировано</span>
      <span class="muted">Расписание не работает. ${esc(status.last_error || "Нет связи с NTP")}</span>`;
  }
  const ago = status.last_sync_ago_seconds ?? 0;
  const next = status.next_sync_in_seconds ?? 0;
  return `<span class="chip green">${esc(status.local_time)}</span>
    <span class="muted">синхронизировано ${Math.floor(ago / 60)} мин назад · следующая через ${Math.floor(next / 60)} мин</span>`;
}

async function openControllerConfigModal(c) {
  if (!c.is_online) {
    toast("Контроллер не в сети — настройки доступны только для онлайн-устройств", "error");
    return;
  }

  let config;
  let status = null;
  try {
    config = await api(`/api/controllers/${c.id}/config`);
    try {
      status = await api(`/api/controllers/${c.id}/schedule`);
    } catch { /* статус времени не критичен для редактирования */ }
  } catch (e) {
    toast(e.message, "error");
    return;
  }

  const original = JSON.parse(JSON.stringify(config));
  const tzOptions = TZ_OPTIONS.slice();
  if (!tzOptions.some(([v]) => v === config.tz_offset_minutes)) {
    tzOptions.unshift([config.tz_offset_minutes, `Текущее: ${tzLabel(config.tz_offset_minutes)}`]);
  }
  const intervals = NTP_INTERVALS.slice();
  if (!intervals.some(([v]) => v === config.ntp_interval_seconds)) {
    intervals.unshift([config.ntp_interval_seconds, `Каждые ${Math.round(config.ntp_interval_seconds / 60)} мин`]);
  }

  await openModal({
    title: "Настройки контроллера",
    subtitle: `${c.ip} · ${config.device_name}`,
    okText: "Сохранить на устройстве",
    cancelText: "Отменить",
    body: `
      <label class="field">
        <span>Имя контроллера</span>
        <input name="device_name" value="${esc(config.device_name)}" maxlength="32" required>
      </label>

      <details class="config-time" ${status && !status.synced ? "open" : ""}>
        <summary>🕒 Время и синхронизация</summary>
        <div class="time-status" data-time-status>${timeStatusHtml(status)}</div>
        <label class="field">
          <span>Часовой пояс</span>
          <select name="tz_offset_minutes">
            ${tzOptions.map(([v, label]) => `<option value="${v}" ${v === config.tz_offset_minutes ? "selected" : ""}>${esc(label)}</option>`).join("")}
          </select>
        </label>
        <label class="field">
          <span>NTP-сервер</span>
          <input name="ntp_host" value="${esc(config.ntp_host)}" maxlength="64" required>
        </label>
        <label class="field">
          <span>Интервал синхронизации</span>
          <select name="ntp_interval_seconds">
            ${intervals.map(([v, label]) => `<option value="${v}" ${v === config.ntp_interval_seconds ? "selected" : ""}>${esc(label)}</option>`).join("")}
          </select>
        </label>
        <button type="button" class="btn small ghost" data-sync>Синхронизировать сейчас</button>
        <p class="config-note">
          💡 Без интернета время идёт по внутреннему генератору ESP32 и может плыть.
          Пока время не синхронизировано, расписание не работает.
          Часовой пояс — фиксированное смещение, переход на летнее время не учитывается.
        </p>
      </details>

      <div class="config-relays">
        <div class="config-relays-head">
          <span>Розетки</span>
          <span class="muted">Имя, состояние при подаче питания, расписание</span>
        </div>
        ${config.relays.map((r) => `
          <div class="config-relay" data-relay-id="${r.id}">
            <div class="config-relay-title">
              <span class="status-dot ${r.default_state ? "on" : "off"}"></span>
              <span>ID ${r.id} · GPIO реле</span>
            </div>
            <label class="field">
              <span>Название розетки</span>
              <input name="relay_name_${r.id}" value="${esc(r.name)}" maxlength="32" required>
            </label>
            <label class="switch-row">
              <input type="checkbox" name="relay_default_${r.id}" ${r.default_state ? "checked" : ""}>
              <span>Включена по умолчанию (после перезагрузки)</span>
            </label>
            <label class="switch-row">
              <input type="checkbox" class="sched-enabled" name="relay_sched_enabled_${r.id}" ${r.schedule_enabled ? "checked" : ""}>
              <span>⏰ Работать по расписанию</span>
            </label>
            <div class="sched-wrap" ${r.schedule_enabled ? "" : "hidden"}>
              <div class="sched-list">
                ${(r.schedule || []).map((e) => scheduleRowHtml(e)).join("")}
              </div>
              <button type="button" class="btn small ghost sched-add">＋ Добавить событие</button>
              <p class="sched-preview muted"></p>
            </div>
          </div>
        `).join("")}
      </div>

      <p class="config-note">
        💡 Состояние по умолчанию применится при следующей перезагрузке контроллера.
        Изменение расписания применяется сразу: розетка перейдёт в состояние,
        которое предписывает расписание на текущий момент.
        Ручное переключение держится до следующего события.
      </p>
    `,
    onMount: (form) => {
      form.querySelectorAll(".config-relay").forEach(wireScheduleBlock);
      form.querySelector("[data-sync]").onclick = async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        btn.classList.add("loading");
        try {
          const result = await api(`/api/controllers/${c.id}/time/sync`, "POST");
          form.querySelector("[data-time-status]").innerHTML = timeStatusHtml(result.status);
          toast(result.success ? "Время синхронизировано" : ("Не удалось: " + (result.error || "NTP недоступен")),
                result.success ? "success" : "error");
        } catch (ex) {
          toast(ex.message, "error");
        } finally {
          btn.disabled = false;
          btn.classList.remove("loading");
        }
      };
    },
    onSubmit: async (fd, form) => {
      const payload = {};

      const deviceName = fd.get("device_name").trim();
      if (deviceName !== original.device_name) payload.device_name = deviceName;

      const tz = Number(fd.get("tz_offset_minutes"));
      if (tz !== original.tz_offset_minutes) {
        payload.tz_offset_minutes = tz;
        payload.tz_label = tzLabel(tz);
      }
      const host = fd.get("ntp_host").trim();
      if (host !== original.ntp_host) payload.ntp_host = host;
      const interval = Number(fd.get("ntp_interval_seconds"));
      if (interval !== original.ntp_interval_seconds) payload.ntp_interval_seconds = interval;

      const relayUpdates = [];
      for (const r of original.relays) {
        const block = form.querySelector(`.config-relay[data-relay-id="${r.id}"]`);
        const update = { id: r.id };

        const name = fd.get(`relay_name_${r.id}`).trim();
        if (name !== r.name) update.name = name;

        const defaultState = fd.get(`relay_default_${r.id}`) === "on";
        if (defaultState !== r.default_state) update.default_state = defaultState;

        const enabled = fd.get(`relay_sched_enabled_${r.id}`) === "on";
        if (enabled !== r.schedule_enabled) update.schedule_enabled = enabled;

        const rows = readScheduleRows(block);
        if (rows.some((e) => !e.time)) {
          throw new Error(`«${r.name}»: заполните время во всех событиях`);
        }
        const normalized = normalizeSchedule(rows);
        if (normalized.error) throw new Error(`«${r.name}»: ${normalized.error}`);
        if (enabled && !normalized.events.length) {
          throw new Error(`«${r.name}»: добавьте хотя бы одно событие или выключите расписание`);
        }
        const originalNormalized = normalizeSchedule(r.schedule || []).events || [];
        if (JSON.stringify(normalized.events) !== JSON.stringify(originalNormalized)) {
          update.schedule = normalized.events;
        }

        if (Object.keys(update).length > 1) relayUpdates.push(update);
      }
      if (relayUpdates.length) payload.relays = relayUpdates;

      if (!Object.keys(payload).length) throw new Error("Нет изменений для сохранения");

      await api(`/api/controllers/${c.id}/config`, "PATCH", payload);
      toast("Настройки сохранены на устройстве", "success");
      await loadControllers();
      return true;
    },
  });
}

/* ---------- Дашборд ---------- */
let isAdmin = false;

async function loadControllers() {
  const list = await api("/api/controllers");
  const root = $("#controllers");
  root.innerHTML = "";

  if (!list.length) {
    root.innerHTML = '<div class="empty">Контроллеры не найдены.<br>Дождитесь сканирования сети или нажмите «Сканировать сеть».</div>';
    return;
  }

  const byName = (a, b) => (a.name || a.ip).localeCompare(b.name || b.ip, "ru");
  const active = list.filter((c) => c.is_online).sort(byName);
  const inactive = list.filter((c) => !c.is_online).sort(byName);

  root.appendChild(renderSection("В сети", active));
  if (inactive.length) root.appendChild(renderSection("Не в сети", inactive));
}

function renderSection(title, controllers) {
  const section = document.createElement("section");
  section.className = "listing-section";
  section.innerHTML = `<h2 class="section-title">${esc(title)} <span class="count">${controllers.length}</span></h2>`;
  const grid = document.createElement("div");
  grid.className = "grid";
  if (!controllers.length) {
    grid.innerHTML = '<div class="empty">Устройств в этой группе пока нет</div>';
  } else {
    for (const c of controllers) grid.appendChild(renderCard(c));
  }
  section.appendChild(grid);
  return section;
}

function renderCard(c) {
  const card = document.createElement("section");
  card.className = "card" + (c.is_online ? "" : " offline");
  const timeWarning = c.is_online && c.time_synced === false
    ? '<span class="chip amber" title="Время не синхронизировано — расписание не работает">⏱ время</span>'
    : "";
  card.innerHTML = `
    <div class="card-head">
      <div class="card-title">
        <span class="status-dot ${c.is_online ? "on" : "off"}"></span>
        <h2>${esc(c.name || c.ip)}</h2>
      </div>
      <div class="card-meta">
        ${timeWarning}
        <span class="ip">${esc(c.ip)}</span>
        <button class="icon-btn" data-config title="Настройки контроллера" aria-label="Редактировать контроллер и розетки">✏️</button>
        ${isAdmin ? '<button class="icon-btn danger" data-del title="Удалить контроллер" aria-label="Удалить контроллер">🗑</button>' : ""}
      </div>
    </div>
    <div class="card-actions">
      <button class="btn small" data-on ${c.is_online ? "" : "disabled"}>Включить все</button>
      <button class="btn small ghost" data-off ${c.is_online ? "" : "disabled"}>Выключить все</button>
    </div>
    <ul class="relays"></ul>`;

  const ul = card.querySelector(".relays");
  for (const r of c.relays) {
    const li = document.createElement("li");
    const badge = r.schedule_enabled
      ? ' <span class="sched-badge" title="Расписание активно">⏰</span>'
      : "";
    li.innerHTML = `<span class="relay-label">${esc(r.name || "Розетка " + r.relay_id)}${badge}</span>
      <button class="toggle ${r.state ? "on" : ""}" ${c.is_online ? "" : "disabled"}>
        ${r.state ? "Выключить" : "Включить"}</button>`;
    li.querySelector("button").onclick = guard(async () => {
      await api(`/api/relays/${r.id}/state`, "POST", { state: !r.state });
      await loadControllers();
    });
    ul.appendChild(li);
  }

  card.querySelector("[data-on]").onclick = guard(async () => {
    await api(`/api/controllers/${c.id}/all`, "POST", { state: true });
    toast("Все розетки контроллера включены", "success");
    await loadControllers();
  });
  card.querySelector("[data-off]").onclick = guard(async () => {
    await api(`/api/controllers/${c.id}/all`, "POST", { state: false });
    toast("Все розетки контроллера выключены", "success");
    await loadControllers();
  });

  card.querySelector("[data-config]").onclick = () => openControllerConfigModal(c);

  if (isAdmin) {
    card.querySelector("[data-del]").onclick = async () => {
      const ok = await confirmAction({
        title: "Удалить контроллер?",
        text: `${c.name || c.ip} (${c.ip}) и все его розетки будут удалены из базы.` +
          (c.is_online ? " Устройство сейчас в сети — оно будет найдено заново при следующем сканировании." : ""),
        okText: "Да, удалить", cancelText: "Нет",
      });
      if (!ok) return;
      try {
        await api(`/api/controllers/${c.id}`, "DELETE");
        toast("Контроллер удалён", "success");
        await loadControllers();
      } catch (e) { toast(e.message, "error"); }
    };
  }
  return card;
}

async function initDashboard() {
  const me = await api("/api/auth/me");
  bindCommon(me);
  isAdmin = me.role === "admin";

  $("#refresh").onclick = guard(async () => {
    await api("/api/refresh", "POST");
    await loadControllers();
    toast("Статусы обновлены", "success");
  });
  $("#scan").onclick = guard(async () => {
    const r = await api("/api/scan", "POST");
    toast("Найдено контроллеров: " + r.found, "success");
    await loadControllers();
  });
  $("#all-on").onclick = guard(async () => {
    const r = await api("/api/relays/all", "POST", { state: true });
    toast(r.ok ? "Все розетки включены" : "Часть устройств недоступна: " + r.failed.join(", "), r.ok ? "success" : "error");
    await loadControllers();
  });
  $("#all-off").onclick = guard(async () => {
    const r = await api("/api/relays/all", "POST", { state: false });
    toast(r.ok ? "Все розетки выключены" : "Часть устройств недоступна: " + r.failed.join(", "), r.ok ? "success" : "error");
    await loadControllers();
  });
  await loadControllers();
  setInterval(guard(loadControllers), 5000);
}

/* ---------- Админка ---------- */
let usersCache = [];

async function loadUsers() {
  usersCache = await api("/api/users");
  usersCache.sort((a, b) => a.username.localeCompare(b.username, "ru"));
  renderUsers();
}

function renderUsers() {
  const q = ($("#user-search").value || "").trim().toLowerCase();
  const role = $("#role-filter").value;
  const list = usersCache.filter((u) =>
    (!q || u.username.toLowerCase().includes(q)) && (role === "all" || u.role === role)
  );
  const root = $("#users");
  root.innerHTML = "";
  if (!list.length) {
    root.innerHTML = '<div class="empty">Пользователи не найдены</div>';
    return;
  }
  for (const u of list) {
    const row = document.createElement("div");
    row.className = "user-row";
    const initials = u.username.slice(0, 2).toUpperCase();
    row.innerHTML = `
      <div class="user-main">
        <span class="avatar ${u.role === "admin" ? "admin" : ""}">${esc(initials)}</span>
        <div>
          <div class="user-name">${esc(u.username)}
            ${u.id === currentUser.id ? '<span class="you">вы</span>' : ""}
          </div>
          <div class="user-meta">ID ${u.id}</div>
        </div>
      </div>
      <div class="user-badges">
        <span class="chip ${u.role === "admin" ? "violet" : "cyan"}">${u.role === "admin" ? "админ" : "пользователь"}</span>
        <span class="chip ${u.is_active ? "green" : "red"}">${u.is_active ? "активен" : "отключён"}</span>
      </div>
      <div class="row-actions">
        <button class="icon-btn" data-edit title="Редактировать" aria-label="Редактировать пользователя">✏️</button>
        <button class="icon-btn danger" data-del title="Удалить" aria-label="Удалить пользователя">🗑</button>
      </div>`;
    row.querySelector("[data-edit]").onclick = () => openUserModal(u);
    row.querySelector("[data-del]").onclick = () => deleteUser(u);
    root.appendChild(row);
  }
}

async function openUserModal(user = null) {
  const isEdit = !!user;
  await openModal({
    title: isEdit ? "Редактировать пользователя" : "Новый пользователь",
    subtitle: isEdit ? `Учётная запись «${user.username}»` : "Создание учётной записи",
    okText: "Сохранить", cancelText: "Отменить",
    body: `
      <label class="field"><span>Логин</span>
        <input name="username" value="${esc(user ? user.username : "")}" required minlength="3" maxlength="64" autocomplete="off">
      </label>
      <label class="field"><span>${isEdit ? "Новый пароль" : "Пароль"}</span>
        <input name="password" type="password" ${isEdit ? "" : "required"} minlength="6" maxlength="72"
          placeholder="${isEdit ? "Оставьте пустым, чтобы не менять" : "Минимум 6 символов"}" autocomplete="new-password">
      </label>
      <label class="field"><span>Роль</span>
        <select name="role">
          <option value="user" ${!isEdit || user.role === "user" ? "selected" : ""}>Пользователь</option>
          <option value="admin" ${isEdit && user.role === "admin" ? "selected" : ""}>Администратор</option>
        </select>
      </label>
      <label class="switch-row">
        <input type="checkbox" name="is_active" ${!isEdit || user.is_active ? "checked" : ""}>
        <span>Аккаунт активен</span>
      </label>`,
    onSubmit: async (fd) => {
      const username = fd.get("username").trim();
      const password = fd.get("password");
      const role = fd.get("role");
      const is_active = fd.get("is_active") === "on";

      if (isEdit) {
        const payload = { username, role, is_active };
        if (password) payload.password = password;
        await api(`/api/users/${user.id}`, "PATCH", payload);
        toast("Пользователь обновлён", "success");
        if (user.id === currentUser.id) {
          currentUser = await api("/api/auth/me");
          if (currentUser.role !== "admin") { location.href = "/"; return true; }
        }
      } else {
        if (!password) throw new Error("Укажите пароль");
        await api("/api/users", "POST", { username, password, role });
        toast("Пользователь создан", "success");
      }
      await loadUsers();
      return true;
    },
  });
}

async function deleteUser(u) {
  const ok = await confirmAction({
    title: "Удалить пользователя?",
    text: `Удалить учётную запись «${u.username}»? Это действие нельзя отменить.`,
    okText: "Да, удалить", cancelText: "Нет",
  });
  if (!ok) return;
  try {
    await api(`/api/users/${u.id}`, "DELETE");
    toast("Пользователь удалён", "success");
    await loadUsers();
  } catch (e) { toast(e.message, "error"); }
}

async function initAdmin() {
  const me = await api("/api/auth/me");
  if (me.role !== "admin") { location.href = "/"; return; }
  bindCommon(me);
  $("#add-user").onclick = () => openUserModal(null);
  $("#user-search").oninput = renderUsers;
  $("#role-filter").onchange = renderUsers;
  await loadUsers();
}

/* ---------- Роутер страниц ---------- */
({ login: initLogin, dashboard: initDashboard, admin: initAdmin })[document.body.dataset.page]();