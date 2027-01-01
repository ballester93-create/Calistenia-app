let prescription, plannedSession, sessionTitle, selectedRoutine = null;

function trainingConfig() {
  return account ? localRead(accountKey('trainingConfig'),{minutes:30,inventory:[]}) : {minutes:30,inventory:[]};
}

function personalGoal(value) {
  return Coach.settings(value,E,trainingConfig());
}

function activeGoal() {
  return account ? personalGoal(localRead(accountKey('coachPrefs'),null)?.goal ?? localRead(accountKey('goal'),null)) : null;
}

function savedTests() {
  return localRead(accountKey('coachPrefs'),null)?.tests ?? localRead(accountKey('tests'),[]);
}

function saveCoachGoal(goal,tests) {
  return localWrite(accountKey('coachPrefs'),{goal,tests,revision:crypto.randomUUID(),dirty:true});
}

function isTrainingDay(goal, day) {
  return goal.days.includes(new Date(day+'T00:00:00Z').getUTCDay());
}

function lastTrainingDay(before) {
  for (let i=H.length-1;i>=0;i--) {
    const session = H[i];
    if (!session.records.some(record=>record?.reps>0)) continue;
    const day = Coach.trainingDate(session.planned?.started ?? session.date);
    if (day < before) return day;
  }
  return '';
}

function scheduledPlan(day = Coach.trainingDate()) {
  const prefs = localRead(accountKey('coachPrefs'),null);
  if (!prefs?.revision || prefs.dirty) return null;
  const goal = activeGoal();
  if (!goal) return null;
  if (!isTrainingDay(goal,day)) {
    return {kind:'rest',goal,blocks:[],minutes:0,reason:'Día de descanso según tus días de entrenamiento.'};
  }
  const rows = localRead(accountKey('dailyPlans'),[]).filter(p=>p.goal_revision===prefs.revision);
  const current = Coach.agentPlan(rows.find(p=>p.session_date===day)?.proposal,goal,E);
  if (current?.kind==='rest') return {...current,scheduled:day};

  const last = lastTrainingDay(day);
  const pending = rows.filter(p=>p.session_date>last && p.session_date<day
    && p.proposal?.kind==='work' && isTrainingDay(goal,p.session_date))
    .sort((a,b)=>a.session_date.localeCompare(b.session_date));
  for (const row of pending) {
    const plan = Coach.agentPlan(row.proposal,goal,E);
    if (plan) return {...plan,scheduled:day};
  }
  return current ? {...current,scheduled:day} : null;
}

async function syncCoachCloud(jwt,uid) {
  const key = accountKey('coachPrefs');
  const planKey = accountKey('dailyPlans');
  const configKey = accountKey('trainingConfig');
  const sent = localRead(key,null);
  const legacy = activeGoal();
  const legacyTests = savedTests();
  const path = '/rest/v1/c30_coach_settings';
  const fetchSettings = async () => (await request(path+'?select=revision,goal,tests&user_id=eq.'+encodeURIComponent(uid),{},jwt))[0];
  try {
    const [config] = await request('/rest/v1/c30_training_config?select=minutes,inventory,blocked_variants&user_id=eq.'
      +encodeURIComponent(uid),{},jwt);
    if (account?.user.id !== uid) return false;
    if (config) localWrite(configKey,config);
    let remote;
    if (sent?.dirty) {
      const {revision,goal,tests} = sent;
      await request(path+'?on_conflict=user_id',{method:'POST',
        headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({user_id:uid,revision,goal,tests})},jwt);
      remote = {revision,goal,tests};
    } else {
      remote = await fetchSettings();
      if (!remote && legacy) {
        await request(path+'?on_conflict=user_id',{method:'POST',
          headers:{Prefer:'resolution=ignore-duplicates,return=minimal'},
          body:JSON.stringify({user_id:uid,revision:crypto.randomUUID(),goal:legacy,tests:legacyTests})},jwt);
        remote = await fetchSettings();
      }
    }
    if (account?.user.id !== uid || localRead(key,null)?.revision !== sent?.revision) return false;
    if (remote) {
      localWrite(key,{...remote,dirty:false});
      const day = Coach.trainingDate();
      const tomorrow = Coach.trainingDate(Date.now(),1);
      const last = lastTrainingDay(day);
      const path = '/rest/v1/c30_daily_plans?select=session_date,goal_revision,proposal'
        +'&user_id=eq.'+encodeURIComponent(uid)+'&goal_revision=eq.'+encodeURIComponent(remote.revision)
        +'&session_date=lte.'+tomorrow+(last?'&session_date=gt.'+last:'')+'&order=session_date.asc';
      const plans = [];
      for (let offset=0;;offset+=100) {
        const page = await request(path+'&limit=100&offset='+offset,{},jwt);
        plans.push(...page);
        if (page.length<100) break;
        if (account?.user.id!==uid || localRead(key,null)?.revision!==remote.revision) return false;
      }
      if (account?.user.id === uid && localRead(key,null)?.revision === remote.revision) localWrite(planKey,plans);
    }
    return true;
  } catch (error) {
    if (['PGRST205','42P01'].includes(error.code)) return false;
    throw error;
  }
}

