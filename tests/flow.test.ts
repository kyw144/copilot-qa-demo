// The pipeline that replaced the QA Lead agent. The stages' permissions are data, so they are checked
// as data; the order of the stages is checked with a stand-in for the Copilot CLI that writes the
// files a real stage would. Nothing here starts Copilot.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { REPO_ROOT } from '../scripts/lib/test-case-file.ts';
import {
  STAGES, copilotArgs, exitCodeOf, lastReview, parseReview, runFlow, summary,
  type FlowDeps, type Stage, type StageRun,
} from '../scripts/lib/flow.ts';

const EXAMPLE = readFileSync(join(REPO_ROOT, '.github', 'skills', 'cover-story', 'assets', 'example-test-cases.yaml'), 'utf8');
const KEY = 'RET-12';

const clean = '**Findings: 0 blocking, 2 should fix, 1 nits.**\n\n| severity | case or AC id | finding | suggested fix |\n|---|---|---|---|\n| should fix | TC-01 | a | b |\n| should fix | TC-02 | a | b |\n| nit | TC-03 | a | b |\n\n**Ready for human review**';
const blocking = '**Findings: 1 blocking, 1 should fix, 0 nits.**\n\n| severity | case or AC id | finding | suggested fix |\n|---|---|---|---|\n| blocking | TC-04 | €21.00 + €1.00 is €22.00 | recompute |\n| should fix | TC-02 | a | b |\n\n**Needs another pass**';
// The two reviews of one real run (SCRUM-17 on Copilot's Auto model, 2026-12-03). Two findings of the first are shortened.
const realRound1 = [
  'I’m checking the ticket, comments, design, and existing TMS cases before reporting findings.',
  '',
  'Findings: 2 blocking, 2 should fix, 0 nits.',
  '',
  '| severity | case or AC id | finding | suggested fix |',
  '|---|---|---|---|',
  '| blocking | SCRUM-17-TC-04 | Step 2 applies SAVE10 to a €19.00 cart, rather than testing a code becoming inactive after an active cart drops below €20.00. | Start with SAVE10 active at €20.00 or above, then remove €1.00 and assert the inactive notice. |',
  '| blocking | SCRUM-17-TC-04 update to SHOPQA-15 | The update drops the existing visible-label and expired-code screen-reader checks. | Preserve the label, expired-code, and existing minimum-notice checks. |',
  '| should fix | SCRUM-17-TC-01 update to SHOPQA-16 | The update omits the existing valid check that an active code remains applied and updates its discount when the cart stays qualified. | Add that active-to-active cart change as a step in this update. |',
  '| should fix | SHOPQA-17 / AC-1, AC-2 | The design leaves it merely “unclear” instead of deciding `keep`. | Add it as a `keep` entry covering AC-1 and AC-2. |',
  '',
  '**Needs another pass**',
].join('\n');
const realRound2 = [
  'I’m checking the ticket and comments against the YAML, then validating only existing-case decisions that the design makes.',
  '',
  '**Findings: 0 blocking, 0 should fix, 0 nits.**',
  '',
  '| Severity | Case or AC ID | Finding | Suggested fix |',
  '|---|---|---|---|',
  '|  |  | No findings. |  |',
  '',
  '**Ready for human review**',
].join('\n');

