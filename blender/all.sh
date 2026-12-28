#!/bin/bash
# Rebuild every asset. ART=1 also re-renders the backglass, riverbed and skybox (slow, several minutes).
set -e; cd "$(dirname "$0")/.."; R=blender/run.sh
$R textures.py tiles; $R textures.py field; $R build.py; $R bake.py sky; $R bake.py glow; $R bake.py export
if [ -n "$ART" ]; then $R bed.py; $R backdrop.py; $R paint.py; $R skybox.py; fi
node blender/slim.mjs blender/work/raw.glb blender/work/slim.glb
npx gltf-transform optimize blender/work/slim.glb public/assets/garden.glb --compress meshopt --texture-compress false --join false --flatten false --palette false --simplify false --instance false --prune-attributes false --weld false
echo ALL-DONE
