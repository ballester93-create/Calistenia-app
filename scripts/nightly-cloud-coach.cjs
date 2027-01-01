const Coach = require('../coach.js');
const catalog = require('../catalog.js');
const {rpc} = require('./codex-coach.cjs');

function makeProposal(snapshot, goal) {
  const weekday = new Date(`${snapshot.target_date}T00:00:00Z`).getUTCDay();
  if (!goal.days.includes(weekday)) {
    return {kind:'rest', why:'Día fuera de tu disponibilidad de entrenamiento.'};
  }

  // Supabase entrega primero la sesión más reciente. El planificador usa el orden inverso.
  const history = snapshot.history || [];
  const plan = Coach.build(goal, catalog, [...history].reverse(), {}, Coach.templates);
  const proposal = {
    kind:'work', why:plan.reason, minutes:plan.minutes, warmup:240,
    blocks:plan.blocks.map((block, index) => ({
      ...Coach.rules(plan, index),
      exercises:block.map(({k,reps,kg}) => ({k,reps,kg}))
    }))
  };
  if (Coach.validateProposal(proposal, goal, catalog, history)) return proposal;
  return {kind:'rest', why:'No se pudo ajustar una sesión válida al tiempo y al material disponibles.'};
}

async function run(call, checkOnly = false) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const snapshot = await call('c30_codex_snapshot');
    const goal = Coach.settings(snapshot?.goal, catalog, snapshot?.config);
    if (!goal?.goal || !snapshot.revision || !/^\d{4}-\d{2}-\d{2}$/.test(snapshot.target_date)) {
      throw Error('Falta el objetivo sincronizado o la fecha del plan.');
    }
    if (snapshot.already_planned) return {status:'already_planned', date:snapshot.target_date};
    const proposal = makeProposal(snapshot, goal);
    if (checkOnly) return {status:'ready', date:snapshot.target_date};
    const result = await call('c30_codex_save', {
      p_revision:snapshot.revision, p_date:snapshot.target_date, p_proposal:proposal
    });
    if (['saved','already_planned'].includes(result?.status)) {
      return {status:result.status, date:snapshot.target_date};
    }
    if (result?.status !== 'goal_changed') throw Error('Supabase no confirmó el guardado.');
  }
  throw Error('El objetivo cambió dos veces durante la planificación.');
}

async function main() {
  const token = process.env.CALISTENIA_COACH_TOKEN;
  if (!/^[a-f0-9]{64}$/.test(token || '')) throw Error('Falta configurar CALISTENIA_COACH_TOKEN en GitHub.');
  const result = await run((name, data) => rpc(name, data, token), process.argv.includes('--check'));
  console.log(JSON.stringify(result));
}

if (require.main === module) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = {run};
