'use strict';

try { chrome.runtime.onInstalled.addListener(()=>{ chrome.storage.local.set({ql_lang:'en'}).catch(()=>{}); }); } catch {}

const LOV3DEV_LICENSE_SESSION = 'lov3dev_license_session';
const LOV3DEV_LICENSE_DEVICE = 'lov3dev_license_device';
const LOV3DEV_LICENSE_TRIAL_DEVICE = 'lov3dev_license_trial_device';
const LOV3DEV_LICENSE_STATE = 'lov3dev_license_state';
// FoxGEN Pro 5.50: licences are verified by the FoxGEN Store.
const FOXGEN_STORE_URL='https://foxgenofficial.lovable.app';
const FOXGEN_VERIFY_URL=FOXGEN_STORE_URL+'/api/public/license/verify';
let lov3devLicenseQueue = Promise.resolve();

let lov3devInstallationPromise;
function lov3devInstallationKeys() {
    if (!lov3devInstallationPromise) lov3devInstallationPromise = (async () => {
        const db = await new Promise((resolve,reject) => {
            const request = indexedDB.open('lov3dev-installation',1);
            request.onupgradeneeded = () => request.result.createObjectStore('keys');
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        try {
            const saved = await new Promise((resolve,reject) => {
                const request = db.transaction('keys').objectStore('keys').get('retorn-p256');
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
            });
            if (saved) return saved;
            const keys = await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
            await new Promise((resolve,reject) => {
                const tx = db.transaction('keys','readwrite');
                tx.objectStore('keys').put(keys,'retorn-p256');
                tx.oncomplete = resolve;
                tx.onabort = () => reject(tx.error);
            });
            return keys;
        } finally { db.close(); }
    })().catch(error => { lov3devInstallationPromise = undefined; throw error; });
    return lov3devInstallationPromise;
}

async function lov3devRequestProof(session, method, url, body) {
    if (!session?.startsWith('lov3dev-v3.')) return {};
    const {privateKey} = await lov3devInstallationKeys();
    const encoder = new TextEncoder();
    const digest = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)), b => b.toString(16).padStart(2,'0')).join('');
    const bytes = typeof body === 'string' ? encoder.encode(body) : body || new Uint8Array();
    const [sessionHash,bodyHash] = await Promise.all([digest(encoder.encode(session)),digest(bytes)]);
    const timestamp = String(Date.now());
    const nonce = crypto.randomUUID();
    const target = new URL(url);
    const signed = [method,target.pathname.replace(/^.*\/lov3dev-api(?=\/)/, "") + target.search,sessionHash,timestamp,nonce,bodyHash].join('\n');
    const signature = new Uint8Array(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},privateKey,encoder.encode(signed)));
    const encoded = btoa(String.fromCharCode(...signature)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    return {'X-LOV3-Proof':timestamp+'.'+nonce+'.'+encoded};
}

function foxgenMapLicenseError(data,status) {
    const reason=String(data?.reason||data?.status||'');
    if(reason==='license_expired'||reason==='expired') return 'licenca_expirada';
    if(reason==='license_revoked'||reason==='blocked'||reason==='revoked') return 'licenca_revogada';
    if(reason==='invalid_license'||status===401||status===400) return 'chave_invalida';
    return 'servidor_licencas_indisponivel';
}

function foxgenPanelSession(key,device) {
    const raw=btoa(JSON.stringify({key,device})).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    return 'lov3dev-panel.'+raw;
}

async function foxgenVerify(key,device) {
    if(!key) return {ok:false,error:'chave_invalida'};
    let response;
    try {
        response=await fetch(FOXGEN_VERIFY_URL,{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({licenseKey:key,deviceId:device}),credentials:'omit',signal:AbortSignal.timeout(20000)});
    } catch { return {ok:false,error:'servidor_licencas_indisponivel'}; }
    let data=null;
    try { data=await response.json(); } catch {}
    if(!response.ok || !data?.valid) {
        if(response.status>=500) return {ok:false,error:'servidor_licencas_indisponivel'};
        return {ok:false,error:foxgenMapLicenseError(data,response.status)};
    }
    const expires=data.expires_at?Date.parse(data.expires_at):null;
    return {ok:true,ativa:true,session:foxgenPanelSession(key,device),scope:'full',
        tipo:data.license?.plan||'licence',expiraEm:Number.isFinite(expires)?expires:null,error:null};
}

async function lov3devLicenseFetch(route,{session}={}) {
    // Sign-out and legacy routes need no server call with FoxGEN licences.
    if(route==='/licenca/status' && lov3devIsPanelSession(session)) {
        const payload=lov3devDecodePanelSession(session);
        return foxgenVerify(payload?.key,payload?.device);
    }
    return {ok:true};
}

