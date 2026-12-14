import {candidateMargin} from './election-math.js';
// Historical contests can have write-in winners, multiple seats, or disputed outcomes.
export const isDecidedSenateRace=race=>race.round!=='First round'&&race.outcome!=='disputed';
export function senateRaceName(race){
 return [race.special?'Special election':'Regular election',race.seatLabel,race.termEnd?'Term ending '+race.termEnd:'',race.round].filter(Boolean).join(' · ');
}
export const congressionalMargin=candidateMargin;
