// Distances on signs follow a compressed European road trip, while the
// odometer and the replay always measure physical metres in the simulation.
// Each leg lists a destination, map km, silhouette, then the roads at map km
// from departure and any intermediate destinations on that corridor.
const stages = [
  ['Basel',92,'roche','DE:A5',[[28,'Freiburg'],[56,'Müllheim'],[82,'Weil am Rhein']]],
  ['Bern',102,'clock','CH:A2 46:CH:A1',[[20,'Liestal'],[66,'Solothurn']]],
  ['Zürich',125,'minster','CH:A1',[[40,'Solothurn'],[84,'Aarau']]],
  ['München',315,'munich','CH:A1 112:AT:A14 135:DE:A96',[[86,'St. Gallen'],[140,'Lindau'],[202,'Memmingen']]],
  ['Salzburg',144,'fort','DE:A8 134:AT:A1',[[60,'Rosenheim'],[113,'Traunstein']]],
  ['Wien',297,'spire','AT:A1',[[108,'Linz'],[236,'St. Pölten']]],
  ['Bratislava',80,'fort','AT:A4 41:AT:A6 68:SK:D4 72:SK:D2',[[22,'Flughafen'],[60,'Kittsee']]],
  ['Budapest',201,'parliament','SK:D2 16:HU:M15 31:HU:M1',[[40,'Mosonmagyaróvár'],[79,'Győr'],[147,'Tatabánya']]],
  ['Zagreb',345,'cathedral','HU:M7 244:HR:A4',[[65,'Székesfehérvár'],[211,'Nagykanizsa'],[267,'Varaždin']]],
  ['Ljubljana',142,'fort','HR:A3 29:SI:A2',[[39,'Brežice'],[74,'Novo mesto']]],
  ['Venedig',240,'campanile','SI:A1 60:SI:H4 110:IT:A34 128:IT:A4',[[57,'Razdrto'],[111,'Gorizia'],[198,'San Donà']]],
  ['Rom',525,'basilica','IT:A13 154:IT:A1',[[39,'Padua'],[154,'Bologna'],[263,'Florenz'],[371,'Arezzo']]],
  ['Mailand',573,'cathedral','IT:A1',[[273,'Florenz'],[379,'Bologna'],[450,'Parma']]],
  ['Lyon',450,'spire','IT:A4 136:IT:A32 231:FR:A43',[[136,'Turin'],[354,'Chambéry']]],
  ['Barcelona',642,'sagrada','FR:A7 199:FR:A9 480:ES:AP7',[[104,'Valence'],[300,'Montpellier'],[451,'Perpignan'],[545,'Girona']]],
  ['Madrid',622,'gates','ES:A2 96:ES:AP2 310:ES:A2',[[158,'Lleida'],[310,'Zaragoza'],[565,'Guadalajara']]],
  ['Lissabon',625,'bridge','ES:A5 411:PT:A6 561:PT:A2',[[119,'Talavera'],[342,'Mérida'],[405,'Badajoz'],[502,'Évora']]],
  ['Bordeaux',1050,'cathedral','PT:A1 109:PT:A23 274:PT:A25 350:ES:A62 717:ES:A1 818:ES:AP1 921:ES:AP8 950:FR:A63',[[109,'Torres Novas'],[465,'Salamanca'],[715,'Burgos'],[936,'San Sebastián']]],
  ['Paris',585,'eiffel','FR:A10',[[123,'Saintes'],[247,'Poitiers'],[346,'Tours'],[460,'Orléans']]],
  ['Luxemburg',374,'viaduct','FR:A4 304:FR:A31 359:LU:A3',[[145,'Reims'],[308,'Metz'],[341,'Thionville']]],
  ['Saarbrücken',102,'viaduct','LU:A13 32:DE:A8 75:DE:A620',[[30,'Schengen'],[52,'Merzig'],[77,'Saarlouis']]],
  ['Mainz',154,'minster','DE:A6 68:DE:A63',[[33,'Homburg'],[68,'Kaiserslautern'],[119,'Alzey']]],
  ['Wiesbaden',15,'spire','DE:A643',[[7,'Schierstein']]],
  ['Frankfurt',41,'bank','DE:A66',[[17,'Hofheim'],[31,'Eschborn']]],
  ['Erfurt',257,'cathedral','DE:A5 115:DE:A7 141:DE:A4',[[89,'Alsfeld'],[141,'Bad Hersfeld'],[194,'Eisenach']]],
  ['Dresden',219,'basilica','DE:A4',[[24,'Weimar'],[52,'Jena'],[144,'Chemnitz']]],
  ['Prag',148,'castle','DE:A17 45:CZ:D8',[[22,'Pirna'],[69,'Ústí nad Labem']]],
  ['Warschau',680,'palace','CZ:D11 111:CZ:I33 173:PL:DK8 316:PL:S8',[[111,'Hradec Králové'],[319,'Breslau'],[539,'Łódź']]],
  ['Berlin',574,'tv','PL:A2 477:DE:A12 538:DE:A10 549:DE:A113',[[123,'Łódź'],[310,'Posen'],[489,'Frankfurt (Oder)']]],
  ['Potsdam',38,'basilica','DE:A115',[[24,'Wannsee']]],
  ['Magdeburg',128,'minster','DE:A10 22:DE:A2',[[35,'Brandenburg'],[81,'Ziesar']]],
  ['Schwerin',227,'castle','DE:A14 104:DE:B189 160:DE:A14',[[58,'Stendal'],[124,'Wittenberge'],[189,'Ludwigslust']]],
  ['Hamburg',112,'elbe','DE:A24',[[39,'Hagenow'],[78,'Schwarzenbek']]],
  ['Kiel',97,'port','DE:A7 79:DE:A215',[[44,'Bad Bramstedt'],[68,'Neumünster']]],
  ['Kopenhagen',366,'bridge','DE:A7 90:DK:E45 184:DK:E20',[[86,'Flensburg'],[184,'Kolding'],[245,'Odense']]],
  ['Bremen',572,'minster','DK:E20 220:DK:E45 313:DE:A7 455:DE:A1',[[165,'Odense'],[318,'Flensburg'],[450,'Hamburg']]],
  ['Hannover',127,'basilica','DE:A27 68:DE:A7',[[36,'Verden'],[68,'Walsrode']]],
  ['Düsseldorf',280,'rhein','DE:A2 204:DE:A1 218:DE:A46',[[117,'Bielefeld'],[200,'Dortmund'],[250,'Wuppertal']]],
  ['Amsterdam',225,'port','DE:A3 109:NL:A12 191:NL:A2',[[58,'Wesel'],[136,'Arnhem'],[191,'Utrecht']]],
  ['Brüssel',207,'atom','NL:A2 38:NL:A27 98:NL:A16 119:BE:E19',[[38,'Utrecht'],[100,'Breda'],[161,'Antwerpen']]],
  ['Köln',215,'cathedral','BE:E40 138:DE:A4',[[31,'Leuven'],[98,'Lüttich'],[149,'Aachen']]],
  ['Stuttgart',363,'tv','DE:A3 170:DE:A67 194:DE:A5 230:DE:A6 301:DE:A81',[[91,'Limburg'],[187,'Darmstadt'],[261,'Sinsheim'],[300,'Heilbronn']]],
  ['Karlsruhe',80,'palace','DE:A8',[[20,'Leonberg'],[54,'Pforzheim']]],
  ['Breisgau',113,'spire','DE:A5',[[39,'Baden-Baden'],[70,'Offenburg'],[98,'Lahr']]],
]

