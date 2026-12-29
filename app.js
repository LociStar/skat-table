/**
 * Skat Calculator App
 */

// --- State ---
let state = {
    players: [], // { name, score }
    history: [], // { round, declarerIndex, gameValue, result, scoreChange, details, formData }
    lossFactor: 2, // Default: -2x game value
    currentRound: 1,
    dealerIndex: 0, // Current dealer
    editingRoundIndex: null, // Index in history array being edited
    ui: {
        currentScreen: 'setup-screen'
    }
};

const STORAGE_KEY = 'skat_calculator_state';

function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function loadState() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
        try {
            state = JSON.parse(saved);
            // Reset temporary UI state
            state.editingRoundIndex = null;
            return true;
        } catch (e) {
            console.error('Failed to load state', e);
        }
    }
    return false;
}

// --- Constants ---
const SUIT_VALUES = {
    clubs: 12,
    spades: 11,
    hearts: 10,
    diamonds: 9,
    grand: 24
};

const NULL_VALUES = {
    'null': 23,
    'null-hand': 35,
    'null-ouvert': 46,
    'null-ouvert-hand': 59
};

// --- DOM Elements ---
const getEl = (id) => document.getElementById(id);

let setupScreen, gameScreen, startBtn, resetBtn, addRoundBtn, roundForm, cancelBtn, confirmBtn, guideBtn, guideModal, closeGuide, scoreboard, historyList, declarerBtns, gvNum, gvScore, roundNumSpan, suitRow, nullRow, jacksRow, modsRow, ramschRow, ramschEyes;

function initElements() {
    setupScreen = getEl('setup-screen');
    gameScreen = getEl('game-screen');
    startBtn = getEl('start-btn');
    resetBtn = getEl('reset-btn');
    addRoundBtn = getEl('add-round-btn');
    roundForm = getEl('round-form');
    cancelBtn = getEl('cancel-btn');
    confirmBtn = getEl('confirm-btn');
    guideBtn = getEl('guide-btn');
    guideModal = getEl('guide-modal');
    closeGuide = getEl('close-guide');
    scoreboard = getEl('scoreboard');
    historyList = getEl('history');
    declarerBtns = getEl('declarer-btns');
    gvNum = getEl('gv-num');
    gvScore = getEl('gv-score');
    roundNumSpan = getEl('round-num');

    suitRow = getEl('row-suit');
    nullRow = getEl('row-null');
    jacksRow = getEl('row-jacks');
    modsRow = getEl('row-mods');
    ramschRow = getEl('row-ramsch');
    ramschEyes = getEl('ramsch-eyes');
}

// --- Initialization ---
function init() {
    initElements();

    // Basic verification to avoid null errors
    if (!startBtn || !guideBtn) {
        return;
    }

    if (loadState()) {
        if (state.ui.currentScreen === 'game-screen') {
            setupScreen.classList.remove('active');
            gameScreen.classList.add('active');
            renderDeclarerBtns(state.dealerIndex);
            renderScoreboard();
            renderHistory();
            roundNumSpan.textContent = state.currentRound;
            
            // Restore loss factor radio button
            const lossRadio = document.querySelector(`input[name="loss"][value="${state.lossFactor}"]`);
            if (lossRadio) lossRadio.checked = true;
        }
    }

    document.querySelectorAll('input[name="pcount"]').forEach(r => {
        r.addEventListener('change', updatePlayerCountInputs);
    });
    updatePlayerCountInputs();

    startBtn.addEventListener('click', startGame);
    resetBtn.addEventListener('click', resetGame);
    addRoundBtn.addEventListener('click', () => {
        state.editingRoundIndex = null;
        getEl('round-form-title').textContent = 'Runde ' + state.currentRound;
        confirmBtn.textContent = 'Eintragen';
        resetForm();
        renderDeclarerBtns(state.dealerIndex);
        roundForm.classList.add('open');
        updateGameValue();
    });
    cancelBtn.addEventListener('click', () => roundForm.classList.remove('open'));
    confirmBtn.addEventListener('click', submitRound);
    
    // Guide Modal
    guideBtn.addEventListener('click', () => {
        if (guideModal) {
            guideModal.classList.add('open');
        }
    });
    if (closeGuide) {
        closeGuide.addEventListener('click', () => guideModal.classList.remove('open'));
    }
    window.addEventListener('click', (e) => {
        if (guideModal && e.target === guideModal) guideModal.classList.remove('open');
    });

    // Setup toggle buttons
    document.querySelectorAll('.tbtn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const group = e.target.dataset.g;
            document.querySelectorAll(`.tbtn[data-g="${group}"]`).forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            
            if (group === 'type') {
                updateFormVisibility(e.target.dataset.v);
            }
            updateGameValue();
        });
    });

    // Jacks counter
    document.getElementById('jacks-minus').addEventListener('click', () => updateJacks(-1));
    document.getElementById('jacks-plus').addEventListener('click', () => updateJacks(1));

    // Checkboxes
    document.querySelectorAll('#row-mods input[type="checkbox"]').forEach(chk => {
        chk.addEventListener('change', updateGameValue);
    });

    // Ramsch eyes input
    if (ramschEyes) {
        ramschEyes.addEventListener('input', updateGameValue);
    }
}

