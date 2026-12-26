import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {alignment} from '../src/road.js'
import {LANDMARK_LEAD,routeLength,stagesForMenu} from '../src/route.js'
import {overpassAhead} from '../src/regions.js'
import {createRouteProps} from '../src/route-props.js'
import {forest} from '../src/trees.js'

test('no large object, canopy or overpass crosses a landmark approach on either lap',()=>{
  const matrix=new T.Matrix4(),bounds=new T.Box3()
  for(const compact of [false,true]){
    const props=new T.Scene(),woods=new T.Scene()
    const profile={mode:compact?'eco':'ultra',compact}
    const draw=createRouteProps(props,profile)
    const plant=forest(woods,new T.Texture(),new T.Texture(),profile)
    for(const batch of props.children)batch.geometry.computeBoundingBox()
    for(const lap of [0,routeLength])for(const leg of stagesForMenu){
      const landmark=lap+leg.start+leg.length-LANDMARK_LEAD
      const start=landmark-645,end=landmark+80
      // Include the previous cell at entry and the next city's first cell.
      for(const d of [start,landmark]){
        draw(alignment(d),{tick:0})
        for(const batch of props.children){
          for(let i=0;i<batch.count;i++){
            batch.getMatrixAt(i,matrix)
            bounds.copy(batch.geometry.boundingBox).applyMatrix4(matrix)
            const near=d-bounds.max.z,far=d-bounds.min.z
            assert.ok(near>end||far<start,leg.city+' obstructed by a prop')
          }
        }
      }
      for(const d of [start,start+203,start+405,start+603]){
        const z=overpassAhead(d)
        assert.ok(z===-1000||d+z<start-20||d+z>end+20,leg.city+' overpass')
        plant(alignment(d))
        for(const mesh of woods.children){
          if(mesh.isInstancedMesh){
            for(let j=0;j<mesh.count;j++){
              mesh.getMatrixAt(j,matrix)
              const station=d-matrix.elements[14]
              if(station>=start&&station<=end)assert.ok(matrix.elements[5]<1.6,leg.city+' tall tree')
            }
          }else{
            const p=mesh.geometry.attributes.position
            for(let j=0;j<p.count/2;j++){
              const station=d-p.getZ(j)
              if(station>=start&&station<=end)assert.equal(p.getY(j),p.getY(j+p.count/2))
            }
          }
        }
      }
    }
  }
})
