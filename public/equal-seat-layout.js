// Approximate U.S. cartogram anchors in equal-sized grid cells.
// District numbers determine tile identity, not a district's geographic position.
const anchors={
 WA:[2,1,4],OR:[0,5,3],CA:[0,8,4],NV:[6,9,2],ID:[7,4,1],MT:[11,2,2],WY:[11,7,1],UT:[8,12,2],CO:[12,12,4],AZ:[8,19,3],NM:[12,20,3],
 ND:[16,2,1],SD:[16,6,1],NE:[17,10,3],KS:[17,14,4],OK:[18,17,5],TX:[17,20,6],
 MN:[20,2,3],IA:[21,7,2],MO:[22,12,4],AR:[24,18,2],LA:[24,23,3],WI:[24,3,3],IL:[26,8,3],IN:[30,10,3],MI:[29,2,4],OH:[34,8,3],
 NY:[38,3,6],PA:[38,10,5],NJ:[44,12,4],VT:[44,1,1],NH:[47,2,2],ME:[49,0,2],MA:[45,6,3],CT:[45,10,3],RI:[49,10,2],DE:[48,18,1],MD:[44,16,4],
 KY:[30,15,6],WV:[36,15,2],VA:[38,18,6],NC:[38,22,7],TN:[28,19,9],SC:[40,25,4],GA:[34,25,4],AL:[30,24,3],MS:[27,23,2],FL:[37,30,5],AK:[3,29,1],HI:[9,29,2]
};
export function seatCells(state,count){
 const [x,y,cols]=anchors[state] || [0,43,8];
 return Array.from({length:count},(_,i)=>{
  const row=Math.floor(i/cols);
  const shift=state==='CA' ? Math.floor(row/4) : state==='FL' ? Math.floor(row/2) : 0;
  return [x+i%cols+shift,y+row];
 });
}
export function stateOutline(cells){
 const keys=new Set(cells.map(([x,y])=>x+','+y));
 let d='';
 for(const [x,y] of cells){
  if(!keys.has(x+','+(y-1)))d+=`M${x*30},${y*30}h30`;
  if(!keys.has((x+1)+','+y))d+=`M${(x+1)*30},${y*30}v30`;
  if(!keys.has(x+','+(y+1)))d+=`M${(x+1)*30},${(y+1)*30}h-30`;
  if(!keys.has((x-1)+','+y))d+=`M${x*30},${(y+1)*30}v-30`;
 }
 return d;
}
