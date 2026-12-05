// =====================================================================
// Utku Dashboard - page logic
// Every section is a widget (Apps, To-Do, Timer, Radio, Profile, Calendar,
// Clock, Weather). Right-click empty space for the main menu, right-click a
// widget for its own menu. Edit mode reorders/removes widgets.
// =====================================================================

// --- DOM ---
const appWrapper = document.getElementById('appWrapper');
const widgetGrid = document.getElementById('widgetGrid');
const clickShield = document.getElementById('clickShield');
const contextMenu = document.getElementById('gridContextMenu');
const menuEl = document.getElementById('menu');
const radioItems = document.getElementById('radioItems');
const grid = document.getElementById('appGrid');
const todoContainer = document.getElementById('todoContainer');
const timerDisplay = document.getElementById('timerDisplay');
const timerBtn = document.getElementById('timerBtn');
const audioPlayer = document.getElementById('audioPlayer');
const radioSelected = document.getElementById('radioSelected');
const avatarImg = document.getElementById('avatarImg');
const profileName = document.getElementById('profileName');
const isMac = /Mac/i.test(navigator.userAgent) && !/Windows/i.test(navigator.userAgent);

// --- ICONS (Lucide line icons, bundled in vendor/icons.js) ---
const SVG_NS = 'http://www.w3.org/2000/svg';
function icon(name, extraClass) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.75');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('icon');
    if (extraClass) svg.classList.add(...extraClass.split(' '));
    svg.innerHTML = (window.LUCIDE || {})[name] || '';   // fixed icon shapes from our own file, never user text
    return svg;
}
document.querySelectorAll('[data-icon]').forEach(el => el.replaceChildren(icon(el.dataset.icon)));

// --- MENUS: closing everything ---
let menuGrewWindow = false;
window.closeAllMenus = function () {
    contextMenu.classList.add('select-hide');
    radioItems.classList.add('select-hide');
    menuEl.classList.add('select-hide');
    clickShield.style.display = 'none';
    if (menuGrewWindow) { menuGrewWindow = false; appWrapper.style.minHeight = ''; updateWindowSize(); }
};

document.addEventListener('mousedown', (e) => {
    if (!contextMenu.contains(e.target) && !radioItems.contains(e.target) && !menuEl.contains(e.target) && e.target.id !== 'radioSelected') {
        closeAllMenus();
    }
});
clickShield.addEventListener('click', () => closeAllMenus());
clickShield.addEventListener('contextmenu', (e) => { e.preventDefault(); closeAllMenus(); });
// No browser-style context menu anywhere; our own menus handle right-click.
document.addEventListener('contextmenu', (e) => e.preventDefault());

// --- ACCEPT EXTERNAL LINK DROPS (stop the page from navigating to a dropped link) ---
window.addEventListener('dragover', (e) => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; });
window.addEventListener('drop', (e) => e.preventDefault());

// --- WINDOW DRAG ---
// Pressing on any empty area hands the drag to the operating system, which moves the window.
// In edit mode, pressing on a widget drags the widget instead.
(function () {
    const interactiveSel = '.app-btn, button, input, select, textarea, .todo-item, .custom-select, .select-items, .context-menu, .menu, .avatar, .add-task-btn, .timer-display, .delete-btn, .profile-name, .volume-container, .click-shield, .edit-bar, [contenteditable="true"]';
    appWrapper.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;                       // left button only
        if (editing && e.target.closest('.widget')) return; // reordering widgets
        if (e.target.closest(interactiveSel)) return;     // let controls behave normally
        e.preventDefault();                                // no text selection while dragging
        window.api.startDrag();
    });
})();

// --- DYNAMIC WINDOW RESIZING ---
// The window always matches the dashboard's height. A size watcher catches every change,
// including ones that happen later on their own (e.g. the weather forecast arriving).
let sizeFrame = null, lastHeight = 0;
function updateWindowSize() {
    if (sizeFrame) return;                       // at most once per frame
    sizeFrame = requestAnimationFrame(async () => {
        sizeFrame = null;
        const h = appWrapper.offsetHeight;
        if (h === lastHeight) return;
        lastHeight = h;
        const applied = await window.api.resizeWindow(400, h);
        // Only on a screen too short for the whole dashboard does the page scroll.
        document.documentElement.classList.toggle('too-tall', typeof applied === 'number' && applied + 1 < h);
        if (!document.documentElement.classList.contains('too-tall')) document.documentElement.scrollTop = 0;
    });
}
if (window.ResizeObserver) new ResizeObserver(updateWindowSize).observe(appWrapper);
setTimeout(updateWindowSize, 100);

// =====================================================================
// 1. APP GRID (stream deck) & TILE MENU
// =====================================================================
// The stream deck has 2 to 15 tiles (new users start with 2).
const MIN_TILES = 2, MAX_TILES = 15;
function loadApps() {
    let a = null;
    try { a = JSON.parse(localStorage.getItem('saved_apps')); } catch (e) {}
    if (!Array.isArray(a)) a = [];
    if (a.length === 15 && a.every(x => !x)) a = [];   // old fixed 15 empty slots -> start small
    a = a.slice(0, MAX_TILES);
    while (a.length < MIN_TILES) a.push(null);
    return a;
}
let apps = loadApps();
let contextTargetIndex = null;
const appsWidget = grid.closest('.widget');
const menuAddTile = document.getElementById('menuAddTile');
const menuRemoveTile = document.getElementById('menuRemoveTile');

