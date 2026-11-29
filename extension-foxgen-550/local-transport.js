'use strict';

const LOV3DEV_LOCAL = 'http://127.0.0.1:48731';
const LOV3DEV_LOCAL_ASSET = /^http:\/\/127\.0\.0\.1:48731\/asset\/[a-f0-9-]{36}$/i;

function lov3devLocalRoute(url) {
    if (url.origin === LOV3DEV_LOCAL) return url.pathname + url.search;
    if (url.origin === 'https://foxgenofficial.lovable.app' && /^\/api\/(?:adjuntos-(?:firma|leer)|notas|auditoria|gh-estado)$/.test(url.pathname)) {
        return url.pathname.replace('/api/gh-estado','/gh-estado') + url.search;
    }
    if (url.hostname === 'api.lov3dev.net' && url.pathname === '/functions/v1/editor-directo') {
        if (url.searchParams.has('latido')) return '/trabajar';
        if (url.searchParams.get('action') === 'limite') return '/limite';
    }
    return null;
}

async function lov3devLocalFetch(route, options) {
    const locale = typeof lov3devLanguage === 'function' ? lov3devLanguage() : "en";
    if (locale && !new URL(route, LOV3DEV_LOCAL).searchParams.has('locale')) {
        route += (route.includes('?') ? '&' : '?') + 'locale=' + encodeURIComponent(locale);
    }
    const signal = options?.signal;
    signal?.throwIfAborted();
    let body = options?.body, binary = false;
    if (body instanceof Blob) {
        if (body.size > 16 * 1024 * 1024) throw new Error(lov3devT('error.documento_limite'));
        const bytes = new Uint8Array(await body.arrayBuffer());
        let raw = '';
        for (let i=0;i<bytes.length;i+=32768) raw += String.fromCharCode(...bytes.subarray(i,i+32768));
        body = btoa(raw);
        binary = true;
    }
    signal?.throwIfAborted();

    return new Promise((resolve,reject) => {
        const port = chrome.runtime.connect({name:'lov3dev-local'});
        let controller, done = false;
        const fail = error => {
            if (done) return;
            done = true;
            if (controller) controller.error(error); else reject(error);
        };
        const close = () => {
            signal?.removeEventListener('abort',abort);
            try {port.disconnect();} catch {}
        };
        function abort() {
            fail(signal.reason || new DOMException('Aborted','AbortError'));
            close();
        }
        signal?.addEventListener('abort',abort,{once:true});
        port.onDisconnect.addListener(() => {
            void chrome.runtime.lastError;
            fail(new Error(lov3devT('error.server_error')));
            signal?.removeEventListener('abort',abort);
        });
        port.onMessage.addListener(message => {
            if (done) return;
            if (message.error) { fail(new Error(lov3devServerText(message.error) === message.error ? lov3devT('error.server_error') : lov3devServerText(message.error))); close(); return; }
            if (message.status) {
                const stream = new ReadableStream({start(c){controller=c;},cancel(){done=true;close();}});
                resolve(new Response(stream,{status:message.status,headers:message.headers}));
            } else if (message.chunk) {
                controller.enqueue(Uint8Array.from(atob(message.chunk), char=>char.charCodeAt(0)));
            } else if (message.done) {
                done = true;
                controller.close();
                close();
            }
        });
        try {port.postMessage({route,method:options?.method || 'GET',body,binary});}
        catch(error) {fail(error);close();}
    });
}

const fetch = (input, options) => {
    const url = new URL(input instanceof Request ? input.url : String(input),location.href);
    const route = lov3devLocalRoute(url);
    if (route) return lov3devLocalFetch(route,options);
    if (url.origin === 'https://api.lovable.dev' || url.origin === 'https://lovable-api.com' ||
        (url.origin === 'https://securetoken.googleapis.com' && url.pathname === '/v1/token') ||
        url.href.startsWith(chrome.runtime.getURL('')) || url.protocol === 'blob:' || url.protocol === 'data:') {
        return globalThis.fetch(input,{...options,redirect:'error'});
    }
    return Promise.reject(new Error(lov3devT('error.rota_indisponivel')));
};

async function lov3devLocalUpload(blob) {
    if (blob.size > 16 * 1024 * 1024) throw new Error(lov3devT('error.documento_limite'));
    const response = await fetch(LOV3DEV_LOCAL + '/api/adjuntos-firma',{
        method:'POST',body:JSON.stringify({tipos:[blob.type || 'application/octet-stream']})
    });
    const link = (await response.json()).enlaces?.[0];
    if (!link || !LOV3DEV_LOCAL_ASSET.test(link.subir)) throw new Error(lov3devT('error.asset_store_failed'));
    const upload = await fetch(link.subir,{method:'PUT',body:blob});
    if (!upload.ok) throw new Error('Falha ao gravar anexo local.');
    return link.publica;
}

// Hydrate local attachment images inside the original UI through the extension worker.
function lov3devLocalHydrateImages() {
    const observer = new MutationObserver(records => {
        function hydrate(img) {
            if (!LOV3DEV_LOCAL_ASSET.test(img.getAttribute('src') || '')) return;
            const source = img.getAttribute('src');
            img.removeAttribute('src');
            fetch(source).then(response=>{
                if (!response.ok) throw new Error('Anexo indisponível.');
                return response.blob();
            }).then(blob=>{
                if (!img.isConnected || img.hasAttribute('src') || !/^image\//.test(blob.type)) return;
                const object = URL.createObjectURL(blob);
                const dispose = () => URL.revokeObjectURL(object);
                img.addEventListener('load',dispose,{once:true});
                img.addEventListener('error',dispose,{once:true});
                img.src = object;
            }).catch(()=>{});
        }
        for (const record of records) {
            if (record.type === 'attributes' && record.target.tagName === 'IMG') hydrate(record.target);
            for (const node of record.addedNodes) {
                if (node.nodeType !== 1) continue;
                if (node.tagName === 'IMG') hydrate(node);
                for (const img of node.querySelectorAll('img[src]')) hydrate(img);
            }
        }
    });
    observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
}
lov3devLocalHydrateImages();

