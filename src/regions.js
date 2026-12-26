import { Color, MathUtils } from 'three'
import { stagesForMenu, routeLength, LANDMARK_LEAD } from './route.js'

// City, landscape, time of day, roadside title, forest cover,
// direction to the sun, ridge height, leaf tone and water tint.
const design=[
  ['Basel','forest','gold','Schwarzwald',.93,-.26,.085,0xeee7c1],
  ['Bern','alps','ice','Berner Alpen',.35,.21,.265,0xb6d5dc],
  ['Zürich','coast','lake','Seeufer',.18,-.21,.167,0x85c2a8,0x3086a0],
  ['München','alps','day','Alpenvorland',.55,.37,.143,0xb7d894],
  ['Salzburg','alps','rose','Schneegipfel',.20,-.26,.286,0x9ca7ab],
  ['Wien','river','rose','Donauufer',.26,.18,.062,0xf5a559,0x547999],
  ['Bratislava','plain','lake','Windpark',.18,-.32,.036,0xe5cc79],
  ['Budapest','river','after','Donaubrücken',.15,-.12,.071,0xe3ab80,0x364267],
  ['Zagreb','forest','noon','Herbstwald',.86,.24,.125,0xff8a30],
  ['Ljubljana','alps','lake','Karawanken',.31,-.23,.215,0x87bb8a],
  ['Venedig','coast','rose','Lagune',0,.23,.024,0xefaf6a,0x43879a],
  ['Rom','south','gold','Zypressenhügel',.22,.31,.110,0xc0ad67],
  ['Mailand','city','ice','Alpenblick',.13,-.25,.182,0xa7bab1],
  ['Lyon','alps','gold','Alpenpass',.30,.15,.25,0xe7a461],
  ['Barcelona','coast','noon','Mittelmeer',.16,.33,.069,0xc9a94c,0x078ca4],
  ['Madrid','south','noon','Kastilisches Hochland',.07,-.38,.09,0xd78f32],
  ['Lissabon','coast','gold','Tejo-Brücke',0,-.16,.04,0xd0a345,0x407488],
  ['Bordeaux','vine','rose','Weingüter',.24,.15,.089,0xef903f],
  ['Paris','city','gold','Stadtautobahn',.10,-.27,.048,0xcab170],
  ['Luxemburg','forest','lake','Waldviadukt',.73,.26,.155,0x9ed778],
  ['Saarbrücken','forest','after','Industriewald',.64,-.28,.074,0xd9a05f],
  ['Mainz','vine','day','Rheinhessen',.13,-.30,.081,0xcee170],
  ['Wiesbaden','river','gold','Rheinbrücke',.28,.24,.074,0xe8c468,0x3c7887],
  ['Frankfurt','city','after','Bankenviertel',.05,.14,.032,0x8aa097],
  ['Erfurt','forest','gold','Thüringer Wald',.96,.28,.117,0xff8030],
  ['Dresden','river','lake','Elbtal',.24,-.12,.078,0x91cf89,0x5c8c9f],
  ['Prag','river','rose','Moldau',.26,-.33,.105,0xe99144,0x786770],
  ['Warschau','city','day','Skyline',.13,-.32,.021,0xbccaa1],
  ['Berlin','city','after','Stadtring',.16,.17,.025,0x7e9576],
  ['Potsdam','river','ice','Havelseen',.46,-.28,.046,0xbee0e5,0x668295],
  ['Magdeburg','plain','gold','Börde',.14,.28,.023,0xd2c350],
  ['Schwerin','river','gold','Seenlandschaft',.37,-.20,.050,0xf3a64a,0x4e8d9d],
  ['Hamburg','port','after','Containerhafen',0,-.24,.018,0xa3b899,0x314962],
  ['Kiel','port','day','Förde',0,.30,.028,0x8ccc96,0x377b97],
  ['Kopenhagen','coast','ice','Meeresbrücke',0,-.15,.011,0x8ca4a7,0x496c88],
  ['Bremen','plain','rose','Marschland',.20,-.29,.020,0x99b98c],
  ['Hannover','plain','day','Windräder',.32,.37,.049,0xbfe178],
  ['Düsseldorf','city','rose','Rheinturm',.12,-.18,.026,0xe6a558],
  ['Amsterdam','port','gold','Nordseekanal',0,.22,.014,0x9fbd70,0x577989],
  ['Brüssel','city','lake','Atomium',.16,.21,.03,0xafd9a6],
  ['Köln','city','noon','Domtürme',.18,-.25,.041,0xc6ce9a],
  ['Stuttgart','vine','gold','Weinberge',.31,.27,.11,0xe7ac42],
  ['Karlsruhe','forest','day','Hardtwald',.80,-.30,.076,0xaedc94],
  ['Breisgau','vine','lake','Kaiserstuhl',.31,.21,.123,0xd4e979],
]
// Parameters are kept in linear RGB except the road pass, which works in sRGB.
const lights={
  gold:[0xf8c98b,0x7794bc,0xc5ac90,0xffdfae,.145,1,.04],
  day:[0xbfe2f5,0x367ac4,0xbad2de,0xfff3d9,.318,1.08,.05],
  noon:[0xffefd0,0x428dd2,0xdac6a0,0xffebc3,.365,1.14,.08],
  ice:[0xe7efff,0x658fc3,0xc0cfeb,0xe4efff,.212,.87,.10],
  lake:[0xffe6c6,0x43a0cf,0xb1cad0,0xffe8c0,.185,1,.05],
  rose:[0xffac80,0x725688,0xcd9489,0xffc694,.087,.77,.18],
  after:[0xef8771,0x192f68,0x736886,0xdfacf8,.021,.46,.86],
}
const profiles=new Map()
for(const [city,type,time,title,density,bearing,ridge,leaves,sea=0x508090] of design){
  const [horizon,zenith,haze,light,height,brightness,dusk]=lights[time]
  const seaRoute=type==='coast'||type==='port'
  const waterRight=+(seaRoute||type==='river')
  const waterLeft=+(seaRoute&&city!=='Barcelona'&&city!=='Zürich')
  const dry=type==='south'?1:type==='vine'?.38:time==='noon'?.6:0
  const alpine=+(type==='alps'||city==='Zürich'||city==='Mailand')
  const wintry=city==='Bern'?.76:city==='Salzburg'?.58:city==='Potsdam'?.82:0
  const paddock=type==='plain'?1:0
  profiles.set(city,{city,type,time,title,density,bearing,ridge,height,brightness,dusk,waterLeft,waterRight,dry,alpine,wintry,paddock,
    horizon:new Color(horizon),zenith:new Color(zenith),haze:new Color(haze),light:new Color(light),
    leaves:new Color(leaves),sea:new Color(sea).convertLinearToSRGB()})
}
export const region=city=>profiles.get(city)
const rows=stagesForMenu.map(leg=>({...leg,style:region(leg.city)}))