function renderApps() {
    grid.innerHTML = '';
    apps.forEach((appData, index) => {
        const btn = document.createElement('div');
        btn.className = 'app-btn';
        btn.draggable = true;

        if (appData && appData.icon) {
            btn.style.backgroundImage = `url("${appData.icon}")`;
            btn.classList.add('has-icon');
            if (appData.isCustomImage) btn.style.backgroundSize = 'cover';
        }

        btn.addEventListener('click', () => {
            if (!appData || !appData.path) return;
            if (appData.isLink) window.api.openExternal(appData.path);
            else window.api.launchApp(appData.path);
        });

        btn.addEventListener('contextmenu', (e) => {
            e.preventDefault(); e.stopPropagation();
            if (editing) return;
            closeAllMenus();
            contextTargetIndex = index;
            menuAddTile.classList.toggle('disabled', apps.length >= MAX_TILES);
            menuRemoveTile.classList.toggle('disabled', apps.length <= MIN_TILES);
            const rect = btn.getBoundingClientRect();
            // Menu keeps layout while hidden, so we can measure it before showing.
            const mw = contextMenu.offsetWidth, mh = contextMenu.offsetHeight;
            const margin = 6;
            let left = rect.left + rect.width / 2 - mw / 2;
            left = Math.max(margin, Math.min(left, window.innerWidth - mw - margin));
            let top = rect.top - mh - 8;                 // prefer above the tile
            if (top < margin) top = rect.bottom + 8;     // top row: below instead
            contextMenu.style.left = left + 'px';
            contextMenu.style.top = top + 'px';
            contextMenu.classList.remove('select-hide');
            clickShield.style.display = 'block';
        });

        btn.addEventListener('auxclick', (e) => { if (e.button === 1) { apps[index] = null; saveApps(); } });

        btn.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
        btn.addEventListener('drop', (e) => {
            e.preventDefault();
            const dt = e.dataTransfer;
            const plain = (dt.getData('text/plain') || '').trim();
            // A dragged web link can arrive as uri-list, the legacy "URL" type, or just text/plain.
            let url = (dt.getData('text/uri-list') || dt.getData('URL') || '').trim();
            if (!url && /^https?:\/\//i.test(plain)) url = plain;
            url = (url.split('\n').find(l => l && !l.startsWith('#')) || '').trim();

            if (/^https?:\/\//i.test(url)) {
                let domain = '';
                try {
                    const u = new URL(url);
                    if (u.protocol !== 'http:' && u.protocol !== 'https:') return;
                    domain = u.hostname;
                } catch (err) { return; }
                const prev = apps[index] || {};
                apps[index] = {
                    path: url, isLink: true,
                    isCustomImage: !!prev.isCustomImage,
                    icon: prev.isCustomImage ? prev.icon : `https://www.google.com/s2/favicons?domain=${domain}&sz=128`
                };
                saveApps();
            } else {
                // Internal reorder: text/plain holds the dragged tile's index.
                const draggedIndex = parseInt(plain);
                if (!isNaN(draggedIndex) && draggedIndex !== index) {
                    const temp = apps[draggedIndex]; apps[draggedIndex] = apps[index]; apps[index] = temp; saveApps();
                }
            }
        });
        btn.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', index); btn.style.opacity = '0.4'; });
        btn.addEventListener('dragend', () => { btn.style.opacity = '1'; });

        grid.appendChild(btn);
    });
    // 2 tiles: a half-width widget. 3 or more: full width, 5 tiles per row.
    const compact = apps.length <= MIN_TILES;
    appsWidget.classList.toggle('small', compact);
    appsWidget.classList.toggle('wide', !compact);
    grid.classList.toggle('compact', compact);
    if (layoutReady) applyLayout();   // half <-> full width changes how the rows fill
    updateWindowSize();
}
function saveApps() { localStorage.setItem('saved_apps', JSON.stringify(apps)); renderApps(); }
function addTile(afterIndex) {
    if (apps.length >= MAX_TILES) return;
    const at = (afterIndex == null) ? apps.length : afterIndex + 1;
    apps.splice(at, 0, null);
    saveApps();
}
function removeTile(index) {
    if (apps.length <= MIN_TILES) return;
    apps.splice(index, 1);
    saveApps();
}
renderApps();

document.getElementById('menuSetApp').addEventListener('click', async (e) => {
    e.stopPropagation(); closeAllMenus();
    const picked = await window.api.pickApp();   // native picker: .app on macOS, .exe/.lnk/.bat/.cmd on Windows
    if (picked && picked.path) {
        if (!apps[contextTargetIndex]) apps[contextTargetIndex] = {};
        apps[contextTargetIndex].path = picked.path;
        apps[contextTargetIndex].isLink = false;
        // Keep a custom logo if the user already set one; otherwise use the app's own icon.
        if (!apps[contextTargetIndex].isCustomImage) apps[contextTargetIndex].icon = picked.icon;
        saveApps();
    }
});

document.getElementById('menuSetImage').addEventListener('click', async (e) => {
    e.stopPropagation(); closeAllMenus();
    const imgUrl = await window.api.pickImage();   // the app keeps its own small copy of the picture
    if (imgUrl) {
        if (!apps[contextTargetIndex]) apps[contextTargetIndex] = {};
        // Only change the ICON. Keep path + isLink so the assigned app/website still works.
        apps[contextTargetIndex].icon = imgUrl;
        apps[contextTargetIndex].isCustomImage = true;
        saveApps();
    }
});

document.getElementById('menuSetLink').addEventListener('click', async (e) => {
    e.stopPropagation(); closeAllMenus();
    let url = '';
    try { url = (await window.api.readClipboard() || '').trim(); } catch (err) {}
    // Accept a bare "example.com" by adding https:// when there's no scheme.
    if (url && !/^https?:\/\//i.test(url) && /^[^\s]+\.[^\s]+$/.test(url)) url = 'https://' + url;
    let domain = '';
    try {
        const u = new URL(url);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') throw 0;
        domain = u.hostname;
    } catch (err) {
        alert('No web link found on the clipboard.\n\nCopy a link in your browser first (e.g. right-click the address bar → Copy), then try again.');
        return;
    }
    const prev = apps[contextTargetIndex] || {};
    apps[contextTargetIndex] = {
        path: url, isLink: true,
        isCustomImage: !!prev.isCustomImage,
        icon: prev.isCustomImage ? prev.icon : `https://www.google.com/s2/favicons?domain=${domain}&sz=128`
    };
    saveApps();
});

document.getElementById('menuClear').addEventListener('click', (e) => {
    e.stopPropagation(); closeAllMenus();
    apps[contextTargetIndex] = null; saveApps();
});
menuAddTile.addEventListener('click', (e) => { e.stopPropagation(); closeAllMenus(); addTile(contextTargetIndex); });
menuRemoveTile.addEventListener('click', (e) => { e.stopPropagation(); closeAllMenus(); removeTile(contextTargetIndex); });

// =====================================================================
// 2. TO-DO LIST (default 2 rows, max 10)
// =====================================================================
let todos = JSON.parse(localStorage.getItem('saved_todos'));
if (!todos || todos.length === 0 || todos.every(t => !t.text && !t.checked)) {
    todos = [{ text: '', checked: false }, { text: '', checked: false }];
}
localStorage.setItem('saved_todos', JSON.stringify(todos));

function renderTodos() {
    todoContainer.innerHTML = '';
    todos.forEach((task, index) => {
        const item = document.createElement('div');
        item.className = `todo-item ${task.checked ? 'completed' : ''}`;

        const checkbox = document.createElement('div');
        checkbox.className = 'checkbox';
        if (task.checked) checkbox.appendChild(icon('check'));
        checkbox.addEventListener('click', () => toggleTodo(index));

        const wrapper = document.createElement('div');
        wrapper.className = 'input-wrapper';

        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'todo-input';
        input.value = task.text;           // property assignment = browser never parses it as HTML
        input.readOnly = true;
        input.placeholder = 'Add a task...';
        input.addEventListener('input', () => updateTodoText(index, input.value));
        input.addEventListener('dblclick', () => { input.readOnly = false; input.focus(); });
        input.addEventListener('blur', () => { input.readOnly = true; });
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } });
        input.addEventListener('auxclick', (e) => clearTodoText(e, index));

        const del = document.createElement('div');
        del.className = 'delete-btn';
        del.title = 'Delete task';
        del.appendChild(icon('x'));
        del.addEventListener('click', () => deleteTodo(index));

        wrapper.appendChild(input);
        wrapper.appendChild(del);
        item.appendChild(checkbox);
        item.appendChild(wrapper);
        todoContainer.appendChild(item);
    });
    const addBtn = document.getElementById('addTaskBtn');
    if (addBtn) addBtn.style.display = todos.length >= 10 ? 'none' : 'inline-block';
    updateWindowSize();
}

