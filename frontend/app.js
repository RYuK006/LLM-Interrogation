// --- GAME VARIABLES ---
const SERVER_URL = "http://127.0.0.1:8000";
let allLevels = [];
let currentLevel = null;
let currentSuspect = null;
let chatHistories = {}; // { suspect_id: [ {role, content} ] }
let loadingBaseTxt = "INITIALIZING LOCAL AI...<br>FETCHING ARCHIVES...";

// --- CLOCK CONTROLLER ---
setInterval(() => {
    const now = new Date();
    document.getElementById('time-display').innerText = now.toTimeString().split(' ')[0];
}, 1000);

// --- INITIALIZATION ---
document.addEventListener('DOMContentLoaded', async () => {
    await fetchLevels();

    // Setup notebook saving
    const nb = document.getElementById('notebook');
    nb.value = localStorage.getItem('aida_notebook') || '';

    let timeout;
    nb.addEventListener('input', () => {
        clearTimeout(timeout);
        timeout = setTimeout(() => {
            localStorage.setItem('aida_notebook', nb.value);
            const status = document.getElementById('save-status');
            status.style.opacity = 1;
            setTimeout(() => status.style.opacity = 0, 1000);
        }, 1000);
    });

    // Handle enter key in chat
    document.getElementById('user-input').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') sendMessage();
    });
});

// --- API COMMUNICATION ---
async function fetchLevels() {
    try {
        const response = await fetch(`${SERVER_URL}/levels`);
        if (!response.ok) throw new Error("Server response not ok");

        allLevels = await response.json();
        renderLevelGrid();

        document.getElementById('loading-levels').classList.add('hidden-screen');
        document.getElementById('level-grid').classList.remove('hidden');

        // Show the level select screen (it starts hidden)
        document.getElementById('screen-level-select').classList.remove('hidden-screen');

    } catch (error) {
        // Still show the screen so the error message is visible
        document.getElementById('screen-level-select').classList.remove('hidden-screen');
        document.getElementById('loading-levels').innerHTML = `
            <div class="text-red-500 font-bold text-center glitch" data-text="CONNECTION FATAL ERROR">
                CONNECTION FATAL ERROR<br>
                <span class="text-sm font-normal">Is the Game Logic Server running?</span>
            </div>
        `;
        console.error(error);
    }
}

// --- UI RENDER LOGIC ---
function renderLevelGrid() {
    const grid = document.getElementById('level-grid');
    grid.innerHTML = '';

    allLevels.forEach((lvl, index) => {
        // Find if this level is completed (saved in localStorage)
        const isCompleted = localStorage.getItem(`aida_level_${lvl.level_id}_cleared`) === 'true';

        const card = document.createElement('div');
        card.className = `p-6 rounded-xl cursor-pointer flex flex-col relative overflow-hidden group ${isCompleted ? 'level-card-cleared' : 'level-card'}`;
        card.style.animationDelay = `${index * 0.3}s`;

        card.innerHTML = `
            ${isCompleted ? '<div class="absolute top-0 right-0 bg-green-500 text-black text-xs font-bold px-2 py-1 uppercase tracking-widest">CLEARED</div>' : ''}
            <div class="text-xs text-gray-500 mb-1">FILE #${lvl.level_id.toString().padStart(3, '0')}</div>
            <h3 class="font-bold text-xl mb-2 neon-text ${isCompleted ? 'text-green-400' : 'text-white'}">${lvl.title}</h3>
            <p class="text-sm text-gray-400 flex-1">${lvl.location}</p>
            <div class="mt-4 pt-2 border-t border-gray-700 flex justify-between items-center">
                <span class="text-xs">SUBJECTS: ${lvl.suspects.length}</span>
                <span class="text-xs group-hover:text-white transition uppercase tracking-widest font-bold">> Access</span>
            </div>
        `;

        card.onclick = () => openLevel(lvl.level_id);
        grid.appendChild(card);
    });

    // GSAP Animation for grid items
    if (typeof gsap !== 'undefined') {
        gsap.from("#level-grid > div", {
            y: 40,
            opacity: 0,
            duration: 0.8,
            stagger: 0.05,
            ease: "power3.out",
            clearProps: "all"
        });
    }
}

