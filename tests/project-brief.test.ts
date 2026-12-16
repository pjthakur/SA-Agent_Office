import { describe, expect, it } from "vitest";
import type { Workflow } from "../src/lib/contracts";
import {
  checkSection,
  countWords,
  planAssignments,
  type BriefContent,
  type BriefSection,
} from "../src/lib/project-brief";
import { makeSeed } from "../src/lib/seed";

const seed = makeSeed();
const pipeline = seed.workflows.find((w) => w.id === "quality-pipeline")!;
const OWNERS = ["alex", "priya", "neha", "james", "sofia"];
const brief = (change: (b: BriefContent) => void = () => {}): BriefContent => {
  const value: BriefContent = {
    goal: "Explain one failed run.",
    evidence: "The supplied run record.",
    deliverable: "Five short sections.",
    passCriteria: "Every claim cites the record.",
    sections: OWNERS.map((ownerId, i) => ({
      id: `part-${i + 1}`,
      title: `Part ${i + 1}`,
      scope: `Topic ${i + 1} only.`,
      ownerId,
      maxWords: 120,
    })),
  };
  change(value);
  return value;
};
const plan = (
  change?: (b: BriefContent) => void,
  alter: (w: Workflow) => void = () => {},
) => {
  const workflow = structuredClone(pipeline);
  alter(workflow);
  return planAssignments(brief(change), workflow, seed.employees);
};
const section = (rules: Partial<BriefSection>): BriefSection => ({
  id: "part",
  title: "Part",
  scope: "Scope",
  ...rules,
});

describe("assignment map", () => {
  it("gives each of five sections its own owner and slot", () => {
    const { rows, issues } = plan();
    expect(issues).toEqual([]);
    expect(rows.map((r) => [r.section.ownerId, r.stage?.id])).toEqual(
      OWNERS.map((id) => [id, "produce"]),
    );
  });

  it.each<[string, (b: BriefContent) => void, RegExp]>([
    ["a missing goal", (b) => (b.goal = " "), /Add the goal/],
    [
      "a missing section",
      (b) => b.sections.pop(),
      /5 production slots and the brief has 4 sections/,
    ],
    [
      "an extra section",
      (b) =>
        b.sections.push({
          ...b.sections[0],
          id: "six",
          title: "Six",
          ownerId: "nobody",
        }),
      /has 6 sections/,
    ],
    ["no sections", (b) => (b.sections = []), /Add at least one section/],
    [
      "a missing owner",
      (b) => delete b.sections[2].ownerId,
      /"Part 3" has no owner/,
    ],
    [
      "one owner for two sections",
      (b) => (b.sections[1].ownerId = "alex"),
      /owns "Part 1" and "Part 2"/,
    ],
    [
      "a duplicate ID",
      (b) => (b.sections[1].id = "part-1"),
      /share the ID "part-1"/,
    ],
    [
      "a duplicate title",
      (b) => (b.sections[1].title = "part 1"),
      /More than one section/,
    ],
    ["an unusable ID", (b) => (b.sections[0].id = "Part 1!"), /needs an ID/],
    ["a missing scope", (b) => (b.sections[0].scope = ""), /needs a scope/],
    [
      "an owner outside the production stage",
      (b) => (b.sections[0].ownerId = "sarah"),
      /Reviewers must be independent/,
    ],
    [
      "an unknown owner",
      (b) => (b.sections[0].ownerId = "ghost"),
      /not a ready employee/,
    ],
    [
      "headings in a JSON section",
      (b) =>
        Object.assign(b.sections[0], {
          format: "json",
          requiredHeadings: ["A"],
        }),
      /format must be Markdown/,
    ],
    [
      "headings that use up the word limit",
      (b) =>
        Object.assign(b.sections[0], {
          maxWords: 2,
          requiredHeadings: ["Two words"],
        }),
      /no words left/,
    ],
  ])("names %s", (_, change, expected) => {
    expect(plan(change).issues.join("\n")).toMatch(expected);
  });

  it("names a workflow that cannot check the sections independently", () => {
    const drop = (type: string) => (w: Workflow) => {
      const node = w.nodes.find((n) => n.type === type)!;
      const next = w.edges.find((e) => e.source === node.id)!.target;
      w.nodes = w.nodes.filter((n) => n !== node);
      w.edges = w.edges.filter((e) => e.source !== node.id);
      for (const e of w.edges) if (e.target === node.id) e.target = next;
    };
    expect(plan(undefined, drop("review")).issues.join()).toMatch(
      /straight to an independent review/,
    );
    expect(plan(undefined, drop("audit")).issues.join()).toMatch(/audit stage/);
    expect(plan(undefined, drop("approval")).issues.join()).toMatch(
      /founder approval stage/,
    );
  });

  it("refuses a chain whose auditor and founder would miss the first stage", () => {
    const { issues } = plan(
      (b) => b.sections.splice(2),
      (w) => {
        const at = (type: string) => w.nodes.find((n) => n.type === type)!;
        const [first, gate] = [at("assignment"), at("review")];
        const owned = (id: string) => ({
          ...first.config,
          count: 1,
          employeeIds: [id],
        });
        // start → produce → review → second → second-review → audit
        w.nodes.push(
          { ...first, id: "second", label: "Second", config: owned("priya") },
          { ...gate, id: "second-review", label: "Second review" },
        );
        first.config = owned("alex");
        w.edges.find((e) => e.source === "review")!.source = "second-review";
        w.edges.push(
          { id: "x", source: "review", target: "second" },
          { id: "y", source: "second", target: "second-review" },
        );
      },
    );
    expect(issues.join("\n")).toMatch(/one audit stage that receives/);
    expect(issues.join("\n")).toMatch(/founder approval stage that receives/);
  });

  it("moves an earlier owner when that is the only way to fill every slot", () => {
    const { rows, issues } = plan(
      (b) => b.sections.splice(2),
      (w) => {
        const node = w.nodes.find((n) => n.id === "produce")!;
        node.config = {
          ...node.config,
          count: 1,
          employeeIds: ["alex", "priya"],
        };
        w.nodes.push({
          ...structuredClone(node),
          id: "second",
          label: "Second",
          config: { ...node.config, employeeIds: ["alex"] },
        });
        w.edges.push(
          { id: "x", source: "start", target: "second" },
          { id: "y", source: "second", target: "review" },
        );
      },
    );
    expect(issues).toEqual([]);
    expect(rows.map((r) => r.stage?.id)).toEqual(["second", "produce"]);
  });

  it("accepts every seeded business workflow with a matching brief", () => {
    for (const w of seed.workflows.filter((w) => w.id !== "quality-pipeline")) {
      const producers = w.nodes.filter((n) => n.type === "assignment");
      const value = brief((b) => {
        b.sections = producers
          .flatMap((n) => n.config.employeeIds)
          .map((ownerId, i) => ({
            id: `p-${i}`,
            title: `P ${i}`,
            scope: "S",
            ownerId,
          }));
      });
      expect(planAssignments(value, w, seed.employees).issues, w.id).toEqual(
        [],
      );
    }
  });
});

