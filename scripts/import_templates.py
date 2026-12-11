#!/usr/bin/env python3
"""Convert the pose collections credited in frontend/src/templates/SOURCES.md
into frontend/src/templates/poses.json (project-format people).

Usage: import_templates.py STUDIO_DIR ROCK_HTML CIVITAI_ZIP [OUT_JSON]

STUDIO_DIR is a checkout of andreszs/ComfyUI-OpenPose-Studio, ROCK_HTML the
rkopenpose.html of rock-stevens/rocks-simple-openpose-editor, CIVITAI_ZIP the
download of civitai.com/models/22214. Standard library only.
"""

import json
import re
import sys
import zipfile
from pathlib import Path

KEYS = {
    "body": ("pose_keypoints_2d", 18),
    "leftHand": ("hand_left_keypoints_2d", 21),
    "rightHand": ("hand_right_keypoints_2d", 21),
    "face": ("face_keypoints_2d", 70),
}

# Offensive gestures are left out on purpose (see the specification, F7).
SKIP = {"middle finger left hand", "middle finger right hand"}

STUDIO_COLLECTIONS = {
    "Sitting": "sitting",
    "Walking": "walking",
    "back-to-back": "two people",
    "dynamic": "action",
    "gestures": "gestures",
    "hugging": "two people",
    "jumping": "jumping",
    "leaning": "leaning",
    "reference-sheet": "standing",
    "seiza": "kneeling",
    "wariza": "kneeling",
}

STUDIO_MISC = {
    "aiming": "action",
    "balancing": "action",
    "boxing": "action",
    "carrying": "two people",
    "contrapposto": "standing",
    "covering": "standing",
    "crossed-arms": "standing",
    "crossed-legs": "sitting",
    "dozing": "sitting",
    "duo-holding-hands": "two people",
    "dynamic": "action",
    "fighting": "action",
    "hands-on-hips": "standing",
    "heart": "gestures",
    "holding-phone": "standing",
    "holding": "standing",
    "kneeling": "kneeling",
    "paw-claw": "gestures",
    "pointing": "gestures",
    "punching": "action",
    "raised-arms": "arms raised",
    "running": "running",
    "salute": "gestures",
    "sitting": "sitting",
    "standing": "standing",
    "wrestling": "two people",
}

# The wariza collection's names are Japanese; the UI is English.
WARIZA_NAMES = {
    "割座 正装": "wariza formal",
    "割座 くつろぎ": "wariza relaxed",
    "割座 寄りかかり": "wariza leaning",
    "割座 直立": "wariza upright",
    "割座 ねじり": "wariza twisted",
    "割座 優雅": "wariza graceful",
    "割座 ラフ": "wariza casual",
}

CIVITAI_CATEGORIES = {
    "dance": "dance",
    "flexing": "action",
    "jumping": "jumping",
    "laying": "laying",
    "sitting": "sitting",
    "standing": "standing",
    "tpose": "T-pose",
}

# (name, category, canvas); sets 13 and 15 are set 12 shifted sideways, so left out.
ROCK_PRESETS = {
    1: ("arms open, front view", "standing", (512, 512)),
    2: ("arms open, left view", "standing", (512, 512)),
    3: ("facing left", "standing", (512, 512)),
    4: ("facing right, left leg up", "action", (512, 512)),
    5: ("facing right, right leg up", "action", (512, 512)),
    6: ("facing right", "standing", (512, 512)),
    7: ("left hand on hip", "standing", (512, 512)),
    8: ("squat, front view", "crouching", (512, 512)),
    9: ("squat, left side view", "crouching", (512, 512)),
    10: ("squat, right side view", "crouching", (512, 512)),
    11: ("standing, arms out", "arms raised", (512, 512)),
    12: ("standing, front view", "standing", (512, 512)),
    14: ("standing, front view, two people", "two people", (512, 512)),
    16: ("standing, front view (portrait)", "standing", (512, 768)),
    17: ("standing, front view (large)", "standing", (1024, 1024)),
    18: ("right hand on hip", "standing", (512, 512)),
    19: ("right hand on hip 2", "standing", (512, 512)),
    20: ("walking, left side view", "walking", (512, 512)),
}

