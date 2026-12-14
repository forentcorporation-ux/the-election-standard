import {comparableHistory} from '../public/election-math.js';
// Stable small shards keep a county request from parsing a whole state's history.
export const historyShard=id=>[...String(id)].reduce((hash,c)=>(hash*31+c.charCodeAt(0))>>>0,0)%8;
const percent=(votes,total)=>(votes/total*100).toFixed(1);
const number=value=>Number(value).toLocaleString('en-US');
const shortName=name=>name?.split(/\s+/).at(-1)||'';
export function describeResult(info,place,abbreviation,year,office,record,previous,stateName=abbreviation){
 const rows=info.rows.filter(row=>Number.isFinite(row.votes)&&row.votes>=0).sort((a,b)=>b.votes-a.votes);
 const first=rows[0],second=rows[1];
 const denominator=info.denominator===undefined?info.total:info.denominator;
 const limited=rows.length!==info.rows.length||rows.length===1;
 if(!first||!info.total){
  const names=info.rows.map(row=>row.name).filter(Boolean);
  const summary=names.length?`The archive records ${names.join(', ')} for the ${year} ${office} contest in ${place}. Usable vote totals and vote shares are unavailable.`:`The source has no usable vote totals for the ${year} ${office} contest in ${place}.`;
  return {summary,description:summary};
 }
 if(!(denominator>0)||limited){
  const detail=rows.length===1?' No opposing candidate votes are itemized.':limited?' Some candidate vote counts are unavailable.':' The source total does not provide a reliable basis for candidate percentages.';
  const summary=`${first.name} received ${number(first.votes)} recorded votes in ${place}.${detail}`;
  return {summary,description:summary};
 }
 const share=percent(first.votes,denominator),runnerShare=percent(second.votes,denominator);
 const gap=(first.votes-second.votes)/denominator*100;
 const gapVotes=number(first.votes-second.votes);
 const grouped=[first,second].some(row=>row.grouped||/^(?:other(?: candidates)?|write[- ]?ins?|scatter(?:ed|ing)?)$/i.test(row.name));
 let summary,description;
 if(info.limitedBasis||info.provisional){
  const basis=info.limitedBasis?'recorded two-party tally':'reported tally for this round';
  summary=first.votes===second.votes
    ? `${first.name} and ${second.name} each received ${number(first.votes)} votes in the ${basis} in ${place}.`
    : `${first.name} led the ${basis} in ${place} with ${share}%, ahead of ${second.name} by ${gapVotes} votes.`;
  summary+=' This does not establish a final all-candidate election result.';
  description=`${place}, ${abbreviation}: ${first.name} received ${share}% in the ${basis}. View the ${year} ${office} returns.`;
 }else if(grouped){
  summary=`${first.name} received ${share}% of the combined reported vote in ${place}, compared with ${runnerShare}% for ${second.name}. These are grouped returns, not an individual candidate contest.`;
  description=`${place}, ${abbreviation}: ${first.name} ${share}% vs ${second.name} ${runnerShare}%; ${number(info.total)} reported votes.`;
 }else if(first.votes===second.votes){
  summary=`${first.name} and ${second.name} tied in ${place}, each receiving ${share}% of the reported vote.`;
  description=summary;
 }else{
  const national=office==='presidential'&&abbreviation==='U.S.';
  const outcome=national?'led the national popular vote in':'won';
  summary=`${first.name} ${outcome} ${place} with ${share}% of the reported vote, a margin of ${gap.toFixed(1)} percentage points over ${second.name} (${gapVotes} votes).`;
  description=`${shortName(first.name)} ${national?'led the popular vote in':'won'} ${place} with ${share}% to ${shortName(second.name)}’s ${runnerShare}% in the ${year} ${office} election (${number(info.total)} reported votes).`;
 }
 if(comparableHistory(record,previous)){
  const swing=record.drMargin-previous.drMargin;
  summary+=Math.abs(swing)<0.05?` Compared with ${previous.year}, the Democratic–Republican margin was essentially unchanged.`:` Compared with ${previous.year}, the Democratic–Republican margin shifted ${Math.abs(swing).toFixed(1)} percentage points toward ${swing>0?'Democrats':'Republicans'}.`;
 }
 if(Number.isFinite(record?.stateMargin)&&Number.isFinite(record.drMargin)){
  const difference=record.drMargin-record.stateMargin;
  summary+=Math.abs(difference)<0.05?` The Democratic–Republican margin matched ${stateName} statewide to within 0.1 points.`:` The local Democratic–Republican margin was ${Math.abs(difference).toFixed(1)} points more ${difference>0?'Democratic':'Republican'} than ${stateName} statewide.`;
 }
 if(!info.provisional&&!info.limitedBasis&&record?.rank)summary+=` It ranked ${record.rank} of ${record.count} ${record.areaLabel} in ${stateName} by ${record.grouped?'the gap between the two leading party totals':'winning margin'} (largest first; ties share a rank).`;
 return {summary,description};
}
