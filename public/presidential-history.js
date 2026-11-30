// Candidate order matches archived [Republican, Democratic, total] vote arrays.
export const presidentialCandidates = {
  1928:['Herbert Hoover','Al Smith'],1932:['Herbert Hoover','Franklin D. Roosevelt'],
  1936:['Alf Landon','Franklin D. Roosevelt'],1940:['Wendell Willkie','Franklin D. Roosevelt'],
  1944:['Thomas E. Dewey','Franklin D. Roosevelt'],1948:['Thomas E. Dewey','Harry S. Truman'],
  1952:['Dwight D. Eisenhower','Adlai Stevenson'],1956:['Dwight D. Eisenhower','Adlai Stevenson'],
  1960:['Richard Nixon','John F. Kennedy'],1964:['Barry Goldwater','Lyndon B. Johnson'],
  1968:['Richard Nixon','Hubert Humphrey'],1972:['Richard Nixon','George McGovern'],
  1976:['Gerald Ford','Jimmy Carter'],1980:['Ronald Reagan','Jimmy Carter'],
  1984:['Ronald Reagan','Walter Mondale'],1988:['George H. W. Bush','Michael Dukakis'],
  1992:['George H. W. Bush','Bill Clinton'],1996:['Bob Dole','Bill Clinton'],
  2000:['George W. Bush','Al Gore'],2004:['George W. Bush','John Kerry'],
  2008:['John McCain','Barack Obama'],2012:['Mitt Romney','Barack Obama'],
  2016:['Donald Trump','Hillary Clinton'],2020:['Donald Trump','Joe Biden'],
  2024:['Donald Trump','Kamala Harris'],
};
export const presidentialYears = Object.keys(presidentialCandidates).map(Number);
export function presidentialRows(year,totals,extras=[],state='') {
  const [r,d,t] = totals || [0,0,0];
  const [rep,dem] = presidentialCandidates[year];
  const rows = [
    {party:'rep',name:rep,label:'Republican',votes:r},
    {party:'dem',name:year===1960 && state==='01' ? 'Kennedy / unpledged electors' : dem,label:year===1960 && state==='01' ? 'Democratic electors' : 'Democratic',votes:d},
    ...extras,
  ].sort((a,b)=>b.votes-a.votes);
  const other = t-r-d-extras.reduce((sum,c)=>sum+c.votes,0);
  if (other>0) rows.push({party:'other',name:'Other candidates',label:'Third-party & write-in',votes:other});
  return rows;
}
export function presidentialOutcome(year,totals,extras=[],state='') {
  if (!totals?.[2]) return {name:'No election',party:'',margin:0,gap:0};
  const rows = presidentialRows(year,totals,extras,state).filter(row=>row.name!=='Other candidates');
  const gap = rows[0].votes-(rows[1]?.votes || 0);
  return {name:gap ? rows[0].name : 'Tie',party:gap ? rows[0].party : '',margin:gap/totals[2]*100,gap};
}