# Authored for this project (no source has a waving pose). R = the person's right.
WAVING = [
    (256, 130), (256, 190), (206, 194), (160, 150), (176, 82), (306, 194), (318, 282), (322, 362),
    (228, 372), (226, 502), (224, 632), (284, 372), (288, 502), (290, 632), (246, 120), (266, 120),
    (234, 128), (278, 128),
]


def points(values, count):
    if not values:
        return []
    if len(values) != count * 3:
        raise ValueError(f"expected {count * 3} values, got {len(values)}")
    return [
        {"x": round(values[i], 1), "y": round(values[i + 1], 1), "z": 0, "c": round(values[i + 2], 3)}
        for i in range(0, len(values), 3)
    ]


def person_from_openpose(raw):
    return {key: points(raw.get(field), count) for key, (field, count) in KEYS.items()}


def template(tid, name, category, collection, canvas, people):
    return {
        "id": tid,
        "name": name,
        "category": category,
        "collection": collection,
        "canvas": {"width": canvas[0], "height": canvas[1]},
        "people": people,
    }


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def from_studio(root):
    out = []
    poses = Path(root) / "poses"
    for stem, category in STUDIO_COLLECTIONS.items():
        data = json.loads((poses / f"{stem}.json").read_text(encoding="utf-8"))
        for name, pose in data.items():
            if name in SKIP:
                continue
            name = WARIZA_NAMES.get(name, name)
            people = [person_from_openpose(p) for p in pose["people"]]
            size = (pose["canvas_width"], pose["canvas_height"])
            out.append(template(f"studio-{slug(stem)}-{slug(name)}", name, category, "studio", size, people))
    for stem, category in STUDIO_MISC.items():
        pose = json.loads((poses / "misc" / f"{stem}.json").read_text(encoding="utf-8"))
        people = [person_from_openpose(p) for p in pose["people"]]
        size = (pose["canvas_width"], pose["canvas_height"])
        name = stem.replace("-", " ")
        out.append(template(f"studio-misc-{stem}", name, category, "studio", size, people))
    return out


def from_civitai(zip_path):
    out = []
    with zipfile.ZipFile(zip_path) as z:
        for info in sorted(z.infolist(), key=lambda i: i.filename):
            if not info.filename.endswith(".json"):
                continue
            stem = Path(info.filename).stem
            prefix, number = stem.rsplit("_", 1)
            pose = json.loads(z.read(info))[0]
            people = [person_from_openpose(p) for p in pose["people"]]
            size = (pose["canvas_width"], pose["canvas_height"])
            label = "T-pose" if prefix == "tpose" else prefix
            out.append(
                template(f"civitai-{stem}", f"{label} {int(number)}", CIVITAI_CATEGORIES[prefix], "civitai", size, people)
            )
    return out


def from_rock(html_path):
    text = Path(html_path).read_text(encoding="utf-8")
    sets = {
        int(m.group(1)): json.loads(m.group(2))
        for m in re.finditer(r"const dataSet(\d+) = (\{.*?\n\})", text, re.S)
    }
    out = []
    for n, (name, category, size) in ROCK_PRESETS.items():
        nodes = sets[n]["nodes"]
        people = []
        for start in range(0, len(nodes), 18):
            flat = []
            for node in nodes[start : start + 18]:
                flat += [node["x"], node["y"], 1]
            people.append(person_from_openpose({"pose_keypoints_2d": flat}))
        out.append(template(f"rock-set-{n}", name, category, "rock", size, people))
    return out


def authored():
    flat = [v for xy in WAVING for v in (*xy, 1)]
    return [template("authored-waving", "waving", "waving", "authored", (512, 768), [person_from_openpose({"pose_keypoints_2d": flat})])]


def main(argv):
    if len(argv) not in (4, 5):
        sys.exit(__doc__)
    out_path = Path(argv[4]) if len(argv) == 5 else Path(__file__).parent.parent / "frontend/src/templates/poses.json"
    templates = from_studio(argv[1]) + from_civitai(argv[3]) + from_rock(argv[2]) + authored()
    ids = [t["id"] for t in templates]
    if len(ids) != len(set(ids)):
        sys.exit("duplicate template ids")
    out_path.write_text(json.dumps(templates, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"wrote {len(templates)} templates to {out_path}")


if __name__ == "__main__":
    main(sys.argv)