function updateFormVisibility(gameType) {
    if (gameType === 'null') {
        suitRow.classList.add('hidden');
        nullRow.classList.remove('hidden');
        jacksRow.classList.add('hidden');
        modsRow.classList.add('hidden');
        ramschRow.classList.add('hidden');
    } else if (gameType === 'ramsch') {
        suitRow.classList.add('hidden');
        nullRow.classList.add('hidden');
        jacksRow.classList.add('hidden');
        modsRow.classList.add('hidden');
        ramschRow.classList.remove('hidden');
    } else {
        suitRow.classList.toggle('hidden', gameType === 'grand');
        nullRow.classList.add('hidden');
        jacksRow.classList.remove('hidden');
        modsRow.classList.remove('hidden');
        ramschRow.classList.add('hidden');
    }
}

function updateJacks(delta) {
    const span = document.getElementById('jacks-val');
    let val = parseInt(span.textContent) + delta;
    if (val < 1) val = 1;
    if (val > 4) val = 4;
    span.textContent = val;
    updateGameValue();
}

function getPlayerCount() {
    const checked = document.querySelector('input[name="pcount"]:checked');
    return checked && checked.value === '4' ? 4 : 3;
}

function updatePlayerCountInputs() {
    getEl('p4-group').classList.toggle('hidden', getPlayerCount() !== 4);
}

// With 4 players the dealer sits out the round and cannot be declarer.
function sittingOutIndex(dealerIndex) {
    return state.players.length === 4 ? dealerIndex : null;
}

function startGame() {
    const count = getPlayerCount();
    state.players = [];
    for (let i = 1; i <= count; i++) {
        const name = document.getElementById('p' + i).value.trim() || ('Spieler ' + i);
        state.players.push({ name, score: 0 });
    }
    
    state.lossFactor = parseInt(document.querySelector('input[name="loss"]:checked').value);
    state.dealerIndex = 0; // First player deals first
    state.ui.currentScreen = 'game-screen';
    
    saveState();
    
    setupScreen.classList.remove('active');
    gameScreen.classList.add('active');
    
    renderDeclarerBtns(state.dealerIndex);
    renderScoreboard();
    renderHistory();
}

// dealerIndex: dealer of the round being entered (used to block the sitting-out player with 4 players).
function renderDeclarerBtns(dealerIndex) {
    const n = state.players.length;
    const out = dealerIndex === undefined || dealerIndex === null ? null : sittingOutIndex(dealerIndex);
    // Default selection: Vorhand (left of the dealer) with 4 players, otherwise player 1
    const defaultIdx = out === null ? 0 : (dealerIndex + 1) % n;
    declarerBtns.innerHTML = '';
    state.players.forEach((p, i) => {
        const btn = document.createElement('button');
        btn.className = 'tbtn' + (i === defaultIdx ? ' active' : '');
        btn.textContent = p.name;
        btn.dataset.g = 'declarer';
        btn.dataset.v = i;
        if (i === out) {
            btn.disabled = true;
            btn.title = 'Geber setzt aus';
        }
        btn.onclick = (e) => {
            document.querySelectorAll('.tbtn[data-g="declarer"]').forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
        };
        declarerBtns.appendChild(btn);
    });
}

