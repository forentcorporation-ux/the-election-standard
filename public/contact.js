const form=document.querySelector('#contact-form');
const status=document.querySelector('#report-status');
const preview=document.querySelector('#report-preview');
const params=new URLSearchParams(location.search);
const labels={data:'Election data correction',article:'Article or graphic correction',bug:'Website or accessibility issue',general:'General question',privacy:'Privacy request'};
for(const field of ['type','office','year','area','page']){
 const input=form.elements.namedItem(field),value=params.get(field);
 if(value&&(field!=='type'||Object.hasOwn(labels,value)))input.value=value.slice(0,input.maxLength>0?input.maxLength:2000);
}
function report(){
 const value=name=>form.elements.namedItem(name).value.trim();
 return ['The Election Standard — '+labels[value('type')],
 ...[['Office / section','office'],['Election year','year'],['State / county / district','area'],['Page','page']].flatMap(([label,key])=>value(key)?[label+': '+value(key)]:[]),
 '',value('message')||'(Describe the issue here.)',...(value('source')?['','Supporting source: '+value('source')]:[])].join('\n');
}
function update(){preview.textContent=report();status.textContent='';}
form.addEventListener('input',update);update();
form.addEventListener('submit',event=>{
 event.preventDefault();
 if(!form.reportValidity())return;
 const subject='The Election Standard: '+labels[form.elements.type.value];
 location.href='mailto:forentcorporation@gmail.com?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(report());
 status.textContent='Email draft requested. Review and send it in your email app; this website has not submitted your report. If no app opens, copy the report and email forentcorporation@gmail.com.';
});
document.querySelector('#report-copy').addEventListener('click',async()=>{
 if(!form.reportValidity())return;
 try{await navigator.clipboard.writeText(report());status.textContent='Report copied. Paste it into an email to forentcorporation@gmail.com. Nothing has been submitted.';}
 catch{document.querySelector('.report-preview').open=true;status.textContent='Clipboard access was unavailable. Select and copy the report from the preview below.';}
});
document.querySelector('#report-download').addEventListener('click',()=>{
 if(!form.reportValidity())return;
 const blob=new Blob([report()],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='election-standard-report.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 status.textContent='Report downloaded to your device. Attach it to an email to forentcorporation@gmail.com. Nothing has been submitted.';
});
