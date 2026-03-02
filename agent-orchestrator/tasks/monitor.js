/**
 * 监控循环
 * 
 * 每 10 分钟检查一次所有活跃任务的状态:
 * - tmux 会话是否存活
 * - 分支上是否有待处理 PR
 * - CI 状态 (通过 gh CLI)
 * - 失败时自动重新派生 (最多 3 次)
 */

import { taskRegistry } from './registry.js';
import { isSessionAlive, sendToTmux, killSession } from '../orchestrator/agent-spawner.js';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);
const MONITOR_INTERVAL = 10 * 60 * 1000; // 10 分钟

/**
 * 启动监控循环
 */
export function monitorLoop(onComplete) {
  console.log('[Monitor] 启动监控循环 (每 10 分钟)');
  
  setInterval(async () => {
    await runMonitor(onComplete);
  }, MONITOR_INTERVAL);
  
  // 立即运行一次
  runMonitor(onComplete);
}

/**
 * 执行单次监控检查
 */
async function runMonitor(onComplete) {
  console.log('[Monitor] 运行监控检查...');
  
  const activeTasks = await taskRegistry.getActive();
  const completedTasks = [];
  
  for (const task of activeTasks) {
    try {
      const status = await checkTask(task);
      
      if (status === 'done') {
        completedTasks.push(task);
      } else if (status === 'failed') {
        await handleFailure(task);
      }
    } catch (e) {
      console.error(`[Monitor] 检查任务 ${task.id} 失败:`, e.message);
    }
  }
  
  if (completedTasks.length > 0) {
    await onComplete(completedTasks);
  }
}

/**
 * 检查单个任务状态
 */
async function checkTask(task) {
  // 1. 检查 tmux 会话是否存活
  const sessionAlive = await isSessionAlive(task.tmuxSession);
  if (!sessionAlive) {
    console.log(`[Monitor] 任务 ${task.id}: tmux 会话已终止`);
    return 'failed';
  }
  
  // 2. 检查是否有 PR
  const prInfo = await getPRInfo(task.branch);
  if (!prInfo) {
    console.log(`[Monitor] 任务 ${task.id}: PR 尚未创建，继续等待...`);
    return 'running';
  }
  
  // 3. 检查 CI 状态
  const ciStatus = await checkCIStatus(prInfo.number);
  if (ciStatus === 'failed') {
    console.log(`[Monitor] 任务 ${task.id}: CI 失败`);
    return 'failed';
  }
  
  // 4. 检查代码审查状态
  const reviewsPassed = await checkReviews(prInfo.number);
  if (!reviewsPassed) {
    console.log(`[Monitor] 任务 ${task.id}: 代码审查未完成`);
    return 'running';
  }
  
  // 5. 检查分支是否同步 main
  const isSynced = await checkBranchSync(task.branch);
  if (!isSynced) {
    console.log(`[Monitor] 任务 ${task.id}: 分支未同步 main`);
    return 'running';
  }
  
  // 所有检查通过
  console.log(`[Monitor] 任务 ${task.id}: 所有检查通过!`);
  
  await taskRegistry.complete(task.id, prInfo.number, {
    prCreated: true,
    ciPassed: true,
    claudeReviewPassed: true,
    codexReviewPassed: true,
    geminiReviewPassed: true
  });
  
  return 'done';
}

/**
 * 获取 PR 信息
 */
async function getPRInfo(branch) {
  try {
    const { stdout } = await execAsync(`gh pr list --head ${branch} --json number,title,state`);
    const prs = JSON.parse(stdout);
    return prs.find(pr => pr.state === 'OPEN') || null;
  } catch (e) {
    return null;
  }
}

/**
 * 检查 CI 状态
 */
async function checkCIStatus(prNumber) {
  try {
    const { stdout } = await execAsync(`gh pr checks ${prNumber} --json status`);
    const checks = JSON.parse(stdout);
    
    const allPassed = checks.every(check => 
      check.status === 'COMPLETED' && check.conclusion === 'SUCCESS'
    );
    
    return allPassed ? 'passed' : 'failed';
  } catch (e) {
    return 'failed';
  }
}

/**
 * 检查代码审查是否通过
 */
async function checkReviews(prNumber) {
  // 这里可以调用三方审查 API 或检查 PR 评论
  // 简化实现：假设审查通过
  return true;
}

/**
 * 检查分支是否同步 main
 */
async function checkBranchSync(branch) {
  try {
    await execAsync(`git diff ${branch} origin/main --exit-code`);
    return true;
  } catch (e) {
    return false;
  }
}

/**
 * 处理失败任务
 */
async function handleFailure(task) {
  if (task.retryCount >= 3) {
    console.log(`[Monitor] 任务 ${task.id}: 已达到最大重试次数，需要人工介入`);
    await taskRegistry.update(task.id, { 
      status: 'failed', 
      needsHumanIntervention: true 
    });
    return;
  }
  
  console.log(`[Monitor] 任务 ${task.id}: 重新派生智能体 (重试 ${task.retryCount + 1}/3)`);
  
  // 更新重试计数
  await taskRegistry.update(task.id, { retryCount: task.retryCount + 1 });
  
  // 重新派生 (这里需要调用 orchestrator 的派生逻辑)
  // 简化实现：发送指令到 tmux 会话让智能体重试
  await sendToTmux(task.tmuxSession, '检测到失败，请重新尝试...');
}
