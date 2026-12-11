import { standingPerson } from "../test/fixtures";
import { ImportError } from "./openpose";
import { isProjectData, parseProject, PROJECT_FORMAT, serializeProject, toProjectFile } from "./project";

const project = () => ({
  name: "pose", canvas: { width: 512, height: 768 },
  people: [standingPerson({ editParts: { leftHand: true, rightHand: false, face: false } })],
  reference: { dataUrl: "data:image/png;base64,AAAA", x: 3, y: 4, scale: 0.5, opacity: 0.3, locked: true },
  camera3d: { yaw: 0.5, pitch: 0.1, distance: 900 },
});

describe("project file", () => {
  test("round trip keeps everything, depth included", () => {
    const p = project();
    p.people[0].body[0].z = 42;
    const text = serializeProject(p);
    const data = JSON.parse(text);
    expect(data.format).toBe(PROJECT_FORMAT);
    expect(data.version).toBe(1);
    expect(parseProject(data)).toEqual(p);
  });

  test("toProjectFile copies, so later edits don't leak", () => {
    const p = project();
    const file = toProjectFile(p);
    p.people[0].body[0].x = -1;
    expect(file.people[0].body[0].x).toBe(256);
  });

  test("is told apart by its format field", () => {
    expect(isProjectData({ format: PROJECT_FORMAT })).toBe(true);
    expect(isProjectData({ people: [] })).toBe(false);
    expect(isProjectData(null)).toBe(false);
  });

  test("newer versions are refused with a message", () => {
    expect(() => parseProject({ ...toProjectFile(project()), version: 2 })).toThrow(/version 2.*only knows up to version 1/);
  });

  test("defaults fill missing optional fields", () => {
    const p = parseProject({
      format: PROJECT_FORMAT,
      version: 1,
      canvas: { width: 100, height: 100 },
      people: [{ body: standingPerson().body.map(({ x, y }) => ({ x, y })) }],
      reference: { dataUrl: "https://example.com/x.png" },
    });
    expect(p.people[0].name).toBe("Person 1");
    expect(p.people[0].body[0]).toEqual({ x: 256, y: 130, z: 0, c: 1 });
    expect(p.people[0].leftHand).toEqual([]);
    expect(p.reference).toBeNull();
    expect(p.camera3d).toEqual({ yaw: 0, pitch: 0, distance: 1000 });
  });

  test("clamps the reference opacity and renames duplicate ids", () => {
    const f = toProjectFile(project());
    f.reference = { ...f.reference!, opacity: 7 };
    f.people.push({ ...f.people[0] });
    const p = parseProject(JSON.parse(JSON.stringify(f)));
    expect(p.reference!.opacity).toBe(1);
    expect(p.people[0].id).not.toBe(p.people[1].id);
  });

  test.each([
    [{ format: "x" }, /Not an OpenPose project/],
    [{ format: PROJECT_FORMAT }, /no valid version/],
    [{ format: PROJECT_FORMAT, version: 1 }, /no valid canvas/],
    [{ format: PROJECT_FORMAT, version: 1, canvas: { width: 1, height: 1 } }, /no "people"/],
    [{ format: PROJECT_FORMAT, version: 1, canvas: { width: 1, height: 1 }, people: [1] }, /Person 1 is not an object/],
    [{ format: PROJECT_FORMAT, version: 1, canvas: { width: 1, height: 1 }, people: [{}] }, /no body points/],
    [{ format: PROJECT_FORMAT, version: 1, canvas: { width: 1, height: 1 }, people: [{ body: 3 }] }, /not an array/],
    [{ format: PROJECT_FORMAT, version: 1, canvas: { width: 1, height: 1 }, people: [{ body: [{}] }] }, /1 points; expected 18/],
    [
      { format: PROJECT_FORMAT, version: 1, canvas: { width: 1, height: 1 }, people: [{ body: Array(18).fill(null) }] },
      /point 0 is not an object/,
    ],
    [
      { format: PROJECT_FORMAT, version: 1, canvas: { width: 1, height: 1 }, people: [{ body: Array(18).fill({ x: 1 }) }] },
      /no numeric x and y/,
    ],
  ])("rejects %j", (data, message) => {
    expect(() => parseProject(data)).toThrow(ImportError);
    expect(() => parseProject(data)).toThrow(message);
  });

  test("the name round-trips; older files without one get the default", () => {
    const p = { ...project(), name: "hero" };
    expect(parseProject(JSON.parse(serializeProject(p))).name).toBe("hero");
    const { name: _drop, ...old } = toProjectFile(p);
    expect(parseProject(old).name).toBe("pose");
  });
});
