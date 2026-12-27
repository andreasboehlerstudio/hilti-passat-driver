import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Color,Matrix4,Mesh,Scene,Vector3} from 'three'
import {createTrafficVehicle,distantTraffic,selectTrafficDetail,signalVehicle} from '../src/traffic.js'

const models=['car','wagon','suv','van','sport','formula','truck']
function vehicle(style,compact=false,color=0x459def){
  const id=models.indexOf(style)
  return createTrafficVehicle(id<4?'car':style,color,id,compact)
}

function validate(geometry){
  const {attributes,index,boundingSphere}=geometry
  const count=attributes.position.count
  assert.ok(count>0&&index.count>0&&index.count%3===0)
  assert.ok(index.array.every(i=>i<count))
  assert.ok(attributes.color&&attributes.normal)
  for(const [key,attribute] of Object.entries(attributes)){
    assert.equal(attribute.count,count,key)
    assert.ok(attribute.array.every(Number.isFinite),key)
  }
  assert.ok(boundingSphere.radius>0&&Number.isFinite(boundingSphere.radius))
}

function closeGeometry({userData:{detail,lights,blinker}}){
  return [...detail.levels[0].object.children,lights,blinker].map(mesh=>mesh.geometry)
}

function triangles(geometries){
  return geometries.reduce((sum,g)=>sum+g.index.count/3,0)
}

function bounds(object){
  const box=new Box3().setFromObject(object,true)
  const size=box.getSize(new Vector3())
  assert.ok(Math.abs(box.min.y)<.04,'tyres should touch the road')
  assert.ok(Math.abs(box.min.x+box.max.x)<.12,'body should be centred on its lane')
  assert.ok(size.x>1.7&&size.x<3.75&&size.y>.85&&size.y<4.2)
  return size
}

for(const style of models){
  test(style+' swaps detail in place, shares geometry and retains its own indicator',()=>{
    const full=vehicle(style),eco=vehicle(style,true,0xb8221f)
    const {detail,blinker}=full.userData
    const [near,mid]=detail.levels
    assert.equal(full.name,style)
    assert.equal(detail.levels.length,2)
    assert.equal(blinker.visible,false)
    const original=closeGeometry(full),compact=closeGeometry(eco)
    for(const g of [...original,...compact,mid.object.geometry])validate(g)
    assert.ok(triangles(original)>triangles(compact))
    assert.ok(triangles(compact)>triangles([mid.object.geometry]))
    const size=bounds(near.object)
    assert.ok(bounds(mid.object).distanceTo(size)<.65,'medium silhouette')
    const length=style==='truck'?16.4:style==='formula'?5.4:4.7
    assert.ok(Math.abs(size.z-length)<.5,'vehicle length')
    const distance=mid.distance
    for(const direction of [-1,undefined,-1,1]){
      const reduced=direction===-1
      signalVehicle(full,true,direction)
      selectTrafficDetail(full,reduced)
      const expected=reduced?compact:original
      closeGeometry(full).forEach((g,i)=>assert.equal(g,expected[i]))
      assert.equal(mid.distance,reduced?eco.userData.detail.levels[1].distance:distance)
      assert.ok(bounds(near.object).distanceTo(size)<.08,'body dimensions after quality change')
      assert.equal(blinker.visible,true)
      assert.equal(eco.userData.blinker.visible,false)
      blinker.updateMatrixWorld()
      const center=blinker.geometry.boundingSphere.center.clone().applyMatrix4(blinker.matrixWorld)
      assert.equal(Math.sign(center.x),direction??1)
      signalVehicle(full,false,direction)
      assert.equal(blinker.visible,false)
    }
  })
}

test('at 400 m each family shares one draw, including drivers with active signals',()=>{
  const scene=new Scene(),fleet=distantTraffic(scene)
  const groups=models.map(style=>vehicle(style))
  const sizes=new Map(groups.map(g=>[g.name,bounds(g.userData.detail.levels[0].object)]))
  const extra=vehicle('car',false,0x851922)
  extra.position.set(3.75,.4,-400)
  extra.rotation.y=Math.PI
  for(const compact of [false,true]){
    fleet.reset()
    for(const [i,group] of [...groups,extra].entries()){
      if(group!==extra)group.position.set(i-3,0,-400)
      selectTrafficDetail(group,compact)
      fleet.place(group,400,compact)
      signalVehicle(group,group!==extra,-1)
    }
    fleet.flush()
    assert.equal(scene.children.length,models.length)
    for(const group of groups){
      const batch=scene.getObjectByName('fleet:'+group.name)
      assert.ok(batch.isInstancedMesh&&batch.visible)
      const members=group.name==='car'?[group,extra]:[group]
      assert.equal(batch.count,members.length)
      validate(batch.geometry)
      assert.deepEqual(new Set(batch.geometry.attributes.treatment.array),new Set([0,1,2]))
      const proxySize=bounds(new Mesh(batch.geometry,batch.material))
      assert.ok(proxySize.distanceTo(sizes.get(group.name))<.8,group.name+' distant silhouette')
      for(const [i,member] of members.entries()){
        const {detail,lights,blinker,tint}=member.userData
        assert.equal(detail.visible,false)
        assert.equal(lights.visible,false)
        assert.equal(blinker.visible,member!==extra)
        const matrix=new Matrix4(),color=new Color()
        batch.getMatrixAt(i,matrix)
        batch.getColorAt(i,color)
        const pose=new Matrix4().compose(member.position,member.quaternion,member.scale)
        assert.deepEqual(matrix.elements,pose.elements.map(Math.fround))
        assert.equal(color.getHex(),tint.getHex())
      }
    }
    // A close driver must immediately regain its actual lights and body.
    // The other car moves to slot zero with its own colour and orientation.
    fleet.reset()
    groups[0].position.set(0,0,-2)
    fleet.place(groups[0],2,compact)
    fleet.place(extra,400,compact)
    fleet.flush()
    assert.ok(groups[0].userData.detail.visible&&groups[0].userData.lights.visible)
    const remaining=scene.children.filter(m=>m.visible)
    assert.equal(remaining.length,1)
    assert.equal(remaining[0].count,1)
    const color=new Color(),matrix=new Matrix4()
    remaining[0].getColorAt(0,color)
    remaining[0].getMatrixAt(0,matrix)
    assert.equal(color.getHex(),extra.userData.tint.getHex())
    assert.deepEqual(matrix.elements,extra.matrix.elements.map(Math.fround))
    assert.equal(scene.children.reduce((sum,m)=>sum+m.count,0),1)
  }
})
