/**
 * Tests for the grade calculator.
 *
 * Two properties matter most and are easy to break silently: a task's weight in
 * the total must follow its own total_marks, and a component with no data must
 * be *removed* from the calculation rather than counted as zero.
 */

import { describe, it, expect } from "vitest";
import { calcGrade, calcLetterGrade, DEFAULT_WEIGHTS, type GradedTask } from "./grading";

/** n tasks each worth `marks`, all scored `score`. */
const tasks = (n: number, score: number | null, marks = 5): GradedTask[] =>
  Array.from({ length: n }, () => ({ score, total_marks: marks }));

const present = (n: number) => Array.from({ length: n }, () => "PRESENT");

describe("calcLetterGrade", () => {
  it.each([
    [100, "A"], [90, "A"], [89.9, "B"], [80, "B"], [79.9, "C"],
    [70, "C"], [69.9, "D"], [60, "D"], [59.9, "F"], [0, "F"],
  ])("%s%% → %s", (pct, letter) => {
    expect(calcLetterGrade(pct as number)).toBe(letter);
  });
});

describe("task denominator", () => {
  it("scores out of each task's own total_marks", () => {
    // 8/10 on a single 10-mark task is 80%, not 160% of a 5-mark scale.
    const g = calcGrade([{ score: 8, total_marks: 10 }], [], 0);
    expect(g.taskPct).toBe(80);
    expect(g.taskPointsEarned).toBe(8);
    expect(g.taskPointsPossible).toBe(10);
  });

  it("weights a 10-mark task twice as heavily as a 5-mark one", () => {
    // Full marks on the 10, zero on the 5 → 10/15.
    const g = calcGrade(
      [{ score: 10, total_marks: 10 }, { score: 0, total_marks: 5 }],
      [], 0,
    );
    expect(g.taskPct).toBeCloseTo(66.7, 1);
  });

  it("counts an unscored task against the denominator", () => {
    // Marked 5/5 on one, the other not yet graded → 50%, not 100%.
    const g = calcGrade(
      [{ score: 5, total_marks: 5 }, { score: null, total_marks: 5 }],
      [], 0,
    );
    expect(g.taskPct).toBe(50);
    expect(g.totalTasks).toBe(2);
    expect(g.scoredTasks).toBe(1);
  });

  it("matches the old fixed-5 behaviour when every task is worth 5", () => {
    // Regression guard for the existing cohort: 3 tasks at 4/5 = 80%.
    const g = calcGrade(tasks(3, 4), [], 0);
    expect(g.taskPct).toBe(80);
  });

  it("reports no task component when nothing is assigned", () => {
    const g = calcGrade([], present(4), 4);
    expect(g.taskPct).toBe(0);
    expect(g.taskPointsPossible).toBe(0);
    // Attendance alone carries the grade.
    expect(g.overallPct).toBe(100);
  });
});

describe("attendance", () => {
  it("credits LATE at 60% of a session", () => {
    const g = calcGrade([], ["PRESENT", "LATE"], 2);
    expect(g.attendancePct).toBe(80); // (5 + 3) / 10
  });

  it("gives ABSENT nothing", () => {
    const g = calcGrade([], ["PRESENT", "ABSENT"], 2);
    expect(g.attendancePct).toBe(50);
  });

  it("honours a custom points-per-session value", () => {
    const g = calcGrade([], ["PRESENT", "LATE"], 2, 10);
    expect(g.attendancePct).toBe(80); // ratio is unchanged by the scale
    expect(g.attendanceMaxPts).toBe(10);
  });

  it("counts unattended sessions against the student", () => {
    // Two sessions held, one attended.
    const g = calcGrade([], ["PRESENT"], 2);
    expect(g.attendancePct).toBe(50);
  });
});

