const INFO_ISSUES = new Set(["portal_off", "inactive", "payments_paused"]);

export function hasBlockingReadinessIssues(issues: string[] | undefined): boolean {
  return (issues ?? []).some((issue) => !INFO_ISSUES.has(issue));
}
