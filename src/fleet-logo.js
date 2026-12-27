import * as T from 'three'

export function paintMap(width,height,paint){
  const element=document.createElement('canvas')
  element.width=width
  element.height=height
  paint(element.getContext('2d'))
  const tex=new T.CanvasTexture(element)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  return tex
}

export function fleetLogo(svg){
  const path=new DOMParser().parseFromString(svg,'image/svg+xml').querySelector('path')
  return paintMap(1050,150,ctx=>{
    ctx.scale(2.5,2.5)
    ctx.translate(-31,-26.7)
    ctx.fillStyle='white'
    ctx.fill(new Path2D(path.getAttribute('d')))
  })
}
