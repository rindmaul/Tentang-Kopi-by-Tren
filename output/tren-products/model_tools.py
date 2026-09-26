"""Deterministic TREN Lite reconstruction. Run with Blender --background --python.
Dimensions inferred from photographs, not a measured engineering model.
"""
from pathlib import Path
import bpy, math, json, sys, time, traceback, hashlib
from mathutils import Vector
import numpy as np

OUT = Path(__file__).resolve().parent
ROOT = OUT.parent.parent
W, H, D = 0.140, 0.076, 0.017
R = 0.005
GRAY = '--graybox' in sys.argv
OUT.mkdir(parents=True, exist_ok=True)
TEX = OUT / 'textures'
TEX.mkdir(exist_ok=True)
START = time.time()

def material(name, color, rough=.4, metal=0):
    m=bpy.data.materials.new(name); m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*color,1)
    p.inputs['Roughness'].default_value=rough
    p.inputs['Metallic'].default_value=metal
    return m

def mesh_obj(name, verts, faces, mat, smooth=True):
    me=bpy.data.meshes.new(name+'_Mesh'); me.from_pydata(verts,[],faces); me.update()
    ob=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(ob)
    ob.data.materials.append(mat); ob.parent=assembly
    uv=me.uv_layers.new(name='SurfaceUV')
    for p in me.polygons:
        p.use_smooth=smooth
        for li in p.loop_indices:
            v=me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv=(v.x/W+.5,v.z/H)
    return ob

def outline(w,h,r,n=16):
    pts=[]
    for cx,cz,start in [(w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)]:
        for i in range(n+1):
            a=math.radians(start+90*i/n)
            pts.append((cx+r*math.cos(a),cz+r*math.sin(a)))
    return pts

def shell(name,rings,mat):
    verts=[]
    for y,w,h,r in rings:
        verts.extend((x,y,z+H/2) for x,z in outline(w,h,r))
    n=len(outline(W,H,R)); faces=[tuple(range(n))]
    for k in range(len(rings)-1):
        for i in range(n):
            j=(i+1)%n; faces.append((k*n+i,(k+1)*n+i,(k+1)*n+j,k*n+j))
    faces.append(tuple(reversed(range((len(rings)-1)*n,len(rings)*n))))
    ob=mesh_obj(name,verts,faces,mat)
    ob.data.polygons[0].use_smooth=False; ob.data.polygons[-1].use_smooth=False
    # Explicit smooth sides, planar broad faces: avoid broad-face normal gradients.
    return ob

def box(name,loc,dim,mat,bevel=0.0003):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc); ob=bpy.context.object; ob.name=name; ob.data.name=name+'_Mesh'
    ob.dimensions=dim; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    ob.data.materials.append(mat); ob.parent=assembly
    if bevel:
        mod=ob.modifiers.new('Manufactured_edge_radius','BEVEL'); mod.width=bevel; mod.segments=5
        mod=ob.modifiers.new('Weighted_corner_normals','WEIGHTED_NORMAL'); mod.keep_sharp=True; mod.weight=50
    return ob

def line(name,points,mat,radius=.000065):
    cu=bpy.data.curves.new(name,'CURVE'); cu.dimensions='3D'; cu.resolution_u=2
    cu.bevel_depth=radius; cu.bevel_resolution=2
    sp=cu.splines.new('POLY'); sp.points.add(len(points)-1)
    for p,co in zip(sp.points,points):p.co=(*co,1)
    ob=bpy.data.objects.new(name,cu); bpy.context.collection.objects.link(ob); ob.data.materials.append(mat); ob.parent=assembly
    return ob

def text(name,body,loc,size,mat,back=False,align='LEFT'):
    cu=bpy.data.curves.new(name,'FONT'); cu.body=body; cu.size=size; cu.align_x=align
    cu.resolution_u=6; cu.space_character=1.02
    ob=bpy.data.objects.new(name,cu); bpy.context.collection.objects.link(ob)
    ob.location=loc; ob.rotation_euler=(math.pi/2,0,math.pi if back else 0)
    ob.data.materials.append(mat); ob.parent=assembly
    return ob

