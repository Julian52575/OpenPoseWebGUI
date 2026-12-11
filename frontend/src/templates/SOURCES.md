# Template sources

The bundled poses in `poses.json` come from the freely licensed collections
below, converted by `scripts/import_templates.py` (`just templates`). Each
licence is kept verbatim in [`licenses/`](licenses/). The app's *About /
Credits* panel shows the same information (`credits.ts`).

| Collection | Author | URL | Licence | Copied | Revision |
| ---------- | ------ | --- | ------- | ------ | -------- |
| ComfyUI-OpenPose-Studio `poses/` | andreszs | https://github.com/andreszs/ComfyUI-OpenPose-Studio | MIT, © 2026 andreszs ([licence](licenses/comfyui-openpose-studio.LICENSE)) | 2026-12-11 | `f61ac04cb65a325568584837cd4205431648c7cc` |
| OpenPoses Collection | ChrGriffin | https://civitai.com/models/22214/openposes-collection | Permissive grant: "free to use for any and all projects, commercial or otherwise" ([grant](licenses/openposes-collection-civitai.LICENSE)) | 2026-12-11 | download of 2024-09-18 |
| Rock's Simple OpenPose Editor `rkopenpose.html` | Rock Stevens | https://github.com/rock-stevens/rocks-simple-openpose-editor | MIT, © 2025 Rock Stevens ([licence](licenses/rocks-simple-openpose-editor.LICENSE)) | 2026-12-11 | `e314c3c38980d2307ee80c4f00ed9a3d0eddbf6c` |
| Authored for this project | OpenPoseWebGUI | this repository | same as the project | 2026-12-11 | |

Left out on purpose: `middle finger left hand` and `middle finger right hand`
(Studio `gestures`), which may offend; Rock's sets 13 and 15, which are set 12
shifted sideways. The Japanese names of Studio's `wariza` poses are
translated to English.

The default open hand (`src/model/defaultParts.ts`) is derived from Studio's
*shrug with open palms*; the neutral face and the *waving* pose are authored
for this project.

## Poses taken

### ComfyUI-OpenPose-Studio (112)

sitting upright legs forward, sitting leaning forward, sitting crossed legs, sitting relaxed neutral, sitting arms crossed, sitting twisted torso, sitting back support, walk stride left, walk stride right, walk balance center, walk brisk pace, back to back leaning, back to back relaxed, back to back tilted, back to back standing, back to back intertwined, back to back casual, back to back nested, backreach (hair-flip vibe), big diagonal reach (full body), diagonal reach, dynamic step, extreme reach left (off-canvas), forward reach / punch-like, forward stride, open arms, full arms spread (t-like), hands up / shrug pose, one arm overhead (stretch), semi-kneel, overhead reach / victory stretch, side lean with raised leg, step forward, mid-swing arms, twisted crouch / turned stance, wide stance, one arm extended, double peace signs close, double peace signs wide, heart hands close, heart hands two people, heart hands wide, heart with claw hands, paw claws, pointing upward left hand, pointing upward right hand, reaching claws diagonal, reaching claws wide, shrug with open palms, front hug, side hug leaning, close embrace back, lifted hug, face to face hug, sideways embrace, full body hug, jump takeoff, jump rising, jump mid air, jump descending, jump landing, jump celebration, jump stretched, lean forward, lean back, lean sideways, lean against wall, lean casual, lean dramatic, lean balanced, standing upright neutral, standing wide stance, standing with raised arms, dynamic side pose, twisted torso pose, asymmetric stance, relaxed natural stance, seiza formal, seiza relaxed, seiza bowing, seiza leaning, seiza upright, seiza meditative, seiza twisted, wariza formal, wariza relaxed, wariza leaning, wariza upright, wariza twisted, wariza graceful, wariza casual, aiming, balancing, boxing, carrying, contrapposto, covering, crossed arms, crossed legs, dozing, duo holding hands, dynamic, fighting, hands on hips, heart, holding phone, holding, kneeling, paw claw, pointing, punching, raised arms, running, salute, sitting, standing, wrestling

### OpenPoses Collection (Civitai) (46)

dance 1, dance 2, dance 3, dance 4, dance 5, flexing 1, flexing 2, flexing 3, jumping 1, jumping 2, jumping 3, jumping 4, jumping 5, laying 2, laying 3, laying 5, sitting 1, sitting 2, sitting 3, sitting 5, sitting 6, sitting 11, sitting 14, sitting 15, sitting 16, standing 1, standing 2, standing 3, standing 4, standing 5, standing 6, standing 7, standing 8, standing 9, standing 10, standing 13, standing 14, standing 15, standing 16, standing 17, standing 18, standing 19, standing 20, standing 21, T-pose 1, T-pose 2

### Rock's Simple OpenPose Editor (18)

arms open, front view, arms open, left view, facing left, facing right, left leg up, facing right, right leg up, facing right, left hand on hip, squat, front view, squat, left side view, squat, right side view, standing, arms out, standing, front view, standing, front view, two people, standing, front view (portrait), standing, front view (large), right hand on hip, right hand on hip 2, walking, left side view

### Authored for this project (1)

waving
