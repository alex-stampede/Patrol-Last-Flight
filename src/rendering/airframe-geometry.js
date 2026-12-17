export function drawAlternateAirframe(face,model,{pale,mid,edge,dark},actor, sweep=0){
  const falcon=model==='falcon';
  function tube(stations,colors){
    const rings=stations.map(([x,y,z,w,h])=>Array.from({length:8},(_,j)=>{
      const turn=(j+.5)*Math.PI/4;
      return [x+Math.cos(turn)*w,y+Math.sin(turn)*h,z];
    }));
    for(let i=1;i<rings.length;i++){
      for(let j=0;j<8;j++){
        const k=(j+1)%8;
        face([rings[i-1][j],rings[i-1][k],rings[i][k],rings[i][j]],colors[j%colors.length]);
      }
    }
    face(rings[0],colors[0]);face(rings[rings.length-1],colors[0]);
  }
  function slab(points,depth,color){
    const lower=points.map(([x,y,z])=>[x,y-depth,z]);
    face(points,color);face(lower,mid);
    for(let i=0;i<points.length;i++){
      const j=(i+1)%points.length;face([points[i],points[j],lower[j],lower[i]],edge);
    }
  }
  function exhaust() {}
  function engine(x,y,z,r){
    tube([[x,y,z+2,r*1.1,r],[x,y,z,r,r],[x,y,z-.29,r*.77,r*.77]],[edge,dark,mid,dark]);
    exhaust(x,y,z-.68,r);
    tube([[x,y,z-.31,r*.68,r*.68],[x,y,z-.66,r*.58,r*.58]],[[255,169,80],[248,110,48]]);
  }
  if(model==='raptor'){
    const profiles=[
      [14.5,.10,.06,-.06],[11,1.23,.55,-.48],[7.9,2.02,1.02,-.77],
      [4.6,3.34,1.42,-1.08],[1,4.25,1.52,-1.30],
      [-5.6,3.83,1.40,-1.31],[-10,3.19,1.04,-.94]
    ];
    const rings=profiles.map(([z,w,top,bottom])=>[
      [-w*.46,top,z],[w*.46,top,z],[w,.09,z],[w*.71,bottom,z],
      [-w*.71,bottom,z],[-w,.09,z]
    ]);
    const shades=[mid,edge,mid,mid,edge,pale];
    for(let i=1;i<rings.length;i++)for(let j=0;j<6;j++){
      const next=(j+1)%6;
      face([rings[i-1][j],rings[i-1][next],rings[i][next],rings[i][j]],shades[j]);
    }
    face(rings[0],pale);face(rings.at(-1),edge);
    tube([[0,1.13,9.3,.32,.14],[0,1.74,7,1.23,.55],[0,1.83,4.9,1.32,.54],
      [0,1.49,2.8,.68,.18]],[[78,111,136],[57,84,111],[40,62,88],[69,91,113]]);
    for(const side of [-1,1]){
      const v=points=>points.map(([x,y,z])=>[x*side,y,z]);
      slab(v([[3.18,.42,4.65],[10.30,.22,-.87],[10.65,.22,-2.63],[9.95,.22,-3.32],[3.64,.42,-5.7]]),.48,pale);
      face(v([[4.07,.455,3.15],[9.85,.253,-1.03],[10.09,.253,-2.42],[9.49,.253,-2.91],[4.12,.448,-5.05]]),[122,139,156]);
      slab(v([[3.0,.45,-5.9],[6.87,.27,-7.8],[6.69,.27,-9.2],[5.60,.27,-10.85],[2.90,.38,-9.55]]),.34,mid);
      face(v([[2.75,.99,-4.79],[4.72,5.45,-7.1],[5.10,5.03,-8.75],[3.45,.86,-10.22]]),pale);
      face(v([[3.02,1.45,-5.67],[4.59,4.75,-7.32],[4.8,4.46,-8.37],[3.55,1.32,-9.47]]),edge);
      face(v([[2.04,.25,5.14],[3.32,.39,4.12],[3.75,-.73,3.68],[2.57,-1.12,4.81]]),[25,33,48]);
      face(v([[.38,.61,-10.25],[2.91,.61,-10.25],[2.91,-.89,-10.25],[.38,-.89,-10.25]]),dark);
      face(v([[.7,.36,-10.29],[2.6,.36,-10.29],[2.6,-.64,-10.29],[.7,-.64,-10.29]]),[249,150,67]);
      exhaust(side*1.65,-.15,-10.36,1.25);
    }
    return;
  }
  if(falcon){
    tube([[0,0,15,.13,.12],[0,.05,9,1.23,.85],[0,0,4,1.85,1.45],[0,-.05,-5,1.77,1.45],[0,0,-10,1.31,1.1]],[pale,pale,mid,edge,edge,mid]);
    tube([[0,-.85,5,1.25,.47],[0,-1.03,.4,1.36,.60],[0,-.65,-4,1.42,.8]],[dark,edge,mid,edge]);
    const fin=[[-.23,.9,-2],[-.11,5.15,-7.4],[-.11,5.05,-9.6],[-.23,1,-10.7]];
    const opposite=fin.map(([x,y,z])=>[-x,y,z]);
    face(fin,edge);face(opposite,mid);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;face([fin[i],fin[j],opposite[j],opposite[i]],pale);
    }
    engine(0,0,-10,1.28);
  }else{
    tube([[0,0,17,.14,.11],[0,.21,11,1.47,.88],[0,.1,5,2.04,1.48],[0,0,-5,2.85,1.25],[0,-.08,-9,1.83,.56]],[pale,pale,mid,edge,mid]);
  }
  tube(falcon?[[0,.81,9,.26,.13],[0,1.54,6.5,1.09,.56],[0,1.45,3,1.08,.45],[0,.96,1.4,.45,.13]]:
    [[0,.88,11,.4,.18],[0,1.49,8.2,1.05,.61],[0,1.56,4.15,1.17,.56],[0,1.16,2.5,.62,.18]],
    [[113,180,191],[224,196,138],[49,76,104],[48,66,91]]);
  for(const side of [-1,1]){
    const mirror=points=>points.map(([x,y,z])=>[x*side,y,z]);
    if(falcon){
      slab(mirror([[1.3,.20,4.6],[8.6,.02,-2],[8.35,.02,-4.1],[1.48,.2,-5.8]]),.34,pale);
      slab(mirror([[1.15,.26,-6],[5.25,.13,-8.5],[4.9,.13,-10.5],[1.15,.25,-10]]),.29,mid);
    }else{
      const [tipX,tipZ]=[12-sweep*2,-2-sweep*5];
      slab(mirror([[2.5,.53,3.2],[tipX,.36,tipZ],[tipX-.5,.36,tipZ-2.3],[3.35,.49,-6.25]]),.62,pale);
      tube([[side*2.85,-.22,4,1.37,.91],[side*3.05,-.15,-6,1.63,1.15],[side*3.08,-.12,-11,1.43,1.11]],[edge,pale,mid,dark,mid]);
      slab(mirror([[3.50,.4,-6],[7.2,.27,-9],[6.95,.27,-11.6],[3.45,.44,-10.9]]),.35,mid);
      face(mirror([[3,.68,-4],[3.8,4.98,-8.2],[3.87,4.83,-10.4],[3.14,.74,-11]]),edge);
      engine(side*3.08,-.12,-11,1.28);
    }
  }
}