window.addTodo = function () { if (todos.length >= 10) return; todos.push({ text: '', checked: false }); saveTodos(); };
window.deleteTodo = function (index) { todos.splice(index, 1); saveTodos(); };
window.toggleTodo = function (index) { todos[index].checked = !todos[index].checked; saveTodos(); };
window.updateTodoText = function (index, value) { todos[index].text = value; localStorage.setItem('saved_todos', JSON.stringify(todos)); };
window.clearTodoText = function (e, index) { if (e.button === 1) { e.preventDefault(); todos[index].text = ''; todos[index].checked = false; saveTodos(); } };
function clearCompletedTodos() {
    todos = todos.filter(t => !t.checked);
    if (todos.length === 0) todos = [{ text: '', checked: false }, { text: '', checked: false }];
    saveTodos();
}

function saveTodos() { localStorage.setItem('saved_todos', JSON.stringify(todos)); renderTodos(); }
document.getElementById('addTaskBtn').addEventListener('click', () => addTodo());
renderTodos();

if (window.Sortable) new Sortable(todoContainer, {
    animation: 250, forceFallback: true, filter: '.todo-input:not([readonly]), .delete-btn', preventOnFilter: false,
    onEnd: function () {
        todos = Array.from(todoContainer.querySelectorAll('.todo-item')).map(row => ({
            text: row.querySelector('.todo-input').value, checked: row.classList.contains('completed')
        }));
        localStorage.setItem('saved_todos', JSON.stringify(todos));
    }
});

// =====================================================================
// 3. FOCUS TIMER (editable; presets in its right-click menu)
// =====================================================================
let timerInterval;
let defaultTime = 25 * 60;
let timeLeft = defaultTime;
let isTimerRunning = false;
const TIMER_PRESETS = [5, 10, 15, 25, 30];

// Rounded play/pause shapes (like lumabar); the "time's up" state shows a reset arrow.
const svgPlay = `<svg viewBox="0 0 24 24"><path d="M6.6 5.14v13.72a1 1 0 0 0 1.52.85l10.6-6.86a1 1 0 0 0 0-1.7L8.12 4.29A1 1 0 0 0 6.6 5.14Z"/></svg>`;
const svgPause = `<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1.3"/><rect x="14" y="5" width="4" height="14" rx="1.3"/></svg>`;
const svgReset = `<svg class="stroke" viewBox="0 0 24 24" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none" stroke="currentColor">${(window.LUCIDE || {})['rotate-ccw'] || ''}</svg>`;

function updateTimerDisplay() {
    const m = Math.floor(timeLeft / 60).toString().padStart(2, '0');
    const s = (timeLeft % 60).toString().padStart(2, '0');
    if (!isTimerRunning && document.activeElement !== timerDisplay) timerDisplay.innerText = `${m}:${s}`;
    timerDisplay.classList.toggle('timer-red', timeLeft <= 0);
}

window.validateTimer = function (el) {
    const parts = el.innerText.split(':');
    const m = parseInt(parts[0]) || 0;
    const s = parseInt(parts[1]) || 0;
    defaultTime = (m * 60) + s;
    timeLeft = defaultTime;
    updateTimerDisplay();
};

window.toggleTimer = function () {
    if (timeLeft <= 0) { resetTimer(); return; }
    isTimerRunning = !isTimerRunning;
    timerBtn.innerHTML = isTimerRunning ? svgPause : svgPlay;
    timerDisplay.contentEditable = !isTimerRunning;

    if (isTimerRunning) {
        timerInterval = setInterval(() => {
            timeLeft--;
            const m = Math.floor(timeLeft / 60).toString().padStart(2, '0');
            const s = (timeLeft % 60).toString().padStart(2, '0');
            timerDisplay.innerText = `${m}:${s}`;
            if (timeLeft <= 0) {
                clearInterval(timerInterval); isTimerRunning = false;
                timerDisplay.classList.add('timer-red');
                timerBtn.innerHTML = svgReset;
                notifyTimerDone();
            }
        }, 1000);
    } else { clearInterval(timerInterval); }
};

window.resetTimer = function () {
    clearInterval(timerInterval);
    isTimerRunning = false;
    timeLeft = defaultTime;
    timerDisplay.contentEditable = true;
    timerBtn.innerHTML = svgPlay;
    updateTimerDisplay();
};

function setTimerMinutes(min) {
    if (isTimerRunning) return;
    defaultTime = min * 60;
    timeLeft = defaultTime;
    updateTimerDisplay();
}

