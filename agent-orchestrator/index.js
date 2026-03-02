#!/usr/bin/env node

/**
 * Agent Orchestrator 入口
 * 
 * 启动编排系统，开始接收任务并管理智能体
 */

import { orchestrator } from './orchestrator/index.js';

console.log(`
╔═══════════════════════════════════════════════════════════╗
║           Agent Orchestrator System v1.0                  ║
║                                                           ║
║  OpenClaw 多智能体编排系统                                  ║
║  一人超级团队 · 自动派生 · 智能审查 · Telegram 通知            ║
╚═══════════════════════════════════════════════════════════╝
`);

// 初始化编排器
orchestrator.startMonitoring();

console.log('✅ 编排器已启动，等待任务...');
console.log('📬 接收需求方式:');
console.log('   - 调用 orchestrator.receiveRequirement()');
console.log('   - 或通过 CLI: node tasks/create.js "需求描述"');
