// Geometry is in game units, with +Z facing forward and the sole at Y=0.
export function characterWorkshop(THREE, portraits, {material, cityColors, primitiveGeometries, batchStatic, jerseyMap, clothMaps, sharedMaterials}) {
  const geometryCache=new Map(), clothMaterials=new Map();
  function cloth(color,stripes) {
    const key=color+'-'+stripes;
    if(!clothMaterials.has(key)){
      const mat=new THREE.MeshStandardMaterial({map:clothMaps[stripes?1:0],color,roughness:.95});
      clothMaterials.set(key,mat);sharedMaterials.add(mat);
    }
    return clothMaterials.get(key);
  }
  let hero=false;
  const coloredSphere=new THREE.SphereGeometry(1,10,7);
  const closeSphere=new THREE.SphereGeometry(1,20,14);
  primitiveGeometries.add(closeSphere);
  primitiveGeometries.add(coloredSphere);
  // Only the runner wears these materials. Both textures tile and have mipmaps.
  function relief(knit) {
    const n=128, pixels=new Uint8Array(n*n*4);
    let seed=213;
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const i=4*(y*n+x), u=x*Math.PI/4, v=y*Math.PI/4;
      const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296-.5);
      const dx=knit?52*Math.sin(2*u+Math.cos(v)):noise()*58;
      const dy=knit?42*Math.cos(v)*Math.cos(u):noise()*58;
      pixels.set([128+dx,128+dy,128+Math.sqrt(16129-dx*dx-dy*dy),255],i);
    }
    const map=new THREE.DataTexture(pixels,n,n);
    map.wrapS=map.wrapT=THREE.RepeatWrapping;
    map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearMipmapLinearFilter;
    map.repeat.set(knit?5:3,knit?3:2);map.generateMipmaps=true;map.needsUpdate=true;
    return map;
  }
  function finish(roughness,metalness,normalMap,strength){
    const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness,metalness});
    if(normalMap){mat.normalMap=normalMap;mat.normalScale.setScalar(strength);}
    sharedMaterials.add(mat);
    return mat;
  }
  const skinFinish=finish(.5,.015,relief(false),.36);
  const jerseyFinish=finish(.86,.018,relief(true),.45);
  const trimFinish=finish(.48,.16), curlsFinish=finish(.64,.02), eyeFinish=finish(.21,.02);
  const eyeSphere=new THREE.SphereGeometry(1,32,24);
  primitiveGeometries.add(eyeSphere);
  // Rigid trim shares one draw call per joint, including the piping and stitching.
  function tintPiece(obj,color,mat=trimFinish) {
    obj.material=mat;
    obj.userData.tint=new THREE.Color(color);
    return obj;
  }
  function bead(parent,mat,color,x,y,z,w,h,d,geo=closeSphere){
    const obj=piece(parent,geo,mat,x,y,z);
    obj.scale.set(w,h,d);
    return tintPiece(obj,color,mat);
  }
  function profile(rows) {
    const result=[];
    for(let i=0;i<rows.length-1;i++){
      const a=rows[i],b=rows[i+1],before=rows[i-1]||a,after=rows[i+2]||b;
      const steps=Math.max(2,Math.ceil((b[0]-a[0])/.025));
      for(let j=0;j<steps;j++){
        const t=j/steps, row=[a[0]+(b[0]-a[0])*t];
        for(let k=1;k<=3;k++){
          const x=a[k]||0,y=b[k]||0;
          const tangent=(l,r)=>l*r>0?2*l*r/(l+r):0;
          const m=tangent(x-(before[k]||0),y-x), n=tangent(y-x,(after[k]||0)-y);
          row.push(x+(y-x)*t*t*(3-2*t)+t*(1-t)*((1-t)*m-t*n));
        }
        result.push(row);
      }
    }
    return result.concat([rows.at(-1)]);
  }
  const skinParts=new Set(['thigh','shin','upper-arm','forearm']);
  const jerseyRows=[
    [1.078,.261,.172],[1.105,.271,.18],[1.13,.263,.173],[1.162,.269,.182],
    [1.185,.25,.169],[1.22,.243,.164],[1.245,.247,.165],[1.28,.232,.155],
    [1.34,.242,.161],[1.43,.272,.174],[1.52,.303,.185],[1.594,.325,.189],
    [1.65,.344,.181],[1.69,.351,.164],[1.724,.345,.148],[1.749,.309,.139],
    [1.768,.263,.131],[1.787,.189,.12],[1.80,.124,.103]
  ];
  const faceIndices=unpack(portraits.indices,Uint16Array);
  const tint=unpack(portraits.tint,Uint8Array);
  const people=[
    // Face, complexion, hair, cut, build, height and trouser cloth are independent of occupation.
    [0,0xc79068,0x32241e,'wave',1.00,1.04,0x3b495b],
    [1,0x965e47,0x302123,'bun',.92,1.01,0x545546],
    [2,0xc79571,0x242326,'crop',1.07,.99,0x434c59],
    [3,0xc39b80,0xb3aaa2,'bun',1.06,.92,0x635b62],
    [4,0x875942,0x251f20,'coils',1.13,1.08,0x475763],
    [5,0xe2af89,0x934e38,'bob',.93,1.03,0x59544d],
    [6,0xcc9b7f,0x332b29,'tail',.88,.98,0x435165],
    [7,0xc69776,0x888683,'part',1.1,.97,0x57584b],
    [0,0xb77d59,0x453229,'crop',1.16,1.0,0x49504f],
    [5,0xd5a582,0x816147,'wave',1.08,.96,0x5b5654],
    [4,0xa36a4c,0x342628,'crop',.94,1.04,0x3f4553],
    [1,0x89533d,0x30292a,'coils',1.04,.95,0x684f48]
  ];
  const numberMaterial=new THREE.MeshStandardMaterial({map:jerseyMap,transparent:true,depthWrite:false,roughness:.93});
  const down=new THREE.Vector3(0,-1,0);
  function unpack(data,Type) {
    return new Type(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer);
  }
  function points(data) {
    return Float32Array.from(unpack(data,Int16Array),x=>x/10000);
  }
  function cached(key,build) {
    if (!geometryCache.has(key)) {
      const geo=build();
      primitiveGeometries.add(geo); geometryCache.set(key,geo);
    }
    return geometryCache.get(key);
  }
  function node(parent,x=0,y=0,z=0) {
    const obj=new THREE.Group();obj.position.set(x,y,z);parent.add(obj);return obj;
  }
  function piece(parent,geo,mat,x=0,y=0,z=0) {
    const obj=new THREE.Mesh(geo,mat);obj.position.set(x,y,z);obj.castShadow=true;parent.add(obj);return obj;
  }
  function oval(parent,color,x,y,z,w,h,d) {
    if(hero)return bead(parent,color===people[0][1]?skinFinish:trimFinish,color,x,y,z,w,h,d);
    const obj=piece(parent,coloredSphere,material(color),x,y,z);obj.scale.set(w,h,d);return obj;
  }
  function geometry(positions,indices,colors) {
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setIndex(indices);
    if(colors)geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.computeVertexNormals();return geo;
  }
  // Elliptical cross sections describe the actual outline of the cloth and anatomy.
  function loft(parent,key,color,rows,fold=0) {
    const skin=skinParts.has(key), shirt=key.startsWith('torso-');
    if(hero){
      if(shirt)rows=jerseyRows;
      rows=profile(rows);
      fold=skin?.005:shirt?.027:['sleeve','shorts'].includes(key)?.023:fold;
    }
    const geo=cached((hero?'hero/':'')+key,()=>{
      const pos=[],uv=[],idx=[],colors=[],n=hero?96:14,stride=n+1;
      const base=new THREE.Color(color);
      for(const [y,w,d,z=0] of rows)for(let i=0;i<=n;i++){
        const a=(i/n-.25)*2*Math.PI, t=(y-rows[0][0])/(rows.at(-1)[0]-rows[0][0]);
        let ripple=1+fold*Math.sin(a*6+y*3)*Math.cos(a*3-y*2);
        if(hero){
          const crease=shirt?Math.exp(-((y-1.19)**2)/.012):.4;
          ripple+=fold*(.4*Math.sin(11*a-12*y)+.19*Math.sin(17*a+29*y)
            +crease*Math.sin(85*y+3*Math.sin(a*2)+Math.cos(a*5)));
          // Darken under hems, in folds and at the armpits without a shadow pass.
          let ao=.97+.06*Math.cos(a*2)+2*(ripple-1);
          if(skin)ao-=.23*t**6;
          if(shirt)ao-=.23*Math.abs(Math.sin(a))**4*t+.13*crease;
          if(key==='shorts')ao-=.22*t*t;
          colors.push(base.r*ao,base.g*ao,base.b*ao);
        }
        pos.push(w*Math.sin(a)*ripple,y,z+d*Math.cos(a)*ripple);
        uv.push(i/n,t);
      }
      for(let r=0;r<rows.length-1;r++)for(let i=0;i<n;i++){
        const a=r*stride+i,b=a+1;idx.push(a,b,a+stride,b,b+stride,a+stride);
      }
      for(const end of [0,rows.length-1]) {
        const cap=pos.length/3;
        pos.push(...pos.slice(end*stride*3,(end*stride+n)*3));
        for(let i=0;i<n;i++){
          uv.push(.5,.5);
          if(hero)colors.push(base.r*.74,base.g*.74,base.b*.74);
        }
        for(let i=1;i<n-1;i++){
          if(end)idx.push(cap,cap+i,cap+i+1);else idx.push(cap,cap+i+1,cap+i);
        }
      }
      const geo=geometry(pos,idx,hero?colors:null);
      geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      const norm=geo.attributes.normal, seam=new THREE.Vector3(), other=new THREE.Vector3();
      for(let j=0;j<rows.length;j++){
        const left=j*stride,right=left+n;
        seam.fromBufferAttribute(norm,left).add(other.fromBufferAttribute(norm,right)).normalize();
        norm.setXYZ(left,seam.x,seam.y,seam.z);norm.setXYZ(right,seam.x,seam.y,seam.z);
      }
      return geo;
    });
    return piece(parent,geo,hero?(skin?skinFinish:jerseyFinish):material(color));
  }
  function stroke(parent,color,coords,radius) {
    const curve=new THREE.CatmullRomCurve3(coords.map(p=>new THREE.Vector3(...p)));
    return piece(parent,new THREE.TubeGeometry(curve,Math.max(4,coords.length*2),radius,6,false),material(color));
  }
  function panel(parent,color,p) {
    const geo=geometry(p.flat(),[0,1,2,0,2,3]);
    if (geo.attributes.normal.getZ(0)<0) {geo.setIndex([2,1,0,3,2,0]);geo.computeVertexNormals();}
    return piece(parent,geo,hero?(skin?skinFinish:jerseyFinish):material(color));
  }

  // Subdivide shared edges once per pass. Keep the eye and neck boundaries fixed.
  function sculptFace(positions,indices,colors){
    const p=Array.from(positions), bell=(a,r)=>Math.exp(-((a/r)**2));
    for(let i=0;i<p.length;i+=3){
      const x=p[i],y=p[i+1],z=p[i+2], ax=Math.abs(x);
      const neck=bell(y-.047,.09)*bell(z,.148);
      const jaw=bell(y-.154,.048)*bell(z-.14,.13);
      const cheek=bell(y-.257,.053)*bell(ax-.09,.05);
      const nose=bell(ax,.034)*bell(y-.254,.051)*THREE.MathUtils.smoothstep(z,.265,.31);
      const smile=bell(y-.177,.034)*bell(z-.27,.045);
      p[i]*=1-.19*neck+.075*jaw-.052*cheek-.1*nose;
      p[i+1]+=smile*Math.min(1,(ax/.052)**2)*.018-.006*jaw;
      p[i+2]-=.008*cheek+.009*nose+neck*z*.095;
      const beard=bell(y-.113,.048)*bell(z-.213,.12);
      const shade=1-.39*beard-.28*neck-.21*bell(y-.387,.05)-.14*bell(y-.32,.024)*bell(ax-.064,.032);
      const lashes=bell(y-.337,.009)*bell(ax-.062,.033)*bell(z-.249,.023);
      colors[i]*=1-.76*lashes;colors[i+1]*=1-.82*lashes;colors[i+2]*=1-.84*lashes;
      colors[i]*=shade*(1+.1*cheek-.16*beard);colors[i+1]*=shade*(1-.25*smile);colors[i+2]*=shade;
    }
    for(let pass=0;pass<2;pass++){
      const n=p.length/3, edges=new Map(), next=[], sums=new Float32Array(p.length), degree=new Uint16Array(n);
      function midpoint(a,b,c){
        const id=Math.min(a,b)*n+Math.max(a,b);
        let edge=edges.get(id);
        if(edge){
          for(let k=0;k<3;k++)p[3*edge.m+k]=.75*p[3*edge.m+k]+.125*(p[3*edge.c+k]+p[3*c+k]);
          edge.closed=true;return edge.m;
        }
        const m=p.length/3;
        edges.set(id,{a,b,c,m});
        for(let k=0;k<3;k++){
          p.push((p[a*3+k]+p[b*3+k])*.5);
          colors.push((colors[a*3+k]+colors[b*3+k])*.5);
          sums[a*3+k]+=p[b*3+k];sums[b*3+k]+=p[a*3+k];
        }
        degree[a]++;degree[b]++;
        return m;
      }
      for(let i=0;i<indices.length;i+=3){
        const a=indices[i],b=indices[i+1],c=indices[i+2];
        const d=midpoint(a,b,c),e=midpoint(b,c,a),f=midpoint(c,a,b);
        next.push(a,d,f,d,b,e,f,e,c,d,e,f);
      }
      for(const edge of edges.values())if(!edge.closed)degree[edge.a]=degree[edge.b]=0;
      for(let i=0;i<n;i++)if(degree[i])for(let k=i*3;k<i*3+3;k++)p[k]=.625*p[k]+.375*sums[k]/degree[i];
      indices=next;
    }
    const geo=geometry(p,indices,colors),uv=[];
    for(let i=0;i<p.length;i+=3)uv.push(p[i]*2+.5,p[i+1]*1.7);
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    return geo;
  }
  function expression(parent,side,x,y,z,r){
    const eye=(color,u,v,depth,w,h,d)=>bead(parent,eyeFinish,color,side*x+r*u,y+r*v,z+r*depth,r*w,r*h,r*d,eyeSphere);
    eye(0xfff3dd,0,0,0,1.02,.92,1.005);
    eye(0x291716,0,-.045,.942,.495,.536,.129);
    eye(0xa26230,0,-.061,1.007,.415,.44,.085);
    eye(0x16121a,0,-.035,1.067,.29,.315,.048);
    eye(0xfffcee,-.15,.125,1.112,.113,.11,.041);
    eye(0xffe6a3,.18,-.199,1.093,.054,.051,.022);
    eye(0xffcc79,-.025,-.39,1.062,.115,.038,.023);
    // The brow follows a continuous arch clear of the smoothed forehead.
    const lift=side===1?.009:.002;
    for(const [i,pts] of [
      [[.027,.357,.277],[.047,.368,.273],[.074,.375,.264],[.096,.372,.25]],
      [[.088,.374,.256],[.104,.37,.242],[.118,.36,.226]]
    ].entries())stroke(parent,0x38221c,pts.map(([u,v,d])=>[side*u,v+lift,d]),i?.004:.0072);
  }
  function runnerHair(head){
    // Stagger the curls around the nape, the temples and the edge of the cap.
    const lockSphere=cached("hero/lock",()=>new THREE.SphereGeometry(1,16,12));
    for(let layer=0;layer<3;layer++){
      const count=16+layer*2;
      for(let i=0;i<count;i++){
        const angle=1.21+(Math.PI*2-2.42)*(i+.38*(layer%2))/(count-1);
        const wave=Math.sin(i*37+layer*4),height=.031+.006*wave;
        const x=Math.sin(angle),z=Math.cos(angle);
        const edge=.381+.05*z;
        const y=edge-.118+.042*layer+.01*wave+.005*z+.018*Math.sin(i*1.41)*(1-layer*.5);
        const reach=.129+.014*layer-.008*wave+.006*Math.cos(i*2)-(layer===2?.007:0);
        const lock=bead(head,curlsFinish,[0x38211b,0x522e20,0x452619][(i+layer)%3],
          x*reach,y,.054+z*(reach+.038),.036,height*1.34,.039,lockSphere);
        lock.rotation.set(.36*x,.6*wave,.51*wave);
        const points=[];
        for(let j=0;j<=8;j++){
          const a=j*.51+.95*wave+i*.76, radius=.026-.001*j;
          const tangent=radius*Math.cos(a);
          points.push([lock.position.x+.030*x+z*tangent,y+.005+.029*Math.sin(a),lock.position.z+.030*z-x*tangent]);
        }
        const coil=stroke(head,0x653822,points,.006);
        tintPiece(coil,i%3?0x532c1d:0x6a3924,curlsFinish);
      }
    }
    bead(head,curlsFinish,0x331e18,0,.341,-.014,.18,.111,.169,eyeSphere);
    // A fitted six-panel crown with a short curved bill.
    const cap=(u,v)=>{
      const r=Math.sin(v*1.54), front=Math.cos(u);
      return [.196*r*Math.sin(u),.614-.239*(1-Math.cos(v*1.54))+.05*front*r*r,.055+.239*r*front];
    };
    const pos=[],uv=[],idx=[],col=[],red=new THREE.Color(0xe83e24);
    for(let j=0;j<=24;j++)for(let k=0;k<=96;k++){
      const u=k*Math.PI/48,v=j/24,i=j*97+k;
      const shade=1-.23*v**3-.09*Math.cos(6*u)**8;
      pos.push(...cap(u,v));uv.push(k/96,v);col.push(red.r*shade,red.g*shade,red.b*shade);
      if(j&&k)idx.push(i-98,i-1,i-97,i-97,i-1,i);
    }
    const crown=geometry(pos,idx,col);
    crown.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    piece(head,crown,jerseyFinish);
    const line=(color,points,r)=>tintPiece(stroke(head,color,points,r),color);
    const ring=(v)=>Array.from({length:65},(_,i)=>cap(i*Math.PI/32,v));
    line(0x962e22,ring(1),.01);line(0xffc15a,ring(.947),.003);
    for(let i=0;i<6;i++)line(0xbe3824,Array.from({length:12},(_,j)=>cap((i+.5)*Math.PI/3,j/11)),.003);
    bead(head,trimFinish,0xffbb39,0,.617,.055,.019,.011,.019);
    const bill=bead(head,trimFinish,0xbf301f,0,.429,.266,.191,.018,.128,eyeSphere);
    bill.rotation.x=.09;
    line(0xffb238,Array.from({length:31},(_,i)=>{
      const a=(i/30-.5)*Math.PI;
      return [.19*Math.sin(a),.429-.011*Math.cos(a),.266+.128*Math.cos(a)];
    }),.004);
    // Enamel pins face the crowd and the chase camera.
    for(const side of [-1,1]){
      const z=side===1?.287:-.179, y=side===1?.487:.407;
      bead(head,trimFinish,0xffbd3c,0,y,z,.048,.048,.012);
      bead(head,trimFinish,0x063e60,0,y,z+side*.006,.041,.041,.011);
      const a=[-.016*side,y-.021,z+side*.018],b=[a[0],y+.021,a[2]];
      const c=[-a[0],a[1],a[2]],d=[-a[0],b[1],a[2]];
      for(const path of [[a,b],[b,c],[c,d]])line(0xfff4da,path,.0054);
      bead(head,trimFinish,0xffc44c,side*.116,.394,-.134,.009,.009,.008);
    }
  }
  function faceMesh(parent,index) {
    const [shape,skin,hair]=people[index], data=portraits.faces[shape];
    const geo=cached((hero?'hero/':'')+'portrait-'+index,()=>{
      const positions=points(data.positions),colors=[];
      const base=new THREE.Color(skin),lip=base.clone().multiply(new THREE.Color(.84,.49,.53));
      const stubble=new THREE.Color(hair), c=new THREE.Color();
      for(let i=0;i<positions.length/3;i++) {
        c.copy(base).lerp(lip,tint[i*2]/255*.69);
        if(index===0||index===7||index===8) c.lerp(stubble,tint[i*2+1]/255*.29);
        colors.push(c.r,c.g,c.b);
      }
      if(hero)return sculptFace(positions,Array.from(faceIndices),colors);
      return geometry(positions,Array.from(faceIndices),colors);
    });
    piece(parent,geo,hero?skinFinish:cityColors);
    const [x,y,z]=data.eye,r=data.eyeRadius;
    for(const side of [-1,1]) {
      if(hero){expression(parent,side,x,y,z,r);continue;}
      oval(parent,0xe6dcd1,side*x,y,z,r,r,r);
      oval(parent,index%3===0?0x514638:0x51382e,side*x,y,z+r*.93,r*.47,r*.49,r*.105);
      oval(parent,0x262221,side*x,y,z+r*1.015,r*.235,r*.26,r*.055);
      oval(parent,0xf8ead7,side*x-r*.13,y+r*.15,z+r*1.055,r*.076,r*.076,r*.03);
      const brow=data.brow, vertices=[],indices=[];
      for(let i=0;i<brow.length;i++) {
        const [bx,by,bz]=brow[i],t=i/(brow.length-1),thick=.0016+.005*Math.sin(Math.PI*t)**.68;
        vertices.push(side*bx,by-thick,bz+.001,side*bx,by+thick,bz+.001);
        if(i) {
          const a=i*2; const face=[a-2,a,a-1,a-1,a,a+1];
          indices.push(...(side===1?face:face.reverse()));
        }
      }
      piece(parent,geometry(vertices,indices),material(hair));
    }
  }
  function hairMesh(parent,index,hat) {
    if(hero){runnerHair(parent);return;}
    const [shape,,hair,cut]=people[index], raw=portraits.faces[shape];
    const geo=cached('hair-'+index+'-'+hat,()=>{
      const p=points(raw.scalp), idx=[], colors=[];
      const color=new THREE.Color(hat==='cap'?0xb34432:hat==='helmet'?[0x385962,0xa75442,0x536b58,0x68667a][index%4]:hair);
      const c=new THREE.Color();
      for(let j=0;j<14;j++)for(let k=0;k<48;k++){
        const v=j*48+k,a=k*Math.PI/24,f=j/13,front=Math.cos(a);
        const wave=Math.sin(a*10+f*4);
        const shell=hat==='cap'||hat==='helmet';
        const volume=shell?(hat==='helmet'?.032:.019):cut==='coils'?.027+.012*Math.sin(a*13+f*21):cut==='wave'?.028+.016*wave:.012;
        p[v*3]+=Math.sin(a)*f*volume;
        p[v*3+1]+=(1-f*f)*volume+(cut==='part'&&!shell?.024*Math.sin(a)*Math.sin(f*Math.PI):0);
        p[v*3+2]+=front*f*volume;
        if(!shell) {
          const fringe=cut==='crop'?.003:cut==='wave'||cut==='part'?.018:.009;
          p[v*3+1]-=f**3*(fringe*Math.max(0,front)+.022*(.5+.5*Math.sin(a*7+f)));
        } else {
          p[v*3+2]+=.018*f*f*front;
        }
        if(j>7 && cut==='bob'&&!shell) p[v*3+1]-=.16*Math.pow((j-7)/6,1.5)*(1-Math.max(0,front)**3);
        if(hat==='helmet')p[v*3+1]-=.055*f*f*(1-Math.max(0,front));
        c.copy(color).multiplyScalar(shell?1:.96+.115*wave);colors.push(c.r,c.g,c.b);
        if(j===13)continue;
        const b=j*48+(k+1)%48;idx.push(v,v+48,b,b,v+48,b+48);
      }
      return geometry(p,idx,colors);
    });
    piece(parent,geo,cityColors);
    const surface=geo.attributes.position;
    const scalpPoint=(j,k)=>[surface.getX(j*48+(k+48)%48),surface.getY(j*48+(k+48)%48),surface.getZ(j*48+(k+48)%48)];
    const top=.555;
    if(hat==='cap') {
      const [,edgeY,edgeZ]=scalpPoint(13,0);
      const brim=oval(parent,0xc4503a,0,edgeY-.002,edgeZ-.010,.158,.014,.112);brim.rotation.x=.08;
      oval(parent,0xcb6044,0,top+.023,.052,.014,.012,.014);
      for(const k of [6,18,30,42]) stroke(parent,0xc75d44,[1,4,7,10,13].map(j=>scalpPoint(j,k)),.0027);
      const band=Array.from({length:25},(_,i)=>scalpPoint(13,i*2));
      stroke(parent,0x943726,band,.008);
      stroke(parent,0xffdb94,[12,9,6,3,1].map(j=>scalpPoint(j,24)),.005);
      for(const side of [-1,1]){
        const [x,y,z]=scalpPoint(10,24+side*3);
        oval(parent,0xf4c985,x,y,z,.011,.011,.008);
      }
    } else if(hat==='helmet') {
      const band=Array.from({length:25},(_,i)=>scalpPoint(13,i*2));
      stroke(parent,0x323b39,band,.012);
      for(const side of [-1,1]) {
        const [x,y,z]=scalpPoint(13,side*12);
        oval(parent,0xbdb5a5,x,y+.013,z,.012,.017,.017);
        stroke(parent,0x494341,[[x,y,z],[side*.13,.18,.145],[side*.048,.115,.195]],.007);
      }
      stroke(parent,0xe4cc9b,[12,8,4,1].map(j=>scalpPoint(j,24)).concat([1,4,8,12].map(j=>scalpPoint(j,0))),.007);
    } else if(hat!=='underhat') {
      if(cut==='coils') {
        for(let row=0;row<4;row++)for(let i=0;i<9+row*3;i++) {
          const k=Math.floor((i+.45*(row%2))*48/(9+row*3));
          const [x,y,z]=scalpPoint(3+row*3,k);
          oval(parent,hair,x,y,z,.035,.031,.037);
        }
      } else if(cut==='wave'||cut==='part'||cut==='bob') {
        for(let i=0;i<9;i++){
          const k=i-4;
          const coords=[4,7,10,13].map((r,n)=>scalpPoint(r,k+5-n*2));
          const end=coords[3];coords.push([end[0]-.007,end[1]-.022,end[2]-.002]);
          stroke(parent,hair,coords,.006+(i%3)*.0015);
        }
      }
      if(cut==='bob'||cut==='tail'||cut==='bun') {
        for(const side of [-1,1]){
          const [x,y,z]=scalpPoint(12,side*9);
          oval(parent,hair,x*.98,y-.044,z,.027,cut==='bob'?.103:.063,.043).rotation.x=-.22;
        }
      }
      if(cut==='bun'||cut==='tail'){
        oval(parent,hair,0,.365,-.144,cut==='bun'?.096:.077,cut==='bun'?.09:.138,.081);
        if(cut==='tail')oval(parent,hair,0,.22,-.18,.065,.12,.05).rotation.x=.23;
      }
    }
  }
  function glasses(head,index) {
    const [x,y,z]=portraits.faces[people[index][0]].eye;
    for(const side of [-1,1]) {
      const pts=[];
      for(let i=0;i<=12;i++) {const a=i*Math.PI/6;pts.push([side*x+.045*Math.cos(a),y+.029*Math.sin(a),z+.046]);}
      stroke(head,0x51423c,pts,.0045);
      stroke(head,0x51423c,[[side*(x+.042),y+.009,z+.044],[side*.14,y+.007,.17],[side*.167,y-.005,.075]],.004);
    }
    stroke(head,0x51423c,[[-.022,y+.009,z+.046],[0,y+.015,z+.05],[.022,y+.009,z+.046]],.0045);
  }

  function shoe(parent,runner,side,style) {
    const sole=runner||style===1 ? 0xe8dfce : 0x493f39;
    const upper=runner?0xebe2cc:[0x655143,0x637879,0x61483c][style];
    loft(parent,'shoe-sole',sole,[[-.018,.077,.145,.049],[.008,.082,.159,.05],[.033,.08,.158,.052]]);
    loft(parent,'shoe-upper',upper,[[.025,.079,.154,.051],[.058,.077,.149,.049],[.091,.072,.123,.035],[.126,.062,.079,.006],[.153,.055,.055,-.014]]);
    for (let i=0;i<3;i++) stroke(parent,runner?0xd4ba9b:0x746355,[[-.04,.102+i*.012,.094-i*.02],[0,.113+i*.011,.089-i*.02],[.04,.102+i*.012,.085-i*.02]],.004);
    if(runner||style===1) stroke(parent,runner?0xdb6c48:0xc7bca0,[[side*.073,.068,.093],[side*.078,.058,.026],[side*.064,.092,-.055]],.011);
  }
  function makeLeg(parent,side,trousers,skin,runner,shoeStyle) {
    const hip=node(parent,side*(hero?.138:.145),1.025,0);
    loft(hip,'thigh',runner?skin:trousers,hero?[[-.463,.066,.071,.009],[-.44,.083,.086,.013],[-.408,.087,.089,.019],[-.373,.093,.094,.018],[-.337,.103,.106,.014],[-.282,.114,.117,.012],[-.17,.119,.122,.01],[-.08,.111,.111]]:[[-.448,.082,.078,.011],[-.411,.087,.09,.013],[-.362,.101,.102,.013],[-.31,.106,.109,.012],[-.14,.128,.135],[-.032,.137,.143],[.045,.114,.122]]);
    if(runner){
      stroke(hip,0x25cde4,[[side*.14,.005,0],[side*.144,-.13,.01],[side*.133,-.277,.01]],.012);
      loft(hip,'short-hem',0xe8f5db,[[-.298,.14,.146,.012],[-.278,.141,.147,.012]]);
    }
    if(runner) loft(hip,'shorts',trousers,[[-.292,.133,.135,.012],[-.262,.136,.14,.012],[-.228,.129,.135,.009],[-.18,.134,.143],[-.12,.14,.153],[-.044,.144,.159],[.02,.139,.157],[.046,.129,.142]]);
    const knee=node(hip,0,-.435,.007);
    loft(knee,'shin',runner?skin:trousers,hero?[[-.484,.052,.059,-.012],[-.407,.059,.067,-.017],[-.331,.066,.08,-.021],[-.279,.078,.099,-.026],[-.226,.091,.11,-.035],[-.174,.094,.115,-.038],[-.131,.09,.105,-.027],[-.068,.076,.083,-.009],[-.027,.079,.084],[.012,.079,.083,.008],[.048,.06,.062,.007]]:[[-.485,.061,.062,-.012],[-.40,.067,.073,-.018],[-.335,.076,.085,-.026],[-.27,.09,.105,-.034],[-.208,.096,.116,-.036],[-.16,.095,.118,-.034],[-.055,.085,.088], [.022,.078,.079]]);
    if(runner) {
      oval(knee,skin,0,-.005,.009,.083,.079,.087);
      loft(hip,'short-trim',0x1fd1db,[[-.28,.141,.146,.012],[-.265,.142,.147,.012]]);
      loft(knee,'sock-trim',0xffb534,[[-.356,.079,.091,-.025],[-.345,.08,.094,-.026]]);
      loft(knee,'sock',0xe6e3d6,[[-.49,.063,.065,-.013],[-.37,.071,.081,-.02],[-.30,.081,.096,-.027]]);
      loft(knee,'sock-band',0x21768a,[[-.338,.078,.092,-.026],[-.319,.081,.095,-.026]]);
    }
    const ankle=node(knee,0,-.473,-.012);shoe(ankle,runner,side,shoeStyle);
    if(runner){
      loft(ankle,'outsole',0x15344a,[[-.023,.079,.153,.049],[-.011,.082,.159,.05]]);
      loft(ankle,'sole-stripe',0x009fc5,[[.012,.084,.162,.051],[.023,.083,.162,.051]]);
      bead(ankle,trimFinish,0xe74123,0,.077,-.087,.065,.044,.023);
      bead(ankle,trimFinish,0xffc239,0,.108,-.102,.021,.036,.012);
      for(const z of [.015,.048,.081]){
        stroke(ankle,0x066c9b,[[side*.076,.044,z],[side*.071,.081,z-.025],[side*.057,.097,z-.036]],.006);
      }
      for(let j=0;j<5;j++)oval(ankle,0x244059,0,-.023,-.047+j*.046,.068,.006,.014);
    }
    return {hip,knee,ankle};
  }
  function makeArm(parent,side,skin,shirt,longSleeve) {
    const shoulder=node(parent,side*(hero?.31:.279),1.701,0);
    loft(shoulder,'upper-arm',longSleeve?shirt:skin,hero?[[-.357,.057,.058],[-.327,.068,.071],[-.303,.071,.074],[-.274,.077,.081,.003],[-.228,.084,.085,.005],[-.18,.082,.084],[-.122,.073,.079]]:[[-.357,.063,.068],[-.29,.074,.076],[-.18,.079,.089],[-.125,.073,.078]]);
    loft(shoulder,'sleeve',shirt,hero?[[-.192,.091,.104],[-.164,.097,.109],[-.128,.104,.116],[-.09,.113,.126],[-.046,.125,.139],[-.005,.127,.144],[.028,.116,.135],[.052,.09,.112],[.071,.058,.081],[.078,.024,.044]]:[[-.186,.088,.099],[-.172,.094,.104],[-.092,.109,.12],[-.028,.119,.135],[.025,.112,.13],[.05,.083,.104],[.065,.041,.068]]);
    const elbow=node(shoulder,0,-.337,0);
    loft(elbow,'forearm',longSleeve?shirt:skin,hero?[[-.317,.043,.05],[-.284,.046,.048],[-.258,.046,.05],[-.202,.059,.061],[-.145,.07,.07],[-.092,.078,.077],[-.052,.074,.073],[.003,.067,.068],[.029,.056,.06]]:[[-.307,.045,.047],[-.24,.051,.052],[-.133,.071,.069],[-.055,.077,.074],[.022,.062,.067]]);
    if(longSleeve)loft(elbow,'cuff',shirt,[[-.305,.051,.053],[-.267,.054,.055]]);
    oval(elbow,longSleeve?shirt:skin,0,0,0,.064,.053,.068);
    const hand=node(elbow,0,-.301,0);
    oval(hand,skin,0,-.048,0,.039,.067,.049);
    for(let i=0;i<4;i++)oval(hand,skin,0,-.092-.01*Math.sin(i),-.033+i*.021,.021,.044,.012);
    oval(hand,skin,-side*.024,-.043,.039,.018,.043,.024).rotation.x=-.42;
    return {shoulder,elbow,hand};
  }
  function apron(parent,color) {
    loft(parent,'apron-skirt',color,[[.667,.332,.24,.005],[.75,.319,.228,.005],[1.04,.291,.208,.002],[1.18,.282,.208]]);
    const bib=loft(parent,'apron-wrap',color,[[1.10,.281,.197],[1.17,.281,.206],[1.235,.277,.211]]);
    panel(bib,color,[[-.161,1.665,.192],[.161,1.665,.192],[.197,1.19,.21],[-.197,1.19,.21]]);
    for(const side of [-1,1])stroke(parent,color,[[side*.15,1.63,.15],[side*.14,1.78,.085],[side*.115,1.81,-.055]],.018);
    panel(parent,0x577874,[[-.11,1.035,.218],[.11,1.035,.218],[.10,.895,.233],[-.10,.895,.233]]);
  }
  function kit(trunk,garment){
    // Use the back of the actual shirt so both the ink and folds move together.
    const print=garment.geometry.clone(),p=print.attributes.position,uv=print.attributes.uv;
    const ids=print.index,back=[];
    for(let i=0;i<p.count;i++){
      uv.setXY(i,.5-p.getX(i)/.45,.5+(p.getY(i)-1.483)/.46);
      p.setZ(i,p.getZ(i)-.003);
    }
    for(let i=0;i<ids.count;i+=3){
      const a=ids.getX(i),b=ids.getX(i+1),c=ids.getX(i+2);
      if(p.getZ(a)<-.04 && p.getY(a)>1.21 && p.getY(a)<1.76)back.push(a,b,c);
    }
    print.setIndex(back);piece(trunk,print,numberMaterial);
    const seam=(color,pts,r)=>tintPiece(stroke(trunk,color,pts,r),color);
    for(const s of [-1,1]){
      const stripe=[[.104,1.79,-.08],[.19,1.766,-.105],[.26,1.72,-.119],[.323,1.658,-.095]];
      seam(0xfff6d4,stripe.map(([x,y,z])=>[x*s,y,z]),.012);
      seam(0xffba39,stripe.map(([x,y,z])=>[x*s,y-.023,z-.012]),.006);
      seam(0x35deef,[[s*.235,1.144,-.089],[s*.213,1.28,-.076],[s*.253,1.45,-.08],[s*.3,1.59,-.085]],.011);
      seam(0x00618b,[[s*.166,1.15,-.141],[s*.19,1.166,-.122],[s*.251,1.202,-.04]],.006);
      seam(0xf4f5dc,[[s*.135,1.779,.09],[s*.084,1.724,.144],[-s*.009,1.68,.189]],.016);
      seam(0xffb534,[[s*.139,1.757,.104],[s*.082,1.696,.158],[-s*.005,1.658,.194]],.006);
    }
    loft(trunk,'waistband',0x043956,[[1.04,.269,.171],[1.062,.272,.175],[1.092,.27,.174]]);
    loft(trunk,'jersey-edge',0x2ad5ec,[[1.073,.264,.178],[1.086,.271,.18],[1.095,.272,.181]]);
    loft(trunk,'hem-gold',0xffbb33,[[1.094,.273,.182],[1.103,.274,.183]]);
    for(const [color,y,z,r] of [[0xffbc41,1.59,.182,.049],[0x07314d,1.59,.189,.041]]){
      bead(trunk,trimFinish,color,.144,y,z,r,r,.009).rotation.y=.3;
    }
    seam(0xffffff,[[.124,1.57,.203],[.124,1.607,.203],[.157,1.57,.195],[.157,1.607,.195]],.005);
    for(const s of [-1,1])seam(0xece7cc,[[0,1.075,.18],[s*.047,1.063,.177],[s*.029,1.043,.18],[0,1.075,.18],[s*.016,1.018,.182]],.005);
  }
  function tailoring(parent,style,shirt,trim,garment) {
    if(style==='runner') {
      kit(parent,garment);
    } else if(style==='jacket') {
      for(const side of [-1,1]) {
        panel(parent,0x46545a,[[side*.039,1.75,.139],[side*.13,1.805,.08],[side*.195,1.73,.123],[side*.103,1.63,.18]]);
        stroke(parent,trim,[[side*.231,1.265,.111],[side*.151,1.179,.144]],.009);
      }
      stroke(parent,0xbba58a,[[0,1.75,.141],[0,1.605,.188],[0,1.49,.19],[0,1.315,.207],[0,1.09,.181]],.006);
    } else if(['chef','vendor','porter','shirt'].includes(style)) {
      const edging=style==='chef'?0xe4dfce:trim;
      for(const side of [-1,1])panel(parent,edging,[[side*.035,1.754,.12],[side*.106,1.824,.066],[side*.184,1.736,.117],[side*.103,1.665,.16]]);
      stroke(parent,trim,[[0,1.70,.165],[0,1.53,.195],[0,1.28,.202],[0,1.115,.181]],.005);
      for(let i=0;i<4;i++)oval(parent,style==='porter'?0xc4a36f:0xe4d8c1,style==='chef'?.075:0,1.62-i*.133,.18,.01,.009,.006);
      if(style==='shirt') panel(parent,shirt,[[.105,1.60,.18],[.192,1.59,.161],[.18,1.51,.164],[.12,1.50,.183]]);
      if(style==='vendor'||style==='chef')apron(parent,style==='chef'?0xede9d8:0x345e66);
    } else if(style==='elder') {
      const scarf=loft(parent,'scarf',trim,[[1.723,.185,.136],[1.76,.172,.139],[1.805,.126,.119]]);
      panel(scarf,trim,[[.045,1.775,.15],[.119,1.761,.14],[.17,1.48,.189],[.093,1.50,.203]]);
    } else if(style==='tourist'||style==='bag') {
      const bag=oval(parent,0x735a47,.207,1.145,.11,.142,.087,.077);
      bag.rotation.z=-.19;
      stroke(parent,0xc1a181,[[.107,1.162,.164],[.198,1.168,.19],[.308,1.144,.158]],.004);
      stroke(parent,0x675748,[[-.24,1.765,.079],[-.12,1.55,.183],[.088,1.30,.162],[.238,1.112,.09]],.018);
    }
  }
  function propInHand(arm,color,w,h,d) {
    const geo=cached('prop-box',()=>new THREE.BoxGeometry(1,1,1));
    const obj=piece(arm.hand,geo,material(color),0,-.086,.025);
    obj.scale.set(w,h,d);return obj;
  }
  function poseStanding(rig,role,index) {
    const [a,b]=rig.arms;
    for(const [i,leg] of rig.legs.entries()){
      leg.hip.rotation.x=i ? .077 : -.072;
      leg.hip.rotation.z=i ? .045 : -.045;
      leg.knee.rotation.x=i ? .13 : .055;
    }
    a.shoulder.rotation.z=-.07-index%3*.022;b.shoulder.rotation.z=.075+index%4*.02;
    rig.head.rotation.set((index%3-1)*.038,(index%5-2)*.09,(index%3-1)*.034);
    rig.legs[0].hip.rotation.y=-.08-index%3*.032;
    rig.legs[1].hip.rotation.y=.11;
    a.elbow.rotation.x=-.17;b.elbow.rotation.x=-.30;
    if(role==='fan'||role==='tourist') {
      b.shoulder.rotation.x=-.88;b.elbow.rotation.x=-1.63;
      propInHand(b,0x354b50,.092,.165,.02);
    } else if(role==='chef'||role==='vendor'||role==='musician') {
      a.shoulder.rotation.x=-.36;b.shoulder.rotation.x=-.42;
      a.elbow.rotation.x=-.85;b.elbow.rotation.x=-.99;
      a.shoulder.rotation.z=.12;b.shoulder.rotation.z=-.15;
    } else if(role==='elder') {
      rig.head.rotation.x=.105;a.elbow.rotation.x=-.62;b.elbow.rotation.x=-.67;
      a.shoulder.rotation.x=-.12;b.shoulder.rotation.x=-.19;
      a.shoulder.rotation.z=.1;b.shoulder.rotation.z=-.07;
    } else if(role==='shopper') {
      const bag=propInHand(b,0xc69962,.245,.30,.16);bag.position.y=-.31;
      stroke(b.hand,0x5a483a,[[-.082,-.19,.02],[-.057,-.086,.018],[.056,-.085,.018],[.084,-.19,.02]],.012);
    } else if(index%2===0) {
      a.elbow.rotation.x=-.61;rig.head.rotation.y=.15;
    }
  }
  // Put the front of the portrait last. In the rear view the head hides
  // those triangles, so only change the draw range, never rebuild the mesh.
  function rearView(trunk) {
    const eyes=trunk.children.find(o=>o.material===eyeFinish);
    const face=trunk.children.find(o=>o.material===skinFinish).geometry;
    const pos=face.attributes.position, indices=face.index.array;
    const back=[],front=[],view=new THREE.Vector3();
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i],b=indices[i+1],c=indices[i+2];
      const hidden=Math.min(pos.getZ(a),pos.getZ(b),pos.getZ(c))>.149;
      (hidden?front:back).push(a,b,c);
    }
    indices.set(back);indices.set(front,back.length);
    return camera=>{
      trunk.worldToLocal(view.copy(camera.position));
      view.y-=2.04;
      const rear=view.normalize().z<-.82;
      eyes.visible=!rear;
      face.setDrawRange(0,rear?back.length:indices.length);
    };
  }
  function avatar(parent,options) {
    const {role,index,color,hat='none'}=options;
    const [,,,,width,height,trousers]=people[index],skin=people[index][1];
    const root=node(parent),skeleton=node(root), trunk=node(skeleton);
    skeleton.scale.set(width,height,width); skeleton.position.y=-.093*height;
    const runner=role==='runner',shirt=color;hero=runner;
    let style=role;
    if(role==='casual') style=index%2?'shirt':'bag';
    if(role==='driver'&&index%2===0) style='jacket';
    const waist=runner?0x204561:trousers;
    loft(trunk,'hips',waist,[[.93,.216,.132],[.965,.259,.158],[1.045,.272,.166],[1.153,.248,.158]]);
    const curves=[1,5,6,9,11].includes(index), heavy=[3,7,8,9].includes(index);
    const shape=curves?'tailored':heavy?'relaxed':'athletic';
    const garment=loft(trunk,'torso-'+shape,shirt,[[1.078,curves?.277:.256,.172],[1.105,curves?.275:.265,.174],
      [1.19,heavy?.277:curves?.237:.247,heavy?.192:.162],[1.315,heavy?.282:curves?.23:.259,heavy?.197:.16],
      [1.49,curves?.275:.295,curves?.185:.179],[1.618,.306,curves?.19:.176],[1.685,.334,.157],
      [1.712,.329,.146],[1.746,.283,.133],[1.778,.202,.12],[1.798,.132,.116]],.012);
    if(!hero)garment.material=cloth(shirt,['shopper','tourist','bag'].includes(style) || (style==='driver'&&index%3===0));
    loft(trunk,'collar',runner?0xcce9df:shirt,hero?[[1.781,.155,.124],[1.799,.145,.122],[1.824,.129,.114]]:[[1.782,.155,.128],[1.799,.138,.123],[1.814,.12,.114]]);
    const head=node(trunk,0,1.738,-.017);
    faceMesh(head,index);hairMesh(head,index,(role==='chef'||role==='porter')?'underhat':hat);
    if(role==='elder'||index===7||role==='tourist'||(role==='driver'&&index%3===0))glasses(head,index);
    if(role==='chef') {
      loft(head,'kitchen-hat',0xf1ecdb,[[.417,.18,.193,.061],[.456,.192,.204,.061],[.497,.193,.202,.06],[.536,.213,.214,.051],[.606,.223,.204,.052],[.646,.189,.182,.056],[.658,.128,.138,.054]],.026);
    } else if(role==='porter') {
      loft(head,'porter-hat',shirt,[[.421,.16,.182,.058],[.45,.181,.193,.045],[.502,.147,.152,.038]]);
      oval(head,0x3c4544,0,.431,.213,.125,.012,.074);
    }
    tailoring(trunk,style,shirt,role==='elder'?0xb8a07e:0x546669,garment);
    if(role==='elder') loft(trunk,'skirt',trousers,[[.518,.304,.199],[.591,.301,.201],[.835,.278,.184],[1.103,.251,.166]]);
    const arms=[-1,1].map(s=>makeArm(skeleton,s,skin,shirt,['elder','porter','shirt','jacket'].includes(style)));
    const legs=[-1,1].map(s=>makeLeg(skeleton,s,waist,skin,runner,index%3));
    if(runner)for(const {shoulder} of arms) {
      loft(shoulder,'team-cuff',0xfff2d5,[[-.202,.093,.107],[-.176,.097,.11]]);
      loft(shoulder,'team-gold',0xffb32a,[[-.176,.098,.111],[-.165,.1,.112]]);
      loft(shoulder,'team-piping',0x30cee1,[[-.137,.105,.119],[-.124,.107,.121]]);
    }
    if(hero){
      for(const {elbow} of arms)oval(elbow,skin,0,-.006,0,.071,.069,.074);
      const wrist=arms[0].elbow;
      loft(wrist,'wristband',0xfffbde,[[-.291,.05,.055],[-.236,.057,.06]]);
      loft(wrist,'wrist-edge',0x019fcb,[[-.272,.054,.06],[-.256,.057,.062]]);
      bead(wrist,trimFinish,0xffb834,-.05,-.263,0,.01,.024,.023);
    }
    const rig={root,head,trunk,arms,legs};
    poseStanding(rig,role,index);
    if(runner) {
      // Bake the rigid parts once; leave the eight joint pivots free to animate.
      batchStatic(trunk);
      rig.prepareView=rearView(trunk);
      rig.chest=node(skeleton,0,1.025,0);
      rig.chest.add(trunk);trunk.position.y-=1.025;
      for(const {shoulder,elbow} of arms) {
        rig.chest.add(shoulder);shoulder.position.y-=1.025;
        shoulder.remove(elbow);batchStatic(shoulder);batchStatic(elbow);shoulder.add(elbow);
      }
      for(const {hip,knee,ankle} of legs) {
        hip.remove(knee);knee.remove(ankle);batchStatic(hip);batchStatic(knee);batchStatic(ankle);hip.add(knee);knee.add(ankle);
      }
    }
    hero=false;return rig;
  }
  function seat(rig,y,z,scale=1) {
    rig.root.position.set(0,y,z);rig.root.scale.setScalar(scale);
    rig.root.rotation.x=.16;
    for(let i=0;i<2;i++) {
      const side=i?1:-1, {hip,knee,ankle}=rig.legs[i], arm=rig.arms[i];
      hip.rotation.set(-1.43,0,side*.30);knee.rotation.x=1.53;ankle.rotation.x=-.22;
      // Reach the handlebar using the actual shoulder and the two arm lengths.
      const target=new THREE.Vector3(side*.49,1.62,.66);
      if(scale<1)target.set(side*.29,1.52,-.22);
      rig.root.updateWorldMatrix(true,true);
      const parent=rig.root.parent;
      parent.localToWorld(target);arm.shoulder.parent.worldToLocal(target);
      const axis=target.sub(arm.shoulder.position),reach=Math.min(.63,axis.length());
      axis.normalize();
      const bend=new THREE.Vector3(side*.46,-1,-.2);
      bend.addScaledVector(axis,-bend.dot(axis)).normalize();
      const upper=.337,lower=.34,along=(upper*upper+reach*reach-lower*lower)/(2*reach);
      const upperDir=bend.multiplyScalar(Math.sqrt(Math.max(0,upper*upper-along*along))).addScaledVector(axis,along);
      const lowerDir=axis.multiplyScalar(reach).sub(upperDir).normalize();
      arm.shoulder.quaternion.setFromUnitVectors(down,upperDir.normalize());
      arm.elbow.quaternion.setFromUnitVectors(down,lowerDir.applyQuaternion(arm.shoulder.quaternion.clone().invert()));
    }
  }
  return {avatar,count:people.length,propInHand,seat};
}