timerDisplay.addEventListener('blur', () => validateTimer(timerDisplay));
// Only a click puts the cursor in the time (macOS otherwise focuses it when the window opens).
let timerClicked = false;
timerDisplay.addEventListener('mousedown', () => { timerClicked = true; });
timerDisplay.addEventListener('focus', () => { if (!timerClicked) timerDisplay.blur(); timerClicked = false; });
timerDisplay.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); timerDisplay.blur(); } });
timerBtn.addEventListener('click', () => toggleTimer());
timerBtn.addEventListener('auxclick', (e) => { if (e.button === 1) resetTimer(); });
document.getElementById('timerReset').addEventListener('click', () => resetTimer());

// Timer end: native notification + soft beep.
// The sound engine is unlocked when you press play (browsers only allow sound after a click).
let beepCtx = null;
function unlockBeep() {
    try {
        if (!beepCtx) beepCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (beepCtx.state === 'suspended') beepCtx.resume();
    } catch (e) {}
}
timerBtn.addEventListener('click', unlockBeep, true);
let notificationsPrepared = false;
timerBtn.addEventListener('click', () => {   // first play: ask for notification permission (once)
    if (!notificationsPrepared) { notificationsPrepared = true; window.api.prepareNotifications(); }
}, true);
function notifyTimerDone() {
    window.api.notifyTimerDone();
    try {
        unlockBeep();
        const ctx = beepCtx, t = ctx.currentTime;
        [0, 0.35].forEach((delay) => {            // two soft "ding"s
            const o = ctx.createOscillator(), g = ctx.createGain();
            o.connect(g); g.connect(ctx.destination);
            o.type = 'sine'; o.frequency.value = 880;
            g.gain.setValueAtTime(0.0001, t + delay);
            g.gain.exponentialRampToValueAtTime(0.2, t + delay + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, t + delay + 0.6);
            o.start(t + delay); o.stop(t + delay + 0.6);
        });
    } catch (e) {}
}

// =====================================================================
// 4. LOCATION (each launch) + WEATHER (today and the next 3 days)
// Location is approximate (city level), taken from your internet connection via
// get.geojs.io. If that fails, Berlin is used.
// =====================================================================
const FALLBACK_PLACE = { lat: 52.52, lon: 13.41, city: 'Berlin' };
let currentPlace = null;

async function fetchJson(url, ms = 6000) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    try { const r = await fetch(url, { signal: ctrl.signal }); return await r.json(); }
    finally { clearTimeout(t); }
}

async function locate() {
    try {
        const d = await fetchJson('https://get.geojs.io/v1/ip/geo.json', 5000);
        const lat = parseFloat(d.latitude), lon = parseFloat(d.longitude);
        if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
            const city = typeof d.city === 'string' ? d.city.trim().slice(0, 40) : '';
            return { lat, lon, city: city || null };
        }
    } catch (e) {}
    return FALLBACK_PLACE;
}

// Open-Meteo weather codes -> symbol + colour
function weatherSymbol(code) {
    if (code === 0) return ['sun', 'wx-sun'];
    if (code <= 2) return ['cloud-sun', 'wx-partly'];
    if (code === 3) return ['cloud', 'wx-cloud'];
    if (code === 45 || code === 48) return ['cloud-fog', 'wx-cloud'];
    if (code >= 51 && code <= 57) return ['cloud-drizzle', 'wx-rain'];
    if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return ['cloud-rain', 'wx-rain'];
    if ((code >= 71 && code <= 77) || code === 85 || code === 86) return ['cloud-snow', 'wx-snow'];
    if (code >= 95) return ['cloud-lightning', 'wx-storm'];
    return ['cloud', 'wx-cloud'];
}
function wxIcon(code, cls) { const [name, tone] = weatherSymbol(code); return icon(name, `wx ${tone} ${cls || ''}`.trim()); }

async function fetchWeather(place) {
    try {
        const url = 'https://api.open-meteo.com/v1/forecast'
            + `?latitude=${place.lat.toFixed(4)}&longitude=${place.lon.toFixed(4)}`
            + '&current=temperature_2m,weather_code'
            + '&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=4';
        const d = await fetchJson(url);
        document.getElementById('weatherTemp').textContent = `${Math.round(d.current.temperature_2m)}°`;
        document.getElementById('weatherIcon').replaceChildren(wxIcon(d.current.weather_code, 'wx-big'));
        document.getElementById('weatherPlace').textContent = place.city || 'Today';

        const days = [];
        for (let i = 1; i <= 3 && i < d.daily.time.length; i++) {
            const [y, m, dd] = d.daily.time[i].split('-').map(Number);
            const col = document.createElement('div'); col.className = 'wx-day';
            const name = document.createElement('div'); name.className = 'wx-day-name';
            name.textContent = new Date(y, m - 1, dd).toLocaleDateString('en-US', { weekday: 'short' });
            const hi = document.createElement('span'); hi.className = 'wx-hi'; hi.textContent = `${Math.round(d.daily.temperature_2m_max[i])}°`;
            const lo = document.createElement('span'); lo.className = 'wx-lo'; lo.textContent = `${Math.round(d.daily.temperature_2m_min[i])}°`;
            const temps = document.createElement('div'); temps.className = 'wx-temps'; temps.append(hi, lo);
            col.append(name, wxIcon(d.daily.weather_code[i], 'wx-small'), temps);
            days.push(col);
        }
        document.getElementById('weatherDays').replaceChildren(...days);
    } catch (e) {}
}

async function loadWeather() {
    currentPlace = await locate();                       // fresh at every launch (and on Refresh)
    document.getElementById('clockPlace').textContent = currentPlace.city || 'Local time';
    await fetchWeather(currentPlace);
}
loadWeather();
setInterval(() => { if (currentPlace) fetchWeather(currentPlace); }, 30 * 60 * 1000); // keep the forecast fresh

