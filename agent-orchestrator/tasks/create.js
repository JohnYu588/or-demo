#!/usr/bin/env node

/**
 * 创建任务 CLI
 * 
 * 用法：node tasks/create.js "需求描述"
 */

import { orchestrator } from '../orchestrator/index.js';

const requirement = process.argv.slice(2).join(' ');

if (!requirement) {
  console.log('用法：node tasks/create.js "需求描述"');
  process.exit(1);
}

async function createTask() {
  console.log(`📝 创建任务：${requirement}\n`);
  
  // 接收并拆解需求
  const tasks = await orchestrator.receiveRequirement({
    title: requirement,
    description: requirement,
    type: 'backend'
  });
  
  console.log(`📋 拆解为 ${tasks.length} 个子任务:\n`);
  
  for (const task of tasks) {
    console.log(`   - [${task.agentType}] ${task.description}`);
  }
  
  // 派生智能体
  console.log('\n🚀 派生智能体...\n');
  await orchestrator.spawnAgents(tasks);
  
  console.log('✅ 任务已创建，智能体运行中...');
  console.log('📊 查看状态：node tasks/list.js');
}

createTask().catch(console.error);
