// Research metrics use reported votes, not turnout or inferred voter movement.
export const margin=(r,d,t)=>t>0?(d-r)/t*100:null;
export const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null;
export const comparable=r=>r.comparisonKey&&r.total>0&&r.demVotes>0&&r.repVotes>0;
export function countyResearch(records,from,to){
 const rows=records.filter(r=>r.year>=from&&r.year<=to&&comparable(r)).sort((a,b)=>a.year-b.year);
 const groups=new Map();
 for(const r of rows){if(!groups.has(r.comparisonKey))groups.set(r.comparisonKey,[]);groups.get(r.comparisonKey).push(r);}
 const series=[...groups.values()].sort((a,b)=>b.length-a.length||b.at(-1).year-a.at(-1).year)[0]||[];
 if(series.length<2)return null;
 const first=series[0],last=series.at(-1);
 let streak=0;for(const r of [...series].reverse()){if(r.tied||r.grouped||r.party!==last.party)break;streak++;}
 const relative=series.filter(r=>Number.isFinite(r.stateMargin));
 return {first,last,count:series.length,competitive:mean(series.map(r=>Math.abs(r.drMargin))),shift:last.drMargin-first.drMargin,streak,relative:mean(relative.map(r=>r.drMargin-r.stateMargin)),relativeCount:relative.length,streakYears:streak?series.slice(-streak).map(r=>r.year):[],relativeMargins:{county:mean(relative.map(r=>r.drMargin)),state:mean(relative.map(r=>r.stateMargin))}};
}
export function closestRace(rows,total){
 if(!(total>0)||rows.length<2||rows.some(r=>!Number.isFinite(r.votes)||r.votes<0)||rows.reduce((s,r)=>s+r.votes,0)!==total)return null;
 const [a,b]=[...rows].sort((a,b)=>b.votes-a.votes);
 if(a.grouped||b.grouped||/^(other candidates|write.ins?|scattering)$/i.test(a.name)||/^(other candidates|write.ins?|scattering)$/i.test(b.name))return null;
 return (a.votes-b.votes)/total*100;
}
