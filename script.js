// Rehab Tracker logic (localStorage only)
// Diego: host this on GitHub Pages. No backend needed.

const DAYS = ["Lunedì","Martedì","Mercoledì","Giovedì","Venerdì","Sabato","Domenica"];
const DEFAULTS = {
  restSec: 30,
  durSec: 40,
  routine: {
    // Definizione fasi per intervalli di settimane
    // Ogni esercizio: { name, desc, durationSec }
    "1-4": [
      {name:"Curl-up modificato", desc:"Stabilizzazione in neutro. Evita flessione lombare marcata.", durationSec:40},
      {name:"Bird-dog", desc:"Alterna lato dx/sx, controllo del bacino.", durationSec:40},
      {name:"Side-plank (ginocchio piegato)", desc:"Tieni la neutra, evita compensi.", durationSec:30},
      {name:"Stretch ischiocrurali (cinghia)", desc:"Dolce, senza rimbalzi.", durationSec:30},
      {name:"Respirazione diaframmatica + bracing", desc:"Respiri lenti e controllo addominale.", durationSec:40}
    ],
    "5-8": [
      {name:"Big Three (progressione)", desc:"Ripeti i 3 con tempi maggiori.", durationSec:50},
      {name:"Glute bridge", desc:"Spingi coi glutei, non con la schiena.", durationSec:40},
      {name:"Farmer-carry", desc:"2 bottiglie/1L per lato, passi controllati.", durationSec:40},
      {name:"Squat su box alto", desc:"Controllo anca, ginocchia in linea.", durationSec:35},
      {name:"Mobilità anche/torace", desc:"Sequenza fluida, senza dolore.", durationSec:30}
    ],
    "9-12": [
      {name:"Bird-dog con elastico", desc:"Stabilità anti-rotazione.", durationSec:45},
      {name:"Side-plank gamba estesa", desc:"Mantieni colonna neutra.", durationSec:35},
      {name:"Dead-bug con elastico", desc:"Controllo core in anti-estensione.", durationSec:40},
      {name:"Squat a box più basso", desc:"Progressione carico controllato.", durationSec:40},
      {name:"Farmer-carry lungo", desc:"10–15m, ritorno; respira.", durationSec:45}
    ]
  }
};

// State
let state = {
  week: 1,
  dayIndex: new Date().getDay() === 0 ? 6 : new Date().getDay()-1, // 0=Mon..6=Sun
  currentIdx: 0,
  inRest: false,
  timer: null,
  remaining: 0,
  routineCache: null
};

// Elements
const weekSel = document.getElementById("weekSelect");
const daySel = document.getElementById("daySelect");
const newDayBtn = document.getElementById("newDayBtn");

const painPre = document.getElementById("painPre");
const painPreVal = document.getElementById("painPreVal");
const painPost = document.getElementById("painPost");
const painPostVal = document.getElementById("painPostVal");
const postPainBlock = document.getElementById("postPainBlock");

const exerciseName = document.getElementById("exerciseName");
const exerciseDesc = document.getElementById("exerciseDesc");
const timerDisplay = document.getElementById("timerDisplay");
const phaseBadge = document.getElementById("phaseBadge");
const restBadge = document.getElementById("restBadge");
const restSecSpan = document.getElementById("restSec");

const startBtn = document.getElementById("startBtn");
const pauseBtn = document.getElementById("pauseBtn");
const resetBtn = document.getElementById("resetBtn");
const markDoneBtn = document.getElementById("markDoneBtn");
const nextBtn = document.getElementById("nextBtn");
const skipRestBtn = document.getElementById("skipRestBtn");
const noteText = document.getElementById("noteText");
const saveDayBtn = document.getElementById("saveDayBtn");

const weekTableBody = document.querySelector("#weekTable tbody");
const exportBtn = document.getElementById("exportBtn");
const importFile = document.getElementById("importFile");
const resetWeekBtn = document.getElementById("resetWeekBtn");
const printBtn = document.getElementById("printBtn");
const statusMsg = document.getElementById("statusMsg");