describe("component availability and rescaling", () => {
  it("drops the quiz until it is taken", () => {
    // Attendance 20 + Tasks 40 rescale to 33.3/66.7.
    const g = calcGrade(tasks(1, 5), present(2), 2);
    expect(g.quizTaken).toBe(false);
    expect(g.overallPct).toBe(100); // both available components are perfect
  });

  it("folds the quiz in once taken", () => {
    const g = calcGrade(tasks(1, 5), present(2), 2, 5, { correct: 10, total: 20 });
    expect(g.quizTaken).toBe(true);
    expect(g.quizPct).toBe(50);
    // 20×1 + 40×1 + 40×0.5 = 80 out of 100.
    expect(g.overallPct).toBe(80);
  });

  it("caps a quiz score above its total at 100%", () => {
    const g = calcGrade([], [], 0, 5, { correct: 25, total: 20 });
    expect(g.quizPct).toBe(100);
  });

  it("returns zero when nothing at all is available", () => {
    const g = calcGrade([], [], 0);
    expect(g.overallPct).toBe(0);
    expect(g.letter).toBe("F");
  });
});

describe("per-offering weights", () => {
  it("defaults to 20 / 40 / 40", () => {
    expect(calcGrade([], [], 0).weights).toEqual(DEFAULT_WEIGHTS);
  });

  it("shifts the total when weights change", () => {
    const evals = tasks(1, 0); // 0% tasks
    const att = present(2); // 100% attendance

    const taskHeavy = calcGrade(evals, att, 2, 5, null, { attendance: 20, task: 80, quiz: 0 });
    const attHeavy = calcGrade(evals, att, 2, 5, null, { attendance: 80, task: 20, quiz: 0 });

    expect(taskHeavy.overallPct).toBe(20);
    expect(attHeavy.overallPct).toBe(80);
  });

  it("treats weights as relative, not as percentages", () => {
    // 1:1 and 50:50 must grade identically.
    const a = calcGrade(tasks(1, 0), present(2), 2, 5, null, { attendance: 1, task: 1, quiz: 0 });
    const b = calcGrade(tasks(1, 0), present(2), 2, 5, null, { attendance: 50, task: 50, quiz: 0 });
    expect(a.overallPct).toBe(b.overallPct);
    expect(a.overallPct).toBe(50);
  });

  /**
   * A zero weight must remove the component, not contribute a zero. Counting it
   * would drag the rescaled total down and quietly punish students for a
   * component the instructor deliberately switched off.
   */
  it("removes a zero-weighted component instead of scoring it as 0", () => {
    const g = calcGrade(tasks(1, 0), present(2), 2, 5, null, { attendance: 100, task: 0, quiz: 0 });
    expect(g.overallPct).toBe(100); // attendance alone, tasks excluded
    // The component's own percentage is still reported for display.
    expect(g.taskPct).toBe(0);
  });

  it("ignores the quiz weight when no quiz was taken", () => {
    const withQuizWeight = calcGrade(tasks(1, 5), present(2), 2, 5, null, { attendance: 20, task: 40, quiz: 40 });
    const withoutQuizWeight = calcGrade(tasks(1, 5), present(2), 2, 5, null, { attendance: 20, task: 40, quiz: 0 });
    expect(withQuizWeight.overallPct).toBe(withoutQuizWeight.overallPct);
  });
});

describe("realistic mixed scenario", () => {
  it("grades a term of 5- and 10-mark labs with partial attendance", () => {
    const evals: GradedTask[] = [
      { score: 4, total_marks: 5 },
      { score: 9, total_marks: 10 },
      { score: null, total_marks: 5 }, // not yet marked
    ];
    const att = ["PRESENT", "PRESENT", "LATE", "ABSENT"];
    const g = calcGrade(evals, att, 4, 5, { correct: 16, total: 20 });

    expect(g.taskPointsEarned).toBe(13);
    expect(g.taskPointsPossible).toBe(20);
    expect(g.taskPct).toBe(65);
    expect(g.attendancePct).toBe(65); // (5 + 5 + 3 + 0) / 20
    expect(g.quizPct).toBe(80);
    // 20×0.65 + 40×0.65 + 40×0.8 = 13 + 26 + 32 = 71
    expect(g.overallPct).toBe(71);
    expect(g.letter).toBe("C");
  });
});
