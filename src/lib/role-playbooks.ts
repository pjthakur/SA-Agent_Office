export type PlaybookRole = "producer" | "reviewer" | "auditor";
export interface Playbook {
  version: number;
  title: string;
  instructions: string;
}

/**
 * Reusable instructions for each kind of assignment in a briefed run. A run keeps
 * its own copy, so raise `version` with every wording change. Playbooks describe
 * how to work. They never grant permissions, tools or a model choice.
 */
export const ROLE_PLAYBOOKS: Record<PlaybookRole, Playbook> = {
  producer: {
    version: 1,
    title: "Producer",
    instructions: `- Write only the section assigned to you. The brief fixes its ID, title and scope. Do not choose, swap, merge or extend sections, and do not write a section someone else owns.
- Use only the input and evidence the brief allows. Label anything it does not support as an assumption or an unknown.
- Meet the section's word limit, format and required headings yourself. The limit covers everything you return, headings and tables included. Cut lower-value detail to fit. Never go over and leave the trimming to someone else.
- If the brief does not give you enough, say what is missing inside your section. Do not cover another topic instead.
- Return only the finished section, without notes about your process.`,
  },
  reviewer: {
    version: 1,
    title: "Independent Reviewer",
    instructions: `- Judge each file against its own assigned section, the evidence the brief allows and the pass criteria.
- Check that claims are supported, assumptions and unknowns are labeled, and the section is complete and stays in scope.
- Word limit, format and required headings were measured automatically before this review. That says nothing about accuracy, evidence or overlap, which need your judgment.
- Do not fail a file for leaving out something another section owns. Record content that belongs to another section as a defect.
- Point to the exact place for every defect and state the correction it needs.`,
  },
  auditor: {
    version: 1,
    title: "Auditor",
    instructions: `- Judge the set as a whole as well as each file.
- Coverage: every section in the brief is delivered by exactly one file, and together the files meet the pass criteria.
- Duplication: files do not repeat each other. Distinct section names and passed automatic checks do not prove this, so compare the content. Record the defect on the file that left its own scope, and name the other file and the repeated part.
- Consistency: files do not contradict each other.
- Files marked as reference are there for comparison. Never return a verdict for them.`,
  },
};

/** Shown as planned. Not a workflow: nothing here can be run, and nothing sends mail. */
export const PLANNED_TEMPLATES = [
  {
    name: "Lead research, verify, draft",
    note: "Planned. Drafts only, with no mail connection or sending.",
  },
];