const restInput = document.getElementById("restInput");
const durInput = document.getElementById("durInput");
const routineJson = document.getElementById("routineJson");
const applyRoutineBtn = document.getElementById("applyRoutineBtn");
const restoreRoutineBtn = document.getElementById("restoreRoutineBtn");

// Helpers
const key = ()=>"rehabTracker:data";
const loadData = () => JSON.parse(localStorage.getItem(key())||"{}");
const saveData = (d)=> localStorage.setItem(key(), JSON.stringify(d));

function weekKey(week){ return `w${week}`; }
function dayKey(idx){ return `d${idx}`; }

function getPhaseForWeek(week){
  if (week >=1 && week <=4) return "1-4";
  if (week <=8) return "5-8";
  return "9-12";
}

function getRoutine(){
  // Prefer user-overrides in localStorage
  const cfg = JSON.parse(localStorage.getItem("rehabTracker:cfg")||"{}");
  const restSec = Number(cfg.restSec ?? DEFAULTS.restSec);
  const durSec = Number(cfg.durSec ?? DEFAULTS.durSec);
  const routine = cfg.routine ?? DEFAULTS.routine;
  return {restSec, durSec, routine};
}

function setCfg(cfg){
  localStorage.setItem("rehabTracker:cfg", JSON.stringify(cfg));
}

function prettyTime(sec){
  const m = Math.floor(sec/60).toString().padStart(2,"0");
  const s = Math.floor(sec%60).toString().padStart(2,"0");
  return `${m}:${s}`;
}

function showStatus(msg){
  statusMsg.textContent = msg;
  setTimeout(()=>{ statusMsg.textContent = ""; }, 3500);
}

function initSelectors(){
  weekSel.innerHTML = "";
  for (let w=1; w<=12; w++){
    const opt = document.createElement("option");
    opt.value = w; opt.textContent = `Settimana ${w}`;
    weekSel.appendChild(opt);
  }
  // default to 1
  weekSel.value = state.week;
  daySel.innerHTML = "";
  DAYS.forEach((d,i)=>{
    const opt = document.createElement("option");
    opt.value = i; opt.textContent = d;
    daySel.appendChild(opt);
  });
  daySel.value = state.dayIndex;
}

function renderTable(){
  const data = loadData();
  const wk = data[weekKey(state.week)] || {};
  weekTableBody.innerHTML = "";
  for (let i=0;i<7;i++){
    const d = wk[dayKey(i)] || {};
    const tr = document.createElement("tr");
    const done = d.entries ? (d.entries.every(e=>e.done) ? "✅" : (d.entries.some(e=>e.done)?"🟡":"—")) : "—";
    tr.innerHTML = `
      <td>${DAYS[i]}</td>
      <td>${done}</td>
      <td>${d.painPre ?? ""}</td>
      <td>${d.painPost ?? ""}</td>
      <td>${(d.notes ?? "").slice(0,60)}</td>
    `;
    weekTableBody.appendChild(tr);
  }
}

function loadRoutineIntoSettings(){
  const cfg = getRoutine();
  restInput.value = cfg.restSec;
  durInput.value = cfg.durSec;
  routineJson.value = JSON.stringify(cfg.routine, null, 2);
}

function getTodayEntry(create=false){
  const data = loadData();
  const wkKey = weekKey(state.week);
  data[wkKey] = data[wkKey] || {};
  const dKey = dayKey(state.dayIndex);
  if (!data[wkKey][dKey] && create){
    const phase = getPhaseForWeek(state.week);
    const {routine, durSec} = getRoutine();
    const today = (routine[phase] || []).map(ex=>({name:ex.name, desc:ex.desc, durationSec:ex.durationSec || durSec, done:false}));
    data[wkKey][dKey] = {entries: today, date: new Date().toISOString()};
    saveData(data);
  }
  return loadData()[wkKey]?.[dKey] || null;
}

