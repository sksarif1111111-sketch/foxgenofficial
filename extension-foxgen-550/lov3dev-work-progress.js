(() => {
  let project = '', fetching = false, progressId = '', stoppedProject = '', stopGeneration = 0;
  function uiLanguage() {
    const language = typeof _qlEdIdioma === 'function' ? _qlEdIdioma() : typeof lov3devLanguage === 'function' ? lov3devLanguage() : document.documentElement.lang;
    return String(language || 'pt').slice(0, 2).toLowerCase();
  }
  function removeFloatingBox() {
    document.getElementById('lov3dev-long-work')?.remove();
    document.getElementById('lov3dev-long-work')?.remove();
  }
  window.addEventListener('ql-work-stopped', event => {
    stoppedProject = event.detail;
    stopGeneration++;
    removeFloatingBox();
  });
  async function sync() {
    removeFloatingBox();
    const current = (location.pathname.match(/projects\/([0-9a-f-]{20,})/) || [])[1] || '';
    if (project !== current) { project = current; progressId = ''; }
    if (window._qlPuenteEnviando && !window._qlPuenteCancelado) stoppedProject = '';
    const active = window._qlPuenteEnviando || window._qlPuenteRecuperando || (typeof _qlEdOcupado !== 'undefined' && _qlEdOcupado);
    if (!active || fetching || !project) return;
    fetching = true;
    try {
      const channel = typeof _qlComoHablar === 'function' ? _qlComoHablar() : null;
      if (!channel?.url) return;
      const url = _qlConCred(_qlUrlCanal(channel.url + '/estado?proyecto=' + encodeURIComponent(project) + '&locale=' + encodeURIComponent(uiLanguage())), channel.token ? {token: channel.token} : {pase: channel.pase});
      const requestedProject = project;
      const requestedGeneration = stopGeneration;
      const response = await fetch(url, {cache: 'no-store', signal: AbortSignal.timeout(15000)});
      if (!response.ok) return;
      const job = await response.json();
      if (requestedProject !== (location.pathname.match(/projects\/([0-9a-f-]{20,})/) || [])[1]) return;
      if (requestedGeneration !== stopGeneration || stoppedProject === requestedProject) return;
      if (job.estado === 'trabajando') {
        const id = job.id + ':' + (job.progress?.at || '') + ':' + (job.progress?.detalle || '');
        if (job.progress?.detalle && progressId !== id) {
          progressId = id;
          const stage = typeof lov3devServerText === 'function' ? lov3devServerText(job.progress.detalle) : job.progress.detalle;
          const step = document.getElementById('ql-ed-paso');
          if (step && stage) step.textContent = stage;
        }
      }
    } catch {} finally { fetching = false; }
  }
  setInterval(sync, 8000);
})();
