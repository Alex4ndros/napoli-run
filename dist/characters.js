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
    const obj=piece(parent,hero?closeSphere:coloredSphere,material(color),x,y,z);obj.scale.set(w,h,d);return obj;
  }
  function geometry(positions,indices,colors) {
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setIndex(indices);
    if(colors)geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    geo.computeVertexNormals();return geo;
  }
  // Elliptical cross sections describe the actual outline of the cloth and anatomy.
  function loft(parent,key,color,rows,fold=0) {
    const geo=cached((hero?"hero/":"")+key,()=>{
      const pos=[],uv=[],idx=[],n=hero?36:14,stride=n+1;
      for(const [y,w,d,z=0] of rows) for(let i=0;i<=n;i++) {
        const a=(i/n-.25)*2*Math.PI, ripple=1+fold*Math.sin(a*6+y*3)*Math.cos(a*3-y*2);
        pos.push(w*Math.sin(a)*ripple,y,z+d*Math.cos(a)*ripple);
        uv.push(i/n,(y-rows[0][0])/(rows[rows.length-1][0]-rows[0][0]));
      }
      for(let r=0;r<rows.length-1;r++)for(let i=0;i<n;i++){
        const a=r*stride+i,b=a+1;idx.push(a,b,a+stride,b,b+stride,a+stride);
      }
      for(const end of [0,rows.length-1]) {
        const cap=pos.length/3;
        pos.push(...pos.slice(end*stride*3,(end*stride+n)*3));
        for(let i=0;i<n;i++)uv.push(.5,.5);
        for(let i=1;i<n-1;i++){
          if(end)idx.push(cap,cap+i,cap+i+1);else idx.push(cap,cap+i+1,cap+i);
        }
      }
      const geo=geometry(pos,idx);
      geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
      const norm=geo.attributes.normal, seam=new THREE.Vector3(), other=new THREE.Vector3();
      for(let j=0;j<rows.length;j++){
        const left=j*stride,right=left+n;
        seam.fromBufferAttribute(norm,left).add(other.fromBufferAttribute(norm,right)).normalize();
        norm.setXYZ(left,seam.x,seam.y,seam.z);norm.setXYZ(right,seam.x,seam.y,seam.z);
      }
      return geo;
    });
    return piece(parent,geo,material(color));
  }
  function stroke(parent,color,coords,radius) {
    const curve=new THREE.CatmullRomCurve3(coords.map(p=>new THREE.Vector3(...p)));
    return piece(parent,new THREE.TubeGeometry(curve,Math.max(4,coords.length*2),radius,6,false),material(color));
  }
  function panel(parent,color,p) {
    const geo=geometry(p.flat(),[0,1,2,0,2,3]);
    if (geo.attributes.normal.getZ(0)<0) {geo.setIndex([2,1,0,3,2,0]);geo.computeVertexNormals();}
    return piece(parent,geo,material(color));
  }

  function faceMesh(parent,index) {
    const [shape,skin,hair]=people[index], data=portraits.faces[shape];
    const geo=cached('portrait-'+index,()=>{
      const positions=points(data.positions),colors=[];
      const base=new THREE.Color(skin),lip=base.clone().multiply(new THREE.Color(.84,.49,.53));
      const stubble=new THREE.Color(hair), c=new THREE.Color();
      for(let i=0;i<positions.length/3;i++) {
        c.copy(base).lerp(lip,tint[i*2]/255*.69);
        if(index===0||index===7||index===8) c.lerp(stubble,tint[i*2+1]/255*.29);
        colors.push(c.r,c.g,c.b);
      }
      return geometry(positions,Array.from(faceIndices),colors);
    });
    piece(parent,geo,cityColors);
    const [x,y,z]=data.eye,r=data.eyeRadius;
    for(const side of [-1,1]) {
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
    const hip=node(parent,side*.145,1.025,0);
    loft(hip,'thigh',runner?skin:trousers,[[-.448,.082,.078,.011],[-.411,.087,.09,.013],[-.362,.101,.102,.013],[-.31,.106,.109,.012],[-.14,.128,.135],[-.032,.137,.143],[.045,.114,.122]]);
    if(runner){
      stroke(hip,0x25cde4,[[side*.14,.005,0],[side*.144,-.13,.01],[side*.133,-.277,.01]],.012);
      loft(hip,'short-hem',0xe8f5db,[[-.298,.134,.137,.012],[-.278,.135,.138,.012]]);
    }
    if(runner) loft(hip,'shorts',trousers,[[-.292,.133,.135,.012],[-.263,.123,.131,.01],[-.12,.144,.147], [.046,.137,.139]]);
    const knee=node(hip,0,-.435,.007);
    loft(knee,'shin',runner?skin:trousers,[[-.485,.061,.062,-.012],[-.40,.067,.073,-.018],[-.335,.076,.085,-.026],[-.27,.09,.105,-.034],[-.208,.096,.116,-.036],[-.16,.095,.118,-.034],[-.055,.085,.088], [.022,.078,.079]]);
    if(runner) {
      loft(knee,'sock',0xe6e3d6,[[-.49,.063,.065,-.013],[-.37,.071,.081,-.02],[-.30,.081,.096,-.027]]);
      loft(knee,'sock-band',0x21768a,[[-.338,.078,.092,-.026],[-.319,.081,.095,-.026]]);
    }
    const ankle=node(knee,0,-.473,-.012);shoe(ankle,runner,side,shoeStyle);
    if(runner){
      oval(ankle,0xec4529,0,.077,-.087,.058,.043,.023);
      for(let j=0;j<5;j++)oval(ankle,0x244059,0,-.017,-.047+j*.046,.068,.006,.014);
    }
    return {hip,knee,ankle};
  }
  function makeArm(parent,side,skin,shirt,longSleeve) {
    const shoulder=node(parent,side*.279,1.701,0);
    loft(shoulder,'upper-arm',longSleeve?shirt:skin,[[-.357,.063,.068],[-.29,.074,.076],[-.18,.079,.089],[-.125,.073,.078]]);
    loft(shoulder,'sleeve',shirt,[[-.186,.088,.099],[-.172,.094,.104],[-.092,.109,.12],[-.028,.119,.135],[.025,.112,.13],[.05,.083,.104],[.065,.041,.068]]);
    const elbow=node(shoulder,0,-.337,0);
    loft(elbow,'forearm',longSleeve?shirt:skin,[[-.307,.045,.047],[-.24,.051,.052],[-.133,.071,.069],[-.055,.077,.074],[.022,.062,.067]]);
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
  function tailoring(parent,style,shirt,trim) {
    if(style==='runner') {
      const decal=new THREE.PlaneGeometry(.41,.44,10,6),pos=decal.attributes.position;
      for(let i=0;i<pos.count;i++) {
        const x=pos.getX(i),y=pos.getY(i),depth=.174+.015*Math.cos(y*7);
        pos.setZ(i,depth*Math.sqrt(Math.max(0,1-(x/.29)**2)));
      }
      decal.computeVertexNormals();
      const label=piece(parent,decal,numberMaterial,0,1.48,0);label.rotation.y=Math.PI;
      panel(parent,0xe8d9aa,[[.092,1.638,.169],[.137,1.636,.152],[.131,1.583,.17],[.101,1.573,.181]]);
      for(const side of [-1,1])stroke(parent,0x64c9d4,[[side*.115,1.795,-.055],[side*.225,1.773,-.095],[side*.292,1.721,-.061]],.012);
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
    garment.material=cloth(shirt,['shopper','tourist','bag'].includes(style) || (style==='driver'&&index%3===0));
    loft(trunk,'collar',runner?0xcce9df:shirt,[[1.782,.155,.128],[1.799,.138,.123],[1.814,.12,.114]]);
    const head=node(trunk,0,1.738,-.017);
    faceMesh(head,index);hairMesh(head,index,(role==='chef'||role==='porter')?'underhat':hat);
    if(role==='elder'||index===7||role==='tourist'||(role==='driver'&&index%3===0))glasses(head,index);
    if(role==='chef') {
      loft(head,'kitchen-hat',0xf1ecdb,[[.417,.18,.193,.061],[.456,.192,.204,.061],[.497,.193,.202,.06],[.536,.213,.214,.051],[.606,.223,.204,.052],[.646,.189,.182,.056],[.658,.128,.138,.054]],.026);
    } else if(role==='porter') {
      loft(head,'porter-hat',shirt,[[.421,.16,.182,.058],[.45,.181,.193,.045],[.502,.147,.152,.038]]);
      oval(head,0x3c4544,0,.431,.213,.125,.012,.074);
    }
    tailoring(trunk,style,shirt,role==='elder'?0xb8a07e:0x546669);
    if(role==='elder') loft(trunk,'skirt',trousers,[[.518,.304,.199],[.591,.301,.201],[.835,.278,.184],[1.103,.251,.166]]);
    const arms=[-1,1].map(s=>makeArm(skeleton,s,skin,shirt,['elder','porter','shirt','jacket'].includes(style)));
    const legs=[-1,1].map(s=>makeLeg(skeleton,s,waist,skin,runner,index%3));
    if(runner){
      for(const side of [-1,1]){
        stroke(trunk,0x33b8cc,[[side*.254,1.11,-.048],[side*.235,1.22,-.052],[side*.257,1.40,-.064],[side*.289,1.56,-.052]],.014);
        stroke(trunk,0xafe4dc,[[side*.15,1.779,-.04],[side*.24,1.751,-.08],[side*.306,1.69,-.054]],.009);
      }
      loft(trunk,'jersey-edge',0x10a4bc,[[1.076,.259,.175],[1.098,.267,.177]]);
    }
    if(runner)for(const {shoulder} of arms) {
      loft(shoulder,'team-cuff',0xbddedc,[[-.193,.09,.101],[-.175,.095,.106]]);
    }
    const rig={root,head,trunk,arms,legs};
    poseStanding(rig,role,index);
    if(runner) {
      // Bake the rigid parts once; leave the eight joint pivots free to animate.
      batchStatic(trunk);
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
