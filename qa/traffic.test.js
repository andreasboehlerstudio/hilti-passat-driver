import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createTrafficVehicle, signalVehicle} from '../src/traffic.js'

const models=['car','wagon','suv','van','sport','formula','truck']
for(const [id,style] of models.entries()){
  test(style+' has valid traffic meshes and switches signals after reuse',()=>{
    const kind=id<4?'car':style
    const vehicle=createTrafficVehicle(kind,0x459def,id)
    assert.equal(vehicle.name,style)
    assert.equal(vehicle.getObjectByProperty('isLOD',true).levels.length,2)
    // Traverse both detail levels, including the hidden indicator.
    vehicle.traverse(mesh=>{
      if(!mesh.isMesh)return
      const {attributes,index}=mesh.geometry
      const count=attributes.position.count
      assert.ok(count>0&&index.count>0&&index.count%3===0)
      assert.ok(index.array.every(i=>i<count))
      for(const key of ['position','normal','color']){
        assert.equal(attributes[key].count,count,key)
        assert.ok(attributes[key].array.every(Number.isFinite),key)
      }
    })

    const lamp=vehicle.getObjectByName('indicator')
    assert.equal(lamp.visible,false)
    for(const direction of [-1,undefined,-1,1]){
      signalVehicle(vehicle,true,direction)
      assert.equal(lamp.visible,true)
      lamp.updateMatrixWorld()
      const center=lamp.geometry.boundingSphere.center.clone().applyMatrix4(lamp.matrixWorld)
      assert.equal(Math.sign(center.x),direction??1)
      signalVehicle(vehicle,false,direction)
      assert.equal(lamp.visible,false)
    }
  })
}
