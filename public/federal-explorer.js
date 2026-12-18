import {electionOffice,decodeElectionUrl} from './election-routing.js?v=cleanup1';
import {mountPresidential} from './app.js?v=local-insights1';
import {mountCongress} from './congress.js?v=candidate-profiles1';

const offices = new Set(['president','house','senate']);
const getOffice = electionOffice;
let main = document.querySelector('main');
let activeOffice;
let controller;
let navigation = 0;
const templates = new Map();

async function mount(root,url,signal) {
  url=await decodeElectionUrl(url);
  const office = getOffice(url);
  const options = {url,signal};
  return office === 'president' ? mountPresidential(root,options) : mountCongress(root,office,options);
}

function loadTemplate(url,office) {
  if (!templates.has(office)) {
    templates.set(office,fetch(url).then(response => {
      if (!response.ok) throw new Error('Election page unavailable');
      return response.text();
    }).then(html => new DOMParser().parseFromString(html,'text/html'))
      .catch(error => {templates.delete(office); throw error;}));
  }
  return templates.get(office);
}

async function switchOffice(url,{push = true} = {}) {
  const token = ++navigation;
  const office = getOffice(url);
  let staged, pending;
  try {
    const template = await loadTemplate(url,office);
    if (token !== navigation) return;
    staged = template.querySelector('main').cloneNode(true);
    staged.classList.add('federal-staging');
    staged.inert = true;
    main.after(staged);
    pending = new AbortController();
    const explorer = await mount(staged,url,pending.signal);
    if (token !== navigation) return;
    if (!explorer) throw new Error('Election data unavailable');
    const oldMap = main.querySelector('#map-frame');
    const mapWasVisible = oldMap.getBoundingClientRect().bottom > 0;
    const mapTop = oldMap.getBoundingClientRect().top;
    controller.abort();
    if (push) history.pushState(null,'',url);
    document.title = template.title;
    document.body.dataset.office = office;
    main.replaceWith(staged);
    main = staged;
    main.classList.remove('federal-staging');
    main.inert = false;
    controller = pending;
    activeOffice = office;
    explorer.sync();
    main.querySelector('[data-federal-office]').disabled = false;
    const officeControl = matchMedia('(max-width: 600px)').matches
      ? main.querySelector('[data-federal-office]')
      : main.querySelector('.federal-office-switcher [aria-current="page"]');
    officeControl.focus({preventScroll:true});
    if (mapWasVisible) window.scrollBy(0,main.querySelector('#map-frame').getBoundingClientRect().top-mapTop);
  } catch {
    if (token === navigation) location.assign(url);
  } finally {
    if (staged && staged !== main) {
      pending?.abort();
      staged.remove();
    }
  }
}

document.addEventListener('click',event => {
  const link = event.target.closest('.federal-office-switcher [data-explorer]');
  if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const url = new URL(link.href);
  const office = getOffice(url);
  if (!offices.has(office) || !controller) return;
  event.preventDefault();
  if (office !== activeOffice) switchOffice(url);
  else navigation++;
});
document.addEventListener('change',event => {
  const control = event.target.closest('[data-federal-office]');
  if (!control || control.value === activeOffice) return;
  const link = main.querySelector('.federal-office-switcher [data-explorer="'+control.value+'"]');
  if (link) switchOffice(new URL(link.href));
});
window.addEventListener('popstate',() => {
  if (controller) switchOffice(new URL(location.href),{push:false});
});

controller = new AbortController();
activeOffice = getOffice(new URL(location.href));
mount(main,new URL(location.href),controller.signal).then(explorer => {
  if (!explorer) return;
  explorer.sync();
  main.querySelector('[data-federal-office]').disabled = false;
});

