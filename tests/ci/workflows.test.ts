import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

type Step = { run?: string; shell?: string; uses?: string; with?: Record<string, unknown>; env?: Record<string, unknown> };
type Job = {
  if?: string;
  env?: Record<string, string>;
  permissions?: Record<string, string>;
  strategy?: { matrix?: Record<string, unknown> };
  steps: Step[];
};
type Workflow = { jobs: Record<string, Job> };

const read = (name: string) => readFileSync(new URL(`../../.github/workflows/${name}`, import.meta.url), 'utf8');
const rawDeploy = read('deploy.yml');
const rawCi = read('ci.yml');
const deploy = parse(rawDeploy) as Workflow;
const ci = parse(rawCi) as Workflow;

/** One job, or a thrown error naming it. */
function job(doc: Workflow, name: string): Job {
  const found = doc.jobs[name];
  if (!found) throw new Error(`no job ${name}`);
  return found;
}

/** The `run:` strings of one job, trimmed. */
function runs(doc: Workflow, name: string): string[] {
  return job(doc, name).steps.flatMap((s) => (s.run ? [s.run.trim()] : []));
}

describe('deploy workflow', () => {
  it('deploys dev and prod without the interactive prompt', () => {
    for (const job of ['deploy-dev', 'deploy-prod'])
      expect(runs(deploy, job)).toContainEqual(
        expect.stringMatching(/^npx cdk deploy -c env=(dev|prod) --all --require-approval never$/),
      );
  });

  it('never uses static AWS keys', () =>
    expect(rawDeploy + rawCi).not.toMatch(/aws-access-key-id|aws-secret-access-key/));
});

describe('ci diff job', () => {
  it('diffs dev and prod on same-repo pull requests only', () => {
    const diff = job(ci, 'diff');
    expect(diff.if).toContain("github.event_name == 'pull_request'");
    expect(diff.if).toContain('github.event.pull_request.head.repo.full_name == github.repository');
    expect(diff.permissions).toMatchObject({ 'id-token': 'write', 'pull-requests': 'write', contents: 'read' });
    expect(diff.strategy?.matrix?.env).toEqual(['dev', 'prod']);
    expect(JSON.stringify(diff.steps)).toContain('npx cdk diff -c env=${{ matrix.env }}');
  });

  it("picks each leg's own diff role and never falls through to the other", () => {
    const role = job(ci, 'diff').env?.DIFF_ROLE ?? '';
    expect(role).toContain("matrix.env == 'dev' && vars.AWS_DIFF_ROLE_DEV");
    expect(role).toContain("matrix.env == 'prod' && vars.AWS_DIFF_ROLE_PROD");
    expect(role).toMatch(/\|\| ''\s*}}$/);
    const creds = job(ci, 'diff').steps.find((s) => s.uses?.startsWith('aws-actions/configure-aws-credentials'));
    expect(creds?.with?.['role-to-assume']).toBe('${{ env.DIFF_ROLE }}');
  });

  it('fails the diff step when cdk diff fails, despite the tee', () => {
    const step = job(ci, 'diff').steps.find((s) => s.run?.includes('npx cdk diff'));
    expect(step?.shell === 'bash' || step?.run?.includes('set -o pipefail')).toBe(true);
  });

  it('posts the diff as a PR comment headed with the environment', () =>
    expect(JSON.stringify(job(ci, 'diff').steps)).toContain('cdk diff (${{ matrix.env }})'));
});
