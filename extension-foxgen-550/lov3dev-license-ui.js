'use strict';

const LOV3DEV_STATE_KEY = 'lov3dev_license_state';
let lov3devLicenseState = {ativa:false,error:null};

function lov3devLicenseActive() {
    if(lov3devLicenseState.ativa!==true) return false;
    const raw=lov3devLicenseState.expiraEm;
    if(!raw) return true;
    const expires=typeof raw==='number'?(raw<1e12?raw*1000:raw):Date.parse(String(raw));
    return Number.isFinite(expires) && expires>Date.now();
}

function lov3devLicenseRequest(action,key,phone,code) {
    return chrome.runtime.sendMessage({lov3dev:'lov3dev-license',action,key,phone,code}).catch(()=>({ativa:false,error:'servidor_indisponivel'}));
}

function lov3devWatchLicense(callback) {
    let expiresTimer, refreshing, revision=0;
    function apply(value) {
        if(!value) return;
        revision++;
        lov3devLicenseState=value;
        clearTimeout(expiresTimer);
        if(lov3devLicenseActive() && value.expiraEm) {
            expiresTimer=setTimeout(refresh,Math.min(2_147_483_647,Math.max(0,value.expiraEm-Date.now()+50)));
        }
        callback(value);
    }
    function refresh(){
        if(refreshing) return;
        refreshing=lov3devLicenseRequest('status').then(value=>{
            if(value?.error==='servidor_indisponivel' && lov3devLicenseActive()) return;
            apply(value);
        }).finally(()=>{refreshing=null;});
    }
    chrome.storage.onChanged.addListener((changes,area)=>{
        if(area==='local' && changes[LOV3DEV_STATE_KEY]) apply(changes[LOV3DEV_STATE_KEY].newValue);
    });
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
    setInterval(()=>{if(!document.hidden)refresh();},30000);
    const initialRevision=revision;
    chrome.storage.local.get(LOV3DEV_STATE_KEY).then(saved=>{
        if(revision===initialRevision && saved[LOV3DEV_STATE_KEY]?.ativa===true) apply(saved[LOV3DEV_STATE_KEY]);
    }).catch(()=>{});
    refresh();
    return apply;
}

const LOV3DEV_LICENSE_MESSAGES = {
    "installation_reset_required": "license.installationReset",
    "installation_key_invalid": "license.accessDenied",
    "license_proof_required": "license.accessDenied",
    "license_proof_invalid": "license.accessDenied",
    "license_proof_replayed": "license.accessDenied",
    "license_service_unavailable": "license.server",
    "license_blacklisted": "license.suspendedMsg",
    "device_mismatch": "license.installationReset",
    "expired": "license.expiredMsg",
    "deleted": "license.invalid",
    "inactive": "license.invalid",
    "revoked": "license.suspendedMsg",
    "license_invalid": "license.invalid",
    "chave_invalida": "license.invalid",
    "licenca_em_outro_dispositivo": "license.installationReset",
    "licenca_expirada": "license.expiredMsg",
    "licenca_revogada": "license.suspendedMsg",
    "sessao_invalida": "license.accessDenied",
    "servidor_licencas_indisponivel": "license.server",
    "servidor_indisponivel": "license.server",
    "license_session_invalid": "license.accessDenied"
};

function lov3devConnectionSound() {
    try {
        const audio = new AudioContext();
        const ready = audio.resume().catch(()=>{});
        return async success=>{
            if(!success){await audio.close().catch(()=>{});return;}
            await ready;
            const prefs = await chrome.storage.local.get('ql_notif_muted').catch(()=>({}));
            if(prefs.ql_notif_muted || audio.state!=='running'){await audio.close().catch(()=>{});return;}
            const start=audio.currentTime+.012;
            [523.25,659.25,783.99].forEach((frequency,index)=>{
                const oscillator=audio.createOscillator(), gain=audio.createGain();
                const at=start+index*.075;
                oscillator.type='sine';
                oscillator.frequency.setValueAtTime(frequency,at);
                gain.gain.setValueAtTime(.001,at);
                gain.gain.exponentialRampToValueAtTime(.12,at+.025);
                gain.gain.exponentialRampToValueAtTime(.001,at+.18);
                oscillator.connect(gain).connect(audio.destination);
                oscillator.start(at);
                oscillator.stop(at+.185);
            });
            setTimeout(()=>audio.close().catch(()=>{}),460);
        };
    } catch { return ()=>{}; }
}

function lov3devLicenseToast() {
    const toast=document.createElement('div');
    toast.className='lov3dev-license-toast';
    toast.setAttribute('role','status');
    toast.innerHTML='<span aria-hidden="true">✓</span><div><strong data-lov3dev-text="common.connected">Conectado</strong><small data-lov3dev-text="common.connecting">Licença FoxGEN Pro ativa</small></div>';
    if (typeof lov3devLocalize === 'function') lov3devLocalize(toast);
    document.body.append(toast);
    setTimeout(()=>toast.remove(),2600);
}

