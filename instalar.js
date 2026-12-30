// Tintero instalable · deja la app guardada en el dispositivo para abrirla sin internet.
const instalada = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
let sinRed = false;
const notaInstalar = () => (sinRed ? 'Lista para abrirse sin internet. ' : 'Preparando el uso sin internet… ') + (instalada ? '' : 'Añádela a la pantalla de inicio (Compartir → Añadir a pantalla de inicio) y dibuja siempre desde el icono: lo que pintes aquí no aparecerá allí. ');
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('sin conexión', e));
  navigator.serviceWorker.ready.then(() => {
    sinRed = true; if (document.body.dataset.scr === 'gal') galNota();
    const aviso = () => { if (document.body.dataset.scr === 'load') return setTimeout(aviso, 500); try { if (localStorage.getItem('tintero.sinred')) return; localStorage.setItem('tintero.sinred', '1'); } catch { } toast('Lista: ya puedes abrirla sin internet', 4000); }; aviso();
  });
}