function calculateGameValue() {
    const type = document.querySelector('.tbtn[data-g="type"].active').dataset.v;
    
    if (type === 'ramsch') {
        return 0; // Ramsch uses special scoring logic in submitRound
    }

    if (type === 'null') {
        const nvar = document.querySelector('.tbtn[data-g="nvar"].active').dataset.v;
        return NULL_VALUES[nvar];
    }
    
    const suit = type === 'grand' ? 'grand' : document.querySelector('.tbtn[data-g="suit"].active').dataset.v;
    const baseValue = SUIT_VALUES[suit];
    
    const jacks = parseInt(document.getElementById('jacks-val').textContent);
    // Multipliers: Jacks + 1 (Spiel) + others
    let multipliers = jacks + 1;
    
    if (document.getElementById('m-hand').checked) multipliers++;
    if (document.getElementById('m-schneider').checked) multipliers++;
    if (document.getElementById('m-schneider-ang').checked) multipliers++;
    if (document.getElementById('m-schwarz').checked) multipliers++;
    if (document.getElementById('m-schwarz-ang').checked) multipliers++;
    if (document.getElementById('m-ouvert').checked) multipliers++;
    
    return baseValue * multipliers;
}

function updateGameValue() {
    const typeBtn = document.querySelector('.tbtn[data-g="type"].active');
    const type = typeBtn ? typeBtn.dataset.v : 'suit';
    const val = calculateGameValue();
    const resultBtn = document.querySelector('.tbtn[data-g="result"].active');
    const isWin = resultBtn ? resultBtn.dataset.v === 'win' : true;
    
    if (type === 'ramsch') {
        const eyes = parseInt(ramschEyes.value) || 0;
        if (gvNum) gvNum.textContent = eyes;
        if (gvScore) {
            gvScore.textContent = '-' + eyes;
            gvScore.className = 'gv-score lose';
        }
        return;
    }

    const change = isWin ? val : -(val * state.lossFactor);
    if (gvScore) {
        gvScore.textContent = (change > 0 ? '+' : '') + change;
        gvScore.className = 'gv-score ' + (change >= 0 ? 'win' : 'lose');
    }
}

function submitRound() {
    const declarerBtn = document.querySelector('.tbtn[data-g="declarer"].active');
    const typeBtn = document.querySelector('.tbtn[data-g="type"].active');
    const resultBtn = document.querySelector('.tbtn[data-g="result"].active');
    
    if (!declarerBtn || !typeBtn || !resultBtn) {
        alert('Bitte Alleinspieler, Spielart und Ergebnis auswählen.');
        return;
    }

    const val = calculateGameValue();
    const isWin = resultBtn.dataset.v === 'win';
    const declarerIdx = parseInt(declarerBtn.dataset.v);
    const type = typeBtn.dataset.v;
    
    let scoreChange = isWin ? val : -(val * state.lossFactor);
    let detail = '';

    if (type === 'ramsch') {
        const points = parseInt(ramschEyes.value);
        if (isNaN(points)) {
            alert('Bitte die Augen des Verlierers eingeben.');
            return;
        }
        scoreChange = -points;
        detail = 'Ramsch';
    } else if (type === 'null') {
        const nvarBtn = document.querySelector('.tbtn[data-g="nvar"].active');
        detail = nvarBtn ? nvarBtn.textContent : 'Null';
    } else {
        const suitBtn = document.querySelector('.tbtn[data-g="suit"].active');
        const suit = type === 'grand' ? 'Grand' : (suitBtn ? suitBtn.textContent : '?');
        const jtBtn = document.querySelector('.tbtn[data-g="jt"].active');
        const jacksText = (jtBtn ? jtBtn.textContent : '') + ' ' + document.getElementById('jacks-val').textContent;
        detail = `${suit}, ${jacksText}`;
    }

    const formData = {
        type,
        suit: type === 'suit' ? document.querySelector('.tbtn[data-g="suit"].active').dataset.v : (type === 'grand' ? 'grand' : null),
        nvar: type === 'null' ? document.querySelector('.tbtn[data-g="nvar"].active').dataset.v : null,
        jacks: parseInt(document.getElementById('jacks-val').textContent),
        jacksType: document.querySelector('.tbtn[data-g="jt"].active').dataset.v,
        mods: {
            hand: document.getElementById('m-hand').checked,
            schneider: document.getElementById('m-schneider').checked,
            schneiderAng: document.getElementById('m-schneider-ang').checked,
            schwarz: document.getElementById('m-schwarz').checked,
            schwarzAng: document.getElementById('m-schwarz-ang').checked,
            ouvert: document.getElementById('m-ouvert').checked,
        },
        ramschEyes: type === 'ramsch' ? parseInt(ramschEyes.value) : null,
        isWin: isWin
    };

    if (state.editingRoundIndex !== null) {
        // Update existing round
        const oldRound = state.history[state.editingRoundIndex];
        // Reverse old score
        state.players[oldRound.declarerIndex].score -= oldRound.scoreChange;
        
        // Apply new score
        state.players[declarerIdx].score += scoreChange;
        
        // Update history entry
        state.history[state.editingRoundIndex] = {
            ...oldRound,
            declarerIndex: declarerIdx,
            declarerName: state.players[declarerIdx].name,
            gameValue: type === 'ramsch' ? Math.abs(scoreChange) : val,
            result: isWin || type === 'ramsch' ? 'win' : 'lose',
            scoreChange: scoreChange,
            detail: detail,
            formData: formData
        };
        state.editingRoundIndex = null;
        saveState();
    } else {
        // Add new round
        state.players[declarerIdx].score += scoreChange;
        
        const roundDealer = state.dealerIndex;
        // Rotate dealer
        state.dealerIndex = (state.dealerIndex + 1) % state.players.length;
        
        state.history.unshift({
            round: state.currentRound++,
            dealerIndex: roundDealer,
            declarerIndex: declarerIdx,
            declarerName: state.players[declarerIdx].name,
            gameValue: type === 'ramsch' ? Math.abs(scoreChange) : val,
            result: isWin || type === 'ramsch' ? 'win' : 'lose',
            scoreChange: scoreChange,
            detail: detail,
            formData: formData
        });
    }
    
    roundForm.classList.remove('open');
    roundNumSpan.textContent = state.currentRound;
    
    saveState();
    
    renderScoreboard();
    renderHistory();
    resetForm();
}

