export function chooseProjectId(projectIds: string[], preferredProjectId?: string, currentProjectId?: string): string | undefined {
  const exists = (id: string | undefined): boolean => id !== undefined && projectIds.includes(id);
  if (preferredProjectId !== undefined) {
    if (exists(preferredProjectId)) return preferredProjectId;
    // An explicit request that no longer resolves is the delete flow: the open
    // project was just removed, so moving on to what is left is expected.
    return exists(currentProjectId) ? currentProjectId : projectIds[0];
  }
  // No explicit request: only a saved id can open a project. Falling back to
  // the first in the list picked a different take on its own and stored that
  // choice, so a deleted or foreign id (or a cleared profile) silently moved
  // the musician somewhere they never asked to be.
  return exists(currentProjectId) ? currentProjectId : undefined;
}

export class ProjectRefreshCoordinator {
  private request = 0;
  private requestedProjectId?: string;

  begin(preferredProjectId?: string): number {
    if (preferredProjectId) this.requestedProjectId = preferredProjectId;
    this.request += 1;
    return this.request;
  }

  choose(projectIds: string[], currentProjectId?: string): string | undefined {
    return chooseProjectId(projectIds, this.requestedProjectId, currentProjectId);
  }

  isCurrent(request: number): boolean {
    return request === this.request;
  }

  commit(projectId?: string): void {
    this.requestedProjectId = projectId;
  }
}