function updateTodayEntry(patch){
  const data = loadData();
  const wkKey = weekKey(state.week);
  const dKey = dayKey(state.dayIndex);
  if (!data[wkKey] || !data[wkKey][dKey]) return;
  data[wkKey][dKey] = {...data[wkKey][dKey], ...patch};
  saveData(data);
  renderTable();
}

function setExerciseView(){
  const entry = getTodayEntry(false);
  const cfg = getRoutine();
  restSecSpan.textContent = cfg.restSec;
  const phase = getPhaseForWeek(state.week);
  phaseBadge.textContent = `Fase ${phase}`;
  if (!entry || !entry.entries || entry.entries.length===0){
    exerciseName.textContent = "—";
    exerciseDesc.textContent = "Premi “Nuova sessione” per preparare la giornata.";
    timerDisplay.textContent = "00:00";
    return;
  }
  const ex = entry.entries[state.currentIdx];
  exerciseName.textContent = ex.name + (ex.done ? " ✅" : "");
  exerciseDesc.textContent = ex.desc;
  timerDisplay.textContent = prettyTime(ex.durationSec);
  state.remaining = ex.durationSec;
}

function startTimer(){
  if (state.timer) return;
  state.timer = setInterval(()=>{
    if (state.remaining>0){
      state.remaining -= 1;
      timerDisplay.textContent = prettyTime(state.remaining);
    } else {
      clearInterval(state.timer);
      state.timer = null;
      timerDisplay.textContent = "FINE";
      if (!state.inRest){
        showStatus("Tempo esercizio terminato. Premi “Segna completato” oppure “Prossimo esercizio”");
      } else {
        showStatus("Recupero terminato. Prossimo esercizio!");
      }
    }
  }, 1000);
}

function pauseTimer(){
  if (state.timer){
    clearInterval(state.timer);
    state.timer = null;
  }
}

function resetTimer(){
  pauseTimer();
  const entry = getTodayEntry(false);
  if (!entry) return;
  const ex = entry.entries[state.currentIdx];
  state.remaining = state.inRest ? getRoutine().restSec : ex.durationSec;
  timerDisplay.textContent = prettyTime(state.remaining);
}

function gotoNextExercise(){
  const entry = getTodayEntry(false);
  if (!entry) return;
  if (state.currentIdx < entry.entries.length - 1){
    state.currentIdx += 1;
    state.inRest = false;
    pauseTimer();
    setExerciseView();
  } else {
    // Fine sessione
    state.inRest = false;
    pauseTimer();
    postPainBlock.classList.remove("hidden");
    showStatus("Sessione completata: inserisci dolore post e note, poi Salva.");
  }
}

function startRest(){
  state.inRest = true;
  state.remaining = getRoutine().restSec;
  timerDisplay.textContent = prettyTime(state.remaining);
  startTimer();
}

function skipRest(){
  state.inRest = false;
  gotoNextExercise();
}

