'use strict';

const lov3devVoice = (()=>{
    const button=document.getElementById('btn-microfone');
    const input=document.getElementById('entrada');
    const status=document.getElementById('voz-status');
    const permission=document.getElementById('voz-permissao');
    const formats=new Set(['webm','mp3','mpeg','mpga','mp4','m4a','wav']);
    let recorder, stream, timer, busy=false, projectId=()=>null;

    function message(key) {
        status.dataset.lov3devText=key;
        status.textContent=lov3devT(key);
        status.hidden=false;
    }

    function setBusy(value) {
        busy=value;
        button.disabled=value;
    }

    function buttonLabel(key) {
        button.dataset.lov3devTitle=button.dataset.lov3devLabel=key;
        lov3devLocalize(button);
    }

    function release() {
        clearTimeout(timer);
        stream?.getTracks().forEach(track=>track.stop());
        stream=null;
        recorder=null;
        button.setAttribute('aria-pressed','false');
        buttonLabel('voice.record');
    }

    async function appendAudio(audio,format,project) {
        if(!formats.has(format)) throw new Error('voice.format');
        if(!audio.size) throw new Error('voice.empty');
        message('voice.working');
        const response=await lov3devLocalFetch('/audio/transcrever?traduzir=1&formato='+format,{
            method:'POST',body:audio,signal:AbortSignal.timeout(130000)
        });
        const result=await response.json();
        if(!response.ok || !result.texto) throw new Error(({400:'voice.empty',401:'license.accessDenied',415:'voice.format',422:'voice.silent',503:'voice.unavailable'})[response.status] || 'voice.failed');
        if(project!==projectId()) throw new Error('voice.project');
        const separator=input.value && !/\s$/.test(input.value)?' ':'';
        input.value+=separator+result.texto;
        input.dispatchEvent(new Event('input',{bubbles:true}));
        input.focus();
        input.setSelectionRange(input.value.length,input.value.length);
        message('voice.inserted');
    }

    async function files(list) {
        if(busy || recorder) return message('voice.busy');
        const project=projectId();
        setBusy(true);
        try {
            for(const file of list) await appendAudio(file,file.name.split('.').pop().toLowerCase(),project);
        } catch(error) {message(Object.hasOwn(LOV3DEV_TEXT,error.message)||error.message==='license.accessDenied'?error.message:'voice.failed');}
        finally {setBusy(false);}
    }

    button.addEventListener('click',async ()=>{
        if(recorder?.state==='recording') {
            setBusy(true);
            recorder.stop();
            return;
        }
        if(busy) return;
        setBusy(true);
        permission.hidden=true;
        const project=projectId();
        try {
            stream=await navigator.mediaDevices.getUserMedia({audio:true});
            const mime=['audio/webm;codecs=opus','audio/webm','audio/mp4'].find(type=>MediaRecorder.isTypeSupported(type));
            recorder=new MediaRecorder(stream,mime?{mimeType:mime}:undefined);
            const chunks=[];
            let failed=false;
            recorder.addEventListener('dataavailable',event=>{if(event.data.size) chunks.push(event.data);});
            recorder.addEventListener('error',()=>{
                failed=true;
                release();
                setBusy(false);
                message('voice.failed');
            },{once:true});
            recorder.addEventListener('stop',async event=>{
                if(failed) return;
                const type=event.target.mimeType;
                release();
                setBusy(true);
                try {await appendAudio(new Blob(chunks,{type}),type.includes('mp4')?'mp4':'webm',project);}
                catch(error) {message(Object.hasOwn(LOV3DEV_TEXT,error.message)||error.message==='license.accessDenied'?error.message:'voice.failed');}
                finally {setBusy(false);}
            },{once:true});
            recorder.start(1000);
            timer=setTimeout(()=>{if(recorder?.state==='recording'){setBusy(true);recorder.stop();}},120000);
            button.setAttribute('aria-pressed','true');
            buttonLabel('voice.stop');
            message('voice.recording');
            setBusy(false);
        } catch(error) {
            release();
            permission.hidden=error.name!=='NotAllowedError';
            message(error.name==='NotAllowedError'?'voice.denied':'voice.unavailable');
            setBusy(false);
        }
    });
    window.addEventListener('pagehide',release,{once:true});
    return {files,project(getProject){projectId=getProject;}};
})();
