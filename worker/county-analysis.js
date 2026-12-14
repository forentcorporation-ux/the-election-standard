import {comparableHistory} from '../public/election-math.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v).toLocaleString('en-US');
const valid=r=>r&&r.total>0&&r.runner&&!r.grouped&&!r.tied&&r.comparisonKey&&r.demVotes>0&&r.repVotes>0;
export function countyMetrics(history,record){
 const series=history.filter(r=>r.year<=record.year&&comparableHistory(record,r)).sort((a,b)=>a.year-b.year);
 const reverse=[...series].reverse();
 let streak=0;
 for(const r of reverse){if(!valid(r)||r.party!==record.party)break;streak++;}
 return {series,streak,opposing:reverse.find(r=>valid(r)&&r.party!==record.party),closest:series.filter(valid).sort((a,b)=>a.margin-b.margin||b.year-a.year)[0]};
}
export function renderCountyAnalysis(history,record){
 if(!valid(record))return '<section class="county-history"><h3>Historical analysis</h3><p>Comparable candidate-level history is unavailable for this reporting basis.</p></section>';
 const {series,streak,opposing,closest}=countyMetrics(history,record);
 if(!series.length)return '';
 const x=r=>45+(r.year-series[0].year)*510/Math.max(1,series.at(-1).year-series[0].year),y=v=>175-v*1.5;
 const points=key=>series.map(r=>x(r)+','+y(r[key]/r.total*100)).join(' ');
 const comparison=Number.isFinite(record.stateMargin)?'<p>County Democratic–Republican margin: '+record.drMargin.toFixed(1)+' pp; statewide margin: '+record.stateMargin.toFixed(1)+' pp. '+(Math.abs(record.drMargin-record.stateMargin)<0.05?'Essentially the same partisan margin.':Math.abs(record.drMargin-record.stateMargin).toFixed(1)+' percentage points more '+(record.drMargin>record.stateMargin?'Democratic':'Republican')+' than the state.')+'</p>':'<p>Comparable statewide margin unavailable for this reporting basis.</p>';
 const chart='<svg viewBox="0 0 600 205" role="img" aria-label="Historical vote shares; exact values in table below" style="width:100%;max-width:760px;height:auto">'+[0,25,50,75,100].map(v=>'<path stroke="currentColor" opacity=".2" d="M45 '+y(v)+' H555"/><text fill="currentColor" font-size="11" x="2" y="'+(y(v)+4)+'">'+v+'%</text>').join('')+'<polyline fill="none" stroke="#60a5fa" stroke-width="3" points="'+points('demVotes')+'"/><polyline fill="none" stroke="#f87171" stroke-width="3" points="'+points('repVotes')+'"/>'+series.map(r=>'<circle cx="'+x(r)+'" cy="'+y(r.demVotes/r.total*100)+'" r="3" fill="#60a5fa"/><circle cx="'+x(r)+'" cy="'+y(r.repVotes/r.total*100)+'" r="3" fill="#f87171"/>').join('')+'<text fill="currentColor" x="45" y="195">'+series[0].year+'</text><text fill="currentColor" x="555" y="195" text-anchor="end">'+series.at(-1).year+'</text></svg>';
 return '<section class="county-history"><h3>Historical partisan trends</h3><p>Democratic (blue) and Republican (red) shares of reported votes through '+record.year+'.</p>'+chart+comparison+'<p>Winning streak: '+streak+' available comparable contests for '+esc(record.party)+'. '+(opposing?'Last different-party victory: '+opposing.year+' ('+esc(opposing.winner)+').':'No different-party victory found in comparable records.')+' '+(closest?'Closest comparable contest: '+closest.year+' ('+closest.margin.toFixed(1)+' percentage points).':'')+'</p><div class="route-table"><table><caption>Historical vote shares and votes cast</caption><thead><tr><th>Year</th><th>Democratic</th><th>Republican</th><th>Votes cast</th><th>Change vs prior comparable record</th></tr></thead><tbody>'+series.map((r,i)=>'<tr><th scope="row">'+r.year+'</th><td>'+(r.demVotes/r.total*100).toFixed(1)+'%</td><td>'+(r.repVotes/r.total*100).toFixed(1)+'%</td><td>'+num(r.total)+'</td><td>'+(i?((r.total/series[i-1].total-1)*100).toFixed(1)+'%':'—')+'</td></tr>').join('')+'</tbody></table></div><p class="route-note">Available comparable records may omit elections. Vote counts are not turnout rates. Matching reporting identifiers do not establish unchanged boundaries.</p></section>';
}
