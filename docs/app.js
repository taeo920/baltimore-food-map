import { icon } from './icons.js';
import { restaurantMap } from './map.js';

const $ = selector => document.querySelector(selector);
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const normalize = value => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g,'').replace(/&/g,' and ');
const statusNames = {want:'Want to go',visited:'Visited',favorite:'Favorites'};
const statusIcons = {want:'bookmark',visited:'check',favorite:'heart'};
const key = 'baltimore-food-map.lists.v1';
const taxonomies = {cuisine:['Cuisine','utensils'],price:['Price','dollar-sign'],diet:['Diet','leaf'],tags:['Tags','tag']};
const selection = {cuisine:new Set(), diet:new Set(), tags:new Set()};
let priceMin=1, priceMax=4, myPlaces=false, status='all', activeId=null, opener=null, data=[], atlas;
let memoryOnly=false;
function readSaved(){
  try {
    const obj=JSON.parse(localStorage.getItem(key)||'{}');
    if(!obj || typeof obj!=='object' || Array.isArray(obj))return {};
    return Object.fromEntries(Object.entries(obj).filter(([,v])=>Array.isArray(v)).map(([k,v])=>[k,v.filter(s=>Object.hasOwn(statusNames,s))]));
  } catch {return {};}
}
let saved=readSaved();

