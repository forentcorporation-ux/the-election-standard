// Historical contests can have write-in winners, multiple seats, or disputed outcomes.
export const isDecidedSenateRace=race=>race.round!=='First round'&&race.outcome!=='disputed';
export function senateRaceName(race){
 return [race.special?'Special election':'Regular election',race.seatLabel,race.termEnd?'Term ending '+race.termEnd:'',race.round].filter(Boolean).join(' · ');
}
export function congressionalMargin(race){
 const [first,second]=race.candidates.filter(c=>Number.isFinite(c[3]));
 return first&&second&&race.total>0?(first[3]-second[3])/race.total*100:null;
}
