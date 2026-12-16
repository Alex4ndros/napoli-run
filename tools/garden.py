"""Blender 5.3 - rigenera i modelli mediterranei con blender -b -t 0 -P tools/garden.py."""
import bpy, math, random, json
from pathlib import Path
from mathutils import Vector
from math import sin, cos, tau
random.seed(10)
rand=random.uniform
models={}
def part(obj, color):
    obj["tint"]=color
def crown(x,y,z,r,h,c,detail=1):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=detail,radius=1,location=(x,y,z))
    obj=bpy.context.object
    for v in obj.data.vertices:
        v.co*=rand(.86,1.14)
    obj.scale=(r,r,h)
    part(obj,c)
def limb(a,b,r,s,c):
    v=Vector(b)-Vector(a)
    bpy.ops.mesh.primitive_cone_add(vertices=9,radius1=r,radius2=s,depth=v.length,location=Vector(a)+v*.5)
    obj=bpy.context.object
    obj.rotation_euler=v.to_track_quat('Z','Y').to_euler()
    part(obj,c)
def save(name):
    bpy.context.view_layer.update()
    pos,idx,tint=[],[],[]
    for obj in bpy.context.scene.objects:
        geo=obj.data
        geo.calc_loop_triangles()
        offset=len(pos)//3
        for v in geo.vertices:
            x,y,z=obj.matrix_world @ v.co
            pos.extend(round(k,3) for k in (x,z,-y))
        for tri in geo.loop_triangles:
            idx.extend(offset+i for i in tri.vertices)
        tint.append([len(pos)//3,obj['tint']])
    models[name]=[pos,idx,tint]
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete()
bpy.ops.wm.read_factory_settings(use_empty=True)
for bottom,top,r,s,c in [(0,.12,.34,.34,0x96452d),(.12,.77,.31,.49,0xcb643d),(.54,.62,.47,.48,0xffcb82),(.73,.85,.53,.53,0xed9155),(.85,.86,.46,.46,0x502f24),(.86,2,.084,.045,0x775241)]:
    limb((0,0,bottom),(0,0,top),r,s,c)
for i in range(13):
    a=i*2.4
    z=rand(1.7,2.52)
    r=.53 if i<10 else .21
    x,y=r*cos(a),r*sin(a)
    limb((0,0,1.23),(x,y,z),.044,.02,0x694331)
    crown(x,y,z,.42,.49,[0x226546,0x428344,0x739c38,0x236f51][i%4],2)
    for k in range(2):
        crown(x+.38*cos(a+k*.75),y+.38*sin(a+k*.75),z+rand(-.33,.16),.087,.118,0xffd12c)
save("limone")
limb((0,0,0),(.32,0,5),.31,.155,0x775041)
for i in range(17):
    a=i*2.4
    r=2.3 if i<12 else .91
    x,y=r*cos(a),r*sin(a)
    z=6.9-r*.45+rand(-.38,.38)
    limb((.25,0,rand(3.2,4.6)),(x,y,z),.13,.052,0x61443a)
    crown(x,y,z,1.63,.98,[0x21584c,0x376b46,0x39734a,0x517f46][i%4],2)
save("pino")
(Path(__file__).resolve().parents[1]/'dist/assets/giardino.json').write_text(json.dumps(models,separators=(',',':')))
