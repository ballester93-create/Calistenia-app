const test = require('node:test');
const assert = require('node:assert/strict');
const Coach = require('../coach.js');
const catalog = require('../catalog.js');
const {run,validProposal} = require('./nightly-coach.cjs');

const now = Date.parse('2026-07-14T23:15:00Z');
const goal = Coach.settings({
  goal:'Llegar a diez dominadas',type:'reps',mode:'improve',exercise:'pull',minutes:20,
  equipment:['Barra','Elástico de 20 kg','Elástico de 30 kg']
},catalog);
const proposal = {kind:'work',why:'Alternamos técnica y volumen.',minutes:20,warmup:180,blocks:[
  {rounds:2,rest:75,exercises:[{k:'pull',reps:3,kg:0}]},
  {rounds:3,rest:30,between:15,exercises:[
    {k:'pull20',reps:5,kg:0},{k:'pushup',reps:6,kg:0},{k:'dead',reps:4,kg:0}
  ]},
  {rounds:1,rest:0,exercises:[{k:'marchlow',reps:300,kg:0}]}
]};

test('admite formatos mixtos, conserva variantes y rechaza material o tiempo incompatibles',()=>{
  const plan=validProposal(proposal,goal,[]);
  assert.deepEqual(plan.blocks.map(g=>g.length),[1,3,1]);
  assert.deepEqual(plan.blockRules.map(g=>g.rounds),[2,3,1]);
  assert.equal(Coach.seriesCount(plan),12);
  assert.equal(plan.blocks[1][0].k,'pull20');
  assert.equal(Coach.families.pull,Coach.families.pull20);
  assert.equal(validProposal(proposal,{...goal,equipment:['Barra']},[]),null);
  assert.equal(validProposal(proposal,{...goal,avoid:['pull20']},[]),null);
  assert.equal(validProposal({...proposal,minutes:6},goal,[]),null);
  assert.equal(validProposal({kind:'rest',why:'Día de descanso'},goal,[]).kind,'rest');
});

function fixture(settings = {goal,revision:'initial'}) {
  const db = async (table,params,body)=>{
    assert.ok(params.user_id==='eq.fixture' || body?.user_id==='fixture');
    if (table==='c30_coach_settings') return [settings];
    if (table==='c30_training_config') return [{minutes:20,inventory:goal.equipment.map(id=>({id}))}];
    if (table==='c30_sessions') return [{payload:{date:now-86400000,rating:'exigente',
      records:[{k:'pull',reps:3,kg:0}],feedback:{notes:'Perdí control al final'}}}];
    if (body) {writes.push(body);return}
    return writes.filter(row=>'eq.'+row.session_date===params.session_date && 'eq.'+row.goal_revision===params.goal_revision);
  };
  const writes = [];
  return {db,writes,settings};
}

test('la fecha de Canarias respeta el cambio de día de verano y el guardado es idempotente',async()=>{
  const {db,writes}=fixture();
  let calls=0;
  const generate=async input=>{
    calls++;
    assert.equal(input.history[0].notes,'Perdí control al final');
    assert.equal(input.date,'2026-07-16');
    return proposal;
  };
  const options={db,generate,userId:'fixture',now};
  await run(options);
  await run(options);
  assert.equal(calls,1);
  assert.equal(writes.length,1);
  assert.equal(writes[0].session_date,'2026-07-16');
});

test('respeta días libres y descarta propuestas si se cambió el objetivo durante la ejecución',async()=>{
  const off=fixture({goal:{...goal,days:[]},revision:'initial'});
  await run({db:off.db,generate:async()=>assert.fail('Un día libre no requiere llamar al modelo'),userId:'fixture',now});
  assert.equal(off.writes[0].proposal.kind,'rest');
  const changed=fixture();
  await run({db:changed.db,generate:async()=>{
    changed.settings.revision='changed';
    return proposal;
  },userId:'fixture',now});
  assert.equal(changed.writes.length,0);
});

test('el texto del nivel llega al agente y el perfil privado fija el tiempo y los pesos',async()=>{
  const {db,writes}=fixture({goal:{goal:'Quiero entrenar con regularidad',levelNotes:'Vuelvo después de una pausa'},revision:'initial'});
  const minutes=30;
  const inventory=[{id:'Mancuerna',weights:[6,10],pairWeights:[6]},{id:'Kettlebell',weights:[6,8]}];
  const withInventory=(table,...args)=>table==='c30_training_config'
    ? Promise.resolve([{minutes,inventory,blocked_variants:['pull20']}])
    : db(table,...args);
  const weightPlan = {kind:'work',why:'Primera toma de contacto.',minutes:30,warmup:180,
    blocks:[{rounds:2,rest:60,exercises:[{k:'row',reps:5,kg:6}]}]};
  await run({db:withInventory,userId:'fixture',now,generate:async input=>{
    assert.equal(input.goal.levelNotes,'Vuelvo después de una pausa');
    assert.equal(input.goal.minutes,minutes);
    assert.deepEqual(input.catalog.find(x=>x.id==='row').availableKg,[0,6,10]);
    assert.deepEqual(input.catalog.find(x=>x.id==='lat').availableKg,[0,6]);
    assert.ok(!input.catalog.some(x=>x.id==='pull20'));
    return weightPlan;
  }});
  assert.equal(writes.length,1);
});
