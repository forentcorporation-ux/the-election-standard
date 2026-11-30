import {seatCells,stateOutline} from './equal-seat-layout.js?v=compact2';
import {createMapMotion,fitBox} from './map-view.js?v=20261122';
const NS='http://www.w3.org/2000/svg';
const make=(tag,attrs,text)=>{const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);if(text)n.textContent=text;return n;};
// Every district has equal area; state tile groups form an approximate U.S. map.
export function createEqualSeats(map,onSelect,{signal}={}) {
  const motion=createMapMotion(map,()=>{},signal);
  let signature='',view=[0,0,960,625];
  function activate(e){const target=e.target.closest('[data-seat]');if(target)onSelect(target.dataset.seat,target.dataset.state);}
  map.addEventListener('click',activate,{signal});
  map.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)&&e.target.matches('[data-seat]')){e.preventDefault();activate(e);}},{signal});
  return {
    draw(items,selectedState='',selectedId='') {
      const next=JSON.stringify(items);
      if(signature!==next){
        signature=next;map.querySelector('.equal-seat-content')?.remove();
        const layer=make('g',{class:'equal-seat-content'});map.append(layer);
        const groups=new Map();
        for(const r of [...items].sort((a,b)=>a.state.localeCompare(b.state)||a.label.localeCompare(b.label,undefined,{numeric:true}))){if(!groups.has(r.state))groups.set(r.state,[]);groups.get(r.state).push(r);}
        const bounds=[];
        for(const [state,rows] of groups){
          const cells=seatCells(state,rows.length);
          bounds.push(...cells);
          const group=make('g',{'data-seat-state':state});layer.append(group);
          group.append(make('path',{d:stateOutline(cells),class:'equal-state-frame'}));
          const top=Math.min(...cells.map(c=>c[1]));
          const firstRow=cells.filter(c=>c[1]===top);
          const labelX=(Math.min(...firstRow.map(c=>c[0]))+Math.max(...firstRow.map(c=>c[0]))+1)*15;
          group.append(make('text',{x:labelX,y:top*30-12,'text-anchor':'middle',class:'equal-state-label'},state));
          rows.forEach((r,i)=>{
            const [cx,cy]=cells[i];const tx=cx*30+1.25,ty=cy*30+1.25;
            const tile=make('g',{'data-seat':r.id,'data-state':r.state,role:'button',tabindex:0,'aria-label':r.title,'aria-pressed':'false',class:'equal-seat'});
            tile.append(make('rect',{x:tx,y:ty,width:27.5,height:27.5,rx:3,fill:r.fill}));
            tile.append(make('text',{x:tx+13.75,y:ty+18,'text-anchor':'middle',class:'equal-seat-label'},r.label));
            tile.append(make('title',{},r.title));group.append(tile);
          });

        }
        view=[-24,-48,(Math.max(...bounds.map(c=>c[0]))+1)*30+40,(Math.max(...bounds.map(c=>c[1]))+1)*30+82];
      }
      map.classList.toggle('equal-national',!selectedState);
      map.querySelectorAll('[data-seat]').forEach(n=>{const active=n.dataset.seat===selectedId && n.dataset.state===selectedState;n.classList.toggle('active',active);n.setAttribute('aria-pressed',String(active));});
      map.querySelectorAll('[data-seat-state]').forEach(n=>n.classList.toggle('selected-state',n.dataset.seatState===selectedState));
      const group=[...map.querySelectorAll('[data-seat-state]')].find(n=>n.dataset.seatState===selectedState);
      motion(group ? fitBox(group.getBBox(),[0,0,960,625],{padding:1.7,minimum:280,maximum:1800}) : view);
    }
  };
}
