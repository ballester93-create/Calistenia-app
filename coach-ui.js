const homeEquipment = Object.freeze([
  'Banqueta', 'Barra', 'Chaleco', 'Cinturón', 'Elástico de 20 kg', 'Elástico de 30 kg',
  'Escalón', 'Fitball', 'Kettlebell', 'Mancuerna', 'Paralelas'
]);
let prescription, plannedSession, sessionTitle, folder, selectedRoutine = null, archiveQueue = Promise.resolve();

function personalGoal(value) {
  return Coach.settings(value,E,homeEquipment);
}

function activeGoal() {
  return account ? personalGoal(localRead(accountKey('goal'),null)) : null;
}

function savedTests() {
  return localRead(accountKey('tests'),[]);
}

function nextPrescription() {
  const goal = activeGoal();
  const imported = localRead(accountKey('agentPlan'),null);
  if (goal && selectedRoutine === null && imported?.goal === JSON.stringify(goal)) {
    const plan = Coach.agentPlan(imported.plan,goal,E);
    if (plan) return plan;
  }
  return goal ? Coach.build(goal,E,H,profile,P,selectedRoutine) : {
    idx, blocks:routine(), minutes:30, rounds:3, rest:null, reason:''
  };
}

function changeRoutine(value) {
  const choice = value === '' ? null : Number(value);
  if (choice !== null && (!Number.isInteger(choice) || choice < 0 || choice >= P.length)) return;
  if (activeGoal()) selectedRoutine = choice;
  else if (choice !== null) idx = choice;
  home();
}

function goalScreen() {
  phase = 'goal';
  const current = activeGoal();
  const options = Object.entries(Coach.labels).map(([id,label]) => '<option value="' + id + '">' + label + '</option>').join('');
  const checks = (values, name, checked) => values.map(([key,label]) =>
    '<label><input type="checkbox" name="' + name + '" value="' + safe(key) + '"'
    + (checked?.includes(key) ? ' checked' : '') + '> ' + safe(label) + '</label>').join('');
  A.innerHTML = head() + '<h2>Mi objetivo</h2><form id="goalForm" class="coach-form">'
    + '<label>¿Qué quieres conseguir?<input name="goal" maxlength="180" required placeholder="Hacer 10 dominadas seguidas"></label>'
    + '<label>Prioridad<select name="type">' + options + '</select></label>'
    + '<label>Quiero<select name="mode"><option value="improve">Mejorar</option><option value="maintain">Mantener mi nivel</option></select></label>'
    + '<label>Ejercicio de referencia<select name="exercise"></select></label>'
    + '<label><span id="baselineLabel">Marca actual</span><input name="baseline" type="number" step="any" min="0.1" max="7200"></label>'
    + '<label id="targetField"><span id="targetLabel">Meta</span><input name="target" type="number" step="any" min="0.1" max="7200"></label>'
    + '<label>Fecha objetivo (opcional)<input name="deadline" type="date"></label>'
    + '<label>Prioridad secundaria<select name="secondary"><option value="">Ninguna</option>' + options + '</select></label>'
    + '<label>Tiempo por sesión<select name="minutes"><option>15</option><option>20</option><option>25</option><option selected>30</option></select></label>'
    + '<details><summary>Material disponible</summary><ul>' + homeEquipment.map(item => '<li>' + safe(item) + '</li>').join('') + '</ul></details>'
    + '<details><summary>Ejercicios a evitar</summary><fieldset aria-label="Ejercicios a evitar">'
    + checks(Object.entries(E).map(([k,e]) => [k,e[0]]),'avoid',current?.avoid) + '</fieldset></details>'
    + '<button class="primary">Guardar</button><button type="button" onclick="home()">Volver</button></form>';
  const form = document.getElementById('goalForm');
  const f = form.elements;
  for (const key of ['goal','type','mode','deadline','baseline','target','secondary','minutes']) {
    if (current && current[key] != null) f[key].value = current[key];
  }
  function updateExercises() {
    f.exercise.innerHTML = Coach.groups[f.type.value].map(k => '<option value="' + k + '">' + E[k][0] + '</option>').join('');
    if (f.type.value === current?.type) f.exercise.value = current.exercise;
    updateUnits();
  }
  function updateUnits() {
    const unit = f.type.value === 'strength' ? 'kg en una serie comparable' : timed.has(f.exercise.value) ? 'segundos' : 'repeticiones';
    document.getElementById('baselineLabel').textContent = 'Marca actual (' + unit + ', opcional)';
    document.getElementById('targetLabel').textContent = 'Meta (' + unit + ', opcional)';
    document.getElementById('targetField').hidden = f.mode.value === 'maintain';
  }
  f.type.onchange = updateExercises;
  f.exercise.onchange = f.mode.onchange = updateUnits;
  updateExercises();
  form.onsubmit = event => {
    event.preventDefault();
    const data = new FormData(form);
    const goal = personalGoal({...Object.fromEntries(data),avoid:data.getAll('avoid')});
    if (!goal?.goal || !localWrite(accountKey('goal'),goal)) return alert('No se pudo guardar el objetivo.');
    const tests = savedTests();
    if (goal.baseline && (current?.baseline !== goal.baseline || current.exercise !== goal.exercise || current.type !== goal.type)) {
      tests.push({date:Coach.date(Date.now()),exercise:goal.exercise,type:goal.type,value:goal.baseline});
      localWrite(accountKey('tests'),tests);
    }
    selectedRoutine = null;
    home();
    queueArchive();
  };
}

