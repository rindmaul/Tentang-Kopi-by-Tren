"""Fresh-process checks using the installed Blender Agent Studio inspection tools."""
from pathlib import Path
import bpy, json, sys, runpy, traceback
OUT=Path(__file__).resolve().parent
SKILL=Path('C:/Users/ASUS/.codex/skills/blender-agent-studio/plugins/blender-agent-studio/skills/blender-asset-validation/scripts')
try:
    for filename,metrics in [('tren-lite.blend','authored-metrics.json'),('tren-lite.glb','exported-metrics.json')]:
        sys.argv=['blender','--','--input',str(OUT/filename),'--output',str(OUT/metrics)]
        runpy.run_path(str(SKILL/'inspect_asset.py'),run_name='__main__')
    authored=json.loads((OUT/'authored-metrics.json').read_text())
    exported=json.loads((OUT/'exported-metrics.json').read_text())
    required={'Front_shell','Rear_shell','Middle_band','Front_brand_print','Factory_label','Rear_label_ink','White_device_markings','Power_button','Indicator_diagonal_seam'}
    missing=sorted(required-set(bpy.data.objects.keys()))
    used=lambda data: sorted({m for ob in data['meshes'] for m in ob['material_slots'] if m})
    checks={'authored_hard_gate':authored['hard_gate_pass'],'exported_hard_gate':exported['hard_gate_pass'],'required_names_preserved':not missing,'missing_names':missing,'triangle_budget':exported['totals']['triangles']<40000,'payload_budget':(OUT/'tren-lite.glb').stat().st_size<5000000,'triangle_counts_match':authored['totals']['triangles']==exported['totals']['triangles'],'product_material_names_match':used(authored)==used(exported),'bounds_match':authored['scene']['bounds']==exported['scene']['bounds'],'no_degenerate_faces':exported['totals']['degenerate_faces']==0,'no_zero_length_edges':exported['totals']['zero_length_edges']==0,'excluded_unused_studio_materials':sorted(set(authored['materials'])-set(used(authored)))}
    (OUT/'validation.json').write_text(json.dumps(checks,indent=2))
    sys.argv=['blender','--','--input',str(OUT/'tren-lite.glb'),'--output-dir',str(OUT/'evidence'),'--resolution','640','--presentation','neutral']
    runpy.run_path(str(SKILL/'render_evidence.py'),run_name='__main__')
    (OUT/'validation-complete.txt').write_text('OK')
except Exception:
    (OUT/'validation-error.txt').write_text(traceback.format_exc());raise
