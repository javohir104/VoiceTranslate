// ─── LANGUAGES ───────────────────────────────────────────────
const LANGUAGES = [
    { code: "uz", label: "O'zbek", flag: "🇺🇿", bcp: "uz-UZ" },
    { code: "ru", label: "Русский", flag: "🇷🇺", bcp: "ru-RU" },
    { code: "en", label: "English", flag: "🇬🇧", bcp: "en-US" },
    { code: "tr", label: "Türkçe", flag: "🇹🇷", bcp: "tr-TR" },
    { code: "ar", label: "العربية", flag: "🇸🇦", bcp: "ar-SA" },
    { code: "de", label: "Deutsch", flag: "🇩🇪", bcp: "de-DE" },
    { code: "fr", label: "Français", flag: "🇫🇷", bcp: "fr-FR" },
    { code: "zh", label: "中文", flag: "🇨🇳", bcp: "zh-CN" },
    { code: "ko", label: "한국어", flag: "🇰🇷", bcp: "ko-KR" },
    { code: "ja", label: "日本語", flag: "🇯🇵", bcp: "ja-JP" },
    { code: "es", label: "Español", flag: "🇪🇸", bcp: "es-ES" },
    { code: "it", label: "Italiano", flag: "🇮🇹", bcp: "it-IT" },
];

// ─── STATE ────────────────────────────────────────────────────
let isRecording = false;
let isTranslating = false;
let history = [];
let historyVisible = false;
let recognitionInst = null;
let volumeInterval = null;
let micStream = null;
let analyser = null;
let translatedText = "";

// ─── DOM REFS ─────────────────────────────────────────────────
const sourceLangEl = document.getElementById("sourceLang");
const targetLangEl = document.getElementById("targetLang");
const btnSwap = document.getElementById("btnSwap");
const btnMic = document.getElementById("btnMic");
const micHint = document.getElementById("micHint");
const micWrap = document.getElementById("micWrap");
const barsEl = document.getElementById("bars");
const spokenEl = document.getElementById("spoken-text");
const translationBox = document.getElementById("translationBox");
const btnTranslate = document.getElementById("btnTranslate");
const errorBox = document.getElementById("errorBox");
const btnHistory = document.getElementById("btnHistory");
const historyCard = document.getElementById("historyCard");
const historyList = document.getElementById("historyList");
const btnClear = document.getElementById("btnClear");
const sourceLabel = document.getElementById("sourceLabel");
const targetLabel = document.getElementById("targetLabel");
const sourceActions = document.getElementById("sourceActions");
const targetActions = document.getElementById("targetActions");
const btnSpeakSource = document.getElementById("btnSpeakSource");
const btnCopySource = document.getElementById("btnCopySource");
const btnSpeakTarget = document.getElementById("btnSpeakTarget");
const btnCopyTarget = document.getElementById("btnCopyTarget");
const btnApiKey = document.getElementById("btnApiKey");
const apiModal = document.getElementById("apiModal");
const apiKeyStatus = document.getElementById("apiKeyStatus");

// ─── API KEY UI — YASHIRISH (bepul API ishlatiladi) ───────────
if (btnApiKey) btnApiKey.style.display = "none";
if (apiModal) apiModal.style.display = "none";
if (apiKeyStatus) {
    apiKeyStatus.textContent = "✅ Bepul API — kalit shart emas";
    apiKeyStatus.style.color = "#16a34a";
}

// ─── INIT ─────────────────────────────────────────────────────
function buildBars() {
    for (let i = 0; i < 22; i++) {
        const b = document.createElement("div");
        b.className = "bar";
        const center = Math.abs(i - 10.5);
        b.style.height = "6px";
        b.dataset.idx = i;
        b.dataset.maxH = Math.max(10, 52 - center * 2.2);
        barsEl.appendChild(b);
    }
}