// =====================================================================
// 5. RADIO, PROFILE PHOTO, THEME, CLOCK & CALENDAR
// =====================================================================
radioSelected.addEventListener('click', (e) => {
    e.stopPropagation();
    const isClosed = radioItems.classList.contains('select-hide');
    closeAllMenus();
    if (isClosed) {
        placeRadioList();
        radioItems.classList.remove('select-hide');
        clickShield.style.display = 'block';
    }
});
// The station list opens upwards; if there's no room above (radio widget near the top),
// it opens downwards instead, and the window grows for a moment if it needs to.
function placeRadioList() {
    const gap = 8, margin = 8;
    const wrap = appWrapper.getBoundingClientRect();
    const sel = radioSelected.getBoundingClientRect();
    const listH = radioItems.offsetHeight;           // measurable while hidden (visibility only)
    const down = sel.top - wrap.top < listH + gap + margin;
    radioItems.classList.toggle('open-down', down);
    if (!down) return;
    const needed = Math.ceil(sel.bottom - wrap.top + gap + listH + margin);
    if (needed > appWrapper.offsetHeight) {
        appWrapper.style.minHeight = needed + 'px';
        menuGrewWindow = true;
        updateWindowSize();
    }
}
const radioLabel = document.getElementById('radioLabel');
const stationItems = [...radioItems.querySelectorAll('div[data-value]')];
stationItems.forEach(item => {
    const eq = document.createElement('span'); eq.className = 'eq'; eq.appendChild(icon('audio-lines'));
    item.appendChild(eq);   // little animated equaliser, shown on the station that's playing
    item.addEventListener('click', function (e) {
        e.stopPropagation(); closeAllMenus();
        const value = this.getAttribute('data-value');
        if (value === 'stop') { stopRadio(); return; }
        radioLabel.textContent = this.textContent.trim();
        stationItems.forEach(i => i.classList.toggle('current', i === this));
        audioPlayer.src = value; audioPlayer.play();
    });
});
function stopRadio() {
    audioPlayer.pause(); audioPlayer.removeAttribute('src'); audioPlayer.load();
    radioLabel.textContent = 'Select Station';
    stationItems.forEach(i => i.classList.remove('current'));
}
// The equaliser moves only while sound is actually playing.
const setPlaying = (on) => { radioSelected.classList.toggle('playing', on); radioItems.classList.toggle('playing', on); };
audioPlayer.addEventListener('playing', () => setPlaying(true));
['pause', 'error', 'emptied', 'ended'].forEach(ev => audioPlayer.addEventListener(ev, () => setPlaying(false)));
// Volume: thick bar + speaker icon (click to mute). 10% default, or the last saved level.
const volEl = document.getElementById('volumeSlider');
const volIcon = document.getElementById('volIcon');
const volPct = document.getElementById('volPct');
let volBeforeMute = 0.1;
const savedVol = parseFloat(localStorage.getItem('volume'));
if (Number.isFinite(savedVol) && savedVol >= 0 && savedVol <= 1) volEl.value = savedVol;
function applyVolume(v, save) {
    v = Math.min(1, Math.max(0, v));
    volEl.value = v;
    audioPlayer.volume = v;
    const pct = Math.round(v * 100);
    volPct.textContent = pct + '%';
    volEl.style.setProperty('--vol', pct + '%');
    const name = v === 0 ? 'volume-x' : v < 0.34 ? 'volume' : v < 0.67 ? 'volume-1' : 'volume-2';
    volIcon.replaceChildren(icon(name));
    if (save) localStorage.setItem('volume', String(v));
}
volEl.addEventListener('input', () => applyVolume(parseFloat(volEl.value), true));
volIcon.addEventListener('click', () => {
    const v = parseFloat(volEl.value);
    if (v > 0) { volBeforeMute = v; applyVolume(0, true); }
    else applyVolume(volBeforeMute || 0.1, true);
});
applyVolume(parseFloat(volEl.value), false);

if (localStorage.getItem('user_avatar')) avatarImg.src = localStorage.getItem('user_avatar');
async function changeAvatar() {
    const imgUrl = await window.api.pickImage();
    if (imgUrl) { avatarImg.src = imgUrl; localStorage.setItem('user_avatar', imgUrl); }
}
function removeAvatar() { avatarImg.src = ''; localStorage.removeItem('user_avatar'); }
avatarImg.addEventListener('auxclick', (e) => { if (e.button === 1) removeAvatar(); });

// Name under the photo: double-click (or right-click → Change name…) to type it.
const NAME_MAX = 30;
const cleanName = (t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
function setName(t) {
    const n = cleanName(t);
    profileName.textContent = n;
    if (n) localStorage.setItem('user_name', n); else localStorage.removeItem('user_name');
}
profileName.textContent = cleanName(localStorage.getItem('user_name'));
function editName() {
    if (editing) return;
    profileName.contentEditable = 'true';
    profileName.focus();
    const range = document.createRange(); range.selectNodeContents(profileName);
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
}
profileName.addEventListener('dblclick', editName);
profileName.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); profileName.blur(); }
    else if (e.key === 'Escape') { profileName.textContent = cleanName(localStorage.getItem('user_name')); profileName.blur(); }
    else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && profileName.textContent.length >= NAME_MAX
             && window.getSelection().isCollapsed) e.preventDefault();
});
profileName.addEventListener('paste', (e) => {   // plain text only
    e.preventDefault();
    document.execCommand('insertText', false, cleanName(e.clipboardData.getData('text/plain')));
});
profileName.addEventListener('blur', () => { profileName.contentEditable = 'false'; setName(profileName.textContent); });

let theme = localStorage.getItem('theme') || 'dark';
window.setTheme = function (mode) {
    theme = mode === 'light' ? 'light' : 'dark';
    document.body.classList.toggle('light-mode', theme === 'light');
    localStorage.setItem('theme', theme);
    // Tell the native glass behind the window to match. If native glass is active,
    // the page's own background becomes see-through so the blurred desktop shows.
    Promise.resolve(window.api.setGlassTheme(theme === 'dark'))
        .then((active) => document.documentElement.classList.toggle('native-glass', active === true));
};
if (/Windows/i.test(navigator.userAgent)) document.documentElement.classList.add('platform-windows');
setTheme(theme); // restore last choice on launch

function updateTime() {
    const now = new Date();
    document.getElementById('timeStr').innerText = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
    document.getElementById('calDay').textContent = now.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
    document.getElementById('calNum').textContent = String(now.getDate());
    document.getElementById('calMonth').textContent = now.toLocaleDateString('en-US', { month: 'long' });
}
setInterval(updateTime, 1000); updateTime();