function priceGraphic(tier){
  return '<span class="price-graphic" aria-label="Estimated price tier '+tier+' of 4"><span aria-hidden="true">'+
    '$'.repeat(tier)+'<span class="price-dim">'+'$'.repeat(4-tier)+'</span></span></span>';
}
function taxValue(p,field){return field==='cuisine'?[p.cuisine]:p[field];}
function initFilters(){
  $('#filters').innerHTML=Object.entries(taxonomies).map(([field,[label,glyph]])=>{
    const options=field==='price' ? [ ['min','Minimum',1],['max','Maximum',4] ].map(([id,name,value])=>
      '<label class="range-row">'+name+'<output id="value-'+id+'">'+ '$'.repeat(value)+'</output><input type="range" min="1" max="4" step="1" value="'+value+'" id="price-'+id+'" aria-label="'+name+' price tier"></label>').join('')
      : [...new Set(data.flatMap(p=>taxValue(p,field)))].sort().map(v=>'<label class="check-row"><input type="checkbox" value="'+esc(v)+'" data-field="'+field+'">'+esc(v)+'</label>').join('');
    return '<details class="filter" data-key="'+field+'"><summary>'+icon(glyph)+'<span class="filter-name">'+label+'</span>'+icon('chevron-down')+'</summary><div class="popover"><strong>'+label+(field==='price'?' range':'')+'</strong>'+options+'</div></details>';
  }).join('');
  const filters=[...document.querySelectorAll('.filter')];
  for(const f of filters){
    f.addEventListener('toggle',()=>{if(f.open)filters.filter(d=>d!==f).forEach(d=>d.open=false);});
  }
  document.addEventListener('click',e=>filters.forEach(f=>{if(!f.contains(e.target))f.open=false;}));
  document.addEventListener('keydown',e=>{if(e.key==='Escape')filters.filter(f=>f.open).forEach(f=>{f.open=false;f.querySelector('summary').focus();});});
  $('#filters').addEventListener('input',e=>{
    const input=e.target;
    if(input.dataset.field){
      const set=selection[input.dataset.field];
      if(input.checked)set.add(input.value);else set.delete(input.value);
    }else if(input.id==='price-min'){
      priceMin=Number(input.value);priceMax=Math.max(priceMin,priceMax);
    }else if(input.id==='price-max'){
      priceMax=Number(input.value);priceMin=Math.min(priceMin,priceMax);
    }
    render();
  });
}
function updateFilters(){
  for(const f of document.querySelectorAll('.filter')){
    const field=f.dataset.key,label=taxonomies[field][0];
    const count=field==='price' ? Number(priceMin!==1||priceMax!==4) : selection[field].size;
    const suffix=field==='price'&&count?' · '+ '$'.repeat(priceMin)+(priceMax!==priceMin?'–'+'$'.repeat(priceMax):''):count?' · '+count:'';
    f.querySelector('.filter-name').textContent=label+suffix;
    f.classList.toggle('active',Boolean(count));
  }
  for(const [id,value] of [['min',priceMin],['max',priceMax]]){
    $('#price-'+id).value=value;$('#value-'+id).value='$'.repeat(value);
    $('#price-'+id).setAttribute('aria-valuetext','Tier '+value+' of 4');
  }
  $('#reset').hidden=!($('#search').value||priceMin!==1||priceMax!==4||Object.values(selection).some(s=>s.size)||status!=='all');
}
function clear(){
  $('#search').value='';Object.values(selection).forEach(s=>s.clear());
  document.querySelectorAll('.filter input[type=checkbox]').forEach(c=>c.checked=false);
  priceMin=1;priceMax=4;status='all';render();
}
function matches(p){
  const s=saved[p.id]||[];
  if(myPlaces && (!s.length || (status!=='all'&&!s.includes(status))))return false;
  if(p.price<priceMin||p.price>priceMax)return false;
  if(selection.cuisine.size&&!selection.cuisine.has(p.cuisine))return false;
  if(selection.tags.size&&!p.tags.some(t=>selection.tags.has(t)))return false;
  if(![...selection.diet].every(t=>p.diet.includes(t)))return false;
  const haystack=normalize([p.name,p.neighborhood,p.address,p.locality,p.cuisine,p.description,...(p.aliases||[]),...p.tags,...p.diet].join(' '));
  return normalize($('#search').value.trim()).split(/\s+/).every(word=>haystack.includes(word));
}
function picture(p){
  if(p.photo)return '<img src="'+esc(p.photo.src)+'" alt="'+esc(p.photo.alt || p.name)+'" loading="lazy">';
  return '<span class="photo-print" aria-hidden="true">'+icon(({Seafood:'fish',Southwestern:'leaf','Asian fusion':'sandwich'})[p.cuisine]||'utensils')+'</span>';
}
function card(p){
  const isFav=saved[p.id]?.includes('favorite')||false;
  return '<article class="card"><button class="card-open" data-open="'+p.id+'" aria-label="View '+esc(p.name)+'"><span class="thumb">'+picture(p)+'</span>'+
    '<span class="card-copy"><span class="cuisine">'+esc(p.cuisine)+'<b>·</b>'+priceGraphic(p.price)+'</span><strong>'+esc(p.name)+'</strong>'+
    '<span class="area">'+icon('map-pin')+esc(p.neighborhood)+'</span><span class="card-tag">'+esc(p.tags[0])+'</span></span></button>'+
    '<button class="heart '+(isFav?'chosen':'')+'" data-fav="'+p.id+'" aria-pressed="'+isFav+'" aria-label="Favorite '+esc(p.name)+'" title="Favorite">'+icon('heart')+'</button></article>';
}
function render(refit=true){
  const places=data.filter(matches);
  if($('#sort').value==='name')places.sort((a,b)=>a.name.localeCompare(b.name));
  if($('#sort').value==='price')places.sort((a,b)=>a.price-b.price||a.name.localeCompare(b.name));
  const title=myPlaces?'My places':'Restaurants';
  $('#list-title').textContent=title;
  $('#count').value=String(places.length);$('#count').setAttribute('aria-label',places.length+' restaurants');
  $('#explore').setAttribute('aria-pressed',!myPlaces);$('#saved').setAttribute('aria-pressed',myPlaces);
  const statuses=$('#saved-filters');statuses.hidden=!myPlaces;
  if(myPlaces)statuses.innerHTML=Object.entries({all:'All saved',...statusNames}).map(([k,v])=>'<button data-status="'+k+'" aria-pressed="'+(status===k)+'">'+esc(v)+'</button>').join('');
  $('#cards').innerHTML=places.length?places.map(card).join(''):'<div class="empty">'+icon(myPlaces?'bookmark':'search')+'<h3>'+(myPlaces&&!Object.values(saved).some(s=>s.length)?'Your places start here':'No matching restaurants')+'</h3><p>'+(myPlaces&&!Object.values(saved).some(s=>s.length)?'Save a restaurant as a favorite, mark a visit, or add it to your want-to-go list.':'Try another search or change your filters.')+'</p><button id="empty-action">'+(myPlaces?'Explore restaurants':'Clear filters')+'</button></div>';
  updateFilters();atlas.show(places,saved,data,refit);
}
function toggle(id,type){
  if(!memoryOnly)saved=readSaved();
  const set=new Set(saved[id]||[]);
  if(set.has(type))set.delete(type);else set.add(type);
  if(set.size)saved[id]=[...set];else delete saved[id];
  try{localStorage.setItem(key,JSON.stringify(saved));}catch{memoryOnly=true;$('#notice').textContent='Browser storage is unavailable. These changes last for this session.';}
  render(false);
  if(activeId===id)updateDetailStatus(id);
}
function updateDetailStatus(id){
  const current=saved[id]||[];
  document.querySelectorAll('#details [data-toggle]').forEach(b=>b.setAttribute('aria-pressed',current.includes(b.dataset.toggle)));
}
const link=(url,label,glyph)=>'<a class="detail-link" href="'+esc(url)+'" target="_blank" rel="noopener">'+icon(glyph)+esc(label)+icon('arrow-up-right')+'</a>';
function openDetail(id){
  const p=data.find(r=>r.id===id);if(!p)return;
  opener=document.activeElement;activeId=id;
  const source=p.photo?'<div class="credits">Photo by <a href="'+esc(p.photo.source)+'" target="_blank" rel="noopener">'+esc(p.photo.author)+'</a> · <a href="'+esc(p.photo.licenseUrl)+'" target="_blank" rel="noopener">'+esc(p.photo.license)+'</a></div>':'';
  const address=p.address+', '+(p.locality||'Baltimore, MD');
  const gallery='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.name+' '+address);
  const osm='https://www.openstreetmap.org/?mlat='+p.coordinates[0]+'&mlon='+p.coordinates[1]+'#map=18/'+p.coordinates.join('/');
  $('#detail-content').innerHTML='<div class="detail-photo">'+picture(p)+'<button id="close-detail" aria-label="Close details" autofocus>'+icon('x')+'</button></div><div class="detail-body">'+
    '<div class="cuisine">'+esc(p.cuisine)+'<b>·</b>'+priceGraphic(p.price)+'</div><h2 id="detail-title">'+esc(p.name)+'</h2>'+
    '<div class="area">'+icon('map-pin')+esc(p.neighborhood)+'</div><p>'+esc(p.description)+'</p>'+
    '<div class="detail-status">'+['want','visited','favorite'].map(k=>'<button data-toggle="'+k+'">'+icon(statusIcons[k])+(k==='favorite'?'Favorite':statusNames[k])+'</button>').join('')+'</div>'+
    (p.knownFor?'<h3>Known for</h3><p>'+esc(p.knownFor)+'</p>':'')+
    '<div class="info-row">'+icon('clock')+'<div><h3>Hours</h3><p>'+esc(p.hours)+'</p></div></div>'+
    '<div class="info-row">'+icon('car')+'<div><h3>Parking</h3><p>'+esc(p.parking)+'</p></div></div>'+
    '<div class="info-row">'+icon('map-pin')+'<div><h3>Address</h3><p><a href="'+osm+'" target="_blank" rel="noopener">'+esc(address)+'</a></p></div></div>'+
    '<div class="detail-tags">'+[...p.tags,...p.diet].map(t=>'<span>'+esc(t)+'</span>').join('')+'</div>'+
    (p.dietNote?'<p class="diet-note">'+esc(p.dietNote)+'</p>':'')+
    '<div class="detail-links"><button id="show-pin" class="detail-link">'+icon('map-pin')+'Show on map</button>'+link(p.website,'Website','globe')+p.menus.map(m=>link(m.url,m.label,'book-open')).join('')+link(gallery,'Photos on Google Maps','camera')+'</div>'+source+'</div>';
  updateDetailStatus(id);$('#details').showModal();$('#details').scrollTop=0;
}
function view(savedView){myPlaces=savedView;status='all';render();}
function bind(){
  $('#cards').onclick=e=>{
    const open=e.target.closest('[data-open]'),fav=e.target.closest('[data-fav]');
    if(open)openDetail(open.dataset.open);
    if(fav){toggle(fav.dataset.fav,'favorite');(document.querySelector('[data-fav="'+fav.dataset.fav+'"]')||$('#saved')).focus({preventScroll:true});}
    if(e.target.closest('#empty-action')){if(myPlaces)myPlaces=false;clear();}
  };
  $('#details').onclick=e=>{
    if(e.target.closest('#show-pin')){
      const id=activeId;
      $('#details').close();
      if(matchMedia('(max-width:760px)').matches){
        document.body.classList.add('map-mode');$('#mobile-view').innerHTML=icon('list')+'Show list';
      }
      requestAnimationFrame(()=>atlas.locate(id));
      return;
    }
    if(e.target.closest('#close-detail')||e.target===$('#details'))$('#details').close();
    const b=e.target.closest('[data-toggle]');if(b)toggle(activeId,b.dataset.toggle);
  };
  $('#details').addEventListener('close',()=>{
    const target=opener?.isConnected?opener:document.querySelector('[data-open="'+activeId+'"]')||$('#explore');
    activeId=null;target.focus({preventScroll:true});
  });
  $('#saved-filters').onclick=e=>{if(e.target.dataset.status){status=e.target.dataset.status;render();$('#saved-filters [aria-pressed=true]').focus();}};
  $('#explore').onclick=()=>view(false);$('#saved').onclick=()=>view(true);
  $('#search').oninput=()=>render();$('#reset').onclick=clear;$('#sort').onchange=()=>render(false);
  $('#mobile-view').onclick=()=>{
    const on=document.body.classList.toggle('map-mode');
    $('#mobile-view').innerHTML=icon(on?'list':'map')+(on?'Show list':'Show map');
    if(on)requestAnimationFrame(()=>atlas.resize());
  };
  window.addEventListener('storage',e=>{if(e.key===key||e.key===null){saved=readSaved();render(false);if(activeId)updateDetailStatus(activeId);}});
}
document.querySelectorAll('[data-icon]').forEach(el=>el.replaceWith(document.createRange().createContextualFragment(icon(el.dataset.icon))));
try{
  const r=await fetch('./restaurants.json');if(!r.ok)throw Error('Directory unavailable');
  data=await r.json();initFilters();atlas=restaurantMap(openDetail);bind();render(false);
}catch(error){
  console.error(error);$('#cards').innerHTML='<div class="empty"><h3>The atlas couldn’t load</h3><p>Reload the page to try again.</p><button id="retry">Reload</button></div>';
  $('#retry').onclick=()=>location.reload();
}