function openLevel(levelId) {
    currentLevel = allLevels.find(l => l.level_id === levelId);
    if (!currentLevel) return;

    // Load histories from local storage if exists
    const savedData = localStorage.getItem(`aida_history_${levelId}`);
    if (savedData) {
        chatHistories = JSON.parse(savedData);
    } else {
        chatHistories = {};
        currentLevel.suspects.forEach(s => chatHistories[s.id] = []);
    }

    // Update Headers
    if (document.getElementById('current-case-title')) {
        document.getElementById('current-case-title').innerText = currentLevel.title;
        document.getElementById('current-case-title').setAttribute('data-text', currentLevel.title);
        document.getElementById('current-location').innerText = currentLevel.location;
    }

    // Fetch dynamic storyline
    const storylineElem = document.getElementById('level-storyline');
    if (storylineElem) {
        storylineElem.classList.remove('hidden-screen');
        if (currentLevel.generated_storyline) {
            storylineElem.innerText = `> ${currentLevel.generated_storyline}`;
        } else {
            storylineElem.innerText = "Connecting to Neuromancer Core for Scenario Analysis...";
            storylineElem.classList.add('animate-pulse');
            fetch(`${SERVER_URL}/generate_storyline`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ level_id: levelId })
            })
                .then(res => res.json())
                .then(data => {
                    currentLevel.generated_storyline = data.storyline;
                    storylineElem.innerText = `> ${data.storyline}`;
                    storylineElem.classList.remove('animate-pulse');
                })
                .catch(err => {
                    storylineElem.innerText = "> Uplink failed. Local tactical data only.";
                    storylineElem.classList.remove('animate-pulse');
                });
        }
    }

    // Transition Screens
    document.getElementById('screen-level-select').classList.add('hidden-screen');
    document.getElementById('screen-interrogation').classList.remove('hidden-screen');

    // Set dynamic AI Background Image based on level location
    const bgElem = document.getElementById('dynamic-bg');
    bgElem.classList.remove('hidden-screen');
    const prompt = `cyberpunk detective interrogation room, empty, atmospheric lighting, ${currentLevel.location}, dark moody neon colors`;
    bgElem.style.backgroundImage = `url("https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1920&height=1080&nologo=true&seed=${currentLevel.level_id}")`;

    // Setup Panel States for new Subject flow
    document.getElementById('panel-suspects').classList.remove('hidden-screen');
    document.getElementById('panel-chat').classList.add('hidden-screen');
    document.getElementById('dossier-overlay').classList.remove('hidden-screen');
    currentSuspect = null;
    document.getElementById('active-suspect-name').innerText = "NO SUBJECT";

    // Populate Suspect List
    const suspectList = document.getElementById('suspect-list');
    suspectList.innerHTML = '';
    currentLevel.suspects.forEach(s => {
        const btn = document.createElement('button');
        btn.className = 'w-full text-left p-4 rounded-lg bg-black/40 border border-[#b026ff44] hover:border-[#b026ff] hover:bg-[#b026ff22] transition-all flex items-center group relative overflow-hidden';
        btn.innerHTML = `
            <div class="absolute inset-0 bg-gradient-to-r from-transparent via-[#b026ff22] to-transparent transform -translate-x-full group-hover:translate-x-full transition-transform duration-700"></div>
            <div class="relative z-10 w-full">
                <div class="flex justify-between items-center mb-1">
                    <span class="font-bold text-white tracking-widest uppercase truncate">${s.name}</span>
                    <span class="text-[10px] text-[#b026ff] font-bold tracking-widest border border-[#b026ff44] px-2 py-0.5 rounded uppercase">> SELECT</span>
                </div>
                <div class="text-xs text-gray-400 capitalize">${s.role}</div>
            </div>
        `;
        btn.onclick = () => selectSuspect(s.id);
        suspectList.appendChild(btn);
    });

    // GSAP Screen Transitions
    if (typeof gsap !== 'undefined') {
        gsap.from("aside", { x: -50, opacity: 0, duration: 0.8, ease: "power3.out", stagger: 0.2, clearProps: "all" });
        gsap.from("main", { y: 50, opacity: 0, duration: 0.8, ease: "power3.out", delay: 0.2, clearProps: "all" });
    }
}