function nextPrescription() {
  const goal = activeGoal();
  if (goal && selectedRoutine === null && !isTrainingDay(goal,Coach.trainingDate())) {
    return {kind:'rest',goal,blocks:[],minutes:0};
  }
  const imported = localRead(accountKey('agentPlan'),null);
  if (goal && selectedRoutine === null && imported?.goal === JSON.stringify(goal)) {
    const plan = Coach.agentPlan(imported.plan,goal,E);
    if (plan) return plan;
  }
  if (goal && selectedRoutine === null) {
    const saved = scheduledPlan();
    if (saved) {
      if (H.some(h=>h.planned?.date===saved.scheduled && h.feedback?.completion==='complete')) {
        return {...saved,kind:'complete',minutes:0,blocks:[],reason:''};
      }
      return saved;
    }
  }
  if (goal) return Coach.build(goal,E,H,profile,P,selectedRoutine);
  const defaults = personalGoal({goal:''});
  const preset = Coach.build(defaults,E,H,profile,P,idx);
  // Keep the legacy selector usable before the athlete saves an objective.
  return {...preset,goal:null};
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
  const config = trainingConfig();
  const inventory = config.inventory.map(item => '<li>' + safe(item.label || item.id) + '</li>').join('');
  A.innerHTML = head() + '<h2>Mi objetivo</h2><form id="goalForm" class="coach-form">'
    + '<label>Objetivo<textarea name="goal" maxlength="3000" rows="4" required>'
    + safe(current?.goal || '') + '</textarea></label>'
    + '<label>Nivel<textarea name="levelNotes" maxlength="3000" rows="4">'
    + safe(current?.levelNotes || '') + '</textarea></label>'
    + '<p>'+config.minutes+' min por sesión</p>'
    + (inventory ? '<details><summary>Material disponible</summary><ul>'+inventory+'</ul></details>' : '')
    + '<button class="primary">Guardar</button><button type="button" onclick="home()">Volver</button></form>';
  const form = document.getElementById('goalForm');
  form.onsubmit = event => {
    event.preventDefault();
    const data = new FormData(form);
    const goal = {goal:String(data.get('goal') || '').trim(),levelNotes:String(data.get('levelNotes') || '').trim()};
    if (!goal.goal) return alert('Completa tu objetivo.');
    if (current?.avoid.length) goal.avoid = current.avoid;
    if (current?.days.length !== undefined) goal.days = current.days;
    if (!saveCoachGoal(goal,savedTests())) return alert('No se pudo guardar el objetivo.');
    selectedRoutine = null;
    home();
    syncCloud();
  };
}

function feedbackForm() {
  return '<form id="feedbackForm" class="coach-form">'
    + '<label>Esfuerzo<select name="rating"><option value="adecuada">Adecuado</option><option value="fácil">Fácil</option><option value="exigente">Exigente</option></select></label>'
    + '<label>Comentarios<textarea name="notes" maxlength="1000" rows="3"></textarea></label>'
    + '<button class="primary">Guardar</button><button type="button" onclick="discardTraining()">Descartar</button></form>';
}

function exerciseVariants(exercise) {
  const family = Coach.families[exercise.k];
  if (!family) return [];
  const goal = activeGoal();
  const limits = goal || personalGoal({goal:''});
  return Object.keys(E).filter(key=>key!==exercise.k && Coach.families[key]===family
    && timed.has(key)===timed.has(exercise.k) && unilateral.has(key)===unilateral.has(exercise.k)
    && Coach.canUse(key,E,limits));
}

function chooseVariant(key) {
  const original = cur();
  if (!active || phase!=='work' || pausedAt!==null || !exerciseVariants(original).includes(key)) return;
  const [name,reps,,tech,mat] = E[key];
  const intended = original.from || original.k;
  plan[b][x] = {k:key,name,reps:Math.min(original.reps,reps),kg:0,tech,mat,...(key!==intended?{from:intended}:{})};
  at=Date.now();
  render();
}

function saveFeedback(event) {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const complete = rec.length === Coach.seriesCount(prescription);
  const completion = complete ? 'complete' : sessionSeconds >= prescription.minutes * 60 ? 'time' : 'other';
  commit(data.get('rating'),{completion,notes:String(data.get('notes') || '').trim()});
}

function discardTraining() {
  plannedSession = null;
  localWrite(accountKey('planned'),null);
  home();
}
