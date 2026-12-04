import * as T from 'three';

// Both tools have a tabletop origin. The driver rests on the grip and the blade.
export function makePitTools(){
  const steel=new T.MeshStandardMaterial({color:'#c3c6c1',metalness:.78,roughness:.31});
  const amber=new T.MeshStandardMaterial({color:'#b65b24',roughness:.50});
  const rubber=new T.MeshStandardMaterial({color:'#303633',roughness:.86});

  const wrench=new T.Shape();
  wrench.moveTo(.112,.016);
  wrench.lineTo(.094,.006);wrench.lineTo(.095,-.005);wrench.lineTo(.105,-.011);wrench.lineTo(.123,-.002);
  wrench.quadraticCurveTo(.118,-.025,.096,-.025);
  wrench.quadraticCurveTo(.081,-.025,.072,-.011);
  wrench.bezierCurveTo(.059,-.006,-.047,-.006,-.063,-.009);
  wrench.quadraticCurveTo(-.074,-.011,-.081,-.019);
  wrench.bezierCurveTo(-.116,-.036,-.129,.018,-.095,.023);
  wrench.quadraticCurveTo(-.080,.025,-.066,.012);
  wrench.bezierCurveTo(-.053,.007,.058,.007,.071,.011);
  wrench.quadraticCurveTo(.082,.032,.102,.026);wrench.lineTo(.112,.016);
  const ring=new T.Path();
  for(let i=0;i<24;i++){
    const a=2*Math.PI*i/24,r=i%2?.013:.015;
    ring[i?'lineTo':'moveTo'](-.097+r*Math.cos(a),r*Math.sin(a));
  }
  ring.closePath();wrench.holes.push(ring);
  const forged=new T.ExtrudeGeometry(wrench,{depth:.006,bevelEnabled:true,bevelSegments:1,bevelSize:.0009,bevelThickness:.0009,curveSegments:7});
  forged.rotateX(-Math.PI/2).translate(0,.0009,0);

  function turned(profile,style){
    const geometry=new T.LatheGeometry(profile.map(([x,r])=>new T.Vector2(r,x)),24);
    const v=geometry.attributes.position;
    for(let i=0;i<v.count;i++){
      const x=v.getX(i),y=v.getY(i),z=v.getZ(i);
      if(style==='grip'){
        const groove=1-.12*(.5+.5*Math.cos(6*Math.atan2(z,x)));
        v.setXYZ(i,x*groove,y,z*groove);
      }else if(style==='blade' && y>.084){
        const t=Math.min(1,(y-.084)/.017);
        v.setXYZ(i,x*(1-.89*t),y,z*(1+.52*t));
      }
    }
    geometry.computeVertexNormals();
    return geometry.rotateZ(-Math.PI/2-.086);
  }
  const grip=turned([[-.125,0],[-.124,.011],[-.118,.018],[-.103,.020],[-.041,.019],[-.023,.014],[-.016,.014],[-.016,0]],'grip');
  const collar=turned([[-.022,0],[-.022,.0145],[-.016,.016],[-.009,.015],[-.006,.010],[-.006,0]]);
  const blade=turned([[-.009,.0036],[.083,.0036],[.095,.0033],[.106,.0031],[.106,0]],'blade');
  const parts=[grip,collar,blade];
  for(const g of parts)g.computeBoundingBox();
  const floor=Math.min(...parts.map(g=>g.boundingBox.min.y));
  for(const g of parts)g.translate(0,-floor,0);
  return {pitSpanner:[forged,steel,false],pitGrip:[grip,amber,false],pitCollar:[collar,rubber,false],pitBlade:[blade,steel,false]};
}
