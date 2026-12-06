// The horizon and sun are anchored. Only the upper cloud layer advects.
export const coastalSkyGLSL = `
  uniform sampler2D dome;
  uniform float cloudDrift,pinkSky;
  vec2 cloudUv(vec2 uv,float drift){
    float upper=smoothstep(.094,.32,uv.y);
    uv.x+=drift*upper;
    uv.y+=.49*max(uv.y-.094,0.)*(1.-uv.y);
    return uv;
  }
  vec3 cloudColour(vec3 c,float elevation,float pink){
    float luma=dot(c,vec3(.2126,.7152,.0722));
    float light=smoothstep(.45,.84,luma);
    vec3 shade=mix(vec3(.77,.90,1.10),vec3(.88,.90,1.06),pink);
    vec3 highlight=mix(vec3(1.055,1.045,1.015),vec3(1.085,1.055,1.025),pink);
    float layer=smoothstep(.012,.19,elevation);
    vec3 graded=(c-.50)*mix(1.04,1.18,layer)+.50;
    graded*=mix(shade,highlight,light);
    return clamp(graded,0.,1.);
  }
  vec3 sampleCoastalSky(vec2 uv){
    vec2 p=cloudUv(uv,cloudDrift),dx=dFdx(p),dy=dFdy(p);
    // At the panorama seam the neighbouring texels wrap from 1 to 0.
    dx.x-=round(dx.x);
    dy.x-=round(dy.x);
    return cloudColour(textureGrad(dome,p,dx,dy).rgb,uv.y,pinkSky);
  }
`;