describe("section checks", () => {
  it("counts words in prose, headings and tables, not markup", () => {
    expect(
      countWords("# One two\n\n- three\n\n| four | five |\n| --- | --- |\n"),
    ).toBe(5);
    expect(countWords("retry-gate v1.2 it's 3%")).toBe(4);
    expect(countWords("")).toBe(0);
  });

  it("reports the measured length only above the limit", () => {
    const words = (n: number) => Array(n).fill("word").join(" ");
    expect(checkSection(section({ maxWords: 120 }), words(120))).toEqual([]);
    expect(checkSection(section({ maxWords: 120 }), words(121))).toEqual([
      "Word limit: 121 words, limit 120.",
    ]);
  });

  it("finds required headings and ignores code and plain mentions", () => {
    const rules = section({ requiredHeadings: ["Stop gates", "Owner"] });
    expect(checkSection(rules, "## **Stop gates:**\n\n### owner ##\n")).toEqual(
      [],
    );
    expect(checkSection(rules, "Stop gates\n\n```md\n# Owner\n```\n")).toEqual([
      'Required heading missing: "Stop gates".',
      'Required heading missing: "Owner".',
    ]);
  });

  it("checks each format", () => {
    const json = section({ format: "json" });
    expect(checkSection(json, '```json\n{"a": 1}\n```')).toEqual([]);
    expect(checkSection(json, "# Not JSON")).toHaveLength(1);
    expect(
      checkSection(section({ format: "markdown" }), '{"a": 1}'),
    ).toHaveLength(1);
    expect(checkSection(section({ format: "markdown" }), "# Fine")).toEqual([]);
    expect(checkSection(section({ format: "text" }), "# Heading")).toHaveLength(
      1,
    );
    expect(checkSection(section({ format: "text" }), "Plain.")).toEqual([]);
  });
});