// Fixed world positions for the tree line and shore. No change with camera zoom.
function sectionAt(s){
  const d=s<0?0:s%routeLength
  let lo=0,hi=rows.length-1
  while(lo<hi){
    const mid=(lo+hi+1)>>1
    if(rows[mid].start>d)hi=mid-1
    else lo=mid
  }
  return rows[lo]
}
export const sceneryAt=s=>sectionAt(s).style
export const isWaterSide=(area,side)=>side<0?area.waterLeft:area.waterRight

// The same overpass location drives the mesh and both shadow passes.
// Coast roads have their own cable bridges.
export function overpassAhead(distance){
  const z=(1420-distance%1035)%1035-27
  // Evaluate the bridge's own station, never that of the moving camera.
  // Allow for the deck width on curves and the tail of the preceding city.
  const station=Math.round(distance+z)
  const leg=sectionAt(station)
  const fromStart=station%routeLength-leg.start
  const clear=leg.length-fromStart>LANDMARK_LEAD+645+20 && fromStart>80+20-LANDMARK_LEAD
  return !clear||leg.style.waterRight?-1000:z
}

const numbers=['height','brightness','dusk','waterLeft','waterRight','bearing','ridge','dry','alpine','wintry','density','paddock']
const palette=['horizon','zenith','haze','light','leaves','sea']
export function sampleRegion(distance,out={}){
  const leg=sectionAt(distance),a=leg.style,b=rows[(leg.index+1)%rows.length].style
  // The valley opens out as the next region comes into view.
  const remaining=leg.start+leg.length-distance%routeLength
  const t=1-MathUtils.smoothstep(remaining,0,245)
  for(const k of numbers)out[k]=MathUtils.lerp(a[k],b[k],t)
  for(const k of palette)(out[k]??=new Color()).copy(a[k]).lerp(b[k],t)
  return out
}
