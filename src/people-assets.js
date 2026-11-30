import violet from './assets/people/f003.glb';
import stripes from './assets/people/m002.glb';
import pink from './assets/people/f001.glb';
import jacket from './assets/people/m022.glb';
import denim from './assets/people/m007.glb';
import rose from './assets/people/f005.glb';
import coat from './assets/people/m004.glb';
import navy from './assets/people/m017.glb';
import blouse from './assets/people/f002.glb';
import brown from './assets/people/m027.glb';

export async function loadPeople(loader) {
  const load=urls=>Promise.all(urls.map(url=>loader.loadAsync(url)));
  const [walkers,seated]=await Promise.all([load([violet,stripes,pink,jacket]),load([denim,rose,coat,navy,blouse,brown])]);
  const drivers=seated.map(({scene})=>{
    scene.updateMatrixWorld(true);
    return scene.getObjectByProperty('isMesh',true);
  });
  return {walkers,drivers};
}
