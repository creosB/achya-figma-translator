// Transaction Manager
// Manages translation jobs, undo support, and transaction logging

import { TranslationJob, TranslationTransaction, TranslationOperation } from '../types/translation';

// In-memory storage for jobs (in production, this might use plugin data)
const activeJobs = new Map<string, TranslationJob>();
const transactions: TranslationTransaction[] = [];

/**
 * Generate a unique job ID
 */
function generateJobId(): string {
  return `job_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Generate a unique transaction ID
 */
function generateTransactionId(): string {
  return `txn_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Create a new translation job
 */
export function createTranslationJob(
  operation: TranslationOperation,
  languages: string[],
  originalSelection: string = ''
): TranslationJob {
  const job: TranslationJob = {
    id: generateJobId(),
    timestamp: Date.now(),
    operation,
    languages,
    createdNodes: [],
    createdPages: [],
    originalSelection,
    sourcePageId: figma.currentPage.id,
    status: 'pending',
  };

  activeJobs.set(job.id, job);
  return job;
}

/**
 * Mark a job as in-progress
 */
export function startJob(job: TranslationJob): void {
  job.status = 'in-progress';
  activeJobs.set(job.id, job);
}

/**
 * Complete a job with created nodes and pages
 */
export function completeJob(
  job: TranslationJob,
  createdNodes: string[],
  createdPages: string[]
): void {
  job.status = 'completed';
  job.createdNodes = createdNodes;
  job.createdPages = createdPages;
  activeJobs.set(job.id, job);

  // Store in plugin data for persistence
  storeJobInPluginData(job);
}

/**
 * Mark a job as failed
 */
export function failJob(job: TranslationJob, error: string): void {
  job.status = 'failed';
  job.errors = [error];
  activeJobs.set(job.id, job);
}

/**
 * Mark a job as rolled back
 */
export function rollbackJob(job: TranslationJob): void {
  job.status = 'rolled-back';
  activeJobs.set(job.id, job);
}

/**
 * Store job in plugin data for persistence across sessions
 */
function storeJobInPluginData(job: TranslationJob): void {
  try {
    const key = `translation_job_${job.id}`;
    const data = JSON.stringify(job);
    figma.root.setPluginData(key, data);
    updateJobsIndex(job.id);
  } catch (e) {
    console.warn('Failed to store job in plugin data:', e);
  }
}

/**
 * Retrieve a job from plugin data
 */
export function retrieveJobFromPluginData(jobId: string): TranslationJob | null {
  try {
    const key = `translation_job_${jobId}`;
    const data = figma.root.getPluginData(key);
    if (data) {
      return JSON.parse(data) as TranslationJob;
    }
  } catch (e) {
    console.warn('Failed to retrieve job from plugin data:', e);
  }
  return null;
}

/**
 * Get all stored jobs from plugin data
 */
export function getAllStoredJobs(): TranslationJob[] {
  const jobs: TranslationJob[] = [];
  try {
    // Note: Figma doesn't provide a way to list all plugin data keys
    // So we maintain a separate index
    const index = figma.root.getPluginData('translation_jobs_index');
    if (index) {
      const jobIds = JSON.parse(index) as string[];
      for (const jobId of jobIds) {
        const job = retrieveJobFromPluginData(jobId);
        if (job) {
          jobs.push(job);
        }
      }
    }
  } catch (e) {
    console.warn('Failed to retrieve jobs index:', e);
  }
  return jobs;
}

/**
 * Update the jobs index
 */
function updateJobsIndex(jobId: string): void {
  try {
    const indexKey = 'translation_jobs_index';
    const existing = figma.root.getPluginData(indexKey);
    const jobIds: string[] = existing ? JSON.parse(existing) : [];
    if (!jobIds.includes(jobId)) {
      jobIds.push(jobId);
      figma.root.setPluginData(indexKey, JSON.stringify(jobIds));
    }
  } catch (e) {
    console.warn('Failed to update jobs index:', e);
  }
}

/**
 * Create a transaction from multiple jobs
 */
export function createTransaction(jobs: TranslationJob[]): TranslationTransaction {
  const transaction: TranslationTransaction = {
    id: generateTransactionId(),
    jobs,
    timestamp: Date.now(),
    canUndo: true,
    undoDeadline: Date.now() + 30 * 60 * 1000, // 30 minutes
  };

  transactions.push(transaction);
  return transaction;
}

/**
 * Check if a job can be undone
 */
export function canUndoJob(jobId: string): boolean {
  const job = activeJobs.get(jobId) || retrieveJobFromPluginData(jobId);
  if (!job) return false;

  // Can undo if completed and within time limit
  if (job.status !== 'completed') return false;

  const age = Date.now() - job.timestamp;
  const maxAge = 30 * 60 * 1000; // 30 minutes
  return age < maxAge;
}

/**
 * Undo a translation job
 */
export async function undoJob(jobId: string): Promise<boolean> {
  const job = activeJobs.get(jobId) || retrieveJobFromPluginData(jobId);
  if (!job) {
    throw new Error(`Job not found: ${jobId}`);
  }

  if (!canUndoJob(jobId)) {
    throw new Error(`Job cannot be undone: ${jobId}`);
  }

  try {
    // Delete created nodes
    for (const nodeId of job.createdNodes) {
      const node = await figma.getNodeByIdAsync(nodeId);
      if (node) {
        node.remove();
      }
    }

    // Delete created pages
    for (const pageId of job.createdPages) {
      const page = await figma.getNodeByIdAsync(pageId);
      if (page && page.type === 'PAGE') {
        page.remove();
      }
    }

    rollbackJob(job);
    return true;
  } catch (e) {
    console.error('Failed to undo job:', e);
    return false;
  }
}

/**
 * Get the last completed job
 */
export function getLastCompletedJob(): TranslationJob | null {
  const allJobs = Array.from(activeJobs.values());
  const completed = allJobs.filter(j => j.status === 'completed');

  if (completed.length === 0) {
    // Try to get from plugin data
    const stored = getAllStoredJobs();
    const storedCompleted = stored.filter(j => j.status === 'completed');
    if (storedCompleted.length === 0) return null;

    return storedCompleted.sort((a, b) => b.timestamp - a.timestamp)[0];
  }

  return completed.sort((a, b) => b.timestamp - a.timestamp)[0];
}

/**
 * Clean up old jobs (older than 24 hours)
 */
export function cleanupOldJobs(): void {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000; // 24 hours

  for (const [jobId, job] of activeJobs.entries()) {
    if (job.timestamp < cutoff) {
      activeJobs.delete(jobId);
    }
  }

  // Also clean up plugin data
  try {
    const indexKey = 'translation_jobs_index';
    const existing = figma.root.getPluginData(indexKey);
    if (existing) {
      const jobIds = JSON.parse(existing) as string[];
      const validJobIds = jobIds.filter(id => {
        const job = retrieveJobFromPluginData(id);
        return job && job.timestamp >= cutoff;
      });
      figma.root.setPluginData(indexKey, JSON.stringify(validJobIds));
    }
  } catch (e) {
    console.warn('Failed to cleanup old jobs:', e);
  }
}

/**
 * Get job statistics
 */
export function getJobStatistics(): {
  total: number;
  pending: number;
  inProgress: number;
  completed: number;
  failed: number;
  rolledBack: number;
} {
  const allJobs = Array.from(activeJobs.values());

  return {
    total: allJobs.length,
    pending: allJobs.filter(j => j.status === 'pending').length,
    inProgress: allJobs.filter(j => j.status === 'in-progress').length,
    completed: allJobs.filter(j => j.status === 'completed').length,
    failed: allJobs.filter(j => j.status === 'failed').length,
    rolledBack: allJobs.filter(j => j.status === 'rolled-back').length,
  };
}