function returnToLevelSelect() {
    document.getElementById('screen-interrogation').classList.add('hidden-screen');
    document.getElementById('screen-level-select').classList.remove('hidden-screen');
    document.getElementById('dynamic-bg').classList.add('hidden-screen');
    renderLevelGrid(); // Refresh to show newly cleared levels
}

function selectSuspect(suspectId) {
    currentSuspect = currentLevel.suspects.find(s => s.id === suspectId);

    document.getElementById('active-suspect-name').innerText = currentSuspect.name.toUpperCase();

    // Update Dossier Info
    if (document.getElementById('dossier-name')) {
        document.getElementById('dossier-name').innerText = currentSuspect.name.toUpperCase();
        document.getElementById('dossier-role').innerText = currentSuspect.role.toUpperCase();
        document.getElementById('dossier-location').innerText = currentLevel.location.toUpperCase();
        document.getElementById('suspect-image').src = `https://image.pollinations.ai/prompt/cyberpunk%20suspect%20portrait%20${encodeURIComponent(currentSuspect.name)}%20dark%20synthwave?width=400&height=400&nologo=true&seed=${currentSuspect.id}`;

        // Reset defaults
        updateVitalsUI({
            heart_rate: "---",
            stress_level: "---",
            neural_activity: "UNKNOWN"
        });
    }

    document.getElementById('user-input').disabled = false;
    document.getElementById('send-btn').disabled = false;

    // Toggle Panels: show chat, hide suspect list
    document.getElementById('panel-suspects').classList.add('hidden-screen');
    document.getElementById('panel-chat').classList.remove('hidden-screen');
    document.getElementById('dossier-overlay').classList.add('hidden-screen');

    renderChatHistory();
}

function showSuspectList() {
    document.getElementById('panel-suspects').classList.remove('hidden-screen');
    document.getElementById('panel-chat').classList.add('hidden-screen');
}

function updateVitalsUI(vitals) {
    const hrVal = document.getElementById('vital-hr-val');
    const stressVal = document.getElementById('vital-stress-val');
    const neuralVal = document.getElementById('vital-neural-val');

    if (!hrVal) return;

    let hrDesc = "NORMAL";
    if (vitals.heart_rate > 100) hrDesc = "ELEVATED";
    if (vitals.heart_rate > 130) hrDesc = "CRITICAL";
    if (vitals.heart_rate < 70) hrDesc = "CALM";

    let stressDesc = "NORMAL";
    if (vitals.stress_level > 60) stressDesc = "HIGH";
    if (vitals.stress_level > 85) stressDesc = "CRITICAL";
    if (vitals.stress_level < 40) stressDesc = "LOW";

    hrVal.innerText = `${vitals.heart_rate} BPM (${hrDesc})`;
    stressVal.innerText = `${vitals.stress_level}% (${stressDesc})`;
    neuralVal.innerText = vitals.neural_activity.toUpperCase();

    // Simple visual update (pulse effect)
    hrVal.classList.remove('animate-pulse');
    void hrVal.offsetWidth;
    hrVal.classList.add('animate-pulse');
}

async function initiateScan() {
    if (!currentSuspect || !currentLevel) return;

    const btn = document.getElementById('scan-btn');
    btn.disabled = true;
    btn.querySelector('span').innerText = "SCANNING...";
    btn.classList.add('animate-pulse');

    await fetchVitals();

    btn.disabled = false;
    btn.querySelector('span').innerText = "INITIATE SCAN";
    btn.classList.remove('animate-pulse');
}

