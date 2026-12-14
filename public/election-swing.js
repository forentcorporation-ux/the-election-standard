export function democraticMargin([rep,dem,total]) {
  return total ? (dem-rep)/total*100 : 0;
}

const normalizeArea = name => name.toLowerCase().replace(/ county$/,'').replace(/[^a-z0-9]/g,'');

export function matchReportingAreas(earlier,later) {
  if(earlier?.comparisonBlocked || later?.comparisonBlocked)return new Map();
  const previous = new Map((earlier?.rows || []).map(row=>[row[0],row]));
  return new Map((later?.rows || []).flatMap(row => {
    const [id,name,,,total] = row;
    const prior = previous.get(id);
    return total>0 && prior?.[4]>0 && normalizeArea(prior[1])===normalizeArea(name)
      ? [[id,prior.slice(2)]] : [];
  }));
}

export function swingLabel(change) {
  return Math.abs(change)<.05 ? 'No measurable swing'
    : Math.abs(change).toFixed(1)+' pp toward '+(change>0 ? 'Democrats' : 'Republicans');
}
