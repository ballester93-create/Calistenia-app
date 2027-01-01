const Coach = (() => {
  const labels = {general:'Sesión',strength:'Fuerza', reps:'Repeticiones', aerobic:'Cardio sostenido', intervals:'Intervalos', mobility:'Movilidad'};
  const groups = {
    general:['pushup','squatbody','dead','march','mob','thor'],
    strength:['wp','pull','dip','push','sq','pike','row','press','pushup'],
    reps:['pull','chin','dip','pushup','diamond','pike','sq','pull20','pull30','pushupincline','squatbody'],
    aerobic:['march','side','step','marchlow'], intervals:['marchfast','bur','swing','step','side'],
    mobility:['mob','thor','dead','hollow']
  };
  const templates = [
    ['Piernas',[['sq','step'],['bul','ball'],['rdl','hollow']],{
      focus:'strength', groups:[['sq','squatbody','lunge','bul','step'],['rdl','bridge','ball'],['calf','hollow','dead']]
    }],
    ['Espalda + tríceps',[['wp','dip'],['row','tri'],['pull','diamond']],{
      focus:'strength', groups:[['wp','pull','chin','pull20','pull30'],['row','bandrow20','bandrow30','pronepull'],['tri','dip','diamond']]
    }],
    ['Pecho + bíceps',[['push','curl'],['decl','hammer'],['arch','chin']],{
      focus:'strength', groups:[['push','pushup','pushhandles','decl','pushupincline','arch','diamond','dip'],['curl','hammer','chin']]
    }],
    ['Hombros',[['pike','press'],['lat','rear'],['pikeup','plank']],{
      focus:'strength', groups:[['pike','press','pikeup'],['lat','rear','wallslide']]
    }],
    ['Funcional',[['swing','bur'],['step','thrust'],['jump','leg']],{
      focus:'intervals', groups:[['swing','thrust','squatbody','step','lunge'],['bur','marchfast','side','jump'],['leg','dead','hollow','bird']]
    }],
    ['Movilidad + core',[['mob','thor'],['dead','hollow'],['lsit','plank']],{
      focus:'mobility', groups:[['mob','thor','wallslide'],['dead','hollow','bird','lsit','plank']]
    }]
  ];
  const equipment = value => String(value || '').split(' + ').filter(Boolean).map(s => s === 'Mancuernas' ? 'Mancuerna' : s);
  const timedKeys = new Set(['march','marchfast','marchlow','side','hollow','lsit','plank','mob','thor']);
  const perSideKeys = new Set(['bul','step','rdl','row','arch','curl','hammer','press','dead','lunge','bird']);
  const families = {
    pull:'dominada', chin:'dominada', pull20:'dominada', pull30:'dominada', wp:'dominada',
    pushup:'flexión', pushhandles:'flexión', pushupincline:'flexión', push:'flexión', decl:'flexión', diamond:'flexión', arch:'flexión',
    sq:'sentadilla', squatbody:'sentadilla', march:'marcha', marchlow:'marcha', marchfast:'marcha'
  };
  function trainingDate(time = Date.now(), offset = 0) {
    const parts = new Intl.DateTimeFormat('en-CA',{timeZone:'Atlantic/Canary',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(time);
    const value = type => Number(parts.find(p => p.type === type).value);
    return new Date(Date.UTC(value('year'),value('month')-1,value('day')+offset)).toISOString().slice(0,10);
  }
  function estimate(blocks, rounds, rest) {
    let seconds = 300;
    for (const block of blocks) {
      for (const item of block) {
        seconds += rounds * (timedKeys.has(item.k) ? item.reps
          : Math.max(20,item.reps*3*(perSideKeys.has(item.k) ? 2 : 1)));
      }
    }
    return seconds + rest * Math.max(0,blocks.length*rounds-1);
  }
  function settings(value, catalog, configuration) {
    if (!value || typeof value.goal !== 'string') return null;
    const compatible = key => Object.hasOwn(catalog, key);
    const num = n => Number(n) > 0 && Number(n) <= 7200 ? Number(n) : null;
    const type = Object.hasOwn(groups,value.type) ? value.type : 'general';
    const inventory = Array.isArray(configuration?.inventory) ? configuration.inventory : null;
    return {
      goal:value.goal.trim().slice(0,3000), levelNotes:String(value.levelNotes || '').trim().slice(0,3000),
      type, mode:['improve','maintain'].includes(value.mode) ? value.mode : 'unspecified',
      exercise:groups[type].includes(value.exercise) && compatible(value.exercise) ? value.exercise : groups[type][0],
      baseline:num(value.baseline), target:num(value.target),
      secondary:Object.hasOwn(groups,value.secondary) && value.secondary !== type ? value.secondary : '',
      deadline:/^\d{4}-\d{2}-\d{2}$/.test(value.deadline || '') ? value.deadline : '',
      minutes:configuration?.minutes ?? ([15,20,25,30].includes(Number(value.minutes)) ? Number(value.minutes) : 30),
      days:Array.isArray(value.days) ? [...new Set(value.days.map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<=6))] : [0,1,2,3,4,5,6],
      equipment:inventory ? inventory.map(item=>item.id)
        : Array.isArray(value.equipment) ? value.equipment.filter(s => Object.values(catalog).some(e => equipment(e[4]).includes(s))) : [],
      inventory,
      blockedVariants:configuration?.blocked_variants || [],
      avoid:Array.isArray(value.avoid) ? value.avoid.filter(compatible) : []
    };
  }
  const canUse = (key,catalog,goal) => Object.hasOwn(catalog,key) && !goal.avoid.includes(key)
    && !goal.blockedVariants?.includes(key) && equipment(catalog[key][4]).every(item=>goal.equipment.includes(item));
  function allowedLoads(key,catalog,goal) {
    if (!catalog[key][2]) return [0];
    if (!goal?.inventory) return null;
    const items = equipment(catalog[key][4]).map(id=>goal.inventory.find(item=>item.id===id)).filter(Boolean);
    const pair = ['thrust','lat','rear'].includes(key);
    return [...new Set([0,...items.flatMap(item=>pair && item.id==='Mancuerna' ? item.pairWeights || [] : item.weights || [])])].sort((a,b)=>a-b);
  }
  function build(goal, catalog, history, level, templates, routineIndex = null) {
    const manual = routineIndex !== null;
    const routine = manual ? templates[routineIndex] : null;
    const completed = history.filter(h => h.planned?.goal?.type === goal.type && h.planned?.source !== 'manual' && h.feedback?.completion === 'complete').length;
    const secondary = !manual && goal.secondary && completed % 4 === 3 ? goal.secondary : '';
    const focus = routine?.[2]?.focus || secondary || goal.type;
    const primary = manual ? null : secondary ? groups[secondary][0] : goal.exercise;
    const idx = manual ? routineIndex : focus === 'mobility' ? 5 : ['aerobic','intervals'].includes(focus) ? 4 : 1;
    const available = key => canUse(key,catalog,goal);
    const extras = !manual && idx === 1 ? templates[[1,0,2][completed % 3]][1].flat() : [];
    const focused = ['aerobic','intervals','mobility'].includes(focus);
    const lastPracticed = new Map();
    history.forEach((session,index) => {
      for (const record of session.records || []) {
        if (record?.reps > 0) lastPracticed.set(record.k || record.name,index);
      }
    });
    const priority = key => key === primary ? -2
      : Math.max(lastPracticed.get(key) ?? -1,lastPracticed.get(catalog[key][0]) ?? -1);
    const compatible = keys => [...new Set(keys)].filter(available).sort((a,b)=>priority(a)-priority(b));
    const manualGroups = manual ? (routine[2]?.groups || [routine[1].flat()]).map(compatible).filter(group=>group.length) : [];
    const keys = manual
      ? Array.from({length:Math.max(0,...manualGroups.map(group=>group.length))},(_,i)=>manualGroups.map(group=>group[i]).filter(Boolean)).flat()
      : compatible([primary,...groups[focus],...(focused ? [] : [...extras,'pushup','pike','dead','mob','thor','hollow'])]);
    const latest = history.at(-1);
    const short = latest?.feedback?.completion === 'time';
    const standardLimit = short || goal.minutes === 15 ? 4 : 6;
    const limit = manual ? Math.min(standardLimit,Math.max(manualGroups.length,keys.length-1))
      : focused ? Math.min(standardLimit,Math.max(2,keys.length-1)) : standardLimit;
    const reason = [manual ? routine[0] : labels[focus] + (goal.mode === 'unspecified' ? '.' : goal.mode === 'maintain' ? ' · Mantener.' : ' · Mejorar.')];
    if (short) reason.push('Reducimos los bloques tras una sesión que quedó a medias por falta de tiempo.');
    if (!manual && !available(primary)) reason.push('El ejercicio objetivo no encaja con el material o las exclusiones actuales. La propuesta incluye ejercicios compatibles.');
    const selected = keys.slice(0,limit).map(k => {
      const [name, initial, initialKg, tech, mat] = catalog[k];
      const matching = z => z && (z.k ? z.k === k : z.name === name);
      const last = [...history].reverse().find(h => h.records?.some(matching) || h.feedback?.changes?.some(z => z.k === k));
      const change = last?.feedback?.changes?.find(z => z.k === k);
      const old = change ? [] : (last?.records || []).filter(z => matching(z) && Number.isFinite(z.reps) && z.reps > 0);
      const start = k === primary && goal.baseline && focus !== 'strength' ? Math.min(initial,Math.max(1,Math.floor(goal.baseline * .7)))
        : level[k] ? Math.max(1,Math.floor(level[k] * .75)) : initial;
      let reps = old.length ? Math.round(old.reduce((sum,z) => sum + z.reps,0) / old.length) : start;
      const delta = ['march','side','marchfast','mob','thor','hollow'].includes(k) ? 5 : 1;
      const hard = last?.rating === 'exigente' || last?.feedback?.completion === 'difficulty';
      const increase = old.length && last.rating === 'fácil' && last.feedback?.completion === 'complete'
        && goal.mode === 'improve' && (manual || focus !== 'strength');
      const kg = Number.isFinite(old.at(-1)?.kg) ? old.at(-1).kg
        : focus === 'strength' && k === primary && goal.baseline && initialKg
          ? Math.floor(Math.min(goal.baseline * .7,initialKg)) : 0;
      if (old.length && hard) reps = Math.max(1,reps - delta);
      else if (increase) {
        const ceiling = k === primary && !secondary ? goal.target : null;
        if (!ceiling || reps < ceiling) reps = Math.min(reps + delta,ceiling || 300);
      }
      if (k === keys[0] && old.length && hard) reason.push('Reducimos la dosis de ' + name + ' tras una sesión exigente.');
      else if (k === keys[0] && increase && (!goal.target || k !== primary || reps < goal.target)) reason.push('Ajustamos ' + name + ' tras una sesión completa y fácil.');
      else if (k === primary && focus === 'strength' && goal.mode === 'improve' && old.length
        && last.rating === 'fácil' && last.feedback?.completion === 'complete') {
        reason.push('La última sesión fue fácil. Si tienes un incremento pequeño de peso disponible, puedes registrarlo al hacer la serie.');
      }
      if (change?.variant && k === primary) reason.push('Última variante de ' + name + ': ' + change.variant + '.');
      if (change?.skipped && k === primary) reason.push('La última vez omitiste ' + name + '. Revisa la observación antes de repetirlo.');
      const alternatives = manual ? manualGroups.find(group=>group.includes(k)) : groups[focus];
      const adopted = available(change?.replacement) && alternatives.includes(change.replacement) ? change.replacement : k;
      const [actualName, actualReps, , actualTech, actualMaterial] = catalog[adopted];
      if (adopted !== k && k === primary) reason.push('La propuesta conserva ' + actualName + ', la sustitución que registraste.');
      const weights = allowedLoads(k,catalog,goal);
      return adopted === k
        ? {k,name,reps:Math.min(300,reps),kg:weights ? weights.filter(n=>n<=kg).at(-1) : kg,tech,mat}
        : {k:adopted,name:actualName,reps:actualReps,kg:0,tech:actualTech,mat:actualMaterial};
    }).filter((e,i,items) => items.findIndex(x => x.k === e.k) === i);
    const blocks = Array.from({length:Math.ceil(selected.length/2)},(_,i) => selected.slice(i*2,i*2+2));
    const rest = {general:55,strength:75,reps:55,aerobic:20,intervals:50,mobility:25}[focus];
    let rounds = short || goal.minutes < 25 ? 2 : 3;
    if (estimate(blocks,rounds,rest) > goal.minutes*60) {
      if (rounds > 2) rounds--;
      while (blocks.length && estimate(blocks,rounds,rest) > goal.minutes*60) {
        const lastBlock = blocks.at(-1);
        lastBlock.pop();
        if (!lastBlock.length) blocks.pop();
      }
      reason.push('Ajustamos la cantidad de trabajo al tiempo disponible.');
    }
    return {idx,focus,goal,manual,blocks,reason:reason.join(' '),minutes:goal.minutes,rounds,rest};
  }
  function agentPlan(data, goal, catalog) {
    if (!goal || !data || typeof data.why !== 'string' || !data.why.trim()) return null;
    const focus = goal.type;
    const plan = {goal,idx:focus === 'mobility' ? 5 : ['aerobic','intervals'].includes(focus) ? 4 : 1,
      focus,agent:true,reason:data.why.trim().slice(0,600)};
    if (data.kind === 'rest') return {...plan,kind:'rest',blocks:[],minutes:0};
    const valid = (value,min,max) => Number.isInteger(value) && value >= min && value <= max;
    const warmup = data.warmup ?? 240;
    if (!valid(data.minutes,5,goal.minutes) || !valid(warmup,60,300)
      || !Array.isArray(data.blocks) || !data.blocks.length || data.blocks.length > 8) return null;
    let seconds = warmup + 60;
    const blocks = [];
    const blockRules = [];
    for (const [index, raw] of data.blocks.entries()) {
      const block = Array.isArray(raw) ? {exercises:raw,rounds:data.rounds,rest:data.rest} : raw;
      if (!block || !Array.isArray(block.exercises) || !block.exercises.length || block.exercises.length > 5
        || !valid(block.rounds,1,6) || !valid(block.rest,0,180) || !valid(block.between ?? 0,0,120)) return null;
      const rules = {rounds:block.rounds,rest:block.rest,between:block.between ?? 0};
      const exercises = [];
      for (const item of block.exercises) {
        if (!item || !canUse(item.k,catalog,goal)
          || !valid(item.reps,1,timedKeys.has(item.k) ? 1800 : 100)
          || !valid(item.kg,0,100)) return null;
        const [name,,,tech,mat] = catalog[item.k];
        const weights = allowedLoads(item.k,catalog,goal);
        if (weights && !weights.includes(item.kg)) return null;
        seconds += (timedKeys.has(item.k) ? item.reps : Math.max(20,item.reps*3*(perSideKeys.has(item.k) ? 2 : 1))) * rules.rounds;
        exercises.push({k:item.k,name,reps:item.reps,kg:item.kg,tech,mat});
      }
      seconds += rules.between * (exercises.length-1) * rules.rounds;
      seconds += rules.rest * (rules.rounds - (index === data.blocks.length-1 ? 1 : 0));
      blocks.push(exercises);
      blockRules.push(rules);
    }
    if (seconds > data.minutes*60) return null;
    return {...plan,blocks,blockRules,warmup,minutes:data.minutes};
  }
  const rules = (plan, index) => plan.blockRules?.[index] || {rounds:plan.rounds,rest:plan.rest,between:0};
  const seriesCount = plan => plan.blocks.reduce((n,block,i)=>n+block.length*rules(plan,i).rounds,0);
  function validateProposal(proposal, goal, catalog, history) {
    const plan = agentPlan(proposal,goal,catalog);
    if (!plan || plan.kind === 'rest') return plan;
    for (const exercise of plan.blocks.flat()) {
      const same = entry => entry && (entry.k ? entry.k === exercise.k : entry.name === exercise.name);
      const records = history.find(session => session.records.some(same))?.records.filter(same) || [];
      const recentKg = records.map(entry => entry.kg).filter(Number.isFinite).at(-1);
      const maxKg = recentKg == null ? catalog[exercise.k][2] : recentKg + Math.max(2,Math.floor(recentKg*.10));
      if (exercise.kg > maxKg) return null;
    }
    return plan;
  }
  return {labels,groups,templates,equipment,settings,canUse,allowedLoads,build,trainingDate,agentPlan,validateProposal,timedKeys,perSideKeys,families,rules,seriesCount};
})();
if (typeof module !== 'undefined') module.exports = Coach;
