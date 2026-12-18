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
export function profileUrl(name,office,state) {
 if (String(state)!=='53') return null;
 const text=String(name??'').trim();
 const key=normalize(text.includes(',') ? text.split(',').map(x=>x.trim()).reverse().join(' ') : text);
 const match=identities.find(([,chamber,...names])=>chamber===office && names.some(n=>normalize(n)===key));
 return match ? '/candidates/'+match[0] : null;
}
export function profileName(name,office,state,escape) {
 const path=profileUrl(name,office,state);
 return path ? '<a class="candidate-profile-link" href="'+path+'">'+escape(name)+'</a>' : escape(name);
}
