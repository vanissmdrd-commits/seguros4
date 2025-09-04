
const $ = sel => document.querySelector(sel);
const $$ = sel => Array.from(document.querySelectorAll(sel));

const STORAGE_KEY = "polizas_v2";
const SETTINGS_KEY = "ajustes_v2";

function loadSettings(){
  const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
  $("#notifyEmail").value = s.email || "";
  $("#leadDays").value = s.leadDays ?? 45;
  document.body.className = s.theme || "light";
  if(s.accent) $("#accentPicker").value = s.accent;
  setAccent(s.accent || "#2563eb");
}
function saveSettings(){
  const s = {
    email: $("#notifyEmail").value.trim(),
    leadDays: parseInt($("#leadDays").value,10) || 45,
    theme: document.body.className,
    accent: $("#accentPicker").value
  };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  setAccent(s.accent);
  return s;
}
function setAccent(hex){
  document.documentElement.style.setProperty("--accent", hex);
}

function loadData(){
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }
  catch{ return []; }
}
function saveData(rows){ localStorage.setItem(STORAGE_KEY, JSON.stringify(rows)); }

function periodicidadToMonths(p){ return p==="semestral" ? 6 : 12; }
function parseDate(str){ return str ? new Date(str+"T00:00:00") : null; }
function fmt(d){ const pad = n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; }
function addMonths(d,m){ d=new Date(d); d.setMonth(d.getMonth()+m); return d; }
function daysBetween(a,b){ return Math.round((b-a)/86400000); }

function computeRenewal(fechaEfecto, periodicidad){
  const months = periodicidadToMonths(periodicidad);
  const now = new Date();
  let r = addMonths(fechaEfecto, months);
  while(r < now){ r = addMonths(r, months); }
  return r;
}

function renderTable(){
  const rows = loadData();
  const term = ($("#search").value || "").toLowerCase();
  const tb = $("#policiesTable tbody");
  tb.innerHTML = "";
  const settings = saveSettings();
  const leadDays = settings.leadDays || 45;

  rows
    .filter(r => JSON.stringify(r).toLowerCase().includes(term))
    .forEach((r, idx) => {
      const fe = parseDate(r.fecha_efecto);
      const nextRen = computeRenewal(fe, r.periodicidad);
      const daysLeft = daysBetween(new Date(), nextRen);
      const status = daysLeft <= leadDays ? "⚠️ Próximo" : "✅ Ok";
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${r.compania}</td>
        <td>${r.poliza}</td>
        <td>${r.fecha_efecto}</td>
        <td>${r.matricula}</td>
        <td>${r.riesgo}</td>
        <td>${r.modelo}</td>
        <td>${r.periodicidad}</td>
        <td>${fmt(nextRen)}</td>
        <td><span class="status-pill">${status} (${daysLeft}d)</span></td>
        <td>
          <button data-edit="${idx}" title="Editar">✏️</button>
          <button data-del="${idx}" title="Borrar">🗑️</button>
        </td>
      `;
      tb.appendChild(tr);
    });
}

function upsertFromForm(ev){
  ev?.preventDefault();
  const form = $("#policyForm");
  const data = Object.fromEntries(new FormData(form).entries());
  const rows = loadData();
  const editIndex = form.dataset.editIndex ? parseInt(form.dataset.editIndex,10) : -1;
  if(editIndex >=0){ rows[editIndex] = data; } else { rows.push(data); }
  saveData(rows);

  // Además, enviar a Netlify Forms (si el sitio tiene Forms habilitado)
  try{
    const settings = saveSettings();
    data.email_global = settings.email || "";
    data.lead_days = settings.leadDays || 45;
    fetch("/", {
      method: "POST",
      headers: {"Content-Type":"application/x-www-form-urlencoded"},
      body: new URLSearchParams(data).toString()
    }).catch(()=>{});
  }catch(e){}

  form.reset();
  form.dataset.editIndex = "";
  renderTable();
  toast("Póliza guardada");
}

function handleTableClick(e){
  const edit = e.target.getAttribute("data-edit");
  const del = e.target.getAttribute("data-del");
  if(edit){
    const idx = parseInt(edit,10);
    const row = loadData()[idx];
    $("#compania").value = row.compania;
    $("#poliza").value = row.poliza;
    $("#fecha_efecto").value = row.fecha_efecto;
    $("#matricula").value = row.matricula;
    $("#riesgo").value = row.riesgo;
    $("#modelo").value = row.modelo;
    $("#periodicidad").value = row.periodicidad;
    $("#email_aviso").value = row.email_aviso || "";
    $("#policyForm").dataset.editIndex = idx;
  }
  if(del){
    const idx = parseInt(del,10);
    const rows = loadData();
    rows.splice(idx,1);
    saveData(rows);
    renderTable();
    toast("Póliza eliminada");
  }
}

function toast(msg){
  const d = $("#toast"); d.querySelector("p").textContent = msg; d.showModal();
}

$("#themeBtn").addEventListener("click", () => {
  document.body.className = document.body.className === "dark" ? "light" : "dark";
  saveSettings();
});
$("#accentPicker").addEventListener("input", saveSettings);
$("#printBtn").addEventListener("click", () => window.print());
$("#exportBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify({settings: JSON.parse(localStorage.getItem(SETTINGS_KEY)||"{}"), data: loadData()}, null, 2)], {type:"application/json"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "polizas.json"; a.click();
  URL.revokeObjectURL(url);
});
$("#importInput").addEventListener("change", async (e)=>{
  const file = e.target.files[0]; if(!file) return;
  const text = await file.text();
  try{
    const parsed = JSON.parse(text);
    if(parsed.settings) localStorage.setItem(SETTINGS_KEY, JSON.stringify(parsed.settings));
    if(parsed.data) localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed.data));
    loadSettings(); renderTable();
    toast("Datos importados");
  }catch(err){ alert("Archivo inválido"); }
});

$("#policyForm").addEventListener("submit", upsertFromForm);
$("#clearBtn").addEventListener("click", () => { $("#policyForm").reset(); $("#policyForm").dataset.editIndex=""; });
$("#policiesTable").addEventListener("click", handleTableClick);
$("#search").addEventListener("input", renderTable);
$("#notifyEmail").addEventListener("input", saveSettings);
$("#leadDays").addEventListener("change", saveSettings);

async function testEmail(){
  const s = saveSettings();
  if(!s.email){ toast("Pon un email en Configuración"); return; }
  try{
    const resp = await fetch("/.netlify/functions/testEmail", {
      method: "POST",
      headers: { "Content-Type":"application/json" },
      body: JSON.stringify({ to: s.email })
    });
    if(resp.ok){
      const j = await resp.json();
      toast(j.message || "Email de prueba enviado");
    }else{
      const txt = await resp.text();
      toast("No se pudo enviar (¿estás en Netlify Drop?). " + txt.slice(0,140));
    }
  }catch(e){
    toast("Fallo de red o función no disponible (Drop).");
  }
}
$("#testMailBtn").addEventListener("click", testEmail);

// Init
loadSettings();
renderTable();
