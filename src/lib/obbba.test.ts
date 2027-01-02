import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  bandFor,
  bandProbabilities,
  DATA,
  expectedCost,
  flipProbability,
  normalCdf,
  shareFor,
} from "./obbba";

const srcDir = fileURLToPath(new URL("..", import.meta.url));

describe("shareFor", () => {
  it("matches the statutory bands (7 USC 2013(a)(2)(B)(i))", () => {
    expect(shareFor(0)).toBe(0);
    expect(shareFor(5.99)).toBe(0);
    expect(shareFor(6)).toBe(0.05);
    expect(shareFor(7.99)).toBe(0.05);
    expect(shareFor(8)).toBe(0.1);
    expect(shareFor(9.99)).toBe(0.1);
    expect(shareFor(10)).toBe(0.15);
    expect(shareFor(24.66)).toBe(0.15);
  });
});

describe("normalCdf", () => {
  it("matches known values", () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 3);
    expect(normalCdf(-1.2816)).toBeCloseTo(0.1, 3);
  });
});

describe("cross-language agreement with the Python pipeline", () => {
  // The pipeline precomputed band probabilities, flip risks, and expected
  // costs with the same math in Python; the client recomputes them live for
  // the sample-size slider. They must agree.
  const states = DATA.states;

  it("reproduces every state's precomputed band probabilities", () => {
    for (const s of states) {
      const per = s.fy2025.per;
      const probs = bandProbabilities(per, s.sePpt);
      for (const key of Object.keys(s.binProbs) as (keyof typeof s.binProbs)[]) {
        expect(probs[key]).toBeCloseTo(s.binProbs[key], 3);
      }
      expect(flipProbability(per, s.sePpt)).toBeCloseTo(s.flipProb, 3);
    }
  });

  it("reproduces expected yearly costs, including sample-size scenarios", () => {
    for (const s of states) {
      for (const scenario of s.sampleScenarios) {
        const se = s.sePpt / Math.sqrt(scenario.k);
        const cost = expectedCost(s.fy2025.per, se, s.issuanceFY2025);
        expect(cost / 1e6).toBeCloseTo(scenario.expectedCost / 1e6, 0);
      }
    }
  });

  it("adds up to $11,107,148,783 a year at the published rates", () => {
    const totalPoint = states.reduce(
      (sum, s) => sum + shareFor(s.fy2025.per) * s.issuanceFY2025,
      0,
    );
    // Within $0.1 million: the pipeline rounds each state to the dollar.
    expect(Math.abs(totalPoint - 11_107_148_783)).toBeLessThan(100_000);
    expect(DATA.national.totalPointCost).toBe(11_107_148_783);
    expect(DATA.national.totalExpectedCost).toBe(11_061_469_623);
  });

  it("counts the states where one band is worth $100 million or more", () => {
    const count = states.filter((s) => 0.05 * s.issuanceFY2025 >= 1e8).length;
    const page = readFileSync(`${srcDir}/app/page.tsx`, "utf8");
    expect(page.replace(/\s+/g, " ")).toContain(
      `more than $100 million a year in ${count} states`,
    );
  });
});

describe("bandFor", () => {
  it("assigns published FY2025 rates to the right bands", () => {
    const ny = DATA.states.find((s) => s.abbrev === "NY")!;
    expect(bandFor(ny.fy2025.per).key).toBe("gte10");
    expect(bandFor(ny.fy2025.per).share).toBe(0.15);
    const sd = DATA.states.find((s) => s.abbrev === "SD")!;
    expect(bandFor(sd.fy2025.per).key).toBe("lt6");
    const ak = DATA.states.find((s) => s.abbrev === "AK")!;
    expect(bandFor(ak.fy2025.per).key).toBe("gte10");
    expect(bandFor(ak.fy2025.per).share).toBe(0.15);
  });
});

describe("no trace of the earlier schedule in the source", () => {
  // Leaves out the tests and src/data/states.json, where Illinois has an
  // overpayment rate of 13.33.
  const files = [
    ...["app", "components"].flatMap((dir) =>
      readdirSync(`${srcDir}/${dir}`, { recursive: true, encoding: "utf8" })
        .filter((name) => /\.tsx?$/.test(name) && !name.includes(".test."))
        .map((name) => `${dir}/${name}`),
    ),
    "lib/obbba.ts",
    "lib/costShareAxiom.ts",
  ];
  const text = new Map(
    files.map((name) => [
      name,
      readFileSync(`${srcDir}/${name}`, "utf8").replace(/\s+/g, " "),
    ]),
  );

  it("drops the old names and the 13.33 line", () => {
    for (const [name, source] of text) {
      expect(source, name).not.toMatch(/FY28|13\.33|DELAY_THRESHOLD|delayedFY2028/);
    }
  });

  it("says 2028 only in the approved sentences", () => {
    const allowed: Record<string, string[]> = {
      "app/page.tsx": ["from fiscal year 2028.", "due by June 30, 2028."],
      "components/ErrorRateExplorer.tsx": ["due by June 30, 2028."],
      "app/methodology/page.tsx": ["started in FY2028,"],
    };
    for (const [name, source] of text) {
      let rest = source;
      for (const phrase of allowed[name] ?? []) {
        expect(rest, name).toContain(phrase);
        rest = rest.replace(phrase, "");
      }
      expect(rest, name).not.toContain("2028");
    }
  });

  it("says delayed only where the methodology describes the earlier law", () => {
    for (const [name, source] of text) {
      const count = source.match(/delayed/gi)?.length ?? 0;
      expect(count, name).toBe(name === "app/methodology/page.tsx" ? 1 : 0);
    }
  });
});
