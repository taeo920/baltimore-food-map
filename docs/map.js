import { icon } from './icons.js';

const bounds = [[39.0959629363, -76.81640625], [39.5040407056, -76.376953125]];
const attribution = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';
const names = [
  ['Baltimore',39.2891,-76.6155,'city'], ['Inner Harbor',39.2823,-76.607,'water'],
  ['Patapsco River',39.2605,-76.577,'water'], ['Woodberry',39.338,-76.650],
  ['Hampden',39.3368,-76.630], ['Roland Park',39.352,-76.638], ['Charles Village',39.326,-76.613],
  ['Remington',39.3182,-76.623], ['Waverly',39.3311,-76.605], ['Druid Hill Park',39.326,-76.650,'park'],
  ['Reservoir Hill',39.3138,-76.635], ['Bolton Hill',39.308,-76.6265], ['Station North',39.3121,-76.6116],
  ['Mount Vernon',39.2998,-76.623], ['Midtown',39.3034,-76.614], ['Sandtown-Winchester',39.305,-76.646],
  ['Franklin Square',39.292,-76.641], ['Jonestown',39.2915,-76.598], ['Harbor East',39.284,-76.6007],
  ['Fell’s Point',39.2803,-76.587], ['Canton',39.277,-76.574], ['Patterson Park',39.2906,-76.579,'park'],
  ['Highlandtown',39.287,-76.568], ['Greektown',39.285,-76.552], ['Bayview',39.291,-76.543],
  ['Federal Hill',39.2757,-76.612], ['Locust Point',39.269,-76.589], ['Riverside',39.2676,-76.609],
  ['Pigtown',39.281,-76.632], ['Clifton Park',39.319,-76.582,'park'], ['Belair-Edison',39.319,-76.565],
  ['Berea',39.307,-76.578], ['Broadway East',39.3025,-76.590], ['Coldstream Homestead Montebello',39.325,-76.591],
  ['Port Covington',39.261,-76.615], ['Dundalk',39.267,-76.523], ['Johns Hopkins',39.3305,-76.620,'park']
];

export function restaurantMap(onSelect) {
  const map = L.map('map', {zoomControl:false, zoomSnap:0.25, minZoom:6, maxZoom:19, attributionControl:true})
    .setView([39.304,-76.609],13);
  map.attributionControl.setPrefix(false);
  const overview = L.imageOverlay('assets/baltimore.webp',bounds,{attribution:attribution + ' · <a href="https://openfreemap.org/">OpenFreeMap</a>',interactive:false}).addTo(map);
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution, maxZoom:19});
  const restaurants = L.layerGroup().addTo(map);
  const labels = L.layerGroup().addTo(map);
  const mapNotice = document.querySelector('#map-notice');
  const mapHeading = document.querySelector('.map-heading span');
  map.createPane('atlasLabels').style.zIndex = 420;
  map.getPane('atlasLabels').style.pointerEvents = 'none';
  let visible = [], all = [], pendingFit = false;
  const markers = new Map();
  function updateBase() {
    mapHeading.textContent = map.getZoom()<11 || !L.latLngBounds(bounds).contains(map.getCenter()) ? 'Maryland' : 'Baltimore, MD';
    const needsTiles = map.getZoom()>14 || !L.latLngBounds(bounds).contains(map.getBounds());
    if(needsTiles && !map.hasLayer(tiles)) tiles.addTo(map);
    if(!needsTiles && map.hasLayer(tiles)) map.removeLayer(tiles);
    if(!needsTiles) mapNotice.hidden=true;
    labels.clearLayers();
    if(needsTiles) return;
    const occupied=[];
    for(const [name,lat,lng,kind='area'] of names){
      const p=map.latLngToContainerPoint([lat,lng]);
      const width = name.length*(kind==='city'?9:6.8)+14;
      if(occupied.some(b=>Math.abs(b.y-p.y)<21 && Math.abs(b.x-p.x)<(width+b.width)/2)) continue;
      occupied.push({x:p.x,y:p.y,width});
      L.marker([lat,lng],{interactive:false,keyboard:false,pane:'atlasLabels',
        icon:L.divIcon({className:'map-label '+kind,html:'<span>'+name+'</span>',iconSize:[0,0]})
      }).addTo(labels);
    }
  }
  tiles.on('tileerror',()=>{mapNotice.textContent='Some OpenStreetMap tiles are unavailable.';mapNotice.hidden=false;});
  tiles.on('loading',()=>{mapNotice.hidden=true;});
  map.on('moveend resize',updateBase);
  updateBase();
  function fit(){
    const places=visible.length?visible:all;
    if(!places.length)return;
    map.invalidateSize();
    map.fitBounds(L.latLngBounds(places.map(p=>p.coordinates)),{
      paddingTopLeft:[38,66],paddingBottomRight:[45,68],maxZoom:places.length===1?15:13.75,animate:false
    });
    updateBase();
  }
  document.querySelector('#zoom-in').onclick=()=>map.zoomIn(1);
  document.querySelector('#zoom-out').onclick=()=>map.zoomOut(1);
  document.querySelector('#fit').onclick=fit;
  function resize(){
    map.invalidateSize();
    if(pendingFit && map.getSize().x){pendingFit=false;fit();}
  }
  new ResizeObserver(resize).observe(document.querySelector('#map'));
  return {
    fit,locate(id){
      const marker=markers.get(id);if(!marker)return;
      map.invalidateSize();map.setView(marker.getLatLng(),14,{animate:false});
      marker.openTooltip();marker.getElement().focus({preventScroll:true});
    },resize,
    show(places, saved, directory, refit){
      visible=places;all=directory;restaurants.clearLayers();markers.clear();
      for(const p of places){
        const favorite=saved[p.id]?.includes('favorite');
        const pin=L.divIcon({className:'restaurant-marker',iconSize:[34,42],iconAnchor:[17,42],
          html:'<span class="pin-shape '+(favorite?'is-fav':'')+'"></span><span class="pin-icon">'+icon(favorite?'heart':'utensils')+'</span>'});
        const label=document.createElement('span');label.textContent=p.name;
        const m=L.marker(p.coordinates,{icon:pin,title:p.name,alt:p.name,keyboard:true,riseOnHover:true})
          .bindTooltip(label,{direction:'top',offset:[0,-38]}).on('click',()=>onSelect(p.id)).addTo(restaurants);
        markers.set(p.id,m);m.getElement().setAttribute('aria-label',p.name);
      }
      if(refit){
        if(map.getSize().x)fit();
        else pendingFit=true;
      }
    }
  };
}
