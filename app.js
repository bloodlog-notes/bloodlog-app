const DB_NAME = "bloodlog_private_v1";
const STORE = "vault";
const VAULT_KEY = "main";
let db;
let cryptoKey = null;
let records = [];

const $ = (id) => document.getElementById(id);
const panels = ["setupPanel", "unlockPanel", "mainPanel"];
function showPanel(id) { panels.forEach(p => $(p).classList.toggle("hidden", p !== id)); }
function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => { db = request.result; resolve(db); };
    request.onerror = () => reject(request.error);
  });
}
function dbGet(key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function dbPut(key, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
function dbDelete(key) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
function randomBytes(n) { return crypto.getRandomValues(new Uint8Array(n)); }
async function deriveKey(password, salt) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2", salt, iterations:310000, hash:"SHA-256"}, material, {name:"AES-GCM", length:256}, false, ["encrypt","decrypt"]);
}
async function encryptBytes(bytes) {
  const iv = randomBytes(12);
  const cipher = await crypto.subtle.encrypt({name:"AES-GCM", iv}, cryptoKey, bytes);
  return {iv:Array.from(iv), data:Array.from(new Uint8Array(cipher))};
}
async function decryptBytes(payload) {
  const plain = await crypto.subtle.decrypt({name:"AES-GCM", iv:new Uint8Array(payload.iv)}, cryptoKey, new Uint8Array(payload.data));
  return new Uint8Array(plain);
}
async function saveRecords() {
  const bytes = new TextEncoder().encode(JSON.stringify(records));
  const encrypted = await encryptBytes(bytes);
  await dbPut("records", encrypted);
}
async function loadRecords() {
  const encrypted = await dbGet("records");
  if (!encrypted) return [];
  const bytes = await decryptBytes(encrypted);
  return JSON.parse(new TextDecoder().decode(bytes));
}
function b64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i=0; i<bytes.length; i+=chunk) binary += String.fromCharCode(...bytes.subarray(i, i+chunk));
  return btoa(binary);
}
function fromB64(str) {
  const binary = atob(str);
  const bytes = new Uint8Array(binary.length);
  for (let i=0; i<binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

function renderTrendCharts() {
  const container = $("trendCharts");
  if (!container) return;
  container.innerHTML = "";
  const groups = new Map();
  for (const record of records) {
    const name = String(record.testName || "未命名項目").trim();
    const unit = String(record.unit || "").trim();
    const numericValue = Number(record.value);
    if (!Number.isFinite(numericValue) || String(record.value).trim() === "") continue;
    const key = `${name.toLocaleLowerCase()}\u0000${unit.toLocaleLowerCase()}`;
    if (!groups.has(key)) groups.set(key, {name, unit, points:[]});
    groups.get(key).points.push({...record, numericValue});
  }
  if (!groups.size) {
    container.innerHTML = '<p class="muted small">目前沒有可繪製的數值。新增至少一筆數字型檢驗結果後，這裡就會顯示趨勢圖。</p>';
    return;
  }
  const sortedGroups = [...groups.values()].sort((a,b) => a.name.localeCompare(b.name, "zh-Hant"));
  for (const group of sortedGroups) {
    const points = group.points.sort((a,b) => a.date.localeCompare(b.date));
    const values = points.map(p => p.numericValue);
    let min = Math.min(...values), max = Math.max(...values);
    if (min === max) { const pad = Math.abs(min) * 0.12 || 1; min -= pad; max += pad; }
    else { const pad = (max-min) * 0.15; min -= pad; max += pad; }
    const width = 640, height = 250, left = 58, right = 20, top = 20, bottom = 48;
    const plotW = width-left-right, plotH = height-top-bottom;
    const x = i => points.length === 1 ? left + plotW/2 : left + i*plotW/(points.length-1);
    const y = v => top + (max-v)/(max-min)*plotH;
    const path = points.map((p,i) => `${i===0?'M':'L'} ${x(i).toFixed(1)} ${y(p.numericValue).toFixed(1)}`).join(" ");
    const grid = [0,1,2,3].map(i => {
      const val = max - (max-min)*i/3, yy = top + plotH*i/3;
      return `<line x1="${left}" y1="${yy}" x2="${width-right}" y2="${yy}" class="chart-grid"/><text x="${left-9}" y="${yy+4}" text-anchor="end" class="chart-axis">${escapeHtml(Number(val.toPrecision(4)))}</text>`;
    }).join("");
    const circles = points.map((p,i) => {
      const label = `${p.date}｜${p.value} ${group.unit}`;
      return `<g><title>${escapeHtml(label)}</title><circle cx="${x(i)}" cy="${y(p.numericValue)}" r="5" class="chart-point"/><text x="${x(i)}" y="${y(p.numericValue)-11}" text-anchor="middle" class="chart-value">${escapeHtml(p.value)}</text><text x="${x(i)}" y="${height-23}" text-anchor="middle" class="chart-axis">${escapeHtml(p.date.slice(5))}</text></g>`;
    }).join("");
    const card = document.createElement("article");
    card.className = "trend-card";
    card.innerHTML = `<div class="trend-title"><strong>${escapeHtml(group.name)}</strong><span class="small muted">${escapeHtml(group.unit || "未填單位")} · ${points.length} 筆</span></div>
      <div class="chart-scroll"><svg class="trend-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(group.name)}歷年數值折線圖">${grid}<path d="${path}" class="chart-line"/>${circles}</svg></div>
      <ul class="trend-details">${points.map(p => `<li><span>${escapeHtml(p.date)} · ${escapeHtml(p.hospital || "未填醫院")}</span><strong>${escapeHtml(p.value)} ${escapeHtml(group.unit)}</strong><small>參考區間：${escapeHtml(p.reference || "未填寫")}</small></li>`).join("")}</ul>
      ${points.length < 2 ? '<p class="small muted">目前只有一筆數值；新增後續紀錄即可觀察變化。</p>' : ''}`;
    container.appendChild(card);
  }
}

async function renderRecords() {
  $("recordCount").textContent = records.length;
  const list = $("recordsList");
  list.innerHTML = "";
  if (!records.length) {
    list.innerHTML = '<p class="muted small">目前還沒有紀錄。可以先新增一筆測試資料。</p>';
    renderTrendCharts();
    return;
  }
  [...records].sort((a,b) => b.date.localeCompare(a.date)).forEach(record => {
    const el = document.createElement("article");
    el.className = "record";
    el.innerHTML = `
      <div class="record-top">
        <div>
          <div class="record-title">${escapeHtml(record.testName)}：${escapeHtml(record.value)} ${escapeHtml(record.unit)}</div>
          <div class="record-meta">${escapeHtml(record.date)} · ${escapeHtml(record.hospital || "未填寫醫院")}<br>參考區間：${escapeHtml(record.reference || "未填寫")}${record.notes ? "<br>備註："+escapeHtml(record.notes) : ""}</div>
        </div>
      </div>
      <div class="record-actions">
        ${record.pdf ? '<button type="button" data-action="pdf" data-id="'+record.id+'">開啟 PDF</button>' : ""}
        <button type="button" class="danger" data-action="delete" data-id="${record.id}">刪除</button>
      </div>`;
    list.appendChild(el);
  });
  renderTrendCharts();
}
$("recordsList").addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const record = records.find(r => r.id === button.dataset.id);
  if (!record) return;
  if (button.dataset.action === "delete") {
    if (!confirm("確定刪除這筆紀錄及其 PDF？此操作無法復原。")) return;
    records = records.filter(r => r.id !== record.id);
    await saveRecords();
    await renderRecords();
  } else if (button.dataset.action === "pdf" && record.pdf) {
    const bytes = await decryptBytes(record.pdf);
    const blob = new Blob([bytes], {type:"application/pdf"});
    const url = URL.createObjectURL(blob);
    const win = window.open(url, "_blank");
    if (!win) alert("瀏覽器封鎖了新視窗，請允許開啟 PDF。");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
});

async function deriveBackupKey(password, salt) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2", salt, iterations:310000, hash:"SHA-256"}, material, {name:"AES-GCM", length:256}, false, ["encrypt","decrypt"]);
}
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
async function createEncryptedBackup() {
  if (!cryptoKey) return alert("請先解鎖資料庫。");
  const password = prompt("請設定這份備份專用的密碼（至少 12 個字元）。請另外妥善保存，忘記就無法還原。");
  if (password === null) return;
  if (password.length < 12) return alert("備份密碼至少需要 12 個字元。");
  const confirmPassword = prompt("請再次輸入備份密碼。");
  if (password !== confirmPassword) return alert("兩次輸入的備份密碼不一致，沒有建立備份。");
  try {
    const portableRecords = [];
    for (const record of records) {
      const copy = {...record, pdf:null};
      if (record.pdf) copy.pdfBytes = Array.from(await decryptBytes(record.pdf));
      portableRecords.push(copy);
    }
    const plain = new TextEncoder().encode(JSON.stringify({format:"bloodlog-backup", version:1, records:portableRecords}));
    const salt = randomBytes(16), iv = randomBytes(12);
    const key = await deriveBackupKey(password, salt);
    const cipher = await crypto.subtle.encrypt({name:"AES-GCM", iv}, key, plain);
    const backup = {format:"bloodlog-encrypted-backup", version:1, kdf:"PBKDF2-SHA-256", iterations:310000, cipher:"AES-256-GCM", salt:b64(salt), iv:b64(iv), data:b64(new Uint8Array(cipher))};
    downloadBlob(new Blob([JSON.stringify(backup)], {type:"application/json"}), `bloodlog-backup-${new Date().toISOString().slice(0,10)}.json`);
    $("backupMessage").textContent = "加密備份已建立。請確認檔案已下載，並妥善保存備份密碼。";
  } catch (e) { alert("建立備份失敗："+e.message); }
}
async function restoreEncryptedBackup(file) {
  if (!cryptoKey) return alert("請先解鎖目前的資料庫，再進行還原。");
  if (!file || file.size > 50*1024*1024) return alert("備份檔不存在或超過 50 MB。");
  if (!confirm("還原會以備份內容取代目前所有紀錄。建議先替目前資料建立備份。確定繼續嗎？")) return;
  const password = prompt("請輸入建立這份備份時設定的備份密碼。");
  if (password === null) return;
  try {
    const backup = JSON.parse(await file.text());
    if (backup.format !== "bloodlog-encrypted-backup" || backup.version !== 1 || backup.kdf !== "PBKDF2-SHA-256" || backup.cipher !== "AES-256-GCM") throw new Error("備份格式不受支援。");
    const key = await deriveBackupKey(password, fromB64(backup.salt));
    const plain = await crypto.subtle.decrypt({name:"AES-GCM", iv:fromB64(backup.iv)}, key, fromB64(backup.data));
    const payload = JSON.parse(new TextDecoder().decode(plain));
    if (payload.format !== "bloodlog-backup" || payload.version !== 1 || !Array.isArray(payload.records)) throw new Error("備份內容格式錯誤。");
    const restored = [];
    for (const item of payload.records) {
      if (!item || typeof item.id !== "string" || typeof item.date !== "string" || typeof item.testName !== "string") throw new Error("備份內含無效紀錄，已停止還原。");
      const copy = {...item, pdf:null};
      if (Array.isArray(item.pdfBytes)) {
        copy.pdf = await encryptBytes(new Uint8Array(item.pdfBytes));
        delete copy.pdfBytes;
      }
      restored.push(copy);
    }
    records = restored;
    await saveRecords();
    await renderRecords();
    $("backupMessage").textContent = `還原完成，共還原 ${records.length} 筆紀錄。`;
  } catch (e) {
    alert("還原失敗：備份密碼錯誤、檔案損毀或格式不支援。原有紀錄未被取代。\n"+e.message);
  } finally { $("backupFile").value = ""; }
}
$("backupBtn").addEventListener("click", createEncryptedBackup);
$("restoreBtn").addEventListener("click", () => $("backupFile").click());
$("backupFile").addEventListener("change", event => restoreEncryptedBackup(event.target.files[0]));