function lov3devIsPanelSession(session) {
    return typeof session==='string' && session.startsWith('lov3dev-panel.');
}

function lov3devDecodePanelSession(session) {
    try { return JSON.parse(atob(session.slice('lov3dev-panel.'.length).split('.')[0].replace(/-/g,'+').replace(/_/g,'/'))); } catch { return null; }
}

async function lov3devPanelValidate(key,device) {
    return foxgenVerify(String(key||'').trim().toUpperCase(),device);
}

async function lov3devStoreLicenseState(result) {
    const state={ativa:result.ok===true && result.ativa===true,scope:result.scope||null,tipo:result.tipo||null,expiraEm:result.expiraEm||null,error:result.error||null};
    const saved=(await chrome.storage.local.get(LOV3DEV_LICENSE_STATE))[LOV3DEV_LICENSE_STATE];
    if(JSON.stringify(saved)!==JSON.stringify(state)) await chrome.storage.local.set({[LOV3DEV_LICENSE_STATE]:state});
    return state;
}

// Keep the activation encrypted in this browser profile. The service worker
// holds the non-exportable key in IndexedDB alongside the installation key.
async function lov3devRememberedLicense(mode, value) {
    const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open('lov3dev-installation', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('keys');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
    const record = 'retorn-license-v1';
    try {
        if (mode === 'load') {
            const stored = await new Promise((resolve, reject) => {
                const request = db.transaction('keys').objectStore('keys').get(record);
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
            });
            if (!stored) return null;
            const bytes = await crypto.subtle.decrypt({name:'AES-GCM',iv:stored.iv}, stored.key, stored.ciphertext);
            const data = JSON.parse(new TextDecoder().decode(bytes));
            return typeof data.key === 'string' && typeof data.device === 'string' ? data : null;
        }
        let encrypted;
        if (mode === 'save') {
            const key = await crypto.subtle.generateKey({name:'AES-GCM',length:256}, false, ['encrypt','decrypt']);
            const iv = crypto.getRandomValues(new Uint8Array(12));
            const ciphertext = await crypto.subtle.encrypt({name:'AES-GCM',iv}, key, new TextEncoder().encode(JSON.stringify(value)));
            encrypted = {key,iv,ciphertext};
        }
        await new Promise((resolve, reject) => {
            const tx = db.transaction('keys','readwrite');
            const store = tx.objectStore('keys');
            if (mode === 'save') store.put(encrypted, record);
            else store.delete(record);
            tx.oncomplete = resolve;
            tx.onabort = () => reject(tx.error);
        });
    } finally { db.close(); }
}

async function lov3devActivateSaved(key, device) {
    const result = await lov3devPanelValidate(key, device);
    if (result.ok && result.session) {
        await lov3devRememberedLicense('save', {key, device});
        await chrome.storage.local.set({[LOV3DEV_LICENSE_SESSION]:result.session,[LOV3DEV_LICENSE_DEVICE]:device});
    }
    return result;
}

async function lov3devClearActivation() {
    await lov3devRememberedLicense('delete');
    await chrome.storage.local.remove([LOV3DEV_LICENSE_SESSION, LOV3DEV_LICENSE_STATE]);
}

let lov3devReconnectAfter = 0;
async function lov3devResumeSavedLicense(saved, recoveringProof = false) {
    const remembered = await lov3devRememberedLicense('load');
    if (!remembered) return lov3devStoreLicenseState({error:'licenca_necessaria'});
    const device = saved[LOV3DEV_LICENSE_DEVICE] || remembered.device;
    if (device !== remembered.device) {
        await lov3devClearActivation();
        return lov3devStoreLicenseState({error:'installation_reset_required'});
    }
    if (Date.now() < lov3devReconnectAfter) return {ativa:false,error:'servidor_indisponivel'};
    lov3devReconnectAfter = Date.now() + 30_000;
    const result = await lov3devActivateSaved(remembered.key, device);
    if (result.ok && result.session) {
        lov3devReconnectAfter = 0;
        return lov3devStoreLicenseState(result);
    }
    if (recoveringProof && result.error === 'installation_reset_required') {
        return lov3devStoreLicenseState(result);
    }
    if (['chave_invalida','license_invalid','installation_reset_required'].includes(result.error)) {
        await lov3devClearActivation();
        return lov3devStoreLicenseState(result);
    }
    return {ativa:false,error:'servidor_indisponivel'};
}

async function lov3devInvalidateLicense(session,error) {
    const saved=(await chrome.storage.local.get(LOV3DEV_LICENSE_SESSION))[LOV3DEV_LICENSE_SESSION];
    if(saved!==session) return;
    // The server's status endpoint distinguishes an expired token from a
    // revoked activation. Keep the token until that check has run.
    if(session?.startsWith('lov3dev-v3.')) {
        if (!lov3devStatusJob) {
            lov3devStatusJob = lov3devLicenseQueue.then(()=>lov3devLicenseAction({action:'status'}));
            lov3devLicenseQueue = lov3devStatusJob.catch(()=>{});
            const job = lov3devStatusJob;
            const clear = ()=>{if(lov3devStatusJob===job) lov3devStatusJob=null;};
            job.then(clear,clear);
        }
        await lov3devStatusJob.catch(()=>{});
        return;
    }
    await chrome.storage.local.remove(LOV3DEV_LICENSE_SESSION);
    await lov3devStoreLicenseState({error});
}

async function lov3devLicenseAction(message) {
    const saved=await chrome.storage.local.get([LOV3DEV_LICENSE_SESSION,LOV3DEV_LICENSE_DEVICE,LOV3DEV_LICENSE_TRIAL_DEVICE]);
    const session=saved[LOV3DEV_LICENSE_SESSION];
    if(message.action==='signout'){
        await lov3devClearActivation();
        lov3devReconnectAfter = 0;
        if(session) {
            try {await lov3devLicenseFetch('/licenca/sair',{session,body:{}});} catch {}
        }
        return lov3devStoreLicenseState({error:'licenca_necessaria'});
    }
    try {
        if(message.action==='status'){
            if (!session) return lov3devResumeSavedLicense(saved);
            if (lov3devIsPanelSession(session)) {
                const payload = lov3devDecodePanelSession(session);
                if (!payload?.key) return lov3devStoreLicenseState({error:'licenca_invalida'});
                const result = await lov3devActivateSaved(payload.key,payload.device||saved[LOV3DEV_LICENSE_DEVICE]);
                if(result.ok && result.session) return lov3devStoreLicenseState(result);
                if (['chave_invalida','license_invalid','installation_reset_required'].includes(result.error)) {
                    await lov3devClearActivation();
                    return lov3devStoreLicenseState(result);
                }
                return {ativa:false,error:'servidor_indisponivel'};
            }
            if (session.startsWith('lov3dev-panel-v2.')) return lov3devResumeSavedLicense(saved);
            const result = await lov3devLicenseFetch('/licenca/status',{session});
            if(result.ok && result.session) await chrome.storage.local.set({[LOV3DEV_LICENSE_SESSION]:result.session});
            if (['license_session_expired','license_proof_invalid'].includes(result.error)) return lov3devResumeSavedLicense(saved);
            if (result.error === 'license_proof_invalid') return lov3devResumeSavedLicense(saved, true);
            if (['license_session_invalid','license_invalid','trial_expired','trial_session_invalid'].includes(result.error)) {
                await lov3devClearActivation();
                return lov3devStoreLicenseState(result);
            }
            if (!result.ok) return {ativa:false,error:'servidor_indisponivel'};
            return lov3devStoreLicenseState(result);
        }
        const device=saved[LOV3DEV_LICENSE_DEVICE] || crypto.randomUUID();
        if(!saved[LOV3DEV_LICENSE_DEVICE]) await chrome.storage.local.set({[LOV3DEV_LICENSE_DEVICE]:device});
        try {
            const result=await lov3devActivateSaved(String(message.key||'').trim().toUpperCase(),device);
            if(!result.ok || !result.session) return {ativa:false,error:result.error||'chave_invalida'};
            return lov3devStoreLicenseState(result);
        } catch { return {ativa:false,error:'servidor_licencas_indisponivel'}; }
    } catch {
        // Keep the stored session so a restart can reconnect without a new activation.
        return {ativa:false,error:'servidor_indisponivel'};
    }
}

let lov3devStatusJob;
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
    if(message?.lov3dev!=='lov3dev-license' || (!qlEsLovable(sender)&&!qlEsPanel(sender)&&!qlEsPopup(sender)) ||
        !['status','activate','signout'].includes(message.action)) return;
    const isStatus=message.action==='status';
    let job=isStatus ? lov3devStatusJob : null;
    if(!job){
        job=lov3devLicenseQueue.then(()=>lov3devLicenseAction(message));
        lov3devLicenseQueue=job.catch(()=>{});
        lov3devStatusJob=isStatus ? job : null;
        if(isStatus) {
            const clear=()=>{if(lov3devStatusJob===job) lov3devStatusJob=null;};
            job.then(clear,clear);
        }
    }
    job.then(reply,()=>reply({ativa:false,error:'servidor_indisponivel'}));
    return true;
});