async function fetchVitals() {
    try {
        const response = await fetch(`${SERVER_URL}/vitals`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                level_id: currentLevel.level_id,
                suspect_id: currentSuspect.id,
                history: chatHistories[currentSuspect.id].slice(-5)
            })
        });

        if (response.ok) {
            const vitals = await response.json();
            updateVitalsUI(vitals);
        }
    } catch (err) {
        console.error("Failed to fetch vitals", err);
    }
}

function renderChatHistory() {
    const chatDiv = document.getElementById('chat-history');
    chatDiv.innerHTML = '';

    const history = chatHistories[currentSuspect.id] || [];

    if (history.length === 0) {
        chatDiv.innerHTML = `<div class="text-center text-[#ff3333] text-sm mt-10 uppercase tracking-widest animate-pulse">> Audio Recording Started <br>> Subject: ${currentSuspect.name}</div>`;
        return;
    }

    history.forEach(msg => {
        const isUser = msg.role === 'user';
        const alignment = isUser ? 'justify-end' : 'justify-start';
        const colorClass = isUser ? 'chat-user' : 'chat-assistant';
        const name = isUser ? 'DETECTIVE' : currentSuspect.name.toUpperCase();
        const textCol = isUser ? 'text-[#b026ff]' : 'text-[#cccccc]';

        chatDiv.innerHTML += `
            <div class="flex ${alignment} w-full">
                <div class="max-w-[80%] ${colorClass} p-3 mb-2 rounded shadow-sm relative backdrop-blur-sm bg-black/40">
                    <span class="text-[10px] ${isUser ? 'text-[#b026ff]' : 'text-red-500'} font-bold block mb-1 uppercase tracking-widest">${name}</span>
                    <p class="text-sm ${textCol} leading-relaxed font-mono">${msg.content}</p>
                </div>
            </div>
        `;
    });

    setTimeout(() => {
        chatDiv.scrollTop = chatDiv.scrollHeight;
    }, 50);
}