def panel(name,center,w,h,mat,back=False):
    x,y,z=center
    verts=[(x-w/2,y,z-h/2),(x+w/2,y,z-h/2),(x+w/2,y,z+h/2),(x-w/2,y,z+h/2)]
    ob=mesh_obj(name,verts,[(0,1,2,3) if not back else (3,2,1,0)],mat,False)
    coords=[(0,0),(1,0),(1,1),(0,1)]
    for poly in ob.data.polygons:
        for li in poly.loop_indices:
            vi=ob.data.loops[li].vertex_index; u,v=coords[vi]
            ob.data.uv_layers.active.data[li].uv=(1-u if back else u,v)
    return ob

def aim(ob,target):ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()

def camera(name,loc,scale,ortho=True):
    ca=bpy.data.cameras.new(name); ob=bpy.data.objects.new(name,ca); bpy.context.collection.objects.link(ob)
    ob.location=loc; aim(ob,(0,0,H/2)); ca.type='ORTHO' if ortho else 'PERSP'; ca.ortho_scale=scale; ca.lens=65; ca.clip_start=.001; ca.clip_end=100
    return ob

def lighting():
    for name,loc,power,size in [('Key',(.08,-.13,.22),1.6,.18),('Fill',(-.16,-.03,.10),.7,.16),('Rim',(.08,.14,.17),2.3,.13)]:
        la=bpy.data.lights.new(name,'AREA'); la.energy=power; la.shape='DISK'; la.size=size
        ob=bpy.data.objects.new(name,la); bpy.context.collection.objects.link(ob); ob.location=loc; aim(ob,(0,0,H/2))
    world=bpy.data.worlds.new('Studio_world'); world.use_nodes=True; world.node_tree.nodes['Background'].inputs[0].default_value=(.18,.20,.23,1);world.node_tree.nodes['Background'].inputs[1].default_value=.3; bpy.context.scene.world=world

def render(cam,name,width=1400,height=1000):
    sc=bpy.context.scene; sc.camera=cam; sc.render.resolution_x=width;sc.render.resolution_y=height
    sc.render.filepath=str(OUT/name); bpy.ops.render.render(write_still=True)

def micrograin(mat):
    rng=np.random.default_rng(73); s=512
    height=rng.normal(0,1,(s,s)).astype(np.float32)
    for _ in range(2):height=(height+np.roll(height,1,0)+np.roll(height,-1,0)+np.roll(height,1,1)+np.roll(height,-1,1))/5
    dx=(np.roll(height,-1,1)-np.roll(height,1,1))*.12; dy=(np.roll(height,-1,0)-np.roll(height,1,0))*.12
    normal=np.dstack((-dx,-dy,np.ones_like(dx))); normal/=np.linalg.norm(normal,axis=2,keepdims=True)
    maps={'plastic-normal':np.dstack((normal*.5+.5,np.ones_like(dx))), 'plastic-roughness':np.dstack([np.clip(.4+height*.018,.34,.46)]*3+[np.ones_like(dx)])}
    images={}
    for name,arr in maps.items():
        im=bpy.data.images.new(name,width=s,height=s,alpha=True); im.colorspace_settings.name='Non-Color'; im.pixels.foreach_set(arr.astype(np.float32).ravel()); im.filepath_raw=str(TEX/(name+'.png')); im.file_format='PNG';im.save();im.pack();images[name]=im
    nt=mat.node_tree;p=nt.nodes.get('Principled BSDF')
    uv=nt.nodes.new('ShaderNodeTexCoord');mapping=nt.nodes.new('ShaderNodeMapping');mapping.inputs['Scale'].default_value=(5,5,5)
    nt.links.new(uv.outputs['UV'],mapping.inputs['Vector'])
    for name,input_name in [('plastic-normal','Normal'),('plastic-roughness','Roughness')]:
        imnode=nt.nodes.new('ShaderNodeTexImage');imnode.image=images[name];nt.links.new(mapping.outputs[0],imnode.inputs['Vector'])
        if input_name=='Normal':
            nm=nt.nodes.new('ShaderNodeNormalMap');nm.inputs['Strength'].default_value=.35;nt.links.new(imnode.outputs['Color'],nm.inputs['Color']);nt.links.new(nm.outputs['Normal'],p.inputs[input_name])
        else:nt.links.new(imnode.outputs['Color'],p.inputs[input_name])



