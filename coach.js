// The JSON notation written below is also valid YAML 1.2.
const Coach = (() => {
  const labels = {strength:'Fuerza', reps:'Repeticiones', aerobic:'Cardio sostenido', intervals:'Intervalos', mobility:'Movilidad'};
  const groups = {
    strength:['wp','pull','dip','push','sq','pike','row','press','pushup'],
    reps:['pull','chin','dip','pushup','diamond','pike','sq'],
    aerobic:['march','side','step'], intervals:['marchfast','bur','swing','step'],
    mobility:['mob','thor','dead','hollow']
  };
  const equipment = value => String(value || '').split(' + ').filter(Boolean).map(s => s === 'Mancuernas' ? 'Mancuerna' : s);
  const date = time => {
    const d = new Date(time);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  };
  const timedKeys = new Set(['march','marchfast','side','hollow','lsit','plank','mob','thor']);
  const perSideKeys = new Set(['bul','step','rdl','row','arch','curl','hammer','press','dead']);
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
  function settings(value, catalog, fixedEquipment) {
    if (!value || !Object.hasOwn(groups, value.type) || !['improve','maintain'].includes(value.mode)) return null;
    const compatible = key => Object.hasOwn(catalog, key);
    const num = n => Number(n) > 0 && Number(n) <= 7200 ? Number(n) : null;
    return {
      goal:String(value.goal || '').trim().slice(0,180), type:value.type, mode:value.mode,
      exercise:groups[value.type].includes(value.exercise) && compatible(value.exercise) ? value.exercise : groups[value.type][0],
      baseline:num(value.baseline), target:num(value.target),
      secondary:Object.hasOwn(groups,value.secondary) && value.secondary !== value.type ? value.secondary : '',
      deadline:/^\d{4}-\d{2}-\d{2}$/.test(value.deadline || '') ? value.deadline : '',
      minutes:[15,20,25,30].includes(Number(value.minutes)) ? Number(value.minutes) : 30,
      equipment:fixedEquipment ? [...fixedEquipment]
        : Array.isArray(value.equipment) ? value.equipment.filter(s => Object.values(catalog).some(e => equipment(e[4]).includes(s))) : [],
      avoid:Array.isArray(value.avoid) ? value.avoid.filter(compatible) : []
    };
  }
  function build(goal, catalog, history, level, templates, routineIndex = null) {
    const manual = routineIndex !== null;
    const completed = history.filter(h => h.planned?.goal?.type === goal.type && h.planned?.source !== 'manual' && h.feedback?.completion === 'complete').length;
    const secondary = !manual && goal.secondary && completed % 4 === 3 ? goal.secondary : '';
    const focus = secondary || goal.type;
    const primary = secondary ? groups[secondary][0] : goal.exercise;
    const idx = manual ? routineIndex : focus === 'mobility' ? 5 : ['aerobic','intervals'].includes(focus) ? 4 : 1;
    const available = key => Object.hasOwn(catalog,key) && !goal.avoid.includes(key)
      && equipment(catalog[key][4]).every(item => goal.equipment.includes(item));
    const extras = idx === 1 ? templates[[1,0,2][completed % 3]][1].flat() : [];
    const keys = [...new Set(manual ? templates[routineIndex][1].flat()
      : [primary,...groups[focus],...extras,'pushup','pike','dead','mob','thor','hollow'])].filter(available);
    const latest = history.at(-1);
    const short = latest?.feedback?.completion === 'time';
    const limit = short || goal.minutes === 15 ? 4 : 6;
    const reason = [manual ? templates[routineIndex][0] : labels[focus] + ' · ' + (goal.mode === 'maintain' ? 'Mantener.' : 'Mejorar.')];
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
        && goal.mode === 'improve' && focus !== 'strength';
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
      const adopted = available(change?.replacement) && groups[focus].includes(change.replacement) ? change.replacement : k;
      const [actualName, actualReps, , actualTech, actualMaterial] = catalog[adopted];
      if (adopted !== k && k === primary) reason.push('La propuesta conserva ' + actualName + ', la sustitución que registraste.');
      return adopted === k
        ? {k,name,reps:Math.min(300,reps),kg,tech,mat}
        : {k:adopted,name:actualName,reps:actualReps,kg:0,tech:actualTech,mat:actualMaterial};
    }).filter((e,i,items) => items.findIndex(x => x.k === e.k) === i);
    const blocks = Array.from({length:Math.ceil(selected.length/2)},(_,i) => selected.slice(i*2,i*2+2));
    const rest = {strength:75,reps:55,aerobic:20,intervals:50,mobility:25}[focus];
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
  function files(goal, level, history, pending, plan, tests, fixedEquipment = []) {
    const byDay = new Map();
    for (const result of [...history,...(pending ? [pending] : [])]) {
      const day = date(result.planned?.started || result.date);
      if (!byDay.has(day)) byDay.set(day,[]);
      byDay.get(day).push({
        id:result.id || result.date + '-' + result.idx, plan:result.planned || null,
        status:result.pending ? 'planned' : result.cancelled ? 'cancelled' : 'recorded',
        feedback:result.pending || result.cancelled ? null : {
          date:result.date, template:result.idx, title:result.name, rating:result.rating,
          seconds:result.seconds, extra_seconds:result.extraSeconds || 0,
          exercises:result.records, ...result.feedback
        }
      });
    }
    return {
      'goals.yaml':{main:goal && {goal:goal.goal,type:goal.type,mode:goal.mode,exercise:goal.exercise,baseline:goal.baseline,target:goal.mode === 'maintain' ? goal.baseline : goal.target,deadline:goal.deadline},secondary:goal?.secondary ? [goal.secondary] : [],availability:{minutes_per_session:goal?.minutes || 30}},
      'athlete.yaml':{level,avoid:goal?.avoid || []},
      'material.yaml':{equipment:goal?.equipment || fixedEquipment},
      'tests.json':{results:tests},
      'plan.yaml':{goal:goal?.goal || '',focus:plan?.focus || '',why:plan?.reason || '',next_session:plan?.blocks || []},
      ...Object.fromEntries([...byDay].map(([day,entries]) => ['sessions/'+day+'.yaml',{date:day,sessions:entries}]))
    };
  }
  function agentPlan(data, goal, catalog) {
    if (!goal || !data || typeof data.why !== 'string' || !data.why.trim()
      || !Number.isInteger(data.minutes) || data.minutes < 15 || data.minutes > goal.minutes
      || !Number.isInteger(data.rounds) || data.rounds < 1 || data.rounds > 3
      || !Number.isInteger(data.rest) || data.rest < 15 || data.rest > 120
      || !Array.isArray(data.blocks) || !data.blocks.length || data.blocks.length > 3) return null;
    const blocks = [];
    for (const block of data.blocks) {
      if (!Array.isArray(block) || !block.length || block.length > 2) return null;
      const exercises = [];
      for (const item of block) {
        if (!item || !Object.hasOwn(catalog,item.k) || goal.avoid.includes(item.k)
          || !Number.isInteger(item.reps) || item.reps < 1 || item.reps > 300
          || !Number.isInteger(item.kg) || item.kg < 0 || item.kg > 100) return null;
        const [name,,standardKg,tech,mat] = catalog[item.k];
        if (!equipment(mat).every(s => goal.equipment.includes(s)) || (item.kg && !standardKg)) return null;
        exercises.push({k:item.k,name,reps:item.reps,kg:item.kg,tech,mat});
      }
      blocks.push(exercises);
    }
    if (estimate(blocks,data.rounds,data.rest) > data.minutes*60) return null;
    return {goal,idx:goal.type === 'mobility' ? 5 : ['aerobic','intervals'].includes(goal.type) ? 4 : 1,
      focus:goal.type,agent:true,reason:data.why.trim().slice(0,600),blocks,minutes:data.minutes,rounds:data.rounds,rest:data.rest};
  }
  return {labels,groups,equipment,settings,build,files,date,agentPlan,timedKeys,perSideKeys};
})();