// Physical metres between the road-side landmark and the start of the next leg.
export const LANDMARK_LEAD=85
let total=0
const legs=stages.map(([city,km,landmark,roads,via],index)=>{
  const length=Math.max(1300,Math.min(4500,km*25))
  const start=total
  total+=length
  const sections=roads.split(' ').map(item=>{
    const tokens=item.split(':')
    const [country,code]=tokens.slice(-2)
    const road=code.replace(/(\D+)(\d+)/,'$1 $2')
    return {start:tokens.length===3?Number(tokens[0]):0,country,road}
  })
  return {city,km,landmark,sections,index,length,start,end:total,via}
})
export const routeLength=total
export const stagesForMenu=legs.map(({index,city,start,sections,km,length})=>{
  const from=legs.at(index-1).city
  const {road,country}=sections[0]
  return {index,from,city,start,road,country,km,length}
})

function legAt(m) {
  let low=0,high=legs.length-1
  while(low<high){
    const mid=(low+high)>>1
    if(m<legs[mid].end)high=mid
    else low=mid+1
  }
  return legs[low]
}

// Fade woodland out along the last stretch of each approach, bring it
// back gradually beyond the city. Called for stationary tree positions.
export function urbanAt(distance) {
  const m=distance%total
  const leg=legAt(m)
  const t=Math.max(0,Math.min(1, (940-(leg.end-m))/315))
  const tail=distance<0||distance<250?0:Math.max(0,1-(m-leg.start)/240)
  return Math.max(t*t*(3-2*t),tail*tail*(3-2*tail))
}

export function routeAt(distance) {
  const m=distance%total, leg=legAt(m)
  const progress=(m-leg.start)/leg.length
  const passed=progress*leg.km
  let section=leg.sections[0]
  for(const entry of leg.sections)if(passed>=entry.start)section=entry
  return {
    city:leg.city,km:Math.ceil(leg.km-passed),country:section.country,road:section.road,
    next:legs[(leg.index+1)%legs.length].city,index:leg.index,lap:1+Math.floor(distance/total),
    remaining:leg.end-m,progress,landmark:leg.landmark,passed,
  }
}

// Bake actual distances into each sign exactly once when its section enters
// view. The same gantry always says the same thing throughout the approach.
export function boardAt(distance) {
  const here=routeAt(distance)
  const row=[[here.city,here.km]]
  for(const [km,name] of legs[here.index].via){
    if(km>here.passed&&row.length<3)row.push([name,Math.ceil(km-here.passed)])
  }
  let km=here.km
  for(let n=1;row.length<3;n++) {
    const next=legs[(here.index+n)%legs.length]
    km+=next.km
    row.push([next.city,km])
  }
  return row.sort((a,b)=>b[1]-a[1])
}

// Treat the sign and its shadow as one permanent object. A sign just ahead
// of a monument can obscure most of the view in portrait orientation.
export function gantryAhead(distance){
  const at=97+Math.floor((distance+530)/615)*615
  const m=at%total
  return legAt(m).end-m<LANDMARK_LEAD+350?-1000:at-distance
}