function feedbackForm() {
  return '<form id="feedbackForm" class="coach-form">'
    + '<label>Esfuerzo<select name="rating"><option value="adecuada">Adecuado</option><option value="fácil">Fácil</option><option value="exigente">Exigente</option></select></label>'
    + '<label>Comentarios<textarea name="notes" maxlength="1000" rows="3"></textarea></label>'
    + '<button class="primary">Guardar</button><button type="button" onclick="discardTraining()">Descartar</button></form>';
}

function saveFeedback(event) {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const complete = rec.length === plan.flat().length * prescription.rounds;
  const completion = complete ? 'complete' : sessionSeconds >= prescription.minutes * 60 ? 'time' : 'other';
  commit(data.get('rating'),{completion,notes:String(data.get('notes') || '').trim()});
}

function discardTraining() {
  if (plannedSession) {
    plannedSession = {...plannedSession,pending:false,cancelled:true};
    queueArchive();
  }
  plannedSession = null;
  localWrite(accountKey('planned'),null);
  home();
}

function archivePayload() {
  return Coach.files(activeGoal(),profile,H,plannedSession,nextPrescription(),savedTests(),homeEquipment);
}

async function writeArchive(directory, entries) {
  for (const [path, value] of Object.entries(entries)) {
    const parts = path.split('/');
    const dest = parts.length === 2 ? await directory.getDirectoryHandle(parts[0],{create:true}) : directory;
    const file = await dest.getFileHandle(parts.at(-1),{create:true});
    let data = value;
    if (parts.length === 2) {
      const before = await (await file.getFile()).text();
      const previous = before ? JSON.parse(before) : {};
      if (before && !Array.isArray(previous.sessions)) throw Error('Formato de sesión incompatible');
      const merged = new Map((previous.sessions || []).map(s => [s.id,s]));
      for (const session of value.sessions) {
        const old = merged.get(session.id);
        if (old?.status !== 'recorded' || session.status === 'recorded') merged.set(session.id,session);
      }
      data = {...value,sessions:[...merged.values()]};
    }
    const stream = await file.createWritable();
    try {
      await stream.write(JSON.stringify(data,null,2) + '\n');
      await stream.close();
    } catch (error) {
      await stream.abort().catch(() => {});
      throw error;
    }
  }
}

function queueArchive() {
  if (!account || !folder || folder.owner !== account.user.id) return;
  const directory = folder.directory;
  const snapshot = archivePayload();
  archiveQueue = archiveQueue.catch(() => {}).then(() => writeArchive(directory,snapshot));
  archiveQueue.catch(() => {
    const status = document.getElementById('archiveStatus');
    if (status) status.textContent = 'No se pudieron actualizar los archivos. Vuelve a seleccionar la carpeta.';
  });
  return archiveQueue;
}

async function linkFolder() {
  if (!window.showDirectoryPicker) return;
  const owner = account.user.id;
  try {
    const base = await window.showDirectoryPicker({mode:'readwrite'});
    if (account?.user.id !== owner) return;
    const directory = await base.getDirectoryHandle('calistenia-' + owner,{create:true});
    if (account?.user.id !== owner) return;
    folder = {owner,directory};
    await queueArchive();
    const status = document.getElementById('archiveStatus');
    if (status) status.textContent = 'Carpeta vinculada y archivos actualizados.';
  } catch (error) {
    if (error.name !== 'AbortError') alert('No se pudieron guardar los archivos en esa carpeta.');
  }
}

function filesScreen() {
  phase = 'files';
  const files = archivePayload();
  const canLink = typeof window.showDirectoryPicker === 'function';
  A.innerHTML = head() + '<h2>Archivos del entrenador</h2>'
    + '<p>Historial de sesiones en Supabase. Los YAML son copias locales.</p>'
    + (canLink ? '<button onclick="linkFolder()">Vincular carpeta local</button>' : '') + '<p id="archiveStatus" role="status">'
    + (folder?.owner === account.user.id ? 'Carpeta vinculada durante esta visita.' : '') + '</p>'
    + '<label>Descargar archivo <select id="coachFile">' + Object.keys(files).sort().map(path =>
      '<option>' + safe(path) + '</option>').join('') + '</select></label>'
    + '<button onclick="downloadCoachFile()">Descargar</button>'
    + '<section><h3>Propuesta de un agente</h3><label>Importar propuesta <input class="login-input" id="agentPlanFile" type="file" accept=".json,.yaml,.yml"></label>'
    + '<p id="agentPlanStatus" role="status"></p></section><button onclick="home()">Volver</button>';
  document.getElementById('agentPlanFile').onchange = importAgentPlan;
}

async function importAgentPlan(event) {
  const file = event.currentTarget.files[0];
  if (!file) return;
  const owner = account.user.id;
  const status = document.getElementById('agentPlanStatus');
  try {
    if (file.size > 20000) throw Error('Archivo demasiado grande');
    const data = JSON.parse(await file.text());
    if (account?.user.id !== owner) return;
    const goal = activeGoal();
    if (!Coach.agentPlan(data,goal,E)) {
      status.textContent = 'La propuesta no encaja con tu objetivo, tiempo, material o ejercicios permitidos.';
      return;
    }
    if (!localWrite(accountKey('agentPlan'),{goal:JSON.stringify(goal),plan:data})) throw Error('Guardado no disponible');
    status.textContent = 'Propuesta guardada. Puedes verla en Tu próxima sesión.';
    queueArchive();
  } catch {
    status.textContent = 'No se pudo importar. Usa un archivo con el formato de propuesta indicado en el README.';
  }
}

function downloadCoachFile() {
  const path = document.getElementById('coachFile').value;
  const value = archivePayload()[path];
  if (!value) return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(value,null,2) + '\n'],{type:'text/plain;charset=utf-8'}));
  const anchor = Object.assign(document.createElement('a'),{href:url,download:path.split('/').at(-1)});
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
}