function populateSelects() {
    LANGUAGES.forEach(l => {
        const makeOpt = () => {
            const o = document.createElement("option");
            o.value = l.code;
            o.textContent = `${l.flag} ${l.label}`;
            return o;
        };
        sourceLangEl.appendChild(makeOpt());
        targetLangEl.appendChild(makeOpt());
    });
    sourceLangEl.value = "uz";
    targetLangEl.value = "en";
    updateLabels();
}

function updateLabels() {
    const src = LANGUAGES.find(l => l.code === sourceLangEl.value);
    const tgt = LANGUAGES.find(l => l.code === targetLangEl.value);
    if (sourceLabel) sourceLabel.textContent = `${src.flag} Aytilgan matn`;
    if (targetLabel) targetLabel.textContent = `${tgt.flag} Tarjima`;
}

buildBars();
populateSelects();

// ─── VOLUME BARS ANIMATION ────────────────────────────────────
async function startVolumeMonitor() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micStream = stream;
        const ctx = new AudioContext();
        const src = ctx.createMediaStreamSource(stream);
        analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const bars = barsEl.querySelectorAll(".bar");
        volumeInterval = setInterval(() => {
            analyser.getByteFrequencyData(data);
            const avg = data.reduce((a, b) => a + b, 0) / data.length;
            const vol = Math.min(100, avg * 2.2);
            bars.forEach((b, i) => {
                const threshold = (i / bars.length) * 100;
                if (vol > threshold) {
                    const maxH = parseFloat(b.dataset.maxH);
                    const h = 8 + Math.random() * maxH;
                    b.style.height = h + "px";
                    b.classList.add("active");
                } else {
                    b.style.height = "6px";
                    b.classList.remove("active");
                }
            });
        }, 70);
    } catch (_) { }
}

function stopVolumeMonitor() {
    clearInterval(volumeInterval);
    if (micStream) micStream.getTracks().forEach(t => t.stop());
    micStream = null;
    analyser = null;
    barsEl.querySelectorAll(".bar").forEach(b => {
        b.style.height = "6px";
        b.classList.remove("active");
    });
}

// ─── RECORDING ────────────────────────────────────────────────
function startRecording() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
        showError("Brauzeringiz ovozni qo'llab-quvvatlamaydi. Chrome ishlatib ko'ring.");
        return;
    }
    clearError();
    spokenEl.value = "";
    translationBox.innerHTML = '<span class="placeholder">Tarjima bu yerda ko\'rinadi...</span>';
    translatedText = "";
    btnTranslate.disabled = true;
    if (sourceActions) sourceActions.style.display = "none";
    if (targetActions) targetActions.style.display = "none";

    const bcp = LANGUAGES.find(l => l.code === sourceLangEl.value)?.bcp || "en-US";
    const rec = new SR();
    rec.lang = bcp;
    rec.continuous = false;
    rec.interimResults = true;

    rec.onresult = (e) => {
        const txt = Array.from(e.results).map(r => r[0].transcript).join("");
        spokenEl.value = txt;
        btnTranslate.disabled = !txt.trim();
        if (sourceActions) sourceActions.style.display = txt.trim() ? "flex" : "none";
    };

    rec.onerror = (e) => {
        if (e.error === "no-speech") { stopRecording(); return; }
        showError("Ovoz tanilmadi. Qayta urinib ko'ring.");
        stopRecording();
    };

    rec.onend = () => stopRecording();

    recognitionInst = rec;
    rec.start();
    isRecording = true;

    btnMic.classList.add("recording");
    btnMic.textContent = "⏹";
    micHint.textContent = "Gapiring... (to'xtatish uchun bosing)";
    micHint.classList.add("recording");

    micWrap.innerHTML = "";
    const r1 = document.createElement("div"); r1.className = "pulse-ring red";
    const r2 = document.createElement("div"); r2.className = "pulse-ring red";
    micWrap.append(r1, r2, btnMic);

    startVolumeMonitor();
}

