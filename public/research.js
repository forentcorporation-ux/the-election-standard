const response=await fetch('./data.json');if(!response.ok)throw Error('Research unavailable');
const {rows,unit,ascending,ranges,latest}=await response.json();
const controls=document.querySelector('#research-controls'),body=document.querySelector('#research-rows'),chart=document.querySelector('#research-chart'),finding=document.querySelector('#research-finding');
const count=new Intl.NumberFormat('en-US');
const precision=value=>value.toFixed(value>0&&value<.01?3:2);
const displayUnit=unit==='pp'?'percentage points':unit;
const markedValue=row=>{
 if(row.office==='Governor'&&row.value>0&&row.value<.01)return 'under 0.01 percentage points';
 if(row.office!=='Governor'&&Number.isFinite(row.voteGap))return `${count.format(row.voteGap)} votes`;
 return `${precision(row.value)} ${displayUnit}`;
};
function select(label,options,value){const wrapper=document.createElement('label');wrapper.textContent=label+' ';const s=document.createElement('select');for(const [v,t] of options)s.add(new Option(t,v));s.value=value;wrapper.append(s);controls.append(wrapper);return s;}
const years=[...new Set(rows.map(r=>r.year))].sort((a,b)=>a-b);
const period=select('Period',rows.some(r=>r.from)?ranges.map(([a,b])=>[a+':'+b,a+'–'+b]):[['all','All years'],...years.map(y=>[String(y),String(y)])],rows.some(r=>r.from)?latest.join(':'):'all');
const office=select('Election',[['all','All available'],...[...new Set(rows.map(r=>r.office))].map(o=>[o,o])],'all');
const sort=select('Sort',[['rank','Research ranking'],['high','Highest metric'],['low','Lowest metric'],['name','Name'],['year','Latest year']],'rank');
function render(){const filtered=rows.filter(r=>(office.value==='all'||r.office===office.value)&&(r.from?period.value===r.from+':'+r.to:period.value==='all'||String(r.year)===period.value));const ranked=[...filtered].sort((a,b)=>(ascending?1:-1)*(a.value-b.value));filtered.sort((a,b)=>sort.value==='name'?a.name.localeCompare(b.name):sort.value==='year'?b.year-a.year:sort.value==='high'?b.value-a.value:sort.value==='low'?a.value-b.value:(ascending?1:-1)*(a.value-b.value));finding.textContent=ranked.length?ranked[0].name+' leads the selected ranking at '+markedValue(ranked[0])+'. '+ranked.length+' qualifying records.':'No qualifying records.';body.replaceChildren();chart.replaceChildren();for(const r of filtered.slice(0,100)){const tr=document.createElement('tr'),th=document.createElement('th'),a=document.createElement('a');th.scope='row';a.href=r.url;a.textContent=r.name;th.append(a);tr.append(th);for(const v of [r.year,r.office,precision(r.value),r.detail||'']){const td=document.createElement('td');td.textContent=v;tr.append(td);}body.append(tr);}const max=Math.max(1,...filtered.slice(0,10).map(r=>r.value));for(const r of filtered.slice(0,10)){const line=document.createElement('div');line.className='research-bar';const label=document.createElement('span');label.textContent=r.name;const track=document.createElement('div'),bar=document.createElement('i');bar.className=/Republican/.test(r.detail||'')?'red':/Democrat/.test(r.detail||'')?'blue':'neutral';bar.style.width=(r.value/max*100)+'%';track.append(bar);const value=document.createElement('span');value.textContent=precision(r.value)+' '+displayUnit;const link=document.createElement('a');link.href=r.url;link.textContent=r.name;line.append(link,track,value);chart.append(line);}}
for(const s of [period,office,sort])s.addEventListener('change',render);render();
