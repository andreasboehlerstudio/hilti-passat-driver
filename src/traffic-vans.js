// Fleet lettering is cut directly from coloured polygons: no typeface,
// image download, texture atlas or separate draw pass is needed.
const navy=0x092347, blue=0x086cb0, white=0xfff9e9
const charcoal=0x202429, scarlet=0xe52a20

export function vanGraphics(batch, style, mid) {
  const courier=style==='courier'
  const ink=courier?navy:charcoal
  const mark=courier?blue:scarlet
  const panel=(map,c,x0,y0,x1,y1)=>batch.quad(c,map(x0,y0),map(x1,y0),map(x1,y1),map(x0,y1))

  // Left and right have different splits. Put the sliding-door shutline
  // between L and I, or between I and N, without reversing any glyph.
  function word(map) {
    const bar=(x,y,w,h,c=ink)=>panel(map,c,x,y,x+w,y+h)
    const cut=(c,x0,y0,x1,y1,x2,y2,x3,y3)=>
      batch.quad(c,map(x0,y0),map(x1,y1),map(x2,y2),map(x3,y3))
    if(courier){
      bar(0,0,.257,1)
      bar(.257,.773,.449,.227)
      bar(.257,.375,.362,.207)
      bar(.799,0,.257,1)
      bar(1.056,0,.397,.225)
      bar(1.677,0,.256,1)
      bar(2.161,0,.242,1)
      bar(2.735,0,.242,1)
      cut(ink,2.38,.568,2.756,0,2.756,.432,2.38,1)
      bar(3.094,0,.263,1)
      cut(ink,3.349,.231,3.535,.448,3.923,1,3.619,1)
      cut(ink,3.328,.398,3.625,0,3.943,0,3.511,.614)
    }else{
      // Stencil-cut B, red truss, squared U.
      bar(0,0,.29,1)
      bar(.29,0,.413,.215)
      bar(.29,.391,.416,.21)
      bar(.29,.785,.393,.215)
      bar(.595,.171,.267,.233)
      bar(.586,.599,.267,.231)
      cut(ink,.699,0,.862,.135,.862,.412,.696,.393)
      cut(ink,.689,.583,.853,.608,.853,.88,.68,1)
      cut(ink,.571,.472,.811,.39,.77,.641,.589,.681)
      cut(scarlet,1.041,0,1.374,0,1.706,1,1.402,1)
      cut(scarlet,1.75,0,2.083,0,1.706,1,1.42,1)
      bar(1.416,.222,.294,.165,scarlet)
      bar(2.22,.172,.3,.828)
      bar(2.816,.172,.3,.828)
      bar(2.423,0,.491,.222)
      cut(ink,2.22,.172,2.424,0,2.553,.219,2.22,.36)
      cut(ink,2.914,0,3.116,.172,3.116,.36,2.77,.219)
    }
  }

  // Overlays sit just above the pressed recesses in the two van meshes.
  // Body-height coordinates avoid stretching letters across angled glass.
  for(const s of [-1,1]){
    const upper=(z,y)=>{
      const p=Math.max(0,Math.min(1,(z+1.494)/3.634))
      const belt=mid?1.073+.044*p:1.073+.044*p*p*(3-2*p)
      const t=(y-belt)/(1.865-belt)
      const flare=Math.abs(z-1.407)
      const k=Math.max(0,Math.min(1,(flare-.27)/.37))
      const x=mid?.88-.08*t+.029:
        .89+.006*(1-k*k*(3-2*k))-.079*t*(.68+.32*t)+.029
      return [s*x,y,z]
    }
    const split=courier?(s>0?1.567:2.046):(s>0?.951:2.15)
    const size=courier?.347:.402
    word((x,y)=>upper(1.288-s*(x-split+(courier?.14*(y-.5):0))*size,
      (courier?1.336:1.309)+y*size))

    // Two stripes stop either side of the door gap.
    for(const [a,b] of [[.35,1.253],[1.333,1.918]]){
      const stripe=(u,v)=>upper(u+.023*v,1.224+.055*v)
      panel(stripe,mark,a,.35,b,1)
      panel(stripe,ink,a,0,b,.35)
    }
    {
      // Painted flashes above the impact strip and a small mark on the cab.
      const lower=(z,y)=>{
        const h=1.086
        const x=mid?.922:.929-.015*Math.exp(-(((y/h-.56)*5)**2))+.009*Math.exp(-(((y/h-.83)*23)**2))
        return [s*(x+.021),y,z]
      }
      for(const [a,b] of [[-.842,.081],[.21,.843]]){
        panel(lower,ink,a,.596,b,.627)
        panel(lower,mark,a,.63,b,.651)
      }
      if(courier){
        for(let i=0;i<3;i++){
          const shift=i*.132
          const icon=(x,y)=>lower(-.723+shift+x+.081*Math.abs(y-.5),.69+.206*y)
          panel(icon,i===1?white:navy,0,0,.102,.5)
          panel(icon,i===1?white:navy,0,.5,.102,1)
        }
      }else{
        const roof=(x,y)=>lower(-.718+.426*x,.725+.16*y)
        batch.quad(scarlet,roof(0,.35),roof(.5,1),roof(.5,.63),roof(0,0))
        batch.quad(scarlet,roof(.5,.63),roof(.5,1),roof(1,.35),roof(1,0))
        panel(roof,ink,.374,-.15,.607,.365)
      }
    }
  }

  // Keep the offset plate, hinges, release and rear lights fully exposed.
  const rear=(x,y)=>{
    const ratio=x/(mid?.91:.9)
    return [x,y,2.316-.034*ratio**2-.142*ratio**6+(mid?.022:.014)]
  }
  word((x,y)=>rear(.212+(x+(courier?.14*y:0))*(courier?.11:.14),.647+y*(courier?.117:.132)))
  for(const [a,b] of [[-.604,.129],[.201,.617]]){
    panel(rear,mark,a,.523,b,.557)
    panel(rear,ink,a,.56,b,.585)
  }
}