// =====================================================================
// 6. WIDGETS: layout (order + which are shown), remembered between launches
// =====================================================================
const WIDGETS = {
    apps:     { name: 'Apps',          icon: 'layout-grid' },
    todo:     { name: 'To Do List',    icon: 'list-checks' },
    timer:    { name: 'Timer',         icon: 'timer' },
    radio:    { name: 'Radio Stations', icon: 'radio' },
    profile:  { name: 'Profile',       icon: 'circle-user-round' },
    calendar: { name: 'Calendar',      icon: 'calendar' },
    clock:    { name: 'Clock',         icon: 'clock' },
    weather:  { name: 'Weather',       icon: 'cloud-sun' },
};
const DEFAULT_LAYOUT = ['apps', 'todo', 'timer', 'radio', 'profile', 'calendar', 'clock', 'weather'];

// A layout is a list of widget ids plus GAP entries: an empty half-width space,
// so a half-width widget can sit on the right with nothing on its left.
const GAP = 'gap';
var layoutReady = false;   // var: renderApps() runs before this line
function cleanLayout(list) {
    const seen = new Set();
    return list.slice(0, 40).filter(id => {
        if (id === GAP) return true;
        if (typeof id !== 'string' || !(id in WIDGETS) || seen.has(id)) return false;
        seen.add(id); return true;
    });
}
const widgetEl = (id) => widgetGrid.querySelector(`.widget[data-widget="${id}"]:not(.gap)`);
const isWide = (id) => id !== GAP && widgetEl(id).classList.contains('wide');

// Layouts saved before empty spaces existed: the grid used to move a half-width
// widget up into any hole. Put them in that same visible order, once.
function denseOrder(list) {
    const rows = [];
    for (const id of list) {
        if (isWide(id)) { rows.push([id]); continue; }
        const hole = rows.find(r => r.length === 1 && !isWide(r[0]));
        if (hole) hole.push(id); else rows.push([id]);
    }
    return rows.flat();
}
function loadLayout() {
    try {
        const saved = JSON.parse(localStorage.getItem('widget_layout'));
        if (Array.isArray(saved)) {
            const list = cleanLayout(saved);
            return localStorage.getItem('widget_layout_v') === '2' ? list : denseOrder(list);
        }
    } catch (e) {}
    return DEFAULT_LAYOUT.slice();
}
let layout = loadLayout();

// Split the list into rows the way the two-column grid fills them.
function layoutRows(list) {
    const rows = []; let cur = [];
    for (const id of list) {
        if (isWide(id)) { if (cur.length) rows.push(cur); rows.push([id]); cur = []; }
        else { cur.push(id); if (cur.length === 2) { rows.push(cur); cur = []; } }
    }
    if (cur.length) rows.push(cur);
    return rows;
}
// Keep only the gaps that matter. While editing, every half-filled row gets an empty
// space to drop into, plus one empty row at the bottom.
function tidyLayout(list, forEditing) {
    const rows = layoutRows(list).filter(r => r.some(id => id !== GAP));
    const out = [];
    rows.forEach((r, i) => {
        if (r.length === 1 && !isWide(r[0])) r = [r[0], GAP];
        const next = rows[i + 1];
        // "widget, gap" at the end of a row looks the same without the gap
        // when the next row is full width (or there is none).
        if (!forEditing && r[1] === GAP && (!next || isWide(next[0]))) r = [r[0]];
        out.push(...r);
    });
    if (forEditing) out.push(GAP, GAP);
    return out;
}

function applyLayout() {
    layout = tidyLayout(layout, false);
    const shown = tidyLayout(layout, editing);
    for (const id of Object.keys(WIDGETS)) widgetEl(id).hidden = !layout.includes(id);
    widgetGrid.querySelectorAll('.widget.gap').forEach(g => g.remove());
    for (const id of shown) {          // shown widgets and empty spaces, in order
        let el;
        if (id === GAP) {
            el = document.createElement('div');
            el.className = 'widget small gap';
            el.dataset.widget = GAP;
        } else el = widgetEl(id);
        widgetGrid.appendChild(el);
    }
    appWrapper.classList.toggle('is-empty', !layout.some(id => id !== GAP));
    updateWindowSize();
}
function saveLayout() { localStorage.setItem('widget_layout', JSON.stringify(layout)); localStorage.setItem('widget_layout_v', '2'); }

function addWidget(id) {
    if (!layout.includes(id)) layout.push(id);
    applyLayout(); saveLayout();
}
function removeWidget(id) {
    if (id === 'timer') resetTimer();     // a hidden timer shouldn't keep counting
    if (id === 'radio') stopRadio();      // nor hidden radio keep playing
    // While editing, the widget leaves an empty space so the others don't move.
    layout = layout.map(x => x === id ? (editing ? GAP : null) : x).filter(Boolean);
    applyLayout(); saveLayout();
}

// Small ⊖ badge on every widget (visible in edit mode only).
for (const id of Object.keys(WIDGETS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'widget-remove';
    b.title = 'Remove widget';
    b.textContent = '−';
    b.addEventListener('click', (e) => { e.stopPropagation(); removeWidget(id); });
    widgetEl(id).appendChild(b);
}

// --- Edit mode: widgets wiggle, drag to reorder, ⊖ to remove, Done to finish ---
let editing = false;
const widgetSortable = window.Sortable ? new Sortable(widgetGrid, {
    animation: 200, forceFallback: true, disabled: true,
    swap: true, swapClass: 'swap-target',   // drop on a widget or empty space: the two trade places
    draggable: '.widget:not([hidden])', filter: '.widget-remove', preventOnFilter: false,
    onEnd: () => {
        layout = [...widgetGrid.querySelectorAll('.widget:not([hidden])')].map(w => w.dataset.widget);
        applyLayout(); saveLayout();
    }
}) : null;

function setEditing(on) {
    editing = on;
    closeAllMenus();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    document.documentElement.classList.toggle('editing', on);
    if (widgetSortable) widgetSortable.option('disabled', !on);
    applyLayout();   // show (or hide) the empty spaces
}
document.getElementById('editDone').addEventListener('click', () => setEditing(false));
document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!menuEl.classList.contains('select-hide') || !contextMenu.classList.contains('select-hide') || !radioItems.classList.contains('select-hide')) closeAllMenus();
    else if (editing) setEditing(false);
});

// =====================================================================
// 6b. EXPORT / IMPORT SETTINGS (copy your setup between computers)
// Exported: web-link tiles, to-dos, theme, volume, widget layout.
// App tiles stay on each computer (a Mac app path means nothing on Windows).
// =====================================================================
const SETTINGS_FORMAT = 2;   // 2: layout can hold empty spaces ("gap")
const isHttpUrl = (u) => { try { const x = new URL(u); return x.protocol === 'http:' || x.protocol === 'https:'; } catch (e) { return false; } };
const faviconFor = (u) => `https://www.google.com/s2/favicons?domain=${new URL(u).hostname}&sz=128`;
const isSafeImage = (d) => typeof d === 'string' && d.length < 1500000 && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(d);

