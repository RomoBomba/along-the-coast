import * as T from 'three';

// The garden wall separates these distant crowns from the fully modelled street trees.
// Photograph the same local tree from two directions and batch the cutouts.
export function coastalGrove(renderer,scene,tree,poses){
  const studio=new T.Scene(),subject=tree.packed.clone(),light=new T.DirectionalLight('#ffdbc0',1.65);
  light.position.set(-9,12,8);studio.add(subject,light,new T.HemisphereLight('#e2d4e4','#938674',1.2));
  const size=tree.size,width=Math.hypot(size.x,size.z)*1.02,height=size.y*1.04;
  const cam=new T.OrthographicCamera(-width/2,width/2,height/2,-height/2,.1,width*4);
  const previous=renderer.getRenderTarget(),clear=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha();
  renderer.setClearColor(0,0);
  const card=new T.PlaneGeometry(width,height).translate(0,height*.5,0);
  for(let side=0;side<2;side++){
    const target=new T.WebGLRenderTarget(512,512,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
    cam.position.set(side?width*2:0,height*.5,side?0:width*2);
    cam.lookAt(0,height*.5,0);renderer.setRenderTarget(target);renderer.clear();renderer.render(studio,cam);
    const material=new T.MeshBasicMaterial({map:target.texture,alphaTest:.45,side:T.DoubleSide});
    const mesh=new T.InstancedMesh(card,material,poses.length),o=new T.Object3D();
    for(const [i,[x,z,angle,scale,y]] of poses.entries()){
      o.position.set(x,y,z);o.rotation.y=angle+side*Math.PI/2;o.scale.setScalar(scale);o.updateMatrix();mesh.setMatrixAt(i,o.matrix);
    }
    mesh.computeBoundingSphere();scene.add(mesh);
  }
  renderer.setRenderTarget(previous);renderer.setClearColor(clear,alpha);
}
