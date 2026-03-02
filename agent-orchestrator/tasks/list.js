#!/usr/bin/env node

/**
 * 查看任务列表 CLI
 */

import { taskRegistry } from './registry.js';

async function listTasks() {
  const tasks = await taskRegistry.load();
  
  if (tasks.length === 0) {
    console.log('📋 暂无任务\n');
    return;
  }
  
  console.log('📋 任务列表:\n');
  console.log('─'.repeat(80));
  
  for (const task of tasks) {
    const status = task.status === 'running' ? '🟢 运行中' : 
                   task.status === 'done' ? '✅ 已完成' : '🔴 失败';
    
    console.log(`
${status} ${task.id}
   智能体：${task.agent}
   描述：${task.description}
   分支：${task.branch}
   会话：${task.tmuxSession}
   开始：${new Date(task.startedAt).toLocaleString()}
   ${task.status === 'done' ? `PR: #${task.pr}\n   完成：${new Date(task.completedAt).toLocaleString()}` : ''}
   ${task.retryCount > 0 ? `重试：${task.retryCount}/3` : ''}
`);
    console.log('─'.repeat(80));
  }
  
  console.log(`\n总计：${tasks.length} 个任务`);
}

listTasks().catch(console.error);
