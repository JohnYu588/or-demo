/**
 * 任务注册表
 * 
 * 记录所有活跃任务的状态，包含 tmux 会话名、分支名、启动时间、当前状态等
 * 存储在 .clawdbot/active-tasks.json
 */

import { readFile, writeFile } from 'fs/promises';
import { dirname } from 'path';

const TASKS_FILE = '.clawdbot/active-tasks.json';

export const taskRegistry = {
  /**
   * 注册新任务
   */
  async register(task) {
    const tasks = await this.load();
    tasks.push({
      ...task,
      status: 'running',
      retryCount: 0
    });
    await this.save(tasks);
    return task;
  },

  /**
   * 更新任务状态
   */
  async update(taskId, updates) {
    const tasks = await this.load();
    const index = tasks.findIndex(t => t.id === taskId);
    
    if (index === -1) {
      throw new Error(`Task ${taskId} not found`);
    }
    
    tasks[index] = { ...tasks[index], ...updates };
    await this.save(tasks);
    return tasks[index];
  },

  /**
   * 标记任务完成
   */
  async complete(taskId, prNumber, checks) {
    return await this.update(taskId, {
      status: 'done',
      pr: prNumber,
      completedAt: Date.now(),
      checks
    });
  },

  /**
   * 获取所有活跃任务
   */
  async getActive() {
    const tasks = await this.load();
    return tasks.filter(t => t.status === 'running');
  },

  /**
   * 获取指定任务
   */
  async get(taskId) {
    const tasks = await this.load();
    return tasks.find(t => t.id === taskId);
  },

  /**
   * 清理已完成的任务 (保留最近 7 天)
   */
  async cleanup() {
    const tasks = await this.load();
    const sevenDaysAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);
    
    const kept = tasks.filter(t => 
      t.status === 'running' || 
      (t.completedAt && t.completedAt > sevenDaysAgo)
    );
    
    await this.save(kept);
    return tasks.length - kept.length;
  },

  /**
   * 加载任务列表
   */
  async load() {
    try {
      const content = await readFile(TASKS_FILE, 'utf-8');
      return JSON.parse(content);
    } catch (e) {
      return [];
    }
  },

  /**
   * 保存任务列表
   */
  async save(tasks) {
    await writeFile(TASKS_FILE, JSON.stringify(tasks, null, 2));
  }
};
