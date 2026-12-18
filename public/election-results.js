import {candidateColor} from './candidate-colors.js?v=party-fix-20261205';
const number = new Intl.NumberFormat('en-US');
const escape = value => String(value).replace(/[&<>"']/g, char =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function voteShare(votes,total) {
  return Number.isFinite(votes) && total > 0 ? votes / total * 100 : null;
}

export function resultHeading(place,race,summary = '') {
  return `<header class="returns-heading"><h2>${escape(place)}</h2><p>${escape(race)}</p>
    ${summary ? `<div class="returns-summary">${escape(summary)}</div>` : ''}</header>`;
}

function animatedNumber(value,precision) {
  const final = precision === undefined ? number.format(value) : value.toFixed(precision);
  return `<span class="returns-number" data-value="${value}" data-precision="${precision ?? ''}"><span>${final}</span></span>`;
}

const activeCounts = new Map();
let countFrame;

function updateCounts() {
  for (const [bar,{animation,figures}] of activeCounts) {
    const finished = !bar.isConnected || animation.playState === 'idle' || animation.playState === 'finished';
    if (finished) {
      for (const {overlay} of figures) overlay.remove();
      activeCounts.delete(bar);
      continue;
    }
    const transform = getComputedStyle(bar).transform;
    const progress = transform === 'none' ? 1 : new DOMMatrixReadOnly(transform).a;
    for (const {overlay,value,precision} of figures) {
      const current = value * progress;
      overlay.textContent = precision === '' ? number.format(Math.round(current)) : current.toFixed(Number(precision));
    }
  }
  countFrame = activeCounts.size ? requestAnimationFrame(updateCounts) : undefined;
}

document.addEventListener('animationstart',event => {
  const bar = event.target;
  if (event.animationName !== 'returns-count-start' || !bar.matches('.returns-fill')) return;
  const animation = bar.getAnimations().find(animation => animation.animationName === 'returns-fill');
  if (!animation) return;
  const figures = [...bar.parentElement.querySelectorAll('.returns-number')].map(figure => {
    // Keep the final value in the accessibility tree and reserve its width during the count.
    const overlay = document.createElement('span');
    overlay.className = 'returns-number-overlay';
    overlay.setAttribute('aria-hidden','true');
    const {value,precision} = figure.dataset;
    overlay.textContent = precision === '' ? '0' : (0).toFixed(Number(precision));
    figure.append(overlay);
    return {overlay,value:Number(value),precision};
  });
  activeCounts.set(bar,{animation,figures});
  countFrame ??= requestAnimationFrame(updateCounts);
});

export function voteRows(items,{grouped = false,decimals = 2,profileLink = null} = {}) {
  return `<div class="returns-table">
    <div class="returns-columns" aria-hidden="true"><span>${grouped ? 'Party totals' : 'Candidates'}</span><span>Votes</span></div>
    <ul aria-label="Vote totals and shares">${items.map(({name,label,party,votes,share,winner,color},index) => {
      const tone = party==='D' || party==='dem' ? 'dem' : party==='R' || party==='rep' ? 'rep' : 'other';
      if (!color && items.filter(c=>c.party===party).length>1) {
        const letter=p=>p==='dem' || p==='D' ? 'D' : p==='rep' || p==='R' ? 'R' : 'O';
        color=candidateColor({candidates:items.map(c=>[c.name,letter(c.party)])},name,letter(party));
      }
      const width = Number.isFinite(share) ? Math.min(100,Math.max(0,share)) : null;
      return `<li class="returns-row is-${tone}" style="--row-delay:${Math.min(index,6)*42}ms${/^#[0-9a-f]{6}$/i.test(color || '') ? ';--vote-edge:'+color+';--vote-color:color-mix(in srgb,'+color+' 49%,#10172c)' : ''}">
        ${width === null ? '' : `<span class="returns-fill" style="--vote-share:${width}%" aria-hidden="true"></span>`}
        <div class="returns-candidate"><strong>${profileLink?.(name) ? '<a class="candidate-profile-link" href="'+escape(profileLink(name))+'">'+escape(name)+'</a>' : escape(name)}</strong>${winner ? '<span class="returns-winner">Elected</span>' : ''}
          ${label ? `<small>${escape(label)}</small>` : ''}</div>
        <div class="returns-votes">${width === null ? '' : `<strong>${animatedNumber(width,decimals)}%</strong>`}
          <small>${Number.isFinite(votes) ? animatedNumber(votes)+' votes' : 'Votes unavailable'}</small></div>
      </li>`;
    }).join('')}</ul></div>`;
}

export function countedVotes(estimate,date) {
  const known = Number.isFinite(estimate);
  const width = known ? Math.max(0,Math.min(100,estimate)) : 0;
  if (!known && !date) return '';
  return `<div class="returns-reporting">
    ${known ? `<div class="returns-counted"><span>Est. <strong>${width}%</strong> counted</span><span class="returns-meter" aria-hidden="true"><i style="--vote-share:${width}%"></i></span></div>` : ''}
    ${date ? `<small>AP snapshot · ${escape(date)}</small>` : ''}</div>`;
}

export function attachMapResults(panel,{signal,legend} = {}) {
  const mobile = matchMedia('(max-width: 760px)');
  const slot = panel.parentElement;
  const originalParent = slot.parentElement;
  const originalNext = slot.nextElementSibling;
  const frame = slot.previousElementSibling.querySelector(':scope > .mapframe, :scope > .midterm-map-frame');
  const mobileAnchor = legend || frame;
  panel.classList.add('returns-sheet');
  function placeResults() {
    if (mobile.matches) mobileAnchor.after(slot);
    else originalParent.insertBefore(slot,originalNext);
  }
  mobile.addEventListener('change',placeResults,{signal});
  placeResults();
}

