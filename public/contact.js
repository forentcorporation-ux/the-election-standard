const form=document.querySelector('#contact-form');
const status=document.querySelector('#report-status');
const preview=document.querySelector('#report-preview');
const params=new URLSearchParams(location.search);
try {
 const raw=sessionStorage.getItem('tes-report-context');
 sessionStorage.removeItem('tes-report-context');
 if(raw&&!location.search){
  const context=JSON.parse(raw);
  if(Date.now()-context.created<300000)for(const key of ['type','office','year','area','page'])if(typeof context[key]==='string')params.set(key,context[key]);
 }
} catch { /* The form remains usable without browser storage. */ }
const labels={suggestion:'Suggestion or feature idea',data:'Election data correction',article:'Article or graphic correction',bug:'Website or accessibility issue',general:'Question or feedback',privacy:'Privacy request'};
for(const field of ['type','office','year','area','page']){
 const input=form.elements.namedItem(field),value=params.get(field);
 if(value&&(field!=='type'||Object.hasOwn(labels,value)))input.value=value.slice(0,input.maxLength>0?input.maxLength:2000);
}
const details=document.querySelector('#report-details');
function revealDetails(){
 if(['data','article','bug'].includes(form.elements.type.value)||['office','year','area','page'].some(field=>form.elements.namedItem(field).value.trim()))details.open=true;
}
form.elements.type.addEventListener('change',revealDetails);
revealDetails();
function report(){
 const value=name=>form.elements.namedItem(name).value.trim();
 return ['The Election Standard — '+labels[value('type')],
 ...(value('name')?['From: '+value('name')]:[]),
 ...[['Office / section','office'],['Election year','year'],['State / county / district','area'],['Page','page']].flatMap(([label,key])=>value(key)?[label+': '+value(key)]:[]),
 '',value('message')||'(Write your message here.)',...(value('source')?['','Supporting source: '+value('source')]:[])].join('\n');
}
function update(){preview.textContent=report();status.textContent='';}
form.addEventListener('input',update);update();
form.addEventListener('submit',event=>{
 event.preventDefault();
 if(!form.reportValidity())return;
 const subject='The Election Standard: '+labels[form.elements.type.value];
 location.href='mailto:forentcorporation@gmail.com?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(report());
 status.textContent='Your email draft is ready to open. Review and send it in your email app; this website has not sent your message. If no app opens, copy your message and email forentcorporation@gmail.com.';
});
document.querySelector('#report-copy').addEventListener('click',async()=>{
 if(!form.reportValidity())return;
 try{await navigator.clipboard.writeText(report());status.textContent='Message copied. Paste it into an email to forentcorporation@gmail.com. Nothing has been sent.';}
 catch{document.querySelector('.report-preview').open=true;status.textContent='Clipboard access was unavailable. Select and copy your message from the preview below.';}
});
document.querySelector('#report-download').addEventListener('click',()=>{
 if(!form.reportValidity())return;
 const blob=new Blob([report()],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='election-standard-message.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 status.textContent='Message downloaded to your device. Attach it to an email to forentcorporation@gmail.com. Nothing has been sent.';
});
