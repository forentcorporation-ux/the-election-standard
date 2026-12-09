// Seat arithmetic is shared by the two chamber scoreboards. Election wins must
// never be presented as the full sitting legislature or organizational control.
export function chamberPresentation(counts,{historical=false,size,state}={}) {
  const [dem,rep,other=0,vacant=0]=counts;
  const total=dem+rep+other+vacant;
  const majority=Math.floor(total/2)+1;
  if(historical)return {total,majority,tone:'neutral',status:'Reported seats won',center:total,caption:'reported wins',footer:size?`${size} chamber seats · election wins shown`:'Election wins only',context:'Historical election returns · not full chamber composition'};
  if(state==='NE')return {total,majority,tone:'neutral',status:'Nonpartisan',center:majority,caption:'seats for a majority',footer:`${total} officially nonpartisan seats`,context:'Full chamber snapshot'};
  const party=dem>=majority?'Democrats':rep>=majority?'Republicans':null;
  const tone=party==='Democrats'?'dem':party==='Republicans'?'rep':'neutral';
  return {total,majority,tone,status:state==='AK'?'Party affiliation':party?`${tone==='dem'?'Democratic':'Republican'} majority`:'No party majority',center:majority,caption:'seats for a majority',footer:state==='AK'?'Party totals; coalition leadership may differ.':party?`${party}: ${Math.max(dem,rep)-majority} seats above the threshold`:`Neither major party holds ${majority} seats.`,context:'Full chamber snapshot'};
}