function init(){
  // Selectors
  initSelectors();
  renderTable();
  loadRoutineIntoSettings();
  setExerciseView();

  // Events
  weekSel.addEventListener("change", ()=>{
    state.week = Number(weekSel.value);
    renderTable();
    setExerciseView();
  });
  daySel.addEventListener("change", ()=>{
    state.dayIndex = Number(daySel.value);
    renderTable();
    setExerciseView();
  });

  newDayBtn.addEventListener("click", ()=>{
    state.currentIdx = 0; state.inRest = false;
    const entry = getTodayEntry(true);
    postPainBlock.classList.add("hidden");
    painPre.value = entry?.painPre ?? 0; painPreVal.textContent = painPre.value;
    noteText.value = entry?.notes ?? "";
    setExerciseView();
    showStatus("Sessione preparata. Imposta il dolore pre e avvia il primo esercizio.");
  });

  painPre.addEventListener("input", ()=>{
    painPreVal.textContent = painPre.value;
    updateTodayEntry({painPre:Number(painPre.value)});
  });
  painPost.addEventListener("input", ()=>{
    painPostVal.textContent = painPost.value;
  });

  startBtn.addEventListener("click", ()=>{
    // if in rest => continue rest; else start exercise time
    const entry = getTodayEntry(false);
    if (!entry){ showStatus("Crea prima una nuova sessione."); return; }
    if (!state.inRest && state.remaining===0){
      state.remaining = entry.entries[state.currentIdx].durationSec;
    }
    startTimer();
  });
  pauseBtn.addEventListener("click", pauseTimer);
  resetBtn.addEventListener("click", resetTimer);

  markDoneBtn.addEventListener("click", ()=>{
    const entry = getTodayEntry(false);
    if (!entry){ showStatus("Crea prima una nuova sessione."); return; }
    pauseTimer();
    entry.entries[state.currentIdx].done = true;
    updateTodayEntry({entries: entry.entries});
    // Avvia recupero se non era già in recupero e non è l'ultimo esercizio
    if (state.currentIdx < entry.entries.length - 1){
      state.inRest = true;
      state.remaining = getRoutine().restSec;
      timerDisplay.textContent = prettyTime(state.remaining);
      startTimer();
    } else {
      // Fine esercizi
      state.inRest = false;
      postPainBlock.classList.remove("hidden");
      showStatus("Esercizi completati. Inserisci dolore post e note, poi Salva.");
    }
    setExerciseView();
  });

  nextBtn.addEventListener("click", ()=>{
    if (state.inRest){ skipRest(); return; }
    gotoNextExercise();
  });

  skipRestBtn.addEventListener("click", skipRest);

  saveDayBtn.addEventListener("click", ()=>{
    updateTodayEntry({painPost:Number(painPost.value), notes: noteText.value});
    showStatus("Giornata salvata ✅");
    renderTable();
  });

  exportBtn.addEventListener("click", ()=>{
    const data = loadData();
    const blob = new Blob([JSON.stringify(data,null,2)], {type:"application/json"});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "rehab-tracker-export.json"; a.click();
    URL.revokeObjectURL(url);
  });

  importFile.addEventListener("change", (e)=>{
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try{
        const obj = JSON.parse(reader.result);
        localStorage.setItem(key(), JSON.stringify(obj));
        renderTable();
        showStatus("Dati importati ✅");
      }catch(err){
        showStatus("Import fallito: JSON non valido.");
      }
    };
    reader.readAsText(file);
  });

  resetWeekBtn.addEventListener("click", ()=>{
    const data = loadData();
    delete data[weekKey(state.week)];
    saveData(data);
    renderTable();
    setExerciseView();
    showStatus(`Settimana ${state.week} resettata.`);
  });

  printBtn.addEventListener("click", ()=>{
    window.print();
  });

  // Settings
  applyRoutineBtn.addEventListener("click", ()=>{
    try{
      const r = JSON.parse(routineJson.value);
      const cfg = {restSec:Number(restInput.value), durSec:Number(durInput.value), routine:r};
      setCfg(cfg);
      showStatus("Impostazioni routine salvate.");
      setExerciseView();
    }catch(err){
      showStatus("JSON routine non valido.");
    }
  });
  restoreRoutineBtn.addEventListener("click", ()=>{
    setCfg({restSec:DEFAULTS.restSec, durSec:DEFAULTS.durSec, routine:DEFAULTS.routine});
    loadRoutineIntoSettings();
    showStatus("Routine ripristinata.");
    setExerciseView();
  });

  // Display initial slider values
  painPreVal.textContent = painPre.value;
  painPostVal.textContent = painPost.value;
}

document.addEventListener("DOMContentLoaded", init);