// --- GAMEPLAY ACTIONS ---
async function sendMessage() {
    const inputField = document.getElementById('user-input');
    const message = inputField.value.trim();
    if (!message) return;

    // 1. Instantly display user message
    if (!chatHistories[currentSuspect.id]) chatHistories[currentSuspect.id] = [];

    chatHistories[currentSuspect.id].push({ role: 'user', content: message });
    inputField.value = '';
    renderChatHistory();

    // Animate new message bubble
    if (typeof gsap !== 'undefined') {
        const chatDiv = document.getElementById('chat-history');
        gsap.from(chatDiv.lastElementChild, { x: 50, opacity: 0, duration: 0.5, ease: "power3.out" });
    }

    saveChatProgress();

    // 2. Disable UI
    const sendBtn = document.getElementById('send-btn');
    inputField.disabled = true;
    sendBtn.disabled = true;
    sendBtn.innerText = "PROCESSING";
    sendBtn.classList.add('animate-pulse', 'text-yellow-500');

    try {
        const response = await fetch(`${SERVER_URL}/interrogate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                level_id: currentLevel.level_id,
                suspect_id: currentSuspect.id,
                message: message,
                history: chatHistories[currentSuspect.id].slice(0, -1)
            })
        });

        const data = await response.json();

        if (response.ok) {
            chatHistories[currentSuspect.id].push({ role: 'assistant', content: data.suspect_response });
            saveChatProgress();
            renderChatHistory();

            // Animate AI reply bubble
            if (typeof gsap !== 'undefined') {
                const chatDiv = document.getElementById('chat-history');
                gsap.from(chatDiv.lastElementChild, { x: -50, opacity: 0, duration: 0.5, ease: "power3.out" });
            }
        } else {
            alert(`SYSTEM ERROR: ${data.detail}`);
            chatHistories[currentSuspect.id].pop(); // Revert
        }
    } catch (err) {
        alert("CRITICAL ERROR: Connection to AI Core lost. Is llama-server running?");
        chatHistories[currentSuspect.id].pop();
        console.error(err);
    }

    // 3. Re-enable UI
    inputField.disabled = false;
    sendBtn.disabled = false;
    sendBtn.innerText = "SUBMIT";
    sendBtn.classList.remove('animate-pulse', 'text-yellow-500');
    inputField.focus();
    renderChatHistory();
}

function saveChatProgress() {
    if (currentLevel) {
        localStorage.setItem(`aida_history_${currentLevel.level_id}`, JSON.stringify(chatHistories));
    }
}

function openAccuseModal() {
    const select = document.getElementById('accuse-suspect-select');
    select.innerHTML = '';

    currentLevel.suspects.forEach(s => {
        select.innerHTML += `<option value="${s.id}">${s.name} - ${s.role}</option>`;
    });

    document.getElementById('accuse-motive').value = '';
    document.getElementById('accuse-modal').classList.remove('hidden-screen');
}

function closeAccuseModal() {
    document.getElementById('accuse-modal').classList.add('hidden-screen');
}

async function submitAccusation() {
    const suspectId = document.getElementById('accuse-suspect-select').value;
    const motive = document.getElementById('accuse-motive').value;

    closeAccuseModal();

    // Show loading text
    document.getElementById('screen-interrogation').classList.add('hidden-screen');
    const loading = document.getElementById('loading-levels');
    loading.classList.remove('hidden-screen');
    loading.innerHTML = `<div class="animate-pulse text-red-500 text-3xl font-bold glitch uppercase" data-text="ANALYZING ACCUSATION...">ANALYZING ACCUSATION...</div>`;

    try {
        const response = await fetch(`${SERVER_URL}/accuse`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                level_id: currentLevel.level_id,
                accused_suspect_id: suspectId,
                motive_provided: motive
            })
        });

        const data = await response.json();

        setTimeout(() => {
            loading.classList.add('hidden-screen');
            showResultModal(data.success, data.message, data.actual_motive, data.actual_killer);
        }, 1500);

    } catch (err) {
        alert("Failed to submit accusation to server.");
        returnToLevelSelect();
    }
}

function showResultModal(success, msg, realMotive, realKiller) {
    const modal = document.getElementById('result-modal');
    const title = document.getElementById('result-title');
    const message = document.getElementById('result-message');
    const truth = document.getElementById('result-truth');

    modal.classList.remove('hidden-screen');

    if (success) {
        title.innerText = "ACCUSATION VERIFIED";
        title.className = "text-5xl font-bold mb-6 tracking-widest glitch uppercase text-green-500";
        message.className = "text-2xl text-center max-w-2xl mb-8 leading-relaxed text-[#b026ff]";
        localStorage.setItem(`aida_level_${currentLevel.level_id}_cleared`, 'true');
    } else {
        title.innerText = "ACCUSATION FAILED";
        title.className = "text-5xl font-bold mb-6 tracking-widest glitch uppercase text-red-500";
        message.className = "text-2xl text-center max-w-2xl mb-8 leading-relaxed text-red-400";
    }

    message.innerText = msg;

    if (!success) {
        truth.innerText = `The Truth: The real culprit was ${realKiller}. Motive: ${realMotive}.`;
    } else {
        truth.innerText = `Official Archival Log: Motive confirmed as "${realMotive}". Case Closed.`;
    }
}

function returnToLevelSelectFromResult() {
    document.getElementById('result-modal').classList.add('hidden-screen');

    // Reset loading state for next time
    document.getElementById('loading-levels').innerHTML = `
        <div class="animate-pulse text-[#b026ff] text-xl text-center glitch" data-text="${loadingBaseTxt}">${loadingBaseTxt}</div>
    `;

    returnToLevelSelect();
}

function clearNotebook() {
    if (confirm("Erase all notebook data?")) {
        document.getElementById('notebook').value = '';
        localStorage.removeItem('aida_notebook');
    }
}

function openNotebookModal() {
    document.getElementById('notebook-modal').classList.remove('hidden-screen');
}

function closeNotebookModal() {
    document.getElementById('notebook-modal').classList.add('hidden-screen');
}