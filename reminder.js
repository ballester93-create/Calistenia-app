async function showReminder(userId) {
  const button = document.getElementById('trainingReminder');
  const status = document.getElementById('reminderStatus');
  if (!button || !status) return;
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    status.textContent = 'Para recibir avisos en iPhone, abre la app desde la pantalla de inicio.';
    return;
  }
  const endpointFilter = endpoint => '?endpoint=eq.' + encodeURIComponent(endpoint);
  const path = '/rest/v1/c30_reminder_devices';
  const isCurrent = () => account?.user.id === userId && button.isConnected;
  const controller = new AbortController();
  const timeout = setTimeout(()=>controller.abort(),10000);
  try {
    const [registration, response] = await Promise.all([
      navigator.serviceWorker.getRegistration(),
      fetch(SB+'/functions/v1/c30-training-reminder',{signal:controller.signal})
    ]);
    if (!registration?.active || !response.ok) throw Error('Configuración pendiente');
    const {publicKey} = await response.json();
    const applicationServerKey = Uint8Array.from(atob(publicKey.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
    if (applicationServerKey.length !== 65) throw Error('Clave pública inválida');
    let subscription = await registration.pushManager.getSubscription();
    const jwt = await token();
    let enabled = subscription && (await request(path+endpointFilter(subscription.endpoint)+'&select=endpoint',{},jwt)).length > 0;
    if (!isCurrent()) return;

    function renderReminder() {
      button.textContent = enabled ? 'Desactivar aviso de las 06:30' : 'Activar aviso de las 06:30';
      button.disabled = false;
      status.textContent = enabled ? 'Aviso activo en este dispositivo · Hora de Canarias' : '';
    }
    renderReminder();
    button.onclick = async () => {
      button.disabled = true;
      try {
        if (enabled) {
          await request(path+endpointFilter(subscription.endpoint),{method:'DELETE'},await token());
          enabled = false;
        } else {
          if (await Notification.requestPermission() !== 'granted') {
            renderReminder();
            status.textContent = 'Permite las notificaciones de la app en los ajustes del dispositivo.';
            return;
          }
          subscription ??= await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey});
          if (!isCurrent()) return;
          const {endpoint,keys} = subscription.toJSON();
          await request(path+'?on_conflict=user_id,endpoint',{
            method:'POST',headers:{Prefer:'resolution=ignore-duplicates,return=minimal'},
            body:JSON.stringify({user_id:userId,endpoint,p256dh:keys.p256dh,auth_secret:keys.auth})
          },await token());
          enabled = true;
        }
        renderReminder();
      } catch {
        renderReminder();
        status.textContent = 'No se pudo guardar el aviso. Vuelve a intentarlo.';
      }
    };
  } catch {
    if (isCurrent()) status.textContent = 'El servicio de avisos no está disponible.';
  } finally {
    clearTimeout(timeout);
  }
}