async function exportSettings() {
    const links = [];
    apps.forEach((a, i) => {
        if (a && a.isLink && isHttpUrl(a.path)) links.push({ index: i, url: a.path, image: a.isCustomImage && isSafeImage(a.icon) ? a.icon : null });
    });
    const data = {
        app: 'Utku Dashboard', format: SETTINGS_FORMAT, exportedAt: new Date().toISOString(),
        theme, volume: parseFloat(volEl.value), layout, name: cleanName(localStorage.getItem('user_name')),
        todos: todos.map(t => ({ text: t.text, checked: !!t.checked })),
        tiles: { count: apps.length, links },
    };
    const saved = await window.api.exportSettings(JSON.stringify(data, null, 2));
    if (saved) alert(`Settings exported.\n\n${links.length} web-link tile(s), ${todos.filter(t => t.text).length} to-do(s), name, theme, volume and widget layout.\nApp tiles stay on this computer.`);
}

// Read and check every field; anything unexpected is ignored rather than trusted.
function parseSettings(text) {
    let d;
    try { d = JSON.parse(text); } catch (e) { return null; }
    if (!d || typeof d !== 'object' || d.app !== 'Utku Dashboard' || (d.format !== 1 && d.format !== SETTINGS_FORMAT)) return null;
    const out = {};
    if (d.theme === 'dark' || d.theme === 'light') out.theme = d.theme;
    if (typeof d.name === 'string') out.name = cleanName(d.name);
    if (typeof d.volume === 'number' && d.volume >= 0 && d.volume <= 1) out.volume = d.volume;
    if (Array.isArray(d.layout)) out.layout = d.format === 1 ? denseOrder(cleanLayout(d.layout)) : cleanLayout(d.layout);
    if (Array.isArray(d.todos)) {
        out.todos = d.todos.slice(0, 10)
            .filter(t => t && typeof t === 'object')
            .map(t => ({ text: typeof t.text === 'string' ? t.text.slice(0, 500) : '', checked: t.checked === true }));
    }
    if (d.tiles && typeof d.tiles === 'object') {
        const count = Number.isInteger(d.tiles.count) ? Math.min(MAX_TILES, Math.max(MIN_TILES, d.tiles.count)) : MIN_TILES;
        const links = (Array.isArray(d.tiles.links) ? d.tiles.links : []).slice(0, MAX_TILES)
            .filter(l => l && Number.isInteger(l.index) && l.index >= 0 && l.index < MAX_TILES
                && typeof l.url === 'string' && l.url.length <= 2048 && isHttpUrl(l.url))
            .map(l => ({ index: l.index, url: l.url, image: isSafeImage(l.image) ? l.image : null }));
        out.tiles = { count, links };
    }
    return out;
}

async function importSettings() {
    const text = await window.api.importSettings();
    if (!text) return;
    const s = parseSettings(text);
    if (!s) { alert("That file isn't an Utku Dashboard settings file."); return; }
    const nLinks = s.tiles ? s.tiles.links.length : 0;
    const ok = await window.api.confirm(
        `Import these settings?\n\nYour to-dos, name, theme, volume and widget layout will be replaced, and ${nLinks} web-link tile(s) will be added. App tiles on this computer are kept.`,
        'Import');
    if (!ok) return;

    if (s.tiles) {
        while (apps.length < s.tiles.count) apps.push(null);
        let skipped = 0;
        for (const l of s.tiles.links) {
            const tile = { path: l.url, isLink: true, isCustomImage: !!l.image, icon: l.image || faviconFor(l.url) };
            let at = l.index;
            while (apps.length <= at && apps.length < MAX_TILES) apps.push(null);
            if (at >= apps.length || (apps[at] && !apps[at].isLink)) {   // an app tile lives there: use a free spot
                at = apps.indexOf(null);
                if (at === -1 && apps.length < MAX_TILES) { apps.push(null); at = apps.length - 1; }
            }
            if (at === -1) { skipped++; continue; }
            apps[at] = tile;
        }
        saveApps();
        if (skipped) alert(`${skipped} web-link tile(s) didn't fit (15 tiles maximum).`);
    }
    if (s.todos) { todos = s.todos.length ? s.todos : [{ text: '', checked: false }, { text: '', checked: false }]; saveTodos(); }
    if (s.volume !== undefined) applyVolume(s.volume, true);
    if (s.theme) setTheme(s.theme);
    if (s.name !== undefined) setName(s.name);
    if (s.layout) { layout = s.layout; saveLayout(); applyLayout(); }
}

// =====================================================================
// 7. MENUS: main menu (empty space) and widget menus (right-click a widget)
// =====================================================================
function openMenu(items, x, y) {
    closeAllMenus();
    menuEl.replaceChildren();
    for (const it of items) {
        if (it === '-') {
            const sep = document.createElement('div'); sep.className = 'menu-sep'; menuEl.appendChild(sep); continue;
        }
        if (it.header) {
            const h = document.createElement('div'); h.className = 'menu-header'; h.textContent = it.header; menuEl.appendChild(h); continue;
        }
        if (it.footer) {
            const f = document.createElement('div'); f.className = 'menu-footer';
            for (const line of it.footer) { const l = document.createElement('div'); l.textContent = line; f.appendChild(l); }
            menuEl.appendChild(f); continue;
        }
        const row = document.createElement('div');
        row.className = 'menu-item' + (it.disabled ? ' disabled' : '');
        row.setAttribute('role', 'menuitem');
        const ic = document.createElement('span'); ic.className = 'menu-icon'; if (it.icon) ic.appendChild(icon(it.icon));
        const label = document.createElement('span'); label.className = 'menu-label'; label.textContent = it.label;
        row.append(ic, label);
        if (it.checked) { const c = document.createElement('span'); c.className = 'menu-check'; c.appendChild(icon('check')); row.appendChild(c); }
        if (it.hint) { const k = document.createElement('span'); k.className = 'menu-hint'; k.textContent = it.hint; row.appendChild(k); }
        if (!it.disabled) row.addEventListener('click', (e) => { e.stopPropagation(); closeAllMenus(); it.action(); });
        menuEl.appendChild(row);
    }

    // Measure while invisible, then place it inside the window.
    const margin = 6;
    const mw = menuEl.offsetWidth, mh = menuEl.offsetHeight;
    const winH = appWrapper.offsetHeight;
    if (mh + margin * 2 > winH) {            // window too short for the menu: grow it while open
        appWrapper.style.minHeight = (mh + margin * 2) + 'px';
        menuGrewWindow = true;
        updateWindowSize();
    }
    const h = Math.max(winH, mh + margin * 2);
    let left = Math.max(margin, Math.min(x, window.innerWidth - mw - margin));
    let top = y + mh + margin > h ? y - mh : y;
    top = Math.max(margin, Math.min(top, h - mh - margin));
    menuEl.style.left = left + 'px';
    menuEl.style.top = top + 'px';
    menuEl.classList.remove('select-hide');
    clickShield.style.display = 'block';
}

