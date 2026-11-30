const paths = {
  president:'./president.html',legislature:'./legislature.html',governor:'./governor.html',
  house:'./house.html',senate:'./senate.html',overview:'./states.html',compare:'./compare.html',
};

export function explorerUrl(target,state,year) {
  const url = new URL(paths[target],location.href);
  if (state) url.searchParams.set('state',state);
  if (target==='compare') return url;
  const supported = target === 'president' ? year >= 1928 && year % 4 === 0 && year <= 2024
    : target === 'house' ? year >= 2004 && year % 2 === 0 && year <= 2024
    : target === 'senate' ? year >= 2004 && year <= 2024 && (year % 2 === 0 || year === 2021) : year >= 2004 && year <= 2025;
  if (supported && year !== 2024) url.searchParams.set('year',year);
  return url;
}

export function syncExplorerLink(target,state,year) {
  for (const link of document.querySelectorAll('[data-explorer="'+target+'"]')) {
    const url = explorerUrl(target,state,year);
    if (link.dataset.compareSection==='state') url.searchParams.set('section','state');
    link.href = url;
  }
}

export function filterStateOptions(picker,codes,selected) {
  const available = new Set(codes);
  for (const option of picker.options) {
    option.hidden = Boolean(option.value && !available.has(option.value));
    option.disabled = option.hidden && option.value !== selected;
  }
  picker.value = selected;
}
