// Stable identifiers are also public links in the turntable. The simulation
// still sees the same four vehicle classes and collision dimensions.
export const compactStyles=['hatch','coupe','mini']
export const outdoorStyles=['pickup','offroad','bus']
export const vanStyles=['van','courier','service']
export const passengerStyles=['car','wagon','suv',...compactStyles,...outdoorStyles,...vanStyles]
export const freightStyles=['truck','tanker','container','reefer','curtain','cargo']

export const cabNames={mercedes:'Mercedes-Benz Actros L',scania:'Scania S',man:'MAN TGX'}
export const cabStyles=Object.keys(cabNames)
export function tractorFor(style,cab){
  const n=freightStyles.indexOf(style)
  return n<0?null:cabStyles.includes(cab)?cab:cabStyles[n%cabStyles.length]
}

// Default paint, height of the camera target, longitudinal scale, display name.
export const catalog={
  car:       [0x304f76,.69,.97,'Limousine'],
  wagon:     [0x899aa6,.706,.97,'Kombi'],
  suv:       [0x993630,.793,.97,'SUV'],
  van:       [0xf2eee7,1.046,.97,'Transporter'],
  courier:   [0xffbd0a,1.046,.97,'Paketdienst'],
  service:   [0xf6f6f2,1.046,.97,'Handwerker'],
  hatch:     [0x207bb0,.71,.89,'Kompaktsportler'],
  coupe:     [0x8c3424,.64,.97,'Fastback'],
  mini:      [0x24827b,.76,.85,'Stadtflitzer'],
  pickup:    [0x40668c,.88,1.012,'Pickup'],
  offroad:   [0x667245,.984,.96,'Geländewagen'],
  bus:       [0xe47a26,1.04,.985,'Campingbus'],
  sport:     [0xfda90b,.57,1,'Sportwagen'],
  formula:   [0x127b85,.45,1.09,'Formelwagen'],
  truck:     [0x245688,1.91,3.36,'Sattelzug'],
  tanker:    [0xbd3619,1.91,3.36,'Tankzug'],
  container: [0x26466a,1.91,3.36,'Containerzug'],
  reefer:    [0x177785,1.91,3.36,'Kühlzug'],
  curtain:   [0x7d1d2b,1.91,3.36,'Planenauflieger'],
  cargo:     [0x536939,1.91,3.36,'Holztransporter'],
}
