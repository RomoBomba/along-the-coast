import * as T from 'three';
import golden from './assets/gold-coast-light.png';
import pink from './assets/arcade-coast-light.png';

export async function loadCoastalLight(){
  const loader=new T.TextureLoader();
  return Promise.all([golden,pink].map(async url=>{
    const map=await loader.loadAsync(url);
    map.mapping=T.CubeUVReflectionMapping;
    map.colorSpace=T.SRGBColorSpace;
    map.flipY=false;
    map.generateMipmaps=false;
    map.minFilter=map.magFilter=T.LinearFilter;
    return map;
  }));
}

// Each atlas stores linear radiance divided by five before sRGB encoding.
export const radianceScale=5;
export const coastalLooks={
  gold:{
    index:0,sunY:.041,
    sky:'#afcce3',ground:'#92806c',key:'#ffca90',fill:'#a2c6e7',
    hemiPower:.83,keyPower:3.18,fillPower:.39,environment:.78,
    fog:'#d9b7a4',density:.0048,exposure:1.04,
    water:{deep:'#23586b',shallows:'#74b6ab',farWater:'#999d9e',beachGlow:'#9b8a73',foam:'#ffe9cf',gold:'#ffd58f'}
  },
  arcade:{
    index:1,sunY:.032,
    sky:'#b6b9dc',ground:'#817286',key:'#ffb2a1',fill:'#9ebadd',
    hemiPower:.84,keyPower:2.08,fillPower:.40,environment:.75,
    fog:'#b49aaf',density:.0054,exposure:.99,
    water:{deep:'#233b59',shallows:'#648d9e',farWater:'#8589a1',beachGlow:'#817489',foam:'#e5d6e5',gold:'#ffb198'}
  }
};