function resetForm() {
    // Reset to defaults
    document.querySelectorAll('.tbtn[data-g="type"]').forEach(b => b.classList.remove('active'));
    document.querySelector('.tbtn[data-g="type"][data-v="suit"]').classList.add('active');
    updateFormVisibility('suit');
    
    document.querySelectorAll('.tbtn[data-g="result"]').forEach(b => b.classList.remove('active'));
    document.querySelector('.tbtn[data-g="result"][data-v="win"]').classList.add('active');
    
    document.querySelectorAll('#row-mods input').forEach(c => c.checked = false);
    document.getElementById('jacks-val').textContent = '1';
    if (ramschEyes) ramschEyes.value = '';
}

function renderScoreboard() {
    const n = state.players.length;
    const maxScore = Math.max(...state.players.map(pl => pl.score));
    const anyScore = state.players.some(pl => pl.score !== 0);
    scoreboard.classList.toggle('four', n === 4);
    scoreboard.innerHTML = '';

    state.players.forEach((p, i) => {
        const card = document.createElement('div');
        card.className = 'score-card has-role';
        if (p.score === maxScore && anyScore) card.classList.add('leader');
        if (i === state.dealerIndex) card.classList.add('dealer');

        const name = document.createElement('div');
        name.className = 'sc-name';
        name.textContent = p.name;
        const score = document.createElement('div');
        score.className = 'sc-score' + (p.score > 0 ? ' pos' : (p.score < 0 ? ' neg' : ''));
        score.textContent = p.score;
        card.append(name, score);

        // Roles, clockwise from the dealer:
        // 3 players: dealer (= Hinterhand) gibt, Vorhand hört, Mittelhand sagt
        // 4 players: dealer gibt und setzt aus, Vorhand hört, Mittelhand sagt, Hinterhand sagt weiter
        const pos = (i - state.dealerIndex + n) % n;
        let roleLabel, roleClass;
        if (pos === 0) {
            roleLabel = n === 4 ? '🎴 Setzt aus' : '🎴 Geben';
            roleClass = 'role-geben';
            if (n === 4) card.classList.add('sits-out');
        } else if (pos === 1) {
            roleLabel = '👂 Hören';
            roleClass = 'role-hoeren';
        } else if (pos === 2) {
            roleLabel = '🗣️ Sagen';
            roleClass = 'role-sagen';
        } else {
            roleLabel = '📣 Weitersagen';
            roleClass = 'role-weiter';
        }
        const badge = document.createElement('div');
        badge.className = `role-badge ${roleClass}`;
        badge.textContent = roleLabel;
        card.appendChild(badge);

        scoreboard.appendChild(card);
    });
}

