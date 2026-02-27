import { createAnalyzeJobRepository } from '../repositories/analyze-job-repository.js';

export function recoverAnalysisJobs(dbPath) {
  const repo = createAnalyzeJobRepository(dbPath);
  try {
    return repo.requeueRunningJobs();
  } finally {
    repo.close();
  }
}
