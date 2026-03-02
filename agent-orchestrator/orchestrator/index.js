/**
 * Orchestrator - 主编排层 (类似 Zoe)
 * 
 * 职责:
 * - 接收需求并拆解任务
 * - 为每个任务选择合适的智能体 (Codex/Claude Code/Gemini)
 * - 派生子智能体到独立 worktree + tmux 会话
 * - 监控进度并在 PR 就绪时通知
 * - 根据失败情况优化提示词 (Ralph Loop 进化)
 */

import { spawnAgent } from './agent-spawner.js';
import { taskRegistry } from '../tasks/registry.js';
import { monitorLoop } from '../tasks/monitor.js';
import { notifyComplete } from '../notifications/telegram.js';

export class Orchestrator {
  constructor(config) {
    this.config = config;
    this.activeTasks = new Map();
    this.promptHistory = []; // 用于 Ralph Loop 学习
  }

  /**
   * Step 1: 接收需求并拆解
   */
  async receiveRequirement(requirement, context = {}) {
    console.log(`[Orchestrator] 接收需求：${requirement.title}`);
    
    // 从上下文加载业务背景 (会议记录、客户历史等)
    const businessContext = await this.loadBusinessContext(context);
    
    // 拆解为具体任务
    const tasks = await this.decomposeRequirement(requirement, businessContext);
    
    // 为每个任务分配合适的智能体
    for (const task of tasks) {
      const agentType = this.selectAgentForTask(task);
      task.agentType = agentType;
    }
    
    return tasks;
  }

  /**
   * Step 2: 派生智能体
   */
  async spawnAgents(tasks) {
    const spawned = [];
    
    for (const task of tasks) {
      console.log(`[Orchestrator] 派生 ${task.agentType} 智能体执行：${task.description}`);
      
      const agent = await spawnAgent({
        type: task.agentType,
        task: task,
        worktree: task.branch,
        tmuxSession: `agent-${task.id}`
      });
      
      // 注册到任务列表
      await taskRegistry.register({
        id: task.id,
        tmuxSession: agent.tmuxSession,
        agent: task.agentType,
        description: task.description,
        branch: task.branch,
        startedAt: Date.now(),
        status: 'running',
        notifyOnComplete: true
      });
      
      spawned.push(agent);
    }
    
    return spawned;
  }

  /**
   * 智能体选择逻辑
   */
  selectAgentForTask(task) {
    // 根据任务类型路由到最合适的智能体
    if (task.type === 'backend' || task.type === 'bug-fix' || task.type === 'refactor') {
      return 'codex'; // Codex 擅长后端逻辑、复杂 bug、多文件重构
    }
    
    if (task.type === 'frontend' || task.type === 'git-operation' || task.type === 'component') {
      return 'claude-code'; // Claude Code 擅长前端、git 操作
    }
    
    if (task.type === 'ui-design' || task.type === 'css') {
      return 'gemini'; // Gemini 擅长 UI 设计稿生成
    }
    
    // 默认使用 Codex
    return 'codex';
  }

  /**
   * 加载业务上下文
   */
  async loadBusinessContext(context) {
    // 从 Obsidian/知识库加载会议记录、客户数据等
    // 这里需要根据实际设置实现
    return {
      meetings: context.meetingNotes || [],
      customers: context.customerData || {},
      history: context.decisionHistory || []
    };
  }

  /**
   * 拆解需求为任务
   */
  async decomposeRequirement(requirement, businessContext) {
    // 这里可以实现 AI 辅助的任务拆解
    // 目前返回单个任务作为示例
    return [{
      id: `task-${Date.now()}`,
      title: requirement.title,
      description: requirement.description,
      type: requirement.type || 'backend',
      branch: `feat/${requirement.title.toLowerCase().replace(/\s+/g, '-')}`
    }];
  }

  /**
   * 启动监控循环
   */
  startMonitoring() {
    monitorLoop(async (completedTasks) => {
      for (const task of completedTasks) {
        await this.handleTaskComplete(task);
      }
    });
  }

  /**
   * 任务完成处理
   */
  async handleTaskComplete(task) {
    console.log(`[Orchestrator] 任务完成：${task.id}`);
    
    // 检查所有条件是否满足
    const allChecksPassed = await this.verifyCompletion(task);
    
    if (allChecksPassed) {
      // Step 7: 通知人工审查
      await notifyComplete({
        prNumber: task.pr,
        description: task.description,
        checks: task.checks
      });
      
      // 记录成功模式到 promptHistory (Ralph Loop)
      this.recordSuccess(task);
    } else {
      // 重新派生或升级
      await this.handleFailure(task);
    }
  }

  /**
   * 验证完成条件
   */
  async verifyCompletion(task) {
    // 检查: PR 已创建、CI 通过、代码审查通过等
    return task.checks?.prCreated && 
           task.checks?.ciPassed && 
           task.checks?.claudeReviewPassed &&
           task.checks?.codexReviewPassed;
  }

  /**
   * 记录成功模式 (Ralph Loop 学习)
   */
  recordSuccess(task) {
    this.promptHistory.push({
      taskId: task.id,
      agentType: task.agent,
      promptStructure: task.promptStructure,
      outcome: 'success',
      timestamp: Date.now()
    });
    
    // 保留最近 100 条记录
    if (this.promptHistory.length > 100) {
      this.promptHistory = this.promptHistory.slice(-100);
    }
  }

  /**
   * 处理失败 (Ralph Loop 进化)
   */
  async handleFailure(task) {
    console.log(`[Orchestrator] 任务失败：${task.id}, 分析原因并优化提示词...`);
    
    // 分析失败原因并构建新的提示词
    const improvedPrompt = await this.analyzeAndImprove(task);
    
    // 重新派生智能体
    await spawnAgent({
      type: task.agent,
      task: task,
      prompt: improvedPrompt,
      retryCount: task.retryCount + 1
    });
  }

  /**
   * 分析失败并优化提示词
   */
  async analyzeAndImprove(task) {
    // 根据失败类型调整提示词策略
    if (task.failureReason === 'context-exhausted') {
      return "只关注这三个文件，忽略其他...";
    }
    
    if (task.failureReason === 'went-off-track') {
      return `停下。客户想要的是 ${task.customerIntent}, 不是 ${task.actualOutput}...`;
    }
    
    // 默认：保持原提示词
    return task.originalPrompt;
  }
}

// 导出单例
export const orchestrator = new Orchestrator({
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN,
  telegramChatId: process.env.TELEGRAM_CHAT_ID
});
