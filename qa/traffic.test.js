import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Color,Scene,Vector3} from 'three'
import {fleetSequence} from '../src/fleet-sequence.js'
import {catalog,passengerStyles,freightStyles,vanStyles,cabStyles} from '../src/vehicle-catalog.js'
import {createTrafficVehicle,repaintVehicle,distantTraffic,selectTrafficDetail,signalVehicle} from '../src/traffic.js'

const models=Object.keys(catalog)
function vehicle(style,compact=false,color=0x459def){
  return createTrafficVehicle(style,color,0,compact)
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
    const length=freightStyles.includes(style)?16.4:style==='formula'?5.4:style==='mini'?4.1:4.7
    const cap=freightStyles.includes(style)?12000:10500
    assert.ok(triangles(compact)<cap,style+' mobile budget')
    assert.equal(mid.object.geometry,eco.userData.detail.levels[1].object.geometry)
    const previous=eco.userData.tint.clone()
    repaintVehicle(full,0xab6728)
    assert.equal(near.object.children[0].material.color.getHex(),0xab6728)
    assert.equal(mid.object.material.color.getHex(),0xab6728)
    assert.equal(full.userData.tint.getHex(),0xab6728)
    assert.ok(eco.userData.tint.equals(previous))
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

test('one distant draw retains every silhouette, colour, pose and active indicator',()=>{
  const scene=new Scene(),fleet=distantTraffic(scene)
  const groups=models.map(style=>vehicle(style))
  groups.push(vehicle('car',false,0x851922))
  const [mesh]=scene.children
  assert.equal(scene.children.length,1)
  const shader={uniforms:{},vertexShader:'',fragmentShader:''}
  mesh.material.onBeforeCompile(shader)
  const poses=shader.uniforms.fleetPoses.value,colors=shader.uniforms.fleetColours.value
  const geo=mesh.geometry
  const {position,vehicleSlot,treatment}=geo.attributes
  for(const compact of [false,true]){
    fleet.reset()
    for(const [i,group] of groups.entries()){
      group.position.set(i-3,.4,-400)
      group.rotation.y=i%2?Math.PI:.2
      selectTrafficDetail(group,compact)
      fleet.place(group,400,compact)
      signalVehicle(group,i%2===0,-1)
    }
    fleet.flush()
    assert.ok(mesh.visible&&geo.drawRange.count>0)
    assert.ok(geo.drawRange.count<=groups.length*3*240)
    const boxes=groups.map(()=>new Box3()),flags=groups.map(()=>new Set())
    const p=new Vector3()
    for(let i=0;i<geo.drawRange.count;i++){
      const index=geo.index.getX(i)
      const n=vehicleSlot.getX(index)
      assert.ok(n>=0&&n<groups.length)
      flags[n].add(treatment.getX(index))
      boxes[n].expandByPoint(p.fromBufferAttribute(position,index))
    }
    for(const [i,g] of groups.entries()){
      const {detail,lights,blinker,tint}=g.userData
      assert.equal(detail.visible,false)
      assert.equal(lights.visible,false)
      assert.equal(blinker.visible,i%2===0)
      assert.deepEqual(flags[i],new Set([0,1,2]))
      const size=boxes[i].getSize(new Vector3())
      assert.ok(size.distanceTo(bounds(detail.levels[0].object))<.8,g.name+' distant silhouette')
      assert.equal(new Color().fromArray(colors,4*i).getHex(),tint.getHex())
      assert.ok(new Vector3().fromArray(poses,4*i).distanceTo(g.position)<1e-5)
      assert.ok(Math.abs(poses[4*i+3]-Math.cos(g.rotation.y))<1e-5)
      assert.ok(Math.abs(colors[4*i+3]-Math.sin(g.rotation.y))<1e-5)
    }
    const version=position.version
    fleet.reset()
    for(const g of groups)fleet.place(g,390,compact)
    fleet.flush()
    assert.equal(position.version,version,'do not stream unchanged buffers')
    fleet.reset()
    fleet.place(groups[0],2,compact)
    fleet.place(groups.at(-1),400,compact)
    fleet.flush()
    assert.ok(groups[0].userData.detail.visible&&groups[0].userData.lights.visible)
    assert.equal(new Color().fromArray(colors).getHex(),0x851922)
    for(let j=0;j<geo.drawRange.count;j++)assert.equal(vehicleSlot.getX(geo.index.getX(j)),0)
    fleet.reset()
    fleet.flush()
    assert.equal(mesh.visible,false)
    assert.equal(geo.drawRange.count,0)
  }
})

test('shuffled traffic rotates all body styles independently of the replay',()=>{
  const orders=new Set()
  for(let seed=10;seed<75;seed++){
    const next=fleetSequence(seed),repeat=fleetSequence(seed)
    let lastCar,lastTruck
    for(let lap=0;lap<4;lap++){
      for(const [kind,styles] of [['car',passengerStyles],['truck',freightStyles]]){
        const deck=[]
        for(let i=0;i<styles.length;i++){
          const item=next(kind)
          assert.deepEqual(item,repeat(kind))
          assert.ok(Number.isInteger(item.color))
          deck.push(item.style)
          if(kind==='car'){
            assert.ok(!vanStyles.includes(lastCar)||!vanStyles.includes(item.style))
            assert.notEqual(lastCar,item.style)
            lastCar=item.style
          }else{
            assert.notEqual(lastTruck,item.style)
            lastTruck=item.style
          }
        }
        assert.deepEqual(new Set(deck),new Set(styles))
        if(kind==='truck'&&lap===0)orders.add(deck.join(','))
      }
    }
  }
  assert.ok(orders.size>20)
})

test('all tractor/trailer combinations share geometry and survive pool reuse',()=>{
  const deck=fleetSequence(38272)
  const combos=new Set()
  let last
  for(let i=0;i<100;i++){
    const cabs=new Set()
    for(let n=0;n<3;n++){
      const {style,cab}=deck('truck')
      assert.notEqual(cab,last)
      last=cab
      cabs.add(cab)
      combos.add(style+':'+cab)
    }
    assert.deepEqual(cabs,new Set(cabStyles))
  }
  assert.equal(combos.size,18)
  for(const compact of [false,true]){
    const fronts=new Map(),parts=new Set()
    for(const style of freightStyles){
      const recycled=vehicle(style,compact)
      const [,chassis,wheels]=closeGeometry(recycled)
      for(const cab of cabStyles){
        const fresh=createTrafficVehicle(style,0x596acd,0,compact,cab)
        const geometry=closeGeometry(fresh)
        if(compact)assert.ok(triangles(geometry)<12000,style+' '+cab)
        const [shell]=geometry
        if(!fronts.has(cab))fronts.set(cab,shell)
        parts.add(shell)
        assert.equal(fronts.get(cab),shell)
        repaintVehicle(recycled,0x596acd,cab)
        assert.equal(recycled.userData.cab,cab)
        const updated=closeGeometry(recycled)
        updated.forEach((g,i)=>assert.equal(g,geometry[i]))
        assert.equal(updated[1],chassis)
        assert.equal(updated[2],wheels)
        assert.equal(recycled.userData.detail.levels[1].object.geometry,
          fresh.userData.detail.levels[1].object.geometry)
      }
    }
    assert.equal(parts.size,3)
  }
})