function renderHistory() {
    if (state.history.length === 0) {
        historyList.innerHTML = '<div class="hist-empty">Noch keine Runden eingetragen</div>';
        return;
    }

    historyList.innerHTML = '';
    state.history.forEach((h, index) => {
        const item = document.createElement('div');
        item.className = 'hist-item';
        item.innerHTML = `
            <div class="hist-num">${h.round}</div>
            <div class="hist-main">
                <div class="hist-who">${h.declarerName}</div>
                <div class="hist-game">${h.detail}</div>
            </div>
            <div class="hist-right">
                <div class="hist-sw">${h.gameValue} Pkt.</div>
                <div class="hist-pts ${h.result}">${h.scoreChange > 0 ? '+' : ''}${h.scoreChange}</div>
            </div>
            <div class="hist-actions">
                <button class="btn-edit" onclick="editRound(${index})">✎</button>
                <button class="btn-delete" onclick="deleteRound(${index})">×</button>
            </div>
        `;
        historyList.appendChild(item);
    });
}

function deleteRound(index) {
    if (confirm('Runde wirklich löschen?')) {
        const h = state.history[index];
        state.players[h.declarerIndex].score -= h.scoreChange;
        state.history.splice(index, 1);
        
        saveState();
        
        // Note: We don't adjust currentRound or dealerIndex to keep history consistent
        renderScoreboard();
        renderHistory();
    }
}

function editRound(index) {
    const h = state.history[index];
    state.editingRoundIndex = index;
    
    // Set Title
    getEl('round-form-title').textContent = 'Runde ' + h.round + ' bearbeiten';
    confirmBtn.textContent = 'Speichern';
    
    // Fill form
    const fd = h.formData;
    
    // Declarer (rounds saved before 4-player support have no dealerIndex)
    renderDeclarerBtns(h.dealerIndex);
    document.querySelectorAll('.tbtn[data-g="declarer"]').forEach(b => {
        b.classList.toggle('active', parseInt(b.dataset.v) === h.declarerIndex);
    });
    
    // Type
    document.querySelectorAll('.tbtn[data-g="type"]').forEach(b => {
        b.classList.toggle('active', b.dataset.v === fd.type);
    });
    updateFormVisibility(fd.type);
    
    // Suit
    if (fd.suit && fd.type === 'suit') {
        document.querySelectorAll('.tbtn[data-g="suit"]').forEach(b => {
            b.classList.toggle('active', b.dataset.v === fd.suit);
        });
    }
    
    // Null variant
    if (fd.nvar && fd.type === 'null') {
        document.querySelectorAll('.tbtn[data-g="nvar"]').forEach(b => {
            b.classList.toggle('active', b.dataset.v === fd.nvar);
        });
    }
    
    // Jacks
    document.getElementById('jacks-val').textContent = fd.jacks;
    document.querySelectorAll('.tbtn[data-g="jt"]').forEach(b => {
        b.classList.toggle('active', b.dataset.v === fd.jacksType);
    });
    
    // Mods
    document.getElementById('m-hand').checked = fd.mods.hand;
    document.getElementById('m-schneider').checked = fd.mods.schneider;
    document.getElementById('m-schneider-ang').checked = fd.mods.schneiderAng;
    document.getElementById('m-schwarz').checked = fd.mods.schwarz;
    document.getElementById('m-schwarz-ang').checked = fd.mods.schwarzAng;
    document.getElementById('m-ouvert').checked = fd.mods.ouvert;
    
    // Ramsch
    if (ramschEyes && fd.ramschEyes !== null) {
        ramschEyes.value = fd.ramschEyes;
    }
    
    // Result
    document.querySelectorAll('.tbtn[data-g="result"]').forEach(b => {
        const isWinVal = b.dataset.v === 'win';
        b.classList.toggle('active', isWinVal === fd.isWin);
    });
    
    roundForm.classList.add('open');
    updateGameValue();
}

function resetGame() {
    if (confirm('Spiel wirklich zurücksetzen? Alle Daten gehen verloren.')) {
        localStorage.removeItem(STORAGE_KEY);
        state.players = [];
        state.history = [];
        state.currentRound = 1;
        state.dealerIndex = 0;
        state.ui.currentScreen = 'setup-screen';
        roundNumSpan.textContent = '1';
        setupScreen.classList.add('active');
        gameScreen.classList.remove('active');
        resetForm();
    }
}

document.addEventListener('DOMContentLoaded', init);