function lov3devLicenseCard(onSuccess) {
    const card=document.createElement('section');
    card.className='lov3dev-license-card';
    card.dataset.lov3devLabel='license.title';
    const iconUrl = chrome.runtime.getURL('assets/lov3-icon.png');
    const wordmarkUrl = chrome.runtime.getURL('assets/lov3-wordmark.png');
    card.innerHTML=[
        '<header class="ulx-head"><span class="ulx-ident"><img class="ulx-wordmark-img" src="' + wordmarkUrl + '" alt="FoxGEN" width="46" height="18"><span>DEV</span></span>',
        '<div class="ulx-status" style="margin:0"><i></i><span data-lov3dev-text="common.disconnected">Desconectado</span></div></header>',
        '<div class="ulx-hero" aria-hidden="true"><div class="ulx-orbit"></div><div class="ulx-core"><img class="ulx-core-img" src="' + iconUrl + '" alt="FoxGEN Pro"></div></div>',
        '<section data-screen="key" style="text-align:center">',
        '<h2 style="margin-bottom:4px"><span data-lov3dev-text="license.title">Ativar licença</span></h2>',
        '<p style="margin-bottom:12px;font-size:11.5px;color:#c7b6df">Cole sua chave exclusiva para liberar o acesso</p>',
        '<form class="ulx-form" style="text-align:left">',
        '<label for="lov3dev-license-key"><span data-lov3dev-text="license.key">Chave de licença</span></label>',
        '<input id="lov3dev-license-key" name="key" type="text" autocomplete="off" spellcheck="false" autocapitalize="characters" placeholder="LV03-XXXX-XXXX-XXXX-XXXX" style="font-family:monospace;letter-spacing:0.04em;text-align:center;font-weight:700" required maxlength="80">',
        '<button class="ulx-primary" type="submit" style="margin-top:6px"><span data-lov3dev-text="license.title">Ativar licença</span> <span aria-hidden="true">→</span></button>',
        '</form>',
        '<ul class="ulx-trust">' +
        '<li><svg viewBox="0 0 24 24" fill="none" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>1 dispositivo</li>' +
        '<li><svg viewBox="0 0 24 24" fill="none" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 6v6c0 5 3.4 8 8 9 4.6-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/></svg>Criptografado</li>' +
        '<li><svg viewBox="0 0 24 24" fill="none" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h8l-1 8 10-12h-8z"/></svg>IA premium</li>' +
      '</ul>',
        '<div class="ulx-active-actions" hidden style="margin-top:10px;display:flex;gap:6px">',
        '<button type="button" class="ulx-outline ulx-btn-voltar" style="margin:0;flex:1">← Voltar</button>',
        '<button type="button" class="ulx-outline ulx-btn-sair" style="margin:0;flex:1;border-color:#ef444488;color:#fca5a5">Desconectar Key</button>',
        '</div>',
        '</section>',
        '<p class="ulx-feedback" role="status" aria-live="polite" hidden></p>'
    ].join('');
    if (typeof lov3devLocalize === 'function') lov3devLocalize(card);
    const feedback=card.querySelector('.ulx-feedback');
    const status=card.querySelector('.ulx-status');
    const activeActions=card.querySelector('.ulx-active-actions');
    let submitting=false;

    function syncActiveControls() {
        const isAct = lov3devLicenseActive();
        if (activeActions) activeActions.hidden = !isAct && !window._lov3ForcarTelaLicenca;
        if (isAct) {
            status.dataset.state='connected';
            status.querySelector('span').dataset.lov3devText='panel.conectado';
            if (typeof lov3devLocalize === 'function') lov3devLocalize(status);
        } else {
            status.dataset.state='';
            status.querySelector('span').dataset.lov3devText='common.disconnected';
            if (typeof lov3devLocalize === 'function') lov3devLocalize(status);
        }
    }
    syncActiveControls();
    card.syncActiveControls = syncActiveControls;

    card.querySelector('.ulx-btn-voltar')?.addEventListener('click', () => {
        window._lov3ForcarTelaLicenca = false;
        onSuccess(lov3devLicenseState);
    });
    card.querySelector('.ulx-btn-sair')?.addEventListener('click', async () => {
        if (submitting) return;
        submitting = true;
        try {
            const res = await lov3devLicenseRequest('signout');
            window._lov3ForcarTelaLicenca = false;
            lov3devLicenseState = res;
            syncActiveControls();
            onSuccess(res);
        } finally {
            submitting = false;
        }
    });

    function showError(error){
        const message=error ? (Object.hasOwn(LOV3DEV_LICENSE_MESSAGES,error) ? LOV3DEV_LICENSE_MESSAGES[error] : (typeof LOV3DEV_TEXT !== 'undefined' && Object.hasOwn(LOV3DEV_TEXT,"error."+error)) ? "error."+error : "license.server") : null;
        feedback.hidden=!message;
        if(message){
            feedback.dataset.lov3devText=message;
            if (typeof lov3devLocalize === 'function') lov3devLocalize(feedback);
        } else {
            delete feedback.dataset.lov3devText;
            feedback.textContent='';
        }
    }

    async function submit(action,key,phone,code){
        if(submitting) return;
        submitting=true;
        const sound=lov3devConnectionSound();
        for(const button of card.querySelectorAll('button')) button.disabled=true;
        feedback.hidden=true;
        status.dataset.state='busy';
        status.querySelector('span').dataset.lov3devText='license.validating';
        if (typeof lov3devLocalize === 'function') lov3devLocalize(status);
        try {
            const result=await lov3devLicenseRequest(action,key,phone,code);
            if(!result?.ativa){
                status.dataset.state='';
                status.querySelector('span').dataset.lov3devText='common.disconnected';
                if (typeof lov3devLocalize === 'function') lov3devLocalize(status);
                showError(result?.error || 'servidor_indisponivel');
                sound(false);
                return;
            }
            card.querySelector('input').value='';
            status.dataset.state='connected';
            status.querySelector('span').dataset.lov3devText='panel.conectado';
            if (typeof lov3devLocalize === 'function') lov3devLocalize(status);
            sound(true);
            lov3devLicenseToast();
            onSuccess(result);
        } finally {
            submitting=false;
            for(const button of card.querySelectorAll('button')) button.disabled=false;
        }
    }

    card.querySelector('[data-screen=key] form').addEventListener('submit',event=>{
        event.preventDefault();
        submit('activate',card.querySelector('[name=key]').value);
    });
    card.showLicenseError=showError;
    return card;
}

