import {comparableHistory} from '../public/election-math.js';
// Stable small shards keep a county request from parsing a whole state's history.
export const historyShard=id=>[...String(id)].reduce((hash,c)=>(hash*31+c.charCodeAt(0))>>>0,0)%8;
const percent=(votes,total)=>(votes/total*100).toFixed(1);
const number=value=>Number(value).toLocaleString('en-US');
const shortName=name=>name?.split(/\s+/).at(-1)||'';
export function describeResult(info,place,abbreviation,year,office,record,previous,stateName=abbreviation){
 const rows=[...info.rows].sort((a,b)=>b.votes-a.votes),first=rows[0],second=rows[1];
 if(!first||!info.total)return null;
 const share=percent(first.votes,info.total),runnerShare=second?percent(second.votes,info.total):null;
 const gap=second?(first.votes-second.votes)/info.total*100:null;
 const grouped=Boolean(first.grouped||second?.grouped||first.name==='Other candidates');
 let summary,description;
 if(second&&first.votes===second.votes){
  summary=`${first.name} and ${second.name} tied in ${place}, each receiving ${share}% of the reported vote.`;
  description=`${first.name} and ${second.name} tied at ${share}% in ${place}, ${abbreviation} (${number(info.total)} votes). View ${year} ${office} results and history.`;
 }else if(info.limitedBasis||info.provisional){
  const basis=info.limitedBasis?'recorded two-party tally':'reported tally for this round';
  summary=`${first.name} led the ${basis} in ${place} with ${share}%${second?`, ahead of ${second.name} by ${gap.toFixed(1)} percentage points`:''}. This does not establish a final all-candidate election result.`;
  description=`${place}, ${abbreviation}: ${first.name} led the ${basis} with ${share}%. View the ${year} ${office} returns and coverage notes.`;
 }else if(grouped){
  summary=`${first.name} received ${share}% of the combined reported vote in ${place}${second?`, compared with ${runnerShare}% for ${second.name}`:''}. These are grouped returns, not an individual candidate contest.`;
  description=`${place}, ${abbreviation}: ${first.name} ${share}%${second?` vs ${second.name} ${runnerShare}%`:''}; ${number(info.total)} votes. View ${year} ${office} returns and history.`;
 }else{
  summary=`${first.name} won ${place} with ${share}% of the reported vote${second?`, a margin of ${gap.toFixed(1)} percentage points over ${second.name}`:''}.`;
  if(!second)summary+=' No opposing candidate votes are itemized in this archive.';
  description=`${shortName(first.name)} won ${place}, ${abbreviation} with ${share}%${second?` to ${shortName(second.name)}’s ${runnerShare}%`:''} (${number(info.total)} votes). Explore full ${year} ${office} results, county swing, and election history.`;
 }
 if(comparableHistory(record,previous)){
  const swing=record.drMargin-previous.drMargin;
  summary+=Math.abs(swing)<0.05?` Compared with ${previous.year}, the Democratic–Republican margin was essentially unchanged.`:` Compared with ${previous.year}, the Democratic–Republican margin shifted ${Math.abs(swing).toFixed(1)} percentage points toward ${swing>0?'Democrats':'Republicans'}.`;
 }
 if(record?.rank)summary+=` It ranked ${record.rank} of ${record.count} ${record.areaLabel} in ${stateName} by ${record.grouped?'the gap between the two leading party totals':'winning margin'} (largest first; ties share a rank).`;
 return {summary,description};
}