// --- Version and update check ---
// Asks GitHub for the newest release; if it's newer, offers to open its download page.
let appVersion = '';
window.api.appVersion().then(v => { if (typeof v === 'string') appVersion = v; });
const RELEASES_API = 'https://api.github.com/repos/keemlanbou/utku-dashboard/releases/latest';
const RELEASES_PAGE = 'https://github.com/keemlanbou/utku-dashboard/releases/';
const versionParts = (v) => String(v).replace(/^v/, '').split('.').map(n => parseInt(n, 10) || 0);
function isNewer(a, b) {      // is version a newer than b?
    const x = versionParts(a), y = versionParts(b);
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
    return false;
}
async function checkForUpdates() {
    let rel;
    try {
        const r = await fetch(RELEASES_API, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
        if (!r.ok) throw new Error(r.status);
        rel = await r.json();
    } catch (e) {
        alert("Couldn't check for updates.\n\nPlease check your internet connection and try again.");
        return;
    }
    const latest = typeof rel.tag_name === 'string' ? rel.tag_name.replace(/^v/, '').slice(0, 20) : '';
    if (!latest || !isNewer(latest, appVersion)) {
        alert(`You're up to date.\n\nUtku Dashboard ${appVersion} is the newest version.`);
        return;
    }
    const page = typeof rel.html_url === 'string' && rel.html_url.startsWith(RELEASES_PAGE) ? rel.html_url : RELEASES_PAGE + 'latest';
    const ok = await window.api.confirm(`Utku Dashboard ${latest} is available.\n\nYou have ${appVersion}. Open the download page?`, 'Download');
    if (ok) window.api.openExternal(page);
}

function mainMenu() {
    const hidden = Object.keys(WIDGETS).filter(id => !layout.includes(id));
    return [
        { header: 'Add widget' },
        ...(hidden.length
            ? hidden.map(id => ({ icon: WIDGETS[id].icon, label: WIDGETS[id].name, action: () => addWidget(id) }))
            : [{ label: 'All widgets are shown', disabled: true }]),
        '-',
        { icon: 'pencil', label: editing ? 'Done editing' : 'Edit widgets', action: () => setEditing(!editing) },
        '-',
        { icon: 'moon', label: 'Dark', checked: theme === 'dark', action: () => setTheme('dark') },
        { icon: 'sun', label: 'Light', checked: theme === 'light', action: () => setTheme('light') },
        '-',
        { icon: 'upload', label: 'Export settings…', action: () => exportSettings() },
        { icon: 'download', label: 'Import settings…', action: () => importSettings() },
        '-',
        { icon: 'minus', label: 'Minimize', hint: isMac ? '⌘M' : '', action: () => window.api.minimizeApp() },
        { icon: 'power', label: 'Quit', hint: isMac ? '⌘Q' : 'Alt+F4', action: () => window.api.closeApp() },
        '-',
        { icon: 'refresh-cw', label: 'Check for updates…', action: () => checkForUpdates() },
        { footer: [`Utku Dashboard ${appVersion}`, 'Made by Utku & Claude'] },
    ];
}

function widgetMenu(id) {
    const remove = { icon: 'circle-minus', label: 'Remove widget', action: () => removeWidget(id) };
    const done = todos.some(t => t.checked);
    switch (id) {
        case 'apps': return [
            { icon: 'plus', label: `Add a tile (${apps.length} of ${MAX_TILES})`, disabled: apps.length >= MAX_TILES, action: () => addTile() },
            { icon: 'minus', label: 'Remove last tile', disabled: apps.length <= MIN_TILES, action: () => removeTile(apps.length - 1) },
            '-', remove];
        case 'todo': return [
            { icon: 'plus', label: 'Add a task', disabled: todos.length >= 10, action: () => addTodo() },
            { icon: 'eraser', label: 'Clear completed', disabled: !done, action: () => clearCompletedTodos() },
            '-', remove];
        case 'timer': return [
            ...TIMER_PRESETS.map(min => ({ icon: 'timer', label: `${min} minutes`, checked: !isTimerRunning && defaultTime === min * 60, disabled: isTimerRunning, action: () => setTimerMinutes(min) })),
            { icon: 'rotate-ccw', label: 'Reset', action: () => resetTimer() },
            '-', remove];
        case 'radio': return [
            { icon: 'circle-stop', label: 'Stop radio', disabled: !audioPlayer.getAttribute('src'), action: () => stopRadio() },
            '-', remove];
        case 'profile': return [
            { icon: 'image', label: 'Change photo…', action: () => changeAvatar() },
            { icon: 'pencil', label: 'Change name…', action: () => editName() },
            { icon: 'x', label: 'Remove photo', disabled: !localStorage.getItem('user_avatar'), action: () => removeAvatar() },
            '-', remove];
        case 'weather': return [{ icon: 'refresh-cw', label: 'Refresh', action: () => loadWeather() }, '-', remove];
        default: return [remove];
    }
}

appWrapper.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    // A right-click shouldn't leave a text cursor in the timer or a to-do.
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    if (e.target.closest('.menu, .context-menu, .select-items')) return;
    const w = e.target.closest('.widget:not(.gap)');
    if (w && !editing) openMenu(widgetMenu(w.dataset.widget), e.clientX, e.clientY);
    else openMenu(mainMenu(), e.clientX, e.clientY);
});

layoutReady = true;
applyLayout();
saveLayout();