let lov3devPageStarted=false;
let lov3devPageCard, lov3devComposer, lov3devFrame;
function lov3devRenderPageLicense(state=lov3devLicenseState) {
    if(!state.ativa && !state.error) return;
    const active=lov3devLicenseActive();
    const form=document.querySelector('form#chat-input');
    if(lov3devComposer && (lov3devComposer!==form || active)) lov3devComposer.removeAttribute('data-lov3dev-locked');
    if(!form || active) {
        if(lov3devPageCard){lov3devPageCard.remove();lov3devPageCard=null;}
        return;
    }
    if(typeof qlNativeChatActive !== 'undefined' && qlNativeChatActive && typeof _qlTeardownNativeOverlay === 'function') _qlTeardownNativeOverlay();
    lov3devComposer=form;
    form.setAttribute('data-lov3dev-locked','');
    if(!lov3devPageCard?.isConnected){
        lov3devPageCard=lov3devLicenseCard(result=>{
            lov3devLicenseState=result;
            lov3devRenderPageLicense(result);
            if (typeof createUI === 'function') createUI();
        });
        lov3devPageCard.id='ql-mobile-gate';
        lov3devPageCard.classList.add('lov3dev-license-page');
        document.body.append(lov3devPageCard);
        lov3devPageCard.showLicenseError(state.error);
    }
    const anchor=form.getBoundingClientRect();
    const card=lov3devPageCard;
    const width=Math.min(350,Math.max(250,anchor.width-16),window.innerWidth-24);
    card.style.width=width+'px';
    const left=Math.max(12,Math.min(window.innerWidth-width-12,anchor.left+(anchor.width-width)/2));
    const below=anchor.bottom+8;
    const top=below+card.offsetHeight<=window.innerHeight-12?below:Math.max(12,anchor.top-card.offsetHeight-8);
    card.style.left=left+'px';
    card.style.top=top+'px';
}

function lov3devStartPageLicense(){
    if(lov3devPageStarted)return;
    lov3devPageStarted=true;
    const schedule=()=>{
        if(lov3devFrame)return;
        lov3devFrame=requestAnimationFrame(()=>{
            lov3devFrame=0;
            lov3devRenderPageLicense();
            if(lov3devLicenseActive() && (typeof qlNativeChatActive === 'undefined' || !qlNativeChatActive) && document.querySelector('form#chat-input') && typeof createUI === 'function') createUI();
        });
    };
    new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});
    document.addEventListener('lov3dev-license-layout',schedule);
    window.addEventListener('resize',schedule);
    window.addEventListener('scroll',schedule,true);
    let previousScope;
    lov3devWatchLicense(state=>{
        if(previousScope && previousScope!==state.scope){
            document.querySelectorAll("#ql-ed-hist,.ql-ed-msg,.ql-nota-win").forEach(node=>node.remove());
            window._qlEdMensagemTrasReparar=null;
            window._qlPuenteHistYa=false;
        }
        previousScope=state.scope;
        lov3devRenderPageLicense(state);
        if(lov3devLicenseActive() && typeof createUI === 'function') createUI();
    });
    schedule();
}
