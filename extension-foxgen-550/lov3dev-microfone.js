'use strict';

const permissionButton=document.querySelector('button');
const permissionStatus=document.querySelector('[role="status"]');
permissionButton.addEventListener('click',async ()=>{
    permissionButton.disabled=true;
    try {
        const stream=await navigator.mediaDevices.getUserMedia({audio:true});
        stream.getTracks().forEach(track=>track.stop());
        permissionStatus.dataset.lov3devText='voice.allowed';
        lov3devLocalize(permissionStatus);
    } catch {
        permissionStatus.dataset.lov3devText='voice.denied';
        lov3devLocalize(permissionStatus);
        permissionButton.disabled=false;
    }
});
