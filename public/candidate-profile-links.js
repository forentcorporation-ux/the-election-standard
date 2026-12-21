// Stable, explicit identities. Never infer identity from a surname or party.
export const identities = [
 ['suzan-delbene','house','Suzan DelBene','Suzan K DelBene','Suzan Kay DelBene'],
 ['rick-larsen','house','Rick Larsen','Richard Larsen','Richard Ray Larsen'],
 ['marie-gluesenkamp-perez','house','Marie Gluesenkamp Perez','Marie Gluesenkamp-Perez'],
 ['dan-newhouse','house','Dan Newhouse','Daniel Newhouse','Daniel Milton Newhouse'],
 ['michael-baumgartner','house','Michael Baumgartner','Mike Baumgartner'],
 ['emily-randall','house','Emily Randall'],
 ['pramila-jayapal','house','Pramila Jayapal'],
 ['kim-schrier','house','Kim Schrier','Kimberly Schrier','Kimberly Merle Schrier'],
 ['adam-smith','house','Adam Smith','D Adam Smith','David Adam Smith'],
 ['marilyn-strickland','house','Marilyn Strickland'],
 ['maria-cantwell','senate','Maria Cantwell','Maria E Cantwell','Maria Ellen Cantwell'],
 ['patty-murray','senate','Patty Murray','Patricia Murray','Patricia Lynn Murray'],
];
const normalize = name => String(name ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\./g,'').replace(/[^a-z0-9]+/g,' ').trim();
export function profileName(name,office,state,escape) {
 const path=profileUrl(name,office,state);
 return path ? '<a class="candidate-profile-link" href="'+path+'">'+escape(name)+'</a>' : escape(name);
}
import national from './national-identities.js';
const index = new Map();
function keys(name) {
 const text=String(name??'').trim();
 const parts=text.replace(/,?\s+(jr\.?|sr\.?|ii|iii|iv)$/i,'').split(',');
 const key=normalize(parts.length===2?parts.reverse().join(' '):parts.join(' '));
 return [key,key.replace(/\b[a-z] /g,'').trim()];
}
for(const [code,office,slug,names] of [...national,...identities.map(([slug,office,...names])=>['53',office,slug,names])]){
 for(const n of names)for(const k of keys(n)){
  if(!k.includes(' '))continue;
  const id=[code,office,k].join('|');
  index.set(id,index.has(id)&&index.get(id)!==slug?null:slug);
 }
}
export function profileUrl(name,office,state) {
 for(const k of keys(name)){
  const slug=index.get([state,office,k].join('|'));
  if(slug)return '/candidates/'+slug;
 }
 return null;
}
