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
    cu.resolution_u=2; cu.space_character=1.02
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

def main():
    global assembly
    bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
    assembly=bpy.data.objects.new('TREN_Lite',None);bpy.context.collection.objects.link(assembly)
    assembly['dimensions_status']='INFERRED: 140 x 76 x 17 mm; not measured'
    assembly['reference_front']='WhatsApp Image 2026-09-18 at 16.33.09.jpeg'
    assembly['reference_rear']='WhatsApp Image 2026-09-18 at 16.33.06.jpeg'
    blue=material('Blue_molded_polymer',(.003,.075,.17),.4)
    dark=material('Charcoal_edge_band',(.010,.018,.022),.36)
    white=material('White_pad_print',(.91,.94,.95),.5)
    ink=material('Label_black_ink',(.014,.019,.022),.65)
    paper=material('Factory_label_stock',(.91,.92,.91),.7)
    if GRAY:blue.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.3,.3,.3,1)
    else:micrograin(blue)
    shell('Middle_band',[(-.0012,W-.0002,H-.0002,R),(.0012,W-.0002,H-.0002,R)],dark)
    front=[(-D/2,W-.0015,H-.0015,R-.0007),(-D/2+.00015,W-.0007,H-.0007,R-.0003),(-D/2+.0005,W,H,R),(-.00165,W,H,R),(-.0014,W-.00025,H-.00025,R)]
    shell('Front_shell',front,blue)
    rear=[(-y,w,h,r) for y,w,h,r in reversed(front)]
    shell('Rear_shell',rear,blue)
    box('Power_button',(-.030,0,H+.0002),(.0085,.0038,.0011),dark,.0005)
    # Upper-left diagonal boundary follows the photographed indicator region.
    y=-D/2-.00003
    line('Indicator_diagonal_seam',[(-.066,y,.060),(-.049,y,.075)],dark,.000085)
    if not GRAY:
        logo=material('TREN_white_logo',(.96,.97,.97),.5)
        image=bpy.data.images.load(str(ROOT/'public/images/TREN-logo-HD-transparent.png'));image.pack()
        nt=logo.node_tree;im=nt.nodes.new('ShaderNodeTexImage');im.image=image
        nt.links.new(im.outputs['Alpha'],nt.nodes.get('Principled BSDF').inputs['Alpha'])
        logo.surface_render_method='DITHERED'
        panel('Front_brand_print',(.001,y-.000012,.038),.070,.070*image.size[1]/image.size[0],logo)
        # Tiny printed reception, battery and Wi-Fi symbols, same diagonal order as reference.
        for i in range(3):
            x=-.060+i*.0006
            line('Signal_bar_'+str(i),[(x,y-.00002,.055),(x,y-.00002,.055+.0007+i*.0006)],white,.00008)
        bx,bz=-.055,.061
        line('Battery_outline',[(bx-.0007,y-.00002,bz-.001),(bx+.0007,y-.00002,bz-.001),(bx+.0007,y-.00002,bz+.001),(bx-.0007,y-.00002,bz+.001),(bx-.0007,y-.00002,bz-.001)],white,.00007)
        line('Battery_tip',[(bx-.0002,y-.00002,bz+.00115),(bx+.0002,y-.00002,bz+.00115)],white,.00009)
        for j,r in enumerate([.0005,.001,.0015]):
            pts=[(-.050+r*math.cos(a),y-.00002,.0658+r*math.sin(a)) for a in np.linspace(math.pi*.2,math.pi*.8,18)]
            line('WiFi_arc_'+str(j),pts,white,.000065)
        # Factory sticker recreated without unit credentials.
        box('Factory_label',(0,D/2+.000045,.046),(.052,.00009,.0235),paper,0)
        by=D/2+.000105
        text('Label_title','TREN LITE',(.023,by,.0538),.0031,ink,True)
        text('Label_model','Model: GT-L1',(.023,by,.0497),.0018,ink,True)
        text('Label_imei','IMEI:',(.023,by,.0463),.0017,ink,True)
        text('Label_ssid','SSID:',(.023,by,.0432),.0017,ink,True)
        text('Label_password','Sandi:',(.023,by,.0401),.0017,ink,True)
        text('Label_origin','BUATAN INDONESIA',(.023,by,.0363),.0014,ink,True)
        # Abstract nonfunctional barcode; no unit identifier encoded.
        for i in range(35):
            x=-.005-i*.00048
            box('Label_bar_'+str(i),(x,by+.000008,.0548),(.00013 if i%3 else .00025,.000016,.0035),ink,0)
        text('Rear_specifications','4G Wifi Portable  |  Capacity: 3000mAh - 3.8V - 11.4Wh  |  Input: DC 5V=2A',(0,by,.010),.00175,white,True,'CENTER')
        # Printed power icon on observed button.
        pts=[(-.030+.00075*math.cos(a),.00075*math.sin(a),H+.00077) for a in np.linspace(.35,2*math.pi-.35,30)]
        line('Power_print_ring',pts,white,.000055)
        line('Power_print_stem',[(-.0296,0,H+.00077),(-.0289,0,H+.00077)],white,.000055)
    sc=bpy.context.scene;sc.unit_settings.system='METRIC';sc.unit_settings.length_unit='MILLIMETERS'
    sc.render.engine='CYCLES';sc.cycles.samples=32;sc.cycles.use_denoising=True;sc.cycles.device='CPU'
    sc.render.resolution_percentage=100;sc.render.image_settings.file_format='PNG';sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast'
    sc.render.film_transparent=False
    lighting()
    floor=material('Studio_floor',(.045,.060,.080),.7)
    bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.00008));bpy.context.object.name='Studio_floor';bpy.context.object.data.materials.append(floor)
    hero=camera('Hero',(.16,-.27,.145),.20)
    ref=camera('Reference_Front',(0,-.5,H/2),.175)
    camera('Reference_Back',(0,.5,H/2),.175)
    camera('Reference_Left',(-.5,0,H/2),.11)
    camera('Reference_Right',(.5,0,H/2),.11)
    camera('Reference_Top',(0,0,.5),.175)
    sc.camera=hero;sc.render.resolution_x=1400;sc.render.resolution_y=1000
    if GRAY:
        render(ref,'graybox-front.png',900,650);render(hero,'graybox-perspective.png',900,650)
        bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'graybox.blend'))
        (OUT/'graybox-complete.txt').write_text('OK')
        return
    # Durable .blend preserves editable curves, text and named parts.
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'tren-lite-studio.blend'))
    # Runtime source: resolve curves, merge static printing into two material groups.
    bpy.ops.object.select_all(action='DESELECT')
    for ob in assembly.children:
        if ob.type in {'MESH','CURVE','FONT'}:ob.select_set(True)
    bpy.context.view_layer.objects.active=bpy.data.objects['Front_shell']
    bpy.ops.object.convert(target='MESH')
    for mat_name,merged_name in [('Label_black_ink','Rear_label_ink'),('White_pad_print','White_device_markings')]:
        items=[ob for ob in assembly.children if ob.type=='MESH' and len(ob.data.materials)==1 and ob.data.materials[0].name==mat_name]
        bpy.ops.object.select_all(action='DESELECT')
        for ob in items:ob.select_set(True)
        bpy.context.view_layer.objects.active=items[0];bpy.ops.object.join();bpy.context.object.name=merged_name;bpy.context.object.data.name=merged_name+'_Mesh'
    for ob in assembly.children:
        if ob.type=='MESH' and not ob.data.uv_layers:
            uv=ob.data.uv_layers.new(name='SurfaceUV')
            for li,loop in enumerate(ob.data.loops):
                v=ob.matrix_world @ ob.data.vertices[loop.vertex_index].co
                uv.data[li].uv=(v.x/W+.5,v.z/H)
    floor_obj=bpy.data.objects['Studio_floor']
    bpy.context.collection.objects.unlink(floor_obj)
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'tren-lite.blend'))
    bpy.context.collection.objects.link(floor_obj)
    bpy.ops.object.select_all(action='DESELECT')
    for ob in assembly.children:ob.select_set(True)
    assembly.select_set(True);bpy.context.view_layer.objects.active=assembly
    bpy.ops.export_scene.gltf(filepath=str(OUT/'tren-lite.glb'),export_format='GLB',use_selection=True,export_apply=True,export_extras=True,export_yup=True,export_cameras=False,export_lights=False)
    render(hero,'hero.png')
    render(bpy.data.objects['Reference_Back'],'rear.png',1100,800)
    manifest={'blender':bpy.app.version_string,'engine':'CYCLES','device':'CPU','samples':32,'denoise':True,'color_management':'AgX','hero_resolution':[1400,1000],'rear_resolution':[1100,800],'duration_seconds':round(time.time()-START,2),'dimensions_m':[W,D,H],'dimensions_status':'inferred','glb_bytes':(OUT/'tren-lite.glb').stat().st_size,'build_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest()}
    (OUT/'build-manifest.json').write_text(json.dumps(manifest,indent=2))
    (OUT/'build-complete.txt').write_text('OK')

try:main()
except Exception:
    (OUT/'build-error.txt').write_text(traceback.format_exc());raise