async function initialize() {
  await openDb();
  const meta = await dbGet("meta");
  if (!meta) showPanel("setupPanel");
  else showPanel("unlockPanel");
  $("testDate").value = new Date().toISOString().slice(0,10);
}
$("createVaultBtn").addEventListener("click", async () => {
  const p1 = $("newPassword").value;
  const p2 = $("confirmPassword").value;
  if (p1.length < 10) return alert("密碼至少需要 10 個字元。");
  if (p1 !== p2) return alert("兩次輸入的密碼不一致。");
  try {
    const salt = randomBytes(16);
    cryptoKey = await deriveKey(p1, salt);
    await dbPut("meta", {salt:Array.from(salt), version:1});
    records = [];
    await saveRecords();
    $("newPassword").value = $("confirmPassword").value = "";
    showPanel("mainPanel");
    await renderRecords();
  } catch (e) { alert("建立失敗："+e.message); }
});
$("unlockBtn").addEventListener("click", async () => {
  const meta = await dbGet("meta");
  try {
    cryptoKey = await deriveKey($("password").value, new Uint8Array(meta.salt));
    records = await loadRecords();
    $("password").value = "";
    $("unlockError").textContent = "";
    showPanel("mainPanel");
    await renderRecords();
  } catch (e) {
    cryptoKey = null;
    $("unlockError").textContent = "密碼不正確，或資料無法解密。請再試一次。";
  }
});
$("lockBtn").addEventListener("click", () => {
  cryptoKey = null;
  records = [];
  $("recordsList").innerHTML = "";
  showPanel("unlockPanel");
  $("lockBtn").classList.add("hidden");
});
const observer = new MutationObserver(() => {
  $("lockBtn").classList.toggle("hidden", $("mainPanel").classList.contains("hidden"));
});
observer.observe($("mainPanel"), {attributes:true, attributeFilter:["class"]});
$("recordForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!cryptoKey) return alert("請先解鎖資料庫。");
  const file = $("pdfFile").files[0];
  if (file && (file.type !== "application/pdf" || file.size > 15*1024*1024)) return alert("請選擇 15 MB 以下的 PDF 檔案。");
  try {
    let pdf = null;
    if (file) pdf = await encryptBytes(new Uint8Array(await file.arrayBuffer()));
    records.push({
      id: crypto.randomUUID(),
      date:$("testDate").value,
      hospital:$("hospital").value.trim(),
      testName:$("testName").value.trim(),
      value:$("testValue").value,
      unit:$("unit").value.trim(),
      reference:$("reference").value.trim(),
      notes:$("notes").value.trim(),
      pdf
    });
    await saveRecords();
    $("recordForm").reset();
    $("testDate").value = new Date().toISOString().slice(0,10);
    $("saveMessage").textContent = "已加密保存。資料只寫入目前 iPhone／瀏覽器的本機儲存空間。";
    await renderRecords();
  } catch (e) { alert("保存失敗："+e.message); }
});
initialize().catch(e => alert("初始化失敗："+e.message));
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}
