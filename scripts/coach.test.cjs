const test = require('node:test');
const assert = require('node:assert/strict');
const Coach = require('../coach.js');
const catalog = require('../catalog.js');
const validProposal = (proposal,goal,history) => Coach.validateProposal(proposal,goal,catalog,history);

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

test('calcula mañana en Canarias incluso cuando UTC aún está en el día anterior',()=>{
  assert.equal(Coach.trainingDate(now,1),'2026-07-16');
});

test('valida la carga disponible, la progresión y el perfil privado',()=>{
  const inventory=[{id:'Mancuerna',weights:[6,10],pairWeights:[6]},{id:'Kettlebell',weights:[6,8]}];
  const profile=Coach.settings({goal:'Tener un hábito diario',levelNotes:'Vuelvo después de una pausa'},catalog,{
    minutes:30,inventory,blocked_variants:['pull20']
  });
  const workout = kg => ({kind:'work',why:'Primera toma de contacto.',minutes:30,warmup:180,
    blocks:[{rounds:2,rest:60,exercises:[{k:'row',reps:5,kg}]}]});
  assert.equal(profile.levelNotes,'Vuelvo después de una pausa');
  assert.equal(profile.minutes,30);
  assert.deepEqual(Coach.allowedLoads('row',catalog,profile),[0,6,10]);
  assert.deepEqual(Coach.allowedLoads('lat',catalog,profile),[0,6]);
  assert.equal(Coach.canUse('pull20',catalog,profile),false);
  assert.ok(validProposal(workout(6),profile,[]));
  assert.equal(validProposal(workout(8),profile,[]),null);
  assert.equal(validProposal(workout(10),profile,[{records:[{k:'row',kg:6}]}]),null);
});
