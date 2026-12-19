// Render precomputed Census geography and official office snapshots. No third-party
// map tiles, visitor geolocation, remote API requests, or JavaScript required.
import {esc} from './candidate-research-render.mjs';
const link=(url,label,cls='')=>'<a href="'+esc(url)+'"'+(cls?' class="'+cls+'"':'')+'>'+esc(label)+'</a>';
const phoneLink=phone=>link('tel:+1'+phone.replace(/\D/g,''),phone,'constituent-phone');
const ordinal=n=>n+(n===1?'st':n===2?'nd':n===3?'rd':'th');
const validBounds=b=>Array.isArray(b)&&b.length===4&&b.every(Number.isFinite)&&b[2]>b[0]&&b[3]>b[1];
function fit(bounds,ratio=1.48,pad=.12){
 if(!validBounds(bounds))throw new Error('Invalid congressional map bounds');
 const [x0,y0,x1,y1]=bounds,cx=(x0+x1)/2,cy=(y0+y1)/2;
 let w=(x1-x0)*(1+2*pad),h=(y1-y0)*(1+2*pad);
 if(w/h<ratio)w=h*ratio;else h=w/ratio;
 return [cx-w/2,cy-h/2,w,h];
}
const fmt=n=>Number(n.toFixed(3));
function viewport(v){return v.map(fmt).join(' ')}
function pathShape(d,selected,detail=false){
 return '<path data-geoid="'+esc(d.geoid)+'" class="'+(selected?'constituent-map-selected':'constituent-map-neighbor')+'" d="'+esc(detail?d.path:d.contextPath)+'" fill-rule="evenodd" vector-effect="non-scaling-stroke"/>';
}
function visible(bounds,v){
 return bounds[0]<v[0]+v[2]&&bounds[2]>v[0]&&bounds[1]<v[1]+v[3]&&bounds[3]>v[1];
}
// Keep text large enough for narrow mobile layouts; skip colliding labels, never
// shift the actual city point. These are Census representative points, not every
// neighborhood or a claim that the entire named city lies in the district.
function cityLabels(places,v,limit=6){
 const [x,y,w,h]=v,scale=w/640,font=20*scale,rad=3.7*scale,placed=[],labels=[];
 for(const p of places){
  if(labels.length>=limit)break;
  const [px,py]=p.position;
  if(px<x||px>x+w||py<y||py>y+h)continue;
  const textw=p.name.length*font*.58, gap=rad+5*scale;
  // Try right, left, above and below, rejecting label overlap and clipped text.
  const candidates=[[px+gap,py+font*.35,'start'],[px-gap,py+font*.35,'end'],[px,py-gap,'middle'],[px,py+gap+font*.8,'middle']];
  for(const [tx,ty,anchor] of candidates){
   const left=anchor==='start'?tx:anchor==='end'?tx-textw:tx-textw/2;
   const rect=[left-2*scale,ty-font,left+textw+2*scale,ty+font*.3];
   if(rect[0]<x+4*scale||rect[2]>x+w-4*scale||rect[1]<y+4*scale||rect[3]>y+h-4*scale||placed.some(v=>rect[0]<v[2]&&rect[2]>v[0]&&rect[1]<v[3]&&rect[3]>v[1]))continue;
   placed.push(rect);
   labels.push('<g><circle cx="'+fmt(px)+'" cy="'+fmt(py)+'" r="'+fmt(rad)+'" class="constituent-city-dot"/><text x="'+fmt(tx)+'" y="'+fmt(ty)+'" text-anchor="'+anchor+'" font-size="'+fmt(font)+'" stroke-width="'+fmt(3.5*scale)+'" class="constituent-city-label">'+esc(p.name)+'</text></g>');
   break;
  }
 }
 return labels.join('');
}
export function congressionalMap(r,g){
 const isHouse=r.office==='house',key=String(r.district),district=isHouse?g?.districts?.[key]:null;
 if(g?.state!=='WA'||g.congress!==119||Object.keys(g.districts||{}).length!==10||(isHouse&&(district?.geoid!=='53'+key.padStart(2,'0')||!district.path)))throw new Error('Invalid 119th Congress district dataset for '+r.slug);
 const label=isHouse?'Washington’s '+ordinal(r.district)+' Congressional District':'Washington State';
 const all=Object.values(g.districts),v=fit(isHouse?district.bounds:g.bounds,1.48,.15);
 const shapes=isHouse?all.filter(d=>d!==district&&visible(d.bounds,v)).map(d=>pathShape(d,false)).join('')+pathShape(district,true,true):all.map(d=>pathShape(d,true)).join('');
 const cities=cityLabels(isHouse?district.places:g.places,v,isHouse?6:7);
 const main='<svg class="constituent-primary-map" viewBox="'+viewport(v)+'" role="img" aria-label="'+esc(label+' — highlighted represented area with selected city locations')+'" preserveAspectRatio="xMidYMid meet"><title>'+esc(label)+'</title>'+shapes+cities+'</svg>';
 const loc=isHouse?'<div class="constituent-context"><svg class="constituent-locator-map" viewBox="'+viewport(fit(g.bounds,1.55,.06))+'" role="img" aria-label="Location of congressional district '+r.district+' within Washington">'+all.filter(d=>d!==district).map(d=>pathShape(d,false)).join('')+pathShape(district,true)+'</svg><span>Location in Washington</span></div>':'';
 return '<div class="constituent-map-card"><div class="constituent-map-heading"><span class="constituent-geography-label">'+esc(isHouse?'U.S. House · WA-'+key.padStart(2,'0'):'U.S. Senate · Statewide')+'</span><h3>'+esc(label)+'</h3><p>'+esc(isHouse?'The highlighted area is the district represented by '+r.name+'.':r.name+' represents the entire state of Washington.')+'</p></div><figure><div class="constituent-map-frame">'+main+'</div><figcaption class="constituent-map-caption"><div><span class="constituent-map-key"><i></i>'+esc(isHouse?'Represented district':'State represented')+'</span><span class="constituent-map-note">Selected cities · North is up</span></div>'+loc+'</figcaption></figure><p class="constituent-map-source">119th Congress (2025–2027) · '+link('https://www.census.gov/geographies/mapping-files/2024/geo/carto-boundary-file.html','U.S. Census boundaries')+' · '+link('https://www.census.gov/geographies/reference-files/2024/geo/gazetter-file.html','City locations')+'</p><p class="constituent-map-note">Map is generalized for display. '+(isHouse?link('https://www.house.gov/representatives/find-your-representative','Check your address with the House district finder'):link('https://www.senate.gov/senators/senators-contact.htm','Senate contact directory'))+'</p></div>';
}
function officeCard(o,label,note=''){
 if(!o?.city||!Array.isArray(o.address)||!o.address.length)return '';
 return '<article class="constituent-office"><div><span class="constituent-office-type">'+esc(label)+'</span><h4>'+esc(o.city)+'</h4></div><address>'+o.address.map(esc).join('<br>')+'</address>'+(o.phone?phoneLink(o.phone):'')+(note?'<p class="constituent-map-note">'+esc(note)+'</p>':'')+'</article>';
}
export function constituentPanel(r,geometry,contact,officeData,reviewed){
 const map=congressionalMap(r,geometry),official=contact?.website;
 const contactForm=officeData?.contact;
 const dc=officeData?.dc|| (contact?.office?{city:'Washington, D.C.',address:[contact.office],phone:contact.phone}:null);
 const local=officeData?.local||[];
 const actions=(contactForm?link(contactForm,'Send a message','constituent-action-primary'):'')+(officeData?.casework?link(officeData.casework,'Help with a federal agency','constituent-action-secondary'):'')+(official?link(official,'Official website','constituent-action-secondary'):'');
 return '<div class="constituent-layout">'+map+'<section class="constituent-contact-card" aria-label="Official contact details"><h3>Contact '+esc(r.name)+'</h3><p>Contact the official congressional office directly. For help with a federal agency, contact a Washington office.</p><div class="constituent-actions">'+actions+'</div>'+(local.length?'<h4 class="constituent-offices-heading">Washington offices</h4><div class="constituent-office-list">'+local.map(o=>officeCard(o,'Local office')).join('')+'</div>':'<p class="constituent-map-note">Check the official website for local office information.</p>')+(dc?'<h4 class="constituent-offices-heading">Washington, D.C.</h4>'+officeCard(dc,'Capitol office',officeData?.dcNote||''):'')+'<p class="constituent-map-source">'+(officeData?.source?link(officeData.source,'Official office listing')+(reviewed?' · Reviewed '+esc(reviewed):''):contact?.source?link(contact.source,'Official Congress.gov record'):'')+' · Call ahead to confirm visiting hours or appointment requirements.</p></section></div>';
}
