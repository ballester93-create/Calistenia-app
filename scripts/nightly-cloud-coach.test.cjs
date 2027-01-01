const test = require('node:test');
const assert = require('node:assert/strict');
const {run} = require('./nightly-cloud-coach.cjs');

const snapshot = {
  goal:{goal:'Mantener el hábito'}, config:{minutes:20, inventory:[]},
  revision:'revision-1', target_date:'2027-01-03', history:[]
};

test('comprueba la conexión sin guardar y respeta un plan existente', async () => {
  for (const already_planned of [false, true]) {
    const result = await run(async name => {
      assert.equal(name, 'c30_codex_snapshot');
      return {...snapshot, already_planned};
    }, !already_planned);
    assert.equal(result.status, already_planned ? 'already_planned' : 'ready');
  }
});

test('guarda una sesión válida o descanso si el día no está disponible', async () => {
  for (const [days, kind] of [[[0], 'work'], [[1], 'rest']]) {
    const result = await run(async (name, data) => {
      if (name === 'c30_codex_snapshot') return {...snapshot, goal:{...snapshot.goal, days}};
      assert.equal(name, 'c30_codex_save');
      assert.equal(data.p_revision, snapshot.revision);
      assert.equal(data.p_date, snapshot.target_date);
      assert.equal(data.p_proposal.kind, kind);
      if (kind === 'work') assert.ok(data.p_proposal.blocks.length);
      return {status:'saved'};
    });
    assert.equal(result.status, 'saved');
  }
});

test('vuelve a leer el objetivo si cambia durante el guardado', async () => {
  let version = 0;
  const result = await run(async (name, data) => {
    if (name === 'c30_codex_snapshot') return {...snapshot, revision:`revision-${++version}`};
    assert.equal(data.p_revision, `revision-${version}`);
    return {status:version === 1 ? 'goal_changed' : 'saved'};
  });
  assert.equal(version, 2);
  assert.equal(result.status, 'saved');
});