function stopRecording() {
    if (!isRecording) return;
    isRecording = false;
    if (recognitionInst) {
        try { recognitionInst.stop(); } catch (_) { }
        recognitionInst = null;
    }
    stopVolumeMonitor();
    btnMic.classList.remove("recording");
    btnMic.textContent = "🎙";
    micHint.textContent = "Mikrofon tugmasini bosib gapiring";
    micHint.classList.remove("recording");
    micWrap.innerHTML = "";
    micWrap.appendChild(btnMic);
}

btnMic.addEventListener("click", () => {
    if (isRecording) stopRecording();
    else startRecording();
});

// ─── TRANSLATE (MyMemory — 100% bepul, kalit shart emas) ──────
async function doTranslate() {
    const text = spokenEl.value.trim();
    if (!text || isTranslating) return;

    if (sourceLangEl.value === targetLangEl.value) {
        showError("Manba va maqsad tillari bir xil bo'lmasligi kerak.");
        return;
    }

    isTranslating = true;
    clearError();
    btnTranslate.disabled = true;
    btnTranslate.textContent = "⏳ Tarjima qilinmoqda...";
    if (targetActions) targetActions.style.display = "none";
    translationBox.classList.add("loading");

    // MyMemory bepul API: kuniga 1000 so'rov, ro'yxatdan o'tish shart emas
    const langPair = `${sourceLangEl.value}|${targetLangEl.value}`;
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(langPair)}`;

    try {
        const res = await fetch(url);
        if (!res.ok) throw new Error("Server javob bermadi: " + res.status);

        const data = await res.json();

        if (data.responseStatus !== 200) {
            throw new Error(data.responseDetails || "Tarjima amalga oshmadi.");
        }

        translatedText = data.responseData?.translatedText || "";
        translationBox.classList.remove("loading");

        if (translatedText) {
            translationBox.textContent = translatedText;
            if (targetActions) targetActions.style.display = "flex";

            // Tarixga qo'shish
            const src = LANGUAGES.find(l => l.code === sourceLangEl.value);
            const tgt = LANGUAGES.find(l => l.code === targetLangEl.value);
            history.unshift({
                source: text,
                target: translatedText,
                srcFlag: src.flag,
                tgtFlag: tgt.flag,
                srcLabel: src.label,
                tgtLabel: tgt.label,
                time: new Date().toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit" })
            });
            if (history.length > 50) history.pop();
            renderHistory();
            if (btnHistory) btnHistory.textContent = `📋 Tarix (${history.length})`;
        } else {
            translationBox.innerHTML = '<span class="placeholder">Tarjima topilmadi.</span>';
        }

    } catch (err) {
        console.error(err);
        translationBox.classList.remove("loading");
        translationBox.innerHTML = '<span class="placeholder">Tarjima bu yerda ko\'rinadi...</span>';
        showError("Xato: " + (err.message || "Internet ulanishini tekshiring."));
    }

    isTranslating = false;
    btnTranslate.disabled = false;
    btnTranslate.textContent = "✨ Tarjima qilish";
}

btnTranslate.addEventListener("click", doTranslate);
spokenEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.ctrlKey) doTranslate();
});

// ─── SPOKEN TEXT CHANGE ───────────────────────────────────────
spokenEl.addEventListener("input", () => {
    const v = spokenEl.value.trim();
    btnTranslate.disabled = !v;
    if (sourceActions) sourceActions.style.display = v ? "flex" : "none";
});

// ─── SWAP ─────────────────────────────────────────────────────
btnSwap.addEventListener("click", () => {
    const tmpCode = sourceLangEl.value;
    sourceLangEl.value = targetLangEl.value;
    targetLangEl.value = tmpCode;

    const tmpTxt = spokenEl.value;
    spokenEl.value = translatedText;
    translatedText = tmpTxt;

    if (tmpTxt) {
        translationBox.textContent = tmpTxt;
    } else {
        translationBox.innerHTML = '<span class="placeholder">Tarjima bu yerda ko\'rinadi...</span>';
    }

    updateLabels();
    btnTranslate.disabled = !spokenEl.value.trim();
    if (sourceActions) sourceActions.style.display = spokenEl.value.trim() ? "flex" : "none";
    if (targetActions) targetActions.style.display = translatedText.trim() ? "flex" : "none";
});

sourceLangEl.addEventListener("change", updateLabels);
targetLangEl.addEventListener("change", updateLabels);

// ─── SPEAK & COPY ─────────────────────────────────────────────
function speak(text, langCode) {
    if (!text.trim()) return;
    const bcp = LANGUAGES.find(l => l.code === langCode)?.bcp || "en-US";
    const utt = new SpeechSynthesisUtterance(text);
    utt.lang = bcp;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utt);
}

function copyToClipboard(text, btn) {
    if (!text.trim()) return;
    navigator.clipboard.writeText(text).then(() => {
        const orig = btn.textContent;
        btn.textContent = "✅";
        setTimeout(() => { btn.textContent = orig; }, 1800);
    }).catch(() => {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        const orig = btn.textContent;
        btn.textContent = "✅";
        setTimeout(() => { btn.textContent = orig; }, 1800);
    });
}

if (btnSpeakSource) btnSpeakSource.addEventListener("click", () => speak(spokenEl.value, sourceLangEl.value));
if (btnCopySource) btnCopySource.addEventListener("click", () => copyToClipboard(spokenEl.value, btnCopySource));
if (btnSpeakTarget) btnSpeakTarget.addEventListener("click", () => speak(translatedText, targetLangEl.value));
if (btnCopyTarget) btnCopyTarget.addEventListener("click", () => copyToClipboard(translatedText, btnCopyTarget));

// ─── HISTORY ──────────────────────────────────────────────────
function renderHistory() {
    if (!historyList) return;
    if (history.length === 0) {
        historyList.innerHTML = '<div class="empty-history">Hali tarjima yo\'q</div>';
        return;
    }
    historyList.innerHTML = history.map(item => `
    <div class="history-item">
      <div>
        <div class="h-label">${item.srcFlag} ${item.srcLabel}${item.time ? ` · ${item.time}` : ""}</div>
        <div class="h-text">${item.source}</div>
      </div>
      <div class="h-arrow">→</div>
      <div>
        <div class="h-label t">${item.tgtFlag} ${item.tgtLabel}</div>
        <div class="h-text">${item.target}</div>
      </div>
    </div>
  `).join("");
}

if (btnHistory) {
    btnHistory.addEventListener("click", () => {
        historyVisible = !historyVisible;
        if (historyCard) historyCard.classList.toggle("visible", historyVisible);
        btnHistory.classList.toggle("active", historyVisible);
    });
}

if (btnClear) {
    btnClear.addEventListener("click", () => {
        history = [];
        renderHistory();
        if (btnHistory) {
            btnHistory.textContent = "📋 Tarix";
            btnHistory.classList.remove("active");
        }
    });
}

// ─── ERROR ────────────────────────────────────────────────────
function showError(msg) {
    if (!errorBox) return;
    errorBox.textContent = "⚠️ " + msg;
    errorBox.style.display = "block";
    clearTimeout(showError._timer);
    showError._timer = setTimeout(clearError, 5000);
}
function clearError() {
    if (!errorBox) return;
    errorBox.style.display = "none";
    errorBox.textContent = "";
}





let deferredPrompt;
const btnInstall = document.getElementById("btnInstall");

window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    btnInstall.style.display = "inline-block";
});

btnInstall.addEventListener("click", async () => {

    if (!deferredPrompt) return;

    deferredPrompt.prompt();

    const result = await deferredPrompt.userChoice;

    if (result.outcome === "accepted") {
        console.log("App o‘rnatildi");
    }

    deferredPrompt = null;
});