describe('who may do what, per stage', () => {
  const rules = (stage: Stage) => stage.allow.join(' ');
  const TMS_WRITE = /tms\(qase_(case|suite|run)_/;

  it('no stage can write to the TMS or to Jira: publishing is not a model session', () => {
    expect(Object.keys(STAGES)).toEqual(['design', 'review', 'fix']);
    for (const stage of Object.values(STAGES)) {
      expect(rules(stage), stage.name).not.toMatch(TMS_WRITE);
      expect(rules(stage), stage.name).not.toMatch(/jira\((addOrEdit|transition|create|edit)/);
      expect(rules(stage), stage.name).not.toMatch(/\(\*\)|\ball\b/);
    }
  });

  it('the review can neither edit a file nor run a command', () => {
    expect(STAGES.review.deny).toEqual(['write', 'shell']);
    expect(rules(STAGES.review)).not.toMatch(/write|shell/);
  });

  it('the other stages edit only under test-design/ and run only the project scripts', () => {
    for (const stage of [STAGES.design, STAGES.fix]) {
      const local = stage.allow.filter((rule) => /^(write|shell)/.test(rule));
      expect(local, stage.name).toEqual(['write(test-design/**)', 'shell(npm run)']);
    }
  });

  it('no stage gets an environment of its own', () => {
    for (const stage of Object.values(STAGES)) expect(stage.env, stage.name).toEqual({});
  });

  it('every MCP rule names a tool the mock servers have', () => {
    const config = JSON.parse(readFileSync(join(REPO_ROOT, 'config', 'shared-systems.json'), 'utf8')) as Record<string, { readOnlyTools: string[] }>;
    for (const stage of Object.values(STAGES)) {
      for (const [, server, tool] of rules(stage).matchAll(/\b(jira|tms)\(([^)]+)\)/g)) {
        expect(config[server!]!.readOnlyTools, `${stage.name}: ${server}(${tool})`).toContain(tool);
      }
    }
  });

  it('builds a headless command that only varies by the ticket key', () => {
    const args = copilotArgs(STAGES.review, 'SCRUM-12', { transcript: 't.md', usage: 'u.json' }, 'my-host/my-model');
    expect(args).toEqual([
      '--model', 'my-host/my-model',
      '-p', 'Review test-design/SCRUM-12/test-cases.yaml against SCRUM-12.',
      '--silent', '--trust-folder', '--no-ask-user',
      '--allow-tool=jira(getAccessibleAtlassianResources), jira(getJiraIssue), jira(listJiraIssueComments), tms(qase_project_context), tms(qase_list), tms(qase_get)',
      '--deny-tool=write, shell',
      '--share=t.md', '--usage-output-file=u.json',
    ]);
    // A cap on a stage's spend is the CLI's own option, passed through when it is given.
    expect(copilotArgs(STAGES.review, 'SCRUM-12', { transcript: 't.md', usage: 'u.json' }, 'auto', 30).slice(0, 4))
      .toEqual(['--model', 'auto', '--max-ai-credits', '30']);
    // cmd.exe starts the CLI on Windows: nothing in a command may need escaping there.
    for (const stage of Object.values(STAGES)) {
      for (const arg of copilotArgs(stage, 'SCRUM-12', { transcript: 't.md', usage: 'u.json' })) expect(arg, stage.name).not.toMatch(/["%\r\n]/);
    }
  });
});

describe('reading a review', () => {
  it('reads the count line, bold or not', () => {
    expect(parseReview(clean)).toEqual({ blocking: 0, shouldFix: 2, nits: 1, complete: true });
    expect(parseReview('Findings: 3 blocking, 0 should fix, 12 nits.\n| blocking | a | b | c |\n| **blocking** | a | b | c |\n| Blocking | a | b | c |')).toEqual({ blocking: 3, shouldFix: 0, nits: 12, complete: true });
    expect(parseReview('**Findings:** 1 blocking, 1 should-fix, 1 nit\n| blocking | a | b | c |')?.blocking).toBe(1);
  });

  it('notices an answer that was cut off, and one that is no review at all', () => {
    expect(parseReview('**Findings: 4 blocking, 9 should fix, 1 nits.**\n| blocking | TC-01 | a | b |')?.complete).toBe(false);
    expect(parseReview('| should fix | TC-07 | the tail of a longer answer | … |\n**Needs another pass**')).toBeUndefined();
    expect(parseReview('')).toBeUndefined();
  });

  it('takes the last answer when a session answered twice', () => {
    // Seen on 2026-12-03: the CLI compacted a 90-minute review, and the model wrote it again with other counts.
    const first = 'Findings: 1 blocking, 4 should fix, 6 nits.\n| blocking | TC-02 | a | b |\n| should fix | TC-07 | c | d |\nNeeds another pass';
    const second = '**Findings: 0 blocking, 5 should fix, 6 nits.**\n| should fix | TC-02 | a | b |\n**Ready for human review**';
    expect(lastReview(`${first}\n\n${second}`)).toBe(second);
    expect(parseReview(`${first}\n\n${second}`)).toEqual({ blocking: 0, shouldFix: 5, nits: 6, complete: true });
    // The first answer's blocking row must not make a cut-off second answer look complete.
    expect(parseReview(`${first}\n\n**Findings: 2 blocking, 0 should fix, 0 nits.**\n| blocking | TC-01 | a | b |`)?.complete).toBe(false);
    // One count line: nothing is dropped, also not a line before it.
    expect(lastReview(`This chat did not design the cases.\n${second}`)).toBe(`This chat did not design the cases.\n${second}`);
  });
});

describe('the order of the stages', () => {
  let root: string;
  let dir: string;
  let calls: string[];
  let log: string[];

  /** A stand-in for the Copilot CLI: each stage does what `play` says, like writing the design. */
  function deps(play: Partial<Record<string, (label: string) => StageRun>>): FlowDeps {
    return {
      root,
      log: (line) => log.push(line),
      now: () => new Date('2026-12-03T10:00:00Z'),
      runStage: async (stage, _key, label) => {
        calls.push(label);
        return (play[label] ?? play[stage.name])?.(label) ?? { exitCode: 0, answer: '' };
      },
    };
  }
  const writeDesign = (yaml = EXAMPLE) => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'analysis.md'), '| Verdict | Ready with questions |\n\n## Open questions\n\n1. Which label?\n2. Which carrier?\n', 'utf8');
    writeFileSync(join(dir, 'test-cases.yaml'), yaml, 'utf8');
    return { exitCode: 0, answer: 'designed' };
  };
  const answer = (text: string) => () => ({ exitCode: 0, answer: text });

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'flow-test-'));
    dir = join(root, 'test-design', KEY);
    calls = [];
    log = [];
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it('stops for the human after a design and a review without blocking findings', async () => {
    const outcome = await runFlow(KEY, deps({ design: () => writeDesign(), review: answer(clean) }));
    expect(calls).toEqual(['design', 'review-1']);
    expect(outcome).toEqual({ result: 'ready-for-human', review: { blocking: 0, shouldFix: 2, nits: 1, complete: true }, rounds: 1 });
    expect(readFileSync(join(dir, 'review.md'), 'utf8')).toContain('## Round 1 (2026-12-03 10:00 UTC)\n\n**Findings: 0 blocking');
    const text = summary(KEY, outcome, root);
    expect(text).toContain('RET-12: 4 cases for 4 acceptance criteria');
    expect(text).toContain('Analysis: Ready with questions, 2 open question(s) in test-design/RET-12/analysis.md.');
    expect(text).toContain('npm run design:approve -- RET-12');
    expect(text).toContain('npm run design:publish -- RET-12 --write');
    expect(text).toContain('RET-12 is designed and independently reviewed: 0 blocking, 2 should fix, 1 nits.');
    expect(text).not.toContain('The first review');
    expect(exitCodeOf(outcome)).toBe(0);
  });

  it('sends blocking findings back once, then lets a new reviewer judge the files without the first review', async () => {
    const outcome = await runFlow(KEY, deps({
      design: () => writeDesign(),
      'review-1': answer(blocking),
      fix: () => {
        expect(readFileSync(join(dir, 'review.md'), 'utf8')).toContain('€21.00 + €1.00');
        return { exitCode: 0, answer: 'fixed' };
      },
      'review-2': () => {
        expect(existsSync(join(dir, 'review.md'))).toBe(false);
        return { exitCode: 0, answer: clean };
      },
    }));
    expect(calls).toEqual(['design', 'review-1', 'fix', 'review-2']);
    expect(outcome).toMatchObject({ result: 'ready-for-human', rounds: 2 });
    const file = readFileSync(join(dir, 'review.md'), 'utf8');
    expect(file.indexOf('## Round 2')).toBeGreaterThan(0);
    expect(file.indexOf('## Round 2')).toBeLessThan(file.indexOf('## Round 1'));
  });

  it('says what the first review left for the human, because the second one need not repeat it', async () => {
    // The fix round leaves "should fix" findings alone, and the second reviewer never sees the first review.
    // In the real run both of these findings still held in the files the second review called clean.
    const outcome = await runFlow(KEY, deps({ design: () => writeDesign(), 'review-1': answer(realRound1), 'review-2': answer(realRound2) }));
    expect(outcome).toEqual({
      result: 'ready-for-human',
      review: { blocking: 0, shouldFix: 0, nits: 0, complete: true },
      rounds: 2,
      firstReview: { blocking: 2, shouldFix: 2, nits: 0, complete: true },
    });
    const text = summary(KEY, outcome, root);
    expect(text).toContain('RET-12 is designed and independently reviewed. The second review, after one fix round: 0 blocking, 0 should fix, 0 nits.');
    expect(text).toContain('The first review also counted 2 should fix and 0 nits. The fix round left those for you');
    expect(text).toContain('read both rounds in test-design/RET-12/review.md.');
    expect(text.indexOf('The first review also')).toBeLessThan(text.indexOf('Your turn:'));

    // A first review with blocking findings only left nothing behind, so there is nothing to point at.
    const onlyBlocking = { ...outcome, firstReview: { blocking: 2, shouldFix: 0, nits: 0, complete: true } };
    expect(summary(KEY, onlyBlocking, root)).not.toContain('The first review');
  });

  it('does not try a second fix: remaining blocking findings go to the human', async () => {
    const outcome = await runFlow(KEY, deps({ design: () => writeDesign(), review: answer(blocking) }));
    expect(calls).toEqual(['design', 'review-1', 'fix', 'review-2']);
    expect(outcome).toMatchObject({ result: 'blocking-findings-remain', review: { blocking: 1 } });
    expect(summary(KEY, outcome, root)).toContain('NOT ready to publish');
    expect(summary(KEY, outcome, root)).toContain('The first review also counted 1 should fix and 0 nits.');
    expect(exitCodeOf(outcome)).toBe(2);
  });

  it('asks once more when a review was cut off, and gives up after two unusable answers', async () => {
    const tail = '| should fix | TC-07 | the tail of a longer answer | … |';
    const recovered = await runFlow(KEY, deps({ design: () => writeDesign(), 'review-1': answer(tail), 'review-1-again': answer(clean) }));
    expect(calls).toEqual(['design', 'review-1', 'review-1-again']);
    expect(recovered.result).toBe('ready-for-human');

    calls = [];
    const lost = await runFlow(KEY, deps({ review: answer(tail) }), { from: 'review' });
    expect(calls).toEqual(['review-1', 'review-1-again']);
    expect(lost).toEqual({ result: 'review-unreadable' });
    expect(exitCodeOf(lost)).toBe(1);
  });

  it('stops before the review when the ticket is not ready or the design does not validate', async () => {
    const notReady = await runFlow(KEY, deps({
      design: () => {
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, 'analysis.md'), '| Verdict | Not ready |\n', 'utf8');
        return { exitCode: 0, answer: 'open questions' };
      },
    }));
    expect(notReady).toEqual({ result: 'not-ready' });
    expect(exitCodeOf(notReady)).toBe(2);

    const invalid = await runFlow(KEY, deps({ design: () => writeDesign('ticket: RET-12\ntitle: Broken on purpose\nstatus: draft\n') }));
    expect(invalid.result).toBe('invalid-design');
    expect(calls).toEqual(['design', 'design']);
  });

  it('reports a stage that failed or wrote nothing, and rejects anything but a Jira key', async () => {
    expect(await runFlow(KEY, deps({ design: () => ({ exitCode: 3, answer: '' }) }))).toEqual({ result: 'stage-failed', stage: 'design', exitCode: 3 });
    expect(await runFlow(KEY, deps({}))).toEqual({ result: 'stage-failed', stage: 'design', exitCode: 0 });
    await expect(runFlow('../../etc', deps({}))).rejects.toThrow('not a Jira key');
    expect(calls).toEqual(['design', 'design']);
  });
});
