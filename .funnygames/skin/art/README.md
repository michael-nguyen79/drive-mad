# Drive Mad voxel art

The build verifies each selected OBJ, MTL, texture, license and converted stamp against its SHA-256. The source manifests record Kenney’s creator pages and original distribution archive hashes. The production build reads the committed conversion and requires only Node.js.

To reproduce the stamps locally with Python 3 and Pillow, run these commands from the repository root.

```sh
PYTHONDONTWRITEBYTECODE=1 python3 .funnygames/skin/art/test_convert.py
python3 .funnygames/skin/art/convert.py
git diff --exit-code -- .funnygames/skin/art/models.json
node --test .funnygames/{voxel-art,reskin-content}.test.mjs
```

The converter fits selected OBJ groups into voxel grids, triangulates polygon faces, and samples MTL diffuse colors or the UV colormap. The native fitter slices the monster-truck shell into three reusable body sections. The SUV, truck bed and crate supply shorter parts for utility vehicles. Their original axles, sliders, joints, mounting planes and level arrangements determine the assembly. Wheel variants use the donor’s ring profile, hand-fitted hub pockets and separate tread blocks within the original wheel dimensions. The cloud shelf is project-authored. The two stock plants use the Nature Kit flower and small bush geometry.

Coverage in the build report identifies changed native records and the changed vehicle parts referenced directly by each starting level. The stock capsules are selected by virtual filename and compressed input hash. Their local numeric IDs repeat across unrelated files.

The complex boulder conversion triggered the engine’s geometry warning. A six-face approximation produced a detached rectangular background ridge. The release keeps the original mountain geometry. The static checks compare component envelopes, all exterior occupancy, face glue flags and flagged-cell occupancy. The greedy surface rectangle estimate helps track rendering complexity. Driving, runtime mesh limits and native mass behavior require separate browser observations.
