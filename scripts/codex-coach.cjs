// Local Codex runner. DPAPI binds the scoped bearer to this computer; keep the file
// in the private work directory, outside Git, with the workspace's Windows ACL.
const fs = require('node:fs');
const path = require('node:path');
const {createHash,randomBytes} = require('node:crypto');
const {spawnSync} = require('node:child_process');
const Coach = require('../coach.js');
const catalog = require('../catalog.js');

const privateDir = path.resolve(__dirname,'..','..','work');
const credential = path.join(privateDir,'calistenia-codex.machine.dpapi');
const inbox = path.join(privateDir,'calistenia-propuesta.json');
const protection = {
  encrypt: '$p=[System.Security.Cryptography.ProtectedData]::Protect([Text.Encoding]::UTF8.GetBytes($v),$null,$scope); [Console]::Write([Convert]::ToBase64String($p))',
  decrypt: '$p=[System.Security.Cryptography.ProtectedData]::Unprotect([Convert]::FromBase64String($v),$null,$scope); [Console]::Write([Text.Encoding]::UTF8.GetString($p))'
};

function protect(mode,value) {
  if (process.platform !== 'win32') throw Error('Esta credencial está configurada para Windows.');
  const result = spawnSync('pwsh.exe',['-NoProfile','-NonInteractive','-Command',
    "$ErrorActionPreference='Stop'; $v=[Console]::In.ReadToEnd(); $scope=[System.Security.Cryptography.DataProtectionScope]::LocalMachine; "
    +protection[mode]],{input:value,encoding:'utf8',windowsHide:true,timeout:10000});
  if (result.status !== 0 || !result.stdout?.trim()) throw Error('No se pudo acceder al almacén de credenciales local.');
  return result.stdout.trim();
}

function readToken() {
  if (!fs.existsSync(credential)) throw Error('Falta vincular la cuenta local de Codex.');
  const token=protect('decrypt',fs.readFileSync(credential,'utf8'));
  if (!/^[a-f0-9]{64}$/.test(token)) throw Error('La credencial local es inválida.');
  return token;
}

function initialize() {
  if (!fs.existsSync(credential)) {
    const token=randomBytes(32).toString('hex');
    const encrypted=protect('encrypt',token);
    if (protect('decrypt',encrypted)!==token) throw Error('La credencial no se pudo verificar.');
    fs.mkdirSync(privateDir,{recursive:true});
    fs.writeFileSync(credential,encrypted,{flag:'wx'});
  }
  console.log(createHash('sha256').update(readToken(),'utf8').digest('hex'));
}

async function rpc(name, data = {}, token = readToken()) {
  const app = fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
  const server = app.match(/const SB='(https:\/\/[a-z0-9]+\.supabase\.co)', SBKEY='(sb_publishable_[a-zA-Z0-9_-]+)'/);
  if (!server) throw Error('No se encontró la configuración pública de Calistenia.');
  const body = JSON.stringify({...data,p_token:token});
  let response;
  try {
    response = await fetch(server[1]+'/rest/v1/rpc/'+name,{
      method:'POST',headers:{apikey:server[2],'Content-Type':'application/json'},
      body,redirect:'error',signal:AbortSignal.timeout(15000)
    });
  } catch (error) {
    const code = error.cause?.code;
    if (['EACCES','EPERM'].includes(code)) {
      throw Error('El entorno de ejecución bloqueó la conexión de red hacia Supabase ('+code+').');
    }
    if (error.name==='TimeoutError') throw Error('Supabase no respondió dentro de 15 segundos.');
    throw Error('No se pudo conectar con Supabase'+(/^[A-Z0-9_]+$/.test(code || '')?' ('+code+')':'')+'.');
  }
  if (!response.ok) throw Error('Supabase: acceso del agente no disponible (HTTP '+response.status+').');
  return response.json();
}

async function main(action) {
  if (action==='init') return initialize();
  if (!['check','read','publish'].includes(action)) throw Error('Acción admitida: init, check, read o publish.');
  const s = await rpc('c30_codex_snapshot');
  const goal = Coach.settings(s?.goal,catalog,s?.config);
  if (!goal?.goal || !s?.revision || !s?.target_date) throw Error('Falta un objetivo sincronizado.');
  if (s.already_planned) return console.log(JSON.stringify({status:'already_planned',date:s.target_date}));
  if (action==='check') return console.log(JSON.stringify({status:'ready',date:s.target_date}));
  if (action==='read') {
    const exercises = Object.entries(catalog).filter(([id])=>Coach.canUse(id,catalog,goal))
      .map(([id,e])=>({id,name:e[0],family:Coach.families[id] || id,unit:Coach.timedKeys.has(id)?'s':'rep',
        perSide:Coach.perSideKeys.has(id),equipment:e[4],availableKg:Coach.allowedLoads(id,catalog,goal)}));
    return console.log(JSON.stringify({revision:s.revision,target_date:s.target_date,goal,exercises,history:s.history},null,2));
  }
  const entry=JSON.parse(fs.readFileSync(inbox,'utf8'));
  if (entry.revision!==s.revision || entry.target_date!==s.target_date) throw Error('Cambió el objetivo o la fecha. Vuelve a leer el perfil.');
  if (!Coach.validateProposal(entry.proposal,goal,catalog,s.history || [])) throw Error('La propuesta no encaja en tiempo, material o carga.');
  const result=await rpc('c30_codex_save',{p_revision:s.revision,p_date:s.target_date,p_proposal:entry.proposal});
  if (!['saved','already_planned'].includes(result?.status)) throw Error('El objetivo cambió antes de guardar.');
  console.log(JSON.stringify(result));
}

if (require.main === module) {
  main(process.argv[2]).catch(error=>{console.error(error.message);process.exitCode=1;});
}
module.exports = {rpc};
