importScripts('lov3dev-license-worker.js');
var QL_REG="lov3dev_tab_",QL_PREFERIDA="lov3dev_panel_preferida",QL_PANEL_URL=chrome.runtime.getURL("sidepanel.html");function qlHayPanelLateral(){try{return!(!chrome.sidePanel||"function"!=typeof chrome.sidePanel.open)}catch(e){return!1}}var QL_POPUP="popup.html";var qlUltimaAccion=null,qlAccionPuesta=null;function qlAplicarAccion(e){var t=e&&qlHayPanelLateral();if(qlAccionPuesta===(qlUltimaAccion=t?"panel":"popup"))return qlUltimaAccion;qlAccionPuesta=qlUltimaAccion;var fallo=function(){qlAccionPuesta=null};try{if(chrome.action&&"function"==typeof chrome.action.setPopup){var n=chrome.action.setPopup({popup:t?"":QL_POPUP});n&&"function"==typeof n.catch&&n.catch(fallo)}}catch(e){fallo()}try{if(chrome.sidePanel&&"function"==typeof chrome.sidePanel.setPanelBehavior){var r=chrome.sidePanel.setPanelBehavior({openPanelOnActionClick:!!t});r&&"function"==typeof r.catch&&r.catch(fallo)}}catch(e){fallo()}return qlUltimaAccion}var qlAccionTurno=0;function qlAccionSegunSesion(){ return Promise.resolve(qlAplicarAccion(qlHayPanelLateral())); }function qlComportamientoPanel(){return qlAccionSegunSesion()}qlAccionSegunSesion();try{chrome.runtime.onStartup.addListener(function(){qlAccionSegunSesion()})}catch(e){}function qlEsMio(e){try{return!!e&&e.id===chrome.runtime.id}catch(e){return!1}}function qlEsLovable(e){try{if(!qlEsMio(e)||!e.tab||null==e.tab.id)return!1;if("number"==typeof e.frameId&&0!==e.frameId)return!1;var t=String(e.url||"");return/^https:\/\/lovable\.dev\//i.test(t)&&(!e.origin||"https://lovable.dev"===e.origin)}catch(e){return!1}}function qlEsPestanaLovableAncla(e){try{return!(!qlEsMio(e)||!e.tab||null==e.tab.id)&&(("number"!=typeof e.frameId||0===e.frameId)&&/^https:\/\/([a-z0-9-]+\.)*lovable\.dev\//i.test(String(e.url||"")))}catch(e){return!1}}function qlEsPanel(e){try{return qlEsMio(e)&&!e.tab&&0===String(e.url||"").indexOf(QL_PANEL_URL)}catch(e){return!1}}function qlEsPopup(e){try{return qlEsMio(e)&&!e.tab&&0===String(e.url||"").indexOf(chrome.runtime.getURL(QL_POPUP))}catch(e){return!1}}function qlLimpio(e,t){return String(null==e?"":e).replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,t||120)}function qlRegistrar(e,t){var n=qlLimpio(t&&t.proyectoId,40).toLowerCase();if(!/^[0-9a-f-]{36}$/.test(n))return Promise.resolve(!1);var r={};return r[QL_REG+e.tab.id]={tabId:e.tab.id,windowId:null!=e.tab.windowId?e.tab.windowId:null,proyectoId:n,nombre:qlLimpio(t&&t.nombre,120),url:"https://lovable.dev/projects/"+n,cuando:Date.now()},chrome.storage.session.set(r).then(function(){return!0},function(){return!1})}function qlDarDeBaja(e){try{return chrome.storage.session.remove(QL_REG+e).catch(function(){})}catch(e){return Promise.resolve()}}function qlPing(e){return new Promise(function(t){var n=!1,fin=function(e){n||(n=!0,t(e))};setTimeout(function(){fin(null)},1500);try{chrome.tabs.sendMessage(e.tabId,{lov3dev:"ping"},{frameId:0},function(e){var t=null;try{t=chrome.runtime.lastError}catch(e){}!t&&e&&e.ok&&e.proyectoId?fin(e):fin(null)})}catch(e){fin(null)}})}function qlPosicion(e){return new Promise(function(t){try{if(!chrome.tabs||"function"!=typeof chrome.tabs.get)return void t(e);chrome.tabs.get(e.tabId,function(n){try{chrome.runtime.lastError}catch(e){}n&&"number"==typeof n.index&&(e.indice=n.index,null!=n.windowId&&(e.windowId=n.windowId)),t(e)})}catch(n){t(e)}})}function qlLista(){return chrome.storage.session.get(null).then(function(e){var t=[];return Object.keys(e||{}).forEach(function(n){0===n.indexOf(QL_REG)&&e[n]&&null!=e[n].tabId&&t.push(e[n])}),Promise.all(t.map(function(e){return qlPing(e).then(function(t){if(!t)return qlDarDeBaja(e.tabId),null;if(t.proyectoId!==e.proyectoId||t.nombre&&t.nombre!==e.nombre){e.proyectoId=t.proyectoId,e.nombre=qlLimpio(t.nombre,120)||e.nombre,e.url="https://lovable.dev/projects/"+e.proyectoId;var n={};n[QL_REG+e.tabId]=e,chrome.storage.session.set(n).catch(function(){})}return qlPosicion(e)})})).then(function(e){return e.filter(Boolean).sort(function(e,t){return(t.cuando||0)-(e.cuando||0)})})})}chrome.runtime.onInstalled.addListener(function(e){qlAccionSegunSesion();try{if(!e||"install"!==e.reason&&"update"!==e.reason)return;chrome.tabs.query({},function(t){if("install"===e.reason){for(var n=null,r=0;t&&r<t.length;r++)if(t[r]&&null!=t[r].id&&/^https:\/\/([a-z0-9-]+\.)?lovable\.dev\//i.test(String(t[r].url||""))){n=t[r];break}try{n?chrome.tabs.update(n.id,{active:!0}):chrome.tabs.create({url:"https://lovable.dev/"})}catch(e){}}if(t&&t.length&&"install"===e.reason)for(var a=0;a<t.length;a++){var o=t[a],i=o&&"string"==typeof o.url?o.url:"";if(o&&null!=o.id&&/^https:\/\/([a-z0-9-]+\.)?lovable\.dev\//i.test(i))try{chrome.tabs.reload(o.id)}catch(e){}}})}catch(e){}}),chrome.action.onClicked.addListener(function(){try{chrome.tabs.create({url:"https://lovable.dev/"})}catch(e){}}),chrome.tabs.onRemoved.addListener(function(e){try{chrome.storage.session.get(QL_REG+e).then(function(t){var n=t&&t[QL_REG+e];if(n){qlDarDeBaja(e);try{chrome.runtime.sendMessage({lov3dev:"pestana-cerrada",tabId:e,proyectoId:n.proyectoId},function(){try{chrome.runtime.lastError}catch(e){}})}catch(e){}}}).catch(function(){})}catch(e){}});chrome.runtime.onMessage.addListener(function(e,t,n){try{if(!qlEsMio(t)||!e||"string"!=typeof e.lov3dev)return;if("anclada"===e.lov3dev){if(!qlEsPestanaLovableAncla(t))return;try{if(!chrome.action||"function"!=typeof chrome.action.getUserSettings)return void n({anclada:null});chrome.action.getUserSettings().then(function(e){n({anclada:!(!e||!e.isOnToolbar)})},function(){n({anclada:null})})}catch(e){try{n({anclada:null})}catch(e){}}return!0}if("registrar"===e.lov3dev||"baja"===e.lov3dev||"panel-soporte"===e.lov3dev||"abrir-panel"===e.lov3dev){if(!qlEsLovable(t))return;if("registrar"===e.lov3dev)return qlRegistrar(t,e).then(function(e){try{n({ok:e})}catch(e){}}),!0;if("baja"===e.lov3dev)return qlDarDeBaja(t.tab.id).then(function(){try{n({ok:!0})}catch(e){}}),!0;if("panel-soporte"===e.lov3dev)return void n({soporte:qlHayPanelLateral()});if(!qlHayPanelLateral())return void n({ok:!1,motivo:"sin_soporte"});var a,o={};o[QL_PREFERIDA]={tabId:t.tab.id,cuando:Date.now()};try{a=null!=t.tab.windowId?chrome.sidePanel.open({windowId:t.tab.windowId}):chrome.sidePanel.open({tabId:t.tab.id})}catch(e){return void n({ok:!1,motivo:String(e&&e.message||e).slice(0,120)})}try{chrome.storage.session.set(o).catch(function(){})}catch(e){}return Promise.resolve(a).then(function(){try{n({ok:!0})}catch(e){}},function(e){try{n({ok:!1,motivo:String(e&&e.message||e).slice(0,120)})}catch(e){}}),!0}if("lista"===e.lov3dev){if(!qlEsPanel(t))return;return qlAccionSegunSesion(),Promise.all([qlLista(),chrome.storage.session.get(QL_PREFERIDA)]).then(function(e){var t=e[1]&&e[1][QL_PREFERIDA]||null;try{n({ok:!0,lista:e[0],preferida:t?t.tabId:null})}catch(e){}},function(){try{n({ok:!1,lista:[]})}catch(e){}}),!0}}catch(e){}});
chrome.runtime.onConnect.addListener(port => {
    if (port.name !== 'lov3dev-local') return;
    if (!qlEsLovable(port.sender) && !qlEsPanel(port.sender)) {port.disconnect();return;}
    const controller = new AbortController();
    let started = false;
    port.onDisconnect.addListener(() => controller.abort());
    port.onMessage.addListener(async message => {
        if (started) return;
        started = true;
        try {
            const saved = await chrome.storage.local.get(LOV3DEV_LICENSE_SESSION);
            const session = saved[LOV3DEV_LICENSE_SESSION];
            const route = String(message.route || '');
            const method = String(message.method || 'GET');
            const base = 'https://foxgenofficial.lovable.app/functions/v1/lov3dev-api';
            if (!route.startsWith('/') || route.startsWith('//')) throw new Error('rota_indisponivel');
            const url = new URL(base + route);
            if (url.origin !== 'https://foxgenofficial.lovable.app' || !url.pathname.startsWith('/functions/v1/lov3dev-api/') || !/^(GET|POST|PUT)$/.test(method) ||
                !/^\/(?:health|trabajar|clasificar|prompt|build-prompt|estado|historial|historial-agregar|cancelar|aplicado|migracion-aplicada|descartar-patch|licencia-libre|rea-permiso|estado-supabase-proyecto|conectar-supabase-proyecto|desconectar-supabase-proyecto|sb-propio\/(?:info|sql|funcion)|repos-candidatos|gh-estado|limite|audio\/transcrever|api\/(?:adjuntos-firma|adjuntos-leer|notas|auditoria)|asset\/[a-f0-9-]{36})(?:\?.*)?$/i.test(route)) {
                throw new Error('rota_indisponivel');
            }
            const body = message.binary ? Uint8Array.from(atob(message.body),char=>char.charCodeAt(0)) : message.body;
            const response = await fetch(url,{
                method,body,signal:controller.signal,credentials:'omit',redirect:'error',
                headers:{'X-Lov3Dev-Local':'1','Content-Type':message.binary?'application/octet-stream':'application/json',...(session?{Authorization:'Bearer '+session}:{}),...await lov3devRequestProof(session,method,url,body)}
            });
            if(response.status===401 && response.headers.get("x-lov3-license-invalid")==="1" && session) await lov3devInvalidateLicense(session,'sessao_invalida');
            port.postMessage({status:response.status,headers:[['content-type',response.headers.get('content-type') || 'application/octet-stream']]});
            const reader = response.body?.getReader();
            if (reader) {
                try {
                    for (;;) {
                        const {done,value} = await reader.read();
                        if (done) break;
                        for (let i=0;i<value.length;i+=32768) {
                            port.postMessage({chunk:btoa(String.fromCharCode(...value.subarray(i,i+32768)))});
                        }
                    }
                } finally {
                    reader.releaseLock();
                }
            }
            if (response.headers.get('x-lov3dev-trial-limit')) {
                const notice = {lov3dev:'lov3dev-trial-limit'};
                if (port.sender?.tab?.id != null) chrome.tabs.sendMessage(port.sender.tab.id,notice,{frameId:0}).catch(()=>{});
                else chrome.runtime.sendMessage(notice).catch(()=>{});
            }
            port.postMessage({done:true});

        } catch(error) {
            if (!controller.signal.aborted) {
                try {port.postMessage({error:error instanceof TypeError ? 'API remota da FoxGEN Pro indisponível. Tente novamente em instantes.' : error.message});}
                catch {}
            }
        }
    });
});

